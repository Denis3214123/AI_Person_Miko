/**
 * Снимок контекста, на основе которого Мико написала конкретный ответ.
 * Передаётся клиенту как metadata сообщения и показывается по кнопке «Почему так?».
 * В БД не хранится (схему мы не меняем), поэтому у сообщений прошлых сессий его нет.
 */
export interface ReplyContext {
  mood: { valence: number; energy: number; reason: string; label: string };
  adaptation: { initiative: number; formality: number };
  facts: string[];
  events: string[];
  news: { title: string; source: string; link: string }[];
}

export interface ChatMetadata {
  /** Когда сообщение отправлено (ISO, UTC) */
  createdAt?: string;
  context?: ReplyContext;
}
