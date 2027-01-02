import { expect, Page, test } from '@playwright/test';
import type { SammelzuordnungAnfrage } from '../src/app/core/api/api';
import { problem } from './antwort';
import {
  backendSimulieren,
  BEISPIEL_BANKKONTEN,
  REISEKONTO_VON_ERIKA,
  toasts,
} from './backend-mock';
import { katId } from './kategorien-mock';

// Filter nach Kategorie und Mehrfachauswahl auf der Kontoseite (#417, AN-15, AN-16). Die Beispiele sind wie im Canvas
// zugeordnet (buchungen-mock.ts); im Dezember sind „Weihnachtsbaum“ und „Drogerie am Markt“ offen.

const HAUSHALTSKONTO = '/finanzen/konten/haushalt';
const ZUORDNEN = /\/buchungen\/kategorien(\?.*)?$/;
const ZURUECKNEHMEN = /\/buchungen\/kategorien\/[^/]+\/zuruecknehmen$/;

const filter = (page: Page) => page.getByLabel('Nach Kategorie filtern');
const liste = (page: Page) => page.getByRole('region', { name: 'Buchungen' });
const kaestchen = (page: Page, name: string) =>
  liste(page).getByRole('checkbox', { name: new RegExp(`^${name},`) });
const leiste = (page: Page) => page.getByRole('region', { name: 'Auswahl von Buchungen' });
const menueKnopf = (page: Page) => page.getByRole('button', { name: 'Kategorie zuordnen' });

async function oeffnen(page: Page, pfad = HAUSHALTSKONTO, konten = BEISPIEL_BANKKONTEN) {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
  await backendSimulieren(page, { angemeldet: true, bankkonten: konten });
  await page.goto(pfad);
}

/** „Auswählen“, dann die genannten Buchungen. */
async function waehlen(page: Page, ...namen: string[]) {
  await page.getByRole('button', { name: 'Auswählen', exact: true }).click();
  for (const name of namen) {
    await kaestchen(page, name).check();
  }
  await expect(leiste(page)).toContainText(`${namen.length} ausgewählt`);
}

async function zuordnen(page: Page, kategorie: string) {
  await menueKnopf(page).click();
  await page.getByRole('menuitem', { name: kategorie }).click();
}

test.describe('Filter nach Kategorie', () => {
  test('grenzt den Monat ein, hält den Filter in der Adresse und lässt den Monat (AN-15)', async ({
    page,
  }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?monat=2026-12`);
    await filter(page).selectOption({ label: 'Wohnen' });
    await expect(page).toHaveURL(new RegExp(`monat=2026-12&kategorie=${katId('wohnen')}$`));
    await expect(liste(page).locator('app-buchung-zeile')).not.toHaveCount(0);
    for (const zeile of await liste(page).locator('app-buchung-zeile').all()) {
      await expect(zeile.locator('.kategorie')).toHaveText('Kategorie Wohnen');
    }
    // Einnahmen und Ausgaben bleiben die des ganzen Monats.
    await expect(page.getByText('1.488,55 €').first()).toBeVisible();

    await page.reload();
    await expect(filter(page)).toHaveValue(katId('wohnen'));
    await filter(page).selectOption({ label: 'Alle Kategorien' });
    await expect(page).toHaveURL(/\?monat=2026-12$/);
  });

  test('ein Monat ohne Treffer sagt es, ohne Fehler', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?monat=2026-10&kategorie=${katId('freizeit')}`);
    await expect(page.getByText('Keine Buchungen in „Freizeit“ in diesem Monat')).toBeVisible();
  });

  test('„Ohne Kategorie“ zeigt die offenen und nennt die Zahl im ganzen Konto', async ({
    page,
  }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await expect(liste(page).locator('app-buchung-zeile')).toHaveCount(2);
    await expect(page.getByText(/^Im ganzen Konto sind es \d+\.$/)).toBeVisible();

    await page.getByRole('button', { name: 'Alle zuordnen' }).click();
    await expect(leiste(page)).toContainText('0 ausgewählt');
    await expect(page.getByRole('heading', { name: 'November 2026' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Voriger Monat/ })).toBeHidden();
  });

  test('ein fremdes Konto filtert, wählt aber nicht', async ({ page }) => {
    await oeffnen(page, '/finanzen/konten/reise', [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA]);
    await expect(filter(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Auswählen', exact: true })).toHaveCount(0);
  });
});

test.describe('Mehrfachauswahl', () => {
  test('ordnet zu und nimmt über „Rückgängig“ im Toast zurück (AN-16)', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await waehlen(page, 'Weihnachtsbaum', 'Drogerie am Markt');
    const anfrage = page.waitForRequest((r) => ZUORDNEN.test(r.url()) && r.method() === 'PUT');
    await zuordnen(page, 'Lebensmittel');
    const body = (await anfrage).postDataJSON() as SammelzuordnungAnfrage;
    expect(body.kategorieId).toBe(katId('lebensmittel'));
    expect(body.buchungIds).toHaveLength(2);

    const toast = toasts(page).getByRole('status').filter({ hasText: 'Lebensmittel' });
    await expect(toast).toContainText('2 Buchungen zugeordnet: Lebensmittel');
    // Der Monat ist leer: Die Auswahl endet.
    await expect(leiste(page)).toBeHidden();
    await expect(page.getByText('In diesem Monat ist alles zugeordnet')).toBeVisible();

    const zurueck = page.waitForRequest((r) => ZURUECKNEHMEN.test(r.url()));
    await toast.getByRole('button', { name: 'Rückgängig' }).click();
    await zurueck;
    await expect(toasts(page)).toContainText('Zuordnung rückgängig gemacht.');
    await expect(liste(page).locator('app-buchung-zeile')).toHaveCount(2);
  });

  test('„Ohne Kategorie lassen“ macht offen, neutral im Toast', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=${katId('wohnen')}`);
    await waehlen(page, 'Stadtwerke Musterstadt');
    await zuordnen(page, 'Ohne Kategorie lassen');
    await expect(toasts(page)).toContainText('1 Buchung ohne Kategorie');
    await expect(liste(page).getByText('Stadtwerke Musterstadt')).toHaveCount(0);
  });

  test('Zurücknehmen nicht mehr möglich (404): Info, die Liste lädt neu', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await page.route(ZURUECKNEHMEN, (route) => problem(route, 404, 'NICHT_GEFUNDEN'));
    await waehlen(page, 'Weihnachtsbaum');
    await zuordnen(page, 'Freizeit');
    await toasts(page).getByRole('button', { name: 'Rückgängig' }).click();
    const info = toasts(page).getByRole('status').filter({ hasText: 'nicht mehr rückgängig' });
    await expect(info).toHaveText(/Diese Zuordnung lässt sich nicht mehr rückgängig machen\./);
    await expect(liste(page).locator('app-buchung-zeile')).toHaveCount(1);
  });

  test('Zurücknehmen scheitert sonst: Fehler-Toast', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await page.route(ZURUECKNEHMEN, (route) => problem(route, 500, 'INTERNER_FEHLER'));
    await waehlen(page, 'Weihnachtsbaum');
    await zuordnen(page, 'Freizeit');
    await toasts(page).getByRole('button', { name: 'Rückgängig' }).click();
    await expect(toasts(page).getByRole('alert')).toContainText(
      'Die Zuordnung konnte nicht rückgängig gemacht werden.',
    );
  });

  test('eine Buchung gibt es nicht mehr (404): Info, die Auswahl bleibt', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await page.route(ZUORDNEN, (route) =>
      route.request().method() === 'PUT' ? problem(route, 404, 'NICHT_GEFUNDEN') : route.fallback(),
    );
    await waehlen(page, 'Weihnachtsbaum');
    await zuordnen(page, 'Freizeit');
    await expect(toasts(page)).toContainText(
      'Einige Buchungen gibt es nicht mehr. Die Liste ist neu geladen.',
    );
    await expect(leiste(page)).toBeVisible();
  });

  test('legt aus dem Menü eine Kategorie an und ordnet sie zu', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await waehlen(page, 'Weihnachtsbaum', 'Drogerie am Markt');
    await menueKnopf(page).click();
    await page.getByRole('menuitem', { name: 'Neue Kategorie anlegen …' }).click();
    const dialog = page.getByRole('dialog', { name: 'Neue Kategorie' });
    await expect(dialog).toContainText('Für 2 Buchungen, als Ausgabe.');
    await dialog.getByLabel('Name *').fill('Weihnachten');
    const anfrage = page.waitForRequest((r) => ZUORDNEN.test(r.url()) && r.method() === 'PUT');
    await dialog.getByRole('button', { name: 'Anlegen' }).click();
    expect(((await anfrage).postDataJSON() as SammelzuordnungAnfrage).kategorieId).toBe(
      katId('neu-1'),
    );
    await expect(toasts(page)).toContainText('2 Buchungen zugeordnet: Weihnachten');
  });

  test('Esc beendet die Auswahl, der Fokus kehrt zu „Auswählen“ zurück', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await waehlen(page, 'Weihnachtsbaum');
    await page.keyboard.press('Escape');
    await expect(leiste(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Auswählen', exact: true })).toBeFocused();
  });

  test('„Alle auswählen“ und „Keine auswählen“ in der Leiste', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await waehlen(page);
    await leiste(page).getByRole('button', { name: 'Alle auswählen' }).click();
    await expect(leiste(page)).toContainText('2 ausgewählt');
    await leiste(page).getByRole('button', { name: 'Keine auswählen' }).click();
    await expect(leiste(page)).toContainText('0 ausgewählt');
    await expect(menueKnopf(page)).toBeDisabled();
  });

  test('bis 900 px steht die Leiste unten, Filter und Suche bleiben gesperrt stehen @mobil', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    await waehlen(page, 'Weihnachtsbaum');
    const box = (await leiste(page).boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(844 - 2);
    await expect(filter(page)).toBeVisible();
  });

  test('langes Drücken startet die Auswahl (nur Chromium mit Touch) @mobil', async ({
    page,
    browserName,
    hasTouch,
  }) => {
    test.skip(browserName !== 'chromium' || !hasTouch, 'Touch-Gesten gibt es nur über CDP');
    await oeffnen(page, `${HAUSHALTSKONTO}?kategorie=OHNE`);
    const cdp = await page.context().newCDPSession(page);
    const box = (await liste(page).locator('app-buchung-zeile').first().boundingBox())!;
    const punkt = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [punkt] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(leiste(page)).toContainText('1 ausgewählt');
  });
});
