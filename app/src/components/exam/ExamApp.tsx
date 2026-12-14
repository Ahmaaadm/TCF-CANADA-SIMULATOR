'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cefrLevel, computeScore } from '@/lib/scoring';
import { elapsedMs, localProgressStore as store, type Attempt, type ResultRecord } from '@/lib/storage';
import { LETTERS, type Letter, type Mode, type Question, type Series } from '@/lib/types';
import { DocumentView } from './DocumentView';
import { formatClock } from './format';
import { Intro } from './Intro';
import { QuestionGrid } from './QuestionGrid';
import { QuestionPanel } from './QuestionPanel';
import { ResultsView } from './ResultsView';

type View = 'loading' | 'intro' | 'exam' | 'results' | 'review';

function newAttempt(seriesId: string, mode: Mode): Attempt {
  return {
    version: 1,
    seriesId,
    mode,
    status: 'running',
    answers: {},
    current: 1,
    startedAt: Date.now(),
    pausedAt: null,
    pausedMs: 0,
    finishedAt: null,
    highlights: {},
  };
}

const unpause = (a: Attempt, now: number): Attempt => (a.pausedAt ? { ...a, pausedMs: a.pausedMs + (now - a.pausedAt), pausedAt: null } : a);

export function ExamApp({ series }: { series: Series }) {
  const durationMs = series.durationMinutes * 60_000;
  const total = series.questions.length;
  const [view, setView] = useState<View>('loading');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [last, setLast] = useState<ResultRecord | null>(null);
  const [now, setNow] = useState(0);
  const [highlighterOn, setHighlighterOn] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  // ---- load saved state (browser only) ----
  useEffect(() => {
    const saved = store.loadAttempt(series.id);
    setLast(store.loadResults(series.id)[0] ?? null);
    setNow(Date.now());
    if (saved?.status === 'finished') {
      setAttempt(saved);
      setView('results');
    } else {
      setAttempt(saved);
      setView('intro');
    }
  }, [series.id]);

  // ---- persist on every change ----
  useEffect(() => {
    if (attempt) store.saveAttempt(attempt);
  }, [attempt]);

  const finish = useCallback(
    (a: Attempt) => {
      const end = a.pausedAt ?? Date.now();
      const done: Attempt = { ...a, status: 'finished', finishedAt: end };
      const score = computeScore(series.questions, done.answers);
      const record: ResultRecord = {
        seriesId: series.id,
        mode: done.mode,
        score: score.earned,
        level: cefrLevel(score.earned),
        correctCount: score.correctCount,
        answeredCount: score.answeredCount,
        questionCount: score.questionCount,
        durationMs: Math.min(durationMs, elapsedMs(done, end)),
        finishedAt: end,
      };
      store.addResult(record);
      setLast(record);
      setAttempt(done);
      setView('results');
      dialogRef.current?.close();
      window.scrollTo({ top: 0 });
    },
    [series, durationMs],
  );

  // ---- timer ----
  const running = view === 'exam' && attempt?.status === 'running';
  const paused = !!attempt?.pausedAt;
  useEffect(() => {
    if (!running || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running, paused]);

  const remaining = attempt ? durationMs - elapsedMs(attempt, now || Date.now()) : durationMs;
  const timeUp = running && remaining <= 0;
  useEffect(() => {
    if (timeUp && attempt?.mode === 'examen') finish(attempt);
  }, [timeUp, attempt, finish]);

  // Practice mode: pause automatically when the page is hidden/closed, so the timer doesn't run in the background.
  useEffect(() => {
    if (!running || attempt?.mode !== 'entrainement') return;
    const onHide = () => {
      setAttempt((a) => (a && !a.pausedAt ? { ...a, pausedAt: Date.now() } : a));
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [running, attempt?.mode]);

  // ---- actions ----
  const start = (mode: Mode) => {
    store.clearAttempt(series.id);
    const a = newAttempt(series.id, mode);
    setAttempt(a);
    setNow(a.startedAt);
    setView('exam');
  };

  const resume = () => {
    if (!attempt) return;
    const t = Date.now();
    const a = unpause(attempt, t);
    setNow(t);
    if (a.mode === 'examen' && durationMs - elapsedMs(a, t) <= 0) return finish(a);
    setAttempt(a);
    setView('exam');
  };

  const goTo = useCallback((n: number) => {
    setAttempt((a) => (a ? { ...a, current: Math.min(Math.max(1, n), total) } : a));
    mainRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [total]);

  const current = attempt?.current ?? 1;
  const q: Question = series.questions[current - 1] ?? series.questions[0];
  const chosen = attempt?.answers[q.number];
  const isPractice = attempt?.mode === 'entrainement';
  const reviewing = view === 'review';
  const locked = reviewing || (isPractice && !!chosen) || paused;
  const revealFor = useCallback(
    (qq: Question) => view === 'review' || (attempt?.mode === 'entrainement' && !!attempt.answers[qq.number]),
    [view, attempt],
  );

  const answer = useCallback(
    (l: Letter) => {
      setAttempt((a) => {
        if (!a || a.status !== 'running' || a.pausedAt) return a;
        if (a.mode === 'entrainement' && a.answers[a.current]) return a; // locked once answered
        return { ...a, answers: { ...a.answers, [a.current]: l } };
      });
      // On small screens, bring the feedback into view.
      if (window.matchMedia('(max-width: 1023px)').matches) {
        window.setTimeout(() => document.querySelector('[data-testid="feedback"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      }
    },
    [],
  );

  const togglePause = () => {
    const t = Date.now();
    setNow(t);
    setAttempt((a) => (!a ? a : a.pausedAt ? unpause(a, t) : { ...a, pausedAt: t }));
  };

  const setHighlights = useCallback((html: string | null) => {
    setAttempt((a) => {
      if (!a) return a;
      const highlights = { ...a.highlights };
      if (html) highlights[a.current] = html;
      else delete highlights[a.current];
      return { ...a, highlights };
    });
  }, []);

  const answeredCount = attempt ? Object.keys(attempt.answers).length : 0;
  const allAnswered = answeredCount === total;

  const onNext = () => {
    if (current < total) return goTo(current + 1);
    if (reviewing) return setView('results');
    if (allAnswered && attempt) return finish(attempt);
    dialogRef.current?.showModal();
  };

  // ---- keyboard: A–D to answer, ←/→ to navigate ----
  useEffect(() => {
    if (view !== 'exam' && view !== 'review') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || dialogRef.current?.open) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toUpperCase();
      if (view === 'exam' && LETTERS.includes(k as Letter)) {
        e.preventDefault();
        answer(k as Letter);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(current + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(current - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, current, answer, goTo]);

  const score = useMemo(() => computeScore(series.questions, attempt?.answers ?? {}), [series.questions, attempt?.answers]);

  // ---- views ----
  if (view === 'loading' || !attempt && view !== 'intro') {
    return <p className="p-8 text-center text-slate-600">Chargement…</p>;
  }
  if (view === 'intro') {
    return (
      <Intro
        series={series}
        saved={attempt?.status === 'running' ? attempt : null}
        last={last}
        onStart={start}
        onResume={resume}
      />
    );
  }
  if (view === 'results' && attempt) {
    return (
      <ResultsView
        series={series}
        score={score}
        answers={attempt.answers}
        mode={attempt.mode}
        durationMs={Math.min(durationMs, elapsedMs(attempt, attempt.finishedAt ?? Date.now()))}
        onReview={(n) => {
          setAttempt((a) => (a ? { ...a, current: n } : a));
          setView('review');
          window.scrollTo({ top: 0 });
        }}
        onRestart={() => start(attempt.mode)}
      />
    );
  }

  const imageSrc = q.images[0] ? `/${q.images[0]}` : (q.imageFallbackUrl ?? null);
  const lowTime = remaining < 5 * 60_000;

  return (
    <div className="flex min-h-screen flex-col">
      {/* ---- top bar ---- */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
          <Link href="/comprehension-ecrite/series" className="text-sm font-medium text-blue-800 hover:underline" aria-label="Retour aux séries">
            ←<span className="hidden sm:inline"> Séries</span>
          </Link>
          <p className="font-semibold">
            {series.title}
            <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${reviewing ? 'bg-purple-100 text-purple-900' : isPractice ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-800'}`}>
              {reviewing ? 'Correction' : isPractice ? 'Entraînement' : 'Examen'}
            </span>
          </p>

          {!reviewing && (
            <div className="ml-auto flex items-center gap-2">
              <div
                role="timer"
                aria-label="Temps restant"
                className={`rounded-lg px-2.5 py-1 font-mono text-lg font-bold tabular-nums ${timeUp ? 'bg-red-100 text-red-800' : lowTime ? 'bg-amber-100 text-amber-900' : 'bg-blue-50 text-blue-900'}`}
              >
                {timeUp ? 'Temps écoulé' : formatClock(remaining)}
              </div>
              {isPractice && (
                <button
                  type="button"
                  onClick={togglePause}
                  aria-pressed={paused}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  {paused ? '▶ Reprendre' : '⏸ Pause'}
                </button>
              )}
              <button
                type="button"
                onClick={() => dialogRef.current?.showModal()}
                className="rounded-lg border border-red-300 px-2.5 py-1.5 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Quitter<span className="hidden sm:inline"> l’examen</span>
              </button>
            </div>
          )}
          {reviewing && (
            <button
              type="button"
              onClick={() => setView('results')}
              className="ml-auto rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Retour aux résultats
            </button>
          )}
        </div>
        {!reviewing && (
          <div className="h-1 bg-slate-100" aria-hidden>
            <div className="h-full bg-blue-600 transition-[width]" style={{ width: `${(Math.max(0, remaining) / durationMs) * 100}%` }} />
          </div>
        )}
        {isPractice && !reviewing && (
          <p data-testid="live-score" className="mx-auto max-w-7xl px-3 py-1 text-sm text-slate-700" aria-live="polite">
            Score : <strong className="text-slate-900">{score.earned}</strong> pts / {score.attempted} tentés ·{' '}
            <strong className="text-green-800">{score.correctCount}</strong> correcte{score.correctCount > 1 ? 's' : ''} sur {score.answeredCount}
          </p>
        )}
      </header>

      {/* ---- body ---- */}
      <div ref={mainRef} className="mx-auto grid w-full max-w-7xl flex-1 scroll-mt-28 gap-4 px-3 py-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_15rem]">
        {paused ? (
          <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="text-2xl font-bold">⏸ Pause</p>
            <p className="mt-1 text-slate-600">Le chronomètre est arrêté.</p>
            <button type="button" onClick={togglePause} className="mt-4 rounded-xl bg-blue-700 px-6 py-2.5 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
              Reprendre
            </button>
          </div>
        ) : (
          <>
            <section aria-label="Document" className="min-w-0 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:self-start lg:overflow-hidden lg:[&>div]:max-h-[calc(100vh-8rem)]">
              <DocumentView
                key={q.number}
                html={q.textHtml}
                text={q.text}
                savedHtml={attempt?.highlights[q.number]}
                onHighlightsChange={setHighlights}
                highlighterOn={highlighterOn}
                onToggleHighlighter={() => setHighlighterOn((v) => !v)}
                quotes={revealFor(q) ? (q.justificationQuotes ?? []) : []}
                imageSrc={imageSrc}
              />
            </section>

            <section aria-label="Question" className="flex min-w-0 flex-col gap-3">
              {timeUp && isPractice && (
                <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Le temps officiel (60 min) est écoulé. Vous pouvez continuer à vous entraîner.
                </p>
              )}
              <QuestionPanel q={q} total={total} chosen={chosen} reveal={revealFor(q)} locked={locked} onAnswer={answer} />

              <div className="sticky bottom-0 z-10 -mx-3 flex items-center gap-2 border-t border-slate-200 bg-slate-50/95 px-3 py-2 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0">
                <button
                  type="button"
                  onClick={() => goTo(current - 1)}
                  disabled={current === 1}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-40"
                >
                  ← Précédent
                </button>
                <span className="mx-auto text-sm text-slate-600">
                  {answeredCount}/{total} répondues
                </span>
                <button
                  type="button"
                  onClick={onNext}
                  className="rounded-xl bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  {current < total ? 'Suivant →' : reviewing ? 'Résultats' : 'Terminer'}
                </button>
              </div>

              {allAnswered && !reviewing && current < total && (
                <button type="button" onClick={() => attempt && finish(attempt)} className="rounded-xl border-2 border-blue-700 bg-white py-2.5 font-semibold text-blue-800 hover:bg-blue-50">
                  Toutes les questions sont répondues · Voir mes résultats
                </button>
              )}
            </section>

            <aside className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2 xl:col-span-1 xl:self-start">
              <QuestionGrid
                questions={series.questions}
                answers={attempt?.answers ?? {}}
                current={current}
                reveal={revealFor}
                onSelect={goTo}
                showCorrectness={isPractice || reviewing}
              />
            </aside>
          </>
        )}
      </div>

      {/* ---- quit / finish dialog ---- */}
      <dialog
        ref={dialogRef}
        aria-labelledby="quit-title"
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl p-0 shadow-xl backdrop:bg-slate-900/50"
      >
        <div className="p-6">
          <h2 id="quit-title" className="text-lg font-bold">
            Quitter l’examen ?
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {answeredCount}/{total} questions répondues. Votre progression est enregistrée sur cet appareil.
          </p>
          <div className="mt-5 grid gap-2">
            <button type="button" onClick={() => attempt && finish(attempt)} className="rounded-xl bg-blue-700 py-2.5 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
              Terminer et voir mes résultats
            </button>
            <Link
              href="/comprehension-ecrite/series"
              onClick={() => setAttempt((a) => (a && a.mode === 'entrainement' && !a.pausedAt ? { ...a, pausedAt: Date.now() } : a))}
              className="rounded-xl border border-slate-300 py-2.5 text-center font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Quitter (reprendre plus tard)
            </Link>
            <button type="button" onClick={() => dialogRef.current?.close()} className="rounded-xl py-2.5 font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
              Continuer l’épreuve
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
