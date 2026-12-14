// Collects the CSS classes used inside the scraped documents (data/series/*.json → textHtml)
// into src/app/doc-classes.generated.txt, which Tailwind scans (see globals.css @source).
// Runs automatically before `dev` and `build`.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const dir = process.env.SERIES_DIR ?? path.join(process.cwd(), '..', 'data', 'series');
const classes = new Set();
for (const f of readdirSync(dir).filter((f) => /^serie-\d+\.json$/.test(f))) {
  for (const q of JSON.parse(readFileSync(path.join(dir, f), 'utf8')).questions) {
    for (const m of (q.textHtml ?? '').matchAll(/class="([^"]+)"/g)) m[1].split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
  }
}
const out = path.join(process.cwd(), 'src', 'app', 'doc-classes.generated.txt');
writeFileSync(out, [...classes].sort().join('\n') + '\n');
console.log(`doc-classes: ${classes.size} classes → ${path.relative(process.cwd(), out)}`);
