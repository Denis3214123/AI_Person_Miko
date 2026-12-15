import {
  consumeStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { prisma } from "@/lib/prisma";
import { loadCharacterState } from "@/lib/state";
import { buildSystemPrompt } from "@/lib/prompt-builder";
import { getModel, isLlmConfigured } from "@/lib/llm";
import { advanceLife } from "@/lib/tick";
import { moodShortLabel } from "@/lib/mood";
import type { ChatMetadata, ReplyContext } from "@/lib/types";
import { analyzeExchange } from "@/lib/analysis";

/**
 * POST /api/chat
 *
 * Порядок действий (важен для требования «при сбое LLM переписка не пропадает»):
 *  1. разобрать и провалидировать тело запроса;
 *  2. СОХРАНИТЬ сообщение пользователя в БД;
 *  3. проверить, что LLM настроен;
 *  4. собрать системный промпт из состояния в БД;
 *  5. стримить ответ модели; по окончанию сохранить ответ Мико.
 *
 * Важно: из-за cacheComponents в next.config.ts здесь нельзя экспортировать
 * `runtime` и `dynamic` (Next.js 16 такие route segment config запрещает).
 */

const MAX_HISTORY_MESSAGES = 30;

interface RawMessage {
  id?: unknown;
  role?: unknown;
  content?: unknown;
  parts?: unknown;
}

function jsonError(status: number, code: string, error: string): Response {
  return Response.json({ code, error }, { status });
}

function textOf(m: RawMessage): string {
  if (Array.isArray(m.parts)) {
    return m.parts
      .filter((p): p is { type: "text"; text: string } =>
        typeof p === "object" && p !== null &&
        (p as { type?: unknown }).type === "text" &&
        typeof (p as { text?: unknown }).text === "string")
      .map((p) => p.text)
      .join("");
  }
  return typeof m.content === "string" ? m.content : "";
}

/**
 * Принимаем и формат useChat (UIMessage с parts), и простой {role, content}.
 * Роль system от клиента отбрасываем: системный промпт собирает только сервер.
 */
function normalizeMessages(raw: unknown): UIMessage[] {
  if (!Array.isArray(raw)) return [];
  const result: UIMessage[] = [];
  for (const item of raw as RawMessage[]) {
    if (item?.role !== "user" && item?.role !== "assistant") continue;
    const text = textOf(item);
    if (!text.trim()) continue;
    result.push({
      id: typeof item.id === "string" && item.id ? item.id : crypto.randomUUID(),
      role: item.role,
      parts: [{ type: "text", text }],
    });
  }
  return result;
}

/** Понятное пользователю сообщение вместо технической ошибки провайдера. */
function describeStreamError(error: unknown): string {
  const status = (error as { statusCode?: number } | null)?.statusCode;
  if (status === 401 || status === 403) {
    return "LLM отклонил ключ: проверьте LLM_API_KEY в .env.local.";
  }
  if (status === 404) {
    return "Модель не найдена: проверьте LLM_MODEL и LLM_BASE_URL в .env.local.";
  }
  if (status === 429) {
    return "LLM просит подождать (лимит запросов). Попробуйте через минуту.";
  }
  return "Не получилось связаться с LLM. Ваше сообщение сохранено, попробуйте ещё раз.";
}

export async function POST(req: Request): Promise<Response> {
  // 1. Тело запроса
  let body: { messages?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError(400, "BAD_REQUEST", "Некорректное тело запроса: ожидается JSON.");
  }

  const messages = normalizeMessages(body.messages);
  const last = messages.at(-1);
  if (!last || last.role !== "user") {
    return jsonError(400, "BAD_REQUEST", "Последним должно быть сообщение пользователя.");
  }

  // 2. Сохраняем сообщение пользователя ДО обращения к LLM.
  //    id клиентского сообщения используем как первичный ключ: повторная отправка
  //    того же сообщения (retry после ошибки) не создаёт дубликат.
  const userText = textOf({ parts: last.parts });
  try {
    await prisma.message.upsert({
      where: { id: last.id },
      create: { id: last.id, role: "user", content: userText },
      update: {},
    });
  } catch (e) {
    console.error("[chat] не удалось сохранить сообщение пользователя", e);
    return jsonError(500, "DB_ERROR", "Не удалось сохранить сообщение в базе данных.");
  }

  // 3. LLM настроен?
  const apiKey = process.env.LLM_API_KEY;
  if (!isLlmConfigured(apiKey)) {
    return jsonError(503, "LLM_NOT_CONFIGURED", "LLM не настроен: добавьте LLM_API_KEY в .env.local");
  }

  // 4. Системный промпт из текущего состояния персонажа
  let systemPrompt: string;
  let replyContext: ReplyContext;
  try {
    // Жизнь Мико идёт между разговорами: затухание настроения, событие, новости
    await advanceLife();
    const state = await loadCharacterState();
    systemPrompt = buildSystemPrompt({
      mood: state.mood,
      adaptation: state.adaptation,
      userFacts: state.userFacts,
      recentLifeEvents: state.lifeEvents,
      recentNews: state.news,
      friendUpdates: state.friendUpdates,
    });
    // снимок контекста для кнопки «Почему так?»
    replyContext = {
      mood: {
        valence: state.mood.valence,
        energy: state.mood.energy,
        reason: state.mood.reason,
        label: moodShortLabel(state.mood.valence, state.mood.energy),
      },
      adaptation: { initiative: state.adaptation.initiative, formality: state.adaptation.formality },
      facts: state.userFacts.map((f) => f.text),
      events: state.lifeEvents.map((e) => e.title),
      news: state.news.map((n) => ({ title: n.title, source: n.source, link: n.link })),
    };
  } catch (e) {
    console.error("[chat] не удалось загрузить состояние персонажа", e);
    return jsonError(500, "DB_ERROR", "Не удалось загрузить состояние персонажа.");
  }

  // 5. Стриминг
  const model = getModel();
  if (!model) return jsonError(503, "LLM_NOT_CONFIGURED", "LLM не настроен: добавьте LLM_API_KEY в .env.local");

  // Ограничиваем историю, чтобы не раздувать контекст; начинаем с реплики пользователя.
  let history = messages.slice(-MAX_HISTORY_MESSAGES);
  while (history.length > 0 && history[0].role !== "user") history = history.slice(1);

  const result = streamText({
    model,
    instructions: systemPrompt, // системное сообщение в начале запроса к модели
    messages: await convertToModelMessages(history),
    abortSignal: req.signal,
    onError: ({ error }) => console.error("[chat] ошибка LLM", error),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      messageMetadata: ({ part }): ChatMetadata | undefined =>
        part.type === "start" ? { context: replyContext, createdAt: new Date().toISOString() } : undefined,
      onError: describeStreamError,
      onEnd: async ({ responseMessage }) => {
        const text = responseMessage.parts
          .filter((p) => p.type === "text")
          .map((p) => p.text)
          .join("")
          .trim();
        if (!text) return; // ошибка до первого токена: сохранять нечего
        try {
          await prisma.message.create({ data: { role: "assistant", content: text } });
        } catch (e) {
          console.error("[chat] не удалось сохранить ответ Мико", e);
        }
        // Разбор обмена: память, настроение, обратная связь по стилю
        try {
          await analyzeExchange(userText, text);
        } catch (e) {
          console.error("[chat] разбор диалога не удался", e);
        }
      },
    }),
    // даёт onEnd отработать и при обрыве соединения клиентом
    consumeSseStream: consumeStream,
  });
}
