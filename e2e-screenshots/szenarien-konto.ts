import { Page } from '@playwright/test';
import { BEISPIEL_BANKKONTEN } from '../e2e/backend-mock';
import { ausgleich, buchung, BUCHUNGEN_HAUSHALT, BUCHUNGEN_URLAUB } from '../e2e/buchungen-mock';
import { GIRO_MIT_HAND, SimuliertesKonto } from '../e2e/finanzen-mock';
import type { Szenario } from './szenarien';

// Kontoseite nach dem Import (#356): Info-Knopf am Kontostand, „+ 1 Buchung von Hand“ und die Info-Texte an
// Anfangsbestand und Ausgleich, wie die Artboards KontoImportiert, KontoHand, KontoAusgleich, KontoAusgleichEingegeben,
// KontoAusgleichUnvollstaendig und KontoAnfangsbestandAuszug. Dazu die Suche mit mehr als 200 Treffern (#381,
// KontoVieleTreffer).

const URLAUB = '/finanzen/konten/urlaub';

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
    pfad: URLAUB,
    schritte: (page) =>
      infoOeffnen(page, 'Ausgleich November 2026', 'Daten vom 01.11.2026 bis 30.11.2026 fehlen.'),
  },
  'konto-ausgleich-eingegeben': {
    beschreibung:
      'Ausgleich zum eingegebenen Kontostand (KS-13), Info offen (KontoAusgleichEingegeben)',
    pfad: URLAUB,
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
    pfad: URLAUB,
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
    pfad: URLAUB,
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
    schritte: async (page) => {
      await page.getByRole('searchbox', { name: 'Buchungen suchen' }).fill('Musterstadt');
      const hinweis = page.getByText('Mehr als 200 Treffer. Bitte genauer suchen.');
      await hinweis.waitFor();
      await hinweis.scrollIntoViewIfNeeded();
    },
  },
};
