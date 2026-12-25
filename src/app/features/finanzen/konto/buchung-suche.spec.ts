import { betragAnfang, buchungssuche, datumAnfang } from './buchung-suche';

describe('buchungssuche', () => {
  it('findet „1.234,50“ (Deutsch) und „1,234.50“ (Englisch) gleich', () => {
    expect(buchungssuche('1.234,50', 'de-DE')).toEqual({ suche: '1.234,50', betrag: '1234.50' });
    expect(buchungssuche('1,234.50', 'en-GB')).toEqual({ suche: '1,234.50', betrag: '1234.50' });
    expect(buchungssuche('1,234.50', 'en-US')).toEqual({ suche: '1,234.50', betrag: '1234.50' });
  });

  it('schickt Text immer, Betrag und Datum nur, wenn sie sich lesen lassen', () => {
    expect(buchungssuche('Supermarkt', 'de-DE')).toEqual({ suche: 'Supermarkt' });
    expect(buchungssuche('  42 ', 'de-DE')).toEqual({ suche: '42', betrag: '42' });
    expect(buchungssuche('18.12.2026', 'de-DE')).toEqual({
      suche: '18.12.2026',
      datum: '2026-12-18',
    });
    // Wie das Backend-Beispiel: ein Jahr ist auch der Anfang eines Betrags.
    expect(buchungssuche('2026', 'de-DE')).toEqual({
      suche: '2026',
      betrag: '2026',
      datum: '2026',
    });
  });

  it('ist leer null, dann wird geblättert', () => {
    expect(buchungssuche('', 'de-DE')).toBeNull();
    expect(buchungssuche('   ', 'de-DE')).toBeNull();
  });
});

describe('betragAnfang', () => {
  it.each([
    ['42', 'de-DE', '42'],
    ['42,', 'de-DE', '42.'],
    ['42,5', 'de-DE', '42.5'],
    ['86,40', 'de-DE', '86.40'],
    ['-62,10', 'de-DE', '62.10'],
    ['−62,10', 'de-DE', '62.10'],
    ['1.234', 'de-DE', '1234'],
    ['1234,50', 'de-DE', '1234.50'],
    ['86.40', 'en-GB', '86.40'],
    ['1,234', 'en-GB', '1234'],
  ])('„%s“ (%s) wird %s', (text, format, betrag) => {
    expect(betragAnfang(text, format)).toBe(betrag);
  });

  it.each([
    ['12.50', 'de-DE'],
    ['42,505', 'de-DE'],
    ['18.12.2026', 'de-DE'],
    ['1.234', 'en-GB'],
    ['42 €', 'de-DE'],
    ['Miete', 'de-DE'],
  ])('„%s“ (%s) ist kein Betrag', (text, format) => {
    expect(betragAnfang(text, format)).toBeNull();
  });
});

describe('datumAnfang', () => {
  it.each([
    ['18.12.2026', 'de-DE', '2026-12-18'],
    ['1.2.2026', 'de-DE', '2026-02-01'],
    ['18/12/2026', 'en-GB', '2026-12-18'],
    ['12/18/2026', 'en-US', '2026-12-18'],
    ['12.2026', 'de-DE', '2026-12'],
    ['12/2026', 'en-US', '2026-12'],
    ['2026', 'en-GB', '2026'],
  ])('„%s“ (%s) wird %s', (text, format, datum) => {
    expect(datumAnfang(text, format)).toBe(datum);
  });

  it.each([
    ['18.12.', 'de-DE'],
    ['18/12/2026', 'en-US'],
    ['13.2026', 'de-DE'],
    ['18.12.2026', 'en-GB'],
    ['202', 'de-DE'],
  ])('„%s“ (%s) ist kein Datum', (text, format) => {
    expect(datumAnfang(text, format)).toBeNull();
  });
});
