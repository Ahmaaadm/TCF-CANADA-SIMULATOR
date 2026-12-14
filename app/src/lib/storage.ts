import type { Answers } from './scoring';
import type { Level, Mode } from './types';

/**
 * Progress persistence. Today: localStorage (every access wrapped in try/catch: private mode,
 * quota, disabled storage). To sync with a database later, implement ProgressStore with API calls.
 */
export interface Attempt {
  version: 1;
  seriesId: string;
  mode: Mode;
  status: 'running' | 'finished';
  answers: Answers;
  current: number; // question number
  startedAt: number; // epoch ms
  pausedAt: number | null; // epoch ms while paused
  pausedMs: number; // total paused duration
  finishedAt: number | null;
  highlights: Record<number, string>; // question number → document HTML with <mark>s
}

export interface ResultRecord {
  seriesId: string;
  mode: Mode;
  score: number;
  level: Level | null;
  correctCount: number;
  answeredCount: number;
  questionCount: number;
  durationMs: number;
  finishedAt: number;
}

export interface ProgressStore {
  loadAttempt(seriesId: string): Attempt | null;
  saveAttempt(a: Attempt): void;
  clearAttempt(seriesId: string): void;
  loadResults(seriesId: string): ResultRecord[];
  addResult(r: ResultRecord): void;
}

const PREFIX = 'tcf-ce';
const attemptKey = (id: string) => `${PREFIX}:attempt:${id}`;
const resultsKey = (id: string) => `${PREFIX}:results:${id}`;
const MAX_RESULTS = 20;

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: progress simply isn't persisted */
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const localProgressStore: ProgressStore = {
  loadAttempt(seriesId) {
    const a = read<Attempt>(attemptKey(seriesId));
    return a && a.version === 1 && a.seriesId === seriesId ? a : null;
  },
  saveAttempt(a) {
    write(attemptKey(a.seriesId), a);
  },
  clearAttempt(seriesId) {
    remove(attemptKey(seriesId));
  },
  loadResults(seriesId) {
    const r = read<ResultRecord[]>(resultsKey(seriesId));
    return Array.isArray(r) ? r : [];
  },
  addResult(r) {
    write(resultsKey(r.seriesId), [r, ...this.loadResults(r.seriesId)].slice(0, MAX_RESULTS));
  },
};

/** Elapsed exam time, excluding pauses. */
export function elapsedMs(a: Pick<Attempt, 'startedAt' | 'pausedAt' | 'pausedMs' | 'finishedAt'>, now: number): number {
  const end = a.finishedAt ?? a.pausedAt ?? now;
  return Math.max(0, end - a.startedAt - a.pausedMs);
}
