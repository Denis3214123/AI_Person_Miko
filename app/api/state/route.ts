import { prisma } from "@/lib/prisma";
import { loadCharacterState } from "@/lib/state";
import { moodShortLabel } from "@/lib/mood";
import { PERSONA } from "@/lib/persona";
import { refreshNews } from "@/lib/news";
import { describeNow } from "@/lib/routine";

/**
 * GET /api/state — всё, что нужно интерфейсу, чтобы показать «живое» состояние Мико:
 * настроение, друзей, память, события, новости, адаптацию и последние сообщения.
 */
export async function GET(): Promise<Response> {
  try {
    void refreshNews().catch(() => {}); // в фоне, не задерживает ответ
    const state = await loadCharacterState();
    const recent = await prisma.message.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const [moodHistory, adaptationHistory] = await Promise.all([
      prisma.moodHistory.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
      prisma.adaptationHistory.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
    ]);

    const now = describeNow(new Date());

    let topicWeights: Record<string, number> = {};
    try {
      topicWeights = JSON.parse(state.adaptation.topicWeights);
    } catch {
      /* битый JSON в БД не должен ронять интерфейс */
    }

    return Response.json({
      persona: {
        name: PERSONA.name,
        age: PERSONA.age,
        city: PERSONA.city,
        profession: PERSONA.profession.split(" (")[0], // коротко для интерфейса
        friends: PERSONA.friends.map((f) => ({
          ...f,
          lastEvent: state.friendUpdates.find((u) => u.name === f.name)?.title ?? null,
          nowTitle: now.friends.find((x) => x.name === f.name)?.title ?? null,
        })),
      },
      now: { time: now.time, period: now.period, title: now.self.title, activity: now.self.activity },
      mood: {
        valence: state.mood.valence,
        energy: state.mood.energy,
        reason: state.mood.reason,
        label: moodShortLabel(state.mood.valence, state.mood.energy),
      },
      adaptation: {
        initiative: state.adaptation.initiative,
        formality: state.adaptation.formality,
        topicWeights,
      },
      moodHistory: moodHistory.map((h) => ({
        id: h.id,
        valence: h.valence,
        energy: h.energy,
        reason: h.reason,
        createdAt: h.createdAt.toISOString(),
      })),
      adaptationHistory: adaptationHistory.map((h) => ({
        id: h.id,
        field: h.field,
        reason: h.reason,
        createdAt: h.createdAt.toISOString(),
      })),
      userFacts: state.userFacts.map((f) => ({ id: f.id, text: f.text, category: f.category })),
      lifeEvents: state.lifeEvents.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        participants: e.participants,
        tag: e.tag,
        createdAt: e.createdAt.toISOString(),
      })),
      news: state.news.map((n) => ({
        id: n.id,
        title: n.title,
        source: n.source,
        link: n.link,
        publishedAt: n.publishedAt.toISOString(),
      })),
      messages: recent.reverse().map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (e) {
    console.error("[state] ошибка", e);
    return Response.json(
      { code: "DB_ERROR", error: "Не удалось прочитать состояние из базы данных." },
      { status: 500 },
    );
  }
}
