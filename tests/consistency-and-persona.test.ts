import { describe, expect, it } from "vitest";
import { resolveConsistency } from "@/lib/consistency";
import { buildSystemPrompt } from "@/lib/prompt-builder";

describe("resolveConsistency", () => {
  it("нет противоречия: сохраняем как есть", () => {
    expect(resolveConsistency({ contradicts: false, explanation: "" }, "текст")).toEqual({ action: "save", description: "текст" });
  });
  it("проверить не удалось: не блокируем", () => {
    expect(resolveConsistency(null, "текст")).toEqual({ action: "save", description: "текст" });
  });
  it("противоречие с объяснением: сохраняем с поправкой", () => {
    const r = resolveConsistency({ contradicts: true, explanation: "планы изменились" }, "текст");
    expect(r).toEqual({ action: "save", description: "текст (Поправка: планы изменились)" });
  });
  it("противоречие без объяснения: отбрасываем", () => {
    expect(resolveConsistency({ contradicts: true, explanation: "" }, "текст")).toEqual({ action: "skip" });
  });
});

describe("биография и друзья в промпте", () => {
  const prompt = buildSystemPrompt({
    mood: { valence: 0.2, energy: 0.4, reason: "Спокойное утро" },
    adaptation: { initiative: 0.4, formality: 0, topicWeights: "{}" },
    userFacts: [],
    recentLifeEvents: [{ title: "Рыбалка с Димой", description: "Два окуня", participants: "Дима", tag: "positive", createdAt: new Date() }],
    recentNews: [],
    friendUpdates: [{ name: "Дима", title: "Рыбалка с Димой", description: "Два окуня" }],
  });
  it("есть биография и интересы", () => {
    expect(prompt).toContain("Биография:");
    expect(prompt).toContain("Интересы:");
  });
  it("есть последнее известное про друга", () => {
    expect(prompt).toContain("Что последнее известно про друзей:");
    expect(prompt).toContain("- Дима: Рыбалка с Димой");
  });
});
