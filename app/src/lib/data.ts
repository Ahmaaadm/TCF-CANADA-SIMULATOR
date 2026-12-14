import 'server-only';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { sanitizeDocumentHtml } from './sanitize';
import type { Series, SeriesSummary } from './types';

/**
 * Data access for series. Today: JSON files in ../data/series (produced by the scraper).
 * To move to a database later, re-implement these two functions; nothing else reads the files.
 */
// Read at build time only: the site is exported as static files.
const SERIES_DIR = process.env.SERIES_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), '..', 'data', 'series');
const FILE_RE = /^serie-\d+\.json$/;

async function readSeriesFile(file: string): Promise<Series> {
  return JSON.parse(await readFile(path.join(SERIES_DIR, file), 'utf8')) as Series;
}

export async function getSeriesIndex(): Promise<SeriesSummary[]> {
  const files = (await readdir(SERIES_DIR)).filter((f) => FILE_RE.test(f));
  const all = await Promise.all(files.map(readSeriesFile));
  return all
    .map((s) => ({
      id: s.id,
      number: s.number,
      title: s.title,
      questionCount: s.questions.length,
      totalPoints: s.totalPoints,
      durationMinutes: s.durationMinutes,
    }))
    .sort((a, b) => a.number - b.number);
}

/** Returns the series ready for the client: document HTML sanitized, source metadata dropped. */
export async function getSeries(id: string): Promise<Series | null> {
  if (!/^serie-\d+$/.test(id)) return null;
  let s: Series;
  try {
    s = await readSeriesFile(`${id}.json`);
  } catch {
    return null;
  }
  return {
    id: s.id,
    number: s.number,
    title: s.title,
    durationMinutes: s.durationMinutes,
    totalPoints: s.totalPoints,
    questions: s.questions.map((q) => ({
      number: q.number,
      level: q.level,
      points: q.points,
      text: q.text,
      textHtml: q.textHtml ? sanitizeDocumentHtml(q.textHtml) : null,
      images: q.images, // served from public/media (copied from data/media before dev/build)
      question: q.question,
      options: q.options,
      correct: q.correct,
      explanation: q.explanation,
      justificationQuotes: q.justificationQuotes ?? [],
    })),
  };
}
