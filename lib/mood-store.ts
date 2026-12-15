import { prisma } from "@/lib/prisma";
import { applyMoodDelta, decayMood } from "@/lib/mood";
import { ensureSingletons } from "@/lib/state";

/** Работа с настроением в БД: сдвиг с записью причины и затухание со временем. */

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export async function shiftMood(deltaValence: number, deltaEnergy: number, reason: string) {
  const { mood } = await ensureSingletons();
  const next = applyMoodDelta(
    mood,
    clamp(deltaValence, -0.3, 0.3),
    clamp(deltaEnergy, -0.3, 0.3),
  );
  if (next.valence === mood.valence && next.energy === mood.energy) return;
  await prisma.$transaction([
    prisma.mood.update({ where: { id: 1 }, data: { ...next, reason } }),
    prisma.moodHistory.create({ data: { ...next, reason } }),
  ]);
}

/** За каждый прошедший час настроение делает шаг к базовому (не больше 24 шагов). */
export async function decayMoodByTime() {
  const { mood } = await ensureSingletons();
  const hours = Math.min(24, Math.floor((Date.now() - mood.updatedAt.getTime()) / 3_600_000));
  if (hours < 1) return;
  let cur = { valence: mood.valence, energy: mood.energy };
  for (let i = 0; i < hours; i++) cur = decayMood(cur);
  if (Math.abs(cur.valence - mood.valence) < 0.01 && Math.abs(cur.energy - mood.energy) < 0.01) return;
  const reason = "Со временем настроение вернулось к обычному";
  await prisma.$transaction([
    prisma.mood.update({ where: { id: 1 }, data: { ...cur, reason } }),
    prisma.moodHistory.create({ data: { ...cur, reason } }),
  ]);
}
