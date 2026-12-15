/**
 * Время сообщений в интерфейсе. Показываем в часовом поясе зрителя (браузера):
 * это время, когда сообщение было отправлено у вас, а не в Петербурге.
 */

const clock = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
const full = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" });
const dayFmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
const dayWithYear = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });

function parse(iso: string | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «17:13» */
export function formatClock(iso: string | undefined): string {
  const d = parse(iso);
  return d ? clock.format(d) : "";
}

/** «13 декабря 2026 г., 17:13» — для подсказки при наведении */
export function formatFull(iso: string | undefined): string {
  const d = parse(iso);
  return d ? full.format(d) : "";
}

/** Ключ календарного дня в часовом поясе зрителя, чтобы находить смену дат между сообщениями. */
export function dayKey(iso: string | undefined): string {
  const d = parse(iso);
  return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : "";
}

/** «Сегодня», «Вчера» или «13 декабря» (с годом, если не текущий). */
export function dayLabel(iso: string | undefined, nowMs: number = Date.now()): string {
  const d = parse(iso);
  if (!d) return "";
  const now = new Date(nowMs);
  const diffDays = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000,
  );
  if (diffDays === 0) return "Сегодня";
  if (diffDays === 1) return "Вчера";
  return d.getFullYear() === now.getFullYear() ? dayFmt.format(d) : dayWithYear.format(d);
}
