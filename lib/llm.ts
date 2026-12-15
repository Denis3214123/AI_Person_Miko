import { generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";

/** Общая настройка LLM (OpenAI-совместимый эндпоинт из LLM_* в .env.local). */

export function isLlmConfigured(apiKey: string | undefined): apiKey is string {
  return !!apiKey && apiKey.trim() !== "" && !apiKey.includes("...");
}

/** Модель или null, если LLM не настроен. */
export function getModel() {
  const apiKey = process.env.LLM_API_KEY;
  if (!isLlmConfigured(apiKey)) return null;
  const provider = createOpenAI({
    baseURL: process.env.LLM_BASE_URL || "https://openrouter.ai/api/v1",
    apiKey,
  });
  // .chat(): OpenRouter и совместимые API говорят на Chat Completions
  return provider.chat(process.env.LLM_MODEL || "google/gemini-2.0-flash-exp:free");
}

/**
 * Служебный вызов модели, который должен вернуть JSON.
 * Не опираемся на structured output провайдера (бесплатные модели его часто
 * не поддерживают): просим JSON в тексте и достаём первый объект {...}.
 * Любая ошибка даёт null: служебные задачи не должны ломать чат.
 */
export async function askJson(instructions: string, prompt: string): Promise<unknown | null> {
  const model = getModel();
  if (!model) return null;
  try {
    const { text } = await generateText({
      model,
      instructions,
      prompt,
      abortSignal: AbortSignal.timeout(60_000),
    });
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    return JSON.parse(text.slice(start, end + 1));
  } catch (e) {
    console.error("[llm] служебный вызов не удался", e);
    return null;
  }
}
