import { test } from '@playwright/test';
import { STANDARD_BACKEND, SZENARIEN } from '../e2e-screenshots/szenarien';
import { backendSimulieren } from './backend-mock';
import { barrierefrei } from './barrierefreiheit';

// Jeder Zustand aus den Screenshot-Szenarien (e2e-screenshots/szenarien.ts) gegen WCAG 2.2 AA, am Desktop und
// bei 390 px (#114). Ein neues Szenario wird damit auch geprüft. Nur im Projekt chromium (Tag @a11y,
// playwright.config.ts): axe liefert in allen Browsern dasselbe.
const BREITEN = [
  { name: 'Desktop', viewport: { width: 1280, height: 800 } },
  { name: '390 px', viewport: { width: 390, height: 844 } },
];

for (const { name: breite, viewport } of BREITEN) {
  test.describe(breite, { tag: '@a11y' }, () => {
    test.use({ viewport });

    for (const [name, { beschreibung, pfad, backend, schritte, ausnahmen }] of Object.entries(
      SZENARIEN,
    )) {
      test(`${name}: ${beschreibung}`, async ({ page }) => {
        await backendSimulieren(page, backend ?? STANDARD_BACKEND);
        await page.goto(pfad);
        await page.locator('h1').first().waitFor({ state: 'attached' });
        await page.waitForLoadState('networkidle');
        await schritte?.(page);
        await barrierefrei(page, ausnahmen);
      });
    }
  });
}
