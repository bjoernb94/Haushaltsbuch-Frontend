import { expect, Page, test } from '@playwright/test';
import type { KontoimportVorschauAntwort } from '../src/app/core/api/api';
import {
  DUBLETTEN,
  VERGLEICH,
  VORSCHAU,
  VORSCHAU_DUBLETTEN,
  VORSCHAU_KLEIN,
  VORSCHAU_NICHTS_NEU,
  VORSCHAU_NUR_ERGAENZEN,
  VORSCHAU_UNLESBAR,
} from '../src/app/features/finanzen/import/pruefen/vorschau-testdaten';
import { backendSimulieren, BEISPIEL_BANKKONTEN, toasts } from './backend-mock';
import type { SimuliertesKonto } from './finanzen-mock';

// „Import prüfen“, Schritt 2 von 2 (PR-1 bis PR-14, KS-3, KS-13): Überblick, Kontostand, Dubletten, nicht gefundene
// Buchungen und Importieren.

/** Das Girokonto mit dem gelesenen Import {@code offen} und dieser Vorschau. */
const mitVorschau = (vorschau: KontoimportVorschauAntwort, mehr: Partial<SimuliertesKonto> = {}) =>
  BEISPIEL_BANKKONTEN.map((k) =>
    k.id === 'giro'
      ? {
          ...k,
          offenerImport: { id: 'offen', zustand: 'PRUEFEN' as const },
          importDateien: [],
          importVorschau: structuredClone({ ...vorschau, id: 'offen' }),
          importDubletten: DUBLETTEN,
          ...mehr,
        }
      : k,
  );

const kennzahl = (page: Page, name: string) =>
  page.locator('.kennzahl').filter({ hasText: name }).locator('b');

/** Ab 901 px der Knopf im Fuß, bis 900 px „Importieren“ in der Leiste. */
const importieren = (page: Page) =>
  page
    .getByRole('button', { name: /^(.* importieren|Importieren)$/ })
    .filter({ visible: true })
    .first();

test.describe('Import prüfen', () => {
  test('zeigt den Überblick und importiert, danach das Konto mit Toast (PR-1, PR-7)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');

    await expect(page.getByRole('heading', { name: 'Import prüfen', level: 1 })).toBeVisible();
    await expect(page.getByRole('banner').getByText('Schritt 2 von 2')).toBeVisible();
    await expect(
      page.getByText('Mein Girokonto · Deutsche Bank · 48 von 50 Dateien'),
    ).toBeVisible();
    await expect(kennzahl(page, 'Neue Buchungen')).toHaveText('1.210');
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('2.480,50 €');
    await expect(page.getByRole('heading', { name: '2 Dateien werden ausgelassen' })).toBeVisible();
    await expect(
      page.getByText('Kontoauszug_2024-08.pdf ist mit einem Passwort geschützt'),
    ).toBeVisible();
    await expect(page.getByText('Ausgleich August 2024')).toBeVisible();

    await page.getByRole('button', { name: /^2024/ }).click();
    await expect(page.getByText('mit Passwort')).toBeVisible();

    await page.getByRole('button', { name: '1.210 Buchungen importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('1.210 Buchungen wurden importiert.')).toBeVisible();
    await expect(toasts(page).getByText('2 Dateien wurden ausgelassen.')).toBeVisible();
    await expect(
      page.getByText('Dein letzter Import wartet noch auf deine Bestätigung.'),
    ).toBeHidden();
  });

  test('fragt nach dem Kontostand, bevor importiert wird (KS-3)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU_KLEIN) });
    await page.goto('/finanzen/importe/offen');
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('Noch offen');

    await importieren(page).click();
    const feld = page.getByLabel('Kontostand am 18.12.2026 *');
    await expect(page.getByText('Bitte gib den Kontostand ein, z. B. 1.250,00.')).toBeVisible();
    await expect(feld).toBeFocused();

    await feld.fill('1.528,62');
    await feld.blur();
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('1.528,62 €');
    await importieren(page).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('6 Buchungen wurden importiert.')).toBeVisible();
  });

  test('vergleicht den Kontostand; „Nein“ fragt nach dem Betrag (KS-13)', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau({ ...VORSCHAU_KLEIN, kontostand: VERGLEICH }),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(
      page.getByRole('heading', { name: 'Waren am 18.12.2026 1.528,62 € auf dem Konto?' }),
    ).toBeVisible();
    await importieren(page).click();
    await expect(page.getByText('Bitte wähle eine Antwort.')).toBeVisible();

    await page.getByLabel('Nein, in der Banking-App steht etwas anderes').check();
    const feld = page.getByLabel('Kontostand am 18.12.2026 *');
    await expect(feld).toBeFocused();
    await feld.fill('1.500');
    await feld.blur();
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('1.500,00 €');

    await page.getByLabel('Ja, der Betrag stimmt').check();
    await expect(feld).toBeHidden();
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('1.528,62 €');
    await importieren(page).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('berechnet bei geändertem Konto neu und importiert erst danach (PR-12)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau(VORSCHAU, { importVeraltet: true }),
    });
    await page.goto('/finanzen/importe/offen');
    await page.getByRole('button', { name: '1.210 Buchungen importieren' }).click();
    await expect(
      page.getByText('Dein Konto hat sich inzwischen geändert.', { exact: false }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/finanzen\/importe\/offen$/);

    await page.getByRole('button', { name: '1.211 Buchungen importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('führt mit „Zurück“ zu Schritt 1 mit den Dateien des Imports (PR-8)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/konten/giro');
    await page.getByRole('link', { name: 'Weiter prüfen' }).click();
    await page.getByRole('link', { name: 'Zurück' }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/finanzen\/importieren\?import=offen&konto=giro$/);
  });

  test('verwirft nach Rückfrage mit „Abbrechen“ (PR-9)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');
    await page.locator('.fuss').getByRole('button', { name: 'Abbrechen' }).click();
    await page
      .getByRole('dialog', { name: 'Import verwerfen?' })
      .getByRole('button', { name: 'Verwerfen' })
      .click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('zeigt ohne lesbare Datei nur die Gründe und „Zurück“ (PR-13)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU_UNLESBAR) });
    await page.goto('/finanzen/importe/offen');
    await expect(page.getByText('Keine deiner Dateien lässt sich importieren.')).toBeVisible();
    await expect(page.getByText('Scan_Oktober.pdf lässt sich nicht lesen')).toBeVisible();
    await expect(page.locator('.kennzahlen')).toHaveCount(0);
    await expect(importieren(page)).toHaveCount(0);
  });

  test('bietet ohne neue Buchung keinen Import an, bis eine Dublette behalten wird (PR-11, PR-14)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau(VORSCHAU_NICHTS_NEU),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(
      page.getByText('Keine neuen Buchungen. Alles aus deinen Dateien ist schon im Konto.'),
    ).toBeVisible();
    await expect(page.getByText('Nur Dubletten, bitte prüfen')).toBeVisible();
    await expect(importieren(page)).toHaveCount(0);

    // Per Tastatur: In der Gruppe wählen die Pfeiltasten.
    const gruppe = page.getByRole('group', { name: 'Alle Dubletten aus Kontoauszug_2026-10.pdf' });
    await expect(gruppe.getByRole('radio', { name: 'Datei auslassen' })).toBeChecked();
    await gruppe.getByRole('radio', { name: 'Datei auslassen' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(gruppe.getByRole('radio', { name: 'Alle zusammenführen' })).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(gruppe.getByRole('radio', { name: 'Alle doppelt behalten' })).toBeChecked();

    await expect(kennzahl(page, 'Neue Buchungen')).toHaveText('5');
    await importieren(page).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('5 Buchungen wurden importiert.')).toBeVisible();
  });

  test('ergänzt ohne neue Buchung Angaben an vorhandenen, per Tastatur (#411)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau(VORSCHAU_NUR_ERGAENZEN),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(
      page.getByText(
        'Diese Buchungen sind schon da. Wir ergänzen Angaben wie Buchungstext und Mandat.',
      ),
    ).toBeVisible();
    await expect(page.getByText('Keine neuen Buchungen', { exact: false })).toHaveCount(0);
    await expect(kennzahl(page, 'Neue Buchungen')).toHaveText('0');
    const ergaenzen = page.getByRole('button', { name: '5 Buchungen ergänzen' });
    await ergaenzen.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('5 Buchungen wurden ergänzt.')).toBeVisible();
  });

  test('entscheidet einzelne Dubletten; „Einzeln gewählt“ folgt der Wahl (PR-3, PR-4)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau(VORSCHAU_DUBLETTEN),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(page.getByRole('heading', { name: '11 Dubletten' })).toBeVisible();
    const datei = page.getByRole('group', { name: 'Alle Dubletten aus Kontoauszug_2026-11.pdf' });
    await expect(datei.getByRole('radio')).toHaveCount(2);
    for (const radio of await datei.getByRole('radio').all()) {
      await expect(radio).not.toBeChecked();
    }
    await expect(page.getByRole('status').getByText('Einzeln gewählt')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Buchungen ausblenden' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(kennzahl(page, 'Neue Buchungen')).toHaveText('3');

    const einzeln = page.getByRole('group', { name: /^Supermarkt Musterstadt,/ });
    await expect(einzeln.getByRole('radio', { name: 'Beide behalten' })).toBeChecked();
    await einzeln.getByRole('radio', { name: 'Zusammenführen' }).check();
    await expect(datei.getByRole('radio', { name: 'Alle zusammenführen' })).toBeChecked();
    await expect(page.getByText('Einzeln gewählt')).toHaveCount(0);
    await expect(kennzahl(page, 'Neue Buchungen')).toHaveText('2');
    await expect(importieren(page)).toHaveText('2 Buchungen importieren');

    // Die ausgelassene Datei ist zu, aufgeklappt stehen ihre Buchungen ohne Wahl da.
    await page.getByRole('button', { name: '5 Buchungen anzeigen' }).click();
    const miete = page.getByRole('group', { name: /^Hausverwaltung Nord,/ }).last();
    await expect(miete.getByRole('radio', { name: 'Zusammenführen' })).not.toBeChecked();
  });

  test('löscht eine nicht gefundene Buchung erst beim Import (PR-10)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');
    await expect(
      page.getByRole('heading', { name: '1 Buchung steht nicht im Auszug' }),
    ).toBeVisible();
    await expect(page.getByText('Unsicher').first()).toBeVisible();

    await page.getByRole('button', { name: 'Info zu Kontostand danach' }).click();
    await expect(
      page.getByText(/Laut Auszug 2\.520,40\s€\. Dazu kommen [-−]39,90\s€ .*: Weihnachtsbaum\./),
    ).toBeVisible();

    const baum = page.getByRole('group', { name: /^Weihnachtsbaum,/ });
    await baum.getByRole('radio', { name: 'Beim Import löschen' }).check();
    const anfrage = page.waitForRequest(/\/uebernahme$/);
    await importieren(page).click();
    expect((await anfrage).postDataJSON()).toMatchObject({
      nichtGefunden: [{ buchungId: 'b7', auswahl: 'LOESCHEN' }],
    });
  });

  test('trägt bis 900 px eine eigene Leiste mit „Zurück“ und „Importieren“ @mobil', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');
    const leiste = page.locator('.leiste');
    await expect(leiste.getByRole('heading', { name: 'Import prüfen' })).toBeVisible();
    await expect(leiste.getByRole('link', { name: 'Zurück' })).toBeVisible();
    await expect(page.locator('.fuss')).toBeHidden();
    await leiste.getByRole('button', { name: 'Importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('heißt bis 900 px „Ergänzen“, wenn der Import nur ergänzt (#411) @mobil', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau(VORSCHAU_NUR_ERGAENZEN),
    });
    await page.goto('/finanzen/importe/offen');
    await page.locator('.leiste').getByRole('button', { name: 'Ergänzen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('5 Buchungen wurden ergänzt.')).toBeVisible();
  });
});
