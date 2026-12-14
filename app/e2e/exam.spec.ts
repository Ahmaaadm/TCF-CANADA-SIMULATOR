import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

type Letter = 'A' | 'B' | 'C' | 'D';
const series = JSON.parse(readFileSync(path.join(__dirname, '..', '..', 'data', 'series', 'serie-01.json'), 'utf8')) as {
  questions: { number: number; points: number; correct: Letter }[];
};
const correctOf = (n: number) => series.questions[n - 1].correct;
const wrongOf = (n: number): Letter => (correctOf(n) === 'A' ? 'B' : 'A');
const pts = (n: number) => series.questions[n - 1].points;

const option = (page: Page, l: Letter) => page.locator(`[data-letter="${l}"]`);
const gridCell = (page: Page, n: number) => page.getByRole('button', { name: new RegExp(`^Question ${n},`) });

test.beforeEach(async ({ page }) => {
  await page.goto('/comprehension-ecrite/serie/serie-01');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('mode entraînement: instant feedback, locking, live score, grid colors, persistence', async ({ page }) => {
  await page.getByRole('button', { name: /commencer l’épreuve/i }).click();
  await expect(page.getByText('Question 1 / 39')).toBeVisible();

  // Correct answer → green ✓, feedback, score
  const good = correctOf(1);
  await option(page, good).click();
  await expect(option(page, good)).toHaveAttribute('data-state', 'correct');
  await expect(option(page, good)).toHaveClass(/bg-green-50/);
  await expect(page.getByTestId('feedback')).toContainText('Bonne réponse');
  await expect(page.getByTestId('live-score')).toContainText(`Score : ${pts(1)} pts / ${pts(1)} tentés`);
  await expect(gridCell(page, 1)).toHaveAccessibleName(/bonne réponse/);

  // Locked: another click changes nothing
  await expect(option(page, wrongOf(1))).toHaveAttribute('aria-disabled', 'true');
  await option(page, wrongOf(1)).click({ force: true });
  await expect(option(page, wrongOf(1))).toHaveAttribute('data-state', 'idle');
  await expect(option(page, good)).toHaveAttribute('data-state', 'correct');

  // Wrong answer → chosen red ✗ + correct one green
  await page.getByRole('button', { name: /suivant/i }).click();
  await expect(page.getByText('Question 2 / 39')).toBeVisible();
  await option(page, wrongOf(2)).click();
  await expect(option(page, wrongOf(2))).toHaveAttribute('data-state', 'wrong');
  await expect(option(page, wrongOf(2))).toHaveClass(/bg-red-50/);
  await expect(option(page, correctOf(2))).toHaveAttribute('data-state', 'correct');
  await expect(page.getByTestId('feedback')).toContainText(`La bonne réponse est ${correctOf(2)}`);
  await expect(page.getByTestId('live-score')).toContainText(`Score : ${pts(1)} pts / ${pts(1) + pts(2)} tentés`);
  await expect(page.getByTestId('live-score')).toContainText('1 correcte sur 2');
  await expect(gridCell(page, 2)).toHaveAccessibleName(/mauvaise réponse/);
  await expect(gridCell(page, 3)).toHaveAccessibleName(/non répondue/);

  // Keyboard: → then the letter
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Question 3 / 39')).toBeVisible();
  await page.keyboard.press(correctOf(3).toLowerCase());
  await expect(option(page, correctOf(3))).toHaveAttribute('data-state', 'correct');

  // Refresh keeps progress
  await page.reload();
  await expect(page.getByText('Série en cours')).toBeVisible();
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await expect(page.getByText('Question 3 / 39')).toBeVisible();
  await expect(option(page, correctOf(3))).toHaveAttribute('data-state', 'correct');
  await expect(page.getByTestId('live-score')).toContainText('2 correctes sur 3');
});

test('mode examen: no feedback until the end, then results /699', async ({ page }) => {
  await page.getByLabel(/mode examen/i).check();
  await page.getByRole('button', { name: /commencer l’épreuve/i }).click();

  await option(page, wrongOf(1)).click();
  await expect(option(page, wrongOf(1))).toHaveAttribute('data-state', 'selected');
  await expect(page.getByTestId('feedback')).toHaveCount(0);
  await expect(page.getByTestId('live-score')).toHaveCount(0);
  // Answers can be changed in exam mode
  await option(page, correctOf(1)).click();
  await expect(option(page, correctOf(1))).toHaveAttribute('data-state', 'selected');
  await expect(gridCell(page, 1)).toHaveAccessibleName(/répondue/);

  await page.getByRole('button', { name: /quitter/i }).click();
  await page.getByRole('button', { name: /terminer et voir mes résultats/i }).click();
  await expect(page.getByTestId('final-score')).toContainText(`${pts(1)}`);
  await expect(page.getByTestId('final-score')).toContainText('/ 699');
  await expect(page.getByTestId('final-level')).toContainText('Inférieur à A1');

  // Review a missed question
  await page.getByRole('button', { name: 'Revoir la question 2', exact: true }).click();
  await expect(page.getByText('Question 2 / 39')).toBeVisible();
  await expect(option(page, correctOf(2))).toHaveAttribute('data-state', 'correct');

  // Series list shows it as done
  await page.goto('/comprehension-ecrite/series');
  await page.getByRole('tab', { name: /terminés/i }).first().click();
  await expect(page.getByRole('link', { name: /Série 1\b/ })).toContainText(`${pts(1)}/699`);
});
