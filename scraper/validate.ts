/**
 * Checks every data/series/serie-XX.json and prints a report.
 *   - exactly 39 questions numbered 1–39
 *   - text, question, 4 non-empty options A–D, correct ∈ A–D
 *   - points add up to 699; level/points per position vs. the usual TCF Canada scale (reported, not assumed)
 *   - images exist locally
 *   - the explanation's "la bonne réponse est X" agrees with `correct`
 *   - all 44 series from data/series-index.json are present
 * Exit code 1 if any ERROR.
 *
 * Usage: npm run validate
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/session.ts';
import { LETTERS, seriesId, type Series, type SeriesIndexEntry } from './lib/types.ts';

const DATA = path.join(ROOT, 'data');
const SERIES_DIR = path.join(DATA, 'series');

/** Usual scale: Q1–4 A1·3, Q5–10 A2·9, Q11–19 B1·15, Q20–29 B2·21, Q30–35 C1·26, Q36–39 C2·33 (= 699). */
export function expectedFor(n: number): { level: string; points: number } {
  if (n <= 4) return { level: 'A1', points: 3 };
  if (n <= 10) return { level: 'A2', points: 9 };
  if (n <= 19) return { level: 'B1', points: 15 };
  if (n <= 29) return { level: 'B2', points: 21 };
  if (n <= 35) return { level: 'C1', points: 26 };
  return { level: 'C2', points: 33 };
}

const errors: string[] = [];
const warnings: string[] = [];
const err = (id: string, m: string) => errors.push(`${id}: ${m}`);
const warn = (id: string, m: string) => warnings.push(`${id}: ${m}`);

const files = readdirSync(SERIES_DIR).filter((f) => /^serie-\d+\.json$/.test(f)).sort();
let scaleMismatches = 0;
let explanations = 0;
let questionsTotal = 0;
const duplicateQuestions = new Map<string, string[]>();

for (const f of files) {
  const id = f.replace('.json', '');
  let s: Series;
  try {
    s = JSON.parse(readFileSync(path.join(SERIES_DIR, f), 'utf8'));
  } catch (e) {
    err(id, `JSON invalide (${(e as Error).message})`);
    continue;
  }
  const qs = s.questions ?? [];
  questionsTotal += qs.length;
  if (qs.length !== 39) err(id, `${qs.length} questions au lieu de 39`);
  const nums = qs.map((q) => q.number).join(',');
  if (nums !== Array.from({ length: 39 }, (_, i) => i + 1).join(',')) err(id, `numérotation inattendue : ${nums}`);
  const total = qs.reduce((t, q) => t + (q.points ?? 0), 0);
  if (total !== 699) err(id, `total des points = ${total} (attendu 699)`);

  for (const q of qs) {
    const where = `Q${q.number}`;
    if (!q.text?.trim() && !q.images?.length) err(id, `${where} sans texte ni image`);
    else if (!q.text?.trim()) warn(id, `${where} sans texte (image seulement)`);
    if (/^\$[0-9a-f]+$/i.test(q.text ?? '') || /^\$[0-9a-f]+$/i.test(q.question ?? '')) err(id, `${where} référence RSC non résolue`);
    if (!q.question?.trim()) {
      if (q.images?.length) warn(id, `${where} énoncé seulement dans l’image`);
      else err(id, `${where} sans énoncé de question ni image`);
    }
    if (/<img[^>]+src="https?:/i.test(q.textHtml ?? '')) warn(id, `${where} image intégrée distante (lancer npm run images)`);
    for (const L of LETTERS) if (!q.options?.[L]?.trim()) err(id, `${where} option ${L} vide`);
    if (Object.keys(q.options ?? {}).length !== 4) err(id, `${where} ${Object.keys(q.options ?? {}).length} options`);
    if (!LETTERS.includes(q.correct)) err(id, `${where} bonne réponse invalide : ${q.correct}`);
    const exp = expectedFor(q.number);
    if (q.level !== exp.level || q.points !== exp.points) {
      scaleMismatches++;
      warn(id, `${where} ${q.level}·${q.points} pts (barème habituel : ${exp.level}·${exp.points})`);
    }
    for (const img of q.images ?? []) if (!existsSync(path.join(DATA, img))) err(id, `${where} image manquante : ${img}`);
    if (q.explanation) {
      explanations++;
      const m = q.explanation.match(/bonne réponse (?:est|serait)(?: donc)?(?: la)?(?: réponse)? ?:? ?«? ?([ABCD])\b/i);
      if (m && m[1].toUpperCase() !== q.correct) err(id, `${where} explication dit « ${m[1]} » mais correct = ${q.correct}`);
    } else warn(id, `${where} sans explication`);
    const opts = new Set(Object.values(q.options ?? {}).map((o) => o.trim().toLowerCase()));
    if (opts.size < 4) warn(id, `${where} options en double`);
    const key = `${q.question}|${q.text?.slice(0, 80)}`;
    duplicateQuestions.set(key, [...(duplicateQuestions.get(key) ?? []), `${id} Q${q.number}`]);
  }
}

// Coverage vs. the index.
const indexFile = path.join(DATA, 'series-index.json');
if (existsSync(indexFile)) {
  const index = JSON.parse(readFileSync(indexFile, 'utf8')) as SeriesIndexEntry[];
  const missing = index.filter((e) => !files.includes(`${seriesId(e.number)}.json`)).map((e) => e.number);
  if (missing.length) warnings.push(`index : ${missing.length} série(s) pas encore extraites : ${missing.join(', ')}`);
}
const dups = [...duplicateQuestions.values()].filter((v) => v.length > 1);

console.log('=== VALIDATION ===');
console.log(`Séries : ${files.length} · questions : ${questionsTotal} · avec explication : ${explanations}`);
console.log(`Écarts au barème habituel : ${scaleMismatches}`);
if (dups.length) console.log(`Questions identiques dans plusieurs séries : ${dups.length} (ex. ${dups.slice(0, 3).map((d) => d.join(' = ')).join(' ; ')})`);
console.log(`\nErreurs (${errors.length}) :`);
for (const e of errors) console.log(`  ✖ ${e}`);
console.log(`\nAvertissements (${warnings.length}) :`);
for (const w of warnings.slice(0, 60)) console.log(`  ⚠ ${w}`);
if (warnings.length > 60) console.log(`  … et ${warnings.length - 60} autres`);
process.exit(errors.length ? 1 : 0);
