import { expect, Page, test } from '@playwright/test';
import { katId } from './kategorien-mock';
import { problemAntwort } from './antwort';
import {
  backendSimulieren,
  BEISPIEL_BANKKONTEN,
  ERSTES_BANKKONTO,
  RUECKLAGEN_MIT_BUCHUNGEN,
  toasts,
} from './backend-mock';

// Buchung erfassen, bearbeiten und löschen (#351) im Dialog über der Kontoseite. Die Simulation rechnet den
// Kontostand wie das Backend nach (buchung-aendern-mock.ts); „heute“ ist fest der 22.12.2026.

const HAUSHALTSKONTO = '/finanzen/konten/haushalt';

const dialog = (page: Page, titel = 'Buchung erfassen') =>
  page.getByRole('dialog', { name: titel });
const kontostand = (page: Page) => page.locator('.kennzahl b').first();
const zeile = (page: Page, name: string) => page.locator('app-buchung-zeile', { hasText: name });
const fehlerAm = (box: ReturnType<typeof dialog>, label: string) =>
  box.getByLabel(label, { exact: true });

/** Ab 901 px „…“ an der Zeile: „Aktionen für Weihnachtsbaum vom 19.12.2026“. */
const mehr = (page: Page, buchung: string) =>
  page.getByRole('button', { name: `Aktionen für ${buchung}` });

/** Ein Eintrag im Menü an der Zeile, z. B. „Bearbeiten“ oder „Löschen“. */
async function menue(page: Page, buchung: string, eintrag: string) {
  await mehr(page, buchung).click();
  await page.getByRole('menuitem', { name: eintrag, exact: true }).click();
}

async function oeffnen(page: Page, pfad: string, konten = BEISPIEL_BANKKONTEN) {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
  await backendSimulieren(page, { angemeldet: true, bankkonten: konten });
  await page.goto(pfad);
}

test.describe('Buchung', () => {
  test('erste Buchung fragt nach dem Kontostand davor und prüft alle Pflichtfelder (BE-6)', async ({
    page,
  }) => {
    await oeffnen(page, '/finanzen/konten/ruecklagen', [ERSTES_BANKKONTO]);
    await page.getByRole('link', { name: 'Buchung erfassen' }).click();

    const box = dialog(page);
    await expect(box).toBeVisible();
    await expect(page).toHaveURL(/\/finanzen\/konten\/ruecklagen\/buchung-erfassen$/);
    await expect(page).toHaveTitle(/^Buchung erfassen – Haushaltsbuch$/);
    await expect(box.getByText('Rücklagen · Deutsche Bank')).toBeVisible();
    await expect(box.getByRole('radio', { name: 'Ausgabe' })).toBeChecked();
    await expect(box.getByLabel('Datum *')).toHaveValue('2026-12-22');
    await expect(box.getByLabel('Betrag *')).toBeFocused();
    await expect(box.getByLabel('Betrag *')).toHaveAttribute('placeholder', 'z. B. 42,00');

    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(box.getByRole('alert')).toHaveText('Bitte prüfe die markierten Felder.');
    await expect(fehlerAm(box, 'Betrag *')).toHaveAccessibleDescription(
      'Bitte gib einen gültigen Betrag ein, z. B. 42,00.',
    );
    await expect(fehlerAm(box, 'Name *')).toHaveAccessibleDescription(
      'Bitte gib einen Namen ein, z. B. Wocheneinkauf.',
    );
    const davor = fehlerAm(box, 'Kontostand vor dieser Buchung *');
    await expect(davor).toHaveAccessibleDescription(
      /^Bitte gib den Kontostand ein, z\. B\. 1\.250,00\. Brauchen wir nur bei der ersten Buchung\./,
    );
    await expect(box.getByLabel('Betrag *')).toBeFocused();

    await box.getByLabel('Betrag *').fill('42');
    await box.getByLabel('Name *').fill('Konzertkarten');
    await davor.fill('1.250,00');
    const anfrage = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/buchungen'),
    );
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    expect((await anfrage).postDataJSON()).toEqual({
      richtung: 'AUSGABE',
      betrag: '42',
      datum: '2026-12-22',
      name: 'Konzertkarten',
      verwendungszweck: null,
      kontostandDavor: '1250',
      kategorieId: null,
    });

    await expect(box).toBeHidden();
    await expect(page).toHaveURL(/\/finanzen\/konten\/ruecklagen$/);
    await expect(toasts(page).getByRole('status')).toContainText('„Konzertkarten“ wurde erfasst.');
    await expect(kontostand(page)).toHaveText('1.208,00 €');
    await expect(zeile(page, 'Konzertkarten')).toContainText('-42,00 €');
    await expect(zeile(page, 'Anfangsbestand')).toContainText('1.250,00 €');
    await expect(mehr(page, 'Konzertkarten vom 22.12.2026')).toBeFocused();

    // Danach gibt es einen Kontostand: Die nächste Buchung fragt nicht mehr danach.
    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    await expect(dialog(page).getByLabel('Betrag *')).toBeVisible();
    await expect(dialog(page).getByLabel('Kontostand vor dieser Buchung *')).toHaveCount(0);
  });

  test('zeigt Fehler des Backends am Feld und den Hinweis auf schon importierte Auszüge (BE-5)', async ({
    page,
  }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}/buchung-erfassen`);
    const box = dialog(page);
    await expect(box.getByLabel('Betrag *')).toBeFocused();
    await expect(box.getByRole('note')).toHaveCount(0);

    await box.getByLabel('Betrag *').fill('-42');
    await box.getByLabel('Name *').fill('Tanken');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(fehlerAm(box, 'Betrag *')).toHaveAccessibleDescription(
      'Bitte ohne Vorzeichen eingeben.',
    );

    await box.getByLabel('Betrag *').fill('42');
    await box.getByLabel('Datum *').fill('2027-01-05');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(fehlerAm(box, 'Datum *')).toHaveAccessibleDescription(
      'Das Datum liegt in der Zukunft.',
    );

    await box.getByLabel('Datum *').fill('2022-10-31');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(fehlerAm(box, 'Datum *')).toHaveAccessibleDescription(
      'Bitte wähle ein Datum ab dem 01.11.2022. Alles davor steckt schon im Anfangsbestand.',
    );

    await box.getByLabel('Datum *').fill('2026-12-19');
    await expect(
      box.getByText(
        'Bis 20.12.2026 sind deine Auszüge schon importiert. Steht die Buchung dort schon, brauchst du sie nicht zu erfassen.',
      ),
    ).toBeVisible();
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(box).toBeHidden();
    await expect(toasts(page).getByRole('status')).toContainText('„Tanken“ wurde erfasst.');
  });

  test('nach dem Erfassen in einem älteren Monat leert sie die Suche und wechselt in den Monat der Buchung', async ({
    page,
  }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    await page.getByRole('searchbox', { name: 'Buchungen suchen' }).fill('Miete Dezember');
    await expect(page.locator('app-buchung-zeile')).toHaveCount(1);

    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    const box = dialog(page);
    await box.getByRole('radio', { name: 'Einnahme' }).check();
    await box.getByLabel('Betrag *').fill('25,00');
    await box.getByLabel('Datum *').fill('2026-10-15');
    await box.getByLabel('Name *').fill('Flohmarkt');
    await box.getByLabel('Verwendungszweck (optional)').fill('Bücher');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();

    await expect(box).toBeHidden();
    await expect(page.getByRole('searchbox', { name: 'Buchungen suchen' })).toHaveValue('');
    await expect(page.locator('section.karte h2')).toHaveText(['Oktober 2026']);
    await expect(page).toHaveURL(/\/haushalt\?monat=2026-10$/);
    const knopf = mehr(page, 'Flohmarkt vom 15.10.2026');
    await expect(knopf).toBeFocused();
    await expect(knopf).toBeInViewport();
    await expect(zeile(page, 'Flohmarkt')).toContainText('+25,00 €');
    await expect(kontostand(page)).toHaveText('2.505,50 €');
  });

  test('ändert eine Buchung von Hand und gibt den Fokus an ihr „…“ zurück (BU-2)', async ({
    page,
  }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    await menue(page, 'Weihnachtsbaum vom 19.12.2026', 'Bearbeiten');

    const box = dialog(page, 'Buchung bearbeiten');
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt\/buchungen\/[^/]+$/);
    await expect(box.getByLabel('Betrag *')).toHaveValue('39,90');
    await expect(box.getByLabel('Datum *')).toHaveValue('2026-12-19');
    await expect(box.getByLabel('Name *')).toHaveValue('Weihnachtsbaum');
    await expect(
      box.getByText(
        'Bis 20.12.2026 sind deine Auszüge schon importiert. Steht die Buchung dort schon, kannst du sie hier löschen.',
      ),
    ).toBeVisible();

    await box.getByLabel('Name *').fill('');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(fehlerAm(box, 'Name *')).toHaveAccessibleDescription(
      'Bitte gib einen Namen ein, z. B. Wocheneinkauf.',
    );

    await box.getByLabel('Name *').fill('Tannenbaum');
    await box.getByLabel('Betrag *').fill('45');
    const anfrage = page.waitForRequest((r) => r.method() === 'PUT');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    expect((await anfrage).postDataJSON()).toEqual({
      version: 0,
      richtung: 'AUSGABE',
      betrag: '45',
      datum: '2026-12-19',
      name: 'Tannenbaum',
      verwendungszweck: null,
      kategorieId: null,
    });

    await expect(box).toBeHidden();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(toasts(page).getByRole('status')).toContainText('„Tannenbaum“ wurde gespeichert.');
    await expect(zeile(page, 'Tannenbaum')).toContainText('-45,00 €');
    await expect(kontostand(page)).toHaveText('2.475,40 €');
    await expect(mehr(page, 'Tannenbaum vom 19.12.2026')).toBeFocused();
  });

  test('zeigt bei einer Buchung aus dem Auszug die Angaben der Bank, die es gibt (#425)', async ({
    page,
  }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    await menue(page, 'Stadtwerke Musterstadt vom 18.12.2026', 'Bearbeiten');
    const box = dialog(page, 'Buchung bearbeiten');
    await expect(box.locator('dl dt')).toHaveText([
      'Betrag',
      'Datum',
      'Name laut Bank',
      'Verwendungszweck',
      'Buchungstext',
      'Mandat',
      'Referenz',
      'IBAN der Gegenseite',
    ]);
    await expect(box.locator('dl dd').nth(7)).toHaveText('DE89 3704 0044 0532 0130 00');
  });

  test('ändert bei einer Buchung aus dem Auszug nur den Namen und zeigt den der Bank (BU-4, BU-5)', async ({
    page,
  }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    await menue(page, 'Wocheneinkauf vom 14.12.2026', 'Bearbeiten');

    const box = dialog(page, 'Buchung bearbeiten');
    const name = box.getByLabel('Name', { exact: true });
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('Wocheneinkauf');
    await expect(name).toHaveAttribute('placeholder', 'WOCHENEINKAUF');
    await expect(box.locator('dl dt')).toHaveText([
      'Betrag',
      'Datum',
      'Name laut Bank',
      'Verwendungszweck',
    ]);
    await expect(box.locator('dl dd')).toHaveText([
      '-86,40 €',
      '14.12.2026',
      'WOCHENEINKAUF',
      'Supermarkt Musterstadt',
    ]);
    await expect(
      box.getByText('Aus einem Kontoauszug importiert.', { exact: false }),
    ).toBeVisible();
    await expect(box.getByRole('button', { name: 'Buchung löschen' })).toHaveCount(0);

    // Leer stellt den Namen der Bank wieder her; die übrigen Angaben gehen unverändert mit.
    await name.fill('');
    const anfrage = page.waitForRequest((r) => r.method() === 'PUT');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    expect((await anfrage).postDataJSON()).toEqual({
      version: 0,
      richtung: 'AUSGABE',
      betrag: '86.40',
      datum: '2026-12-14',
      name: null,
      verwendungszweck: 'Supermarkt Musterstadt',
      // Unverändert wie geliefert: Die Zuordnung durch die Regel bleibt (AN-11).
      kategorieId: katId('lebensmittel'),
    });
    await expect(box).toBeHidden();
    await expect(toasts(page).getByRole('status')).toContainText(
      '„WOCHENEINKAUF“ wurde gespeichert.',
    );
    await expect(zeile(page, 'WOCHENEINKAUF')).toBeVisible();
  });

  test('löscht nach Rückfrage mit dem Kontostand vorher und nachher (BU-3)', async ({ page }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    await menue(page, 'Weihnachtsbaum vom 19.12.2026', 'Bearbeiten');
    const box = dialog(page, 'Buchung bearbeiten');
    await box.getByRole('button', { name: 'Buchung löschen' }).click();

    const frage = page.getByRole('dialog', { name: '„Weihnachtsbaum“ löschen?' });
    await expect(frage).toContainText(
      'Dein Kontostand ändert sich dadurch von 2.480,50 € auf 2.520,40 €. Das lässt sich nicht rückgängig machen.',
    );
    await frage.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(frage).toBeHidden();
    await expect(box).toBeVisible();

    await box.getByRole('button', { name: 'Buchung löschen' }).click();
    const anfrage = page.waitForRequest((r) => r.method() === 'DELETE');
    await frage.getByRole('button', { name: 'Buchung löschen' }).click();
    expect(new URL((await anfrage).url()).searchParams.get('version')).toBe('0');

    await expect(box).toBeHidden();
    await expect(toasts(page).getByRole('status')).toContainText(
      '„Weihnachtsbaum“ wurde gelöscht.',
    );
    await expect(zeile(page, 'Weihnachtsbaum')).toHaveCount(0);
    await expect(kontostand(page)).toHaveText('2.520,40 €');
    await expect(page.getByRole('heading', { name: 'Dezember 2026' })).toBeFocused();
  });

  test('löscht breit aus dem Menü an der Zeile mit derselben Rückfrage, ohne Dialog darunter', async ({
    page,
  }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    // Rechtsklick auf die Zeile öffnet dasselbe Menü wie „…“; aus dem Auszug gibt es nur „Bearbeiten“.
    await zeile(page, 'Wocheneinkauf').click({ button: 'right' });
    await expect(page.getByRole('menuitem')).toHaveText(['Bearbeiten']);
    await page.keyboard.press('Escape');
    await expect(mehr(page, 'Wocheneinkauf vom 14.12.2026')).toBeFocused();

    await menue(page, 'Weihnachtsbaum vom 19.12.2026', 'Löschen');
    const frage = page.getByRole('dialog', { name: '„Weihnachtsbaum“ löschen?' });
    await expect(frage).toContainText(
      'Dein Kontostand ändert sich dadurch von 2.480,50 € auf 2.520,40 €. Das lässt sich nicht rückgängig machen.',
    );
    await expect(dialog(page, 'Buchung bearbeiten')).toHaveCount(0);
    await frage.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(frage).toBeHidden();
    await expect(mehr(page, 'Weihnachtsbaum vom 19.12.2026')).toBeFocused();

    await menue(page, 'Weihnachtsbaum vom 19.12.2026', 'Löschen');
    await frage.getByRole('button', { name: 'Buchung löschen' }).click();
    await expect(frage).toBeHidden();
    await expect(toasts(page).getByRole('status')).toContainText(
      '„Weihnachtsbaum“ wurde gelöscht.',
    );
    await expect(zeile(page, 'Weihnachtsbaum')).toHaveCount(0);
    await expect(kontostand(page)).toHaveText('2.520,40 €');
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
  });

  test('nennt beim Löschen der letzten Buchung, dass es danach keinen Kontostand gibt', async ({
    page,
  }) => {
    await oeffnen(page, '/finanzen/konten/ruecklagen', [ERSTES_BANKKONTO]);
    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    await dialog(page).getByLabel('Betrag *').fill('10');
    await dialog(page).getByLabel('Name *').fill('Kaffee');
    await dialog(page).getByLabel('Kontostand vor dieser Buchung *').fill('100');
    await dialog(page).getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(dialog(page)).toBeHidden();

    await menue(page, 'Kaffee vom 22.12.2026', 'Bearbeiten');
    await dialog(page, 'Buchung bearbeiten')
      .getByRole('button', { name: 'Buchung löschen' })
      .click();
    const frage = page.getByRole('dialog', { name: '„Kaffee“ löschen?' });
    await expect(frage).toContainText(
      'Danach hat das Konto keinen Kontostand mehr. Das lässt sich nicht rückgängig machen.',
    );
    await frage.getByRole('button', { name: 'Buchung löschen' }).click();
    await expect(page.getByText('Noch keine Buchungen')).toBeVisible();
  });

  test('behält nach einem Serverfehler Dialog und Eingaben', async ({ page }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}/buchung-erfassen`);
    await page.route('**/api/finanzen/bankkonten/haushalt/buchungen', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill(problemAntwort(500, 'INTERNER_FEHLER'))
        : route.fallback(),
    );
    const box = dialog(page);
    await box.getByLabel('Betrag *').fill('12,50');
    await box.getByLabel('Name *').fill('Bäcker');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();

    await expect(toasts(page).getByRole('alert')).toContainText(
      '„Bäcker“ konnte nicht gespeichert werden.',
    );
    await expect(box).toBeVisible();
    await expect(box.getByLabel('Betrag *')).toHaveValue('12,50');
    await expect(box.getByLabel('Name *')).toHaveValue('Bäcker');
  });

  for (const breite of [1280, 393]) {
    test(`der Toast steht über dem offenen Dialog und lässt sich bedienen (${breite} px) @mobil`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: breite, height: 800 });
      await oeffnen(page, `${HAUSHALTSKONTO}/buchung-erfassen`);
      await page.route('**/api/finanzen/bankkonten/haushalt/buchungen', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill(problemAntwort(500, 'INTERNER_FEHLER'))
          : route.fallback(),
      );
      const box = dialog(page);
      // Bis 900 px sendet „Sichern“ in der Leiste.
      const speichern = box.getByRole('button', {
        name: breite > 900 ? 'Buchung speichern' : 'Sichern',
        exact: true,
      });
      await box.getByLabel('Betrag *').fill('12,50');
      await box.getByLabel('Name *').fill('Bäcker');
      await speichern.click();

      // Außerhalb eines modalen Dialogs wäre er verdeckt und inert: Ein Klick träfe nicht das „×“.
      const schliessen = toasts(page).getByRole('button', { name: 'Meldung schließen' });
      const mitte = await schliessen.evaluate((knopf) => {
        const r = knopf.getBoundingClientRect();
        const oben = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return !!oben && knopf.contains(oben);
      });
      expect(mitte).toBe(true);
      await schliessen.click();
      await expect(toasts(page).getByRole('alert')).toHaveCount(0);
      await expect(box).toBeVisible();
      await expect(box.getByLabel('Name *')).toHaveValue('Bäcker');

      // Nach dem Dialog stehen die Toasts wieder an ihrem Platz in der App.
      await speichern.click();
      await expect(toasts(page).getByRole('alert')).toHaveCount(1);
      await page.unroute('**/api/finanzen/bankkonten/haushalt/buchungen');
      await speichern.click();
      await expect(box).toBeHidden();
      await expect(toasts(page).getByText('„Bäcker“ wurde erfasst.')).toBeVisible();
      await expect(page.locator('dialog app-toasts')).toHaveCount(0);
    });
  }

  test('füllt bei 409 den Dialog mit dem neuen Stand und meldet es', async ({ page }) => {
    await oeffnen(page, HAUSHALTSKONTO);
    await page.route('**/api/finanzen/bankkonten/haushalt/buchungen/*', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill(problemAntwort(409, 'KONFLIKT'))
        : route.fallback(),
    );
    await menue(page, 'Weihnachtsbaum vom 19.12.2026', 'Bearbeiten');
    const box = dialog(page, 'Buchung bearbeiten');
    await box.getByLabel('Name *').fill('Tannenbaum');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();

    await expect(toasts(page).getByRole('status')).toContainText(
      'Die Buchung wurde inzwischen geändert. Bitte prüfen und erneut bearbeiten.',
    );
    await expect(box).toBeVisible();
    await expect(box.getByLabel('Name *')).toHaveValue('Weihnachtsbaum');
  });

  test('schließt eine geteilte Adresse einer unbekannten Buchung still und „Abbrechen“ führt zurück', async ({
    page,
  }) => {
    await oeffnen(page, `${HAUSHALTSKONTO}/buchungen/gibt-es-nicht`);
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    await dialog(page).getByRole('button', { name: 'Abbrechen' }).last().click();
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
  });

  test(
    'bis 900 px im Vollbild mit Leiste „Abbrechen | Buchung erfassen | Sichern“',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await oeffnen(page, `${HAUSHALTSKONTO}/buchung-erfassen`);
      const box = dialog(page);
      await expect(box).toBeVisible();
      expect(await box.boundingBox()).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
      await expect(box.getByRole('heading', { level: 2 })).toBeHidden();
      await expect(box.locator('form .aktionen')).toBeHidden();
      await box.getByLabel('Betrag *').fill('3,20');
      await box.getByLabel('Name *').fill('Bäcker');
      await box.locator('.leiste').getByRole('button', { name: 'Sichern' }).click();
      await expect(box).toBeHidden();
      await expect(page.getByText('„Bäcker“ wurde erfasst.')).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bearbeiten: Bäcker vom 22.12.2026' }),
      ).toBeFocused();
    },
  );

  test(
    'bis 900 px öffnet der Stift einer importierten Buchung die Angaben der Bank, nichts zu breit (#425)',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await oeffnen(page, HAUSHALTSKONTO);
      await page
        .getByRole('button', { name: 'Bearbeiten: Stadtwerke Musterstadt vom 18.12.2026' })
        .click();
      const box = dialog(page, 'Buchung bearbeiten');
      const iban = box.locator('dl dd').filter({ hasText: 'DE89 3704 0044 0532 0130 00' });
      await iban.scrollIntoViewIfNeeded();
      await expect(iban).toBeVisible();
      expect(await box.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    },
  );

  test('korrigiert den eingegebenen Kontostand in „Konto bearbeiten“ (KB-7)', async ({ page }) => {
    await oeffnen(page, '/finanzen/konten/ruecklagen/bearbeiten', [RUECKLAGEN_MIT_BUCHUNGEN]);
    const feld = page.getByLabel('Kontostand am 30.11.2026 *');
    await expect(feld).toHaveValue('1.000,00');
    await expect(feld).toHaveAccessibleDescription(
      'Von dir eingegeben. Änderst du ihn, rechnet die App den Anfangsbestand neu.',
    );
    await feld.fill('');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(feld).toHaveAccessibleDescription(
      /^Bitte gib den Kontostand ein, z\. B\. 1\.250,00\./,
    );

    await feld.fill('1.100,00');
    const anfrage = page.waitForRequest((r) => r.method() === 'PUT');
    await page.getByRole('button', { name: 'Speichern' }).click();
    expect((await anfrage).postDataJSON()).toMatchObject({ kontostand: '1100' });
    await expect(page).toHaveURL(/\/finanzen\/konten\/ruecklagen$/);
    await expect(kontostand(page)).toHaveText('1.628,62 €');
    // Der Anfangsbestand steht im November.
    await page.getByRole('button', { name: /^Voriger Monat: / }).click();
    await expect(zeile(page, 'Anfangsbestand')).toContainText('1.100,00 €');
  });
});
