import {
  DubletteAntwort,
  DublettendateiAntwort,
  KontoimportDublettenAntwort,
  KontoimportVorschauAntwort,
  KontostandfrageAntwort,
} from '../../../../core/api/api';

// Vorschauen wie in den Artboards „Import prüfen“, für die Specs der Vorschau und ihrer Texte.

/** Viele Auszüge: zwei ausgelassen, zwei Ausgleiche, Anfangsbestand aus dem ältesten (Artboard ImportPruefen). */
export const VORSCHAU: KontoimportVorschauAntwort = {
  id: 'i1',
  bankkontoId: 'giro',
  buchungsstand: 4,
  neueBuchungen: 1210,
  schonVorhanden: 3,
  vervollstaendigteBuchungen: 0,
  von: '2022-11-01',
  bis: '2026-12-20',
  kontostandDanach: '2480.50',
  stand: '2026-12-20',
  kontostandLautAuszug: '2520.40',
  abweichungVomAuszug: { betrag: '-39.90', weitereVonHand: 0 },
  kontostandBleibt: false,
  dateienGelesen: 48,
  dateienGesamt: 50,
  kontostand: null,
  ausgelassen: [
    {
      id: 'd2',
      name: 'Kontoauszug_2023-02.pdf',
      grund: 'NICHT_LESBAR',
      fehltVon: null,
      fehltBis: null,
    },
    {
      id: 'd3',
      name: 'Kontoauszug_2024-08.pdf',
      grund: 'PASSWORT',
      fehltVon: null,
      fehltBis: null,
    },
  ],
  dubletten: [
    {
      id: 'd9',
      name: 'umsaetze_dezember.csv',
      buchungen: 26,
      dubletten: 2,
      auswahl: 'ZUSAMMENFUEHREN',
      nurDubletten: false,
      einzelnGewaehlt: false,
      einzeln: [],
    },
  ],
  nichtGefunden: [
    {
      id: 'b7',
      datum: '2026-12-19',
      betrag: '-39.90',
      name: 'Weihnachtsbaum',
      verwendungszweck: null,
      auswahl: 'BEHALTEN',
    },
  ],
  ergaenzt: [
    {
      herkunft: 'AUSGLEICH',
      datum: '2024-08-31',
      betrag: '158.85',
      berechnung: {
        grund: 'FEHLENDE_AUSZUEGE',
        fehltVon: '2024-08-01',
        fehltBis: '2024-08-31',
        saldoDavor: '2105.30',
        saldoDanach: '2264.15',
        datei: null,
      },
      bisherDatum: null,
      bisherBetrag: null,
    },
    {
      herkunft: 'ANFANGSBESTAND',
      datum: '2022-10-31',
      betrag: '1412.08',
      berechnung: {
        grund: 'AELTESTER_AUSZUG',
        fehltVon: null,
        fehltBis: null,
        saldoDavor: null,
        saldoDanach: null,
        datei: 'Kontoauszug_2022-11.pdf',
      },
      bisherDatum: null,
      bisherBetrag: null,
    },
  ],
  jahre: [
    {
      jahr: 2026,
      dateien: 12,
      buchungen: 317,
      eintraege: [
        { id: 'd9', name: 'umsaetze_dezember.csv', buchungen: 26, ergebnis: 'GELESEN' },
        { id: 'd8', name: 'umsaetze_november.csv', buchungen: 26, ergebnis: 'GELESEN' },
      ],
    },
    {
      jahr: 2024,
      dateien: 11,
      buchungen: 281,
      eintraege: [
        { id: 'd3', name: 'Kontoauszug_2024-08.pdf', buchungen: 0, ergebnis: 'PASSWORT' },
      ],
    },
  ],
};

/** „Wie viel Geld war auf dem Konto?“: eine CSV ohne Saldo, das Konto kennt keinen (KS-3). */
export const FRAGE: KontostandfrageAntwort = {
  art: 'FRAGE',
  datum: '2026-12-18',
  berechnet: null,
  fehltVon: null,
  fehltBis: null,
  antwortPflicht: true,
  antwort: null,
  betrag: null,
  beantwortet: false,
};

/** Erster Import einer CSV ohne Saldo (Artboard ImportPruefenKlein). */
export const VORSCHAU_KLEIN: KontoimportVorschauAntwort = {
  ...VORSCHAU,
  neueBuchungen: 6,
  schonVorhanden: 0,
  von: '2026-12-01',
  bis: '2026-12-18',
  kontostandDanach: null,
  kontostandLautAuszug: null,
  abweichungVomAuszug: null,
  dateienGelesen: 1,
  dateienGesamt: 1,
  kontostand: FRAGE,
  ausgelassen: [],
  dubletten: [],
  nichtGefunden: [],
  ergaenzt: [
    {
      herkunft: 'ANFANGSBESTAND',
      datum: '2026-11-30',
      betrag: null,
      berechnung: {
        grund: 'EINGEGEBENER_KONTOSTAND',
        fehltVon: null,
        fehltBis: null,
        saldoDavor: null,
        saldoDanach: null,
        datei: null,
      },
      bisherDatum: null,
      bisherBetrag: null,
    },
  ],
  jahre: [
    {
      jahr: 2026,
      dateien: 1,
      buchungen: 6,
      eintraege: [{ id: 'd1', name: 'umsaetze_dezember.csv', buchungen: 6, ergebnis: 'GELESEN' }],
    },
  ],
};

/** Weitere CSV ohne Saldo, Oktober und November fehlen (Artboard ImportPruefenKontrolle, KS-13). */
export const VERGLEICH: KontostandfrageAntwort = {
  art: 'VERGLEICH',
  datum: '2026-12-18',
  berechnet: '1528.62',
  fehltVon: '2026-10-01',
  fehltBis: '2026-11-30',
  antwortPflicht: true,
  antwort: null,
  betrag: null,
  beantwortet: false,
};

/** Keine Datei ließ sich lesen (Artboard ImportPruefenUnlesbar, PR-13). */
export const VORSCHAU_UNLESBAR: KontoimportVorschauAntwort = {
  ...VORSCHAU,
  neueBuchungen: 0,
  schonVorhanden: 0,
  von: null,
  bis: null,
  kontostandDanach: null,
  stand: null,
  kontostandLautAuszug: null,
  abweichungVomAuszug: null,
  dateienGelesen: 0,
  dateienGesamt: 2,
  ausgelassen: [
    { id: 'd1', name: 'Scan_Oktober.pdf', grund: 'NICHT_LESBAR', fehltVon: null, fehltBis: null },
    {
      id: 'd2',
      name: 'umsaetze.csv',
      grund: 'UNBEKANNTES_FORMAT',
      fehltVon: null,
      fehltBis: null,
    },
  ],
  dubletten: [],
  nichtGefunden: [],
  ergaenzt: [],
  jahre: [
    {
      jahr: null,
      dateien: 0,
      buchungen: 0,
      eintraege: [
        { id: 'd1', name: 'Scan_Oktober.pdf', buchungen: 0, ergebnis: 'NICHT_LESBAR' },
        { id: 'd2', name: 'umsaetze.csv', buchungen: 0, ergebnis: 'UNBEKANNTES_FORMAT' },
      ],
    },
  ],
};

/** Eine Dublette, deren Gegenstück schon im Konto steht. */
function imKonto(
  position: number,
  datum: string,
  betrag: string,
  name: string,
  nameLautBank: string,
  mehr: Partial<DubletteAntwort> = {},
): DubletteAntwort {
  return {
    position,
    datum,
    betrag,
    nameLautBank,
    verwendungszweck: null,
    treffer: 'EINDEUTIG',
    auswahl: 'ZUSAMMENFUEHREN',
    gegenstueck: {
      buchungId: `b-${position}`,
      herkunft: 'IMPORT',
      dateiId: null,
      dateiname: null,
      position: null,
      datum,
      name,
      nameLautBank,
      verwendungszweck: null,
    },
    ...mehr,
  };
}

/** Von Hand erfasst, im Auszug zwei Tage später: ein unsicherer Treffer (PR-4). */
function vonHand(
  position: number,
  datum: string,
  datumAuszug: string,
  betrag: string,
  name: string,
  nameLautBank: string,
): DubletteAntwort {
  const d = imKonto(position, datumAuszug, betrag, name, nameLautBank, {
    treffer: 'UNSICHER_VON_HAND',
  });
  return {
    ...d,
    gegenstueck: { ...d.gegenstueck, herkunft: 'VON_HAND', datum, nameLautBank: null },
  };
}

/** Oktober als PDF, schon ganz als CSV im Konto: nur Dubletten, voreingestellt ausgelassen (PR-11). */
const OKTOBER: DublettendateiAntwort = {
  id: 'okt',
  name: 'Kontoauszug_2026-10.pdf',
  buchungen: 5,
  dubletten: 5,
  auswahl: 'AUSLASSEN',
  nurDubletten: true,
  einzelnGewaehlt: false,
  einzeln: [],
};

/** Zwei Monate als PDF, die schon als CSV da sind; eine Buchung ist einzeln anders gewählt (ImportPruefenDubletten). */
export const VORSCHAU_DUBLETTEN: KontoimportVorschauAntwort = {
  ...VORSCHAU,
  neueBuchungen: 3,
  schonVorhanden: 10,
  von: '2026-10-01',
  bis: '2026-11-30',
  kontostandDanach: '2480.50',
  stand: '2026-12-20',
  kontostandLautAuszug: '2480.50',
  abweichungVomAuszug: null,
  kontostandBleibt: true,
  dateienGelesen: 2,
  dateienGesamt: 2,
  ausgelassen: [],
  dubletten: [
    {
      id: 'nov',
      name: 'Kontoauszug_2026-11.pdf',
      buchungen: 8,
      dubletten: 6,
      auswahl: 'ZUSAMMENFUEHREN',
      nurDubletten: false,
      einzelnGewaehlt: true,
      einzeln: [{ position: 4, auswahl: 'BEIDE_BEHALTEN' }],
    },
    OKTOBER,
  ],
  nichtGefunden: [],
  ergaenzt: [
    {
      herkunft: 'AUSGLEICH',
      datum: '2026-11-30',
      betrag: '-45.00',
      berechnung: {
        grund: 'UNVOLLSTAENDIGER_AUSZUG',
        fehltVon: null,
        fehltBis: null,
        saldoDavor: null,
        saldoDanach: null,
        datei: 'Kontoauszug_2026-11.pdf',
      },
      bisherDatum: null,
      bisherBetrag: null,
    },
  ],
  jahre: [
    {
      jahr: 2026,
      dateien: 2,
      buchungen: 13,
      eintraege: [
        { id: 'nov', name: 'Kontoauszug_2026-11.pdf', buchungen: 8, ergebnis: 'GELESEN' },
        { id: 'okt', name: 'Kontoauszug_2026-10.pdf', buchungen: 5, ergebnis: 'GELESEN' },
      ],
    },
  ],
};

/** Nur Dubletten, keine neue Buchung: kein Import-Knopf, bis eine Dublette behalten wird (ImportPruefenNichtsNeu). */
export const VORSCHAU_NICHTS_NEU: KontoimportVorschauAntwort = {
  ...VORSCHAU_DUBLETTEN,
  neueBuchungen: 0,
  schonVorhanden: 5,
  von: '2026-10-01',
  bis: '2026-10-31',
  dateienGelesen: 1,
  dateienGesamt: 1,
  dubletten: [OKTOBER],
  ergaenzt: [],
  jahre: [
    {
      jahr: 2026,
      dateien: 1,
      buchungen: 5,
      eintraege: [
        { id: 'okt', name: 'Kontoauszug_2026-10.pdf', buchungen: 5, ergebnis: 'GELESEN' },
      ],
    },
  ],
};

/**
 * Dieselbe Datei, ihre Buchungen kamen aber aus einer CSV ohne Buchungstext und Mandat: Der Auszug ergänzt sie
 * (ImportPruefenNurErgaenzen).
 */
export const VORSCHAU_NUR_ERGAENZEN: KontoimportVorschauAntwort = {
  ...VORSCHAU_NICHTS_NEU,
  vervollstaendigteBuchungen: 5,
};

/** Die einzelnen Dubletten je Datei der Vorschauen oben, wie GET …/vorschau/dateien/{dateiId}/dubletten. */
export const DUBLETTEN: Record<string, KontoimportDublettenAntwort> = {
  d9: {
    dateiId: 'd9',
    name: 'umsaetze_dezember.csv',
    dubletten: [
      vonHand(3, '2026-12-12', '2026-12-14', '-86.40', 'Wocheneinkauf', 'SUPERMARKT MUSTERSTADT'),
      vonHand(9, '2026-12-05', '2026-12-07', '-62.10', 'Tanken', 'TANKSTELLE NORD 0815'),
    ],
  },
  nov: {
    dateiId: 'nov',
    name: 'Kontoauszug_2026-11.pdf',
    dubletten: [
      imKonto(0, '2026-11-30', '3450.00', 'Muster GmbH', 'MUSTER GMBH GEHALT'),
      imKonto(1, '2026-11-30', '-49.95', 'Geschenk für Erika', 'KAUFHAUS AM MARKT'),
      imKonto(2, '2026-11-18', '-92.00', 'Stadtwerke Musterstadt', 'STADTWERKE MUSTERSTADT'),
      imKonto(3, '2026-11-16', '-210.00', 'Umbuchung Rücklagen', 'UEBERTRAG RUECKLAGEN'),
      imKonto(4, '2026-11-11', '-71.25', 'Supermarkt Musterstadt', 'SUPERMARKT MUSTERSTADT', {
        auswahl: 'BEIDE_BEHALTEN',
      }),
      imKonto(5, '2026-11-02', '-980.00', 'Hausverwaltung Nord', 'HAUSVERWALTUNG NORD MIETE'),
    ],
  },
  okt: {
    dateiId: 'okt',
    name: 'Kontoauszug_2026-10.pdf',
    dubletten: [
      imKonto(0, '2026-10-30', '3450.00', 'Muster GmbH', 'MUSTER GMBH GEHALT'),
      imKonto(1, '2026-10-19', '-92.00', 'Stadtwerke Musterstadt', 'STADTWERKE MUSTERSTADT'),
      imKonto(2, '2026-10-14', '-64.80', 'Wocheneinkauf', 'SUPERMARKT MUSTERSTADT'),
      imKonto(3, '2026-10-05', '-150.00', 'Umbuchung Rücklagen', 'UEBERTRAG RUECKLAGEN'),
      imKonto(4, '2026-10-01', '-980.00', 'Hausverwaltung Nord', 'HAUSVERWALTUNG NORD MIETE'),
    ],
  },
};
