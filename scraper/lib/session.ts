import 'dotenv/config';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const AUTH_FILE = path.join(ROOT, 'auth.json');
export const SITE_URL = (process.env.SITE_URL ?? 'https://www.formation-tcfcanada.com').replace(/\/$/, '');
export const NAV_DELAY_MS = Number(process.env.NAV_DELAY_MS ?? 1500);

/** Paths that mean "not logged in". */
const LOGIN_PATH_RE = /^\/(connexion|inscription|sign-in|sign-up)(\/|$)/;

export class SessionExpiredError extends Error {
  constructor() {
    super(
      'Session expirée ou absente : le site a redirigé vers la page de connexion.\n' +
        '→ Relancez `npm run login`, connectez-vous dans la fenêtre, puis relancez ce script.',
    );
    this.name = 'SessionExpiredError';
  }
}

export function isLoginUrl(url: string): boolean {
  try {
    return LOGIN_PATH_RE.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polite delay between page navigations: NAV_DELAY_MS plus up to 500 ms of jitter. */
export const politeDelay = () => sleep(NAV_DELAY_MS + Math.floor(Math.random() * 500));

/** Opens a browser context that reuses the saved session (auth.json). */
export async function openSession(opts: { headless?: boolean } = {}): Promise<{
  browser: Browser;
  context: BrowserContext;
  page: Page;
}> {
  if (!existsSync(AUTH_FILE)) {
    throw new Error('auth.json introuvable. Lancez d’abord `npm run login`.');
  }
  const browser = await chromium.launch({ headless: opts.headless ?? true });
  const context = await browser.newContext({ storageState: AUTH_FILE, locale: 'fr-FR' });
  const page = await context.newPage();
  return { browser, context, page };
}

/** Navigates and throws SessionExpiredError if we land on the login page. */
export async function gotoAuthed(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
  if (isLoginUrl(page.url())) throw new SessionExpiredError();
}

/** Runs a script's main() and prints session errors clearly. */
export function run(main: () => Promise<void>): void {
  main().catch((err) => {
    if (err instanceof SessionExpiredError) {
      console.error(`\n✖ ${err.message}\n`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });
}
