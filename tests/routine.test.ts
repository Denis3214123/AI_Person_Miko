import { describe, expect, it } from "vitest";
import { PERSONA } from "@/lib/persona";
import { compactRoutine, describeNow, findSlot, getLocalTime, toMinutes } from "@/lib/routine";
import { buildSystemPrompt } from "@/lib/prompt-builder";

// Декабрь: Москва/Петербург UTC+3 без перехода на летнее время.
const MON_12_00 = new Date("2026-12-14T09:00:00Z"); // понедельник 12:00
const SAT_14_00 = new Date("2026-12-12T11:00:00Z"); // суббота 14:00

describe("время города персонажа", () => {
  it("считается по часовому поясу города, а не сервера", () => {
    const t = getLocalTime(new Date("2026-12-14T22:30:00Z"), PERSONA.timezone); // UTC ещё понедельник
    expect(t.time).toBe("01:30");
    expect(t.weekday).toBe("tue");
    expect(t.period).toBe("ночь");
  });
  it("выходные определяются по дню недели", () => {
    expect(getLocalTime(SAT_14_00, PERSONA.timezone).isWeekend).toBe(true);
    expect(getLocalTime(MON_12_00, PERSONA.timezone).isWeekend).toBe(false);
  });
});

describe("распорядок дня", () => {
  it("будний день: Мико на парах, друзья заняты своим", () => {
    const n = describeNow(MON_12_00);
    expect(n.self.title).toBe("пары");
    expect(n.friends.find((f) => f.name === "Дима")?.title).toBe("сессии записи");
    expect(n.friends.find((f) => f.name === "Аня")?.title).toBe("пары на журфаке");
  });
  it("выходной: Дима на рыбалке", () => {
    const n = describeNow(SAT_14_00);
    expect(n.self.title).toBe("обед");
    expect(n.friends.find((f) => f.name === "Дима")?.title).toBe("рыбалка");
  });
  it("отрезок через полночь работает с обеих сторон", () => {
    // 23:45 и 00:30 по Москве: «перед сном» (23:30–01:00)
    expect(describeNow(new Date("2026-12-14T20:45:00Z")).self.title).toBe("перед сном");
    expect(describeNow(new Date("2026-12-14T21:30:00Z")).self.title).toBe("перед сном");
    // 03:30: спит (01:00–07:30)
    expect(describeNow(new Date("2026-12-15T00:30:00Z")).self.title).toBe("спит");
  });
  it("ритуалы привязаны к дню недели", () => {
    const wed = describeNow(new Date("2026-12-16T15:00:00Z")); // среда 18:00
    expect(wed.rituals.some((r) => r.includes("кино с Леной"))).toBe(true);
    const mon = describeNow(MON_12_00);
    expect(mon.rituals.some((r) => r.includes("кино с Леной"))).toBe(false);
    expect(mon.rituals.some((r) => r.includes("рыбалку или барбекю"))).toBe(true); // «any»
  });
  it("суточное покрытие: любая минута попадает в какой-то отрезок (у Мико и у друзей)", () => {
    const all = [PERSONA.routine, ...PERSONA.friends.map((f) => f.routine)];
    for (const r of all) {
      for (const slots of [r.weekdays, r.weekend]) {
        for (let m = 0; m < 1440; m++) expect(findSlot(slots, m), `минута ${m}`).toBeDefined();
      }
    }
  });
  it("отрезки не пересекаются (в каждой минуте ровно один)", () => {
    const all = [PERSONA.routine, ...PERSONA.friends.map((f) => f.routine)];
    for (const r of all) {
      for (const slots of [r.weekdays, r.weekend]) {
        for (let m = 0; m < 1440; m += 5) {
          const hits = slots.filter((s) => {
            const from = toMinutes(s.from), to = toMinutes(s.to);
            return from <= to ? m >= from && m < to : m >= from || m < to;
          });
          expect(hits.length, `минута ${m}`).toBe(1);
        }
      }
    }
  });
});

describe("распорядок в промпте", () => {
  const base = {
    mood: { valence: 0.2, energy: 0.4, reason: "Спокойное утро" },
    adaptation: { initiative: 0.4, formality: 0, topicWeights: "{}" },
    userFacts: [], recentLifeEvents: [], recentNews: [],
  };
  const prompt = buildSystemPrompt({ ...base, now: MON_12_00 });
  it("раздел «Сейчас» содержит время, занятие Мико и друзей", () => {
    expect(prompt).toContain("## Сейчас");
    expect(prompt).toContain("12:00");
    expect(prompt).toContain("Что обычно делают друзья в это время");
    expect(prompt).toContain("Лена —");
  });
  it("в «Кто ты» есть обычный день, ритуалы, места и детали друзей", () => {
    expect(prompt).toContain("Твой обычный день");
    expect(prompt).toContain(compactRoutine(PERSONA.routine.weekdays));
    expect(prompt).toContain("Любимые места:");
    expect(prompt).toContain("Подробнее:");
  });
  it("честно оговаривает, что распорядок примерный", () => {
    expect(prompt).toContain("Распорядок примерный");
  });
});
