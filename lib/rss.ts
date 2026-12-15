/** Чистый разбор RSS (без БД и сети), чтобы его можно было тестировать. */

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .trim();
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
}

export interface ParsedItem { title: string; link: string; publishedAt: Date }

export function parseRss(xml: string): { source: string; items: ParsedItem[] } {
  const channel = xml.split(/<item[\s>]/i)[0];
  const source = tag(channel, "title") || "RSS";
  const items: ParsedItem[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const title = tag(m[0], "title");
    const link = tag(m[0], "link");
    if (!title || !/^https?:\/\//.test(link)) continue;
    const t = Date.parse(tag(m[0], "pubDate"));
    items.push({ title: title.slice(0, 200), link, publishedAt: Number.isNaN(t) ? new Date() : new Date(t) });
  }
  return { source, items };
}
