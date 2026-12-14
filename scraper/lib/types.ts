export type Letter = 'A' | 'B' | 'C' | 'D';
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D'];
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface SeriesIndexEntry {
  number: number; // "Série N" as shown on the site
  title: string; // "Série N"
  slug: string; // real slug, e.g. "comprehension-ecrite-test-50" for Série 42
  url: string;
}

export interface Question {
  number: number;
  level: Level;
  points: number;
  text: string; // reading document, plain text with line breaks
  textHtml: string | null; // reading document HTML as provided by the site
  images: string[]; // local paths relative to /data, e.g. "media/serie-01/q1.png"
  question: string;
  options: Record<Letter, string>;
  correct: Letter;
  explanation: string | null; // site's explanation, else its AI reasoning
  justificationQuotes: string[];
  /** imageUrl: original document image; embeddedImages: local /media path → original URL of images inside textHtml. */
  source: { questionId: number; imageUrl: string | null; embeddedImages?: Record<string, string> };
}

export interface Series {
  id: string; // "serie-01"
  number: number;
  title: string; // "Série 1"
  sourceSlug: string;
  sourceSeriesId: number | null;
  durationMinutes: number;
  totalPoints: number;
  scrapedAt: string;
  questions: Question[];
}

export const seriesId = (n: number) => `serie-${String(n).padStart(2, '0')}`;
