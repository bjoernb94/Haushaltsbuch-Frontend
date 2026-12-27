import {
  auswahlAus,
  einzeln,
  einzelnGewaehlt,
  entscheidungenAus,
  fuerAlle,
  fuerAlleGewaehlt,
  nichtGefunden,
} from './vorschau-auswahl';
import { VORSCHAU, VORSCHAU_DUBLETTEN } from './vorschau-testdaten';

const NOV = VORSCHAU_DUBLETTEN.dubletten[0];
const OKT = VORSCHAU_DUBLETTEN.dubletten[1];

describe('vorschau-auswahl', () => {
  it('übernimmt die gespeicherte Auswahl und schickt sie so zurück', () => {
    const a = auswahlAus(VORSCHAU_DUBLETTEN);
    expect(fuerAlleGewaehlt(a.dateien.get('nov')!)).toBeNull();
    expect(einzelnGewaehlt(a.dateien.get('nov')!, 4)).toBe('BEIDE_BEHALTEN');
    expect(einzelnGewaehlt(a.dateien.get('nov')!, 0)).toBe('ZUSAMMENFUEHREN');
    expect(einzelnGewaehlt(a.dateien.get('okt')!, 0)).toBeNull();
    expect(entscheidungenAus(a)).toEqual({
      dateien: [
        {
          dateiId: 'nov',
          auswahl: 'ZUSAMMENFUEHREN',
          einzeln: [{ position: 4, auswahl: 'BEIDE_BEHALTEN' }],
        },
        { dateiId: 'okt', auswahl: 'AUSLASSEN', einzeln: [] },
      ],
      nichtGefunden: [],
    });
  });

  it('verwirft mit „für alle“ die einzelnen', () => {
    const a = fuerAlle(auswahlAus(VORSCHAU_DUBLETTEN), 'nov', 'BEIDE_BEHALTEN');
    expect(entscheidungenAus(a).dateien[0]).toEqual({
      dateiId: 'nov',
      auswahl: 'BEIDE_BEHALTEN',
      einzeln: [],
    });
  });

  it('zählt eine einzelne Wahl wie „für alle“ nicht als Abweichung', () => {
    const a = einzeln(auswahlAus(VORSCHAU_DUBLETTEN), NOV, 4, 'ZUSAMMENFUEHREN');
    expect(fuerAlleGewaehlt(a.dateien.get('nov')!)).toBe('ZUSAMMENFUEHREN');
  });

  it('macht aus lauter gleichen Abweichungen die Wahl für alle', () => {
    let a = auswahlAus(VORSCHAU);
    const datei = VORSCHAU.dubletten[0];
    a = einzeln(a, datei, 3, 'BEIDE_BEHALTEN');
    expect(fuerAlleGewaehlt(a.dateien.get('d9')!)).toBeNull();
    a = einzeln(a, datei, 9, 'BEIDE_BEHALTEN');
    expect(a.dateien.get('d9')).toEqual({ auswahl: 'BEIDE_BEHALTEN', einzeln: new Map() });
  });

  it('nimmt eine ausgelassene Datei mit einer einzelnen Wahl wieder auf', () => {
    const a = einzeln(auswahlAus(VORSCHAU_DUBLETTEN), OKT, 2, 'BEIDE_BEHALTEN');
    expect(a.dateien.get('okt')).toEqual({
      auswahl: 'ZUSAMMENFUEHREN',
      einzeln: new Map([[2, 'BEIDE_BEHALTEN']]),
    });
    const zusammen = einzeln(auswahlAus(VORSCHAU_DUBLETTEN), OKT, 2, 'ZUSAMMENFUEHREN');
    expect(zusammen.dateien.get('okt')).toEqual({ auswahl: 'ZUSAMMENFUEHREN', einzeln: new Map() });
  });

  it('wählt bei nicht gefundenen Buchungen je Buchung', () => {
    const a = nichtGefunden(auswahlAus(VORSCHAU), 'b7', 'LOESCHEN');
    expect(entscheidungenAus(a).nichtGefunden).toEqual([{ buchungId: 'b7', auswahl: 'LOESCHEN' }]);
  });
});
