import { expect, Locator, Page, test } from '@playwright/test';
import { backendSimulieren, BEISPIEL_BANKKONTEN, BEISPIEL_VERTRAEGE, toasts } from './backend-mock';

// Jeder schreibende Knopf löst bei Doppelklick und doppeltem Enter genau eine Anfrage aus (#388). Die Sperre
// liegt im Handler selbst und hängt nicht davon ab, dass das gerenderte `disabled` schon gilt.

/** Zählt die Anfragen mit dieser Methode an diesen Pfad. */
function zaehlen(page: Page, methode: string, pfad: RegExp) {
  const anfragen: string[] = [];
  page.on('request', (r) => {
    if (r.method() === methode && pfad.test(new URL(r.url()).pathname)) {
      anfragen.push(r.url());
    }
  });
  return anfragen;
}

/** Doppelklick oder zweimal Enter auf dem Knopf. */
const ARTEN = [
  ['Doppelklick', (knopf: Locator) => knopf.dblclick()],
  [
    'doppeltes Enter',
    async (knopf: Locator) => {
      await knopf.focus();
      await knopf.press('Enter');
      await knopf.page().keyboard.press('Enter');
    },
  ],
] as const;

for (const [art, ausloesen] of ARTEN) {
  test.describe(`${art}: genau eine Anfrage`, () => {
    test('Datenexport anfordern', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
      const anfragen = zaehlen(page, 'POST', /^\/api\/nutzer\/ich\/export$/);
      await page.goto('/einstellungen/profil');
      await ausloesen(page.getByRole('button', { name: 'Export anfordern' }));
      await expect(toasts(page)).toContainText('Datenexport angefordert.');
      expect(anfragen).toHaveLength(1);
    });

    test('Konto anlegen', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
      const anfragen = zaehlen(page, 'POST', /^\/api\/finanzen\/bankkonten$/);
      await page.goto('/finanzen/konten/neu');
      await page.getByLabel('Bank *').selectOption({ label: 'Deutsche Bank' });
      await page.getByLabel('Kontoname *').fill('Rücklagen');
      await page.getByLabel('Kontotyp *').selectOption({ label: 'Girokonto' });
      await page.getByLabel('IBAN *').fill('DE67100700000009876543');
      await ausloesen(page.getByRole('button', { name: 'Konto speichern' }));
      await expect(page).toHaveURL(/\/finanzen$/);
      expect(anfragen).toHaveLength(1);
    });

    test('Konto bearbeiten: speichern', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
      const anfragen = zaehlen(page, 'PUT', /^\/api\/finanzen\/bankkonten\/haushalt$/);
      await page.goto('/finanzen/konten/haushalt/bearbeiten');
      await page.getByLabel('Kontoname *').fill('Gemeinsames Konto');
      await ausloesen(page.getByRole('button', { name: 'Konto speichern' }));
      await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
      expect(anfragen).toHaveLength(1);
    });

    test('Konto bearbeiten: löschen', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
      const anfragen = zaehlen(page, 'DELETE', /^\/api\/finanzen\/bankkonten\/haushalt$/);
      await page.goto('/finanzen/konten/haushalt/bearbeiten');
      await page.getByRole('button', { name: 'Konto löschen' }).click();
      const dialog = page.getByRole('dialog', { name: '„Haushaltskonto“ löschen?' });
      await ausloesen(dialog.getByRole('button', { name: 'Konto löschen' }));
      await expect(page).toHaveURL(/\/finanzen$/);
      expect(anfragen).toHaveLength(1);
    });

    test('Buchung erfassen', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
      await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
      const anfragen = zaehlen(page, 'POST', /\/buchungen$/);
      await page.goto('/finanzen/konten/haushalt/buchung-erfassen');
      const box = page.getByRole('dialog', { name: 'Buchung erfassen' });
      await box.getByLabel('Betrag *').fill('42');
      await box.getByLabel('Name *').fill('Tanken');
      await ausloesen(box.getByRole('button', { name: 'Buchung speichern' }));
      await expect(box).toBeHidden();
      expect(anfragen).toHaveLength(1);
    });

    test('Vertrag anlegen', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
      const anfragen = zaehlen(page, 'POST', /^\/api\/vertraege$/);
      await page.goto('/vertraege/neu');
      await page.getByLabel('Anbieter *').fill('Neuer Anbieter');
      await page.getByLabel('Kategorie *').selectOption({ label: 'Versicherung' });
      await page.getByRole('tab', { name: /^Kosten/ }).click();
      await page.getByLabel('Betrag ab Vertragsbeginn *').fill('19,99');
      await page.getByLabel('Zahlweise *').selectOption({ label: 'monatlich' });
      await page.getByLabel('Vertragsbeginn *', { exact: true }).fill('2026-01-01');
      await ausloesen(page.getByRole('button', { name: 'Vertrag speichern' }));
      await expect(page).toHaveURL(/\/vertraege$/);
      expect(anfragen).toHaveLength(1);
    });

    test('Vertrag bearbeiten', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
      const anfragen = zaehlen(page, 'PUT', /^\/api\/vertraege\/kfz$/);
      await page.goto('/vertraege/kfz/bearbeiten');
      const sheet = page.getByRole('dialog', { name: 'Vertrag bearbeiten' });
      await sheet.getByLabel('Notiz').fill('Doppelt geklickt');
      await ausloesen(sheet.getByRole('button', { name: /^(Speichern|Sichern)$/ }));
      await expect(page).toHaveURL(/\/vertraege\/kfz$/);
      expect(anfragen).toHaveLength(1);
    });

    test('Buchung löschen', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
      await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
      const anfragen = zaehlen(page, 'DELETE', /\/buchungen\/[^/]+$/);
      await page.goto('/finanzen/konten/haushalt');
      await page
        .getByRole('button', { name: 'Aktionen für Weihnachtsbaum vom 19.12.2026' })
        .click();
      await page.getByRole('menuitem', { name: 'Löschen', exact: true }).click();
      const frage = page.getByRole('dialog', { name: '„Weihnachtsbaum“ löschen?' });
      await ausloesen(frage.getByRole('button', { name: 'Buchung löschen' }));
      await expect(toasts(page).getByRole('status')).toContainText(
        '„Weihnachtsbaum“ wurde gelöscht.',
      );
      expect(anfragen).toHaveLength(1);
    });
  });
}
