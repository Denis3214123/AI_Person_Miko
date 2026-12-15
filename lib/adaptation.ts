import { prisma } from "@/lib/prisma";
import { DEFAULT_ADAPTATION, ensureSingletons } from "@/lib/state";

/**
 * Адаптация меняется только малыми шагами и в жёстких границах:
 * так обратная связь подстраивает стиль, но не ломает личность Мико.
 */
export const LIMITS = {
  initiative: { min: 0.1, max: 0.9 },
  formality: { min: -0.8, max: 0.8 },
  topic: { min: 0.3, max: 2 },
} as const;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

function parseWeights(raw: string): Record<string, number> {
  try {
    const p: unknown = JSON.parse(raw);
    if (p && typeof p === "object" && !Array.isArray(p)) {
      return Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "number")) as Record<string, number>;
    }
  } catch {
    /* битый JSON: начнём с пустого */
  }
  return {};
}

export interface AdaptationChange {
  initiativeDelta?: number;
  formalityDelta?: number;
  topicDeltas?: Record<string, number>;
}

/** Применяет сдвиги с ограничениями и пишет каждое изменение в AdaptationHistory. */
export async function applyAdaptationChange(change: AdaptationChange, reason: string) {
  const { adaptation } = await ensureSingletons();
  const history: { field: string; oldValue: string; newValue: string }[] = [];
  const data: { initiative?: number; formality?: number; topicWeights?: string } = {};

  if (change.initiativeDelta) {
    const next = round2(clamp(adaptation.initiative + change.initiativeDelta, LIMITS.initiative.min, LIMITS.initiative.max));
    if (next !== adaptation.initiative) {
      data.initiative = next;
      history.push({ field: "initiative", oldValue: String(adaptation.initiative), newValue: String(next) });
    }
  }
  if (change.formalityDelta) {
    const next = round2(clamp(adaptation.formality + change.formalityDelta, LIMITS.formality.min, LIMITS.formality.max));
    if (next !== adaptation.formality) {
      data.formality = next;
      history.push({ field: "formality", oldValue: String(adaptation.formality), newValue: String(next) });
    }
  }
  if (change.topicDeltas && Object.keys(change.topicDeltas).length > 0) {
    const weights = parseWeights(adaptation.topicWeights);
    const before = JSON.stringify(weights);
    for (const [topic, delta] of Object.entries(change.topicDeltas)) {
      const key = topic.trim().toLowerCase().slice(0, 30);
      if (!key) continue;
      weights[key] = round2(clamp((weights[key] ?? 1) + delta, LIMITS.topic.min, LIMITS.topic.max));
    }
    const after = JSON.stringify(weights);
    if (after !== before) {
      data.topicWeights = after;
      history.push({ field: "topicWeights", oldValue: adaptation.topicWeights, newValue: after });
    }
  }

  if (history.length === 0) return false;
  await prisma.$transaction([
    prisma.adaptation.update({ where: { id: 1 }, data }),
    ...history.map((h) => prisma.adaptationHistory.create({ data: { ...h, reason } })),
  ]);
  return true;
}

/** Полный сброс к значениям по умолчанию (с записью в историю). */
export async function resetAdaptation() {
  const { adaptation } = await ensureSingletons();
  const pairs: [string, string, string][] = [
    ["initiative", String(adaptation.initiative), String(DEFAULT_ADAPTATION.initiative)],
    ["formality", String(adaptation.formality), String(DEFAULT_ADAPTATION.formality)],
    ["topicWeights", adaptation.topicWeights, DEFAULT_ADAPTATION.topicWeights],
  ];
  const changed = pairs.filter(([, o, n]) => o !== n);
  await prisma.$transaction([
    prisma.adaptation.update({ where: { id: 1 }, data: DEFAULT_ADAPTATION }),
    ...changed.map(([field, oldValue, newValue]) =>
      prisma.adaptationHistory.create({ data: { field, oldValue, newValue, reason: "Сброс адаптации пользователем" } }),
    ),
  ]);
}
