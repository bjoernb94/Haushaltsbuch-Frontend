import { Platzhalter } from '../../../core/sprache/schluessel';
import { AUSGABE } from '../konto/buchung-testdaten';
import { buchungAngaben, buchungLoeschText } from './buchung-texte';

const text = (schluessel: string, platzhalter?: Platzhalter) =>
  platzhalter ? `${schluessel} ${JSON.stringify(platzhalter)}` : schluessel;

describe('Buchung: Texte', () => {
  it('nennt bei einer Buchung aus dem Auszug Betrag, Datum, Name der Bank und Zweck (BU-4, BU-5)', () => {
    expect(buchungAngaben(AUSGABE, 'EUR', 'de-DE', text)).toEqual([
      { name: 'finanzen.buchung.betrag', wert: '-86,40\u00a0€' },
      { name: 'finanzen.buchung.datum', wert: '14.12.2026' },
      { name: 'finanzen.buchung.nameLautBank', wert: 'SUPERMARKT MUSTERSTADT' },
      { name: 'finanzen.buchung.verwendungszweck', wert: 'Supermarkt Musterstadt' },
    ]);
    const ohne = buchungAngaben(
      { ...AUSGABE, nameLautBank: null, verwendungszweck: null },
      'EUR',
      'de-DE',
      text,
    );
    expect(ohne.map((a) => a.name)).toEqual(['finanzen.buchung.betrag', 'finanzen.buchung.datum']);
  });

  it('fragt beim Löschen mit dem Kontostand vorher und nachher, bei der letzten ohne (BU-3)', () => {
    const vorher = { wert: '-124.80', waehrung: 'EUR' } as const;
    expect(
      buchungLoeschText(
        { kontostandVorher: vorher, kontostandNachher: { wert: '-82.80', waehrung: 'EUR' } },
        'de-DE',
        text,
      ),
    ).toBe('finanzen.buchung.loeschenFolge {"vorher":"-124,80\u00a0€","nachher":"-82,80\u00a0€"}');
    expect(
      buchungLoeschText({ kontostandVorher: vorher, kontostandNachher: null }, 'de-DE', text),
    ).toBe('finanzen.buchung.loeschenLetzte');
  });
});
