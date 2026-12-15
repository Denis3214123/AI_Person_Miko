"use client";

import { useState } from "react";
import type { ReplyContext } from "@/lib/types";
import type { StateResponse } from "./types";

type NewsItem = StateResponse["news"][number];

const URL_RE = /(https?:\/\/[^\s)]+[^\s).,;!?»])/g;

/** Текст сообщения, в котором ссылки кликабельны. */
export function LinkedText({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

/** Новости, на которые ссылается ответ: по ссылке в тексте или по началу заголовка. */
export function findSources(text: string, news: { title: string; source: string; link: string }[]) {
  const lower = text.toLowerCase();
  const urls: string[] = text.match(URL_RE) ?? [];
  const seen = new Set<string>();
  return news.filter((n) => {
    if (seen.has(n.link)) return false;
    const hit = urls.includes(n.link) || lower.includes(n.title.toLowerCase().slice(0, 30));
    if (hit) seen.add(n.link);
    return hit;
  });
}

export function SourceCards({ sources }: { sources: NewsItem[] | { title: string; source: string; link: string }[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-1 flex flex-col gap-1">
      {sources.map((n) => (
        <a
          key={n.link}
          href={n.link}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"
        >
          <span className="font-semibold">Источник · {n.source}</span>
          <br />
          {n.title} ↗
        </a>
      ))}
    </div>
  );
}

const REASONS: { id: string; label: string }[] = [
  { id: "too_formal", label: "Слишком сухо" },
  { id: "too_familiar", label: "Слишком фамильярно" },
  { id: "too_pushy", label: "Слишком навязчиво" },
  { id: "too_passive", label: "Слишком пассивно" },
  { id: "other", label: "Просто не понравилось" },
];

/** 👍/👎 под ответом. 👎 спрашивает причину: от неё зависит, что изменится в адаптации. */
export function FeedbackBar({ text, onChanged }: { text: string; onChanged: () => void }) {
  const [step, setStep] = useState<"idle" | "reason" | "done">("idle");
  const [failed, setFailed] = useState(false);

  async function send(rating: "up" | "down", reason?: string) {
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rating, reason, text }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setFailed(false);
      setStep("done");
      onChanged();
    } catch {
      setFailed(true);
    }
  }

  if (step === "done") return <span className="text-xs text-zinc-500">Спасибо, учту</span>;

  if (step === "reason") {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {REASONS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => send("down", r.id)}
            className="rounded-full border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {r.label}
          </button>
        ))}
        {failed && <span className="text-xs text-red-600">Не сохранилось</span>}
      </div>
    );
  }

  return (
    <span className="inline-flex gap-1">
      <button type="button" aria-label="Хороший ответ" title="Хороший ответ" onClick={() => send("up")} className="rounded px-1 text-sm opacity-60 hover:opacity-100">
        👍
      </button>
      <button type="button" aria-label="Плохой ответ" title="Плохой ответ" onClick={() => setStep("reason")} className="rounded px-1 text-sm opacity-60 hover:opacity-100">
        👎
      </button>
      {failed && <span className="text-xs text-red-600">Не сохранилось</span>}
    </span>
  );
}

/** «Почему так?»: что именно участвовало в формировании этого ответа. */
export function WhyPanel({ context }: { context: ReplyContext | undefined }) {
  if (!context) {
    return (
      <p className="mt-1 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
        Снимок контекста хранится только для ответов текущей сессии.
      </p>
    );
  }
  const f = context.adaptation.formality;
  return (
    <div className="mt-1 space-y-1 rounded-lg bg-zinc-100 px-2.5 py-2 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
      <p>
        <b>Настроение:</b> {context.mood.label} ({context.mood.valence.toFixed(2)} / {context.mood.energy.toFixed(2)}). Причина: {context.mood.reason}.
      </p>
      <p>
        <b>Стиль:</b> инициатива {Math.round(context.adaptation.initiative * 100)}%, формальность {f.toFixed(2)}.
      </p>
      <p>
        <b>Память о вас:</b> {context.facts.length ? context.facts.join("; ") : "пока ничего"}.
      </p>
      <p>
        <b>События Мико (вымысел):</b> {context.events.length ? context.events.join("; ") : "нет"}.
      </p>
      <p>
        <b>Новости (факты):</b> {context.news.length ? context.news.map((n) => n.title).join("; ") : "нет"}.
      </p>
    </div>
  );
}
