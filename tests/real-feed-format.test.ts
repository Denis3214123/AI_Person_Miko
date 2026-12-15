import { describe, expect, it } from "vitest";
import { parseRss } from "@/lib/rss";

// Фрагмент настоящей ленты https://www.fontanka.ru/rss-feeds/rss.xml (сокращён):
// неймспейсы, лишние пробелы в заголовках, несколько <enclosure>, <guid>, <category>.
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
 <channel>
  <title>ФОНТАНКА.ру - новости Санкт-Петербурга</title>
  <link>https://www.fontanka.ru</link>
  <atom:link href="https://www.fontanka.ru/rss-feeds/rss.xml" rel="self" type="application/rss+xml"></atom:link>
  <image><url>https://www.fontanka.ru/logo.png</url><title>ФОНТАНКА.ру</title><link>https://www.fontanka.ru</link></image>
  <item>
   <title>На Неве замечен первый предвестник ледостава </title>
   <link>https://www.fontanka.ru/2026/12/13/76829719/</link>
   <pubDate>Sun, 13 Dec 2026 11:16:00 +0000</pubDate>
   <author>Виктория Трофимова</author>
   <guid isPermaLink="false">76829719</guid>
   <enclosure url="https://example.com/a.jpg" type="image/jpeg"></enclosure>
   <enclosure url="https://example.com/b.jpg" type="image/jpeg"></enclosure>
   <category>Город</category>
   <description><![CDATA[<p></p>]]></description>
  </item>
  <item>
   <title>«Отморозили себе всё, что можно». Впечатления от концерта смазал путь до метро </title>
   <link>https://www.fontanka.ru/2026/12/13/76829861/</link>
   <pubDate>Sun, 13 Dec 2026 13:27:00 +0000</pubDate>
   <guid isPermaLink="false">76829861</guid>
   <category>Город</category>
  </item>
 </channel>
</rss>`;

describe("парсер на формате настоящей ленты Фонтанки", () => {
  const r = parseRss(xml);
  it("источник берётся из заголовка канала, а не из <image>", () => {
    expect(r.source).toBe("ФОНТАНКА.ру - новости Санкт-Петербурга");
  });
  it("читает оба сюжета, заголовки без лишних пробелов", () => {
    expect(r.items).toHaveLength(2);
    expect(r.items[0].title).toBe("На Неве замечен первый предвестник ледостава");
    expect(r.items[0].link).toBe("https://www.fontanka.ru/2026/12/13/76829719/");
  });
  it("дата публикации разобрана (UTC)", () => {
    expect(r.items[0].publishedAt.toISOString()).toBe("2026-12-13T11:16:00.000Z");
  });
});
