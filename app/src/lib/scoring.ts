import { LEVELS, type Letter, type Level, type Question } from './types';

export type Answers = Partial<Record<number, Letter>>;

export interface LevelBreakdown {
  level: Level;
  total: number; // questions at this level
  answered: number;
  correct: number;
  earned: number; // points earned
  max: number; // points available
}

export interface Score {
  earned: number; // points for correct answers
  attempted: number; // points available on answered questions
  max: number; // points available in the whole series
  correctCount: number;
  answeredCount: number;
  questionCount: number;
  byLevel: LevelBreakdown[];
}

export const isCorrect = (q: Question, answers: Answers) => answers[q.number] === q.correct;

export function computeScore(questions: Question[], answers: Answers): Score {
  const byLevel = new Map<Level, LevelBreakdown>(
    LEVELS.map((level) => [level, { level, total: 0, answered: 0, correct: 0, earned: 0, max: 0 }]),
  );
  const s: Score = { earned: 0, attempted: 0, max: 0, correctCount: 0, answeredCount: 0, questionCount: questions.length, byLevel: [] };
  for (const q of questions) {
    const b = byLevel.get(q.level) ?? { level: q.level, total: 0, answered: 0, correct: 0, earned: 0, max: 0 };
    byLevel.set(q.level, b);
    b.total++;
    b.max += q.points;
    s.max += q.points;
    const a = answers[q.number];
    if (!a) continue;
    s.answeredCount++;
    s.attempted += q.points;
    b.answered++;
    if (a === q.correct) {
      s.correctCount++;
      s.earned += q.points;
      b.correct++;
      b.earned += q.points;
    }
  }
  s.byLevel = [...byLevel.values()].filter((b) => b.total > 0);
  return s;
}

/**
 * TCF score bands (scale 100–699): A1 100–199, A2 200–299, B1 300–399, B2 400–499, C1 500–599, C2 600–699.
 * Below 100 the level is not reached.
 */
const CEFR_BANDS: { min: number; level: Level }[] = [
  { min: 600, level: 'C2' },
  { min: 500, level: 'C1' },
  { min: 400, level: 'B2' },
  { min: 300, level: 'B1' },
  { min: 200, level: 'A2' },
  { min: 100, level: 'A1' },
];

export function cefrLevel(score: number): Level | null {
  return CEFR_BANDS.find((b) => score >= b.min)?.level ?? null;
}

export const cefrLabel = (score: number) => cefrLevel(score) ?? 'Inférieur à A1';

/** NCLC (Niveaux de compétence linguistique canadiens), compréhension écrite, IRCC equivalence table. */
const NCLC_BANDS: { min: number; nclc: number }[] = [
  { min: 549, nclc: 10 },
  { min: 524, nclc: 9 },
  { min: 499, nclc: 8 },
  { min: 453, nclc: 7 },
  { min: 406, nclc: 6 },
  { min: 375, nclc: 5 },
  { min: 342, nclc: 4 },
];

export function nclcLevel(score: number): number | null {
  return NCLC_BANDS.find((b) => score >= b.min)?.nclc ?? null;
}

export const nclcLabel = (score: number) => {
  const n = nclcLevel(score);
  return n === null ? 'NCLC < 4' : n === 10 ? 'NCLC 10+' : `NCLC ${n}`;
};
