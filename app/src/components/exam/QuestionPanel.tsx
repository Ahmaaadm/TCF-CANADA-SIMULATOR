'use client';

import { LETTERS, type Letter, type Question } from '@/lib/types';

interface Props {
  q: Question;
  total: number;
  chosen: Letter | undefined;
  reveal: boolean; // show right/wrong + correct answer + explanation
  locked: boolean; // answers can't be changed
  onAnswer: (l: Letter) => void;
}

export function LevelBadge({ q }: { q: Pick<Question, 'level' | 'points'> }) {
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
      {q.level} · {q.points} pts
    </span>
  );
}

export function QuestionPanel({ q, total, chosen, reveal, locked, onAnswer }: Props) {
  const answeredCorrectly = chosen === q.correct;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
          Question {q.number} / {total}
        </span>
        <LevelBadge q={q} />
      </div>

      <h2 id={`q-${q.number}-title`} className="mb-4 text-lg font-semibold leading-snug sm:text-xl">
        {q.question || <span className="italic text-slate-700">Lisez la question dans le document.</span>}
      </h2>

      <div role="group" aria-labelledby={`q-${q.number}-title`} className="grid gap-2.5 sm:grid-cols-2">
        {LETTERS.map((L) => {
          const isChosen = chosen === L;
          const isRight = reveal && L === q.correct;
          const isWrong = reveal && isChosen && L !== q.correct;
          let cls = 'border-slate-300 bg-white hover:border-blue-500 hover:bg-blue-50';
          let badge = 'bg-slate-100 text-slate-700';
          if (isRight) {
            cls = 'border-green-700 bg-green-50 text-green-950';
            badge = 'bg-green-700 text-white';
          } else if (isWrong) {
            cls = 'border-red-700 bg-red-50 text-red-950';
            badge = 'bg-red-700 text-white';
          } else if (isChosen) {
            cls = 'border-blue-700 bg-blue-50 text-blue-950';
            badge = 'bg-blue-700 text-white';
          } else if (reveal) {
            cls = 'border-slate-200 bg-white text-slate-500';
          }
          const status = isRight ? (isChosen ? ' — votre réponse, correcte' : ' — bonne réponse') : isWrong ? ' — votre réponse, incorrecte' : isChosen ? ' — sélectionnée' : '';
          return (
            <button
              key={L}
              type="button"
              data-letter={L}
              data-state={isRight ? 'correct' : isWrong ? 'wrong' : isChosen ? 'selected' : 'idle'}
              aria-pressed={isChosen}
              aria-disabled={locked}
              aria-label={`${L}. ${q.options[L]}${status}`}
              onClick={() => !locked && onAnswer(L)}
              className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left text-[0.95rem] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${cls} ${
                locked ? 'cursor-default' : 'cursor-pointer'
              } ${isRight || isWrong ? 'border-2 font-medium' : ''}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${badge}`} aria-hidden>
                {L}
              </span>
              <span className="flex-1">{q.options[L]}</span>
              {isRight && (
                <span aria-hidden className="text-lg font-bold text-green-700">
                  ✓
                </span>
              )}
              {isWrong && (
                <span aria-hidden className="text-lg font-bold text-red-700">
                  ✗
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {reveal && (
          <div
            data-testid="feedback"
            className={`mt-4 rounded-xl border p-4 ${
              !chosen ? 'border-slate-300 bg-slate-50' : answeredCorrectly ? 'border-green-300 bg-green-50' : 'border-red-300 bg-red-50'
            }`}
          >
            <p className={`font-semibold ${!chosen ? 'text-slate-800' : answeredCorrectly ? 'text-green-800' : 'text-red-800'}`}>
              {!chosen
                ? `Non répondue. La bonne réponse est ${q.correct}.`
                : answeredCorrectly
                  ? `✓ Bonne réponse ! +${q.points} pts`
                  : `✗ Mauvaise réponse. La bonne réponse est ${q.correct} : « ${q.options[q.correct]} »`}
            </p>
            {q.explanation && (
              <div className="mt-2 text-sm leading-relaxed text-slate-800">
                <p className="font-semibold">Explication</p>
                <p className="mt-0.5">{q.explanation}</p>
              </div>
            )}
            {!!q.justificationQuotes?.length && (
              <p className="mt-2 text-xs text-slate-600">
                <span className="mr-1 inline-block rounded px-1" style={{ background: '#dcfce7', boxShadow: 'inset 0 -2px 0 #15803d' }}>
                  passage
                </span>
                Les passages clés sont soulignés en vert dans le document.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
