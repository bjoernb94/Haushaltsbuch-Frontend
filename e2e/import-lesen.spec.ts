import { expect, Page, test } from '@playwright/test';
import type { Importzustand, KontoimportDateiAntwort } from '../src/app/core/api/api';
import { backendSimulieren, BEISPIEL_BANKKONTEN, toasts } from './backend-mock';

// Seite eines Imports, solange gelesen wird (LE-1 bis LE-3), und der Weg zurück über das Konto (KO-10).

const datei = (name: string): KontoimportDateiAntwort => ({
  id: name,
  name,
  groesse: 4096,
  format: null,
  ergebnis: null,
});

/** Das Girokonto mit offenem Import {@code offen}, darin drei Dateien, davon {@code gelesen} schon gelesen. */
function mitImport(
  zustand: Importzustand,
  { gelesen = 1, namen = ['a.pdf', 'b.pdf', 'c.pdf'], fortschritt = 1 } = {},
) {
  return BEISPIEL_BANKKONTEN.map((k) =>
    k.id === 'giro'
      ? {
          ...k,
          offenerImport: { id: 'offen', zustand },
          importFortschritt: fortschritt,
          importDateien: namen.map((n, i) => ({
            ...datei(n),
            ergebnis: i < gelesen ? ('GELESEN' as const) : null,
          })),
        }
      : k,
  );
}

const abrufeZaehlen = (page: Page) => {
  const abrufe: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' && /\/api\/finanzen\/importe\/[^/]+$/.test(r.url())) {
      abrufe.push(r.url());
    }
  });
  return abrufe;
};

const stand = (page: Page) => page.locator('.stand');
const balken = (page: Page) => page.getByRole('progressbar', { name: 'Gelesene Dateien' });

test.describe('Import wird gelesen', () => {
  test('zeigt den Fortschritt und danach die Vorschau (LE-1)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitImport('LESEN') });
    await page.goto('/finanzen/importe/offen');

    await expect(page).toHaveTitle(/^Import – Haushaltsbuch$/);
    await expect(
      page.getByRole('heading', { name: 'Mein Girokonto · Deutsche Bank' }),
    ).toBeVisible();
    await expect(balken(page)).toHaveAttribute('aria-valuemax', '3');
    await expect(stand(page)).toHaveText(/^[23] von 3 Dateien$/);
    await expect(
      page.getByText('Deine Kontoauszüge sind gelesen. Die Vorschau folgt.'),
    ).toBeVisible();
    await expect(balken(page)).toBeHidden();
  });

  test('fragt im Hintergrund-Tab nicht ab und sofort, wenn er wieder vorn ist', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitImport('LESEN', { fortschritt: 0 }),
    });
    const abrufe = abrufeZaehlen(page);
    await page.goto('/finanzen/importe/offen');
    await expect(stand(page)).toHaveText('1 von 3 Dateien');

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const versteckt = abrufe.length;
    await page.waitForTimeout(5_000);
    expect(abrufe).toHaveLength(versteckt);

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => abrufe.length).toBe(versteckt + 1);
  });

  test('findet einen Import, der noch gelesen wird, über das Konto wieder (LE-2)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitImport('LESEN', { fortschritt: 0 }),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(stand(page)).toHaveText('1 von 3 Dateien');
    await page.getByRole('banner').getByRole('link', { name: 'Mein Girokonto' }).click();

    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(page.getByText('Deine Kontoauszüge werden noch gelesen.')).toBeVisible();
    await page.getByRole('link', { name: 'Fortschritt ansehen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/importe\/offen$/);
    await expect(stand(page)).toHaveText('1 von 3 Dateien');
  });

  test('findet eine fertige Vorschau über „Weiter prüfen“ im Konto wieder (KO-10)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitImport('PRUEFEN', { gelesen: 3 }),
    });
    const abrufe = abrufeZaehlen(page);
    await page.goto('/finanzen/konten/giro');
    await expect(
      page.getByText('Dein letzter Import wartet noch auf deine Bestätigung.'),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Weiter prüfen' }).click();
    await expect(
      page.getByText('Deine Kontoauszüge sind gelesen. Die Vorschau folgt.'),
    ).toBeVisible();
    await page.waitForTimeout(3_000);
    expect(abrufe).toHaveLength(1);
  });

  test('liest nach einem Fehlschlag mit „Erneut versuchen“ weiter, auch nach Rückkehr über das Konto', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitImport('LESEN', { namen: ['a.pdf', 'stoerung.pdf', 'c.pdf'] }),
    });
    await page.goto('/finanzen/importe/offen');
    const fehler = page.getByText(
      'Deine Kontoauszüge konnten nicht gelesen werden. Importiert wurde nichts.',
    );
    await expect(fehler).toBeVisible();
    await expect(page).toHaveTitle(/^Import – Haushaltsbuch$/);

    await page.getByRole('banner').getByRole('link', { name: 'Mein Girokonto' }).click();
    await expect(page.getByText('Dein letzter Import ist noch nicht fertig.')).toBeVisible();
    await page.getByRole('link', { name: 'Weiter', exact: true }).click();
    await expect(fehler).toBeVisible();

    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(
      page.getByText('Deine Kontoauszüge sind gelesen. Die Vorschau folgt.'),
    ).toBeVisible();
  });

  test('fragt vor „Import abbrechen“ nach und kehrt zum Konto zurück (LE-3)', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitImport('LESEN', { fortschritt: 0 }),
    });
    await page.goto('/finanzen/importe/offen');
    await page.getByRole('button', { name: 'Import abbrechen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Import verwerfen?' });
    await dialog.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(dialog).toBeHidden();
    await expect(stand(page)).toBeVisible();

    await page.getByRole('button', { name: 'Import abbrechen' }).click();
    await dialog.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(page.getByText('Deine Kontoauszüge werden noch gelesen.')).toBeHidden();
    await expect(toasts(page).getByText('Diesen Import gibt es nicht mehr.')).toBeHidden();
  });

  test('kehrt nach „Import abbrechen“ zur Finanzübersicht zurück, wenn er dort begann', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await page.getByRole('link', { name: 'Kontoauszüge importieren' }).click();
    await page
      .getByLabel('Konto', { exact: true })
      .selectOption({ label: 'Mein Girokonto · Deutsche Bank' });
    await page.locator('#import-dateien').setInputFiles([
      { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2048, 1) },
      { name: 'b.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2048, 1) },
    ]);
    await page.getByRole('button', { name: 'Weiter zur Vorschau' }).click();
    await expect(page).toHaveURL(/\/finanzen\/importe\/import-1$/);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Finanzübersicht' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Import abbrechen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page).toHaveURL(/\/finanzen$/);
  });

  test('führt zu Schritt 1, wenn eine Datei zu einem anderen Konto gehört (LE-4)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitImport('LESEN', { namen: ['a.pdf', 'fremd.pdf'] }),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(page).toHaveURL(/\/finanzen\/importieren\?konto=giro$/);
    await expect(
      page.getByText('„fremd.pdf“ gehört nicht zu „Mein Girokonto“.', { exact: false }),
    ).toBeVisible();
  });
});
