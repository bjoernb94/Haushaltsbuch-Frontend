import { betragEingabe, betragLesen, betragPlatzhalter, prozentLesen } from './vertrag-werte';

describe('betragLesen', () => {
  it.each([
    ['19,99', 19.99],
    ['19', 19],
    [' 19,5 ', 19.5],
    ['1.234,56', 1234.56],
    ['1.234', 1234],
    ['1.000.000,00', 1000000],
    ['-5,00', -5],
    ['0', 0],
  ])('liest „%s“', (eingabe, wert) => {
    expect(betragLesen(eingabe)).toBe(wert);
  });

  it('rundet nicht, das Backend lehnt zu viele Nachkommastellen ab', () => {
    expect(betragLesen('19,999')).toBe(19.999);
  });

  it.each(['', 'abc', '12.50', '1.23', '1234.567', '1,2,3', '19,', ',5', '19 €', '1e5'])(
    'lehnt „%s“ ab, statt zu raten',
    (eingabe) => {
      expect(betragLesen(eingabe)).toBeNull();
    },
  );

  it('lehnt Beträge ab, die eine JSON-Zahl nicht genau wiedergibt', () => {
    expect(betragLesen('1234567890123,45')).toBe(1234567890123.45);
    expect(betragLesen('12345678901234567,89')).toBeNull();
  });
});

describe('betragEingabe und betragPlatzhalter', () => {
  it('mit den Nachkommastellen der Währung', () => {
    expect(betragEingabe(12.5, 'EUR')).toBe('12,50');
    expect(betragEingabe(12500, 'ISK')).toBe('12500');
    expect(betragPlatzhalter('EUR')).toBe('0,00');
    expect(betragPlatzhalter('ISK')).toBe('0');
  });
});

describe('prozentLesen', () => {
  it.each([
    ['50', 50],
    ['33,3', 33.3],
    [' 100 ', 100],
    ['33,33', 33.33],
    ['0', 0],
    ['150', 150],
  ])('liest „%s“, die Grenzen prüft das Backend', (eingabe, wert) => {
    expect(prozentLesen(eingabe)).toBe(wert);
  });

  it.each(['', 'abc', '33.3', '50 %', ',5', '-5'])('lehnt „%s“ ab', (eingabe) => {
    expect(prozentLesen(eingabe)).toBeNull();
  });
});
