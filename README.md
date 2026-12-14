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
| Download the pictures the app needs (WebP) | `npm run images` | `data/media/serie-XX/*.webp` |
| Check the data | `npm run validate` | report, exit code 1 on errors |

How it works: each exam page embeds the full series in its Next.js server-component payload
(`self.__next_f`), including `correctAnswerIndex` and an explanation. The scraper loads each page
**once** and reads that payload: it never clicks “Commencer”, never answers, never submits, so
nothing is written to the account. Pages are loaded one at a time with a 1.5–2 s pause.

- Re-running skips series already complete; `--force` re-scrapes (then run `npm run images` again).
- If the session expired, scripts stop with *“Relancez `npm run login`”*.
- The verification code is never automated; passwords are never stored.
- `npm run investigate -- <slug>` re-runs the Phase-3 network investigation on one page.

### Adding a new series

1. `npm run login` (if the session expired) then `npm run list-series`.
2. `npm run scrape -- <number>` then `npm run images -- <number>`.
3. `npm run validate`, then rebuild/redeploy the app: pages are generated at build time.

### Known data facts (from `npm run validate`)

- 44 series × 39 questions, 699 points each; levels/points always follow
  A1 3 · A2 9 · B1 15 · B2 21 · C1 26 · C2 33.
- Documents are shown as **text**. Pictures are kept only where needed (53 files, ~3 MB, WebP, in git):
  45 documents with no text on the source site (all of Série 44 + a few others), 2 whose question is
  only in the picture, and 6 pictures inside documents (menu, flags…). `npm run images` downloads only
  these (and converts them to WebP if ImageMagick is installed).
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
- Before `dev`/`build`, `scripts/sync-data.mjs` copies `../data/media` to `public/media` (served as static
  files) and collects the CSS classes used inside documents for Tailwind.
- Scores: TCF bands A1 100–199 … C2 600–699, plus the NCLC equivalence for compréhension écrite
  (`src/lib/scoring.ts`).

### Building and hosting (free)

`npm run build` (in `app/`) produces a **static site** in `app/out/` (~16 MB: 48 HTML pages, JS, CSS,
53 pictures). No server or database is needed: any static host can serve it. Check it locally with
`npx serve out`.

**Cloudflare Pages** (free, unlimited bandwidth, commercial use allowed):

1. Push the repo to GitHub.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → *Connect to Git* → pick the repo.
3. Build settings:
   - Framework preset: **None**
   - Root directory: **`app`**
   - Build command: **`npm run build`**
   - Build output directory: **`out`**
   - Environment variable: **`NODE_VERSION` = `22`**
4. Deploy. Every push to `main` redeploys automatically. Add a custom domain (e.g.
   `practice.formation-tcfcanada.com`) under *Custom domains*.

**Netlify** (free, commercial use allowed): `netlify.toml` at the repo root already holds the settings
(base `app`, build `npm run build`, publish `out`, Node 22, Next.js plugin skipped). Netlify → *Add new
project* → *Import an existing project* → GitHub → pick the repo → *Deploy*.

GitHub Pages also works (via a workflow). Vercel's free Hobby plan is for non-commercial use only.

The site is public: anyone with the link can use it. Progress is stored in each visitor's browser.
