/**
 * Scrapes series into data/series/serie-XX.json, read-only.
 *
 * The exam page embeds the whole series (questions, options, correctAnswerIndex, explanation)
 * in its Next.js server-component payload (self.__next_f.push chunks in the initial HTML).
 * We load the page ONCE per series, never click "Commencer", never answer, never submit.
 *
 * Usage:
 *   npm run scrape -- 1            # one series (by "Série N" number)
 *   npm run scrape -- 1 5 12       # several
 *   npm run scrape -- --all        # all series in data/series-index.json
 *   options: --force (re-scrape even if done), --no-images
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { APIRequestContext, Page } from 'playwright';
import { ROOT, AUTH_FILE, gotoAuthed, openSession, politeDelay, run, sleep } from './lib/session.ts';
import { LETTERS, seriesId, type Level, type Letter, type Question, type Series, type SeriesIndexEntry } from './lib/types.ts';

const DATA = path.join(ROOT, 'data');
const INDEX_FILE = path.join(DATA, 'series-index.json');
const RAW_DIR = path.join(DATA, 'raw', 'series');
const SERIES_DIR = path.join(DATA, 'series');
const MEDIA_DIR = path.join(DATA, 'media');
const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const IMAGES = !args.includes('--no-images');
const ALL = args.includes('--all');
const wanted = args.filter((a) => /^\d+$/.test(a)).map(Number);

/** Raw question object as found in the site's payload. */
interface RawQuestion {
  id: number;
  orderIndex: number;
  points: number;
  imageUrl: string | null;
  prompt: string | null;
  options: string[];
  correctAnswerIndex: number;
  explanation: string | null;
  extractedText: string | null;
  level: string;
  aiReasoning?: string | null;
  justificationQuotes?: string[] | null;
}

/** Joins all `self.__next_f.push([1,"…"])` string chunks of the page into the RSC flight text. */
export function extractFlight(html: string): string {
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let out = '';
  for (const m of html.matchAll(re)) out += JSON.parse(m[1]) as string;
  return out;
}

/** Returns the JSON value (array/object) that starts at `start`, using bracket matching. */
function sliceJson(text: string, start: number): string {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error('JSON non terminé dans le payload');
}

/**
 * Splits the RSC flight into rows "<hexId>:<payload>". Text rows are "<hexId>:T<hexByteLen>,<text>"
 * (no newline terminator, length in UTF-8 bytes); other rows end at "\n".
 */
export function parseRscRows(flight: string): Map<string, { text?: string; json?: string }> {
  const buf = Buffer.from(flight, 'utf8');
  const rows = new Map<string, { text?: string; json?: string }>();
  let p = 0;
  while (p < buf.length) {
    const colon = buf.indexOf(0x3a, p); // ':'
    if (colon < 0) break;
    const id = buf.toString('utf8', p, colon);
    if (!/^[0-9a-f]+$/i.test(id)) {
      // not at a row boundary: skip to next line
      const nl = buf.indexOf(0x0a, p);
      if (nl < 0) break;
      p = nl + 1;
      continue;
    }
    if (buf[colon + 1] === 0x54) {
      // 'T'
      const comma = buf.indexOf(0x2c, colon); // ','
      const len = parseInt(buf.toString('utf8', colon + 2, comma), 16);
      rows.set(id, { text: buf.toString('utf8', comma + 1, comma + 1 + len) });
      p = comma + 1 + len;
    } else {
      let nl = buf.indexOf(0x0a, colon);
      if (nl < 0) nl = buf.length;
      rows.set(id, { json: buf.toString('utf8', colon + 1, nl) });
      p = nl + 1;
    }
  }
  return rows;
}

/** Replaces RSC string references ("$1f" → row 0x1f, "$$x" → "$x") inside a decoded value. */
function resolveRefs<T>(value: T, rows: Map<string, { text?: string; json?: string }>, depth = 0): T {
  if (depth > 20) return value;
  if (typeof value === 'string') {
    if (value.startsWith('$$')) return value.slice(1) as T;
    const m = value.match(/^\$([0-9a-f]+)$/i);
    if (m) {
      const row = rows.get(m[1]);
      if (row?.text !== undefined) return row.text as T;
      if (row?.json !== undefined) {
        try {
          return resolveRefs(JSON.parse(row.json), rows, depth + 1);
        } catch {
          /* keep as is */
        }
      }
      throw new Error(`Référence RSC non résolue : ${value}`);
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => resolveRefs(v, rows, depth + 1)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRefs(v, rows, depth + 1)])) as T;
  }
  return value;
}

export function extractSeriesData(flight: string): { seriesId: number | null; questions: RawQuestion[] } {
  const anchor = flight.indexOf('"correctAnswerIndex"');
  if (anchor < 0) throw new Error('Aucun "correctAnswerIndex" dans la page : format du site changé ?');
  const key = '"questions":[';
  const k = flight.lastIndexOf(key, anchor);
  if (k < 0) throw new Error('Tableau "questions" introuvable');
  const questions = resolveRefs(JSON.parse(sliceJson(flight, k + key.length - 1)) as RawQuestion[], parseRscRows(flight));
  const sid = flight.slice(Math.max(0, k - 5000), k).match(/"series":\{"id":(\d+)/g)?.pop()?.match(/\d+/)?.[0];
  return { seriesId: sid ? Number(sid) : null, questions };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', hellip: '…', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç' };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(e[1] === 'x' ? 2 : 1), e[1] === 'x' ? 16 : 10)) : (ENTITIES[e] ?? m),
  );

/** HTML → plain text keeping paragraphs / line breaks. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<\/(p|div|h[1-6]|li|ul|ol|tr|table|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function parseExtracted(raw: string | null): { content: string | null; question: string | null } {
  if (!raw) return { content: null, question: null };
  try {
    const o = JSON.parse(raw) as { content?: string; question?: string };
    return { content: o.content ?? null, question: o.question ?? null };
  } catch {
    return { content: raw, question: null }; // plain text, not JSON
  }
}

async function downloadImage(request: APIRequestContext, url: string, relDir: string, base: string): Promise<string | null> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await request.get(url, { timeout: 60_000 });
      if (!res.ok()) throw new Error(`HTTP ${res.status()}`);
      const type = res.headers()['content-type'] ?? '';
      const ext = type.includes('jpeg') ? 'jpg' : type.includes('webp') ? 'webp' : type.includes('gif') ? 'gif' : 'png';
      const rel = `media/${relDir}/${base}.${ext}`;
      mkdirSync(path.join(DATA, 'media', relDir), { recursive: true });
      writeFileSync(path.join(DATA, rel), await res.body());
      return rel;
    } catch (err) {
      console.warn(`    image ${base} : tentative ${attempt}/3 échouée (${(err as Error).message})`);
      await sleep(2000 * attempt);
    }
  }
  return null;
}

async function scrapeOne(page: Page, entry: SeriesIndexEntry, pos: string): Promise<Series> {
  const id = seriesId(entry.number);
  console.log(`\n[${pos}] ${entry.title} (${entry.slug})`);

  let html = '';
  const onResp = async (r: import('playwright').Response) => {
    if (r.request().resourceType() === 'document' && r.url().split('?')[0] === entry.url) html = await r.text().catch(() => '');
  };
  page.on('response', onResp);
  await gotoAuthed(page, entry.url);
  page.off('response', onResp);
  if (!html) html = await page.content();
  mkdirSync(RAW_DIR, { recursive: true });
  writeFileSync(path.join(RAW_DIR, `${entry.slug}.html`), html);

  const flight = extractFlight(html);
  const { seriesId: sourceSeriesId, questions: rawQs } = extractSeriesData(flight);
  rawQs.sort((a, b) => a.orderIndex - b.orderIndex);
  writeFileSync(path.join(RAW_DIR, `${entry.slug}.questions.json`), JSON.stringify(rawQs, null, 2));
  console.log(`  ${rawQs.length} questions trouvées dans la page`);

  const questions: Question[] = [];
  for (const [i, q] of rawQs.entries()) {
    const n = q.orderIndex ?? i + 1;
    const ex = parseExtracted(q.extractedText);
    const images: string[] = [];
    if (IMAGES && q.imageUrl) {
      const rel = await downloadImage(page.context().request, q.imageUrl, id, `q${n}`);
      if (rel) images.push(rel);
      await sleep(150);
    }
    if (q.options.length !== 4) console.warn(`  ⚠ Q${n} : ${q.options.length} options`);
    questions.push({
      number: n,
      level: (LEVELS.includes(q.level as Level) ? q.level : q.level) as Level,
      points: q.points,
      text: ex.content ? htmlToText(ex.content) : '',
      textHtml: ex.content,
      images,
      question: (q.prompt ?? ex.question ?? '').trim(),
      options: Object.fromEntries(LETTERS.map((L, j) => [L, (q.options[j] ?? '').trim()])) as Record<Letter, string>,
      correct: LETTERS[q.correctAnswerIndex] ?? ('?' as Letter),
      explanation: q.explanation?.trim() || q.aiReasoning?.trim() || null,
      justificationQuotes: q.justificationQuotes ?? [],
      source: { questionId: q.id, imageUrl: q.imageUrl },
    });
    process.stdout.write(`\r  question ${n}/${rawQs.length}`);
  }
  process.stdout.write('\n');

  return {
    id,
    number: entry.number,
    title: entry.title,
    sourceSlug: entry.slug,
    sourceSeriesId,
    durationMinutes: 60,
    totalPoints: questions.reduce((s, q) => s + q.points, 0),
    scrapedAt: new Date().toISOString(),
    questions,
  };
}

function isComplete(file: string): boolean {
  try {
    const s = JSON.parse(readFileSync(file, 'utf8')) as Series;
    return s.questions?.length === 39;
  } catch {
    return false;
  }
}

run(async () => {
  if (!existsSync(INDEX_FILE)) throw new Error('data/series-index.json absent : lancez `npm run list-series`.');
  const index = JSON.parse(readFileSync(INDEX_FILE, 'utf8')) as SeriesIndexEntry[];
  const targets = ALL ? index : index.filter((e) => wanted.includes(e.number));
  if (!targets.length) throw new Error('Rien à faire. Exemple : `npm run scrape -- 1` ou `npm run scrape -- --all`.');
  mkdirSync(SERIES_DIR, { recursive: true });
  mkdirSync(MEDIA_DIR, { recursive: true });

  const { browser, context, page } = await openSession();
  // Only the HTML document is needed: skip images/fonts/media/stylesheets to spare the server.
  await page.route('**/*', (route) =>
    ['image', 'font', 'media', 'stylesheet'].includes(route.request().resourceType()) ? route.abort() : route.continue(),
  );

  const summary: string[] = [];
  try {
    for (const [i, entry] of targets.entries()) {
      const pos = `${i + 1}/${targets.length}`;
      const out = path.join(SERIES_DIR, `${seriesId(entry.number)}.json`);
      if (!FORCE && isComplete(out)) {
        console.log(`[${pos}] ${entry.title} déjà fait, ignorée (--force pour refaire)`);
        continue;
      }
      const series = await scrapeOne(page, entry, pos);
      writeFileSync(out, JSON.stringify(series, null, 2) + '\n'); // saved after each series
      summary.push(`${series.id}: ${series.questions.length} q, ${series.totalPoints} pts`);
      console.log(`  ✔ ${path.relative(ROOT, out)} (${series.questions.length} questions, ${series.totalPoints} pts)`);
      await context.storageState({ path: AUTH_FILE }); // keep refreshed session cookies
      if (i < targets.length - 1) await politeDelay();
    }
  } finally {
    await browser.close();
  }
  console.log(`\nTerminé. ${summary.length} série(s) extraite(s).`);
});
