import {
  betragBeispiel,
  betragStellen,
  istLesefehler,
  Zahleingabe,
  zahlEingabeText,
  zahlLesen,
  zahlPlatzhalter,
  zahlWert,
} from './zahl-eingabe';

const unlesbar = (text: string): Zahleingabe => ({ lesefehler: 'unlesbar', text });
const mehrdeutig = (text: string, gemeint: string): Zahleingabe => ({
  lesefehler: 'mehrdeutig',
  text,
  gemeint,
});

describe('zahlLesen', () => {
  describe('Betrag bei de-DE', () => {
    it.each([
      ['19,99', '19.99'],
      ['19', '19'],
      [' 19,5 ', '19.5'],
      [' 19,5\t', '19.5'],
      ['1.234,56', '1234.56'],
      ['1234,56', '1234.56'],
      ['1.234', '1234'],
      ['12.345', '12345'],
      ['1.000.000,00', '1000000'],
      ['-5,00', '-5'],
      ['0', '0'],
      ['-0', '0'],
      [',5', '0.5'],
      ['007', '7'],
      ['0,500', '0.5'],
      ['1234567890123,45', '1234567890123.45'],
    ])('liest „%s“', (eingabe, wert) => {
      expect(zahlLesen(eingabe, 'de-DE', 'betrag')).toBe(wert);
    });

    it('rundet nicht: Zu viele Nachkommastellen lehnt die Prüfung des Werts ab', () => {
      expect(zahlLesen('19,9999', 'de-DE', 'betrag')).toBe('19.9999');
      expect(zahlLesen('1.234,567', 'de-DE', 'betrag')).toBe('1234.567');
    });

    it('liest auch mehr Ziffern, als eine JavaScript-Zahl genau fasst; die Stellen prüft Digits', () => {
      expect(zahlLesen('12345678901234567,89', 'de-DE', 'betrag')).toBe('12345678901234567.89');
      expect(zahlLesen('0,1', 'de-DE', 'betrag')).toBe('0.1');
    });

    it.each([
      'abc',
      '12.50',
      '1.23',
      '1234.567',
      '1.2345',
      '12.34.56',
      '1,2,3',
      '19,',
      '-',
      ',',
      '+5',
      '19 €',
      '€19',
      '19 EUR',
      '1 234,50',
      "1'234,50",
      '1e5',
      '١٢',
    ])('lehnt „%s“ ab, statt zu raten', (eingabe) => {
      expect(zahlLesen(eingabe, 'de-DE', 'betrag')).toEqual(unlesbar(eingabe));
    });

    it.each([
      ['1,234', '1234'],
      ['12,345', '12345'],
      ['999,000', '999000'],
      ['-1,500', '-1500'],
    ])('nennt „%s“ mehrdeutig (auch %s gemeint)', (eingabe, gemeint) => {
      expect(zahlLesen(eingabe, 'de-DE', 'betrag')).toEqual(mehrdeutig(eingabe, gemeint));
    });

    it('leer ist null', () => {
      expect(zahlLesen('', 'de-DE', 'betrag')).toBeNull();
      expect(zahlLesen('   ', 'de-DE', 'betrag')).toBeNull();
    });
  });

  describe.each(['en-GB', 'en-US'])('Betrag bei %s', (format) => {
    it.each([
      ['19.99', '19.99'],
      ['19', '19'],
      ['1,234.56', '1234.56'],
      ['1234.56', '1234.56'],
      ['1,234', '1234'],
      ['1,000,000.00', '1000000'],
      ['-5.00', '-5'],
      ['.5', '0.5'],
      ['0.500', '0.5'],
    ])('liest „%s“', (eingabe, wert) => {
      expect(zahlLesen(eingabe, format, 'betrag')).toBe(wert);
    });

    it.each(['19,99', '12,50', '1.234,56', '1,23', '12,34,56', '19.', '£19', '19 $', '1 234.50'])(
      'lehnt die Schreibweise „%s“ ab',
      (eingabe) => {
        expect(zahlLesen(eingabe, format, 'betrag')).toEqual(unlesbar(eingabe));
      },
    );

    it.each([
      ['1.234', '1234'],
      ['12.345', '12345'],
      ['-1.500', '-1500'],
    ])('nennt „%s“ mehrdeutig (auch %s gemeint)', (eingabe, gemeint) => {
      expect(zahlLesen(eingabe, format, 'betrag')).toEqual(mehrdeutig(eingabe, gemeint));
    });

    it('drei Nachkommastellen ohne mögliche Tausendergruppe sind eindeutig', () => {
      expect(zahlLesen('1234.567', format, 'betrag')).toBe('1234.567');
      expect(zahlLesen('0.125', format, 'betrag')).toBe('0.125');
      expect(zahlLesen('1,234.567', format, 'betrag')).toBe('1234.567');
    });
  });

  describe('Prozent', () => {
    it.each([
      ['de-DE', '33,3', '33.3'],
      ['de-DE', '50', '50'],
      ['de-DE', ' 100 ', '100'],
      ['de-DE', '2,755', '2.755'],
      ['de-DE', ',5', '0.5'],
      ['en-GB', '33.3', '33.3'],
      ['en-US', '2.75', '2.75'],
      ['en-GB', '1.234', '1.234'],
    ])('liest bei %s „%s“; Grenzen prüft das Backend', (format, eingabe, wert) => {
      expect(zahlLesen(eingabe, format, 'prozent')).toBe(wert);
    });

    it.each([
      ['de-DE', '33.3'],
      ['de-DE', '1.000'],
      ['de-DE', '-5'],
      ['de-DE', '50 %'],
      ['en-GB', '33,3'],
      ['en-GB', '1,000'],
    ])('lehnt bei %s „%s“ ab: ohne Tausendertrenner und Minus', (format, eingabe) => {
      expect(zahlLesen(eingabe, format, 'prozent')).toEqual(unlesbar(eingabe));
    });
  });
});

describe('zahlEingabeText', () => {
  it.each([
    ['de-DE', '1234.5', 2, '1.234,50'],
    ['en-GB', '1234.5', 2, '1,234.50'],
    ['en-US', '1234.5', 2, '1,234.50'],
    ['de-DE', '12500', 0, '12.500'],
    ['de-DE', '-5', 2, '-5,00'],
    ['de-DE', '1000000', 2, '1.000.000,00'],
    ['de-DE', '0.1', 2, '0,10'],
    ['de-DE', '52.20', 2, '52,20'],
    ['de-DE', '-0', 2, '0,00'],
    ['de-DE', '12345678901234567.89', 2, '12.345.678.901.234.567,89'],
  ])('zeigt bei %s %s mit %d Stellen als „%s“', (format, wert, stellen, text) => {
    expect(zahlEingabeText(wert, format, 'betrag', stellen)).toBe(text);
  });

  it('rundet nie, damit man sieht, wie die Eingabe gelesen wurde', () => {
    expect(zahlEingabeText('19.9999', 'de-DE', 'betrag', 2)).toBe('19,9999');
    expect(zahlEingabeText('12.5', 'de-DE', 'betrag', 0)).toBe('12,5');
    expect(zahlEingabeText('1.005', 'en-GB', 'betrag', 2)).toBe('1.005');
    expect(zahlEingabeText('0.0000001', 'de-DE', 'betrag', 2)).toBe('0,0000001');
  });

  it('Prozent ohne Tausendertrenner und ohne aufgefüllte Stellen', () => {
    expect(zahlEingabeText('33.3', 'de-DE', 'prozent')).toBe('33,3');
    expect(zahlEingabeText('1000', 'en-GB', 'prozent')).toBe('1000');
  });

  it.each(['de-DE', 'en-GB', 'en-US'])('liest bei %s zurück, was es zeigt', (format) => {
    for (const wert of ['0', '0.5', '19.99', '1234.5', '1234567.89', '-42.1']) {
      expect(zahlLesen(zahlEingabeText(wert, format, 'betrag', 2), format, 'betrag')).toBe(wert);
    }
  });
});

describe('Platzhalter, Beispiele und Werte', () => {
  it('folgen Format und Nachkommastellen der Währung', () => {
    expect(zahlPlatzhalter('de-DE', 2)).toBe('0,00');
    expect(zahlPlatzhalter('en-GB', 2)).toBe('0.00');
    expect(zahlPlatzhalter('de-DE', 0)).toBe('0');
    expect(betragBeispiel('de-DE', 2)).toBe('1.234,50');
    expect(betragBeispiel('en-US', 2)).toBe('1,234.50');
    expect(betragBeispiel('de-DE', 0)).toBe('1.234');
    expect(betragStellen('EUR')).toBe(2);
    expect(betragStellen('ISK')).toBe(0);
    expect(betragStellen('')).toBe(2);
  });

  it('zahlWert schickt nur Dezimal-Strings, Lesefehler und leer als null', () => {
    expect(zahlWert('12.5')).toBe('12.5');
    expect(zahlWert('0')).toBe('0');
    expect(zahlWert(null)).toBeNull();
    expect(zahlWert(unlesbar('abc'))).toBeNull();
    expect(istLesefehler(mehrdeutig('1.234', '1234'))).toBe(true);
    expect(istLesefehler('0')).toBe(false);
  });
});
