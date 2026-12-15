"use client";

import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { Fragment, useEffect, useRef, useState } from "react";
import { Avatar } from "./_components/Avatar";
import { LeftPanel } from "./_components/LeftPanel";
import { RightPanel } from "./_components/RightPanel";
import type { StateResponse } from "./_components/types";
import { FeedbackBar, findSources, LinkedText, SourceCards, WhyPanel } from "./_components/MessageExtras";
import type { ChatMetadata } from "@/lib/types";
import { dayKey, dayLabel, formatClock, formatFull } from "./_components/time";

/**
 * Для не-2xx ответов useChat кладёт в error.message тело ответа.
 * Наш сервер отвечает JSON вида {code, error}: достаём из него читаемый текст.
 */
function friendlyError(error: Error): string {
  try {
    const parsed: unknown = JSON.parse(error.message);
    if (parsed && typeof parsed === "object" && "error" in parsed && typeof parsed.error === "string") {
      return parsed.error;
    }
  } catch {
    /* не JSON: покажем как есть */
  }
  return error.message || "Что-то пошло не так. Попробуйте ещё раз.";
}

async function fetchState(): Promise<StateResponse> {
  const res = await fetch("/api/state");
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function textOf(message: UIMessage): string {
  return message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
}

export default function Home() {
  const { messages, sendMessage, setMessages, regenerate, clearError, status, error } = useChat();
  const [input, setInput] = useState("");
  const [state, setState] = useState<StateResponse | null>(null);
  const [stateError, setStateError] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [whyOpen, setWhyOpen] = useState<string | null>(null);
  const greeted = useRef(false);
  const historyLoaded = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const busy = status === "submitted" || status === "streaming";

  // Состояние Мико + история из БД. Первый запуск (status === "ready" при монтировании)
  // и каждое завершение ответа (status снова "ready") обновляют панели: память, настроение…
  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;
    fetchState()
      .then((data) => {
        if (cancelled) return;
        setState(data);
        setStateError(false);
        // История из БД подгружается один раз: переписка переживает перезагрузку страницы
        if (!historyLoaded.current) {
          historyLoaded.current = true;
          setMessages(
            data.messages.map((m) => ({
              id: m.id,
              role: m.role === "user" ? "user" : "assistant",
              parts: [{ type: "text", text: m.content }],
              metadata: { createdAt: m.createdAt } satisfies ChatMetadata,
            })),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setStateError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [status, refreshKey, setMessages]);

  // Инициатива: после паузы Мико может написать первой (вероятность = initiative)
  useEffect(() => {
    if (!state || !historyLoaded.current || greeted.current) return;
    greeted.current = true;
    fetch("/api/greet", { method: "POST" })
      .then((r) => r.json())
      .then((d: { message?: { id: string; content: string; createdAt: string } | null }) => {
        if (!d.message) return;
        const { id, content, createdAt } = d.message;
        setMessages((prev) => [
          ...prev,
          { id, role: "assistant", parts: [{ type: "text", text: content }], metadata: { createdAt } satisfies ChatMetadata },
        ]);
        setRefreshKey((k) => k + 1);
      })
      .catch(() => {});
  }, [state, setMessages]);

  // Автопрокрутка к последнему сообщению
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    void sendMessage({ text, metadata: { createdAt: new Date().toISOString() } satisfies ChatMetadata });
    setInput("");
  }

  const askNews = () => {
    if (!busy) {
      void sendMessage({ text: "Что нового?", metadata: { createdAt: new Date().toISOString() } satisfies ChatMetadata });
    }
  };

  return (
    <div className="mx-auto flex h-dvh w-full max-w-7xl flex-col lg:grid lg:grid-cols-[18rem_minmax(0,1fr)_20rem]">
      {/* Левая колонка: только на широком экране */}
      <aside className="hidden overflow-y-auto border-r border-zinc-200 lg:block dark:border-zinc-800">
        <LeftPanel state={state} busy={busy} onAskNews={askNews} />
      </aside>

      {/* Центр: чат */}
      <main className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <Avatar />
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold leading-tight">Мико</h1>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" aria-live="polite">
              {busy ? "печатает…" : state ? state.mood.label : stateError ? "нет связи с базой" : "…"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm lg:hidden dark:border-zinc-700"
          >
            Инфо
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" role="log" aria-live="polite">
          {messages.length === 0 && (
            <p className="mx-auto mt-10 max-w-sm text-center text-sm text-zinc-500 dark:text-zinc-400">
              Напишите Мико. Она студентка-звукорежиссёр из Петербурга: расскажите о себе, и она запомнит.
            </p>
          )}

          {messages.map((m, idx) => {
            const text = textOf(m);
            if (!text) return null;
            const mine = m.role === "user";
            const createdAt = (m.metadata as ChatMetadata | undefined)?.createdAt;
            const prevCreatedAt =
              idx > 0 ? (messages[idx - 1].metadata as ChatMetadata | undefined)?.createdAt : undefined;
            const newDay = !!createdAt && dayKey(createdAt) !== dayKey(prevCreatedAt);
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="flex justify-center py-1">
                    <span className="rounded-full bg-zinc-100 px-3 py-0.5 text-xs text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                      {dayLabel(createdAt)}
                    </span>
                  </div>
                )}
              <div className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                {!mine && <Avatar size="sm" />}
                <div className={`flex max-w-[80%] flex-col ${mine ? "items-end" : "items-start"}`}>
                  <span className="mb-0.5 px-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {mine ? "Вы" : "Мико"}
                    {createdAt && (
                      <time dateTime={createdAt} title={formatFull(createdAt)} className="ml-1.5 tabular-nums">
                        {formatClock(createdAt)}
                      </time>
                    )}
                  </span>
                  <div
                    className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                      mine
                        ? "rounded-br-sm bg-blue-600 text-white"
                        : "rounded-bl-sm bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                    }`}
                  >
                    {mine ? text : <LinkedText text={text} />}
                  </div>
                  {!mine && (
                    <>
                      <SourceCards
                        sources={findSources(text, [
                          ...(((m.metadata as ChatMetadata | undefined)?.context?.news) ?? []),
                          ...(state?.news ?? []),
                        ])}
                      />
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 px-1">
                        <FeedbackBar text={text} onChanged={() => setRefreshKey((k) => k + 1)} />
                        <button
                          type="button"
                          onClick={() => setWhyOpen(whyOpen === m.id ? null : m.id)}
                          className="text-xs text-zinc-500 underline-offset-2 hover:underline"
                        >
                          Почему так?
                        </button>
                      </div>
                      {whyOpen === m.id && <WhyPanel context={(m.metadata as ChatMetadata | undefined)?.context} />}
                    </>
                  )}
                </div>
              </div>
              </Fragment>
            );
          })}

          {status === "submitted" && (
            <div className="flex items-end gap-2">
              <Avatar size="sm" />
              <div className="rounded-2xl rounded-bl-sm bg-zinc-200 px-3.5 py-2 text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                Мико печатает
                <span className="ml-0.5 inline-flex gap-0.5" aria-hidden>
                  <span className="animate-bounce [animation-delay:-0.3s]">.</span>
                  <span className="animate-bounce [animation-delay:-0.15s]">.</span>
                  <span className="animate-bounce">.</span>
                </span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div
            role="alert"
            className="mx-4 mb-2 flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            <p className="flex-1">{friendlyError(error)}</p>
            <button type="button" onClick={() => void regenerate()} className="font-medium underline">
              Повторить
            </button>
            <button type="button" onClick={clearError} aria-label="Закрыть" className="opacity-70">
              ✕
            </button>
          </div>
        )}

        <form onSubmit={submit} className="flex gap-2 border-t border-zinc-200 p-3 dark:border-zinc-800">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Напишите Мико…"
            aria-label="Сообщение"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            Отправить
          </button>
        </form>
      </main>

      {/* Правая колонка: только на широком экране */}
      <aside className="hidden overflow-y-auto border-l border-zinc-200 lg:block dark:border-zinc-800">
        <RightPanel state={state} onChanged={() => setRefreshKey((k) => k + 1)} />
      </aside>

      {/* Узкий экран: панели в выезжающем слое */}
      {infoOpen && (
        <div className="fixed inset-0 z-20 flex flex-col bg-white lg:hidden dark:bg-zinc-950" role="dialog" aria-label="Информация о Мико">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <h2 className="font-semibold">О Мико</h2>
            <button type="button" onClick={() => setInfoOpen(false)} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700">
              Закрыть
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <LeftPanel
              state={state}
              busy={busy}
              onAskNews={() => {
                setInfoOpen(false);
                askNews();
              }}
            />
            <hr className="border-zinc-200 dark:border-zinc-800" />
            <RightPanel state={state} onChanged={() => setRefreshKey((k) => k + 1)} />
          </div>
        </div>
      )}
    </div>
  );
}
