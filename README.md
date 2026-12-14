# Compréhension écrite TCF Canada, avec correction immédiate

Two parts:

- **`scraper/`** (repo root): collects the 44 Compréhension écrite series of formation-tcfcanada.com
  (questions, options, correct answers, explanations) into `data/series/serie-XX.json`.
- **`app/`**: a Next.js app (App Router, TypeScript, Tailwind) for practising those series with
  **instant feedback** (green ✓ / red ✗, correct answer, explanation) or in classic exam mode.

## 1. Scraper

Requires Node ≥ 22. From the repo root:

```bash
npm install
npx playwright install chromium
cp .env.example .env        # optional: SITE_URL, NAV_DELAY_MS
```

| Step | Command | Output |
| --- | --- | --- |
| Log in **manually** (email, password, code) in a visible browser | `npm run login` | `auth.json` (git-ignored) |
| List all series and their real slugs | `npm run list-series` | `data/series-index.json` |
| Scrape one series / several / all | `npm run scrape -- 1` · `npm run scrape -- 3 7` · `npm run scrape -- --all` | `data/series/serie-XX.json` |
| Download document images (optional, slow) | `npm run images` | `data/media/serie-XX/qN.png` |
| Check the data | `npm run validate` | report, exit code 1 on errors |

How it works: each exam page embeds the full series in its Next.js server-component payload
(`self.__next_f`), including `correctAnswerIndex` and an explanation. The scraper loads each page
**once** and reads that payload: it never clicks “Commencer”, never answers, never submits, so
nothing is written to the account. Pages are loaded one at a time with a 1.5–2 s pause.

- Re-running skips series already complete; `--force` re-scrapes, `--no-images` skips images.
- If the session expired, scripts stop with *“Relancez `npm run login`”*.
- The verification code is never automated; passwords are never stored.
- `npm run investigate -- <slug>` re-runs the Phase-3 network investigation on one page.

### Adding a new series

1. `npm run login` (if the session expired) then `npm run list-series`.
2. `npm run scrape -- <number>` (and `npm run images -- <number>` if you want its images).
3. `npm run validate`, then rebuild/redeploy the app: pages are generated at build time.

### Known data facts (from `npm run validate`)

- 44 series × 39 questions, 699 points each; levels/points always follow
  A1 3 · A2 9 · B1 15 · B2 21 · C1 26 · C2 33.
- Some documents exist only as an image on the source site (all of Série 44, and a few
  questions elsewhere): the app shows the image for those.
- ~75 questions have no explanation (all of Série 44 included).

## 2. App

```bash
cd app
npm install
npm run dev            # http://localhost:3000
npm run build && npm start
npm test               # unit tests (scoring, CEFR/NCLC levels, timer)
npm run test:e2e       # Playwright, against the production build (run `npm run build` first)
```

- Reads `../data/series/*.json` at build time (`src/lib/data.ts`). To move to a database, re-implement
  `getSeriesIndex()` / `getSeries()` there; progress storage is behind `ProgressStore` in `src/lib/storage.ts`
  (localStorage today).
- Images are served from `../data/media` by `src/app/media/[...path]/route.ts`; if an image was not
  downloaded, the original URL is used.
- Scores: TCF bands A1 100–199 … C2 600–699, plus the NCLC equivalence for compréhension écrite
  (`src/lib/scoring.ts`).

### Deploying

Pages are prerendered, so the deployed app needs `data/series` at **build** time only, and `data/media`
at run time only if you want local images. Deployment target and access control are still to be decided
(see Phase 7).
