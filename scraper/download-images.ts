/**
 * Downloads the document images of already-scraped series (optional: the app works on text alone).
 * Images are public files on Vercel Blob storage (source.imageUrl), so no session is needed.
 * Resumable: images already on disk are skipped. Sequential, with a small delay.
 *
 * Usage: npm run images            # all series
 *        npm run images -- 12 13   # some series
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, run, sleep } from './lib/session.ts';
import type { Series } from './lib/types.ts';

const DATA = path.join(ROOT, 'data');
const SERIES_DIR = path.join(DATA, 'series');
const wanted = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);

async function fetchWithRetry(url: string): Promise<{ body: Buffer; type: string }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { body: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') ?? '' };
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(2000 * attempt);
    }
  }
}

run(async () => {
  const files = readdirSync(SERIES_DIR).filter((f) => /^serie-\d+\.json$/.test(f)).sort();
  let downloaded = 0;
  let failed = 0;
  for (const [i, f] of files.entries()) {
    const file = path.join(SERIES_DIR, f);
    const s = JSON.parse(readFileSync(file, 'utf8')) as Series;
    if (wanted.length && !wanted.includes(s.number)) continue;
    let changed = false;
    for (const q of s.questions) {
      const url = q.source?.imageUrl;
      if (!url) continue;
      const ext = (url.match(/\.(png|jpe?g|webp|gif)(?:\?|$)/i)?.[1] ?? 'png').toLowerCase().replace('jpeg', 'jpg');
      const rel = `media/${s.id}/q${q.number}.${ext}`;
      if (existsSync(path.join(DATA, rel))) {
        if (!q.images.includes(rel)) {
          q.images = [rel];
          changed = true;
        }
        continue;
      }
      process.stdout.write(`\r[${i + 1}/${files.length}] ${s.title} · image ${q.number}/${s.questions.length}   `);
      try {
        const { body } = await fetchWithRetry(url);
        mkdirSync(path.join(DATA, 'media', s.id), { recursive: true });
        writeFileSync(path.join(DATA, rel), body);
        q.images = [rel];
        changed = true;
        downloaded++;
      } catch (err) {
        failed++;
        console.warn(`\n  ⚠ ${s.id} Q${q.number} : ${(err as Error).message}`);
      }
      await sleep(150);
    }
    // Images embedded inside the document HTML (<img src="https://…">): download and point to /media/….
    for (const q of s.questions) {
      if (!q.textHtml || !/<img[^>]+src="https?:/i.test(q.textHtml)) continue;
      let k = 0;
      const srcs = [...q.textHtml.matchAll(/<img[^>]+src="(https?:[^"]+)"/gi)].map((m) => m[1]);
      for (const src of srcs) {
        k++;
        const ext = (src.match(/\.(png|jpe?g|webp|gif)(?:\?|$)/i)?.[1] ?? 'png').toLowerCase().replace('jpeg', 'jpg');
        const rel = `media/${s.id}/q${q.number}-img${k}.${ext}`;
        try {
          if (!existsSync(path.join(DATA, rel))) {
            const { body } = await fetchWithRetry(src);
            mkdirSync(path.join(DATA, 'media', s.id), { recursive: true });
            writeFileSync(path.join(DATA, rel), body);
            downloaded++;
            await sleep(150);
          }
          q.textHtml = q.textHtml.split(`src="${src}"`).join(`src="/${rel}"`);
          q.source.embeddedImages = { ...q.source.embeddedImages, [`/${rel}`]: src }; // fallback for the app
          changed = true;
        } catch (err) {
          failed++;
          console.warn(`\n  ⚠ ${s.id} Q${q.number} image intégrée : ${(err as Error).message}`);
        }
      }
    }
    if (changed) writeFileSync(file, JSON.stringify(s, null, 2) + '\n'); // saved after each series
  }
  console.log(`\nTerminé : ${downloaded} image(s) téléchargée(s), ${failed} échec(s).`);
});
