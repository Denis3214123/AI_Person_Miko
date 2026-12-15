import { prisma } from "@/lib/prisma";
import { askJson } from "@/lib/llm";
import { shiftMood } from "@/lib/mood-store";
import { resolveConsistency } from "@/lib/consistency";
import { PERSONA } from "@/lib/persona";

/**
 * Жизнь Мико идёт между разговорами. Если с последнего события прошло достаточно
 * времени (LIFE_EVENT_INTERVAL_HOURS, по умолчанию 6), при следующем сообщении
 * генерируется новое событие. Модель видит прошлые события и обязана им не противоречить.
 * Событие сдвигает настроение, причина пишется в MoodHistory.
 */

const INTERVAL_MS = (Number(process.env.LIFE_EVENT_INTERVAL_HOURS) || 6) * 3_600_000;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const INSTRUCTIONS = `СОБЫТИЕ ИЗ ЖИЗНИ. Ты придумываешь небольшое бытовое событие из жизни вымышленного персонажа.
Персонаж: ${PERSONA.name}, ${PERSONA.age}, ${PERSONA.profession}, ${PERSONA.city} (${PERSONA.district}).
Друзья: ${PERSONA.friends.map((f) => `${f.name} (${f.role}: ${f.relation})`).join("; ")}.
Верни ТОЛЬКО JSON без пояснений:
{"title":"...","description":"...","participants":"","tag":"positive|neutral|negative","moodDeltaValence":0,"moodDeltaEnergy":0}
Правила: событие небольшое и правдоподобное (работа в студии, встреча с другом, погода, кино, рыбалка), 1–2 предложения в description, по-русски.
participants: имя одного из друзей из списка или пустая строка. moodDeltaValence и moodDeltaEnergy от -0.3 до 0.3 и соответствуют тону события.
НЕ ПРОТИВОРЕЧЬ прошлым событиям из списка: если развиваешь историю, продолжай её (например, итог спора, результат поездки).`;

const CHECK = `ПРОВЕРКА СОГЛАСОВАННОСТИ. Тебе дают прошлые события вымышленного персонажа и новое событие.
Верни ТОЛЬКО JSON: {"contradicts": true или false, "explanation": "..."}
contradicts=true, если новое событие противоречит прошлым (отменяет уже случившееся, меняет итог, несовместимо с ним).
Если противоречия нет: contradicts=false, explanation="".
Если событие сознательно меняет историю и это можно честно объяснить (например, «планы изменились»), поставь contradicts=true и дай в explanation одну короткую фразу-объяснение от лица персонажа.`;

let lastSkippedAt = 0;

export async function maybeGenerateLifeEvent(): Promise<void> {
  if (Date.now() - lastSkippedAt < 10 * 60_000) return; // после отброшенного события не пробуем сразу снова
  const last = await prisma.lifeEvent.findFirst({ orderBy: { createdAt: "desc" } });
  if (last && Date.now() - last.createdAt.getTime() < INTERVAL_MS) return;

  const previous = await prisma.lifeEvent.findMany({ orderBy: { createdAt: "desc" }, take: 5 });
  const history = previous.length
    ? previous
        .reverse()
        .map((e) => `- ${e.title}: ${e.description}${e.participants ? ` (${e.participants})` : ""}`)
        .join("\n")
    : "(пока событий не было)";

  const raw = await askJson(INSTRUCTIONS, `Прошлые события (от старых к новым):\n${history}\n\nПридумай следующее событие.`);
  if (!raw || typeof raw !== "object") return;
  const e = raw as Record<string, unknown>;
  if (typeof e.title !== "string" || typeof e.description !== "string") return;

  const names = PERSONA.friends.map((f) => f.name);
  const participants = typeof e.participants === "string" && names.includes(e.participants.trim()) ? e.participants.trim() : "";
  const tag = e.tag === "positive" || e.tag === "negative" ? e.tag : "neutral";
  const dv = clamp(typeof e.moodDeltaValence === "number" ? e.moodDeltaValence : 0, -0.3, 0.3);
  const de = clamp(typeof e.moodDeltaEnergy === "number" ? e.moodDeltaEnergy : 0, -0.3, 0.3);
  const title = e.title.trim().slice(0, 80);

  // новая история не должна противоречить сохранённым событиям без объяснения
  const verdict = await askJson(CHECK, `Прошлые события:\n${history}\n\nНовое событие: ${title}. ${e.description}`);
  const decision = resolveConsistency(verdict, e.description.trim());
  if (decision.action === "skip") {
    lastSkippedAt = Date.now();
    return;
  }

  await prisma.lifeEvent.create({
    data: {
      title,
      description: decision.description.slice(0, 420),
      participants,
      tag,
      moodDeltaValence: dv,
      moodDeltaEnergy: de,
    },
  });
  await shiftMood(dv, de, `Событие: ${title}`);
}
