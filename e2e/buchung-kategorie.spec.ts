import { expect, Page, test } from '@playwright/test';
import { katId } from './kategorien-mock';
import type { BuchungAntwort, KategorieAnfrage } from '../src/app/core/api/api';
import { backendSimulieren, BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA } from './backend-mock';
import { UEBERNOMMENE_IMPORTE } from './import-mock';

// Kategorie an Buchungen (#416, AN-10, AN-11, AN-18): in der Zeile nur Anzeige, gesetzt im Dialog; „heute“ ist fest
// der 22.12.2026. Die Beispiele sind wie im Canvas zugeordnet (buchungen-mock.ts), „Drogerie am Markt“ ist offen.

const HAUSHALTSKONTO = '/finanzen/konten/haushalt';

const zeile = (page: Page, name: string) =>
  page.locator('app-buchung-zeile', { hasText: name }).first();
const dialog = (page: Page, titel = 'Buchung bearbeiten') =>
  page.getByRole('dialog', { name: titel });
const auswahl = (page: Page) => page.getByLabel('Kategorie (optional)');

async function oeffnen(page: Page, konten = BEISPIEL_BANKKONTEN) {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
  await backendSimulieren(page, { angemeldet: true, bankkonten: konten });
  await page.goto(HAUSHALTSKONTO);
}

/** Ab 901 px über „…“ an der Zeile, bis 900 px über den Stift. */
async function bearbeiten(page: Page, buchung: string) {
  if ((page.viewportSize()?.width ?? 0) > 900) {
    await page.getByRole('button', { name: `Aktionen für ${buchung}` }).click();
    await page.getByRole('menuitem', { name: 'Bearbeiten', exact: true }).click();
  } else {
    await page.getByRole('button', { name: `Bearbeiten: ${buchung}` }).click();
  }
}

test.describe('Kategorie an Buchungen', () => {
  test('zeigt die Kategorie hinter dem Datum, ohne nichts, bei Anfangsbestand keine (AN-10)', async ({
    page,
  }) => {
    await oeffnen(page);
    const einkauf = zeile(page, 'Wocheneinkauf');
    await expect(einkauf.locator('.kategorie')).toHaveText('Kategorie Lebensmittel');
    // Ab 901 px in einer Zeile: Datum · Kategorie · Verwendungszweck.
    const datum = (await einkauf.locator('.meta > span').first().boundingBox())!;
    const kategorie = (await einkauf.locator('.kategorie').boundingBox())!;
    expect(
      Math.abs(kategorie.y + kategorie.height / 2 - (datum.y + datum.height / 2)),
    ).toBeLessThan(4);
    expect(kategorie.x).toBeGreaterThan(datum.x + datum.width);
    await expect(einkauf.locator('.meta .nur-breit').last()).toHaveText(
      ' · Supermarkt Musterstadt',
    );
    await expect(einkauf.locator('.meta .nur-schmal')).toBeHidden();
    await expect(einkauf.locator('.kategorie select, .kategorie button')).toHaveCount(0);
    await expect(zeile(page, 'Drogerie am Markt').locator('.kategorie')).toHaveCount(0);
  });

  test('bis 900 px steht die Kategorie in einer eigenen Zeile unter Datum und Zweck @mobil', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await oeffnen(page);
    const einkauf = zeile(page, 'Wocheneinkauf');
    const datum = einkauf.locator('.meta > span').first();
    await expect(datum).toHaveText('14.12.2026 · Supermarkt Musterstadt');
    const oben = (await datum.boundingBox())!;
    const kategorie = (await einkauf.locator('.kategorie').boundingBox())!;
    expect(kategorie.y).toBeGreaterThanOrEqual(oben.y + oben.height);
    expect(Math.abs(kategorie.x - oben.x)).toBeLessThan(2);
    await expect(einkauf.locator('.meta .nur-breit').last()).toBeHidden();
  });

  test('setzt die Kategorie im Dialog, mit der Richtung zuerst, und zeigt sie danach in der Zeile', async ({
    page,
  }) => {
    await oeffnen(page);
    await bearbeiten(page, 'Drogerie am Markt vom 16.12.2026');
    const box = dialog(page);
    await expect(auswahl(page)).toHaveValue('');
    await expect(auswahl(page).locator('option').first()).toHaveText('Ohne Kategorie');
    const gruppen = await auswahl(page)
      .locator('optgroup')
      .evaluateAll((liste) => liste.map((g) => (g as HTMLOptGroupElement).label));
    expect(gruppen).toEqual(['Ausgaben', 'Einnahmen', 'Zwischen eigenen Konten']);
    // Ausgeblendete fehlen, Kategorien nur für Verträge auch.
    await expect(auswahl(page).locator('option', { hasText: 'Kino' })).toHaveCount(0);

    await auswahl(page).selectOption({ label: 'Gesundheit' });
    const anfrage = page.waitForRequest((r) => r.method() === 'PUT');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    const kategorieId = ((await anfrage).postDataJSON() as { kategorieId: string }).kategorieId;
    expect(kategorieId).toBe(katId('gesundheit'));
    await expect(box).toBeHidden();
    await expect(zeile(page, 'Drogerie am Markt').locator('.kategorie')).toHaveText(
      'Kategorie Gesundheit',
    );
  });

  test('speichern ohne Änderung lässt die Herkunft, „Ohne Kategorie“ macht die Buchung offen (AN-11)', async ({
    page,
  }) => {
    await oeffnen(page);
    await bearbeiten(page, 'Wocheneinkauf vom 14.12.2026');
    const box = dialog(page);
    await expect(auswahl(page)).toHaveValue(katId('lebensmittel'));
    await box.getByLabel('Name', { exact: true }).fill('Einkauf');
    const gespeichert = page.waitForResponse((r) => r.request().method() === 'PUT');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    const antwort = (await (await gespeichert).json()) as BuchungAntwort;
    expect(antwort.kategorieHerkunft).toBe('REGEL');
    await expect(box).toBeHidden();

    await bearbeiten(page, 'Einkauf vom 14.12.2026');
    await auswahl(page).selectOption({ label: 'Ohne Kategorie' });
    const offen = page.waitForRequest((r) => r.method() === 'PUT');
    await dialog(page).getByRole('button', { name: 'Buchung speichern' }).click();
    expect((await offen).postDataJSON()).toMatchObject({ kategorieId: null });
    await expect(dialog(page)).toBeHidden();
    await expect(zeile(page, 'Einkauf').locator('.kategorie')).toHaveCount(0);
  });

  test('legt beim Erfassen einer Einnahme eine Einnahmekategorie für Buchungen an', async ({
    page,
  }) => {
    await oeffnen(page);
    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    const box = dialog(page, 'Buchung erfassen');
    await box.getByRole('radio', { name: 'Einnahme' }).check();
    await expect(auswahl(page).locator('optgroup').first()).toHaveAttribute('label', 'Einnahmen');

    await auswahl(page).selectOption({ label: 'Neue Kategorie anlegen …' });
    await expect(box.getByText('Als Einnahme für Buchungen.')).toBeVisible();
    const angelegt = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/kategorien'),
    );
    await box.getByLabel('Name *').last().fill('Flohmarkt');
    await box.getByRole('button', { name: 'Anlegen' }).click();
    expect((await angelegt).postDataJSON() as KategorieAnfrage).toMatchObject({
      name: 'Flohmarkt',
      art: 'EINNAHME',
      fuerBuchungen: true,
      fuerVertraege: false,
    });
    await expect(auswahl(page)).toBeFocused();
    await expect(auswahl(page).locator('option:checked')).toHaveText('Flohmarkt');

    await box.getByLabel('Betrag *').fill('25');
    await box.getByLabel('Name *').first().fill('Verkauf Regal');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(box).toBeHidden();
    await expect(zeile(page, 'Verkauf Regal').locator('.kategorie')).toHaveText(
      'Kategorie Flohmarkt',
    );
  });

  test('lässt sich per Tastatur wählen', async ({ page }) => {
    await oeffnen(page);
    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    await dialog(page, 'Buchung erfassen').getByLabel('Verwendungszweck').focus();
    await page.keyboard.press('Tab');
    await expect(auswahl(page)).toBeFocused();
  });

  test('zeigt bei einem Konto zum Ansehen die Kategorie, ohne sie ändern zu können (HR-3)', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA],
    });
    await page.goto('/finanzen/konten/reise');
    const hotel = zeile(page, 'Hotel Seeblick');
    await expect(hotel.locator('.kategorie')).toHaveText('Kategorie Freizeit');
    await expect(hotel.getByRole('button')).toHaveCount(0);
  });

  test('„Import löschen“ warnt mit der Anzahl der von Hand gesetzten Kategorien (AN-18)', async ({
    page,
  }) => {
    const [neuester, ...rest] = UEBERNOMMENE_IMPORTE;
    const importe = [
      { ...neuester, loeschvorschau: { ...neuester.loeschvorschau, kategorienVonHand: 3 } },
      ...rest.slice(0, 1),
    ];
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN.map((konto) =>
        konto.id === 'haushalt' ? { ...konto, uebernommeneImporte: importe } : konto,
      ),
    });
    await page.goto(`${HAUSHALTSKONTO}/bearbeiten`);
    await page
      .getByRole('button', { name: 'Import vom 20.12.2026 (umsaetze_dezember.csv) löschen' })
      .click();
    await expect(
      page.getByRole('dialog', { name: 'Import vom 20.12.2026 löschen?' }),
    ).toContainText(
      'Bei 3 Buchungen geht dabei die Kategorie verloren, die du von Hand gesetzt hast. ' +
        'Du kannst die Auszüge später neu importieren, diese Kategorien aber nicht.',
    );
  });
});
