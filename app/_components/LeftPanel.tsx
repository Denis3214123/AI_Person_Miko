import { Avatar } from "./Avatar";
import type { StateResponse } from "./types";

/** Шкала -1..1 → 0..100% заполнения. */
function Meter({ label, value }: { label: string; value: number }) {
  const pct = Math.round(((Math.min(1, Math.max(-1, value)) + 1) / 2) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span>{label}</span>
        <span className="tabular-nums">{value.toFixed(2)}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700"
        role="meter"
        aria-label={label}
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={value}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function LeftPanel({
  state,
  busy,
  onAskNews,
}: {
  state: StateResponse | null;
  busy: boolean;
  onAskNews: () => void;
}) {
  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex items-center gap-3">
        <Avatar size="lg" />
        <div>
          <h2 className="text-lg font-semibold">{state?.persona.name ?? "Мико"}</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {state ? `${state.persona.age}, ${state.persona.profession}` : "…"}
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{state?.persona.city ?? ""}</p>
        </div>
      </div>

      {state && (
        <section aria-label="Сейчас" className="rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
          <p className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Сейчас у Мико · {state.now.time}, {state.now.period}
          </p>
          <p>{state.now.title}</p>
        </section>
      )}

      <section aria-label="Настроение" className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Настроение
        </h3>
        {state ? (
          <>
            <Meter label="Приятность (valence)" value={state.mood.valence} />
            <Meter label="Энергия (energy)" value={state.mood.energy} />
            <p className="text-sm">«{state.mood.label}»</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Причина: {state.mood.reason}</p>
            {state.moodHistory.length > 0 && (
              <details className="text-xs text-zinc-600 dark:text-zinc-300">
                <summary className="cursor-pointer text-zinc-500">Что меняло настроение</summary>
                <ul className="mt-1 space-y-1">
                  {state.moodHistory.map((h) => (
                    <li key={h.id}>
                      {h.reason} <span className="tabular-nums text-zinc-400">({h.valence.toFixed(2)} / {h.energy.toFixed(2)})</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <p className="text-sm text-zinc-500">Загрузка…</p>
        )}
      </section>

      <section aria-label="Друзья" className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Друзья
        </h3>
        <ul className="flex flex-col gap-2 text-sm">
          {(state?.persona.friends ?? []).map((f) => (
            <li key={f.name} title={f.relation}>
              <span className="font-medium">{f.name}</span>
              <span className="text-zinc-500 dark:text-zinc-400"> — {f.role}</span>
              {f.nowTitle && (
                <span className="block text-xs text-zinc-500 dark:text-zinc-400">Сейчас: {f.nowTitle}</span>
              )}
              {f.lastEvent && (
                <span className="block text-xs text-zinc-500 dark:text-zinc-400">Недавно: {f.lastEvent}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        onClick={onAskNews}
        disabled={busy}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
      >
        Что нового?
      </button>
    </div>
  );
}
