import { ErgaenzteBuchungAntwort } from '../../../../core/api/api';
import { testText } from '../../../../core/sprache/sprache-testdaten';
import { VORSCHAU, VORSCHAU_KLEIN, VORSCHAU_UNLESBAR } from './vorschau-testdaten';
import {
  auffaellig,
  dateienText,
  ergaenztSatz,
  ergaenztZeilen,
  jahre,
  Umgebung,
  zeitraumText,
} from './vorschau-texte';

const u: Umgebung = {
  text: testText,
  format: 'de-DE',
  sprache: 'de',
  waehrung: 'EUR',
  bank: 'ING',
};

const ausgleich = (
  berechnung: Partial<ErgaenzteBuchungAntwort['berechnung']>,
  betrag: string | null = '-12.50',
): ErgaenzteBuchungAntwort => ({
  herkunft: 'AUSGLEICH',
  datum: '2024-07-31',
  betrag,
  berechnung: {
    grund: 'UNVOLLSTAENDIGER_AUSZUG',
    fehltVon: null,
    fehltBis: null,
    saldoDavor: null,
    saldoDanach: null,
    datei: 'Kontoauszug_2024-08.pdf',
    ...berechnung,
  },
  bisherDatum: null,
  bisherBetrag: null,
});

describe('vorschau-texte', () => {
  it('zählt die Dateien und zeigt den Zeitraum in Monaten', () => {
    expect(dateienText(VORSCHAU, u)).toBe('48 von 50 Dateien');
    expect(dateienText(VORSCHAU_KLEIN, u)).toBe('1 Datei');
    expect(dateienText({ ...VORSCHAU, dateienGelesen: 1210, dateienGesamt: 1210 }, u)).toBe(
      '1.210 Dateien',
    );
    expect(zeitraumText(VORSCHAU, u)).toBe('11/2022 – 12/2026');
    expect(zeitraumText(VORSCHAU_KLEIN, u)).toBe('12/2026');
    expect(zeitraumText(VORSCHAU_UNLESBAR, u)).toBeNull();
  });

  it('nennt ausgelassene Dateien mit Grund; den Zeitraum nur bei genau einer (PR-2)', () => {
    expect(auffaellig(VORSCHAU, u)).toEqual([
      {
        titel: '2 Dateien werden ausgelassen',
        zeilen: [
          {
            id: 'd2',
            titel: 'Kontoauszug_2023-02.pdf lässt sich nicht lesen',
            text: 'Vielleicht hilft es, den Auszug bei deiner Bank neu herunterzuladen.',
          },
          {
            id: 'd3',
            titel: 'Kontoauszug_2024-08.pdf ist mit einem Passwort geschützt',
            text: 'Entferne den Schutz und wähle die Datei noch einmal aus.',
          },
        ],
      },
    ]);
    const eine = auffaellig(
      {
        ...VORSCHAU,
        ausgelassen: [
          {
            id: 'd1',
            name: 'umsaetze.csv',
            grund: 'UNBEKANNTES_FORMAT',
            fehltVon: '2023-02-01',
            fehltBis: '2023-02-28',
          },
        ],
      },
      u,
    );
    expect(eine[0]).toEqual({
      titel: '1 Datei wird ausgelassen',
      zeilen: [
        {
          id: 'd1',
          titel: 'umsaetze.csv ist kein Kontoauszug von ING',
          text:
            'Daten vom 01.02.2023 bis 28.02.2023 fehlen deshalb. ' +
            'Wähle einen Kontoauszug oder eine Umsatzanzeige von ING aus.',
        },
      ],
    });
  });

  it('warnt bei abweichendem Endsaldo und nennt den Ausgleich (KS-16)', () => {
    const v = { ...VORSCHAU, ausgelassen: [], ergaenzt: [ausgleich({}), ausgleich({}, null)] };
    expect(auffaellig(v, u)).toEqual([
      {
        titel: 'Bei 2 Dateien fehlen vielleicht Buchungen',
        zeilen: [
          {
            id: 'AUSGLEICH-2024-07-31',
            titel: 'In Kontoauszug_2024-08.pdf konnten wir nicht alle Buchungen lesen',
            text: 'Ein Ausgleich über -12,50\u00a0€ hält deinen Kontostand richtig.',
          },
          {
            // Zwei Ausgleiche an einem Tag: gezählt, damit der Schlüssel eindeutig bleibt.
            id: 'AUSGLEICH-2024-07-31-1',
            titel: 'In Kontoauszug_2024-08.pdf konnten wir nicht alle Buchungen lesen',
            text: 'Ein Ausgleich hält deinen Kontostand richtig.',
          },
        ],
      },
    ]);
    expect(ergaenztSatz(v)).toBe('finanzen.import.pruefen.ergaenzt.satz.unvollstaendig');
  });

  it('benennt Ergänztes wie auf der Kontoseite, mit Grund und Betrag', () => {
    expect(ergaenztZeilen(VORSCHAU, u)).toEqual([
      {
        id: 'AUSGLEICH-2024-08-31',
        titel: 'Ausgleich August 2024',
        text: 'Daten vom 01.08.2024 bis 31.08.2024 fehlen. Davor 2.105,30\u00a0€, danach 2.264,15\u00a0€',
        betrag: '+158,85\u00a0€',
      },
      {
        id: 'ANFANGSBESTAND-2022-10-31',
        titel: 'Anfangsbestand',
        text: 'Am 31.10.2022, aus deinem ältesten Auszug',
        betrag: '1.412,08\u00a0€',
      },
    ]);
    expect(ergaenztZeilen(VORSCHAU_KLEIN, u)).toEqual([
      {
        id: 'ANFANGSBESTAND-2026-11-30',
        titel: 'Anfangsbestand',
        text: 'Am 30.11.2026, wird aus deinem Kontostand berechnet',
        betrag: 'Noch offen',
      },
    ]);
    const [anfang] = VORSCHAU_KLEIN.ergaenzt;
    const berechnet = {
      ...anfang,
      betrag: '1000.00',
      berechnung: { ...anfang.berechnung, saldoDanach: '1528.62' },
    };
    const bisher = { ...berechnet, bisherDatum: '2026-11-30', bisherBetrag: '650.00' };
    const vergleich = ausgleich({
      grund: 'EINGEGEBENER_KONTOSTAND',
      fehltVon: '2026-10-01',
      fehltBis: '2026-11-30',
      datei: null,
    });
    const ohneLuecke = ausgleich({ grund: 'EINGEGEBENER_KONTOSTAND', datei: null });
    const v = { ...VORSCHAU, ergaenzt: [berechnet, bisher, vergleich, ohneLuecke, ausgleich({})] };
    expect(ergaenztZeilen(v, u).map((z) => z.text)).toEqual([
      'Am 30.11.2026, berechnet aus deinem Kontostand von 1.528,62\u00a0€',
      'Am 30.11.2026, bisher 650,00\u00a0€ am 30.11.2026',
      'Daten vom 01.10.2026 bis 30.11.2026 fehlen',
      'Unterschied zum Kontostand in deiner Banking-App',
      'Nicht alle Buchungen aus Kontoauszug_2024-08.pdf gelesen',
    ]);
  });

  it('wählt den Satz unter „Automatisch ergänzt“ nach dem, was ergänzt ist', () => {
    const [anfang] = VORSCHAU_KLEIN.ergaenzt;
    const satz = (ergaenzt: ErgaenzteBuchungAntwort[]) => ergaenztSatz({ ...VORSCHAU, ergaenzt });
    expect(satz([anfang])).toBe('finanzen.import.pruefen.ergaenzt.satz.erste');
    expect(satz([{ ...anfang, bisherDatum: '2026-11-30', bisherBetrag: '1000.00' }])).toBe(
      'finanzen.import.pruefen.ergaenzt.satz.aelter',
    );
    expect(satz([ausgleich({ grund: 'EINGEGEBENER_KONTOSTAND' })])).toBe(
      'finanzen.import.pruefen.ergaenzt.satz.vergleich',
    );
    expect(satz(VORSCHAU.ergaenzt)).toBe('finanzen.import.pruefen.ergaenzt.satz.allgemein');
  });

  it('ordnet die Dateien nach Jahren, ausgelassene mit kurzem Grund', () => {
    expect(jahre(VORSCHAU, u)).toEqual([
      {
        id: '2026',
        jahr: '2026',
        dateien: '12 Dateien',
        buchungen: '317 Buchungen',
        liste: [
          { id: 'd9', name: 'umsaetze_dezember.csv', info: '26 Buchungen' },
          { id: 'd8', name: 'umsaetze_november.csv', info: '26 Buchungen' },
        ],
      },
      {
        id: '2024',
        jahr: '2024',
        dateien: '11 Dateien',
        buchungen: '281 Buchungen',
        liste: [{ id: 'd3', name: 'Kontoauszug_2024-08.pdf', info: 'mit Passwort' }],
      },
    ]);
    expect(jahre(VORSCHAU_UNLESBAR, u)[0]).toMatchObject({
      id: 'ohne',
      jahr: 'Ohne Zeitraum',
      dateien: '0 Dateien',
      buchungen: '0 Buchungen',
    });
  });
});
