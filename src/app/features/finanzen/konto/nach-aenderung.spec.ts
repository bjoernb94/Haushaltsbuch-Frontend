import { BuchungAntwort } from '../../../core/api/api';
import { mehrNoetig, monatFuerFokus, nachladeziel } from './nach-aenderung';

const buchung = (datum: string): BuchungAntwort => ({
  bankkontoId: 'haushalt',
  id: 'b-9',
  version: 0,
  herkunft: 'VON_HAND',
  richtung: 'AUSGABE',
  betrag: '42.00',
  betragMitVorzeichen: '-42.00',
  datum,
  name: 'Konzertkarten',
  nameLautBank: null,
  verwendungszweck: null,
});

describe('Nach einer Änderung im Dialog', () => {
  it('lädt nach dem Erfassen bis zum Monat der neuen Buchung und fokussiert sie', () => {
    expect(nachladeziel({ art: 'erfasst', buchung: buchung('2026-10-15') }, '2026-12')).toEqual({
      bisMonat: '2026-10',
      fokus: { buchung: 'b-9' },
    });
  });

  it('behält nach dem Ändern alles Geladene, auch bis zu einem älteren neuen Datum', () => {
    const geaendert = (datum: string) =>
      nachladeziel({ art: 'geaendert', buchung: buchung(datum) }, '2026-11');
    expect(geaendert('2026-12-01').bisMonat).toBe('2026-11');
    expect(geaendert('2026-09-01')).toEqual({ bisMonat: '2026-09', fokus: { buchung: 'b-9' } });
  });

  it('fokussiert nach dem Löschen den Monat, nach einem Konflikt nichts', () => {
    expect(nachladeziel({ art: 'geloescht', buchung: { datum: '2026-12-19' } }, null)).toEqual({
      bisMonat: '2026-12',
      fokus: { monat: '2026-12' },
    });
    expect(nachladeziel({ art: 'veraltet' }, '2026-10')).toEqual({
      bisMonat: '2026-10',
      fokus: null,
    });
  });

  it('lädt weiter, solange das Ziel älter ist und es eine weitere Seite gibt', () => {
    const ziel = { bisMonat: '2026-10', fokus: null };
    expect(mehrNoetig(ziel, '2026-11', '2026-10')).toBe(true);
    expect(mehrNoetig(ziel, null, '2026-10')).toBe(true);
    expect(mehrNoetig(ziel, '2026-10', '2026-09')).toBe(false);
    expect(mehrNoetig(ziel, '2026-11', null)).toBe(false);
    expect(mehrNoetig({ bisMonat: null, fokus: null }, '2026-11', '2026-10')).toBe(false);
  });

  it('nimmt für den Fokus den Monat, sonst den nächstälteren, sonst den letzten', () => {
    const monate = ['2026-12', '2026-10'];
    expect(monatFuerFokus('2026-12', monate)).toBe('2026-12');
    expect(monatFuerFokus('2026-11', monate)).toBe('2026-10');
    expect(monatFuerFokus('2026-09', monate)).toBe('2026-10');
    expect(monatFuerFokus('2026-09', [])).toBeNull();
  });
});
