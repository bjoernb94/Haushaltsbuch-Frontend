import { Page, test } from '@playwright/test';
import { join } from 'node:path';
import { backendSimulieren } from '../e2e/backend-mock';
import { STANDARD_BACKEND, Szenario, SZENARIEN } from './szenarien';

// Gesteuert von scripts/screenshots.sh: SCREENSHOTS nennt Szenarien oder Pfade (kommagetrennt, „alle“
// für jedes Szenario), SCREENSHOT_ZIEL den Ordner für die Bilder.
const ziel = process.env['SCREENSHOT_ZIEL'] ?? 'ausgaben/screenshots';
const auswahl = (process.env['SCREENSHOTS'] ?? 'alle').split(',').filter(Boolean);

function szenario(name: string): [string, Szenario] {
  if (name.startsWith('/')) {
    // Ein Pfad ohne eigenes Szenario: angemeldet mit Beispieldaten.
    const datei = name.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'wurzel';
    return [datei, { beschreibung: name, pfad: name }];
  }
  const gefunden = SZENARIEN[name];
  if (!gefunden) {
    throw new Error(
      `Unbekanntes Szenario „${name}“. Vorhanden: ${Object.keys(SZENARIEN).join(', ')}`,
    );
  }
  return [name, gefunden];
}

/** Wartet, bis Ein- und Ausblendungen fertig sind; laufende Zeitbalken (über 2 s) zählen nicht. */
async function ruhig(page: Page) {
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const kurze = document.getAnimations().filter((animation) => {
      const timing = animation.effect?.getComputedTiming();
      return timing && timing.iterations !== Infinity && Number(timing.endTime) <= 2000;
    });
    await Promise.all(kurze.map((animation) => animation.finished.catch(() => undefined)));
  });
}

const namen = auswahl.includes('alle') ? Object.keys(SZENARIEN) : auswahl;

for (const [datei, { beschreibung, pfad, backend, schritte, ganzeSeite }] of namen.map(szenario)) {
  test(`${datei}: ${beschreibung}`, async ({ page }, info) => {
    await backendSimulieren(page, backend ?? STANDARD_BACKEND);
    await page.goto(pfad);
    await page.locator('h1').first().waitFor({ state: 'attached' });
    await page.waitForLoadState('networkidle');
    await schritte?.(page);
    await ruhig(page);
    await page.screenshot({
      path: join(ziel, `${datei}-${info.project.name}.png`),
      fullPage: ganzeSeite ?? false,
    });
  });
}
