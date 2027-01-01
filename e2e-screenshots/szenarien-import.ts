import { Page } from '@playwright/test';
import { problem } from '../e2e/antwort';
import { BEISPIEL_BANKKONTEN, toasts } from '../e2e/backend-mock';
import type { KontoimportVorschauAntwort } from '../src/app/core/api/api';
import {
  VERGLEICH,
  DUBLETTEN,
  VORSCHAU,
  VORSCHAU_DUBLETTEN,
  VORSCHAU_KLEIN,
  VORSCHAU_NICHTS_NEU,
  VORSCHAU_NUR_ERGAENZEN,
  VORSCHAU_UNLESBAR,
} from '../src/app/features/finanzen/import/pruefen/vorschau-testdaten';
import type { SimuliertesKonto } from '../e2e/finanzen-mock';
import type { Szenario } from './szenarien';

// „Kontoauszüge importieren“, Schritt 1 (#352), wie die Artboards FinanzenImport, ImportHochladen, ImportZuGross,
// ImportUploadFehler, ImportOffen und ImportCsvFalschesKonto; die Seite des Imports (#353) wie ImportLesen,
// ImportLesenFehler, ImportLesenDauert und KontoOffenerImport; „Import prüfen“ (#354, #355) wie ImportPruefen*.

const SCHRITT_1 = '/finanzen/importieren?konto=giro';

const datei = (name: string, groesse: number) => ({
  name,
  mimeType: 'application/octet-stream',
  buffer: Buffer.alloc(groesse, 1),
});

/** Die Auswahl wie im Canvas: ein Auszug als PDF, die Umsätze als CSV und eine Datei, die übersprungen wird. */
async function dateienWaehlen(page: Page, listeOeffnen = true) {
  await page
    .locator('#import-dateien')
    .setInputFiles([
      datei('Kontoauszug_2026-11.pdf', 184 * 1024),
      datei('umsaetze_november.csv', 15 * 1024),
      datei('Zinsbescheinigung.docx', 22 * 1024),
    ]);
  if (listeOeffnen) {
    await page.getByRole('button', { name: 'Dateien anzeigen' }).click();
  }
}

/** „Weiter zur Vorschau“ ab 901 px, bis 900 px „Weiter“ in der Leiste. */
async function weiter(page: Page) {
  await page
    .getByRole('button', { name: /^(Weiter zur Vorschau|Weiter)$/ })
    .filter({ visible: true })
    .first()
    .click();
}

const mitImport = (offen: Partial<SimuliertesKonto>) =>
  BEISPIEL_BANKKONTEN.map((k) => (k.id === 'giro' ? { ...k, ...offen } : k));

/** Ein Import mit 50 Auszügen, davon {@code gelesen} gelesen, der beim Abrufen nicht weiterkommt (ImportLesen). */
const liest = (zustand: 'LESEN' | 'FEHLGESCHLAGEN' | 'PRUEFEN', gelesen = 12) =>
  mitImport({
    offenerImport: { id: 'offen', zustand },
    importFortschritt: 0,
    importDateien: Array.from({ length: 50 }, (_, i) => ({
      id: `d${i}`,
      name: `Kontoauszug_${2023 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}.pdf`,
      groesse: 180 * 1024,
      format: 'PDF' as const,
      ergebnis: i < gelesen ? ('GELESEN' as const) : null,
    })),
  });

/** Ein gelesener Import mit der Vorschau {@code vorschau} (Artboards ImportPruefen*). */
const pruefen = (vorschau: KontoimportVorschauAntwort, mehr: Partial<SimuliertesKonto> = {}) =>
  mitImport({
    offenerImport: { id: 'offen', zustand: 'PRUEFEN' },
    importDateien: [],
    importVorschau: structuredClone({ ...vorschau, id: 'offen' }),
    importDubletten: DUBLETTEN,
    ...mehr,
  });

/** „1.210 Buchungen importieren“ ab 901 px, bis 900 px „Importieren“ in der Leiste. */
async function importieren(page: Page) {
  await page
    .getByRole('button', { name: /^(.* importieren|Importieren)$/ })
    .filter({ visible: true })
    .first()
    .click();
}

export const IMPORT_SZENARIEN: Record<string, Szenario> = {
  import: {
    beschreibung: 'Schritt 1 mit Konto und drei Dateien, eine übersprungen (FinanzenImport)',
    pfad: SCHRITT_1,
    schritte: (page) => dateienWaehlen(page),
  },
  'import-leer': {
    beschreibung: 'Schritt 1 aus der Finanzübersicht: noch kein Konto, keine Datei',
    pfad: '/finanzen/importieren',
  },
  'import-fehler': {
    beschreibung: 'Schritt 1 abgeschickt ohne Konto und Datei: Fehler an den Feldern',
    pfad: '/finanzen/importieren',
    schritte: async (page) => {
      await weiter(page);
      await page.getByText('Bitte wähle ein Konto.').waitFor();
    },
  },
  'import-hochladen': {
    beschreibung:
      'Dateien werden hochgeladen: Feld gesperrt, Fortschritt im Knopf (ImportHochladen)',
    pfad: SCHRITT_1,
    schritte: async (page) => {
      await dateienWaehlen(page);
      // Die zweite Datei hängt: So bleibt der Fortschritt stehen.
      let erste = true;
      await page.route(/\/api\/finanzen\/importe\/[^/]+\/dateien$/, (route) => {
        if (erste) {
          erste = false;
          return route.fallback();
        }
        return new Promise(() => undefined);
      });
      await weiter(page);
      await page.getByText('1 von 2 hochgeladen …').first().waitFor({ state: 'attached' });
    },
  },
  'import-zu-gross': {
    beschreibung: 'Zusammen über 100 MB: Fehler-Toast, die Auswahl bleibt (ImportZuGross)',
    pfad: SCHRITT_1,
    schritte: async (page) => {
      await dateienWaehlen(page, false);
      await page.route(/\/api\/finanzen\/importe\/[^/]+\/dateien$/, (route) =>
        problem(route, 413, 'IMPORT_ZU_GROSS', 'Import is too large.'),
      );
      await weiter(page);
      await toasts(page)
        .getByText(/größer als 100 MB/)
        .waitFor();
    },
  },
  'import-haushalt-zu-gross': {
    beschreibung:
      'Offene Importe des Haushalts zusammen über 500 MB: Fehler-Toast, die Auswahl bleibt (ImportHaushaltZuGross)',
    pfad: SCHRITT_1,
    schritte: async (page) => {
      await dateienWaehlen(page, false);
      await page.route(/\/api\/finanzen\/importe\/[^/]+\/dateien$/, (route) =>
        problem(
          route,
          413,
          'DATEIEN_IM_HAUSHALT_ZU_GROSS',
          'Open imports of the household are too large.',
        ),
      );
      await weiter(page);
      await toasts(page)
        .getByText(/größer als 500 MB/)
        .waitFor();
    },
  },
  'import-upload-fehler': {
    beschreibung: 'Server nicht erreichbar beim Hochladen: Fehler-Toast (ImportUploadFehler)',
    pfad: SCHRITT_1,
    schritte: async (page) => {
      await dateienWaehlen(page, false);
      await page.route(/\/api\/finanzen\/importe\/[^/]+\/dateien$/, (route) =>
        route.fulfill({ status: 503, body: '' }),
      );
      await weiter(page);
      await toasts(page)
        .getByText(/Deine Auswahl bleibt erhalten/)
        .waitFor();
    },
  },
  'import-offen': {
    beschreibung:
      'Konto mit offenem Import, der auf die Bestätigung wartet: Hinweis statt Feld (ImportOffen)',
    pfad: SCHRITT_1,
    backend: {
      angemeldet: true,
      bankkonten: mitImport({ offenerImport: { id: 'offen', zustand: 'PRUEFEN' } }),
    },
  },
  'import-falsches-konto': {
    beschreibung:
      'Eine Datei gehört laut IBAN zu einem anderen Konto: Box oben (ImportCsvFalschesKonto)',
    pfad: SCHRITT_1,
    backend: {
      angemeldet: true,
      bankkonten: mitImport({
        offenerImport: { id: 'offen', zustand: 'HOCHLADEN' },
        importDateien: [
          {
            id: 'f',
            name: 'umsaetze_tagesgeld.csv',
            groesse: 15 * 1024,
            format: 'CSV',
            ergebnis: 'ANDERES_KONTO',
          },
          {
            id: 'g',
            name: 'Kontoauszug_2026-11.pdf',
            groesse: 184 * 1024,
            format: 'PDF',
            ergebnis: null,
          },
        ],
      }),
    },
  },
  'import-bank-nicht-lesbar': {
    beschreibung: 'Konto einer Bank, deren Auszüge wir nicht lesen: Hinweis auf den Support',
    pfad: '/finanzen/importieren?konto=haushalt',
  },
  'import-verwerfen': {
    beschreibung: 'Rückfrage „Import verwerfen?“ nach „Abbrechen“ mit Dateien',
    pfad: SCHRITT_1,
    schritte: async (page) => {
      await dateienWaehlen(page, false);
      await page.getByRole('button', { name: 'Abbrechen' }).filter({ visible: true }).click();
      await page.getByRole('dialog', { name: 'Import verwerfen?' }).waitFor();
    },
  },
  'import-lesen': {
    beschreibung: 'Import wird gelesen: Konto, Balken und „12 von 50 Dateien“ (ImportLesen)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: liest('LESEN') },
    schritte: async (page) => {
      await page.getByText('12 von 50 Dateien', { exact: true }).waitFor();
    },
  },
  'import-lesen-abbrechen': {
    beschreibung: 'Rückfrage „Import verwerfen?“ nach „Import abbrechen“ während des Lesens',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: liest('LESEN') },
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Import abbrechen' }).click();
      await page.getByRole('dialog', { name: 'Import verwerfen?' }).waitFor();
    },
  },
  'import-lesen-fehler': {
    beschreibung: 'Lesen fehlgeschlagen: Fehler mit „Erneut versuchen“ (ImportLesenFehler)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: liest('FEHLGESCHLAGEN') },
  },
  'import-lesen-dauert': {
    beschreibung: 'Nach 10 Minuten noch nicht gelesen: keine Abfrage mehr (ImportLesenDauert)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: liest('LESEN') },
    schritte: async (page) => {
      await page.clock.install();
      await page.reload();
      await page.getByText('12 von 50 Dateien', { exact: true }).waitFor();
      await page.clock.runFor('10:00');
      await page.getByText('Das Lesen dauert länger als erwartet.').waitFor();
    },
  },
  'import-pruefen': {
    beschreibung: 'Import prüfen: ausgelassene Dateien, Ergänztes, Jahre (ImportPruefen)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU) },
    ganzeSeite: true,
  },
  'import-pruefen-dubletten': {
    beschreibung:
      'Import prüfen: Dubletten je Datei, eine einzeln gewählt, eine Datei nur aus Dubletten (ImportPruefenDubletten)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU_DUBLETTEN) },
    ganzeSeite: true,
    schritte: async (page) => {
      await page.getByText('Supermarkt Musterstadt', { exact: true }).waitFor();
    },
  },
  'import-pruefen-nichts-neu': {
    beschreibung:
      'Import prüfen: keine neuen Buchungen, kein Import-Knopf (ImportPruefenNichtsNeu)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU_NICHTS_NEU) },
    ganzeSeite: true,
  },
  'import-pruefen-nur-ergaenzen': {
    beschreibung:
      'Import prüfen: keine neuen Buchungen, „5 Buchungen ergänzen“ (ImportPruefenNurErgaenzen)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU_NUR_ERGAENZEN) },
    ganzeSeite: true,
  },
  'import-pruefen-info-kontostand': {
    beschreibung:
      'Import prüfen: Info-Knopf an „Kontostand danach“ nennt die Buchungen von Hand (PR-10)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU) },
    schritte: async (page) => {
      await page.getByRole('button', { name: /Kontostand danach/ }).click();
      await page.getByText('Laut Auszug', { exact: false }).waitFor();
    },
  },
  'import-pruefen-klein': {
    beschreibung:
      'Import prüfen: eine CSV ohne Saldo fragt nach dem Kontostand (ImportPruefenKlein)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU_KLEIN) },
    ganzeSeite: true,
  },
  'import-pruefen-fehlt': {
    beschreibung: 'Import prüfen: „Importieren“ ohne Kontostand zeigt den Fehler am Feld',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU_KLEIN) },
    schritte: async (page) => {
      await importieren(page);
      await page.getByText('Bitte gib den Kontostand ein, z. B. 1.250,00.').waitFor();
    },
  },
  'import-pruefen-kontrolle': {
    beschreibung:
      'Import prüfen: Kontostand vergleichen, Lücke vor der neuen Datei (ImportPruefenKontrolle)',
    pfad: '/finanzen/importe/offen',
    backend: {
      angemeldet: true,
      bankkonten: pruefen({ ...VORSCHAU_KLEIN, kontostand: VERGLEICH, ergaenzt: [] }),
    },
    ganzeSeite: true,
  },
  'import-pruefen-unlesbar': {
    beschreibung: 'Import prüfen: keine Datei lesbar, nur „Zurück“ (ImportPruefenUnlesbar)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU_UNLESBAR) },
  },
  'import-pruefen-veraltet': {
    beschreibung: 'Import prüfen: Konto inzwischen geändert, neue Vorschau mit Info-Box (PR-12)',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU, { importVeraltet: true }) },
    schritte: async (page) => {
      await importieren(page);
      await page.getByText('Dein Konto hat sich inzwischen geändert.', { exact: false }).waitFor();
    },
  },
  'import-pruefen-serverfehler': {
    beschreibung: 'Import prüfen: Server nicht erreichbar beim Import, Toast, Vorschau bleibt',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU) },
    schritte: async (page) => {
      await page.getByRole('heading', { name: 'Gelesene Dateien' }).waitFor();
      await page.route(/\/uebernahme$/, (route) => route.abort());
      await importieren(page);
      await toasts(page).getByText('Deine Buchungen konnten nicht importiert werden.').waitFor();
    },
  },
  'import-pruefen-ladefehler': {
    beschreibung: 'Import prüfen: Vorschau lässt sich nicht laden, „Erneut versuchen“',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: pruefen(VORSCHAU) },
    schritte: async (page) => {
      await page.route(/\/vorschau$/, (route) =>
        problem(route, 500, 'INTERNER_FEHLER', 'Internal error.'),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).waitFor();
    },
  },
  'import-ladefehler': {
    beschreibung: 'Der Import lässt sich nicht laden: Fehler mit „Erneut versuchen“',
    pfad: '/finanzen/importe/offen',
    backend: { angemeldet: true, bankkonten: liest('LESEN') },
    schritte: async (page) => {
      await page.route(/\/api\/finanzen\/importe\/offen$/, (route) =>
        problem(route, 500, 'INTERNER_FEHLER', 'Internal error.'),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).waitFor();
    },
  },
  'konto-import-liest': {
    beschreibung: 'Konto, dessen Import gelesen wird: Hinweis „Fortschritt ansehen“',
    pfad: '/finanzen/konten/giro',
    backend: { angemeldet: true, bankkonten: liest('LESEN') },
  },
  'konto-import-fehlgeschlagen': {
    beschreibung: 'Konto, dessen Import nicht fertig wurde: Hinweis „Weiter“',
    pfad: '/finanzen/konten/giro',
    backend: { angemeldet: true, bankkonten: liest('FEHLGESCHLAGEN') },
  },
  'konto-offener-import': {
    beschreibung: 'Konto mit offenem Import: Hinweis „Weiter prüfen“ (KontoOffenerImport)',
    pfad: '/finanzen/konten/giro',
    backend: {
      angemeldet: true,
      bankkonten: mitImport({ offenerImport: { id: 'offen', zustand: 'PRUEFEN' } }),
    },
  },
  'konto-menue-import': {
    beschreibung: 'Konto bis 900 px: „…“ im Kopf mit „Kontoauszüge importieren“ zuerst',
    pfad: '/finanzen/konten/giro',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) <= 900) {
        await page.getByRole('button', { name: /^Weitere Aktionen/ }).click();
        await page.getByRole('menuitem', { name: 'Kontoauszüge importieren' }).waitFor();
      }
    },
  },
};
