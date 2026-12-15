import type { AdaptationChange } from "@/lib/adaptation";

/**
 * Правила превращения оценки ответа (👍/👎) в малые изменения адаптации.
 * Чистая функция: легко тестировать, нет доступа к БД.
 */

export type FeedbackReason = "too_formal" | "too_familiar" | "too_pushy" | "too_passive";

export const REASON_LABELS: Record<FeedbackReason, string> = {
  too_formal: "слишком сухо и формально",
  too_familiar: "слишком фамильярно",
  too_pushy: "слишком навязчиво",
  too_passive: "слишком пассивно",
};

export function isFeedbackReason(v: unknown): v is FeedbackReason {
  return typeof v === "string" && v in REASON_LABELS;
}

export function feedbackToChange(
  rating: "up" | "down",
  reason: FeedbackReason | undefined,
  text: string,
  topicWeights: Record<string, number>,
): { change: AdaptationChange; description: string } {
  if (rating === "up") {
    // 👍: темы, которые звучат в понравившемся ответе, становятся чуть важнее
    const lower = text.toLowerCase();
    const topicDeltas: Record<string, number> = {};
    for (const topic of Object.keys(topicWeights)) {
      if (lower.includes(topic.toLowerCase())) topicDeltas[topic] = 0.1;
      if (Object.keys(topicDeltas).length >= 2) break;
    }
    return { change: { topicDeltas }, description: "👍 ответ понравился" };
  }

  switch (reason) {
    case "too_formal":
      return { change: { formalityDelta: -0.2 }, description: `👎 ${REASON_LABELS.too_formal}` };
    case "too_familiar":
      return { change: { formalityDelta: 0.2 }, description: `👎 ${REASON_LABELS.too_familiar}` };
    case "too_pushy":
      return { change: { initiativeDelta: -0.1 }, description: `👎 ${REASON_LABELS.too_pushy}` };
    case "too_passive":
      return { change: { initiativeDelta: 0.1 }, description: `👎 ${REASON_LABELS.too_passive}` };
    default:
      return { change: {}, description: "👎 ответ не понравился" };
  }
}
