import { prisma } from "@/lib/prisma";
import { parseRss } from "@/lib/rss";

/**
 * Реальные новости города из RSS. Лента задаётся в NEWS_RSS_URLS (через запятую),
 * по умолчанию Фонтанка. Обновляем не чаще раза в REFRESH_MS. Выдумывать новости
 * нельзя: сохраняем только то, что реально пришло из ленты (заголовок, ссылка, источник).
 */

const REFRESH_MS = 30 * 60_000;
const DEFAULT_FEEDS = "https://paperpaper.io/feed/?service"; 

let lastAttempt = 0;

export async function refreshNews(): Promise<void> {
  // не долбим ленту, даже если она недоступна
  if (Date.now() - lastAttempt < REFRESH_MS / 6) return;
  lastAttempt = Date.now();
  const last = await prisma.newsItem.findFirst({ orderBy: { fetchedAt: "desc" } });
  if (last && Date.now() - last.fetchedAt.getTime() < REFRESH_MS) return;

  const feeds = (process.env.NEWS_RSS_URLS || DEFAULT_FEEDS).split(",").map((s) => s.trim()).filter(Boolean);
  for (const url of feeds) {
    try {
        const res = await fetch(url, { 
        signal: AbortSignal.timeout(6000), 
        headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" } 
      });
      if (!res.ok) continue;
      const { source, items } = parseRss(await res.text());
      for (const it of items.slice(0, 15)) {
        await prisma.newsItem.upsert({
          where: { link: it.link },
          create: { title: it.title, link: it.link, source, publishedAt: it.publishedAt },
          update: {},
        });
      }
    } catch (e) {
      console.error("[news] лента недоступна:", url, e);
    }
  }
}
