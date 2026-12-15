/**
 * Проверка «новая история не должна противоречить сохранённым событиям без объяснения».
 * Модель (отдельным вызовом) говорит, противоречит ли новое событие прошлым.
 * Решение принимает код, и это чистая функция (её легко тестировать):
 *  - противоречия нет или проверить не удалось  -> сохраняем как есть;
 *  - противоречие + внятное объяснение          -> сохраняем, добавляя «Поправка: …»;
 *  - противоречие без объяснения                -> событие отбрасываем.
 */
export type ConsistencyDecision =
  | { action: "save"; description: string }
  | { action: "skip" };

export function resolveConsistency(verdict: unknown, description: string): ConsistencyDecision {
  if (!verdict || typeof verdict !== "object") return { action: "save", description };
  const v = verdict as { contradicts?: unknown; explanation?: unknown };
  if (v.contradicts !== true) return { action: "save", description };
  const explanation = typeof v.explanation === "string" ? v.explanation.trim() : "";
  if (explanation.length < 5) return { action: "skip" };
  return { action: "save", description: `${description} (Поправка: ${explanation.slice(0, 160)})` };
}
