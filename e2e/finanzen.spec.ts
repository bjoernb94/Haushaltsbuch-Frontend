import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import {
  backendSimulieren,
  BEISPIEL_BANKKONTEN,
  ERSTES_BANKKONTO,
  REISEKONTO_VON_ERIKA,
} from './backend-mock';

const karte = (page: Page, bank: string) => page.getByRole('region', { name: bank });
const zeile = (page: Page, name: string) =>
  page.locator('app-konto-zeile').filter({ has: page.getByText(name, { exact: true }) });

/** Öffnet den Info-Knopf einer Kennzahl und liest seine Sätze. */
async function info(page: Page, kennzahl: string) {
  await page.getByRole('button', { name: `Info zu ${kennzahl}` }).click();
  await page.locator('.blase li').first().waitFor();
  const saetze = await page.locator('.blase li').allTextContents();
  await page.keyboard.press('Escape');
  return saetze;
}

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

  test('zeigt die Kennzahlen mit Info-Knöpfen, Zwischensumme und Hinweis auf alte Auszüge', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');

    await expect(page.locator('.kennzahl > span')).toHaveText([
      'Gesamtsaldo',
      'Girokonten',
      'Erspartes',
      'Veränderung 12/2026',
    ]);
    await expect(page.locator('.kennzahl b')).toHaveText([
      '12.355,70 €',
      '2.355,70 €',
      '10.000,00 €',
      // Haushaltskonto -1.488,55 €, Urlaubskasse +100,00 € im Dezember; Notgroschen zählt nicht (FÜ-7).
      '-1.388,55 €',
    ]);
    expect(await info(page, 'Gesamtsaldo')).toEqual([
      'Die Konten haben unterschiedliche Stände, der älteste ist vom 17.09.2026 („Notgroschen“). Umbuchungen dazwischen können fehlen oder doppelt zählen.',
    ]);
    await expect(page.getByRole('button', { name: 'Info zu Girokonten' })).toHaveCount(0);
    expect(await info(page, 'Veränderung 12/2026')).toEqual([
      'Einnahmen minus Ausgaben der übrigen Konten in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      '„Notgroschen“ zählt nicht mit, weil der letzte Auszug zu alt ist.',
      'Was nach dem letzten Auszug eines Kontos gebucht wurde, fehlt, bis du es importierst oder von Hand erfasst.',
      'Umbuchungen zwischen den Konten, die du siehst, heben sich auf. Umbuchungen auf andere Konten zählen mit.',
    ]);

    // Zwischensumme erst ab zwei Konten mit Buchungen (FÜ-4).
    await expect(karte(page, 'ING').locator('.summe')).toHaveText('Summe 3.230,50 €');
    await expect(karte(page, 'FNZ Bank').locator('.summe')).toHaveCount(0);
    await expect(zeile(page, 'Notgroschen').locator('app-chip')).toHaveText(
      'Seit 104 Tagen kein neuer Auszug',
    );
    await expect(zeile(page, 'Haushaltskonto').locator('app-chip')).toHaveCount(0);
  });

  test('rechnet Fremdwährung um und nennt den Kurs an jeder Kennzahl (FÜ-6, FÜ-13)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA],
    });
    await page.goto('/finanzen');

    const reise = zeile(page, 'Reisekonto');
    await expect(reise.locator('.betrag')).toHaveText('1.250,00 CHF');
    await expect(reise.locator('.klein').first()).toHaveText('umgerechnet 1.329,79 €');
    await expect(page.locator('.kennzahl b').first()).toHaveText('13.685,49 €');
    const kurs = 'Beträge in anderen Währungen sind zum Kurs vom 27.11.2026 in EUR umgerechnet.';
    expect(await info(page, 'Girokonten')).toEqual([kurs]);
    expect((await info(page, 'Gesamtsaldo')).at(-1)).toBe(kurs);
  });

  test('lässt ohne Kurs das Konto aus den Summen und sagt es (FÜ-13)', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      kursFehlt: true,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA],
    });
    await page.goto('/finanzen');

    await expect(zeile(page, 'Reisekonto').locator('.klein').first()).toHaveText(
      'gerade kein Kurs',
    );
    await expect(page.locator('.kennzahl b').first()).toHaveText('12.355,70 €');
    const fehlt = 'Nicht alle Werte konnten aufgrund technischer Probleme berücksichtigt werden.';
    expect(await info(page, 'Girokonten')).toEqual([fehlt]);
    expect((await info(page, 'Erspartes')).at(-1)).toBe(fehlt);
  });

  test('zeigt „–“ bei der Veränderung, wenn kein Konto mitzählt', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN.filter((k) => k.name === 'Notgroschen'),
    });
    await page.goto('/finanzen');

    const veraenderung = page.locator('.kennzahl').nth(3);
    await expect(veraenderung.locator('> span')).toHaveText('Veränderung 12/2026');
    await expect(veraenderung.locator('b')).toHaveText('–kein Konto zählt mit');
    expect((await info(page, 'Veränderung 12/2026')).slice(0, 2)).toEqual([
      'Einnahmen minus Ausgaben der übrigen Konten in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      '„Notgroschen“ zählt nicht mit, weil der letzte Auszug zu alt ist.',
    ]);
  });

  test('zeigt die Kennzahlen bis 900 px zwei nebeneinander @mobil', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await expect(page.locator('.kennzahl')).toHaveCount(4);

    const boxen = await page
      .locator('.kennzahl')
      .evaluateAll((liste) => liste.map((k) => Math.round(k.getBoundingClientRect().top)));
    expect(boxen[0]).toBe(boxen[1]);
    expect(boxen[2]).toBeGreaterThan(boxen[0]);
    expect(boxen[2]).toBe(boxen[3]);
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

  test('zeigt ohne Konten „Erstes Konto anlegen“, ohne Kennzahlen', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen');
    await expect(page.locator('.kennzahl')).toHaveCount(0);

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
