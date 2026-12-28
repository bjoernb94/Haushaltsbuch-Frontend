import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import {
  backendSimulieren,
  BEISPIEL_BANKKONTEN,
  REISEKONTO_VON_ERIKA,
  RUECKLAGEN_MIT_BUCHUNGEN,
} from './backend-mock';
import { buchung } from './buchungen-mock';

const HAUSHALTSKONTO = '/finanzen/konten/haushalt';

const monate = (page: Page) => page.locator('section.karte h2');
const suche = (page: Page) => page.getByRole('searchbox', { name: 'Buchungen suchen' });

test.describe('Konto', () => {
  test('öffnet sich aus der Finanzübersicht mit Kennzahlen und Buchungen nach Monaten', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await page.getByRole('link', { name: 'Haushaltskonto öffnen' }).click();

    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(page).toHaveTitle(/^Konto – Haushaltsbuch$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Haushaltskonto' })).toBeVisible();
    await expect(page.getByText('ING · Girokonto')).toBeVisible();
    // Einnahmen und Ausgaben des letzten ganz abgedeckten Monats, beide ohne Vorzeichen (KO-8).
    await expect(page.locator('.kennzahl > span')).toHaveText([
      'Kontostand',
      'Stand',
      'Einnahmen 11/2026',
      'Ausgaben 11/2026',
    ]);
    await expect(page.locator('.kennzahl b')).toHaveText([
      '2.480,50 €',
      '20.12.2026',
      '3.450,00 €',
      '1.403,20 €',
    ]);
    await expect(monate(page)).toHaveText(['Dezember 2026', 'November 2026']);
    const dezember = page.getByRole('region', { name: 'Dezember 2026' });
    await expect(dezember.locator('.monat > span')).toHaveText('Summe -1.488,55 €');
    await expect(
      dezember.locator('app-buchung-zeile', { hasText: 'Weihnachtsbaum' }).locator('app-chip'),
    ).toHaveText('noch nicht im Auszug');
  });

  test('lädt mit „Ältere Buchungen anzeigen“ die nächsten Monate', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    const anfrage = page.waitForRequest((r) => r.url().includes('/buchungen?monat=2026-10'));
    await page.getByRole('button', { name: 'Ältere Buchungen anzeigen' }).click();
    await anfrage;

    await expect(monate(page)).toHaveText(['Dezember 2026', 'November 2026', 'Oktober 2026']);
    await expect(page.getByRole('button', { name: 'Ältere Buchungen anzeigen' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Oktober 2026' })).toBeFocused();
  });

  test('sucht nach Text und nach Beträgen im Format des Nutzers (KO-5)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);

    await suche(page).fill('miete');
    await expect(page.locator('app-buchung-zeile b')).toHaveText([
      'Hausverwaltung Nord',
      'Hausverwaltung Nord',
      'Hausverwaltung Nord',
    ]);
    await expect(page.getByRole('button', { name: 'Ältere Buchungen anzeigen' })).toBeHidden();

    const anfrage = page.waitForRequest((r) => r.url().includes('betrag=1234.50'));
    await suche(page).fill('1.234,50');
    expect(new URL((await anfrage).url()).searchParams.get('suche')).toBe('1.234,50');
    await expect(page.locator('app-buchung-zeile b')).toHaveText(['Möbelhaus']);

    await suche(page).fill('Kino');
    await expect(page.getByText('Keine Buchung gefunden.')).toBeVisible();

    await suche(page).fill('');
    await expect(monate(page)).toHaveText(['Dezember 2026', 'November 2026']);
  });

  test('findet im englischen Format mit „1,234.50“ dieselbe Buchung', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN,
      konto: { sprache: 'en', format: 'en-GB' },
    });
    await page.goto(HAUSHALTSKONTO);
    const anfrage = page.waitForRequest((r) => r.url().includes('betrag=1234.50'));
    await page.getByRole('searchbox', { name: 'Search transactions' }).fill('1,234.50');
    await anfrage;
    await expect(page.locator('app-buchung-zeile b')).toHaveText(['Möbelhaus']);
  });

  test('zeigt Zinssatz, Label und Anfangsbestand mit Info (KO-4, KO-11)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: [RUECKLAGEN_MIT_BUCHUNGEN] });
    await page.goto('/finanzen/konten/ruecklagen');
    await expect(page.getByText('Deutsche Bank · Tagesgeld · 2,25 % pro Jahr')).toBeVisible();
    await expect(page.locator('.angaben app-chip')).toHaveText('Nur für dich sichtbar');
    const anfang = page.locator('app-buchung-zeile', { hasText: 'Anfangsbestand' });
    await expect(anfang.locator('.betrag')).toHaveText('1.000,00 €');
    await anfang.getByRole('button', { name: 'Info zu Anfangsbestand' }).click();
    await expect(
      anfang.getByText('Berechnet aus dem Kontostand, den du eingegeben hast.', { exact: false }),
    ).toBeVisible();
  });

  test('zeigt das Konto eines anderen Mitglieds nur zum Ansehen (HR-3)', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA],
    });
    await page.goto('/finanzen');
    await expect(page.getByRole('button', { name: 'Aktionen für Reisekonto' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Reisekonto öffnen' }).click();

    await expect(page.locator('.angaben app-chip')).toHaveText('Konto von Erika');
    await expect(page.getByRole('link', { name: 'Konto bearbeiten' })).toHaveCount(0);
    await expect(page.locator('.kennzahl b').first()).toHaveText('1.250,00 CHF');
  });

  test('zeigt ohne Buchungen den Leerzustand', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: [{ ...RUECKLAGEN_MIT_BUCHUNGEN, buchungen: [], kontostand: null }],
    });
    await page.goto('/finanzen/konten/ruecklagen');
    await expect(page.getByText('Noch keine Buchungen')).toBeVisible();
    await expect(suche(page)).toHaveCount(0);
  });

  test('zeigt einen Ladefehler und lädt mit „Erneut versuchen“ neu', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    let fehler = true;
    await page.route(/\/buchungen(\?.*)?$/, (route) =>
      fehler ? problem(route, 500, 'INTERNER_FEHLER') : route.fallback(),
    );
    await page.goto(HAUSHALTSKONTO);
    await expect(page.getByText('Dein Konto konnte nicht geladen werden.')).toBeVisible();
    fehler = false;
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(monate(page)).toHaveText(['Dezember 2026', 'November 2026']);
  });

  test('„Konto bearbeiten“ führt hin und mit „Abbrechen“ zurück zum Konto', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await page.getByRole('link', { name: 'Konto bearbeiten' }).click();
    await expect(page).toHaveURL(/\/haushalt\/bearbeiten$/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
  });

  for (const breite of [1280, 390]) {
    test(
      `bricht lange Namen und Verwendungszwecke um (${breite} px)`,
      { tag: breite <= 900 ? '@mobil' : [] },
      async ({ page }) => {
        await page.setViewportSize({ width: breite, height: 800 });
        const lang = buchung('N'.repeat(200), '2026-12-12', '-1.23', {
          zweck: 'V'.repeat(300),
          art: 'hand',
        });
        await backendSimulieren(page, {
          angemeldet: true,
          bankkonten: [{ ...RUECKLAGEN_MIT_BUCHUNGEN, buchungen: [lang] }],
        });
        await page.goto('/finanzen/konten/ruecklagen');
        const zeile = page.locator('app-buchung-zeile');
        // Schmal stehen die vier Kennzahlen 2 × 2 darüber; geprüft wird die Breite, nicht die Höhe.
        await zeile.scrollIntoViewIfNeeded();
        await expect(zeile.locator('.betrag')).toBeInViewport();
        // Der Stift ragt wie im Canvas in den Rand der Karte (größere Zielfläche), nicht über die Karte hinaus;
        // ab 901 px steht statt dessen „…“.
        const ueberstand = await zeile.evaluate((el) =>
          [...el.querySelectorAll('*')]
            .filter((kind) => !kind.closest('.stift'))
            .some(
              (kind) => kind.getBoundingClientRect().right > el.getBoundingClientRect().right + 1,
            ),
        );
        expect(ueberstand).toBe(false);
        const stift = (await zeile
          .locator(breite <= 900 ? 'button.stift' : 'app-zeilenmenue .mehr')
          .boundingBox())!;
        const karte = (await page.locator('section.karte').first().boundingBox())!;
        expect(stift.x + stift.width).toBeLessThanOrEqual(karte.x + karte.width);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      },
    );
  }

  test('bis 900 px: „Konto bearbeiten“ hinter „…“ im Kopf', { tag: '@mobil' }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(page.getByRole('link', { name: 'Konto bearbeiten' })).toBeHidden();
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Konto bearbeiten' }).click();
    await expect(page).toHaveURL(/\/haushalt\/bearbeiten$/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(page.getByRole('link', { name: 'Zurück zu Finanzübersicht' })).toBeVisible();
  });
});
