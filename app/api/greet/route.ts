import { generateText } from "ai";
import { prisma } from "@/lib/prisma";
import { getModel } from "@/lib/llm";
import { advanceLife } from "@/lib/tick";
import { loadCharacterState } from "@/lib/state";
import { buildSystemPrompt } from "@/lib/prompt-builder";

/**
 * POST /api/greet — «инициатива»: Мико сама пишет первой, когда собеседник вернулся
 * после паузы. Вероятность равна параметру initiative (0..1) из адаптации, поэтому
 * «Чаще сама пишет» в панели действительно меняет поведение.
 *
 * Мико не пишет, если: нет истории (первый визит), пауза короче GREET_AFTER_HOURS
 * (по умолчанию 3 ч), её последнее приветствие осталось без ответа (два её сообщения подряд),
 * не выпал шанс, LLM не настроен. Тело {force:true} пропускает паузу и шанс (только не в production).
 */
const GAP_MS = (Number(process.env.GREET_AFTER_HOURS) || 3) * 3_600_000;

const NUDGE =
  "Ты сама пишешь собеседнику первой, потому что вы давно не общались. Напиши одно-два коротких предложения: " +
  "либо поделись чем-то из последних событий своей жизни, либо спроси о том, что знаешь о собеседнике. " +
  "Не здоровайся шаблонно, не упоминай, сколько прошло времени, не используй списки.";

export async function POST(req: Request): Promise<Response> {
  const body: { force?: unknown } = await req.json().catch(() => ({}));
  const force = body.force === true && process.env.NODE_ENV !== "production";

  const model = getModel();
  if (!model) return Response.json({ message: null, why: "llm_not_configured" });

  try {
    const [last, beforeLast] = await prisma.message.findMany({ orderBy: { createdAt: "desc" }, take: 2 });
    if (!last) return Response.json({ message: null, why: "no_history" });
    // не заваливать собеседника: прошлое приветствие осталось без ответа
    if (last.role === "assistant" && beforeLast?.role === "assistant" && !force) {
      return Response.json({ message: null, why: "unanswered_greeting" });
    }
    if (!force && Date.now() - last.createdAt.getTime() < GAP_MS) {
      return Response.json({ message: null, why: "recent" });
    }

    await advanceLife();
    const state = await loadCharacterState();
    if (!force && Math.random() >= state.adaptation.initiative) {
      return Response.json({ message: null, why: "no_luck" });
    }

    const { text } = await generateText({
      model,
      instructions: buildSystemPrompt({
        mood: state.mood,
        adaptation: state.adaptation,
        userFacts: state.userFacts,
        recentLifeEvents: state.lifeEvents,
        recentNews: state.news,
        friendUpdates: state.friendUpdates,
      }),
      prompt: NUDGE,
      abortSignal: AbortSignal.timeout(25_000),
    });
    const content = text.trim();
    if (!content) return Response.json({ message: null, why: "empty" });

    const saved = await prisma.message.create({ data: { role: "assistant", content } });
    return Response.json({
      message: { id: saved.id, role: "assistant", content: saved.content, createdAt: saved.createdAt.toISOString() },
    });
  } catch (e) {
    console.error("[greet] ошибка", e);
    return Response.json({ message: null, why: "error" });
  }
}
