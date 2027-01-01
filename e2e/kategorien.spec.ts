import { expect, Page, test } from '@playwright/test';
import { backendSimulieren, toasts } from './backend-mock';

// Einstellungen › Kategorien (#413): Liste, Formular, Ausblenden und Löschen mit Ersatz gegen den simulierten Katalog
// (e2e/kategorien-mock.ts).

const zeile = (page: Page, name: string) =>
  page.getByRole('button', { name: `${name} bearbeiten`, exact: true });

async function oeffnen(page: Page) {
  await page.goto('/einstellungen');
  await page.getByRole('link', { name: 'Kategorien' }).click();
  await expect(page).toHaveURL(/\/einstellungen\/kategorien$/);
  await expect(page.getByRole('heading', { name: 'Ausgaben' })).toBeVisible();
}

test('legt eine Kategorie an, ändert sie und blendet sie aus', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await oeffnen(page);
  await expect(page).toHaveTitle('Kategorien – Haushaltsbuch');

  await page.getByRole('link', { name: 'Neue Kategorie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Neue Kategorie' });
  await expect(dialog.getByLabel('Name *')).toBeFocused();
  // Den Standardnamen gibt es schon, auch in einer anderen Sprache.
  await dialog.getByLabel('Name *').fill('Groceries');
  await dialog.getByRole('button', { name: 'Kategorie anlegen' }).click();
  await expect(dialog.getByText('Diese Kategorie gibt es schon')).toBeVisible();

  await dialog.getByLabel('Name *').fill('Garten');
  await dialog.getByRole('radio', { name: 'Braun' }).check();
  await dialog.getByRole('button', { name: 'Kategorie anlegen' }).click();
  await expect(dialog).toBeHidden();
  await expect(toasts(page).getByRole('status')).toContainText('„Garten“');
  await expect(zeile(page, 'Garten')).toBeVisible();

  // Tastatur: Die Zeile ist ein Knopf.
  await zeile(page, 'Garten').focus();
  await page.keyboard.press('Enter');
  const bearbeiten = page.getByRole('dialog', { name: 'Kategorie bearbeiten' });
  await expect(bearbeiten.getByLabel('Name *')).toHaveValue('Garten');
  await bearbeiten.getByLabel('Name *').fill('Garten & Balkon');
  await bearbeiten.getByRole('button', { name: 'Speichern' }).click();
  await expect(bearbeiten).toBeHidden();
  await expect(zeile(page, 'Garten & Balkon')).toBeFocused();

  await page.getByRole('button', { name: 'Aktionen für Garten & Balkon' }).click();
  await page.getByRole('menuitem', { name: 'Ausblenden' }).click();
  await expect(zeile(page, 'Garten & Balkon')).toBeHidden();
  await page.getByRole('tab', { name: 'Ausgeblendet' }).click();
  await expect(zeile(page, 'Garten & Balkon')).toBeVisible();
});

test('behält den übersetzten Standardnamen, wenn nur die Farbe sich ändert', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await oeffnen(page);
  await zeile(page, 'Wohnen').click();
  const dialog = page.getByRole('dialog', { name: 'Kategorie bearbeiten' });
  await dialog.getByRole('radio', { name: 'Braun' }).check();
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('/einstellungen/sprache');
  await page.getByRole('combobox', { name: 'Sprache', exact: true }).selectOption('en');
  await expect(toasts(page).getByRole('status')).toContainText('English');
  await page.goto('/einstellungen/kategorien');
  await expect(page.getByRole('button', { name: 'Edit Housing' })).toBeVisible();
});

test('fragt beim Ändern der Art nach und löscht mit Ersatz', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await oeffnen(page);

  await zeile(page, 'Kleidung').click();
  const dialog = page.getByRole('dialog', { name: 'Kategorie bearbeiten' });
  await dialog.getByLabel('Art *').selectOption({ label: 'Einnahme' });
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  const frage = page.getByRole('dialog', { name: 'Art ändern?' });
  await expect(frage).toContainText('23 Buchungen zählen dann als Einnahme statt als Ausgabe');
  await frage.getByRole('button', { name: 'Abbrechen' }).click();
  await dialog.getByRole('button', { name: 'Abbrechen' }).filter({ visible: true }).click();
  await page
    .getByRole('dialog', { name: 'Änderungen verwerfen?' })
    .getByRole('button', { name: 'Verwerfen' })
    .click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Aktionen für Kleidung' }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  const loeschen = page.getByRole('dialog', { name: '„Kleidung“ löschen?' });
  await expect(loeschen).toContainText('23 Buchungen verwenden sie.');
  await loeschen.getByRole('button', { name: 'Löschen und ersetzen' }).click();
  await expect(loeschen.getByText('Bitte wähle eine Ersatzkategorie')).toBeVisible();
  await loeschen.getByLabel('Ersatzkategorie').selectOption({ label: 'Haustiere' });
  await loeschen.getByRole('button', { name: 'Löschen und ersetzen' }).click();
  await expect(loeschen).toBeHidden();
  await expect(toasts(page).getByRole('status')).toContainText('„Haustiere“');
  await expect(zeile(page, 'Kleidung')).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Alle' })).toBeFocused();
});

test('ohne Verträge und Finanzübersicht gibt es keine Kategorien', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['PORTFOLIO'] });
  await page.goto('/einstellungen');
  await expect(page.getByRole('link', { name: 'Kategorien' })).toHaveCount(0);
  await page.goto('/einstellungen/kategorien');
  await expect(page).toHaveURL(/\/start$/);
});

test('bis 900 px: Vollbild mit Sichern, Ausblenden mit dem Schalter im Formular @mobil', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/kategorien');
  await expect(page.getByRole('heading', { level: 1, name: 'Kategorien' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aktionen für Haustiere' })).toBeHidden();

  await zeile(page, 'Haustiere').click();
  const dialog = page.getByRole('dialog', { name: 'Kategorie bearbeiten' });
  await dialog.getByLabel('Name *').fill('Tiere');
  await dialog.getByRole('button', { name: 'Sichern' }).click();
  await expect(dialog).toBeHidden();

  await zeile(page, 'Tiere').click();
  const schalter = dialog.getByRole('switch', { name: 'In Auswahlen anzeigen' });
  await expect(schalter).toBeChecked();
  await schalter.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Sichern' }).click();
  await expect(dialog).toBeHidden();
  await expect(zeile(page, 'Tiere')).toBeHidden();
  await page.getByRole('tab', { name: 'Ausgeblendet' }).click();
  await expect(zeile(page, 'Tiere')).toBeVisible();
});
