// Shapes of the JSON files produced by the scraper (data/series/serie-XX.json).

export type Letter = 'A' | 'B' | 'C' | 'D';
export const LETTERS: readonly Letter[] = ['A', 'B', 'C', 'D'];

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export const LEVELS: readonly Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface Question {
  number: number;
  level: Level;
  points: number;
  text: string;
  textHtml: string | null;
  images: string[];
  imageFallbackUrl?: string | null; // remote original, used when no local image was downloaded
  question: string;
  options: Record<Letter, string>;
  correct: Letter;
  explanation: string | null;
  justificationQuotes?: string[];
}

export interface Series {
  id: string;
  number: number;
  title: string;
  durationMinutes: number;
  totalPoints: number;
  questions: Question[];
}

export interface SeriesSummary {
  id: string;
  number: number;
  title: string;
  questionCount: number;
  totalPoints: number;
  durationMinutes: number;
}

export type Mode = 'entrainement' | 'examen';
