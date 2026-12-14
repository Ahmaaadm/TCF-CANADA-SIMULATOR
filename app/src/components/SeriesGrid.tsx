'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { localProgressStore, type Attempt, type ResultRecord } from '@/lib/storage';
import type { SeriesSummary } from '@/lib/types';

type Filter = 'tous' | 'termines' | 'non-termines';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'tous', label: 'Tous' },
  { id: 'termines', label: 'Terminés' },
  { id: 'non-termines', label: 'Non terminés' },
];

interface Progress {
  last: ResultRecord | null;
  attempt: Attempt | null;
}

export function SeriesGrid({ series }: { series: SeriesSummary[] }) {
  const [filter, setFilter] = useState<Filter>('tous');
  const [progress, setProgress] = useState<Record<string, Progress> | null>(null);

  // localStorage is only readable in the browser: load after mount.
  useEffect(() => {
    const p: Record<string, Progress> = {};
    for (const s of series) {
      const attempt = localProgressStore.loadAttempt(s.id);
      p[s.id] = {
        last: localProgressStore.loadResults(s.id)[0] ?? null,
        attempt: attempt?.status === 'running' ? attempt : null,
      };
    }
    setProgress(p);
  }, [series]);

  const doneIds = useMemo(() => new Set(Object.entries(progress ?? {}).filter(([, v]) => v.last).map(([k]) => k)), [progress]);
  const counts: Record<Filter, number> = {
    tous: series.length,
    termines: doneIds.size,
    'non-termines': series.length - doneIds.size,
  };
  const visible = series.filter((s) =>
    filter === 'tous' ? true : filter === 'termines' ? doneIds.has(s.id) : !doneIds.has(s.id),
  );

  return (
    <>
      <div role="tablist" aria-label="Filtrer les séries" className="mb-6 flex justify-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              filter === f.id ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400'
            }`}
          >
            {f.label} <span className="opacity-75">({counts[f.id]})</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-600">
          {filter === 'termines' ? 'Aucune série terminée pour l’instant.' : 'Toutes les séries sont terminées. Bravo !'}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((s) => {
            const p = progress?.[s.id];
            const answered = p?.attempt ? Object.keys(p.attempt.answers).length : 0;
            return (
              <li key={s.id}>
                <Link
                  href={`/comprehension-ecrite/serie/${s.id}`}
                  className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <span className="text-lg font-semibold">{s.title}</span>
                  {p?.last ? (
                    <span className="mt-1 text-sm">
                      <span className="mr-1 inline-block rounded bg-green-100 px-1.5 py-0.5 text-xs font-semibold text-green-800">
                        ✓ Terminé
                      </span>
                      <span className="font-medium text-slate-800">
                        {p.last.level ?? '< A1'} · {p.last.score}/{s.totalPoints}
                      </span>
                    </span>
                  ) : (
                    <span className="mt-1 text-sm text-slate-600">
                      {s.questionCount} questions · {s.durationMinutes} min
                    </span>
                  )}
                  {p?.attempt && (
                    <span className="mt-2 text-xs font-medium text-amber-800">
                      En cours · {answered}/{s.questionCount} répondues
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
