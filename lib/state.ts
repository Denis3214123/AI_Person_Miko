import { prisma } from "@/lib/prisma";
import { BASE_ENERGY, BASE_VALENCE } from "@/lib/mood";
import { PERSONA } from "@/lib/persona";

/**
 * Загрузка «живого» состояния персонажа из БД.
 * Используется и в /api/chat (для промпта), и в /api/state (для интерфейса).
 */

export const DEFAULT_ADAPTATION = {
  initiative: 0.4,
  formality: 0,
  topicWeights: JSON.stringify({ кино: 1, музыка: 1, работа: 1, отношения: 1, новости: 1 }),
};

export const DEFAULT_MOOD = {
  valence: BASE_VALENCE,
  energy: BASE_ENERGY,
  reason: "Спокойное утро",
};

/**
 * Одиночные строки Mood и Adaptation (id=1) должны существовать всегда.
 * upsert с пустым update идемпотентен: если строка есть, ничего не меняется.
 */
export async function ensureSingletons() {
  const [mood, adaptation] = await Promise.all([
    prisma.mood.upsert({ where: { id: 1 }, create: { id: 1, ...DEFAULT_MOOD }, update: {} }),
    prisma.adaptation.upsert({ where: { id: 1 }, create: { id: 1, ...DEFAULT_ADAPTATION }, update: {} }),
  ]);
  return { mood, adaptation };
}

export async function loadCharacterState() {
  const { mood, adaptation } = await ensureSingletons();

  const [userFacts, lifeEvents, news] = await Promise.all([
    prisma.userFact.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.lifeEvent.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.newsItem.findMany({ orderBy: { publishedAt: "desc" }, take: 5 }),
  ]);

  // Память о друзьях выводится из событий: берём последнее событие с участием каждого
  const history = await prisma.lifeEvent.findMany({ orderBy: { createdAt: "desc" }, take: 40 });
  const friendUpdates = PERSONA.friends.flatMap((f) => {
    const e = history.find((ev) => ev.participants.includes(f.name));
    return e ? [{ name: f.name, title: e.title, description: e.description }] : [];
  });

  return { mood, adaptation, userFacts, lifeEvents, news, friendUpdates };
}
