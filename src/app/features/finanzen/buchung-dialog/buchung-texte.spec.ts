import { Platzhalter } from '../../../core/sprache/schluessel';
import { AUSGABE } from '../konto/buchung-testdaten';
import { buchungAngaben, buchungLoeschText, ibanText } from './buchung-texte';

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

  it('nennt die Angaben der Bank, die es gibt, die IBAN in Vierergruppen (#425)', () => {
    const angaben = buchungAngaben(
      {
        ...AUSGABE,
        buchungstext: 'Lastschrift',
        mandat: 'SWM-2019-004711',
        referenz: null,
        gegenIban: 'DE89370400440532013000',
      },
      'EUR',
      'de-DE',
      text,
    );
    expect(angaben.slice(4)).toEqual([
      { name: 'finanzen.buchung.buchungstext', wert: 'Lastschrift' },
      { name: 'finanzen.buchung.mandat', wert: 'SWM-2019-004711' },
      { name: 'finanzen.buchung.gegenIban', wert: 'DE89 3704 0044 0532 0130 00' },
    ]);
    expect(ibanText('NL91 ABNA 0417 1643 00')).toBe('NL91 ABNA 0417 1643 00');
    expect(ibanText('NO9386011117947')).toBe('NO93 8601 1117 947');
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
