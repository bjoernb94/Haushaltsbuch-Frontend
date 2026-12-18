import { feldfehlerText } from './feldfehler-texte';

describe('feldfehlerText', () => {
  it.each([
    ['NotNull', {}, 'Bitte fülle dieses Feld aus.'],
    ['NotEmpty', {}, 'Bitte fülle dieses Feld aus.'],
    ['Size', { max: 200 }, 'Höchstens 200 Zeichen.'],
    ['Size', { min: 0, max: 200 }, 'Höchstens 200 Zeichen.'],
    ['Size', { min: 8 }, 'Mindestens 8 Zeichen.'],
    ['Size', { min: 2, max: 5 }, 'Bitte 2 bis 5 Zeichen.'],
    ['Email', { regexp: '.+' }, 'Bitte gib eine gültige E-Mail-Adresse ein.'],
    ['Min', { value: 0 }, 'Mindestens 0.'],
    ['Max', { value: 24 }, 'Höchstens 24.'],
    ['DecimalMin', { value: '1' }, 'Mindestens 1.'],
    ['DecimalMin', { value: '0', inclusive: false }, 'Bitte eine Zahl größer als 0.'],
    ['DecimalMax', { value: '99.5' }, 'Höchstens 99,5.'],
    ['DecimalMax', { value: '100', inclusive: false }, 'Bitte eine Zahl kleiner als 100.'],
    ['Digits', { integer: 3, fraction: 2 }, 'Höchstens 2 Nachkommastellen.'],
    ['Digits', { integer: 3, fraction: 0 }, 'Bitte ohne Nachkommastellen.'],
    [
      'PlausiblesDatum',
      { von: '1900-01-01', bis: '2199-12-31' },
      'Bitte gib ein Datum zwischen dem 01.01.1900 und dem 31.12.2199 ein.',
    ],
    ['Positive', {}, 'Der Wert muss größer als 0 sein.'],
    ['ErlaubteWaehrung', { waehrungen: ['EUR'] }, 'Diese Währung ist nicht möglich.'],
    ['ErlaubteSprache', { sprachen: ['de', 'en'] }, 'Bitte prüfe diese Eingabe.'],
    ['ErlaubtesFormat', { formate: ['de-DE'] }, 'Bitte prüfe diese Eingabe.'],
    ['Nachkommastellen', { stellen: 0 }, 'Bitte ohne Nachkommastellen eingeben.'],
    ['Nachkommastellen', { stellen: 2 }, 'Höchstens 2 Nachkommastellen.'],
  ])('%s %o', (code, parameter, text) => {
    expect(feldfehlerText({ code, parameter })).toBe(text);
  });

  it('schreibt Zahlen und Daten der Grenzen im Format', () => {
    const text = (code: string, parameter: Record<string, unknown>, format: string) =>
      feldfehlerText({ code, parameter }, format);
    expect(text('DecimalMax', { value: '99999999.99' }, 'en-GB')).toBe('Höchstens 99,999,999.99.');
    expect(text('DecimalMax', { value: '99999999.99' }, 'de-DE')).toBe('Höchstens 99.999.999,99.');
    expect(text('DecimalMin', { value: '0.01' }, 'en-US')).toBe('Mindestens 0.01.');
    expect(text('PlausiblesDatum', { von: '1900-01-01', bis: '2199-12-31' }, 'en-US')).toBe(
      'Bitte gib ein Datum zwischen dem 01/01/1900 und dem 12/31/2199 ein.',
    );
  });

  it('hat für Regeln über mehrere Felder und unbekannte Codes einen allgemeinen Text', () => {
    expect(feldfehlerText({ code: 'LaufzeitendeNachBeginn', parameter: {} })).toBe(
      'Bitte prüfe diese Eingabe.',
    );
    expect(feldfehlerText({ code: 'toString', parameter: {} })).toBe('Bitte prüfe diese Eingabe.');
  });
});
