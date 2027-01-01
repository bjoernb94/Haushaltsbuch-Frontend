import { readFileSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { backendSimulieren, nutzerKnopf } from './backend-mock';

const { version } = JSON.parse(readFileSync('package.json', 'utf-8')) as { version: string };

async function ueberKontomenue(page: Page) {
  await nutzerKnopf(page).click();
  await page
    .getByRole('dialog', { name: 'Dein Konto' })
    .getByRole('link', { name: 'Einstellungen' })
    .click();
  await expect(page).toHaveURL(/\/einstellungen$/);
}

const abschnitt = (page: Page, name: string) => page.getByRole('region', { name });

test('über das Kontomenü erreichbar, mit Status, Version und Umgebung, zurück zur Herkunft', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/vertraege');
  await ueberKontomenue(page);

  await expect(page).toHaveTitle('Einstellungen – Haushaltsbuch');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen');
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toBeVisible();
  const status = abschnitt(page, 'Systemstatus').getByRole('listitem');
  await expect(status).toHaveText([
    /Backend\s*Verfügbar/,
    /Datenbank\s*Verfügbar/,
    /Anmeldeserver\s*Verfügbar/,
    /Wechselkurse \(EZB\)\s*Kurse vom 11\.12\.2026/,
  ]);
  await expect(abschnitt(page, 'App')).toContainText(`v${version}`);
  await expect(abschnitt(page, 'App')).toContainText('PROD');

  await nutzerKnopf(page).click();
  await expect(
    page.getByRole('dialog', { name: 'Dein Konto' }).getByRole('link', { name: 'Einstellungen' }),
  ).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');

  // Ab 901 px ohne „Zurück“, die Seitenleiste führt weiter; bis 900 px steht es in der Kopfzeile.
  const zurueck = page.getByRole('link', { name: 'Zurück zu Verträge' });
  await expect(zurueck).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await zurueck.click();
  await expect(page).toHaveURL(/\/vertraege$/);
});

test('zeigt nicht erreichbare Dienste; die Fußzeile der Shell zeigt keinen Status', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true, datenbank: false });
  await page.goto('/einstellungen');
  await expect(abschnitt(page, 'Systemstatus').getByRole('listitem')).toHaveText([
    /Backend\s*Verfügbar/,
    /Datenbank\s*Nicht erreichbar/,
    /Anmeldeserver\s*Verfügbar/,
    /Wechselkurse \(EZB\)/,
  ]);
  await expect(page.getByRole('status', { name: 'Systemstatus' })).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).not.toContainText('Datenbank');
});

test.describe('Stand der Wechselkurse', () => {
  test.use({ timezoneId: 'Europe/Berlin' });

  const kurse = (page: Page) =>
    abschnitt(page, 'Systemstatus').getByRole('listitem').filter({ hasText: 'Wechselkurse' });

  test(
    'gescheiterter Abruf mit dem letzten erfolgreichen, auf dem Handy ohne Überlauf und Umbruch im Wert',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await backendSimulieren(page, {
        angemeldet: true,
        wechselkurse: {
          status: 'DOWN',
          details: {
            letzterErfolg: '2026-12-11T15:05:12.583695Z', // Mikrosekunden wie vom Backend
            letzterFehler: '2026-12-12T09:00:00Z',
            neuesterKurs: '2026-12-11',
          },
        },
      });
      await page.goto('/einstellungen');
      await expect(kurse(page)).toHaveText(
        /Abruf fehlgeschlagen\s*Zuletzt geladen am 11\.12\.2026,\s16:05/,
      );
      const breite = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(breite).toBe(390);
      // Symbol und Wert bleiben eine Zeile; umbrechen darf nur die Beschriftung links.
      const zustand = (await kurse(page).locator('.zustand').boundingBox())!;
      const symbol = (await kurse(page).locator('.zustand svg').boundingBox())!;
      expect(zustand.height).toBeLessThan(2 * symbol.height);
      expect(
        Math.abs(symbol.y + symbol.height / 2 - (zustand.y + zustand.height / 2)),
      ).toBeLessThan(2);
    },
  );

  test('noch nicht abgerufen', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, wechselkurse: { status: 'UNKNOWN' } });
    const haushalt: string[] = [];
    page.on('request', (r) => {
      if (new URL(r.url()).pathname === '/api/haushalt') haushalt.push(r.method());
    });
    await page.goto('/einstellungen');
    await expect(kurse(page)).toHaveText(/Noch nicht abgerufen/);
    // Währung, Komponenten und Kategorien sind reine Links; den Haushalt liest nur die Shell (Komponenten), die
    // Übersicht nicht.
    await expect(abschnitt(page, 'Haushalt').getByRole('link')).toHaveText([
      /^\s*Währung\s*$/,
      /^\s*Komponenten\s*$/,
      /^\s*Kategorien\s*$/,
    ]);
    expect(haushalt).toEqual(['GET']);
  });

  test('ohne Antwort „Unbekannt“, der Rest der Seite bleibt', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, wechselkurse: null });
    await page.goto('/einstellungen');
    await expect(kurse(page)).toHaveText(/Unbekannt/);
    await expect(abschnitt(page, 'Systemstatus').getByRole('listitem').first()).toHaveText(
      /Backend\s*Verfügbar/,
    );
    await expect(abschnitt(page, 'Haushalt')).toContainText('Währung');
  });
});

test('ohne Herkunft zurück zur Startseite', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/einstellungen');
  await page.getByRole('link', { name: 'Zurück zu Startseite' }).click();
  await expect(page).toHaveURL(/\/start$/);
});

test('von den Einstellungen ins Impressum und zurück', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen');
  await abschnitt(page, 'Rechtliches').getByRole('link', { name: 'Impressum' }).click();
  await expect(page).toHaveURL(/\/impressum$/);
  await page.getByRole('link', { name: 'Zurück zu Einstellungen' }).click();
  await expect(page).toHaveURL(/\/einstellungen$/);
});

test('auf dem Handy über das Kontomenü erreichbar', { tag: '@mobil' }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/start');
  await ueberKontomenue(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen');
  const breite = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(breite).toBe(390);
});
