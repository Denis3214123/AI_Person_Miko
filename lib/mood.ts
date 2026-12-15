/**
 * Чистые функции настроения.
 * valence: -1 (плохо) .. +1 (отлично)
 * energy:  -1 (вымотана) .. +1 (бодра)
 */

export const BASE_VALENCE = 0.2;
export const BASE_ENERGY = 0.4;

// Затухание за один шаг (час). 0.97 — обида держится дольше.
const DECAY = 0.97;

export function clamp(n: number, min = -1, max = 1): number {
  return Math.max(min, Math.min(max, n));
}

export function applyMoodDelta(
  mood: { valence: number; energy: number },
  deltaValence: number,
  deltaEnergy: number,
): { valence: number; energy: number } {
  return {
    valence: clamp(mood.valence + deltaValence),
    energy: clamp(mood.energy + deltaEnergy),
  };
}

export function decayMood(
  mood: { valence: number; energy: number },
  baseValence = BASE_VALENCE,
  baseEnergy = BASE_ENERGY,
): { valence: number; energy: number } {
  return {
    valence: clamp(mood.valence * DECAY + baseValence * (1 - DECAY)),
    energy: clamp(mood.energy * DECAY + baseEnergy * (1 - DECAY)),
  };
}

export function valenceText(valence: number): string {
  if (valence <= -0.6) return "подавлена";
  if (valence <= -0.3) return "раздражена";
  if (valence < 0.3) return "спокойна";
  if (valence < 0.6) return "в хорошем настроении";
  return "в отличном настроении";
}

export function energyText(energy: number): string {
  if (energy <= -0.6) return "совсем вымотана";
  if (energy <= -0.3) return "уставшая";
  if (energy < 0.3) return "в меру бодрая";
  if (energy < 0.6) return "бодрая";
  return "очень бодрая";
}

export function interpretMood(valence: number, energy: number): string {
  return `${valenceText(valence)}, ${energyText(energy)}`;
}

export function moodShortLabel(valence: number, energy: number): string {
  return `${valenceText(valence)}, ${energyText(energy)}`;
}

export function moodStyleHint(valence: number, energy: number): string {
  const parts: string[] = [];

  if (valence <= -0.5) {
    parts.push(
      "ты явно не в духе: отвечай короче и суше, без тёплых обращений и без инициативы; не шути, если тебя не развеселили",
    );
  } else if (valence <= -0.3) {
    parts.push("настроение плохое: говори сдержанно, без восторгов, можно коротко и сухо");
  } else if (valence >= 0.3) {
    parts.push("настроение хорошее: говори теплее, можешь пошутить и задать встречный вопрос");
  } else {
    parts.push("говори ровно и дружелюбно");
  }

  if (energy <= -0.3) {
    parts.push("ты уставшая: фразы короткие, без длинных рассуждений");
  } else if (energy >= 0.3) {
    parts.push("ты бодрая: можешь писать чуть развёрнутее");
  }

  return parts.join("; ") + ".";
}