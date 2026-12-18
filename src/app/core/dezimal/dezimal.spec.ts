import {
  achsenGrenzen,
  dezimalKanonisch,
  dezimalLage,
  dezimalStellen,
  dezimalVergleichen,
  istDezimal,
  istNegativ,
  nachkommastellen,
  ohneVorzeichen,
} from './dezimal';

describe('Dezimalwerte', () => {
  it('erkennt die Schreibweise der API', () => {
    for (const wert of ['0', '-3', '1234.50', '0.0000001', '12345678901234567.89']) {
      expect(istDezimal(wert)).toBe(true);
    }
    for (const wert of ['', ' 1', '1,5', '1e5', '+1', '.5', '5.', '1.234.5', 12.5, null]) {
      expect(istDezimal(wert)).toBe(false);
    }
  });

  it.each([
    ['1234.50', '1234.5'],
    ['007.50', '7.5'],
    ['-0', '0'],
    ['0.00', '0'],
    ['-12.500', '-12.5'],
    ['100', '100'],
    ['0.0000001', '0.0000001'],
    ['12345678901234567.89', '12345678901234567.89'],
  ])('schreibt „%s“ kanonisch als „%s“', (wert, kanonisch) => {
    expect(dezimalKanonisch(wert)).toBe(kanonisch);
  });

  it('vergleicht genau, ohne Umweg über number', () => {
    expect(dezimalVergleichen('39.90', '34.9')).toBe(1);
    // Als Text wäre „9.99“ größer als „10“.
    expect(dezimalVergleichen('9.99', '10')).toBe(-1);
    expect(dezimalVergleichen('1.50', '1.5')).toBe(0);
    expect(dezimalVergleichen('-0', '0')).toBe(0);
    // Als number wären beide gleich.
    expect(dezimalVergleichen('12345678901234567.89', '12345678901234567.88')).toBe(1);
  });

  it('kennt Vorzeichen', () => {
    expect(istNegativ('-86.40')).toBe(true);
    expect(istNegativ('-0')).toBe(false);
    expect(istNegativ('3450')).toBe(false);
    expect(ohneVorzeichen('-86.40')).toBe('86.40');
    expect(ohneVorzeichen('86.40')).toBe('86.40');
  });

  it.each([
    ['12.50', 2, 1],
    ['0.05', -1, 2],
    ['0', 1, 0],
    ['0.00', 1, 0],
    ['100', 3, 0],
    ['1000.000', 4, 0],
    ['99999999999999999.99', 17, 2],
    ['-1.005', 1, 3],
  ])(
    'zählt Stellen von „%s“ wie @Digits: %d vor, %d nach dem Komma',
    (wert, vorKomma, nachKomma) => {
      expect(dezimalStellen(wert)).toEqual({ vorKomma, nachKomma });
      expect(nachkommastellen(wert)).toBe(nachKomma);
    },
  );

  it('gibt nur zum Zeichnen eine Lage zwischen den Grenzen', () => {
    expect(dezimalLage('10', '10', '20')).toBe(0);
    expect(dezimalLage('15', '10', '20')).toBe(0.5);
    expect(dezimalLage('20', '10', '20')).toBe(1);
    expect(dezimalLage('5', '5', '5')).toBe(0);
  });

  it('setzt die Achse um die Werte, bei einem Wert 10 % darunter und darüber', () => {
    expect(achsenGrenzen(['34.90', '29.9', '39.90'])).toEqual({ min: '29.9', max: '39.9' });
    expect(achsenGrenzen(['50.00', '50'])).toEqual({ min: '45', max: '55' });
  });
});
