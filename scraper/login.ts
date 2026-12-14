/**
 * Manual login: opens a VISIBLE browser on the login page and waits for YOU to log in
 * (email, password, verification code). Nothing is typed or automated here.
 *
 * The session is saved to auth.json when either:
 *   - you press Enter in this terminal, or
 *   - the script sees that you have left the login pages and a protected page opens without
 *     redirecting to /connexion (checked every few seconds).
 *
 * Usage: npm run login
 */
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { AUTH_FILE, SITE_URL, isLoginUrl, run, sleep } from './lib/session.ts';

const PROTECTED_URL = `${SITE_URL}/epreuve/comprehension-ecrite/entrainement/comprehension-ecrite-test-1`;
const TIMEOUT_MS = 15 * 60_000;

run(async () => {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ locale: 'fr-FR', viewport: null });
  const page = await context.newPage();

  await page.goto(`${SITE_URL}/connexion?redirect_url=${encodeURIComponent(PROTECTED_URL)}`);

  console.log('\n→ Connectez-vous dans la fenêtre Chromium (e-mail, mot de passe, code de vérification).');
  console.log('  La session sera enregistrée automatiquement dès que la connexion est détectée.');
  if (process.stdin.isTTY) console.log('  (Ou appuyez sur Entrée ici une fois connecté.)');

  let enterPressed = false;
  const rl = process.stdin.isTTY ? createInterface({ input: process.stdin }) : null;
  rl?.once('line', () => (enterPressed = true));

  const started = Date.now();
  let done = false;
  while (!done) {
    if (Date.now() - started > TIMEOUT_MS) throw new Error('Délai de 15 minutes dépassé, aucune session enregistrée.');
    if (page.isClosed() || !browser.isConnected()) throw new Error('Fenêtre fermée avant la fin de la connexion.');
    await sleep(2000);

    const leftLoginPages = !isLoginUrl(page.url());
    if (!enterPressed && !leftLoginPages) continue;

    // Confirm in a separate tab that a protected page no longer redirects to the login page.
    const probe = await context.newPage();
    try {
      await probe.goto(PROTECTED_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await sleep(1500); // let client-side redirects happen
      if (!isLoginUrl(probe.url())) {
        done = true;
      } else if (enterPressed) {
        console.log('  Pas encore connecté (redirection vers /connexion). Terminez la connexion puis réessayez.');
        enterPressed = false;
        rl?.once('line', () => (enterPressed = true));
      }
    } finally {
      await probe.close();
    }
  }

  await context.storageState({ path: AUTH_FILE });
  console.log(`\n✔ Session enregistrée dans ${AUTH_FILE} (fichier ignoré par git).`);
  rl?.close();
  await browser.close();
});
