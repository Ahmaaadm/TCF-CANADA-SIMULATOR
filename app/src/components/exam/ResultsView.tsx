'use client';

import Link from 'next/link';
import { cefrLabel, nclcLabel, type Answers, type Score } from '@/lib/scoring';
import type { Mode, Question, Series } from '@/lib/types';
import { formatDuration } from './format';

interface Props {
  series: Series;
  score: Score;
  answers: Answers;
  mode: Mode;
  durationMs: number;
  onReview: (n: number) => void;
  onRestart: () => void;
}

export function ResultsView({ series, score, answers, mode, durationMs, onReview, onRestart }: Props) {
  const missed: Question[] = series.questions.filter((q) => answers[q.number] !== q.correct);
  const pct = Math.round((score.earned / score.max) * 100);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-center text-2xl font-bold">Résultats · {series.title}</h1>
      <p className="mt-1 text-center text-sm text-slate-600">
        {mode === 'examen' ? 'Mode examen' : 'Mode entraînement'} · durée {formatDuration(durationMs)}
      </p>

      <section aria-label="Score" className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <p className="text-5xl font-bold text-blue-800" data-testid="final-score">
          {score.earned}
          <span className="text-2xl font-semibold text-slate-500"> / {score.max}</span>
        </p>
        <div className="mx-auto mt-3 h-2 max-w-sm overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className="h-full rounded-full bg-blue-700" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full bg-blue-700 px-3 py-1 text-sm font-bold text-white" data-testid="final-level">
            Niveau {cefrLabel(score.earned)}
          </span>
          <span className="rounded-full border border-slate-300 px-3 py-1 text-sm font-semibold text-slate-800">{nclcLabel(score.earned)}</span>
        </p>
        <p className="mt-3 text-slate-700">
          {score.correctCount} {score.correctCount > 1 ? 'bonnes réponses' : 'bonne réponse'} sur {score.questionCount} · {score.answeredCount} répondue{score.answeredCount > 1 ? 's' : ''}
        </p>
      </section>

      <section aria-labelledby="by-level" className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 id="by-level" className="mb-3 font-semibold">
          Détail par niveau
        </h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-600">
              <th className="py-2 font-medium">Niveau</th>
              <th className="py-2 font-medium">Bonnes réponses</th>
              <th className="py-2 text-right font-medium">Points</th>
            </tr>
          </thead>
          <tbody>
            {score.byLevel.map((b) => (
              <tr key={b.level} className="border-b border-slate-100 last:border-0">
                <td className="py-2 font-semibold">{b.level}</td>
                <td className="py-2">
                  <span className="mr-2">
                    {b.correct} / {b.total}
                  </span>
                  <span className="inline-block h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 align-middle" aria-hidden>
                    <span className="block h-full bg-green-600" style={{ width: `${(b.correct / b.total) * 100}%` }} />
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums">
                  {b.earned} / {b.max}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="missed" className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 id="missed" className="mb-3 font-semibold">
          {missed.length ? `Questions à revoir (${missed.length})` : 'Aucune erreur, parfait !'}
        </h2>
        <ul className="divide-y divide-slate-100">
          {missed.map((q) => {
            const a = answers[q.number];
            return (
              <li key={q.number} className="flex items-center gap-3 py-2.5">
                <span
                  aria-hidden
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm font-bold text-white ${a ? 'bg-red-600' : 'bg-slate-400'}`}
                >
                  {q.number}
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium">{q.question}</p>
                  <p className="text-slate-600">
                    {q.level} · {q.points} pts · {a ? <>Votre réponse : {a} ✗</> : 'Non répondue'} · Bonne réponse : {q.correct}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onReview(q.number)}
                  className="rounded-lg border border-blue-700 px-3 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  aria-label={`Revoir la question ${q.number}`}
                >
                  Revoir
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => onReview(1)} className="rounded-xl bg-blue-700 px-5 py-2.5 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
          Revoir toute la série
        </button>
        <button type="button" onClick={onRestart} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
          Recommencer
        </button>
        <Link href="/comprehension-ecrite/series" className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
          Toutes les séries
        </Link>
      </div>
      <p className="mt-6 text-center text-xs text-slate-500">
        Barème TCF : A1 100–199 · A2 200–299 · B1 300–399 · B2 400–499 · C1 500–599 · C2 600–699.
      </p>
    </main>
  );
}
