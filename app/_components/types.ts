/** Форма ответа GET /api/state (см. app/api/state/route.ts). */
export interface StateResponse {
  persona: {
    name: string;
    age: number;
    city: string;
    profession: string;
    friends: { name: string; role: string; relation: string; lastEvent: string | null; nowTitle: string | null }[];
  };
  /** Время и занятие Мико по её распорядку (время города персонажа) */
  now: { time: string; period: string; title: string; activity: string };
  mood: { valence: number; energy: number; reason: string; label: string };
  adaptation: {
    initiative: number;
    formality: number;
    topicWeights: Record<string, number>;
  };
  moodHistory: { id: string; valence: number; energy: number; reason: string; createdAt: string }[];
  adaptationHistory: { id: string; field: string; reason: string; createdAt: string }[];
  userFacts: { id: string; text: string; category: string }[];
  lifeEvents: {
    id: string;
    title: string;
    description: string;
    participants: string;
    tag: string;
    createdAt: string;
  }[];
  news: { id: string; title: string; source: string; link: string; publishedAt: string }[];
  messages: { id: string; role: string; content: string; createdAt: string }[];
}
