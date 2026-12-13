import { expect, Page, test } from '@playwright/test';
import { backendSimulieren, nutzerKnopf, toasts } from './backend-mock';

const WAEHRUNG_URL = '/api/haushalt/waehrung';

const auswahl = (page: Page) => page.getByRole('combobox', { name: 'Währung' });
const speichern = (page: Page) => page.getByRole('button', { name: 'Speichern' });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Änderungen verwerfen?' });
const waehrungZeile = (page: Page) =>
  page.getByRole('region', { name: 'Haushalt' }).getByRole('link', { name: /^Währung/ });

/** Von den Verträgen über das Kontomenü und den Abschnitt Haushalt zur Währung. */
async function zurWaehrung(page: Page) {
  await page.goto('/vertraege');
  await nutzerKnopf(page).click();
  await page
    .getByRole('dialog', { name: 'Dein Konto' })
    .getByRole('link', { name: 'Einstellungen' })
    .click();
  await expect(waehrungZeile(page)).toContainText('EUR – Euro');
  await waehrungZeile(page).click();
  await expect(page).toHaveURL(/\/einstellungen\/waehrung$/);
}

test('Währung ändern: erst mit „Speichern“, Toast, die Einstellungen zeigen die neue', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  const puts: unknown[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === WAEHRUNG_URL) puts.push(r.postDataJSON());
  });
  await zurWaehrung(page);

  await expect(page).toHaveTitle('Währung – Haushaltsbuch');
  await expect(page.getByText('Bestehende Einträge behalten ihre Währung.')).toBeVisible();
  await expect(auswahl(page)).toHaveValue('EUR');
  await expect(speichern(page)).toBeDisabled();

  await auswahl(page).selectOption('USD');
  await expect(speichern(page)).toBeEnabled();
  expect(puts).toHaveLength(0);

  await speichern(page).click();
  const erfolg = toasts(page).getByRole('status');
  await expect(erfolg).toContainText('Währung auf USD geändert.');
  await expect(erfolg).toContainText('Neue Einträge erfasst du in US-Dollar.');
  expect(puts).toEqual([{ waehrung: 'USD', version: 0 }]);
  await expect(speichern(page)).toBeDisabled();

  // Gespeichert: Zurück ohne Rückfrage, die Übersicht lädt die neue Währung.
  await page.getByRole('banner').getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await expect(dialog(page)).toHaveCount(0);
  await expect(waehrungZeile(page)).toContainText('USD – US-Dollar');
});

test('ungespeicherte Auswahl: Verlassen fragt nach', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/waehrung');
  await auswahl(page).selectOption('CHF');

  const pfad = page.getByRole('banner').getByRole('link', { name: 'Einstellungen', exact: true });
  await pfad.click();
  await dialog(page).getByRole('button', { name: 'Weiter bearbeiten' }).click();
  await expect(page).toHaveURL(/\/einstellungen\/waehrung$/);
  await expect(auswahl(page)).toHaveValue('CHF');

  await pfad.click();
  await dialog(page).getByRole('button', { name: 'Verwerfen' }).click();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await expect(waehrungZeile(page)).toContainText('EUR – Euro');
});

test('bei 409 (Komponenten inzwischen geändert) verwirft die Seite die Auswahl und meldet es', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
  await page.goto('/einstellungen/waehrung');
  await expect(auswahl(page)).toHaveValue('EUR');
  // Wie aus einem anderen Tab: Die Komponenten ändern die Version des ganzen Haushalts.
  await page.evaluate(() =>
    fetch('/api/haushalt/komponenten', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ komponenten: ['VERTRAGSUEBERSICHT', 'PORTFOLIO'], version: 0 }),
    }),
  );

  await auswahl(page).selectOption('GBP');
  await speichern(page).click();
  await expect(toasts(page).getByRole('status')).toContainText(
    'Dein Haushalt wurde inzwischen geändert. Bitte prüfen und erneut speichern.',
  );
  await expect(auswahl(page)).toHaveValue('EUR');
  await expect(speichern(page)).toBeDisabled();

  // Mit dem neu geladenen Stand klappt es.
  await auswahl(page).selectOption('GBP');
  await speichern(page).click();
  await expect(
    toasts(page).getByRole('status').filter({ hasText: 'Währung auf GBP geändert.' }),
  ).toBeVisible();
});

test('ein Fehler kommt als Toast, die Auswahl bleibt', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.route(WAEHRUNG_URL, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      json: { type: 'about:blank', status: 500, code: 'INTERNER_FEHLER' },
    }),
  );
  await page.goto('/einstellungen/waehrung');
  await auswahl(page).selectOption('SEK');
  await speichern(page).click();

  const fehler = toasts(page).getByRole('alert');
  await expect(fehler).toContainText('Die Währung konnte nicht geändert werden.');
  await expect(auswahl(page)).toHaveValue('SEK');
  await expect(speichern(page)).toBeEnabled();
});

test('fehlt ein Dienst, ist „Speichern“ gesperrt', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, keycloak: false });
  await page.goto('/einstellungen/waehrung');
  await auswahl(page).selectOption('USD');
  await expect(page.getByText('Ändern ist gerade nicht möglich.')).toBeVisible();
  await expect(speichern(page)).toBeDisabled();
});

test('Ladefehler mit „Erneut versuchen“', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  // Erst nach dem Laden der Shell scheitern lassen: Sie liest den Haushalt für die Komponenten selbst.
  await page.goto('/einstellungen');
  const link = page.getByRole('main').getByRole('link', { name: /Währung/ });
  await expect(link).toContainText('EUR');
  await page.route(
    '/api/haushalt',
    (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        json: { type: 'about:blank', status: 500, code: 'INTERNER_FEHLER' },
      }),
    { times: 1 },
  );
  await link.click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Die Währung konnte nicht geladen werden.',
  );
  await expect(auswahl(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(auswahl(page)).toHaveValue('EUR');
});

test(
  'auf dem Handy: „Zurück“ zu den Einstellungen, Toast sichtbar, nichts zu breit',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/einstellungen');
    await waehrungZeile(page).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Währung');

    await auswahl(page).selectOption('NOK');
    await speichern(page).click();
    await expect(toasts(page).getByRole('status')).toBeInViewport();
    const breite = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(breite).toBe(390);

    await page.getByRole('link', { name: 'Zurück zu Einstellungen' }).click();
    await expect(page).toHaveURL(/\/einstellungen$/);
    await expect(waehrungZeile(page)).toContainText('NOK – Norwegische Krone');
  },
);
