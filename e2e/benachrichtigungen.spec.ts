import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import {
  abmelden,
  backendSimulieren,
  BEISPIEL_VERTRAEGE,
  glocke,
  MAX,
  toasts,
} from './backend-mock';

const center = (page: Page) => page.getByRole('dialog', { name: 'Benachrichtigungen' });

/** Löscht einen Vertrag über das Menü der Zeile; das erzeugt einen Erfolgs-Toast. */
async function loeschen(page: Page, name: string) {
  await page.getByRole('button', { name: `Aktionen für ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  await page
    .getByRole('dialog', { name: `„${name}“ löschen?` })
    .getByRole('button', { name: 'Ja, löschen' })
    .click();
  await expect(toasts(page)).toContainText(`„${name}“ wurde gelöscht.`);
}

/** 401 auf alles unter /api: Die Sitzung ist abgelaufen. */
async function sitzungAbgelaufen(page: Page) {
  await page.route('/api/**', (route) =>
    problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.'),
  );
}

async function anmelden(page: Page) {
  await page.getByLabel('E-Mail-Adresse').fill(MAX.email);
  await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
}

test.describe('Benachrichtigungen', () => {
  test.beforeEach(async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege');
    await expect(page.locator('app-vertrag-zeile')).toHaveCount(BEISPIEL_VERTRAEGE.length);
  });

  test('die Live-Region steht vor der ersten Meldung bereit', async ({ page }) => {
    await expect(toasts(page).locator('[aria-live="polite"]')).toBeAttached();
    await expect(toasts(page).getByRole('status')).toHaveCount(0);
    await expect(glocke(page)).toHaveAccessibleName('Benachrichtigungen');
  });

  test('Toast oben rechts unter der Glocke; nach Ablauf ungelesen im Center', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loeschen(page, 'Rundfunkbeitrag');
    const toast = toasts(page).getByRole('status');
    // Erst nach dem Einblenden (0,2 s von 8 px weiter oben) messen; die Lage folgt der Kopfzeile jeden Frame.
    const unterKopf = async () => {
      const box = (await toast.boundingBox())!;
      const kopf = (await page.getByRole('banner').boundingBox())!;
      return box.y >= kopf.y + kopf.height;
    };
    await expect.poll(unterKopf).toBe(true);
    const box = (await toast.boundingBox())!;
    expect(Math.round(box.x + box.width)).toBe(1280 - 24);
    await expect(toast.locator('.zeit')).toBeVisible();

    // Erfolg steht 5 s.
    await expect(toast).toHaveCount(0, { timeout: 7000 });
    await expect(glocke(page)).toHaveAccessibleName('Benachrichtigungen, 1 ungelesen');
    await expect(glocke(page).locator('.zaehler')).toHaveText('1');

    await glocke(page).click();
    await expect(center(page)).toBeFocused();
    const eintrag = center(page).getByRole('listitem');
    await expect(eintrag).toContainText('Ungelesen, Erfolg: „Rundfunkbeitrag“ wurde gelöscht.');
    await expect(eintrag).toContainText('Gerade eben');
  });

  test('Schließen legt gelesen ab; Maus darauf hält die Zeit an', async ({ page }) => {
    await loeschen(page, 'Rundfunkbeitrag');
    const toast = toasts(page).getByRole('status');
    await toast.hover();
    await page.waitForTimeout(6000);
    await expect(toast).toBeVisible();

    await toast.getByRole('button', { name: 'Meldung schließen' }).click();
    await expect(toast).toHaveCount(0);
    await expect(glocke(page)).toHaveAccessibleName('Benachrichtigungen');
    await glocke(page).click();
    await expect(center(page).getByRole('listitem')).toHaveCount(1);
    await expect(center(page)).toContainText('Alles gelesen');
  });

  test('höchstens drei Toasts; Fehler bleiben, bis man sie schließt', async ({ page }) => {
    await page.route('/api/vertraege/kurs?version=0', (route) =>
      problem(route, 500, 'INTERNER_FEHLER'),
    );
    await loeschen(page, 'Kfz-Versicherung');
    await loeschen(page, 'Rundfunkbeitrag');
    await page.getByRole('button', { name: 'Aktionen für Sprachschule' }).click();
    await page.getByRole('menuitem', { name: 'Löschen' }).click();
    await page.getByRole('button', { name: 'Ja, löschen' }).click();
    await expect(toasts(page).getByRole('alert')).toBeVisible();
    await loeschen(page, 'Internet');

    // Der älteste zeitgesteuerte ist ins Center gewandert.
    await expect(toasts(page).locator('.toast')).toHaveCount(3);
    await expect(toasts(page)).not.toContainText('Kfz-Versicherung');
    await expect(glocke(page)).toHaveAccessibleName(/1 ungelesen/);

    await expect(toasts(page).getByRole('status')).toHaveCount(0, { timeout: 8000 });
    await expect(toasts(page).getByRole('alert')).toBeVisible();
  });

  test('im Center: gelesen markieren, entfernen, alle; Esc schließt zur Glocke', async ({
    page,
  }) => {
    for (const name of ['Kfz-Versicherung', 'Rundfunkbeitrag']) {
      await loeschen(page, name);
      await toasts(page).getByRole('button', { name: 'Meldung schließen' }).first().click();
    }
    await loeschen(page, 'Internet');
    await expect(toasts(page).getByRole('status')).toHaveCount(0, { timeout: 7000 });

    await glocke(page).click();
    const eintraege = center(page).getByRole('listitem');
    await expect(eintraege).toHaveCount(3);
    await expect(eintraege.first()).toContainText('„Internet“');
    await center(page)
      .getByRole('button', { name: '„„Internet“ wurde gelöscht.“ als gelesen markieren' })
      .click();
    await expect(center(page)).toBeFocused();
    await expect(center(page)).toContainText('Alles gelesen');

    await center(page)
      .getByRole('button', { name: '„„Rundfunkbeitrag“ wurde gelöscht.“ entfernen' })
      .click();
    await expect(eintraege).toHaveCount(2);

    await center(page).getByRole('button', { name: 'Alle entfernen' }).click();
    await expect(center(page)).toContainText('Keine Benachrichtigungen');

    await page.keyboard.press('Escape');
    await expect(center(page)).toHaveCount(0);
    await expect(glocke(page)).toBeFocused();
  });

  test('das Center übersteht Neuladen und Seitenwechsel, Abmelden leert es', async ({ page }) => {
    await loeschen(page, 'Rundfunkbeitrag');
    await toasts(page).getByRole('button', { name: 'Meldung schließen' }).click();
    await page.reload();
    await glocke(page).click();
    await expect(center(page).getByRole('listitem')).toHaveCount(1);
    await page.keyboard.press('Escape');

    await page
      .getByRole('navigation', { name: 'Hauptmenü' })
      .getByRole('link', { name: 'Übersicht', exact: true })
      .click();
    await glocke(page).click();
    await expect(center(page).getByRole('listitem')).toHaveCount(1);
    await page.keyboard.press('Escape');

    await abmelden(page);
    await expect(page).toHaveURL(/\/login$/);
    await expect(toasts(page).getByRole('status')).toHaveText('Erfolg: Du wurdest abgemeldet.');
    expect(
      await page.evaluate(() => sessionStorage.getItem('haushaltsbuch.benachrichtigungen')),
    ).toBeNull();

    await anmelden(page);
    await expect(page).toHaveURL(/\/start$/);
    await glocke(page).click();
    await expect(center(page)).toContainText('Keine Benachrichtigungen');
  });

  test('ein anderer Nutzer sieht das Center nicht', async ({ page }) => {
    await page.evaluate(() =>
      sessionStorage.setItem(
        'haushaltsbuch.benachrichtigungen',
        JSON.stringify({
          nutzer: 'erika@beispiel.de',
          eintraege: [{ id: 'x', art: 'erfolg', titel: 'Fremd', zeit: Date.now(), gelesen: false }],
        }),
      ),
    );
    await page.reload();
    await expect(glocke(page)).toHaveAccessibleName('Benachrichtigungen');
    await glocke(page).click();
    await expect(center(page)).toContainText('Keine Benachrichtigungen');
  });

  test('Einträge mit fertigem Text von früher verwirft die App', async ({ page }) => {
    await page.evaluate((nutzer) => {
      sessionStorage.setItem(
        'haushaltsbuch.benachrichtigungen',
        JSON.stringify({
          nutzer,
          eintraege: [
            { id: 'x', art: 'erfolg', titel: 'Früher', zeit: Date.now(), gelesen: false },
          ],
        }),
      );
    }, MAX.email);
    await page.reload();
    await expect(glocke(page)).toHaveAccessibleName('Benachrichtigungen');
    await glocke(page).click();
    await expect(center(page)).toContainText('Keine Benachrichtigungen');
  });

  test('abgelaufene Sitzung: Hinweis auf dem Login statt Toast, das Center kommt zurück', async ({
    page,
  }) => {
    await loeschen(page, 'Rundfunkbeitrag');
    await toasts(page).getByRole('button', { name: 'Meldung schließen' }).click();
    await loeschen(page, 'Internet');
    await sitzungAbgelaufen(page);
    await page
      .getByRole('navigation', { name: 'Hauptmenü' })
      .getByRole('link', { name: 'Übersicht', exact: true })
      .click();
    await expect(page).toHaveURL(/\/login\?returnUrl=.*&grund=sitzung$/);

    // Was dem Nutzer gehörte (der Toast zu „Internet“), ist weg; der Hinweis steht auf der Seite.
    await expect(toasts(page).getByRole('status')).toHaveCount(0);
    await expect(page.getByRole('main')).toContainText('Deine Sitzung ist abgelaufen.');

    await page.unroute('/api/**');
    await anmelden(page);
    await expect(page).toHaveURL(/\/start$/);
    await expect(toasts(page).getByRole('status')).toHaveCount(0);
    await glocke(page).click();
    // Dasselbe Konto: Sein Center ist wieder da, ohne den Hinweis.
    await expect(center(page).getByRole('listitem')).toHaveCount(1);
    await expect(center(page)).not.toContainText('Sitzung');
  });
});

test('Sprache und Format wechseln auch in offenen Toasts und alten Einträgen', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
  await page.route('/api/vertraege/kurs?version=0', (route) =>
    problem(route, 500, 'INTERNER_FEHLER'),
  );
  await page.goto('/vertraege');
  await loeschen(page, 'Rundfunkbeitrag');
  await toasts(page).getByRole('button', { name: 'Meldung schließen' }).click();
  // Ein Fehler bleibt stehen, auch beim Seitenwechsel.
  await page.getByRole('button', { name: 'Aktionen für Sprachschule' }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  await page.getByRole('button', { name: 'Ja, löschen' }).click();
  const fehler = toasts(page).getByRole('alert');
  await expect(fehler).toContainText('Fehler: Der Vertrag konnte nicht gelöscht werden.');

  await page
    .getByRole('navigation', { name: 'Hauptmenü' })
    .getByRole('link', { name: 'Einstellungen' })
    .click();
  await page.getByRole('link', { name: 'Sprache und Format' }).click();
  await page.getByRole('combobox', { name: 'Sprache', exact: true }).selectOption('en');
  await expect(fehler).toContainText('Error: The contract could not be deleted.');
  await expect(fehler).toContainText('An unexpected error occurred. Please try again.');

  await glocke(page).click();
  const dialog = page.getByRole('dialog', { name: 'Notifications' });
  await expect(dialog).toContainText('“Rundfunkbeitrag” has been deleted.');

  // Auch nach dem Neuladen in der Sprache des Kontos: Gespeichert ist nur der Schlüssel.
  await page.reload();
  await glocke(page).click();
  await expect(dialog).toContainText('“Rundfunkbeitrag” has been deleted.');
});

test('mit Streifen der Umgebung: gescrollt derselbe Abstand unter der Kopfzeile wie oben', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 700 });
  await backendSimulieren(page, { angemeldet: true, stage: 'DEV', vertraege: BEISPIEL_VERTRAEGE });
  await page.goto('/vertraege');
  // Ein Vertrag weiter unten: Nach dem Löschen bleibt die Seite gescrollt.
  await page.getByRole('button', { name: 'Aktionen für Internet' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await loeschen(page, 'Internet');
  const toast = toasts(page).getByRole('status');
  await expect(toast).toBeVisible();
  const abstandUnterKopf = async () => {
    const t = (await toast.boundingBox())!;
    const k = (await page.getByRole('banner').boundingBox())!;
    return Math.round(t.y - (k.y + k.height));
  };
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(24);
  await expect.poll(abstandUnterKopf).toBe(12);

  // Wieder ganz oben: Der Streifen schiebt die Kopfzeile nach unten, der Toast geht mit.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(abstandUnterKopf).toBe(12);
});

test(
  'auf dem Handy: Toast unten, 8 px über der Tab-Leiste (#377)',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 700 });
    await backendSimulieren(page, {
      angemeldet: true,
      stage: 'DEV',
      vertraege: BEISPIEL_VERTRAEGE,
    });
    await page.goto('/vertraege');
    const loeschenMobil = async (name: string) => {
      const details = page.getByRole('button', { name: `Details zu ${name} anzeigen` });
      await details.scrollIntoViewIfNeeded();
      await details.click();
      await page.getByRole('button', { name: 'Vertrag löschen' }).click();
      await page.getByRole('button', { name: 'Ja, löschen' }).click();
    };
    await loeschenMobil('Internet');
    const erster = toasts(page).getByRole('status').filter({ hasText: 'Internet' });
    await expect(erster).toBeVisible();
    const leiste = page.getByRole('navigation', { name: 'Hauptmenü' });
    const abstandUeberLeiste = async () => {
      const t = (await erster.boundingBox())!;
      const l = (await leiste.boundingBox())!;
      return Math.round(l.y - (t.y + t.height));
    };
    await expect.poll(abstandUeberLeiste).toBe(8);
    // Die Kopfzeile bleibt frei.
    const kopf = (await page.getByRole('banner').boundingBox())!;
    expect((await erster.boundingBox())!.y).toBeGreaterThan(kopf.y + kopf.height);
  },
);

test(
  'auf dem Handy ohne Tab-Leiste: Toast 16 px über dem unteren Rand (#377)',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 700 });
    await backendSimulieren(page);
    await page.goto('/registrierung');
    // Die automatische Anmeldung scheitert: Toast auf dem Login, dort gibt es keine Tab-Leiste.
    await page.route('/api/nutzer/ich', (route) => problem(route, 401, 'NICHT_ANGEMELDET'));
    await page.getByLabel('E-Mail-Adresse').fill('neu@beispiel.de');
    await page.getByLabel('Passwort', { exact: true }).fill('Geheim12!');
    await page.getByLabel('Nachname', { exact: true }).fill('Muster');
    await page.getByLabel('Vorname').fill('Max');
    await page.getByRole('button', { name: 'Konto erstellen' }).click();
    await expect(page).toHaveURL(/\/login$/);
    const toast = toasts(page).getByRole('status');
    await expect(toast).toBeVisible();
    await expect
      .poll(async () =>
        Math.round(700 - ((await toast.boundingBox())!.y + (await toast.boundingBox())!.height)),
      )
      .toBe(16);
  },
);

test('nach der Registrierung ohne automatische Anmeldung: Toast auf dem Login', async ({
  page,
}) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  // Die automatische Anmeldung scheitert.
  await page.route('/api/nutzer/ich', (route) => problem(route, 401, 'NICHT_ANGEMELDET'));
  await page.getByLabel('E-Mail-Adresse').fill('neu@beispiel.de');
  await page.getByLabel('Passwort', { exact: true }).fill('Geheim12!');
  await page.getByLabel('Nachname', { exact: true }).fill('Muster');
  await page.getByLabel('Vorname').fill('Max');
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
  await expect(page).toHaveURL(/\/login$/);
  const toast = toasts(page).getByRole('status');
  await expect(toast).toContainText('Dein Konto wurde angelegt.');
  await expect(toast).toContainText('Bitte melde dich an.');
});

test(
  'auf dem Handy: Toast über die volle Breite, Center als Blatt von unten',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege/kfz');
    await page.getByRole('button', { name: 'Vertrag löschen' }).click();
    await page.getByRole('button', { name: 'Ja, löschen' }).click();
    const toast = toasts(page).getByRole('status');
    await expect(toast).toBeVisible();
    const box = (await toast.boundingBox())!;
    expect([box.x, Math.round(box.width)]).toEqual([16, 358]);

    await glocke(page).click();
    const blatt = (await center(page).boundingBox())!;
    expect([blatt.x, blatt.width, Math.round(blatt.y + blatt.height)]).toEqual([0, 390, 844]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  },
);
