"use client";

import { useState } from "react";
import type { StateResponse } from "./types";

const TABS = ["Память", "Жизнь", "Новости", "Адаптация"] as const;
type Tab = (typeof TABS)[number];

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-zinc-500 dark:text-zinc-400">{children}</p>;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

const FIELD_NAMES: Record<string, string> = {
  initiative: "инициатива",
  formality: "формальность",
  topicWeights: "важность тем",
  feedback: "оценка ответа",
};

export function RightPanel({
  state,
  onChanged,
}: {
  state: StateResponse | null;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<Tab>("Память");
  const [actionError, setActionError] = useState(false);

  async function post(body: object) {
    try {
      const res = await fetch("/api/adaptation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(String(res.status));
      setActionError(false);
      onChanged();
    } catch {
      setActionError(true);
    }
  }

  const btn =
    "rounded-lg border border-zinc-300 px-2 py-1.5 text-xs transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";

  return (
    <div className="flex flex-col gap-4 p-4">
      <div role="tablist" aria-label="Панели" className="grid grid-cols-2 gap-1 text-sm">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-md px-2 py-1.5 transition ${
              tab === t
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex flex-col gap-3">
        {tab === "Память" && (
          <>
            <h3 className="text-sm font-semibold">Что Мико помнит о тебе</h3>
            {state && state.userFacts.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {state.userFacts.map((f) => (
                  <li key={f.id}>{f.text}</li>
                ))}
              </ul>
            ) : (
              <Empty>Пока ничего. Расскажи о себе, и Мико запомнит.</Empty>
            )}
          </>
        )}

        {tab === "Жизнь" && (
          <>
            <h3 className="text-sm font-semibold">Что у Мико происходит</h3>
            <p className="text-xs text-amber-700 dark:text-amber-400">Вымышленные события, не факты.</p>
            {state && state.lifeEvents.length > 0 ? (
              <ul className="space-y-3 text-sm">
                {state.lifeEvents.map((e) => (
                  <li key={e.id}>
                    <p className="font-medium">
                      {e.title} <span className="font-normal text-zinc-500">· {formatDate(e.createdAt)}</span>
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-300">{e.description}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Пока ничего заметного.</Empty>
            )}
          </>
        )}

        {tab === "Новости" && (
          <>
            <h3 className="text-sm font-semibold">Новости Петербурга</h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400">Проверяемые факты, со ссылкой на источник.</p>
            {state && state.news.length > 0 ? (
              <ul className="space-y-3 text-sm">
                {state.news.map((n) => (
                  <li key={n.id}>
                    <a
                      href={n.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {n.title}
                    </a>
                    <p className="text-xs text-zinc-500">
                      {n.source} · {formatDate(n.publishedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Новостей пока нет.</Empty>
            )}
          </>
        )}

        {tab === "Адаптация" && (
          <>
            <h3 className="text-sm font-semibold">Как Мико подстраивается</h3>
            {state ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Инициатива</dt>
                  <dd className="tabular-nums">{Math.round(state.adaptation.initiative * 100)}%</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Формальность</dt>
                  <dd className="tabular-nums">{state.adaptation.formality.toFixed(2)}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-zinc-500">Важность тем</dt>
                  <dd>
                    <ul className="space-y-1">
                      {Object.entries(state.adaptation.topicWeights).map(([topic, w]) => (
                        <li key={topic} className="flex justify-between">
                          <span>{topic}</span>
                          <span className="tabular-nums">{w.toFixed(1)}</span>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              </dl>
            ) : (
              <Empty>Загрузка…</Empty>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={btn} onClick={() => post({ action: "adjust", field: "initiative", direction: "up" })}>
                Чаще сама пишет
              </button>
              <button type="button" className={btn} onClick={() => post({ action: "adjust", field: "initiative", direction: "down" })}>
                Реже сама пишет
              </button>
              <button type="button" className={btn} onClick={() => post({ action: "adjust", field: "formality", direction: "down" })}>
                Неформальнее
              </button>
              <button type="button" className={btn} onClick={() => post({ action: "adjust", field: "formality", direction: "up" })}>
                Сдержаннее
              </button>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Можно и словами: «говори на вы», «чаще заводи темы». Изменения идут малыми шагами и в границах, личность Мико не меняется.
            </p>
            {state && state.adaptationHistory.length > 0 && (
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase text-zinc-500">Почему менялось</h4>
                <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                  {state.adaptationHistory.map((h) => (
                    <li key={h.id}>
                      {FIELD_NAMES[h.field] ?? h.field}: {h.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {actionError && <p className="text-xs text-red-600">Не удалось сохранить настройку.</p>}
            <button
              type="button"
              onClick={() => post({ action: "reset" })}
              className="mt-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Сбросить адаптацию
            </button>
          </>
        )}
      </div>
    </div>
  );
}
