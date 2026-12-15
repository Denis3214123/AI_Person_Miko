import { describe, expect, it } from "vitest";
import { parseRss } from "@/lib/rss";
import { feedbackToChange } from "@/lib/feedback-rules";

describe("parseRss", () => {
  const xml = `<rss><channel><title>Фонтанка</title>
    <item><title><![CDATA[Мост &amp; набережная]]></title><link>https://example.com/a</link><pubDate>Wed, 09 Dec 2026 10:00:00 +0300</pubDate></item>
    <item><title>Без ссылки</title><link>не-ссылка</link></item>
    <item><title>Второй</title><link>https://example.com/b</link></item>
  </channel></rss>`;
  it("берёт источник и валидные элементы", () => {
    const r = parseRss(xml);
    expect(r.source).toBe("Фонтанка");
    expect(r.items.map((i) => i.link)).toEqual(["https://example.com/a", "https://example.com/b"]);
    expect(r.items[0].title).toBe("Мост & набережная");
  });
});

describe("feedbackToChange", () => {
  const weights = { кино: 1, музыка: 1 };
  it("👎 слишком формально снижает формальность", () => {
    expect(feedbackToChange("down", "too_formal", "", weights).change).toEqual({ formalityDelta: -0.2 });
  });
  it("👎 слишком навязчиво снижает инициативу", () => {
    expect(feedbackToChange("down", "too_pushy", "", weights).change).toEqual({ initiativeDelta: -0.1 });
  });
  it("👎 без причины ничего не меняет", () => {
    expect(feedbackToChange("down", undefined, "", weights).change).toEqual({});
  });
  it("👍 повышает вес упомянутых тем", () => {
    expect(feedbackToChange("up", undefined, "Недавно смотрела кино", weights).change).toEqual({ topicDeltas: { кино: 0.1 } });
  });
});
