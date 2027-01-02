import { BuchungAntwort } from '../../../core/api/api';
import { monatFuerFokus, nachladeziel } from './nach-aenderung';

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
  buchungstext: null,
  mandat: null,
  referenz: null,
  gegenIban: null,
  kategorie: null,
  kategorieHerkunft: null,
});

describe('Nach einer Änderung im Dialog', () => {
  it('wechselt nach dem Erfassen in den Monat der neuen Buchung und fokussiert sie', () => {
    expect(nachladeziel({ art: 'erfasst', buchung: buchung('2026-10-15') })).toEqual({
      monat: '2026-10',
      fokus: { buchung: 'b-9' },
    });
  });

  it('wechselt nach dem Ändern in den Monat des neuen Datums', () => {
    expect(nachladeziel({ art: 'geaendert', buchung: buchung('2023-05-02') })).toEqual({
      monat: '2023-05',
      fokus: { buchung: 'b-9' },
    });
  });

  it('bleibt nach dem Löschen im Monat und fokussiert ihn, nach einem Konflikt nichts', () => {
    expect(nachladeziel({ art: 'geloescht', buchung: { datum: '2026-12-19' } })).toEqual({
      monat: null,
      fokus: { monat: '2026-12' },
    });
    expect(nachladeziel({ art: 'veraltet' })).toEqual({ monat: null, fokus: null });
  });

  it('nimmt für den Fokus den Monat, sonst den nächstälteren, sonst den letzten', () => {
    const monate = ['2026-12', '2026-10'];
    expect(monatFuerFokus('2026-12', monate)).toBe('2026-12');
    expect(monatFuerFokus('2026-11', monate)).toBe('2026-10');
    expect(monatFuerFokus('2026-09', monate)).toBe('2026-10');
    expect(monatFuerFokus('2026-09', [])).toBeNull();
  });
});
