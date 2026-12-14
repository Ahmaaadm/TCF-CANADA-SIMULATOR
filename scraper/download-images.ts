/**
 * Downloads ONLY the pictures the app needs:
 *   - the document picture of questions with no text, or whose question is only in the picture;
 *   - pictures embedded inside a document's HTML (menu, flags…).
 * Every other document is plain text in the app, so its picture is not needed.
 *
 * Pictures are public files on Vercel Blob storage (no session needed). They are saved as WebP
 * (max 1200 px) when ImageMagick (`magick`) is installed, else kept as downloaded. Resumable,
 * sequential, small delay between downloads.
 *
 * Usage: npm run images            # all series
 *        npm run images -- 12 13   # some series
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, run, sleep } from './lib/session.ts';
import type { Question, Series } from './lib/types.ts';

const DATA = path.join(ROOT, 'data');
const SERIES_DIR = path.join(DATA, 'series');
const wanted = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const HAS_MAGICK = spawnSync('magick', ['-version']).status === 0;

/** The document must be shown as a picture: no text, or the question exists only in the picture. */
const needsPicture = (q: Question) => !q.text.trim() || !q.question.trim();

async function fetchWithRetry(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(2000 * attempt);
    }
  }
}

/** Saves `url` as data/<relBase>.webp (or its original format without ImageMagick); returns the path relative to data/. */
async function savePicture(url: string, relBase: string): Promise<string> {
  const ext = (url.match(/\.(png|jpe?g|webp|gif)(?:\?|$)/i)?.[1] ?? 'png').toLowerCase().replace('jpeg', 'jpg');
  const target = HAS_MAGICK ? `${relBase}.webp` : `${relBase}.${ext}`;
  if (existsSync(path.join(DATA, target))) return target;
  mkdirSync(path.dirname(path.join(DATA, target)), { recursive: true });
  const body = await fetchWithRetry(url);
  if (HAS_MAGICK) {
    const tmp = path.join(DATA, `${relBase}.download.${ext}`);
    writeFileSync(tmp, body);
    const r = spawnSync('magick', [tmp, '-resize', '1200x1200>', '-quality', '80', '-define', 'webp:method=6', path.join(DATA, target)]);
    rmSync(tmp, { force: true });
    if (r.status !== 0) throw new Error(`conversion WebP échouée : ${r.stderr}`);
  } else {
    writeFileSync(path.join(DATA, target), body);
  }
  await sleep(150);
  return target;
}

run(async () => {
  if (!HAS_MAGICK) console.warn('⚠ ImageMagick absent : images gardées au format d’origine (non compressées).');
  const files = readdirSync(SERIES_DIR).filter((f) => /^serie-\d+\.json$/.test(f)).sort();
  let saved = 0;
  let failed = 0;
  for (const f of files) {
    const file = path.join(SERIES_DIR, f);
    const s = JSON.parse(readFileSync(file, 'utf8')) as Series;
    if (wanted.length && !wanted.includes(s.number)) continue;
    let changed = false;

    for (const q of s.questions) {
      // 1. Document picture, only where needed.
      if (needsPicture(q) && q.source?.imageUrl) {
        try {
          const rel = await savePicture(q.source.imageUrl, `media/${s.id}/q${q.number}`);
          if (q.images.length !== 1 || q.images[0] !== rel) {
            q.images = [rel];
            changed = true;
            saved++;
          }
        } catch (err) {
          failed++;
          console.warn(`  ⚠ ${s.id} Q${q.number} : ${(err as Error).message}`);
        }
      } else if (q.images.length) {
        q.images = []; // text document: no picture needed
        changed = true;
      }

      // 2. Pictures embedded inside the document HTML: download and point to /media/….
      if (!q.textHtml) continue;
      const srcs = [...q.textHtml.matchAll(/<img[^>]+src="(https?:[^"]+)"/gi)].map((m) => m[1]);
      for (const [k, src] of srcs.entries()) {
        try {
          const rel = await savePicture(src, `media/${s.id}/q${q.number}-img${k + 1}`);
          q.textHtml = q.textHtml.split(`src="${src}"`).join(`src="/${rel}"`);
          q.source.embeddedImages = { ...q.source.embeddedImages, [`/${rel}`]: src }; // keep the original address
          changed = true;
          saved++;
        } catch (err) {
          failed++;
          console.warn(`  ⚠ ${s.id} Q${q.number} image intégrée : ${(err as Error).message}`);
        }
      }
    }
    if (changed) writeFileSync(file, JSON.stringify(s, null, 2) + '\n'); // saved after each series
  }
  console.log(`Terminé : ${saved} image(s) ajoutée(s), ${failed} échec(s).`);
});
