import { prisma } from "@/lib/prisma";
import { applyAdaptationChange } from "@/lib/adaptation";
import { ensureSingletons } from "@/lib/state";
import { feedbackToChange, isFeedbackReason } from "@/lib/feedback-rules";

/**
 * POST /api/feedback  {rating: "up"|"down", reason?: FeedbackReason, text?: string}
 * Явная обратная связь на ответ Мико. Меняет адаптацию малыми шагами
 * (границы в lib/adaptation.ts) и всегда оставляет запись в AdaptationHistory.
 */
export async function POST(req: Request): Promise<Response> {
  let body: { rating?: unknown; reason?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Ожидается JSON." }, { status: 400 });
  }
  if (body.rating !== "up" && body.rating !== "down") {
    return Response.json({ error: "rating должен быть up или down." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.slice(0, 600) : "";
  const reason = isFeedbackReason(body.reason) ? body.reason : undefined;

  try {
    const { adaptation } = await ensureSingletons();
    let weights: Record<string, number> = {};
    try {
      weights = JSON.parse(adaptation.topicWeights);
    } catch {
      /* битый JSON: считаем, что весов нет */
    }
    const { change, description } = feedbackToChange(body.rating, reason, text, weights);
    const why = `${description}: «${text.slice(0, 60)}»`;
    const changed = await applyAdaptationChange(change, why);
    if (!changed) {
      // параметры не сдвинулись (уже на границе или нечего менять), но оценку фиксируем
      await prisma.adaptationHistory.create({
        data: { field: "feedback", oldValue: "", newValue: body.rating, reason: why },
      });
    }
    return Response.json({ ok: true, changed });
  } catch (e) {
    console.error("[feedback] ошибка", e);
    return Response.json({ error: "Не удалось сохранить оценку." }, { status: 500 });
  }
}
