/**
 * Collects all Compréhension écrite series (number, title, real slug, URL) from the list page.
 * Slugs do not follow the numbering (e.g. Série 42 → comprehension-ecrite-test-50), so we read them.
 *
 * Usage: npm run list-series   →   data/series-index.json
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, SITE_URL, gotoAuthed, openSession, run } from './lib/session.ts';
import type { SeriesIndexEntry } from './lib/types.ts';

const LIST_URL = `${SITE_URL}/epreuve/comprehension-ecrite/series`;
const OUT = path.join(ROOT, 'data', 'series-index.json');

run(async () => {
  const { browser, context, page } = await openSession();
  console.log(`→ ${LIST_URL}`);
  await gotoAuthed(page, LIST_URL);

  // innerText keeps block boundaries: "Série 1\n39 questions" or "Série 1\nC2 · 593/699".
  const raw = await page.$$eval('a[href*="/epreuve/comprehension-ecrite/entrainement/"]', (as) =>
    as.map((a) => ({ text: (a as HTMLElement).innerText ?? '', href: a.getAttribute('href') ?? '' })),
  );

  const seen = new Set<string>();
  const entries: SeriesIndexEntry[] = [];
  for (const { text, href } of raw) {
    const m = text.match(/^\s*S[ée]rie\s+(\d+)\s*$/im);
    const slug = href.split('?')[0].split('/').filter(Boolean).pop() ?? '';
    if (!m || !slug || seen.has(slug)) continue;
    seen.add(slug);
    const number = Number(m[1]);
    entries.push({ number, title: `Série ${number}`, slug, url: new URL(href, SITE_URL).toString() });
  }

  entries.sort((a, b) => a.number - b.number);
  const numbers = entries.map((e) => e.number);
  const dupes = numbers.filter((n, i) => numbers.indexOf(n) !== i);
  console.log(`✔ ${entries.length} séries trouvées`);
  if (dupes.length || entries.some((e) => !Number.isInteger(e.number))) {
    console.warn('⚠ Numéros suspects :', dupes, entries.filter((e) => !Number.isInteger(e.number)));
  }
  for (const e of entries.filter((e) => !e.slug.endsWith(`-test-${e.number}`))) {
    console.log(`  Slug irrégulier : ${e.title} → ${e.slug}`);
  }

  writeFileSync(OUT, JSON.stringify(entries, null, 2) + '\n');
  console.log(`→ ${OUT}`);
  await context.storageState({ path: path.join(ROOT, 'auth.json') }); // keep refreshed cookies
  await browser.close();
});
