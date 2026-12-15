import { decayMoodByTime } from "@/lib/mood-store";
import { maybeGenerateLifeEvent } from "@/lib/life";
import { refreshNews } from "@/lib/news";

/**
 * «Тик жизни»: то, что должно произойти между разговорами, прежде чем Мико ответит
 * или напишет первой: настроение затухает, случается новое событие, подтягиваются
 * новости. Сбой любой части не должен ломать чат.
 */
export async function advanceLife(): Promise<void> {
  void refreshNews().catch(() => {});
  await decayMoodByTime().catch((e) => console.error("[tick] затухание настроения", e));
  await maybeGenerateLifeEvent().catch((e) => console.error("[tick] событие жизни", e));
}
