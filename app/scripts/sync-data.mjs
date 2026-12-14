// Runs before `dev` and `build` (predev/prebuild):
//  1. copies the document pictures data/media → public/media, so they are served as static files;
//  2. collects the CSS classes used inside the scraped documents into src/app/doc-classes.generated.txt,
//     which Tailwind scans (see globals.css @source).
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), '..', 'data');

// 1. pictures
const from = path.join(dataDir, 'media');
const to = path.join(process.cwd(), 'public', 'media');
rmSync(to, { recursive: true, force: true });
if (existsSync(from)) cpSync(from, to, { recursive: true, filter: (src) => !src.endsWith('.gitkeep') });
const count = existsSync(to) ? readdirSync(to, { recursive: true }).filter((f) => /\.\w+$/.test(String(f))).length : 0;
console.log(`sync-data: ${count} pictures → public/media`);

// 2. CSS classes used in document HTML
const classes = new Set();
const seriesDir = path.join(dataDir, 'series');
for (const f of readdirSync(seriesDir).filter((f) => /^serie-\d+\.json$/.test(f))) {
  for (const q of JSON.parse(readFileSync(path.join(seriesDir, f), 'utf8')).questions) {
    for (const m of (q.textHtml ?? '').matchAll(/class="([^"]+)"/g)) m[1].split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
  }
}
writeFileSync(path.join(process.cwd(), 'src', 'app', 'doc-classes.generated.txt'), [...classes].sort().join('\n') + '\n');
console.log(`sync-data: ${classes.size} CSS classes → src/app/doc-classes.generated.txt`);
