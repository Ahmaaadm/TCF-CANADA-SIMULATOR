/**
 * Phase 3: find out where the exam page gets its data. Read-only by default.
 *
 * Opens ONE series with the saved session and records:
 *   - every network response (URL, method, status, content-type, POST body)
 *   - bodies of JSON / RSC (text/x-component) / text responses → data/raw/investigate/<slug>/responses/
 *   - the inline Next.js flight data (self.__next_f) and the rendered HTML
 *   - a screenshot, then clicks "Suivant" a few times, recording again
 * and searches everything captured for the answer options of question 1, to locate the data source.
 *
 * It does NOT click "Voir les réponses" or "Quitter l'examen" unless you pass --reveal,
 * because those clicks may record a result on the account.
 *
 * Usage:  npm run investigate -- [slug] [--reveal] [--headed]
 *         (default slug: comprehension-ecrite-test-1)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page, Response } from 'playwright';
import { ROOT, SITE_URL, gotoAuthed, openSession, politeDelay, run } from './lib/session.ts';

const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--')) ?? 'comprehension-ecrite-test-1';
const REVEAL = args.includes('--reveal');
const HEADED = args.includes('--headed');
const OUT = path.join(ROOT, 'data', 'raw', 'investigate', slug);
const RESP_DIR = path.join(OUT, 'responses');
mkdirSync(RESP_DIR, { recursive: true });

type Entry = {
  i: number;
  phase: string;
  method: string;
  url: string;
  status: number;
  type: string;
  size: number;
  postData?: string | null;
  file?: string;
};
const log: Entry[] = [];
let phase = 'load';
let counter = 0;
const bodies: { file: string; text: string }[] = [];

const SKIP_TYPES = /image\/|font\/|text\/css|javascript/;

async function onResponse(res: Response) {
  const req = res.request();
  const type = res.headers()['content-type'] ?? '';
  const i = ++counter;
  const entry: Entry = {
    i,
    phase,
    method: req.method(),
    url: res.url(),
    status: res.status(),
    type,
    size: 0,
    postData: req.method() !== 'GET' ? req.postData() : undefined,
  };
  log.push(entry);
  if (SKIP_TYPES.test(type) || res.status() >= 300) return;
  try {
    const text = await res.text();
    entry.size = text.length;
    const ext = type.includes('json') ? 'json' : type.includes('x-component') ? 'rsc.txt' : type.includes('html') ? 'html' : 'txt';
    const name = `${String(i).padStart(3, '0')}-${phase}-${req.method()}-${new URL(res.url()).pathname.replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.${ext}`;
    writeFileSync(path.join(RESP_DIR, name), text);
    entry.file = name;
    bodies.push({ file: name, text });
  } catch {
    /* body unavailable (redirect, aborted) */
  }
}

async function snapshot(page: Page, label: string) {
  await page.screenshot({ path: path.join(OUT, `${label}.png`), fullPage: true });
  writeFileSync(path.join(OUT, `${label}.html`), await page.content());
}

/** Extracts visible option texts of the current question (best-effort, layout-agnostic). */
async function visibleOptionTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll('button, label, [role=radio], li')) {
      const t = (el as HTMLElement).innerText?.trim().replace(/\s+/g, ' ') ?? '';
      const m = t.match(/^([ABCD])[\s.)\-:]+(.{8,})$/);
      if (m) out.push(m[2]);
    }
    return [...new Set(out)];
  });
}

run(async () => {
  const { browser, page } = await openSession({ headless: !HEADED });
  page.on('response', (r) => void onResponse(r));

  const url = `${SITE_URL}/epreuve/comprehension-ecrite/entrainement/${slug}`;
  console.log(`→ Ouverture de ${url}`);
  await gotoAuthed(page, url);
  await page.waitForTimeout(2000);

  // Inline data embedded in the page.
  const embedded = await page.evaluate(() => ({
    nextData: document.querySelector('#__NEXT_DATA__')?.textContent ?? null,
    nextF: Array.isArray((window as any).__next_f)
      ? (window as any).__next_f.map((x: unknown[]) => (typeof x[1] === 'string' ? x[1] : '')).join('')
      : null,
    jsonScripts: [...document.querySelectorAll('script[type="application/json"], script[type="application/ld+json"]')].map(
      (s) => s.textContent ?? '',
    ),
    localStorageKeys: Object.keys(localStorage),
    sessionStorageKeys: Object.keys(sessionStorage),
    bodyText: document.body.innerText,
  }));
  if (embedded.nextF) writeFileSync(path.join(OUT, 'next_f-flight.txt'), embedded.nextF);
  if (embedded.nextData) writeFileSync(path.join(OUT, '__NEXT_DATA__.json'), embedded.nextData);
  writeFileSync(path.join(OUT, 'embedded-summary.json'), JSON.stringify(embedded, null, 2));
  await snapshot(page, 'intro');

  // Cookie banner: decline non-essential cookies.
  const refuse = page.getByRole('button', { name: /tout refuser/i }).first();
  if (await refuse.isVisible().catch(() => false)) await refuse.click();

  // Start screen → "Commencer l'épreuve".
  phase = 'start';
  const start = page.getByRole('button', { name: /commencer/i }).first();
  if (await start.isVisible().catch(() => false)) {
    console.log('→ Clic sur "Commencer l\'épreuve"');
    await start.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(2500);
  }
  writeFileSync(path.join(OUT, 'q1-text.txt'), await page.innerText('body'));
  await snapshot(page, 'q1');

  const q1Options = await visibleOptionTexts(page);
  console.log('Options visibles Q1 :', q1Options);

  // Walk a few questions with "Suivant".
  phase = 'nav';
  for (let n = 2; n <= 4; n++) {
    const next = page.getByRole('button', { name: /suivant/i }).first();
    if (!(await next.isEnabled().catch(() => false))) {
      console.log('  "Suivant" désactivé (il faut répondre d\'abord) : navigation via la grille.');
      const cell = page.getByRole('button', { name: new RegExp(`^${n}$`) }).first();
      if (!(await cell.isEnabled().catch(() => false))) break;
      await cell.click();
    } else {
      await next.click();
    }
    await politeDelay();
    await snapshot(page, `q${n}`);
  }

  if (REVEAL) {
    phase = 'reveal';
    const btn = page.getByRole('button', { name: /voir les réponses/i }).first();
    if (await btn.isVisible().catch(() => false)) {
      console.log('→ Clic sur "Voir les réponses" (--reveal)');
      await btn.click();
      await page.waitForTimeout(3000);
      await snapshot(page, 'after-reveal');
    } else {
      console.log('  Bouton "Voir les réponses" non visible.');
    }
  }

  await page.waitForTimeout(1500);

  // Where do the Q1 option texts appear?
  const sources: Record<string, string[]> = {};
  const haystacks = [
    ...bodies,
    ...(embedded.nextF ? [{ file: 'next_f-flight.txt', text: embedded.nextF }] : []),
    ...(embedded.nextData ? [{ file: '__NEXT_DATA__.json', text: embedded.nextData }] : []),
  ];
  for (const opt of q1Options) {
    const needle = opt.slice(0, 30);
    sources[needle] = haystacks.filter((h) => h.text.includes(needle)).map((h) => h.file);
  }

  // Keys suggesting answers in the captured data.
  const answerHints = haystacks
    .flatMap((h) =>
      [...h.text.matchAll(/"(correct[A-Za-z_]*|is_?[Cc]orrect|answer[A-Za-z_]*|bonne[A-Za-z_]*|reponse[A-Za-z_]*|solution|explanation|explication)"\s*:\s*("[^"]{0,40}"|[^,}\]]{0,20})/g)].map(
        (m) => `${h.file}: ${m[0]}`,
      ),
    )
    .slice(0, 40);

  const report = {
    slug,
    revealClicked: REVEAL,
    responses: log.length,
    nonGetRequests: log.filter((e) => e.method !== 'GET').map((e) => ({ phase: e.phase, method: e.method, url: e.url, status: e.status, postData: e.postData?.slice(0, 500) })),
    dataResponses: log.filter((e) => /json|x-component/.test(e.type)).map((e) => ({ phase: e.phase, method: e.method, url: e.url, type: e.type, size: e.size, file: e.file })),
    embedded: {
      hasNextData: !!embedded.nextData,
      nextFlightChars: embedded.nextF?.length ?? 0,
      jsonScripts: embedded.jsonScripts.length,
      localStorageKeys: embedded.localStorageKeys,
      sessionStorageKeys: embedded.sessionStorageKeys,
    },
    q1OptionsFoundIn: sources,
    answerHints,
  };
  writeFileSync(path.join(OUT, 'network-log.json'), JSON.stringify(log, null, 2));
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('\n=== RAPPORT ===');
  console.log(JSON.stringify(report, null, 2));
  console.log(`\nFichiers : ${OUT}`);
  await browser.close();
});
