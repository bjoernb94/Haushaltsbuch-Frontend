import { IcuTranspiler } from './icu.transpiler';

describe('IcuTranspiler', () => {
  function text(transpiler: IcuTranspiler, value: unknown, params?: Record<string, unknown>) {
    return transpiler.transpile({ value, params, translation: {}, key: 'x' });
  }

  it('setzt benannte Platzhalter ein', () => {
    expect(text(new IcuTranspiler(), 'Hallo {name}!', { name: 'Max' })).toBe('Hallo Max!');
  });

  it('wählt die Pluralform nach den Regeln der aktuellen Sprache', () => {
    const transpiler = new IcuTranspiler();
    const nachricht = '{anzahl, plural, =0 {Keine Verträge} one {# Vertrag} other {# Verträge}}';
    expect(text(transpiler, nachricht, { anzahl: 0 })).toBe('Keine Verträge');
    expect(text(transpiler, nachricht, { anzahl: 1 })).toBe('1 Vertrag');
    expect(text(transpiler, nachricht, { anzahl: 3 })).toBe('3 Verträge');

    transpiler.onLangChanged('en');
    const englisch = '{anzahl, plural, one {# contract} other {# contracts}}';
    expect(text(transpiler, englisch, { anzahl: 1 })).toBe('1 contract');
    expect(text(transpiler, englisch, { anzahl: 2 })).toBe('2 contracts');
  });

  it('wählt nach select', () => {
    const nachricht = '{art, select, monat {pro Monat} other {pro Jahr}}';
    expect(text(new IcuTranspiler(), nachricht, { art: 'monat' })).toBe('pro Monat');
  });

  it('gibt Werte ohne Text unverändert zurück', () => {
    expect(text(new IcuTranspiler(), undefined)).toBeUndefined();
  });
});
