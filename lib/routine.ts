import { PERSONA, type DailyRoutine, type Persona, type RoutineSlot, type WeekDay } from "@/lib/persona";

/**
 * Распорядок дня: «что сейчас делает Мико и её друзья».
 * Чистые функции без БД и без обращения к часам: время передаётся параметром,
 * поэтому их легко тестировать. Время считается по часовому поясу города персонажа
 * (PERSONA.timezone), а не сервера: в Docker и на Vercel сервер обычно живёт по UTC.
 */

export interface LocalTime {
  /** Минуты от полуночи, 0..1439 */
  minutes: number;
  weekday: WeekDay;
  isWeekend: boolean;
  /** «17:05» */
  time: string;
  /** «понедельник, 14 декабря» */
  date: string;
  period: "утро" | "день" | "вечер" | "ночь";
}

const WEEKDAYS: Record<string, WeekDay> = {
  Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat", Sun: "sun",
};

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function getLocalTime(now: Date, timeZone: string): LocalTime {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  const weekday = WEEKDAYS[get("weekday")] ?? "mon";

  let period: LocalTime["period"];
  if (hour >= 5 && hour < 11) period = "утро";
  else if (hour >= 11 && hour < 17) period = "день";
  else if (hour >= 17 && hour < 22) period = "вечер";
  else period = "ночь";

  return {
    minutes: hour * 60 + minute,
    weekday,
    isWeekend: weekday === "sat" || weekday === "sun",
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    date: new Intl.DateTimeFormat("ru-RU", { timeZone, weekday: "long", day: "numeric", month: "long" }).format(now),
    period,
  };
}

/** Отрезок, в который попадает момент `minutes`. Отрезки через полночь (from > to) поддерживаются. */
export function findSlot(slots: RoutineSlot[], minutes: number): RoutineSlot | undefined {
  return slots.find((s) => {
    const from = toMinutes(s.from);
    const to = toMinutes(s.to);
    return from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
  });
}

export function slotsFor(routine: DailyRoutine, isWeekend: boolean): RoutineSlot[] {
  return isWeekend ? routine.weekend : routine.weekdays;
}

export interface NowDescription extends LocalTime {
  /** Чем занята Мико сейчас */
  self: { title: string; activity: string };
  /** Чем обычно занят каждый друг в это время */
  friends: { name: string; title: string; activity: string }[];
  /** Ритуалы сегодняшнего дня недели (и «любого дня») */
  rituals: string[];
}

export function describeNow(now: Date, persona: Persona = PERSONA): NowDescription {
  const t = getLocalTime(now, persona.timezone);
  const self = findSlot(slotsFor(persona.routine, t.isWeekend), t.minutes);
  return {
    ...t,
    self: { title: self?.title ?? "обычные дела", activity: self?.activity ?? "занимается обычными делами" },
    friends: persona.friends.map((f) => {
      const slot = findSlot(slotsFor(f.routine, t.isWeekend), t.minutes);
      return { name: f.name, title: slot?.title ?? "свои дела", activity: slot?.activity ?? "занят своими делами" };
    }),
    rituals: persona.weeklyRituals.filter((r) => r.day === t.weekday || r.day === "any").map((r) => r.text),
  };
}

/** Компактный список «07:30 подъём и кофе → 08:30 дорога в вуз → …» для промпта. */
export function compactRoutine(slots: RoutineSlot[]): string {
  return slots.map((s) => `${s.from} ${s.title}`).join(" → ");
}
