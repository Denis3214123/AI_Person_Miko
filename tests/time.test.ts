import { describe, expect, it } from "vitest";
import { dayKey, dayLabel, formatClock } from "@/app/_components/time";

describe("время сообщений", () => {
  const noon = new Date(2026, 11, 14, 12, 0, 0); // локальные дата и время
  it("часы и минуты в формате ЧЧ:ММ", () => {
    expect(formatClock(new Date(2026, 11, 14, 9, 5).toISOString())).toMatch(/^09[:.]05$/);
  });
  it("пустое или битое значение даёт пустую строку", () => {
    expect(formatClock(undefined)).toBe("");
    expect(formatClock("не дата")).toBe("");
  });
  it("Сегодня / Вчера / дата", () => {
    expect(dayLabel(new Date(2026, 11, 14, 8, 0).toISOString(), noon.getTime())).toBe("Сегодня");
    expect(dayLabel(new Date(2026, 11, 13, 20, 0).toISOString(), noon.getTime())).toBe("Вчера");
    expect(dayLabel(new Date(2026, 11, 10, 20, 0).toISOString(), noon.getTime())).toBe("10 декабря");
  });
  it("год показывается только для другого года", () => {
    expect(dayLabel(new Date(2025, 11, 10, 20, 0).toISOString(), noon.getTime())).toContain("2025");
  });
  it("смена дня определяется по календарному дню зрителя", () => {
    const a = new Date(2026, 11, 14, 23, 59).toISOString();
    const b = new Date(2026, 11, 15, 0, 1).toISOString();
    expect(dayKey(a)).not.toBe(dayKey(b));
    expect(dayKey(a)).toBe(dayKey(new Date(2026, 11, 14, 0, 1).toISOString()));
  });
});
