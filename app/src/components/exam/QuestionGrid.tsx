'use client';

import type { Answers } from '@/lib/scoring';
import type { Question } from '@/lib/types';

interface Props {
  questions: Question[];
  answers: Answers;
  current: number;
  /** Whether a question's correctness may be shown. */
  reveal: (q: Question) => boolean;
  onSelect: (n: number) => void;
  showCorrectness: boolean; // legend variant
}

export function QuestionGrid({ questions, answers, current, reveal, onSelect, showCorrectness }: Props) {
  return (
    <nav aria-label="Navigation des questions">
      <h2 className="mb-2 text-sm font-semibold text-slate-800">Questions</h2>
      <ol className="grid grid-cols-8 gap-1.5 sm:grid-cols-10 xl:grid-cols-5">
        {questions.map((q) => {
          const a = answers[q.number];
          const shown = reveal(q);
          const ok = a === q.correct;
          let cls = 'border-slate-200 bg-white text-slate-700 hover:border-blue-400';
          let icon = '';
          let state = 'non répondue';
          if (a && shown) {
            cls = ok ? 'border-green-700 bg-green-600 text-white' : 'border-red-700 bg-red-600 text-white';
            icon = ok ? '✓' : '✗';
            state = ok ? 'bonne réponse' : 'mauvaise réponse';
          } else if (a) {
            cls = 'border-blue-400 bg-blue-100 text-blue-900';
            state = 'répondue';
          } else if (shown) {
            cls = 'border-dashed border-slate-300 bg-slate-100 text-slate-500';
          }
          const isCurrent = q.number === current;
          return (
            <li key={q.number}>
              <button
                type="button"
                onClick={() => onSelect(q.number)}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Question ${q.number}, ${state}${isCurrent ? ', actuelle' : ''}`}
                className={`flex h-9 w-full items-center justify-center gap-0.5 rounded-md border text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${cls} ${
                  isCurrent ? 'ring-2 ring-blue-700 ring-offset-2' : ''
                }`}
              >
                {q.number}
                {icon && (
                  <span aria-hidden className="text-[10px] leading-none">
                    {icon}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
        <li className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm bg-white ring-2 ring-blue-700" aria-hidden /> Actuelle
        </li>
        {showCorrectness ? (
          <>
            <li className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-green-600" aria-hidden /> ✓ Correcte
            </li>
            <li className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-red-600" aria-hidden /> ✗ Incorrecte
            </li>
          </>
        ) : (
          <li className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-sm border border-blue-400 bg-blue-100" aria-hidden /> Répondue
          </li>
        )}
        <li className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm border border-slate-300 bg-white" aria-hidden /> Non rép.
        </li>
      </ul>
    </nav>
  );
}
