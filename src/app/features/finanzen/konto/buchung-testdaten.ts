import {
  BuchungslisteAntwort,
  BuchungsmonatAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';

/** Eine importierte Ausgabe; Tests ändern einzelne Angaben. */
export const AUSGABE: MonatsbuchungAntwort = {
  id: 'b-1',
  version: 0,
  herkunft: 'IMPORT',
  kennzeichen: null,
  richtung: 'AUSGABE',
  betrag: '86.40',
  betragMitVorzeichen: '-86.40',
  datum: '2026-12-14',
  name: 'Wocheneinkauf',
  nameLautBank: 'SUPERMARKT MUSTERSTADT',
  verwendungszweck: 'Supermarkt Musterstadt',
  buchungstext: null,
  mandat: null,
  referenz: null,
  gegenIban: null,
  kategorie: { id: 'k-lebensmittel', schluessel: 'LEBENSMITTEL', name: null, farbe: 'GRUEN' },
  kategorieHerkunft: 'REGEL',
  nameAenderbar: true,
  angabenAenderbar: false,
  loeschbar: false,
  berechnung: null,
};

export const EINNAHME: MonatsbuchungAntwort = {
  ...AUSGABE,
  id: 'b-2',
  richtung: 'EINNAHME',
  betrag: '3450.00',
  betragMitVorzeichen: '3450.00',
  datum: '2026-11-30',
  name: 'Muster GmbH',
  verwendungszweck: 'Gehalt November',
  kategorie: null,
  kategorieHerkunft: null,
};

/** Von Hand, an einem Tag, den ein Auszug abdeckt, ohne darin zu stehen. */
export const NICHT_IM_AUSZUG: MonatsbuchungAntwort = {
  ...AUSGABE,
  id: 'b-3',
  herkunft: 'VON_HAND',
  kennzeichen: 'NOCH_NICHT_IM_AUSZUG',
  betrag: '39.90',
  betragMitVorzeichen: '-39.90',
  datum: '2026-12-19',
  name: 'Weihnachtsbaum',
  nameLautBank: null,
  verwendungszweck: null,
  angabenAenderbar: true,
  loeschbar: true,
};

/** Anfangsbestand aus dem eingegebenen Kontostand (KS-3). */
export const ANFANGSBESTAND: MonatsbuchungAntwort = {
  id: null,
  version: null,
  herkunft: 'ANFANGSBESTAND',
  kennzeichen: 'AUTOMATISCH_BERECHNET',
  richtung: null,
  betrag: '1000.00',
  betragMitVorzeichen: '1000.00',
  datum: '2026-11-30',
  name: null,
  nameLautBank: null,
  verwendungszweck: null,
  buchungstext: null,
  mandat: null,
  referenz: null,
  gegenIban: null,
  kategorie: null,
  kategorieHerkunft: null,
  nameAenderbar: false,
  angabenAenderbar: false,
  loeschbar: false,
  berechnung: {
    grund: 'EINGEGEBENER_KONTOSTAND',
    fehltVon: null,
    fehltBis: null,
    saldoDavor: null,
    saldoDanach: null,
    datei: null,
  },
};

/** Ein Monat der Liste; Einnahmen und Ausgaben rechnet sonst das Backend. */
export function buchungsmonat(
  monat: string,
  buchungen: MonatsbuchungAntwort[],
  angaben: Partial<BuchungsmonatAntwort> = {},
): BuchungsmonatAntwort {
  return { monat, summe: null, einnahmen: '0', ausgaben: '0', buchungen, ...angaben };
}

/** Das Konto hat Buchungen von Oktober bis Dezember 2026, Dezember ist der laufende Monat. */
const GRENZEN = {
  waehrung: 'EUR',
  ersterMonat: '2026-10',
  laufenderMonat: '2026-12',
  letzterMonat: '2026-12',
  monateMitBuchungen: ['2026-12', '2026-11', '2026-10'],
  weitereTreffer: false,
  anzahlOhneKategorie: 2,
  kategorienImKonto: ['k-lebensmittel'],
} as const satisfies Partial<BuchungslisteAntwort>;

export const MIETE: MonatsbuchungAntwort = {
  ...AUSGABE,
  id: 'b-4',
  datum: '2026-10-01',
  name: 'Miete',
};

const MONATE: Record<string, BuchungsmonatAntwort> = {
  '2026-12': buchungsmonat('2026-12', [NICHT_IM_AUSZUG, AUSGABE], {
    summe: '-126.30',
    ausgaben: '126.30',
  }),
  '2026-11': buchungsmonat('2026-11', [EINNAHME], { einnahmen: '3450.00' }),
  '2026-10': buchungsmonat('2026-10', [MIETE], { ausgaben: '86.40' }),
};

/**
 * Antwort ohne Suche wie vom Backend: genau ein Monat, ohne Angabe der laufende, außerhalb von erstem und letztem der
 * nächste wählbare, sonst auch leer.
 */
export function monatsliste(
  monat: string = GRENZEN.laufenderMonat,
  monate: Record<string, BuchungsmonatAntwort> = MONATE,
): BuchungslisteAntwort {
  const gilt =
    monat < GRENZEN.ersterMonat
      ? GRENZEN.ersterMonat
      : monat > GRENZEN.letzterMonat
        ? GRENZEN.letzterMonat
        : monat;
  return { ...GRENZEN, monate: [monate[gilt] ?? buchungsmonat(gilt, [])] };
}

/** Der laufende Monat Dezember 2026. */
export const DEZEMBER: BuchungslisteAntwort = monatsliste();

/** Treffer einer Suche über alle Monate, neueste zuerst. */
export const TREFFER: BuchungslisteAntwort = {
  ...GRENZEN,
  monate: [
    buchungsmonat('2026-12', [AUSGABE], { ausgaben: '126.30' }),
    buchungsmonat('2026-10', [MIETE]),
  ],
};

export const OHNE_BUCHUNGEN: BuchungslisteAntwort = {
  waehrung: 'EUR',
  ersterMonat: null,
  laufenderMonat: '2026-12',
  letzterMonat: null,
  monate: [],
  monateMitBuchungen: [],
  weitereTreffer: false,
  anzahlOhneKategorie: 0,
  kategorienImKonto: [],
};
