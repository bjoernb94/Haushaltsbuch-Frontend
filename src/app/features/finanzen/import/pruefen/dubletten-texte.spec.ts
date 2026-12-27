import { testText } from '../../../../core/sprache/sprache-testdaten';
import {
  danachInfo,
  dublettenTitel,
  dublettenZeile,
  nichtGefundenZeilen,
  umfangText,
} from './dubletten-texte';
import { DUBLETTEN, VORSCHAU, VORSCHAU_DUBLETTEN } from './vorschau-testdaten';
import { Umgebung } from './vorschau-texte';

const u: Umgebung = {
  text: testText,
  format: 'de-DE',
  sprache: 'de',
  waehrung: 'EUR',
  bank: 'ING',
};

/** Geschützte Leerzeichen (vor „€“) als gewöhnliche, damit die Erwartungen lesbar bleiben. */
const leer = (t: string) => t.replace(/\s/g, ' ');
const info = (...a: Parameters<typeof danachInfo>) => danachInfo(...a).map(leer);

describe('dubletten-texte', () => {
  it('zählt die Dubletten aller Dateien und je Datei', () => {
    expect(dublettenTitel(VORSCHAU_DUBLETTEN, u)).toBe('11 Dubletten');
    expect(umfangText(VORSCHAU_DUBLETTEN.dubletten[0], u)).toBe(
      '6 von 8 Buchungen schon vorhanden',
    );
    expect(
      dublettenTitel({ ...VORSCHAU, dubletten: [{ ...VORSCHAU.dubletten[0], dubletten: 1 }] }, u),
    ).toBe('1 Dublette');
  });

  it('nennt das Gegenstück aus einer anderen Datei mit seinem Namen laut Bank', () => {
    const d = DUBLETTEN['nov'].dubletten[0];
    const zeile = dublettenZeile(
      {
        ...d,
        treffer: 'UNSICHER_SCHON_IMPORTIERT',
        gegenstueck: {
          ...d.gegenstueck,
          buchungId: null,
          herkunft: null,
          dateiId: 'csv',
          dateiname: 'umsaetze_november.csv',
          position: 3,
          name: null,
          nameLautBank: 'MUSTER GMBH',
        },
      },
      u,
    );
    expect({ ...zeile, betrag: leer(zeile.betrag) }).toEqual({
      position: 0,
      titel: 'MUSTER GMBH',
      herkunft: 'Auch in umsaetze_november.csv am 30.11.2026',
      auszug: 'Im Auszug: MUSTER GMBH GEHALT, 30.11.2026',
      betrag: '3.450,00 €',
      unsicher: true,
    });
  });

  it('erklärt den Kontostand mit den behaltenen Buchungen und weiteren von Hand (PR-10)', () => {
    expect(info(VORSCHAU, u)).toEqual([
      'Laut Auszug 2.520,40 €. Dazu kommen -39,90 € aus Buchungen von Hand, die nicht im Auszug stehen: Weihnachtsbaum.',
    ]);
    expect(
      info({ ...VORSCHAU, abweichungVomAuszug: { betrag: '-81.90', weitereVonHand: 1 } }, u),
    ).toEqual([
      'Laut Auszug 2.520,40 €. Dazu kommen -81,90 € aus Buchungen von Hand, die nicht im Auszug stehen: Weihnachtsbaum und 1 weitere Buchung von Hand.',
    ]);
    // Gelöschte zählen nicht, dann bleiben nur die weiteren.
    expect(
      info(
        {
          ...VORSCHAU,
          abweichungVomAuszug: { betrag: '-42.00', weitereVonHand: 2 },
          nichtGefunden: [{ ...VORSCHAU.nichtGefunden[0], auswahl: 'LOESCHEN' }],
        },
        u,
      ),
    ).toEqual([
      'Laut Auszug 2.520,40 €. Dazu kommen -42,00 € aus 2 Buchungen von Hand, die nicht im Auszug stehen.',
    ]);
    expect(info({ ...VORSCHAU, abweichungVomAuszug: null }, u)).toEqual([]);
  });

  it('sagt, wenn der heutige Kontostand bleibt', () => {
    expect(info(VORSCHAU_DUBLETTEN, u)).toEqual([
      'Dein heutiger Kontostand bleibt gleich, die Dateien reichen weiter zurück.',
    ]);
  });

  it('nimmt ohne Namen den Text der Bank oder den Verwendungszweck', () => {
    const d = DUBLETTEN['nov'].dubletten[0];
    const ohne = dublettenZeile(
      {
        ...d,
        nameLautBank: null,
        verwendungszweck: 'Gehalt November',
        gegenstueck: { ...d.gegenstueck, name: null, nameLautBank: null },
      },
      u,
    );
    expect([ohne.titel, ohne.auszug]).toEqual([
      'Gehalt November',
      'Im Auszug: Gehalt November, 30.11.2026',
    ]);
    const leer = dublettenZeile(
      { ...d, nameLautBank: null, gegenstueck: { ...d.gegenstueck, name: null } },
      u,
    );
    expect([leer.titel, leer.auszug]).toEqual(['MUSTER GMBH GEHALT', 'Im Auszug: , 30.11.2026']);

    const n = VORSCHAU.nichtGefunden[0];
    const zeilen = nichtGefundenZeilen(
      {
        ...VORSCHAU,
        nichtGefunden: [
          { ...n, name: null, verwendungszweck: 'Baum' },
          { ...n, id: 'b8', name: null },
        ],
      },
      u,
    );
    expect(zeilen.map((z) => z.titel)).toEqual(['Baum', '']);
  });
});
