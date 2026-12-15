import { prisma } from "@/lib/prisma";
import { askJson } from "@/lib/llm";
import { shiftMood } from "@/lib/mood-store";
import { applyAdaptationChange } from "@/lib/adaptation";

/**
 * Разбор одного обмена репликами (после ответа Мико).
 * Одна служебная задача для модели возвращает три вещи:
 *  1) новые факты о пользователе -> UserFact (память);
 *  2) как реплика повлияла на настроение Мико -> Mood + MoodHistory (с причиной);
 *  3) явные просьбы о стиле общения -> Adaptation + AdaptationHistory (малыми шагами).
 * Код сам ограничивает всё, что вернула модель: ей доверяем смысл, но не границы.
 */

const INSTRUCTIONS = `АНАЛИЗ ДИАЛОГА. Ты помощник, который разбирает реплику собеседника в чате с персонажем по имени Мико.
Верни ТОЛЬКО JSON без пояснений и без markdown:
{
  "facts": ["..."],
  "mood": {"valence": 0, "energy": 0, "reason": "..."},
  "style": {"formality": 0, "initiative": 0, "topics": {}}
}
Правила:
- facts: только устойчивые факты о САМОМ собеседнике, которые он прямо сообщил (где живёт, чем занимается, что любит, семья, планы). Коротко, от третьего лица («Живёт в Бельгии»). Не выдумывай и не делай выводов. Если новых фактов нет, верни [].
- mood: как реплика собеседника повлияла бы на настроение Мико. valence от -0.3 до 0.3 (грубость и холодность отрицательно, тепло и доброта положительно), energy от -0.3 до 0.3 (длинный тяжёлый разговор отнимает силы, живой и весёлый добавляет). reason: одна короткая фраза по-русски, почему. Если ничего не изменилось, верни нули и reason "без изменений".
- ВАЖНО: если в реплике есть оскорбление, унижение, насмешка, угроза или явное желание испортить настроение — valence должен быть отрицательным (до -0.3), даже если тон кажется шутливым. Не ставь положительный valence на грубые сообщения.
- style: ТОЛЬКО если собеседник ЯВНО попросил изменить манеру общения. formality: -1 (проще, неформальнее), 1 (формальнее, сдержаннее), 0 если просьбы нет. initiative: 1 (чаще сам заводи темы), -1 (реже), 0 если просьбы нет. topics: объект вида {"кино": 1} (1 = говорить об этом больше, -1 = меньше), иначе {}.`;

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export async function analyzeExchange(userText: string, assistantText: string): Promise<void> {
  const raw = await askJson(
    INSTRUCTIONS,
    `Реплика собеседника:\n${userText}\n\nОтвет Мико:\n${assistantText}`,
  );
  if (!raw || typeof raw !== "object") return;
  const data = raw as { facts?: unknown; mood?: Record<string, unknown>; style?: Record<string, unknown> };

  // 1) память
  if (Array.isArray(data.facts)) {
    const facts = data.facts
      .filter((f): f is string => typeof f === "string")
      .map((f) => f.trim().slice(0, 140))
      .filter((f) => f.length >= 3)
      .slice(0, 3);
    for (const text of facts) {
      await prisma.userFact.upsert({ where: { text }, create: { text }, update: {} });
    }
  }

  // 2) настроение
  if (data.mood) {
    let dv = num(data.mood.valence);
    const de = num(data.mood.energy);
    const reason = typeof data.mood.reason === "string" ? data.mood.reason.trim().slice(0, 140) : "";

    // Если настроение уже в минусе, положительные сдвиги восстанавливают его медленнее.
    if (dv > 0) {
      const current = await prisma.mood.findUnique({ where: { id: 1 } });
      if (current && current.valence < 0) {
        dv = dv * 0.5;
      }
    }

    if ((Math.abs(dv) > 0.01 || Math.abs(de) > 0.01) && reason) {
      await shiftMood(dv, de, `Разговор: ${reason}`);
    }
  }

  // 3) обратная связь по стилю (шаги маленькие, границы в lib/adaptation.ts)
  if (data.style) {
    const sign = (v: unknown) => Math.sign(num(v));
    const topicDeltas: Record<string, number> = {};
    if (data.style.topics && typeof data.style.topics === "object") {
      for (const [topic, v] of Object.entries(data.style.topics)) {
        const s = sign(v);
        if (s !== 0) topicDeltas[topic] = s * 0.2;
      }
    }
    await applyAdaptationChange(
      {
        formalityDelta: sign(data.style.formality) * 0.2,
        initiativeDelta: sign(data.style.initiative) * 0.1,
        topicDeltas,
      },
      `Просьба собеседника: «${userText.slice(0, 80)}»`,
    );
  }
}