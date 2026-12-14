import { describe, expect, it } from 'vitest';
import { cefrLabel, cefrLevel, computeScore, nclcLabel, nclcLevel, type Answers } from './scoring';
import { elapsedMs } from './storage';
import type { Letter, Level, Question } from './types';

/** Standard TCF Canada layout: Q1–4 A1·3, Q5–10 A2·9, Q11–19 B1·15, Q20–29 B2·21, Q30–35 C1·26, Q36–39 C2·33. */
function makeSeries(): Question[] {
  const plan: [Level, number, number][] = [
    ['A1', 4, 3],
    ['A2', 6, 9],
    ['B1', 9, 15],
    ['B2', 10, 21],
    ['C1', 6, 26],
    ['C2', 4, 33],
  ];
  const qs: Question[] = [];
  for (const [level, count, points] of plan) {
    for (let i = 0; i < count; i++) {
      qs.push({
        number: qs.length + 1,
        level,
        points,
        text: 'Texte',
        textHtml: null,
        images: [],
        question: 'Question ?',
        options: { A: 'a', B: 'b', C: 'c', D: 'd' },
        correct: (['A', 'B', 'C', 'D'] as Letter[])[qs.length % 4],
        explanation: null,
      });
    }
  }
  return qs;
}

const all = (qs: Question[], pick: (q: Question) => Letter | undefined): Answers =>
  Object.fromEntries(qs.map((q) => [q.number, pick(q)]).filter(([, v]) => v));

const wrong = (l: Letter): Letter => (l === 'A' ? 'B' : 'A');

describe('computeScore', () => {
  const qs = makeSeries();

  it('totals 699 points over 39 questions', () => {
    const s = computeScore(qs, {});
    expect(s.max).toBe(699);
    expect(s.questionCount).toBe(39);
    expect(s.earned).toBe(0);
    expect(s.answeredCount).toBe(0);
    expect(s.attempted).toBe(0);
  });

  it('gives 699 when everything is correct', () => {
    const s = computeScore(qs, all(qs, (q) => q.correct));
    expect(s.earned).toBe(699);
    expect(s.correctCount).toBe(39);
    expect(s.byLevel.map((b) => [b.level, b.correct, b.earned])).toEqual([
      ['A1', 4, 12],
      ['A2', 6, 54],
      ['B1', 9, 135],
      ['B2', 10, 210],
      ['C1', 6, 156],
      ['C2', 4, 132],
    ]);
  });

  it('gives 0 when everything is wrong, but counts attempted points', () => {
    const s = computeScore(qs, all(qs, (q) => wrong(q.correct)));
    expect(s.earned).toBe(0);
    expect(s.attempted).toBe(699);
    expect(s.answeredCount).toBe(39);
    expect(s.correctCount).toBe(0);
  });

  it('scores a partial attempt (live score)', () => {
    const answers: Answers = { 1: qs[0].correct, 2: wrong(qs[1].correct), 11: qs[10].correct };
    const s = computeScore(qs, answers);
    expect(s.earned).toBe(3 + 15);
    expect(s.attempted).toBe(3 + 3 + 15);
    expect(s.correctCount).toBe(2);
    expect(s.answeredCount).toBe(3);
    const a1 = s.byLevel.find((b) => b.level === 'A1')!;
    expect(a1).toMatchObject({ total: 4, answered: 2, correct: 1, earned: 3, max: 12 });
  });
});

describe('cefrLevel (TCF bands)', () => {
  it.each([
    [0, null],
    [99, null],
    [100, 'A1'],
    [199, 'A1'],
    [200, 'A2'],
    [299, 'A2'],
    [300, 'B1'],
    [399, 'B1'],
    [400, 'B2'],
    [499, 'B2'],
    [500, 'C1'],
    [599, 'C1'],
    [600, 'C2'],
    [699, 'C2'],
  ])('%i → %s', (score, level) => {
    expect(cefrLevel(score)).toBe(level);
  });

  it('labels scores below A1', () => {
    expect(cefrLabel(42)).toBe('Inférieur à A1');
    expect(cefrLabel(411)).toBe('B2');
  });
});

describe('nclcLevel (compréhension écrite)', () => {
  it.each([
    [341, null],
    [342, 4],
    [374, 4],
    [375, 5],
    [406, 6],
    [452, 6],
    [453, 7],
    [499, 8],
    [524, 9],
    [548, 9],
    [549, 10],
    [699, 10],
  ])('%i → NCLC %s', (score, nclc) => {
    expect(nclcLevel(score)).toBe(nclc);
  });

  it('labels the extremes', () => {
    expect(nclcLabel(100)).toBe('NCLC < 4');
    expect(nclcLabel(650)).toBe('NCLC 10+');
  });
});

describe('elapsedMs', () => {
  it('excludes paused time and stops at pause/finish', () => {
    const base = { startedAt: 1_000, pausedMs: 0, pausedAt: null, finishedAt: null };
    expect(elapsedMs(base, 61_000)).toBe(60_000);
    expect(elapsedMs({ ...base, pausedMs: 10_000 }, 61_000)).toBe(50_000);
    expect(elapsedMs({ ...base, pausedAt: 31_000 }, 999_999)).toBe(30_000);
    expect(elapsedMs({ ...base, finishedAt: 11_000 }, 999_999)).toBe(10_000);
  });
});
