import { Page } from '@playwright/test';
import { problem } from '../e2e/antwort';
import { BEISPIEL_BANKKONTEN, toasts } from '../e2e/backend-mock';
import { SimuliertesKonto } from '../e2e/finanzen-mock';
import { UEBERNOMMENE_IMPORTE, UebernommenerImport } from '../e2e/import-mock';
import type { Szenario } from './szenarien';

// „Importe“ in „Konto bearbeiten“ (#357), wie die Artboards KontoBearbeiten, KontoBearbeitenImport und
// KontoBearbeitenImporte.

const KONTO_BEARBEITEN = '/finanzen/konten/haushalt/bearbeiten';

/** Die zwei Importe des Haushaltskontos in KontoBearbeiten und KontoBearbeitenImport, der neueste mit Rückfrage. */
export const ZWEI_IMPORTE: UebernommenerImport[] = [
  {
    id: 'dezember',
    uebernommenAm: '2026-12-20T12:00:00Z',
    dateiname: 'auszug_dezember.pdf',
    dateien: 1,
    buchungen: 7,
    von: '2026-12-01',
    bis: '2026-12-18',
    loeschvorschau: {
      geloeschteBuchungen: 5,
      wiederhergestellteBuchungen: 2,
      kontostandVorher: { wert: '2480.50', waehrung: 'EUR' },
      kontostandNachher: { wert: '3780.65', waehrung: 'EUR' },
      kategorienVonHand: 3,
    },
  },
  {
    id: 'anfang',
    uebernommenAm: '2026-12-01T12:00:00Z',
    dateiname: null,
    dateien: 47,
    buchungen: 1205,
    von: '2022-11-01',
    bis: '2026-11-30',
  },
];

/** Der eine Import der Rücklagen in KontoBearbeitenPrivat. */
export const IMPORT_RUECKLAGEN: UebernommenerImport[] = [
  {
    id: 'ruecklagen',
    uebernommenAm: '2026-12-18T12:00:00Z',
    dateiname: 'umsaetze_dezember.csv',
    dateien: 1,
    buchungen: 6,
    von: '2026-12-01',
    bis: '2026-12-18',
  },
];

/** Das Haushaltskonto mit Buchungen, gesperrter Währung und IBAN und diesen Importen. */
function haushaltskontoMit(importe: UebernommenerImport[]): SimuliertesKonto[] {
  return BEISPIEL_BANKKONTEN.map((konto) =>
    konto.id === 'haushalt'
      ? {
          ...konto,
          waehrungAenderbar: false,
          ibanAenderbar: false,
          anzahlBuchungen: 1213,
          uebernommeneImporte: importe,
        }
      : konto,
  );
}

async function importLoeschenFragen(page: Page) {
  await page.getByRole('button', { name: /^Import vom 20\.12\.2026 \(.+\) löschen$/ }).click();
  await page.getByRole('dialog', { name: 'Import vom 20.12.2026 löschen?' }).waitFor();
}

export const IMPORTE_SZENARIEN: Record<string, Szenario> = {
  'konto-bearbeiten-importe': {
    beschreibung:
      '„Konto bearbeiten“ mit acht Importen: die fünf neuesten und „Ältere Importe anzeigen“ (KontoBearbeitenImporte, IL-2)',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: haushaltskontoMit(UEBERNOMMENE_IMPORTE) },
    ganzeSeite: true,
  },
  'konto-bearbeiten-importe-alle': {
    beschreibung: '„Konto bearbeiten“ nach „Ältere Importe anzeigen“: alle acht Importe',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: haushaltskontoMit(UEBERNOMMENE_IMPORTE) },
    ganzeSeite: true,
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Ältere Importe anzeigen' }).click();
      await page
        .getByRole('button', { name: 'Import vom 04.05.2026 (42 Dateien) löschen' })
        .waitFor();
    },
  },
  'konto-bearbeiten-import-loeschen': {
    beschreibung:
      'Rückfrage „Import vom 20.12.2026 löschen?“ mit Buchungen, Kontostand und von Hand gesetzten Kategorien vom Backend (KontoBearbeitenImport)',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: haushaltskontoMit(ZWEI_IMPORTE) },
    schritte: importLoeschenFragen,
  },
  'konto-bearbeiten-import-geloescht': {
    beschreibung:
      'Nach dem Löschen eines Imports: Toast, die Seite bleibt mit einem Import weniger',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: haushaltskontoMit(ZWEI_IMPORTE) },
    schritte: async (page) => {
      await importLoeschenFragen(page);
      await page.getByRole('button', { name: 'Import löschen' }).click();
      await toasts(page).getByText('Der Import vom 20.12.2026 wurde gelöscht.').waitFor();
    },
  },
  'konto-bearbeiten-import-loeschen-fehler': {
    beschreibung: 'Import löschen fehlgeschlagen: Fehler-Toast, die Rückfrage bleibt offen',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: haushaltskontoMit(ZWEI_IMPORTE) },
    schritte: async (page) => {
      await page.route('/api/finanzen/importe/dezember', (route) =>
        route.request().method() === 'DELETE'
          ? problem(route, 500, 'INTERNER_FEHLER')
          : route.fallback(),
      );
      await importLoeschenFragen(page);
      await page.getByRole('button', { name: 'Import löschen' }).click();
      await toasts(page)
        .getByText('Der Import vom 20.12.2026 konnte nicht gelöscht werden.')
        .waitFor();
    },
  },
};
