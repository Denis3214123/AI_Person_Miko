import { describe, expect, it } from "vitest";
import { applyMoodDelta, decayMood, interpretMood, moodShortLabel } from "@/lib/mood";

describe("applyMoodDelta", () => {
  it("сдвигает значения", () => {
    expect(applyMoodDelta({ valence: 0, energy: 0 }, -0.25, 0.25)).toEqual({ valence: -0.25, energy: 0.25 });
  });
  it("не выходит за [-1, 1]", () => {
    expect(applyMoodDelta({ valence: 0.9, energy: -0.9 }, 0.5, -0.5)).toEqual({ valence: 1, energy: -1 });
  });
});

describe("decayMood", () => {
  it("тянет к базе: mood*0.9 + base*0.1", () => {
    const d = decayMood({ valence: -1, energy: 1 });
    expect(d.valence).toBeCloseTo(-0.88);
    expect(d.energy).toBeCloseTo(0.94);
  });
  it("в базовой точке ничего не меняет", () => {
    const d = decayMood({ valence: 0.2, energy: 0.4 });
    expect(d.valence).toBeCloseTo(0.2);
    expect(d.energy).toBeCloseTo(0.4);
  });
});

describe("интерпретация (женский род)", () => {
  it("раздражена и вымотана", () => {
    const t = interpretMood(-0.5, -0.5);
    expect(t).toContain("раздражена");
    expect(t).toContain("вымотана");
  });
  it("короткая подпись для интерфейса", () => {
    expect(moodShortLabel(0.5, -0.4)).toBe("в хорошем настроении, уставшая");
  });
});
