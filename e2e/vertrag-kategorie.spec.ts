import { expect, Page, test } from '@playwright/test';
import { katId } from './kategorien-mock';
import { BEISPIEL_KATEGORIEN, backendSimulieren, BEISPIEL_VERTRAEGE, toasts } from './backend-mock';

const NEU = 'Neue Kategorie anlegen …';
const bereich = (page: Page) => page.getByRole('group', { name: 'Neue Kategorie' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Vertrag bearbeiten' });

/** Die Texte der Auswahl ohne „Bitte wählen“, wie sie das Menü zeigt. */
async function eintraege(page: Page) {
  const optionen = page.getByLabel('Kategorie *').locator('option');
  await expect(optionen.last()).toHaveText(NEU);
  const texte = await optionen.allTextContents();
  return texte.map((t) => t.trim()).filter((t) => t !== 'Bitte wählen');
}

test.describe('Kategorie im Vertrag (AN-19 bis AN-21)', () => {
  test('zeigt nur Ausgaben für Verträge, ohne ausgeblendete, und am Ende „Neue Kategorie anlegen …“', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    const texte = await eintraege(page);
    expect(texte.at(-1)).toBe(NEU);
    expect(texte).toContain('Wohnen');
    expect(texte).toContain('Versicherung');
    // Nur für Buchungen, ausgeblendet, Einnahme: fehlen.
    for (const name of ['Lebensmittel', 'Haustiere', 'Kino', 'Gehalt', 'Erstattungen']) {
      expect(texte).not.toContain(name);
    }
    // Alphabetisch nach dem angezeigten Namen.
    const kategorien = texte.slice(0, -1);
    expect(kategorien).toEqual([...kategorien].sort((a, b) => a.localeCompare(b, 'de')));
  });

  test('legt eine Kategorie an, wählt sie, behält die übrigen Eingaben und speichert den Vertrag damit', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await page.getByLabel('Anbieter *').fill('Tierarztpraxis');
    await page.getByLabel('Kategorie *').selectOption({ label: NEU });

    const name = bereich(page).getByLabel('Name *');
    await expect(name).toBeFocused();
    await expect(bereich(page).getByText('Als Ausgabe für Verträge.')).toBeVisible();
    // Vorschlag: die erste Farbe, die bei den Ausgaben noch frei ist; im Beispiel sind alle belegt, also Grau.
    await expect(bereich(page).getByRole('radio', { name: 'Grau' })).toBeChecked();

    // „Haustiere“ gibt es schon, nur für Buchungen: Der Name ist vergeben.
    await name.fill('Haustiere');
    await name.press('Enter');
    await expect(bereich(page).getByText('Diese Kategorie gibt es schon')).toBeVisible();
    await expect(page).toHaveURL(/\/vertraege\/neu$/);

    await name.fill('Tierarzt');
    const anfrage = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/kategorien',
    );
    await name.press('Enter');
    expect((await anfrage).postDataJSON()).toMatchObject({
      name: 'Tierarzt',
      art: 'AUSGABE',
      fuerBuchungen: false,
      fuerVertraege: true,
    });
    await expect(toasts(page).getByText('„Tierarzt“ wurde angelegt.')).toBeVisible();
    await expect(bereich(page)).toHaveCount(0);
    const auswahl = page.getByLabel('Kategorie *');
    await expect(auswahl).toBeFocused();
    await expect(auswahl.locator('option:checked')).toHaveText('Tierarzt');
    await expect(page.getByLabel('Anbieter *')).toHaveValue('Tierarztpraxis');

    await page.getByRole('tab', { name: /^Kosten/ }).click();
    await page.getByLabel('Betrag ab Vertragsbeginn *').fill('19,99');
    await page.getByLabel('Zahlweise *').selectOption({ label: 'monatlich' });
    await page.getByLabel('Vertragsbeginn *', { exact: true }).fill('2026-01-01');
    const speichern = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/vertraege',
    );
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    expect((await speichern).postDataJSON().kategorieId).toBe(katId('neu-1'));
  });

  test('Esc und „Abbrechen“ schließen nur den Bereich, ohne anzulegen', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege');
    await page.getByRole('button', { name: 'Aktionen für Kfz-Versicherung' }).click();
    await page.getByRole('menuitem', { name: 'Bearbeiten' }).click();
    const auswahl = sheet(page).getByLabel('Kategorie *');
    await expect(auswahl.locator('option:checked')).toHaveText('Versicherung');
    let angelegt = false;
    page.on('request', (r) => {
      angelegt ||= r.method() === 'POST' && new URL(r.url()).pathname === '/api/kategorien';
    });

    await auswahl.selectOption({ label: NEU });
    await bereich(page).getByLabel('Name *').fill('Tierarzt');
    await page.keyboard.press('Escape');
    await expect(bereich(page)).toHaveCount(0);
    // Esc schließt den Bereich, nicht das Sheet; die Auswahl bleibt.
    await expect(sheet(page)).toBeVisible();
    await expect(auswahl).toBeFocused();
    await expect(auswahl.locator('option:checked')).toHaveText('Versicherung');

    await auswahl.selectOption({ label: NEU });
    await bereich(page).getByRole('button', { name: 'Abbrechen' }).click();
    await expect(bereich(page)).toHaveCount(0);
    await expect(sheet(page)).toBeVisible();
    expect(angelegt).toBe(false);
  });

  test('eine im Bearbeiten angelegte Kategorie bleibt, auch ohne Speichern', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege/kfz/bearbeiten');
    await sheet(page).getByLabel('Kategorie *').selectOption({ label: NEU });
    await bereich(page).getByLabel('Name *').fill('Tierarzt');
    await bereich(page).getByRole('button', { name: 'Anlegen' }).click();
    await expect(toasts(page).getByText('„Tierarzt“ wurde angelegt.')).toBeVisible();

    await sheet(page).getByRole('button', { name: 'Abbrechen' }).first().click();
    await page.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await page.goto('/vertraege/kfz/bearbeiten');
    await expect(sheet(page).getByLabel('Kategorie *').locator('option:checked')).toHaveText(
      'Versicherung',
    );
    expect(await eintraege(page)).toContain('Tierarzt');
  });

  test('zu viele Kategorien: Fehler-Toast, der Name bleibt stehen', async ({ page }) => {
    const voll = Array.from({ length: 100 - BEISPIEL_KATEGORIEN.length }, (_, i) => ({
      ...BEISPIEL_KATEGORIEN.at(-1)!,
      id: katId(`voll-${i}`),
      name: `Voll ${i}`,
    }));
    await backendSimulieren(page, {
      angemeldet: true,
      kategorien: [...BEISPIEL_KATEGORIEN, ...voll],
    });
    await page.goto('/vertraege/neu');
    await page.getByLabel('Kategorie *').selectOption({ label: NEU });
    await bereich(page).getByLabel('Name *').fill('Tierarzt');
    await bereich(page).getByRole('button', { name: 'Anlegen' }).click();
    await expect(toasts(page).getByText('Kategorie nicht angelegt')).toBeVisible();
    await expect(bereich(page).getByLabel('Name *')).toHaveValue('Tierarzt');
  });

  test(
    'schmal: Knöpfe untereinander über die ganze Breite, Anlegen wie breit',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 800 });
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
      await page.getByLabel('Kategorie *').selectOption({ label: NEU });
      const anlegen = bereich(page).getByRole('button', { name: 'Anlegen' });
      const abbrechen = bereich(page).getByRole('button', { name: 'Abbrechen' });
      const a = (await anlegen.boundingBox())!;
      const b = (await abbrechen.boundingBox())!;
      // Anlegen oben, Abbrechen darunter, gleich breit.
      expect(a.y).toBeLessThan(b.y);
      expect(Math.round(a.width)).toBe(Math.round(b.width));
      await bereich(page).getByLabel('Name *').fill('Tierarzt');
      await anlegen.click();
      await expect(page.getByLabel('Kategorie *').locator('option:checked')).toHaveText('Tierarzt');
    },
  );
});
