import { Page } from '@playwright/test';
import { BEISPIEL_BANKKONTEN } from '../e2e/backend-mock';
import { ausgleich, buchung, BUCHUNGEN_HAUSHALT, BUCHUNGEN_URLAUB } from '../e2e/buchungen-mock';
import { GIRO_MIT_HAND, SimuliertesKonto } from '../e2e/finanzen-mock';
import type { Szenario } from './szenarien';

// Kontoseite nach dem Import (#356): Info-Knopf am Kontostand, „+ 1 Buchung von Hand“ und die Info-Texte an
// Anfangsbestand und Ausgleich, wie die Artboards KontoImportiert, KontoHand, KontoAusgleich, KontoAusgleichEingegeben,
// KontoAusgleichUnvollstaendig und KontoAnfangsbestandAuszug. Dazu die Suche mit mehr als 200 Treffern (#381,
// KontoVieleTreffer) und die Monate (#404): Monatswahl offen, Monat ohne Buchungen, Monatswechsel lädt.

const URLAUB = '/finanzen/konten/urlaub';
const HAUSHALT = '/finanzen/konten/haushalt';
/** Der Ausgleich der Urlaubskasse steht im November. */
const URLAUB_NOVEMBER = `${URLAUB}?monat=2026-11`;

async function infoOeffnen(page: Page, thema: string, satz: string) {
  await page.getByRole('button', { name: `Info zu ${thema}` }).click();
  await page.getByText(satz, { exact: false }).waitFor();
}

/** Die Urlaubskasse mit einem anderen Ausgleich im November. */
function urlaubMitAusgleich(berechnung: Parameters<typeof ausgleich>[2]): SimuliertesKonto[] {
  return BEISPIEL_BANKKONTEN.map((konto) =>
    konto.id === 'urlaub'
      ? {
          ...konto,
          buchungen: BUCHUNGEN_URLAUB.map((b) =>
            b.herkunft === 'AUSGLEICH' ? ausgleich(b.datum, b.betragMitVorzeichen, berechnung) : b,
          ),
        }
      : konto,
  );
}

/** Das Haushaltskonto mit 200 älteren Einkäufen im Supermarkt: Die Suche nach „Musterstadt“ trifft mehr als 200. */
function haushaltMitVielenEinkaeufen(): SimuliertesKonto[] {
  const einkaeufe = Array.from({ length: 200 }, (_, i) => {
    const tag = new Date(Date.UTC(2026, 9, 31 - i)).toISOString().slice(0, 10);
    return buchung('Wocheneinkauf', tag, `-${40 + (i % 30)}.${String(i % 100).padStart(2, '0')}`, {
      zweck: 'Supermarkt Musterstadt',
    });
  });
  return BEISPIEL_BANKKONTEN.map((konto) =>
    konto.id === 'haushalt'
      ? { ...konto, buchungen: [...BUCHUNGEN_HAUSHALT, ...einkaeufe] }
      : konto,
  );
}

export const KONTO_SZENARIEN: Record<string, Szenario> = {
  'konto-importiert': {
    beschreibung:
      'Konto nach dem Import: „noch nicht im Auszug“ und Info am Kontostand mit dem Betrag laut Auszug (KontoImportiert)',
    pfad: '/finanzen/konten/haushalt',
    schritte: (page) => infoOeffnen(page, 'Kontostand', 'Laut Auszug vom 20.12.2026'),
  },
  'konto-hand': {
    beschreibung:
      'Konto mit Buchung von Hand nach dem letzten Auszug: „+ 1 Buchung von Hand“ unter dem Stand, Info am Kontostand (KontoHand)',
    pfad: '/finanzen/konten/giro',
    backend: { angemeldet: true, bankkonten: [GIRO_MIT_HAND] },
    schritte: (page) => infoOeffnen(page, 'Kontostand', 'Dazu kommt 1 Buchung von Hand'),
  },
  'konto-ausgleich': {
    beschreibung: 'Konto mit Ausgleich für einen fehlenden Auszug, Info offen (KontoAusgleich)',
    pfad: URLAUB_NOVEMBER,
    schritte: (page) =>
      infoOeffnen(page, 'Ausgleich November 2026', 'Daten vom 01.11.2026 bis 30.11.2026 fehlen.'),
  },
  'konto-ausgleich-eingegeben': {
    beschreibung:
      'Ausgleich zum eingegebenen Kontostand (KS-13), Info offen (KontoAusgleichEingegeben)',
    pfad: URLAUB_NOVEMBER,
    backend: {
      angemeldet: true,
      bankkonten: urlaubMitAusgleich({
        grund: 'EINGEGEBENER_KONTOSTAND',
        fehltVon: '2026-11-01',
        fehltBis: '2026-11-30',
      }),
    },
    schritte: (page) =>
      infoOeffnen(page, 'Ausgleich November 2026', 'Kontostand aus, den du eingegeben hast.'),
  },
  'konto-ausgleich-unvollstaendig': {
    beschreibung:
      'Ausgleich für eine nicht vollständig gelesene Datei (KS-16), Info offen (KontoAusgleichUnvollstaendig)',
    pfad: URLAUB_NOVEMBER,
    backend: {
      angemeldet: true,
      bankkonten: urlaubMitAusgleich({
        grund: 'UNVOLLSTAENDIGER_AUSZUG',
        datei: 'Kontoauszug_2026-11.pdf',
      }),
    },
    schritte: (page) =>
      infoOeffnen(page, 'Ausgleich November 2026', 'konnten nicht alle Buchungen gelesen werden'),
  },
  'konto-anfangsbestand-auszug': {
    beschreibung: 'Anfangsbestand aus dem ältesten Auszug, Info offen (KontoAnfangsbestandAuszug)',
    pfad: `${URLAUB}?monat=2026-09`,
    schritte: (page) =>
      infoOeffnen(
        page,
        'Anfangsbestand',
        'Übernommen aus dem Anfangssaldo von Kontoauszug_2026-10.pdf.',
      ),
  },
  'konto-viele-treffer': {
    beschreibung:
      'Konto mit Suche nach „Musterstadt“: die neuesten 200 Treffer, darunter „Mehr als 200 Treffer.“ (KontoVieleTreffer)',
    pfad: '/finanzen/konten/haushalt',
    backend: { angemeldet: true, bankkonten: haushaltMitVielenEinkaeufen() },
    ausnahmen: [
      {
        // Der Hinweis steht am Ende der Liste; nach dem Scrollen liegt „…“ dieser Zeile halb unter der klebenden
        // Kopfzeile, axe misst nur den Rest. Scrollen gibt es frei, es selbst ist 36 × 36 px.
        selektor:
          'section[aria-labelledby="monat-2026-04"] > app-buchung-zeile:nth-child(6) > app-zeilenmenue .mehr',
        begruendung: '„…“ halb unter der klebenden Kopfzeile, nur durch die Scrollposition',
      },
    ],
    schritte: async (page) => {
      await page.getByRole('searchbox', { name: 'Buchungen suchen' }).fill('Musterstadt');
      const hinweis = page.getByText('Mehr als 200 Treffer. Bitte genauer suchen.');
      await hinweis.waitFor();
      await hinweis.scrollIntoViewIfNeeded();
    },
  },
  'konto-monatswahl': {
    beschreibung:
      'Konto im März 2024 mit offener Monatswahl: breit als Ebene, bis 900 px als Blatt (KontoMonatswahl)',
    pfad: `${HAUSHALT}?monat=2024-03`,
    schritte: async (page) => {
      await page.getByRole('button', { name: /, Monat wählen$/ }).click();
      await page.getByRole('dialog', { name: 'Monat wählen' }).waitFor();
    },
  },
  'konto-monat-leer': {
    beschreibung:
      'Konto im August 2024 ohne Buchungen: Hinweis und Weg zum Import, Kennzahlen 0,00 € (KontoMonatLeer)',
    pfad: `${HAUSHALT}?monat=2024-08`,
    schritte: async (page) => {
      await page.getByText('Keine Buchungen in diesem Monat').waitFor();
    },
  },
  'konto-monat-laedt': {
    beschreibung:
      'Wechsel von April auf März 2024: die Monatswahl zeigt März, April steht gedimmt, bis März da ist (KontoMonatLaedt)',
    pfad: `${HAUSHALT}?monat=2024-04`,
    ausnahmen: [
      {
        // Kennzahlen und Liste des vorigen Monats, gedimmt (deckkraft-gedimmt) und aria-busy, bis der neue Monat da
        // ist: Sie gelten gerade nicht, wie gesperrte Bedienelemente (WCAG 1.4.3 nimmt inaktive aus).
        selektor: '.gedimmt',
        begruendung: 'Inhalt des vorigen Monats, gedimmt, solange der gewählte lädt',
      },
    ],
    schritte: async (page) => {
      await page.getByRole('heading', { name: 'April 2024' }).waitFor();
      // März antwortet nicht, solange das Bild entsteht.
      await page.route(/\/buchungen\?monat=2024-03$/, () => new Promise(() => undefined));
      await page.getByRole('button', { name: /^Voriger Monat: / }).click();
      await page.locator('.buchungen[aria-busy="true"]').waitFor();
    },
  },
};
