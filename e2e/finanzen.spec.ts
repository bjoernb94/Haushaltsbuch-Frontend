import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import { backendSimulieren, BEISPIEL_BANKKONTEN, ERSTES_BANKKONTO } from './backend-mock';

const karte = (page: Page, bank: string) => page.getByRole('region', { name: bank });
const zeile = (page: Page, name: string) =>
  page.locator('app-konto-zeile').filter({ has: page.getByText(name, { exact: true }) });

test.describe('Finanzübersicht', () => {
  test('zeigt je Bank eine Karte mit Kontostand und Stand', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');

    await expect(page).toHaveTitle(/Finanzübersicht/);
    await expect(page.locator('section.karte h2')).toHaveText(['Deutsche Bank', 'FNZ Bank', 'ING']);
    await expect(karte(page, 'ING').locator('.name')).toHaveText([
      'Haushaltskonto',
      'Urlaubskasse',
    ]);

    const giro = zeile(page, 'Mein Girokonto');
    await expect(giro.locator('.meta')).toHaveText('Girokonto');
    await expect(giro.locator('.betrag')).toHaveText('-124,80 €');
    await expect(giro.locator('.klein')).toHaveText(['Stand: 18.12.2026', '+ 1 Buchung von Hand']);
  });

  test('ein Klick auf die Zeile öffnet das Konto', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');

    await expect(page.getByRole('link', { name: 'Haushaltskonto öffnen' })).toHaveAttribute(
      'href',
      '/finanzen/konten/haushalt',
    );
  });

  test('zeigt ein neues Konto ohne Buchungen mit „–“', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: [ERSTES_BANKKONTO] });
    await page.goto('/finanzen');

    const ruecklagen = zeile(page, 'Rücklagen');
    await expect(ruecklagen.locator('.betrag')).toContainText('–');
    await expect(ruecklagen.locator('.klein')).toHaveText('Noch keine Buchungen');
  });

  test('zeigt ohne Konten „Erstes Konto anlegen“', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen');

    const leer = page.getByRole('region', { name: 'Konten' });
    await expect(leer).toContainText('Noch keine Konten');
    await expect(leer.getByRole('link', { name: 'Erstes Konto anlegen' })).toHaveAttribute(
      'href',
      '/finanzen/konten/neu',
    );
  });

  test('zeigt einen Ladefehler und lädt mit „Erneut versuchen“ neu', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.route('/api/finanzen/bankkonten', (route) => problem(route, 500, 'INTERNER_FEHLER'));
    await page.goto('/finanzen');

    await expect(page.getByText('Deine Konten konnten nicht geladen werden.')).toBeVisible();
    await page.unroute('/api/finanzen/bankkonten');
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.locator('app-konto-zeile')).toHaveCount(BEISPIEL_BANKKONTEN.length);
  });

  test('bietet „Konto anlegen“ im Kopf an', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');

    await expect(page.getByRole('link', { name: 'Konto anlegen' })).toHaveAttribute(
      'href',
      '/finanzen/konten/neu',
    );
  });

  test('ist ohne gebuchte Finanzübersicht nicht erreichbar', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
    await page.goto('/finanzen');

    await expect(page).not.toHaveURL(/\/finanzen/);
    await expect(page.locator('app-finanzen-seite')).toHaveCount(0);
  });
});

test.describe('Finanzübersicht auf dem Handy', () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test('@mobil Titel in der Seite, Betrag neben dem Namen, Pfeil an der Zeile', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');

    await expect(page.getByRole('heading', { level: 1, name: 'Finanzübersicht' })).toBeVisible();
    const giro = zeile(page, 'Mein Girokonto');
    await expect(giro.locator('.pfeil')).toBeVisible();
    const name = await giro.locator('.name').boundingBox();
    const betrag = await giro.locator('.betrag').boundingBox();
    expect(betrag!.x).toBeGreaterThan(name!.x + name!.width);
    expect(Math.abs(betrag!.y - name!.y)).toBeLessThan(8);
    await expect(page.getByRole('link', { name: 'Konto anlegen' })).toBeVisible();
  });
});
