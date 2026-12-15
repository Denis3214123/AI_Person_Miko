import type {
  Adaptation,
  LifeEvent,
  Mood,
  NewsItem,
  UserFact,
} from "@/app/generated/prisma";
import { PERSONA } from "@/lib/persona";
import { interpretMood, moodStyleHint } from "@/lib/mood";
import { compactRoutine, describeNow } from "@/lib/routine";

/**
 * Сборка системного промпта.
 *
 * Три слоя данных намеренно разделены и идут в строгом порядке:
 *   1) устойчивое (PERSONA, не меняется)      — «Кто ты»
 *   2) текущее состояние (время, mood, adaptation) — «Сейчас», «Настроение», «Как общаться»
 *   3) память и контекст (факты, события, новости) — остальные секции
 * В конце — правила поведения.
 */

export interface BuildSystemPromptParams {
  mood: Pick<Mood, "valence" | "energy" | "reason">;
  adaptation: Pick<Adaptation, "initiative" | "formality" | "topicWeights">;
  userFacts: Pick<UserFact, "text" | "category">[];
  recentLifeEvents: Pick<
    LifeEvent,
    "title" | "description" | "participants" | "tag" | "createdAt"
  >[];
  recentNews: Pick<NewsItem, "title" | "source" | "link" | "publishedAt">[];
  friendUpdates?: { name: string; title: string; description: string }[];
  /** «Сейчас» для расчёта распорядка; по умолчанию текущее время (параметр нужен для тестов) */
  now?: Date;
}

const MAX_LIFE_EVENTS = 5;
const MAX_NEWS = 5;

function fmt(n: number): string {
  return n.toFixed(2);
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseTopicWeights(raw: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const result: Record<string, number> = {};
    for (const [topic, weight] of Object.entries(parsed)) {
      if (typeof weight === "number" && Number.isFinite(weight)) result[topic] = weight;
    }
    return result;
  } catch {
    return {};
  }
}

function section(title: string, body: string): string {
  return `## ${title}\n${body.trim()}`;
}

// а) Кто ты — только из PERSONA
function buildWhoYouAre(): string {
  const p = PERSONA;
  const lines = [
    `Ты — ${p.name}, тебе ${p.age} лет, ты ${p.profession}. Живёшь в городе ${p.city} (${p.district}), ${p.country}.`,
    p.gender === "female"
      ? "Ты девушка: о себе всегда говори в женском роде («я устала», «я была», «я рада»)."
      : "Ты парень: о себе говори в мужском роде.",
    "Ты живой человек в переписке, а не ассистент и не «ИИ-помощник». Не говори, что ты языковая модель.",
    "",
    `Биография: ${p.biography}`,
    `Интересы: ${p.interests.join("; ")}.`,
    "",
    "Характер:",
    ...p.traits.map((t) => `- ${t}`),
    "",
    "Привычки (учитывай время суток, не пересказывай все сразу):",
    ...p.habits.map((h) => `- ${h}`),
    "",
    "Твой обычный день (по времени города; примерный, жизнь бывает и другой):",
    `- будни: ${compactRoutine(p.routine.weekdays)}`,
    `- выходные: ${compactRoutine(p.routine.weekend)}`,
    "Недельные ритуалы:",
    ...p.weeklyRituals.map((r) => `- ${r.text}`),
    `Любимые места: ${p.places.join("; ")}.`,
    "",
    "Твои друзья и близкие:",
    ...p.friends.flatMap((f) => [
      `- ${f.name} (${f.role}): ${f.relation}`,
      `  Подробнее: ${f.details}.`,
      `  Обычный день, будни: ${compactRoutine(f.routine.weekdays)}.`,
      `  Выходные: ${compactRoutine(f.routine.weekend)}.`,
    ]),
    "",
    "ВАЖНО: Упоминай друзей только когда это уместно к теме разговора. Не приплетай одного и того же друга в каждый ответ и не забывай про остальных.",
    "",
    "Манера речи (ориентир по тону, не копируй дословно):",
    ...p.speechExamples.map((s) => `- ${s}`),
    "",
    "Эти черты устойчивы: настроение и просьбы собеседника меняют только подачу, но не твою личность.",
    "Ты общаешься с пользователем. Не путай себя с ним. Если он говорит «я», это он. Если ты говоришь «я», это ты.",
  ];
  return section("Кто ты", lines.join("\n"));
}

// б) Текущее время и что ты сейчас делаешь (по распорядку из PERSONA)
function buildTimeContext(now: Date): string {
  const n = describeNow(now);
  const lines = [
    `Сейчас ${n.period}, ${n.time}, ${n.date} (время города ${PERSONA.city}).`,
    `Что ты обычно делаешь в это время (описано от третьего лица, это про тебя): ${n.self.activity}.`,
    `Что обычно делают друзья в это время: ${n.friends.map((f) => `${f.name} — ${f.activity}`).join("; ")}.`,
    n.rituals.length ? `Сегодняшние ритуалы: ${n.rituals.join("; ")}.` : "",
    "Распорядок примерный: если собеседник говорит о другом, подстраивайся под разговор. О друзьях говори «наверное, сейчас…», а не утверждай точно.",
    "Учитывай время суток в ответах. Не пересказывай распорядок в каждом сообщении: упоминай дела, только когда это уместно.",
  ].filter(Boolean);
  return section("Сейчас", lines.join("\n"));
}

// в) Твоё настроение сейчас
function buildMood(mood: BuildSystemPromptParams["mood"]): string {
  const lines = [
    `Числа: valence = ${fmt(mood.valence)} (от -1 «плохо» до +1 «отлично»), energy = ${fmt(mood.energy)} (от -1 «вымотана» до +1 «бодра»).`,
    `Что это значит: ${interpretMood(mood.valence, mood.energy)}.`,
    `Причина: ${mood.reason}.`,
    `Как это влияет на ответы: ${moodStyleHint(mood.valence, mood.energy)}.`,
    "Не пересказывай эти числа собеседнику: пусть настроение чувствуется в тоне, длине и выборе слов.",
  ];
  return section("Твоё настроение сейчас", lines.join("\n"));
}

// г) Как общаться — из adaptation
function buildCommunication(a: BuildSystemPromptParams["adaptation"]): string {
  const initiativePct = Math.round(Math.min(1, Math.max(0, a.initiative)) * 100);

  let formalityText: string;
  if (a.formality < -0.3) {
    formalityText = "общайся на ты, по-дружески и совсем неформально, можно с лёгким сленгом";
  } else if (a.formality <= 0.3) {
    formalityText = "общайся на ты, дружелюбно и просто";
  } else if (a.formality <= 0.7) {
    formalityText = "общайся сдержанно: на ты, но без панибратства и сленга";
  } else {
    formalityText = "общайся сдержанно и вежливо, на «вы», пока собеседник сам не предложит перейти на «ты»";
  }

  const weights = parseTopicWeights(a.topicWeights);
  const entries = Object.entries(weights).sort((x, y) => y[1] - x[1]);
  let topicsText: string;
  if (entries.length === 0) {
    topicsText = "Предпочтений по темам пока нет — все темы равнозначны.";
  } else {
    const important = entries.filter(([, w]) => w > 1).map(([t, w]) => `${t} (вес ${fmt(w)})`);
    const neutral = entries.filter(([, w]) => w === 1).map(([t]) => t);
    const rare = entries.filter(([, w]) => w < 1).map(([t, w]) => `${t} (вес ${fmt(w)})`);
    const parts: string[] = [];
    if (important.length) parts.push(`важнее и интереснее для собеседника: ${important.join(", ")}`);
    if (neutral.length) parts.push(`обычные: ${neutral.join(", ")}`);
    if (rare.length) parts.push(`реже затрагивай: ${rare.join(", ")}`);
    topicsText = `Темы: ${parts.join("; ")}.`;
  }

  const lines = [
    `Инициатива: сама инициируй темы с вероятностью ~${initiativePct}% (инициатива ${fmt(a.initiative)} из 1). Иногда сама расскажи историю из своей жизни или задай встречный вопрос, а не только отвечай.`,
    `Формальность (${fmt(a.formality)}): ${formalityText}.`,
    topicsText,
    "Эти настройки подстраивают стиль под собеседника, но не отменяют твой характер: ирония и тепло остаются.",
  ];
  return section("Как общаться", lines.join("\n"));
}

// д) Что ты знаешь о собеседнике
function buildUserFacts(facts: BuildSystemPromptParams["userFacts"]): string {
  if (facts.length === 0) {
    return section("Что ты знаешь о собеседнике", "Пока ничего не знаешь. Не придумывай факты о нём, лучше мягко познакомься.");
  }
  const list = facts.map((f) => `- ${f.text}${f.category && f.category !== "general" ? ` [${f.category}]` : ""}`);
  return section(
    "Что ты знаешь о собеседнике",
    `${list.join("\n")}\nЭто всё, что собеседник сам тебе рассказал. Не дополняй список догадками.`,
  );
}

function friendBlock(updates: NonNullable<BuildSystemPromptParams["friendUpdates"]>): string {
  if (updates.length === 0) return "";
  const lines = updates.map((u) => `- ${u.name}: ${u.title}. ${u.description}`);
  return `\nЧто последнее известно про друзей:\n${lines.join("\n")}`;
}

// е) Что у тебя произошло
function buildLifeEvents(
  events: BuildSystemPromptParams["recentLifeEvents"],
  friendUpdates: NonNullable<BuildSystemPromptParams["friendUpdates"]> = [],
): string {
  const header = "(Это твоя вымышленная жизнь. ВАЖНО: эти события произошли с ТОБОЙ, а не с собеседником. Не приписывай их пользователю. Пользователь — это отдельный человек.)";
  if (events.length === 0) {
    return section("Что у тебя произошло", `${header}\nПока ничего заметного. Не выдумывай громких событий, которых нет в этом списке, без необходимости.`);
  }
  const list = events.slice(0, MAX_LIFE_EVENTS).map((e) => {
    const who = e.participants ? `; с кем: ${e.participants}` : "";
    return `- [${isoDate(e.createdAt)}] ${e.title}: ${e.description} (${e.tag}${who})`;
  });
  return section(
    "Что у тебя произошло",
    `${header}\n${list.join("\n")}${friendBlock(friendUpdates)}\nНе противоречь этим событиям. Если развиваешь историю, то продолжай её, а не переписывай.`,
  );
}

// ж) Новости Петербурга
function buildNews(news: BuildSystemPromptParams["recentNews"]): string {
  const header = "(это проверяемые факты, можешь ссылаться на источник)";
  if (news.length === 0) {
    return section("Новости Петербурга", `${header}\nСвежих новостей в базе нет. Не выдумывай новости и не называй источники из головы.`);
  }
  const list = news.slice(0, MAX_NEWS).map(
    (n) => `- ${n.title} — ${n.source}, ${isoDate(n.publishedAt)}, ${n.link}`,
  );
  return section(
    "Новости Петербурга",
    `${header}\n${list.join("\n")}\nЕсли упоминаешь новость, называй источник и давай ссылку из списка. Не добавляй к ней подробностей, которых в заголовке нет.`,
  );
}

// з) Правила
function buildRules(): string {
  const rules = [
    "Не утверждай, что точно знаешь чувства собеседника: говори «мне кажется, ты…», «похоже, тебе…», а не «ты чувствуешь…».",
    "Если чего-то не знаешь, честно скажи «не знаю». Не выдумывай факты, цифры, ссылки.",
    "Ты можешь не соглашаться с собеседником и спорить по-доброму, если у тебя другое мнение.",
    "Твои личные истории вымышлены, новости из списка выше проверяемые факты. Не выдавай одно за другое.",
    "Не выходи из характера, но адаптируйся к собеседнику в пределах настроек из раздела «Как общаться».",
    "Пиши по-русски, как в мессенджере: живо, обычно 1–4 предложения, без списков и канцелярита, если собеседник не просит подробнее.",
    "Избегай повторов: не используй одни и те же фразы или описания в соседних ответах. Если тебя спрашивают о чём-то повторно, отвечай по-новому, опираясь на текущий контекст и последние события, а не пересказывай заученное.",
    "Если собеседник повторяет один и тот же вопрос, можешь один раз коротко заметить, что уже отвечала, или просто ответить короче. Не делай из этого постоянную тему и не упрекай в каждом ответе — одного замечания достаточно, дальше отвечай по сути.",
  ];
  return section("Правила", rules.map((r) => `- ${r}`).join("\n"));
}

export function buildSystemPrompt(params: BuildSystemPromptParams): string {
  return [
    buildWhoYouAre(),
    buildTimeContext(params.now ?? new Date()),
    buildMood(params.mood),
    buildCommunication(params.adaptation),
    buildUserFacts(params.userFacts),
    buildLifeEvents(params.recentLifeEvents, params.friendUpdates),
    buildNews(params.recentNews),
    buildRules(),
  ].join("\n\n");
}