import { BuchungslisteAntwort, MonatsbuchungAntwort } from '../../../core/api/api';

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

/** Erste Seite: Dezember mit Summe, November mit einer Buchung (ohne Summe), danach Oktober. */
export const ERSTE_SEITE: BuchungslisteAntwort = {
  waehrung: 'EUR',
  monate: [
    { monat: '2026-12', summe: '-126.30', buchungen: [NICHT_IM_AUSZUG, AUSGABE] },
    { monat: '2026-11', summe: null, buchungen: [EINNAHME] },
  ],
  naechsterMonat: '2026-10',
  weitereTreffer: false,
};

export const ZWEITE_SEITE: BuchungslisteAntwort = {
  waehrung: 'EUR',
  monate: [
    {
      monat: '2026-10',
      summe: null,
      buchungen: [{ ...AUSGABE, id: 'b-4', datum: '2026-10-01', name: 'Miete' }],
    },
  ],
  naechsterMonat: null,
  weitereTreffer: false,
};

export const OHNE_BUCHUNGEN: BuchungslisteAntwort = {
  waehrung: 'EUR',
  monate: [],
  naechsterMonat: null,
  weitereTreffer: false,
};
