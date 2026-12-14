'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Attempt, ResultRecord } from '@/lib/storage';
import type { Mode, Series } from '@/lib/types';

interface Props {
  series: Series;
  saved: Attempt | null; // attempt in progress
  last: ResultRecord | null;
  onStart: (mode: Mode) => void;
  onResume: () => void;
}

const MODES: { id: Mode; title: string; desc: string }[] = [
  {
    id: 'entrainement',
    title: 'Mode entraînement',
    desc: 'Correction immédiate après chaque réponse, avec explication. Chronomètre avec pause.',
  },
  {
    id: 'examen',
    title: 'Mode examen',
    desc: 'Conditions réelles : réponses modifiables, correction à la fin, fin automatique à 00:00.',
  },
];

export function Intro({ series, saved, last, onStart, onResume }: Props) {
  const [mode, setMode] = useState<Mode>('entrainement');
  const answered = saved ? Object.keys(saved.answers).length : 0;

  return (
    <main className="mx-auto max-w-xl px-4 py-8 sm:py-12">
      <Link href="/comprehension-ecrite/series" className="text-sm font-medium text-blue-800 hover:underline">
        ← Toutes les séries
      </Link>
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-center text-sm font-semibold uppercase tracking-wide text-blue-700">Compréhension écrite</p>
        <h1 className="mt-1 text-center text-3xl font-bold">{series.title}</h1>
        <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
          {[
            [series.questions.length, 'Questions'],
            [series.durationMinutes, 'Minutes'],
            [series.totalPoints, 'Points'],
          ].map(([v, l]) => (
            <div key={l} className="rounded-xl bg-slate-50 py-3">
              <dt className="sr-only">{l}</dt>
              <dd className="text-2xl font-bold text-blue-700">{v}</dd>
              <dd className="text-sm text-slate-600" aria-hidden>
                {l}
              </dd>
            </div>
          ))}
        </dl>

        {last && (
          <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-center text-sm text-green-900">
            Dernier résultat : <strong>{last.score}/{series.totalPoints}</strong> · {last.level ?? '< A1'}
          </p>
        )}

        {saved ? (
          <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="font-semibold text-amber-900">Série en cours</p>
            <p className="mt-1 text-sm text-amber-900">
              {saved.mode === 'examen' ? 'Mode examen' : 'Mode entraînement'} · {answered}/{series.questions.length} répondues · question{' '}
              {saved.current}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={onResume} className="rounded-xl bg-blue-700 px-5 py-2.5 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                Reprendre
              </button>
              <button type="button" onClick={() => onStart(saved.mode)} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                Recommencer à zéro
              </button>
            </div>
          </div>
        ) : (
          <>
            <fieldset className="mt-6">
              <legend className="mb-2 font-semibold">Choisissez un mode</legend>
              <div className="grid gap-2">
                {MODES.map((m) => (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-700 ${
                      mode === m.id ? 'border-blue-700 bg-blue-50' : 'border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="mt-1 accent-blue-700" />
                    <span>
                      <span className="block font-semibold">{m.title}</span>
                      <span className="block text-sm text-slate-600">{m.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button
              type="button"
              onClick={() => onStart(mode)}
              className="mt-5 w-full rounded-xl bg-blue-700 py-3 text-lg font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Commencer l’épreuve
            </button>
          </>
        )}

        <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">💡 Conseils</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Les questions vont de A1 à C2 : les 20 dernières rapportent le plus de points.</li>
            <li>
              Raccourcis clavier : <kbd className="rounded border bg-white px-1">A</kbd>–<kbd className="rounded border bg-white px-1">D</kbd> pour
              répondre, <kbd className="rounded border bg-white px-1">←</kbd> <kbd className="rounded border bg-white px-1">→</kbd> pour naviguer.
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
