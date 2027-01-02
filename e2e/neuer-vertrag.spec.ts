import { expect, Page, test } from '@playwright/test';
import { katId } from './kategorien-mock';
import type { VertragVorschauAnfrage } from '../src/app/core/api/api';
import { problem } from './antwort';
import {
  abmelden,
  backendSimulieren,
  BEISPIEL_VERTRAEGE,
  tabsEinzeilig,
  toasts,
} from './backend-mock';

/** Der Name des Tabs kann einen Fehlerzähler tragen, z. B. „Kosten 3, 3 Fehler“. */
async function tab(page: Page, name: 'Allgemein' | 'Kosten' | 'Preisverlauf' | 'Laufzeit') {
  await page.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}

/** Endet im Tab „Kosten“. */
async function pflichtfelderFuellen(page: Page, anbieter = 'Neuer Anbieter') {
  await tab(page, 'Allgemein');
  await page.getByLabel('Anbieter *').fill(anbieter);
  await page.getByLabel('Kategorie *').selectOption({ label: 'Versicherung' });
  await tab(page, 'Kosten');
  await page.getByLabel('Betrag ab Vertragsbeginn *').fill('19,99');
  await page.getByLabel('Zahlweise *').selectOption({ label: 'monatlich' });
  await page.getByLabel('Vertragsbeginn *', { exact: true }).fill('2026-01-01');
}

/** Bis 900 px heißt der Knopf in der Leiste oben „Sichern“. */
async function speichernUndAnfrageLesen(page: Page, knopf = 'Vertrag speichern') {
  const anfrage = page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/vertraege',
  );
  await page.getByRole('button', { name: knopf }).click();
  return (await anfrage).postDataJSON();
}

/** Wege zurück zur Liste: „Abbrechen“ im Formular und ab 901 px der Pfad „Verträge ›“ im Kopf. */
const VERLASSEN = [
  ['Abbrechen', (page: Page) => page.getByRole('button', { name: 'Abbrechen' })],
  [
    'Pfad Verträge',
    (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Verträge' }),
  ],
] as const;

test.describe('Neuer Vertrag', () => {
  test('„Neuer Vertrag“ in der Liste führt zum Formular, der Bereich bleibt markiert', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege');
    await expect(page.getByText('Noch keine Verträge')).toBeVisible();

    await page.getByRole('link', { name: 'Neuer Vertrag' }).click();
    await expect(page).toHaveURL(/\/vertraege\/neu$/);
    await expect(page).toHaveTitle('Neuer Vertrag – Haushaltsbuch');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Neuer Vertrag');
    await expect(
      page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Verträge' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test.describe('ungespeicherte Eingaben', () => {
    const dialog = (page: Page) => page.getByRole('dialog', { name: 'Änderungen verwerfen?' });

    test('Abmelden fragt vor dem Abmelden nach', async ({ page }) => {
      let abgemeldet = false;
      page.on('request', (r) => {
        if (new URL(r.url()).pathname === '/api/abmeldung') abgemeldet = true;
      });
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
      await page.getByLabel('Anbieter *').fill('Halb getippt');
      await abmelden(page);
      await expect(dialog(page)).toBeVisible();
      await dialog(page).getByRole('button', { name: 'Weiter bearbeiten' }).click();
      await expect(page.getByLabel('Anbieter *')).toHaveValue('Halb getippt');
      expect(abgemeldet).toBe(false);

      await abmelden(page);
      await dialog(page).getByRole('button', { name: 'Verwerfen' }).click();
      await expect(page).toHaveURL(/\/login/);
      await expect(dialog(page)).toHaveCount(0);
      expect(abgemeldet).toBe(true);
    });

    for (const [name, ziel] of VERLASSEN) {
      test(`${name} fragt nach, „Weiter bearbeiten“ bleibt`, async ({ page }) => {
        await backendSimulieren(page, { angemeldet: true });
        await page.goto('/vertraege/neu');
        await page.getByLabel('Anbieter *').fill('Halb getippt');

        await ziel(page).click();
        await dialog(page).getByRole('button', { name: 'Weiter bearbeiten' }).click();
        await expect(page).toHaveURL(/\/vertraege\/neu$/);
        await expect(page.getByLabel('Anbieter *')).toHaveValue('Halb getippt');

        await ziel(page).click();
        await dialog(page).getByRole('button', { name: 'Verwerfen' }).click();
        await expect(page).toHaveURL(/\/vertraege$/);
      });
    }

    test('nach dem Speichern kein Dialog', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      await speichernUndAnfrageLesen(page);
      await expect(page).toHaveURL(/\/vertraege$/);
      await expect(dialog(page)).toHaveCount(0);
    });
  });

  test.describe('verlässt das Formular ohne Anfrage', () => {
    for (const [name, ziel] of VERLASSEN) {
      test(name, async ({ page }) => {
        await backendSimulieren(page, { angemeldet: true });
        await page.goto('/vertraege/neu');
        await ziel(page).click();
        await expect(page).toHaveURL(/\/vertraege$/);
        await expect(page.getByText('Noch keine Verträge')).toBeVisible();
      });
    }
  });

  test('legt einen vollständigen Vertrag an; Liste und Kennzahlen sind neu geladen', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege/neu');

    await pflichtfelderFuellen(page, ' Neuer Anbieter ');
    await page.getByLabel('Zahlungsweg').selectOption({ label: 'PayPal' });
    await tab(page, 'Allgemein');
    await page.getByLabel('Bezeichnung').fill('Mein Vertrag');
    await page.getByLabel('Vertrags- oder Kundennummer').fill('V-1');
    await page.getByLabel('Notiz').fill('Familien-Abo');
    await tab(page, 'Laufzeit');
    await page.getByLabel('Laufzeitende').fill('2027-12-31');
    await page.getByLabel('Verlängerung').selectOption({ label: 'Nach Laufzeitende um 12 Monate' });
    await page.getByLabel('Kündigungsfrist').selectOption({ label: '3 Monate' });

    expect(await speichernUndAnfrageLesen(page)).toEqual({
      anbieter: 'Neuer Anbieter',
      bezeichnung: 'Mein Vertrag',
      kategorieId: katId('versicherung'),
      vertragsnummer: 'V-1',
      waehrung: 'EUR',
      preise: [{ gueltigAb: '2026-01-01', betrag: '19.99' }],
      zahlweise: 'MONATLICH',
      beginn: '2026-01-01',
      zahlungsweg: 'PAYPAL',
      kuendbar: true,
      laufzeitende: '2027-12-31',
      verlaengerung: 'ZWOELF_MONATE',
      kuendigungsfristMonate: 3,
      gekuendigtZum: null,
      notiz: 'Familien-Abo',
      anteilProzent: null,
      einmalkosten: [],
      preissteigerung: null,
      preisgarantieBis: null,
      erinnerungSonderkuendigung: true,
    });

    await expect(page).toHaveURL(/\/vertraege$/);
    await expect(
      page.getByRole('status').getByText('„Mein Vertrag“ wurde gespeichert.'),
    ).toBeVisible();
    await expect(page.getByText('Laufende Verträge7')).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Vertragsliste' })
        .getByText('Mein Vertrag', { exact: true }),
    ).toBeVisible();
  });

  test(
    'zeigt die Erfolgsmeldung im sichtbaren Bereich, auch vom Ende des Formulars aus',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 700 });
      await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      await speichernUndAnfrageLesen(page, 'Sichern');
      await expect(toasts(page).getByText('„Neuer Anbieter“ wurde gespeichert.')).toBeInViewport();
    },
  );

  test.describe('meldet den neuen Vertrag als Toast, die Liste springt nicht', () => {
    const VIELE = Array.from({ length: 40 }, (_, i) => ({
      ...BEISPIEL_VERTRAEGE[0],
      id: `lang-${i}`,
      anbieter: `Anbieter ${i}`,
      bezeichnung: null,
    }));
    const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
    const meldung = (page: Page) =>
      toasts(page).getByRole('status').filter({ hasText: '„Neuer Anbieter“ wurde gespeichert.' });

    async function anlegen(page: Page, knopf?: string) {
      await backendSimulieren(page, { angemeldet: true, vertraege: VIELE });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      await speichernUndAnfrageLesen(page, knopf);
      await expect(page).toHaveURL(/\/vertraege$/);
    }

    test('Toast im Bild, die Liste beginnt oben, der Fokus bleibt beim Toast weg', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 700 });
      await anlegen(page);
      await expect(meldung(page)).toBeInViewport();
      await expect(page.locator('app-vertrag-zeile').last()).toBeAttached();
      await page.waitForTimeout(300);
      expect(await scrollY(page)).toBe(0);
      await expect(meldung(page)).not.toBeFocused();
    });

    test(
      'Handy: Toast unter der Kopfzeile, die Tab-Leiste verdeckt ihn nicht',
      { tag: '@mobil' },
      async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 900 });
        await anlegen(page, 'Sichern');
        await expect(meldung(page)).toBeInViewport();
        const toast = (await meldung(page).boundingBox())!;
        const kopf = (await page.getByRole('banner').boundingBox())!;
        const navigation = (await page
          .getByRole('navigation', { name: 'Hauptmenü' })
          .boundingBox())!;
        expect(toast.y).toBeGreaterThanOrEqual(kopf.y + kopf.height);
        expect(toast.y + toast.height).toBeLessThanOrEqual(navigation.y);
      },
    );

    test('Liste nicht ladbar: Toast und Hinweis, der neue Versuch lädt sie', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 700 });
      await backendSimulieren(page, { angemeldet: true, vertraege: VIELE });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      let sperren = true;
      await page.route('**/api/vertraege/uebersicht', (route) =>
        sperren ? problem(route, 500, 'INTERNER_FEHLER') : route.fallback(),
      );
      await speichernUndAnfrageLesen(page);
      await expect(page.getByText('Die Verträge konnten nicht geladen werden.')).toBeVisible();
      await expect(meldung(page)).toBeInViewport();

      sperren = false;
      await page.getByRole('button', { name: 'Erneut versuchen' }).click();
      await expect(page.locator('app-vertrag-zeile')).toHaveCount(VIELE.length + 1);
      expect(await scrollY(page)).toBe(0);
    });
  });

  for (const [breite, hoehe] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    test(
      `mit Streifen der Umgebung: der Toast überdeckt Kopfzeile und Tab-Leiste nicht (${breite} px)`,
      { tag: '@mobil' },
      async ({ page }) => {
        // Ohne Einblenden (8 px von oben), sonst misst der Test mitten in der Bewegung.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: breite, height: hoehe });
        await backendSimulieren(page, { angemeldet: true, stage: 'DEV' });
        await page.goto('/vertraege/neu');
        await pflichtfelderFuellen(page);
        await speichernUndAnfrageLesen(page, breite > 900 ? undefined : 'Sichern');
        await expect(page).toHaveURL(/\/vertraege$/);
        // Ganz oben: Der Streifen schiebt die Kopfzeile nach unten.
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        const toast = (await toasts(page).getByRole('status').boundingBox())!;
        const kopf = (await page.getByRole('banner').boundingBox())!;
        if (breite > 900) {
          // Immer derselbe Abstand unter der Kopfzeile.
          expect(Math.round(toast.y - (kopf.y + kopf.height))).toBe(12);
        } else {
          // Bis 900 px unten, 8 px über der Tab-Leiste (#377).
          const leiste = (await page.getByRole('navigation', { name: 'Hauptmenü' }).boundingBox())!;
          expect(toast.y).toBeGreaterThan(kopf.y + kopf.height);
          expect(Math.round(leiste.y - (toast.y + toast.height))).toBe(8);
        }
      },
    );
  }

  test('die Meldung erscheint beim Zurückblättern nicht wieder', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    await speichernUndAnfrageLesen(page);
    const meldung = toasts(page).getByText('„Neuer Anbieter“ wurde gespeichert.');
    await expect(meldung).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Hauptmenü' })
      .getByRole('link', { name: 'Übersicht', exact: true })
      .click();
    await expect(page).toHaveURL(/\/start$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/vertraege$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verträge');
    await expect(meldung).toHaveCount(1);
  });

  test('legt einen nicht kündbaren Vertrag an: das Laufzeitende bleibt', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    await tab(page, 'Laufzeit');
    await page.getByLabel('Verlängerung').selectOption({ label: 'Nach Laufzeitende monatlich' });
    await page.getByLabel('Kündigungsfrist').selectOption({ label: '3 Monate' });

    await page.getByLabel('Nicht kündbar').check();
    await expect(page.getByLabel('Verlängerung')).toHaveCount(0);
    await expect(page.getByLabel('Kündigungsfrist')).toHaveCount(0);
    await page.getByLabel('Laufzeitende').fill('2030-12-31');

    expect(await speichernUndAnfrageLesen(page)).toMatchObject({
      kuendbar: false,
      laufzeitende: '2030-12-31',
      verlaengerung: null,
      kuendigungsfristMonate: null,
    });
    await expect(
      page
        .getByRole('region', { name: 'Vertragsliste' })
        .getByText('Nicht kündbar', { exact: true }),
    ).toBeVisible();
  });

  test('legt einen gekündigten Vertrag an', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    await tab(page, 'Laufzeit');
    await expect(page.getByLabel('Gekündigt zum')).toHaveCount(0);

    await page.getByLabel('Gekündigt', { exact: true }).check();
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    await expect(page.getByLabel('Gekündigt zum')).toBeFocused();
    await expect(page.getByText('Bitte gib an, zu wann der Vertrag gekündigt ist.')).toBeVisible();

    await page.getByLabel('Gekündigt zum').fill('2027-06-30');
    expect((await speichernUndAnfrageLesen(page)).gekuendigtZum).toBe('2027-06-30');
    await expect(page.getByText('Gekündigt zum 30.06.2027')).toBeVisible();
  });

  test('fehlende Pflichtfelder: Hinweis, Fokus und keine Anfrage', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    let anfragen = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/vertraege') anfragen++;
    });
    await page.goto('/vertraege/neu');
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();

    await expect(page.getByRole('alert')).toHaveText('Bitte prüfe die markierten Felder.');
    await expect(page.getByLabel('Anbieter *')).toBeFocused();
    await expect(page.getByLabel('Anbieter *')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Anbieter *')).toHaveAccessibleDescription(
      'Bitte gib den Anbieter ein.',
    );

    await page.getByLabel('Anbieter *').fill('A');
    await expect(page.getByLabel('Anbieter *')).toHaveAttribute('aria-invalid', 'false');
    await expect(page.getByLabel('Kategorie *')).toHaveAttribute('aria-invalid', 'true');
    expect(anfragen).toBe(0);
  });

  test.describe('Feldfehler erscheinen am Feld', () => {
    // Feldregeln aus der OpenAPI und was sich nicht lesen lässt, meldet schon das Formular.
    const UNLESBAR = 'Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.';
    const faelle = [
      ['abc', UNLESBAR],
      ['12.50', UNLESBAR],
      ['19,9999', 'Höchstens 2 Nachkommastellen.'],
      ['1,234', 'Nicht eindeutig. Meinst du 1.234,00?'],
      ['19 €', UNLESBAR],
      ['-5', 'Der Betrag muss größer als 0 sein.'],
      ['0', 'Der Betrag muss größer als 0 sein.'],
    ] as const;
    for (const [eingabe, text] of faelle) {
      test(`Betrag „${eingabe}“ meldet schon das Formular, ohne zu senden`, async ({ page }) => {
        await backendSimulieren(page, { angemeldet: true });
        let gesendet = false;
        page.on('request', (r) => {
          if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/vertraege') {
            gesendet = true;
          }
        });
        await page.goto('/vertraege/neu');
        await pflichtfelderFuellen(page);
        const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
        await betrag.fill(eingabe);
        await page.getByRole('button', { name: 'Vertrag speichern' }).click();
        await expect(page.getByRole('alert')).toHaveText('Bitte prüfe die markierten Felder.');
        await expect(betrag).toHaveAccessibleDescription(
          `${text} Spätere Preise trägst du unter „Preisverlauf“ ein.`,
        );
        await expect(betrag).toBeFocused();
        await expect(page).toHaveURL(/\/vertraege\/neu$/);
        expect(gesendet).toBe(false);
      });
    }

    test('beim Verlassen eines geänderten Felds, ohne Box', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
      await betrag.fill('0');
      await betrag.blur();
      await expect(betrag).toHaveAttribute('aria-invalid', 'true');
      await expect(betrag).toHaveAccessibleDescription(
        'Der Betrag muss größer als 0 sein. Spätere Preise trägst du unter „Preisverlauf“ ein.',
      );
      await expect(page.getByRole('alert')).toHaveCount(0);
      await betrag.fill('19,99');
      await expect(betrag).toHaveAttribute('aria-invalid', 'false');
    });

    // Regeln über mehrere Felder meldet nur das Backend.
    test('Laufzeitende vor Beginn', async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      await tab(page, 'Laufzeit');
      await page.getByLabel('Laufzeitende').fill('2025-01-01');
      await page.getByRole('button', { name: 'Vertrag speichern' }).click();

      await expect(page.getByLabel('Laufzeitende')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByLabel('Laufzeitende')).toHaveAccessibleDescription(
        'Das Laufzeitende liegt vor dem Vertragsbeginn.',
      );
    });
  });

  test('Serverfehler: Fehler-Toast, Eingaben bleiben, erneutes Speichern klappt', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);

    await page.route(
      '/api/vertraege',
      (route) =>
        route.request().method() === 'POST'
          ? problem(route, 500, 'INTERNER_FEHLER', 'Boom in English')
          : route.fallback(),
      { times: 1 },
    );
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    const fehler = toasts(page).getByRole('alert');
    await expect(fehler).toContainText('Der Vertrag konnte nicht gespeichert werden.');
    await expect(fehler).toContainText(
      'Es ist ein unerwarteter Fehler aufgetreten. Bitte versuche es erneut.',
    );
    await expect(page.locator('app-vertrag-formular app-hinweis-box')).toHaveCount(0);
    await expect(page.getByText('Boom in English')).toHaveCount(0);
    await expect(page.getByLabel('Anbieter *')).toHaveValue('Neuer Anbieter');

    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    await expect(page).toHaveURL(/\/vertraege$/);
  });

  test('Kategorien nicht ladbar: Hinweis und erneuter Versuch', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.route('/api/kategorien', (route) => route.abort(), { times: 1 });
    await page.goto('/vertraege/neu');

    await expect(page.getByRole('alert')).toHaveText(
      'Das Formular konnte nicht geladen werden. Der Server ist gerade nicht erreichbar.',
    );
    await expect(page.getByLabel('Anbieter *')).toHaveCount(0);
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.getByLabel('Kategorie *')).toBeVisible();
  });

  test('Währung: mit der des Haushalts vorbelegt, Einheit und Nachkommastellen folgen der Auswahl', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    const waehrung = page.getByLabel('Währung *');
    await expect(waehrung).toHaveValue('EUR');
    const betrag = page.getByLabel('Betrag ab Vertragsbeginn *');
    const einheit = page.locator('.feld').filter({ has: betrag }).locator('.einheit');
    await expect(einheit).toHaveText('€');
    await expect(betrag).toHaveAttribute('placeholder', '0,00');

    await waehrung.selectOption({ label: 'ISK – Isländische Krone' });
    await expect(einheit).toHaveText('ISK');
    await expect(betrag).toHaveAttribute('placeholder', '0');
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    // Der Betrag steht auch als erste Zeile im Tab Preisverlauf, mit demselben Fehler.
    await expect(
      page.getByText('Bitte ohne Nachkommastellen eingeben, z. B. 1.234.').first(),
    ).toBeVisible();

    await betrag.fill('12.500');
    const anfrage = await speichernUndAnfrageLesen(page);
    expect(anfrage).toMatchObject({
      waehrung: 'ISK',
      preise: [{ gueltigAb: '2026-01-01', betrag: '12500' }],
    });
  });

  test('Währung des Haushalts nicht ladbar: Hinweis und erneuter Versuch', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    // Erst nach dem Laden der Shell scheitern lassen: Sie liest den Haushalt für die Komponenten selbst.
    await page.goto('/vertraege');
    await expect(page.getByRole('link', { name: 'Neuer Vertrag' })).toBeVisible();
    await page.route('/api/haushalt', (route) => route.abort(), { times: 1 });
    await page.getByRole('link', { name: 'Neuer Vertrag' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Das Formular konnte nicht geladen werden. Der Server ist gerade nicht erreichbar.',
    );
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await tab(page, 'Kosten');
    await expect(page.getByLabel('Währung *')).toHaveValue('EUR');
  });

  test.describe('Vorschau des Kündigungstermins', () => {
    const zeile = (page: Page) =>
      page.getByRole('status').filter({ hasText: 'Nächster Kündigungstermin:' });
    const VORSCHAU = '**/api/vertraege/vorschau';

    test.beforeEach(async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
    });

    test('startet ohne Termin und folgt den Eingaben', async ({ page }) => {
      await page.goto('/vertraege/neu');
      await tab(page, 'Laufzeit');
      await expect(zeile(page)).toContainText('Kein Termin bekannt');
      await page.getByLabel('Laufzeitende').fill('2027-12-31');
      await expect(zeile(page)).toContainText('Kündbar bis 31.12.2027');
      await page
        .getByLabel('Verlängerung')
        .selectOption({ label: 'Keine – Vertrag endet zum Laufzeitende' });
      await expect(zeile(page)).toContainText('Endet am 31.12.2027. Verlängert sich nicht');
    });

    test('fragt je Pause einmal und nicht bei Feldern ohne Einfluss', async ({ page }) => {
      await page.goto('/vertraege/neu');
      await tab(page, 'Laufzeit');
      await expect(zeile(page)).toContainText('Kein Termin bekannt');
      let anfragen = 0;
      page.on('request', (r) => {
        anfragen += new URL(r.url()).pathname.endsWith('/vorschau') ? 1 : 0;
      });
      await tab(page, 'Allgemein');
      await page.getByLabel('Anbieter *').pressSequentially('Tippt lange', { delay: 10 });
      await tab(page, 'Laufzeit');
      await page.getByLabel('Laufzeitende').fill('2027-12-31');
      await page.getByLabel('Laufzeitende').fill('2028-12-31');
      await expect(zeile(page)).toContainText('31.12.2028');
      expect(anfragen).toBe(1);
    });

    test('„Nicht kündbar“ blendet die Zeile aus', async ({ page }) => {
      await page.goto('/vertraege/neu');
      await tab(page, 'Laufzeit');
      await expect(zeile(page)).toBeVisible();
      await page.getByLabel('Nicht kündbar').check();
      await expect(zeile(page)).toHaveCount(0);
      await page.getByLabel('Nicht kündbar').uncheck();
      await expect(zeile(page)).toContainText('Kein Termin bekannt');
    });

    for (const [name, status, code] of [
      ['400', 400, 'VALIDIERUNG'],
      ['500', 500, 'INTERNER_FEHLER'],
    ] as const) {
      test(`${name}: „–“ ohne Fehlerbox, Speichern bleibt möglich`, async ({ page }) => {
        await page.route(VORSCHAU, (route) =>
          problem(route, status, code, undefined, code === 'VALIDIERUNG' ? [] : undefined),
        );
        await page.goto('/vertraege/neu');
        await tab(page, 'Laufzeit');
        await expect(zeile(page)).toHaveText(/Nächster Kündigungstermin:\s*–/);
        await expect(page.getByRole('alert')).toHaveCount(0);
        await pflichtfelderFuellen(page);
        await speichernUndAnfrageLesen(page);
        await expect(page).toHaveURL(/\/vertraege$/);
      });
    }

    test('400 mit felder: Fehler am Feld, sobald man es verlässt, ohne Fehlerbox', async ({
      page,
    }) => {
      await page.route(VORSCHAU, async (route) => {
        const anfrage: VertragVorschauAnfrage = route.request().postDataJSON();
        if (anfrage.laufzeitende !== '2020-12-31') {
          return route.fallback();
        }
        return problem(route, 400, 'VALIDIERUNG', undefined, [
          { feld: 'laufzeitende', code: 'LaufzeitendeNachBeginn', parameter: {} },
        ]);
      });
      await page.goto('/vertraege/neu');
      await pflichtfelderFuellen(page);
      await tab(page, 'Laufzeit');
      const ende = page.getByLabel('Laufzeitende');
      const text = 'Das Laufzeitende liegt vor dem Vertragsbeginn.';
      const antwort = page.waitForResponse(
        (r) => r.url().endsWith('/vorschau') && r.status() === 400,
      );
      await ende.fill('2020-12-31');
      await antwort;
      await expect(ende).toHaveAccessibleDescription('');
      await ende.blur();
      await expect(ende).toHaveAccessibleDescription(text);
      await expect(ende).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(zeile(page)).toHaveText(/Nächster Kündigungstermin:\s*–/);

      await ende.fill('2027-12-31');
      await expect(ende).not.toHaveAttribute('aria-invalid', 'true');
      await expect(zeile(page)).toContainText('Kündbar bis 31.12.2027');
    });

    test('401: neu anmelden im Dialog wie bei jeder anderen Anfrage, die Eingaben bleiben', async ({
      page,
    }) => {
      await page.goto('/vertraege/neu');
      await tab(page, 'Laufzeit');
      await expect(zeile(page)).toBeVisible();
      await page.route(VORSCHAU, (route) => problem(route, 401, 'NICHT_ANGEMELDET'));
      await page.getByLabel('Laufzeitende').fill('2027-12-31');
      await expect(
        page.getByRole('alertdialog', { name: 'Deine Sitzung ist abgelaufen' }),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/vertraege\/neu$/);
      await expect(page.getByLabel('Laufzeitende')).toHaveValue('2027-12-31');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });

  test('Hilfetexte statt Platzhaltern: Bezeichnung und „Gilt ab“ ohne Vertragsbeginn (#293)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    const bezeichnung = page.getByLabel('Bezeichnung');
    await expect(bezeichnung).not.toHaveAttribute('placeholder');
    await expect(bezeichnung).toHaveAccessibleDescription(
      'Leer lassen, dann steht der Anbieter in der Liste.',
    );
    await tab(page, 'Preisverlauf');
    const giltAb = page.locator('.preis.erster').getByLabel('Gilt ab');
    await expect(giltAb).toHaveValue('');
    await expect(giltAb).not.toHaveAttribute('placeholder');
    await expect(giltAb).toHaveAccessibleDescription(
      'Gilt ab Vertragsbeginn. Trag ihn unter „Kosten“ ein.',
    );
  });

  test('ab 901 px klebt die Fußleiste unten, auch in langen Tabs (#293)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await tab(page, 'Preisverlauf');
    await page.getByRole('switch', { name: /Preis steigt regelmäßig/ }).click();
    const speichern = page.getByRole('button', { name: 'Vertrag speichern' });
    // Ohne Scrollen sichtbar, obwohl das Formular länger ist als das Fenster.
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(800);
    await expect(speichern).toBeInViewport();
    expect(Math.round((await speichern.boundingBox())!.y)).toBeGreaterThan(700);
    await expect(page.getByRole('button', { name: 'Sichern' })).toBeHidden();
  });

  test('Preise: zuerst der Betrag ab Vertragsbeginn, jeder weitere mit Datum', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    await tab(page, 'Preisverlauf');
    const erste = page.locator('.preis.erster');
    await expect(erste.getByLabel('Gilt ab')).toHaveValue('01.01.2026');
    await expect(erste.getByLabel('Gilt ab')).toHaveAccessibleDescription(
      'Vertragsbeginn, änderbar unter „Kosten“.',
    );
    await expect(erste.getByRole('button', { name: /entfernen/ })).toHaveCount(0);
    await expect(erste.getByLabel('Betrag *')).toHaveValue('19,99');
    await erste.getByLabel('Betrag *').fill('9,99');
    await page.getByRole('button', { name: 'Preis hinzufügen' }).click();
    const zeile = page.locator('.preis:not(.erster)');
    await zeile.getByLabel('Gilt ab *').fill('2026-07-01');
    await zeile.getByLabel('Betrag *').fill('19,99');
    await expect(zeile.getByLabel('Gilt ab *')).toHaveValue('2026-07-01');
    await tab(page, 'Kosten');
    await expect(page.getByLabel('Betrag ab Vertragsbeginn *')).toHaveValue('9,99');
    await expect(page.getByText(/Aktuell: 19,99\s€ seit 01\.07\.2026/)).toBeVisible();
    expect((await speichernUndAnfrageLesen(page)).preise).toEqual([
      { gueltigAb: '2026-01-01', betrag: '9.99' },
      { gueltigAb: '2026-07-01', betrag: '19.99' },
    ]);
  });

  test('Preise: die Felder der ersten Zeile stehen bündig über denen der übrigen, auch mit Fehler', async ({
    page,
  }) => {
    // Erst ab etwa 1440 px passt eine vierte Spalte von 180 px in die Zeile.
    await page.setViewportSize({ width: 1440, height: 900 });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    await tab(page, 'Preisverlauf');
    await page.getByRole('button', { name: 'Preis hinzufügen' }).click();
    const spalten = async () =>
      Promise.all(
        [
          page.locator('.preis.erster').getByLabel('Gilt ab'),
          page.locator('.preis:not(.erster)').getByLabel('Gilt ab *'),
          page.locator('.preis.erster').getByLabel('Betrag *'),
          page.locator('.preis:not(.erster)').getByLabel('Betrag *'),
        ].map(async (feld) => {
          const { x, width } = (await feld.boundingBox())!;
          return [Math.round(x), Math.round(width)];
        }),
      );
    const pruefen = async () => {
      const [erstesDatum, datum, ersterBetrag, betrag] = await spalten();
      expect(erstesDatum).toEqual(datum);
      expect(ersterBetrag).toEqual(betrag);
    };
    // Der Hinweis unter der ersten Zeile geht über die ganze Breite.
    await pruefen();
    // Ein Fehler ebenso, hier in der zweiten Zeile.
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    await expect(page.locator('.preis:not(.erster) .feldfehler')).toBeVisible();
    await pruefen();
  });

  test('Preissteigerung seit Jahren: Termin vorbelegt, Stufen erst beim Speichern, danach automatisch', async ({
    page,
  }) => {
    const jahr = new Date().getFullYear();
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    await page.getByLabel('Betrag ab Vertragsbeginn *').fill('100');
    await page.getByLabel('Vertragsbeginn *', { exact: true }).fill(`${jahr - 5}-01-01`);
    await tab(page, 'Preisverlauf');
    await page.getByRole('switch', { name: 'Preis steigt regelmäßig' }).check();
    const termin = page.getByLabel('Erste Erhöhung am *');
    await expect(termin).toHaveValue(`${jahr - 4}-01-01`);
    await expect(termin).toHaveAccessibleDescription('Danach im gewählten Rhythmus.');
    await page.getByLabel('Erhöhung um *').fill('2');

    // Die Stufen legt erst das Speichern an: ein Hinweis, die aktuelle als feste Zeile, keine Infobox.
    const hinweis = `Beim Speichern werden 5 automatische Preise angelegt (${jahr - 4}–${jahr})`;
    await expect(page.locator('.neu-hinweis')).toHaveText(hinweis);
    const fest = page.locator('.preis-vorschau');
    await expect(fest.getByLabel(/^Gilt ab/)).toHaveValue(`01.01.${jahr}`);
    await expect(fest.getByLabel(/^Gilt ab/)).toHaveAccessibleDescription(hinweis);
    await expect(fest.locator('.etikett')).toHaveText(['aktuell', 'automatisch']);
    await expect(fest.getByLabel('Betrag', { exact: true })).toHaveValue('110,40');
    await expect(fest.getByLabel('Betrag', { exact: true })).not.toBeEditable();
    await expect(fest.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Preisverlauf' })).toHaveCount(0);
    await expect(page.locator('.preis:not(.erster)')).toHaveCount(0);

    const anfrage = await speichernUndAnfrageLesen(page);
    expect(anfrage.preise).toEqual([{ gueltigAb: `${jahr - 5}-01-01`, betrag: '100' }]);
    expect(anfrage.preissteigerung).toMatchObject({ naechsteAm: `${jahr - 4}-01-01` });

    await expect(page).toHaveURL(/\/vertraege$/);
    await page.goto('/vertraege/neu-1?tab=preise');
    const gruppe = page.getByRole('button', { name: `5 automatische Preise, ${jahr - 4}–${jahr}` });
    await expect(gruppe).toHaveAttribute('aria-expanded', 'false');
    await gruppe.click();
    await expect(page.locator('app-vertrag-preise .gruppe li').first()).toHaveText(
      `ab 01.01.${jahr - 4}: 102,00 € · automatisch`,
    );
  });

  test('Anteil: Statuszeile aus der Vorschau, Anfrage mit Zahl, Feldfehler am Feld', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await pflichtfelderFuellen(page);
    const anteil = page.getByLabel('Mein Anteil');
    await anteil.fill('50');
    await expect(page.getByRole('status').filter({ hasText: 'Dein Anteil' })).toHaveText(
      /Dein Anteil:\s*50\s% von 19,99\s€ = 10,00\s€ monatlich/,
    );
    await anteil.fill('abc');
    await page.getByRole('button', { name: 'Vertrag speichern' }).click();
    await expect(anteil).toBeFocused();
    await expect(anteil).toHaveAccessibleDescription(
      /^Bitte eine Zahl von 1 bis 100 mit höchstens einer Nachkommastelle\./,
    );
    await anteil.fill('33,3');
    expect((await speichernUndAnfrageLesen(page)).anteilProzent).toBe('33.3');
  });

  test.describe('Tabs und Zusammenfassung', () => {
    test.beforeEach(async ({ page }) => {
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
    });

    test('nennt, wo die Pflichtfelder stehen; Pfeiltasten wechseln den Tab', async ({ page }) => {
      await expect(
        page.getByText('Pflichtfelder (*) findest du unter „Allgemein“ und „Kosten“.'),
      ).toBeVisible();
      const tabs = page.getByRole('tablist', { name: 'Bereiche des Vertrags' }).getByRole('tab');
      await expect(tabs).toHaveText(['Allgemein', 'Kosten', 'Preisverlauf', 'Laufzeit']);
      await expect(page.getByLabel('Betrag ab Vertragsbeginn *')).toBeHidden();

      await tabs.first().focus();
      await page.keyboard.press('ArrowRight');
      await expect(tabs.nth(1)).toBeFocused();
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByLabel('Betrag ab Vertragsbeginn *')).toBeVisible();
      await expect(page.getByLabel('Anbieter *')).toBeHidden();
    });

    test('zählt Fehler je Tab und springt zum ersten Tab mit Fehler', async ({ page }) => {
      await tab(page, 'Laufzeit');
      await page.getByRole('button', { name: 'Vertrag speichern' }).click();
      await expect(page.getByRole('tab', { name: /^Allgemein.*2 Fehler$/ })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(page.getByRole('tab', { name: /^Kosten.*3 Fehler$/ })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Laufzeit', exact: true })).toBeVisible();
      await expect(page.getByLabel('Anbieter *')).toBeFocused();

      await page.getByLabel('Anbieter *').fill('A');
      await page.getByLabel('Kategorie *').selectOption({ label: 'Versicherung' });
      await expect(page.getByRole('tab', { name: 'Allgemein', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Vertrag speichern' }).click();
      await expect(page.getByRole('tab', { name: /^Kosten.*3 Fehler$/ })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(page.getByLabel('Betrag ab Vertragsbeginn *')).toBeFocused();
    });

    test('die Zusammenfassung folgt den Eingaben', async ({ page }) => {
      const zusammenfassung = page.getByRole('complementary', { name: 'Zusammenfassung' });
      await expect(zusammenfassung).toContainText('Neuer Vertrag');
      await expect(zusammenfassung).toContainText('Noch keine Angaben');
      await expect(zusammenfassung).toContainText('BetragNoch offen');
      await expect(zusammenfassung).toContainText('VertragsbeginnNoch offen');

      await pflichtfelderFuellen(page, 'Musterversicherung AG');
      await expect(zusammenfassung).toContainText('Musterversicherung AG');
      await expect(zusammenfassung).toContainText('Versicherung');
      await expect(zusammenfassung).toContainText('Betrag19,99 € monatlich');
      await expect(zusammenfassung).toContainText('Pro Monat19,99 €');
      await expect(zusammenfassung).toContainText('Vertragsbeginn01.01.2026');
      await expect(zusammenfassung).not.toContainText('Nächste Abbuchung');
      await expect(zusammenfassung).toContainText('KündigungKein Termin bekannt');
      await expect(zusammenfassung).toContainText('Nächste PreisänderungKeine bekannt');
      await expect(zusammenfassung).toContainText('EinmalkostenKeine');

      await page.getByLabel('Mein Anteil').fill('50');
      await expect(zusammenfassung).toContainText('Pro Monat19,99 €, dein Anteil 10,00 €');
      await page.getByRole('button', { name: 'Einmalkosten hinzufügen' }).click();
      await expect(zusammenfassung).toContainText('EinmalkostenNoch offen');
      await page.getByLabel('Wofür *').fill('Anschluss');
      await page.locator('app-vertrag-einmalkosten-zeilen').getByLabel('Betrag *').fill('49,90');
      await page.getByLabel('Fällig am *').fill('2027-01-15');
      await expect(zusammenfassung).toContainText('Einmalkosten49,90 €');
      await tab(page, 'Preisverlauf');
      await page.getByRole('switch', { name: 'Preis steigt regelmäßig' }).check();
      await page.getByLabel('Erhöhung um *').fill('10');
      await page.getByLabel('Erste Erhöhung am *').fill('2027-06-01');
      await expect(zusammenfassung).toContainText(
        'Nächste Preisänderungab 01.06.2027: 21,99 € (Prognose)',
      );

      const formular = (await page.locator('form').boundingBox())!;
      expect((await zusammenfassung.boundingBox())!.x).toBeGreaterThan(formular.x + formular.width);
    });

    test(
      'auf dem Handy (390 px) gleich breite Segmente in einer Zeile, auch mit Fehlern',
      { tag: '@mobil' },
      async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const tabs = page.getByRole('tablist', { name: 'Bereiche des Vertrags' });
        await expect(tabs.getByRole('tab')).toHaveText([
          'Allgemein',
          'Kosten',
          'Preisverlauf',
          'Laufzeit',
        ]);
        await tabsEinzeilig(tabs);
        const breiten = await tabs
          .getByRole('tab')
          .evaluateAll((t) => t.map((e) => Math.round(e.getBoundingClientRect().width)));
        expect(new Set(breiten).size).toBe(1);

        // Fehler zeigen die Zahl als Abzeichen oben rechts im Segment; die Anzahl steht auch im Namen.
        await tab(page, 'Preisverlauf');
        await page.getByRole('switch', { name: 'Preis steigt regelmäßig' }).check();
        await page.getByRole('button', { name: 'Sichern' }).click();
        const preisverlauf = tabs.getByRole('tab', { name: /^Preisverlauf.*2 Fehler$/ });
        await expect(preisverlauf).toBeVisible();
        await expect(tabs.getByRole('tab', { name: /^Kosten.*3 Fehler$/ })).toBeVisible();
        await expect(preisverlauf.locator('.zaehler')).toHaveText('2');
        // Das Abzeichen liegt ganz im Segment.
        const segment = (await preisverlauf.boundingBox())!;
        const abzeichen = (await preisverlauf.locator('.zaehler').boundingBox())!;
        expect(abzeichen.x + abzeichen.width).toBeLessThanOrEqual(segment.x + segment.width);
        expect(abzeichen.y).toBeGreaterThanOrEqual(segment.y);
        await tabsEinzeilig(tabs);
      },
    );

    test('bis 900 px ohne Zusammenfassung', { tag: '@mobil' }, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByLabel('Anbieter *')).toBeVisible();
      await expect(page.getByRole('complementary', { name: 'Zusammenfassung' })).toBeHidden();
    });
  });

  test('ohne gebuchte Komponente führt die Route zur Startseite', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, komponenten: ['PORTFOLIO'] });
    await page.goto('/vertraege/neu');
    await expect(page).toHaveURL(/\/start$/);
  });

  test(
    'passt auf ein schmales Display ohne seitliches Scrollen',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await backendSimulieren(page, { angemeldet: true });
      await page.goto('/vertraege/neu');
      await expect(page.getByLabel('Anbieter *')).toBeVisible();
      const breite = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(breite).toBeLessThanOrEqual(320);
    },
  );
});
