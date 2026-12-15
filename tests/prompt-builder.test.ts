import { describe, expect, it } from "vitest";
import { buildSystemPrompt, type BuildSystemPromptParams } from "@/lib/prompt-builder";

const base: BuildSystemPromptParams = {
  mood: { valence: -0.5, energy: -0.5, reason: "Не выспалась" },
  adaptation: { initiative: 0.7, formality: 0.5, topicWeights: '{"кино":1.6,"работа":0.4,"музыка":1}' },
  userFacts: [{ text: "Живёт в Бельгии", category: "general" }],
  recentLifeEvents: [
    { title: "Рыбалка с Димой", description: "Два окуня", participants: "Дима", tag: "positive", createdAt: new Date("2026-12-01T10:00:00Z") },
  ],
  recentNews: [
    { title: "Открыли мост", source: "Фонтанка", link: "https://example.com/1", publishedAt: new Date("2026-12-02T10:00:00Z") },
  ],
};

const order = [
  "## Кто ты",
  "## Сейчас",
  "## Твоё настроение сейчас",
  "## Как общаться",
  "## Что ты знаешь о собеседнике",
  "## Что у тебя произошло",
  "## Новости Петербурга",
  "## Правила",
];

describe("buildSystemPrompt", () => {
  const prompt = buildSystemPrompt({ ...base, now: new Date("2026-12-14T09:00:00Z") });

  it("разделы идут строго по порядку", () => {
    const idx = order.map((h) => prompt.indexOf(h));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
  it("Мико говорит о себе в женском роде", () => {
    expect(prompt).toContain("Мико");
    expect(prompt).toContain("женском роде");
  });
  it("настроение переведено в текст с причиной", () => {
    expect(prompt).toContain("ты раздражена");
    expect(prompt).toContain("ты вымотана");
    expect(prompt).toContain("Не выспалась");
  });
  it("адаптация: инициатива в процентах, темы по важности", () => {
    expect(prompt).toContain("~70%");
    expect(prompt).toContain("кино (вес 1.60)");
    expect(prompt).toContain("реже затрагивай: работа");
  });
  it("вымысел и факты помечены", () => {
    expect(prompt).toContain("Это твоя вымышленная жизнь");
    expect(prompt).toContain("Не приписывай их пользователю");
    expect(prompt).toContain("(это проверяемые факты, можешь ссылаться на источник)");
    expect(prompt).toContain("https://example.com/1");
  });
  it("пустые разделы честно сообщают, что данных нет", () => {
    const empty = buildSystemPrompt({ ...base, userFacts: [], recentLifeEvents: [], recentNews: [] });
    expect(empty).toContain("Пока ничего не знаешь");
    expect(empty).toContain("Свежих новостей в базе нет");
  });
  it("битый JSON весов тем не ломает сборку", () => {
    expect(() => buildSystemPrompt({ ...base, adaptation: { ...base.adaptation, topicWeights: "{oops" } })).not.toThrow();
  });
});
