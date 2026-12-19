import { expect, Page, test } from '@playwright/test';
import { backendSimulieren, BEISPIEL_VERTRAEGE } from './backend-mock';

// Beträge nach dem Format lesen, Mehrdeutiges ablehnen, beim Verlassen neu formatiert zeigen (#319).

/**
 * Format (und Sprache) wie gemerkt, nur beim ersten Laden: Ein anderer Tab darf es danach ändern. Mit Session gilt nach
 * dem Laden das des Kontos (#323), die Tests geben es deshalb auch dem Konto.
 */
async function gemerkt(page: Page, format: string, sprache?: string) {
  await page.addInitScript(
    ([f, s]) => {
      if (!sessionStorage.getItem('e2e-format')) {
        sessionStorage.setItem('e2e-format', 'gesetzt');
        localStorage.setItem('haushaltsbuch.format', f);
        if (s) localStorage.setItem('haushaltsbuch.sprache', s);
      }
    },
    [format, sprache ?? ''] as const,
  );
}

async function tab(page: Page, name: 'Allgemein' | 'Kosten' | 'Preisverlauf') {
  await page.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}

/** Alle Pflichtfelder außer dem Betrag; endet im Tab „Kosten“. */
async function pflichtfelderOhneBetrag(page: Page) {
  await page.getByLabel('Anbieter *').fill('Neuer Anbieter');
  await page.getByLabel('Kategorie *').selectOption({ label: 'Versicherung' });
  await tab(page, 'Kosten');
  await page.getByLabel('Zahlweise *').selectOption({ label: 'monatlich' });
  await page.getByLabel('Vertragsbeginn *', { exact: true }).fill('2026-01-01');
}

async function speichernUndAnfrageLesen(page: Page, knopf = 'Vertrag speichern') {
  const anfrage = page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/vertraege',
  );
  await page.getByRole('button', { name: knopf }).click();
  return (await anfrage).postDataJSON();
}

const HINWEIS = 'Spätere Preise trägst du unter „Preisverlauf“ ein.';

test.describe('Beträge nach Format', () => {
  test('Format Großbritannien: liest „1,234.5“, zeigt beim Verlassen „1,234.50“ und schickt die Zahl', async ({
    page,
  }) => {
    await gemerkt(page, 'en-GB');
    await backendSimulieren(page, { angemeldet: true, konto: { format: 'en-GB' } });
    await page.goto('/vertraege/neu');
    await pflichtfelderOhneBetrag(page);
    const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
    await expect(betrag).toHaveAttribute('placeholder', '0.00');
    await expect(betrag).toHaveAttribute('inputmode', 'decimal');

    await betrag.fill('1,234.5');
    await expect(betrag).toHaveValue('1,234.5');
    await betrag.blur();
    await expect(betrag).toHaveValue('1,234.50');
    // Dieselbe Zahl in der ersten Zeile des Preisverlaufs.
    await tab(page, 'Preisverlauf');
    await expect(page.getByLabel('Betrag *').first()).toHaveValue('1,234.50');

    const anfrage = await speichernUndAnfrageLesen(page);
    expect(anfrage.preise[0]).toEqual({ gueltigAb: '2026-01-01', betrag: '1234.5' });
  });

  test('Format Großbritannien: deutsche und mehrdeutige Schreibweise am Feld abgelehnt, ohne zu senden', async ({
    page,
  }) => {
    await gemerkt(page, 'en-GB');
    await backendSimulieren(page, { angemeldet: true, konto: { format: 'en-GB' } });
    let gesendet = false;
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/vertraege') gesendet = true;
    });
    await page.goto('/vertraege/neu');
    await pflichtfelderOhneBetrag(page);
    const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');

    await betrag.fill('12,50');
    await betrag.blur();
    // Was sich nicht lesen ließ, bleibt stehen.
    await expect(betrag).toHaveValue('12,50');
    await expect(betrag).toHaveAccessibleDescription(
      `Bitte gib einen gültigen Betrag ein, z. B. 1,234.50. ${HINWEIS}`,
    );

    // Mit Fehler prüft jede Eingabe sofort neu.
    await betrag.fill('1.234');
    await expect(betrag).toHaveAccessibleDescription(
      `Nicht eindeutig. Meinst du 1,234.00? ${HINWEIS}`,
    );
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    await expect(page.getByRole('alert')).toHaveText('Bitte prüfe die markierten Felder.');
    await expect(betrag).toBeFocused();

    await betrag.fill('1,234');
    await expect(betrag).toHaveAttribute('aria-invalid', 'false');
    expect(gesendet).toBe(false);
  });

  test('Sprache Englisch: Fehlertexte übersetzt, Beispiel im Format', async ({ page }) => {
    await gemerkt(page, 'en-US', 'en');
    await backendSimulieren(page, { angemeldet: true, konto: { format: 'en-US', sprache: 'en' } });
    await page.goto('/vertraege/neu');
    await page.getByRole('tab', { name: /^Costs/ }).click();
    const betrag = page.getByLabel('Amount from contract start *');
    await betrag.fill('1.500');
    await betrag.blur();
    await expect(page.getByText('Ambiguous. Did you mean 1,500.00?').first()).toBeVisible();
  });

  test('ein Formatwechsel in einem anderen Tab ändert nur die Anzeige, nie den Wert', async ({
    page,
    context,
  }) => {
    await gemerkt(page, 'de-DE');
    await backendSimulieren(page, { angemeldet: true, konto: { format: 'de-DE' } });
    await page.goto('/vertraege/neu');
    await pflichtfelderOhneBetrag(page);
    const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
    await betrag.fill('1234,5');
    await betrag.blur();
    await expect(betrag).toHaveValue('1.234,50');

    const anderer = await context.newPage();
    await anderer.goto('/favicon.svg');
    await anderer.evaluate(() => localStorage.setItem('haushaltsbuch.format', 'en-US'));
    await expect(betrag).toHaveValue('1,234.50');
    await expect(betrag).toHaveAttribute('placeholder', '0.00');

    const anfrage = await speichernUndAnfrageLesen(page);
    expect(anfrage.preise[0].betrag).toBe('1234.5');
  });

  test('Bearbeiten im Format USA: gespeicherte Beträge und Anteil im Format vorbelegt', async ({
    page,
  }) => {
    await gemerkt(page, 'en-US');
    await backendSimulieren(page, {
      angemeldet: true,
      konto: { format: 'en-US' },
      vertraege: BEISPIEL_VERTRAEGE,
    });
    await page.goto('/vertraege');
    const name = 'Fitnessstudio am Park';
    await page.getByRole('button', { name: `Aktionen für ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Bearbeiten' }).click();
    const formular = page.getByRole('form', { name: `${name} bearbeiten` });
    await formular.getByRole('tab', { name: /^Kosten/ }).click();
    await expect(formular.getByLabel('Betrag ab Vertragsbeginn *')).toHaveValue('29.90');
    await formular.getByRole('tab', { name: /^Preisverlauf/ }).click();
    await expect(formular.locator('.preis.erster').getByLabel('Betrag *')).toHaveValue('29.90');
    await expect(
      formular.locator('.preis:not(.erster)').first().getByLabel('Betrag *'),
    ).toHaveValue('34.90');
  });

  // Dezimalwerte bleiben Strings (#325): Kein Wert läuft über number, jede Engine formatiert den String genau.
  test('mehr Ziffern, als eine JavaScript-Zahl genau fasst: gelesen, geschickt und gezeigt ohne Rundung', async ({
    page,
  }) => {
    const gross = '12345678901234567.89';
    const kfz = BEISPIEL_VERTRAEGE.find(({ id }) => id === 'kfz')!;
    await backendSimulieren(page, {
      angemeldet: true,
      vertraege: [
        {
          ...kfz,
          betrag: gross,
          preise: [{ ...kfz.preise[0], betrag: gross }],
          berechnet: { ...kfz.berechnet, kostenProMonat: gross },
        },
      ],
    });
    await page.goto('/vertraege/kfz?tab=kosten');
    await expect(page.locator('.kachel', { hasText: 'Kosten pro Monat' })).toContainText(
      /12\.345\.678\.901\.234\.567,89\s€/,
    );

    await page.goto('/vertraege/neu');
    await pflichtfelderOhneBetrag(page);
    const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
    await betrag.fill('12.345.678.901.234.567,89');
    await betrag.blur();
    await expect(betrag).toHaveValue('12.345.678.901.234.567,89');
    const anfrage = await speichernUndAnfrageLesen(page);
    expect(anfrage.preise[0].betrag).toBe(gross);
  });

  test(
    'schmal: Eingabe, Fehler und neu formatierte Anzeige wie breit',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.setViewportSize({ width: 393, height: 800 });
      await gemerkt(page, 'en-GB');
      await backendSimulieren(page, { angemeldet: true, konto: { format: 'en-GB' } });
      await page.goto('/vertraege/neu');
      await pflichtfelderOhneBetrag(page);
      const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
      await betrag.fill('19.9.9');
      await betrag.blur();
      await expect(betrag).toHaveAccessibleDescription(
        `Bitte gib einen gültigen Betrag ein, z. B. 1,234.50. ${HINWEIS}`,
      );
      await betrag.fill('2500');
      await betrag.blur();
      await expect(betrag).toHaveValue('2,500.00');
      await expect(betrag).toHaveAttribute('aria-invalid', 'false');
      const anfrage = await speichernUndAnfrageLesen(page, 'Sichern');
      expect(anfrage.preise[0].betrag).toBe('2500');
    },
  );
});
