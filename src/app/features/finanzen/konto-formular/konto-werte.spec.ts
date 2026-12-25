import { Feldfehler } from '../../../core/api/api';
import { Platzhalter } from '../../../core/sprache/schluessel';
import { GUELTIGE_WERTE, KONTO_DETAILS } from './konto-testdaten';
import {
  aenderungAus,
  ANDERE_BANK,
  anfrageAus,
  bankWert,
  formularFeld,
  ibanGruppiert,
  kontoFehlerText,
  KontoFeld,
  kontoPruefen,
  KontoWerte,
} from './konto-werte';

const werte = (aenderung: Partial<KontoWerte>): KontoWerte => ({ ...GUELTIGE_WERTE, ...aenderung });

/** Gibt Schlüssel und Platzhalter zurück, damit die Tests nicht an den Texten hängen. */
const text = (schluessel: string, platzhalter?: Platzhalter) =>
  platzhalter ? `${schluessel} ${JSON.stringify(platzhalter)}` : schluessel;

const fehlerText = (feld: KontoFeld, fehler: Partial<Feldfehler>, format = 'de-DE') =>
  kontoFehlerText(feld, { feld, code: '', parameter: {}, ...fehler }, format, text);

describe('Konto anlegen: Werte und Anfrage', () => {
  it('unterscheidet bekannte und schon verwendete andere Banken', () => {
    expect(bankWert({ schluessel: 'ING', name: 'ING', lesbareFormate: [] })).toBe('schluessel:ING');
    expect(bankWert({ schluessel: null, name: 'Sparkasse Köln', lesbareFormate: [] })).toBe(
      'name:Sparkasse Köln',
    );
  });

  it('sendet eine bekannte Bank als Schlüssel, eine andere als Namen', () => {
    expect(anfrageAus(GUELTIGE_WERTE)).toEqual({
      bankSchluessel: 'DEUTSCHE_BANK',
      bankName: null,
      name: 'Rücklagen',
      kontotyp: 'TAGESGELD',
      waehrung: 'EUR',
      iban: 'DE89 3704 0044 0532 0130 00',
      zinssatz: '2.25',
    });
    expect(anfrageAus(werte({ bank: 'name:Sparkasse Köln' }))).toMatchObject({
      bankSchluessel: null,
      bankName: 'Sparkasse Köln',
    });
    expect(anfrageAus(werte({ bank: ANDERE_BANK, bankName: '  Volksbank Mitte ' }))).toMatchObject({
      bankSchluessel: null,
      bankName: 'Volksbank Mitte',
    });
  });

  it('sendet beim Girokonto keinen Zinssatz (KA-11), leere Texte als null', () => {
    expect(anfrageAus(werte({ kontotyp: 'GIROKONTO' })).zinssatz).toBeNull();
    expect(anfrageAus(werte({ name: '  ', iban: '' }))).toMatchObject({ name: null, iban: null });
  });
});

describe('Konto anlegen: Prüfung', () => {
  const pruefen = (w: Partial<KontoWerte>) =>
    kontoPruefen(werte(w)).map(({ feld, code }) => `${feld}:${code}`);

  it('ist mit gültigen Werten leer', () => {
    expect(pruefen({})).toEqual([]);
  });

  it('meldet fehlende Pflichtfelder (KA-1), die Feldregeln in der Reihenfolge der OpenAPI', () => {
    expect(pruefen({ bank: '', name: '', kontotyp: '', iban: '' })).toEqual([
      'bankSchluessel:NotNull',
      'iban:NotNull',
      'kontotyp:NotNull',
      'name:NotNull',
    ]);
  });

  it('verlangt den Namen nur bei „Andere Bank …“', () => {
    expect(pruefen({ bank: ANDERE_BANK, bankName: ' ' })).toEqual(['bankName:NotNull']);
    expect(pruefen({ bank: 'name:Sparkasse Köln', bankName: '' })).toEqual([]);
  });

  it('prüft Prüfsumme und Länge der IBAN (KA-4)', () => {
    expect(pruefen({ iban: 'DE98 3704 0044 0532 0130 00' })).toEqual(['iban:Iban']);
    expect(pruefen({ iban: 'DE89 3704 0044 0532 0130 0' })).toEqual(['iban:Iban']);
  });

  it('prüft den Zinssatz wie das Backend, beim Girokonto gar nicht', () => {
    expect(pruefen({ zinssatz: { lesefehler: 'unlesbar', text: 'abc' } })).toEqual([
      'zinssatz:Unlesbar',
    ]);
    expect(pruefen({ zinssatz: '2.255' })).toEqual(['zinssatz:Digits']);
    expect(pruefen({ zinssatz: '100.01' })).toEqual(['zinssatz:DecimalMax']);
    expect(pruefen({ zinssatz: '100' })).toEqual([]);
    expect(pruefen({ zinssatz: null })).toEqual([]);
    expect(
      pruefen({ kontotyp: 'GIROKONTO', zinssatz: { lesefehler: 'unlesbar', text: 'x' } }),
    ).toEqual([]);
  });

  it('ordnet den Namen einer schon verwendeten Bank der Auswahl zu', () => {
    expect(formularFeld('bankName', werte({ bank: ANDERE_BANK }))).toBe('bankName');
    expect(formularFeld('bankName', werte({ bank: 'name:Sparkasse Köln' }))).toBe('bank');
    expect(formularFeld('bankSchluessel', GUELTIGE_WERTE)).toBe('bank');
    expect(formularFeld('inhaberId', GUELTIGE_WERTE)).toBeUndefined();
  });
});

describe('Konto anlegen: Fehlertexte', () => {
  it('Pflichtfelder mit eigenem Text', () => {
    expect(fehlerText('bank', { code: 'NotNull' })).toBe('finanzen.formular.fehler.bank');
    expect(fehlerText('bank', { code: 'GenauEineBank' })).toBe('finanzen.formular.fehler.bank');
    expect(fehlerText('bankName', { code: 'NotNull' })).toBe('finanzen.formular.fehler.bankName');
    expect(fehlerText('name', { code: 'NotNull' })).toBe('finanzen.formular.fehler.name');
    expect(fehlerText('kontotyp', { code: 'NotNull' })).toBe('finanzen.formular.fehler.kontotyp');
    expect(fehlerText('iban', { code: 'NotNull' })).toBe('finanzen.formular.fehler.iban');
  });

  it('Regeln des Backends mit dem Anzeigenamen der Bank (KA-10, KA-12)', () => {
    const bank = { bank: 'ING' };
    expect(fehlerText('bankName', { code: 'BankInAuswahl', parameter: bank })).toBe(
      'finanzen.formular.fehler.bankInAuswahl {"bank":"ING"}',
    );
    expect(fehlerText('iban', { code: 'IbanVergeben' })).toBe(
      'finanzen.formular.fehler.ibanVergeben',
    );
    expect(fehlerText('iban', { code: 'IbanAndererBank', parameter: bank })).toBe(
      'finanzen.formular.fehler.ibanAndererBank {"bank":"ING"}',
    );
    expect(fehlerText('iban', { code: 'IbanNichtVonBank', parameter: bank })).toBe(
      'finanzen.formular.fehler.ibanNichtVonBank',
    );
  });

  it('jeder Fehler am Zinssatz mit Beispiel im Format', () => {
    for (const code of ['Unlesbar', 'Digits', 'DecimalMax', 'KeinZinssatzBeimGirokonto']) {
      expect(fehlerText('zinssatz', { code })).toBe(
        'finanzen.formular.fehler.zinssatz {"beispiel":"2,25"}',
      );
    }
    expect(fehlerText('zinssatz', { code: 'Digits' }, 'en-GB')).toBe(
      'finanzen.formular.fehler.zinssatz {"beispiel":"2.25"}',
    );
  });

  it('sonst der allgemeine Text', () => {
    expect(fehlerText('iban', { code: 'Iban' })).toBeUndefined();
    expect(fehlerText('name', { code: 'Size' })).toBeUndefined();
    expect(fehlerText('bank', { code: 'Size' })).toBeUndefined();
    expect(fehlerText('waehrung', { code: 'ErlaubteWaehrung' })).toBeUndefined();
  });
});

describe('Konto bearbeiten: eingegebener Kontostand (KB-7)', () => {
  const MIT_KONTOSTAND = {
    ...KONTO_DETAILS,
    eingegebenerKontostand: { datum: '2026-12-17', betrag: '1250.00' },
  };
  const codes = (fehler: Feldfehler[]) =>
    fehler.filter((f) => f.feld === 'kontostand').map((f) => f.code);

  it('sendet ihn nur, wenn es ihn gibt, sonst null', () => {
    const w = werte({ kontostand: '-80.5' });
    expect(aenderungAus(w, MIT_KONTOSTAND)).toMatchObject({ version: 3, kontostand: '-80.5' });
    expect(aenderungAus(w, KONTO_DETAILS).kontostand).toBeNull();
  });

  it('verlangt ihn, liest ihn und prüft die Nachkommastellen der Währung', () => {
    expect(codes(kontoPruefen(werte({ kontostand: null }), MIT_KONTOSTAND))).toEqual(['NotNull']);
    expect(
      codes(
        kontoPruefen(werte({ kontostand: { lesefehler: 'unlesbar', text: 'x' } }), MIT_KONTOSTAND),
      ),
    ).toEqual(['Unlesbar']);
    expect(codes(kontoPruefen(werte({ kontostand: '1.234' }), MIT_KONTOSTAND))).toEqual(['Digits']);
    expect(
      codes(kontoPruefen(werte({ kontostand: '1.5', waehrung: 'ISK' }), MIT_KONTOSTAND)),
    ).toEqual(['Nachkommastellen']);
    expect(codes(kontoPruefen(werte({ kontostand: null }), KONTO_DETAILS))).toEqual([]);
  });

  it('nennt im Fehler ein Beispiel in Format und Währung', () => {
    const text_ = (fehler: Partial<Feldfehler>, waehrung = 'EUR') =>
      kontoFehlerText(
        'kontostand',
        { feld: 'kontostand', code: '', parameter: {}, ...fehler },
        'de-DE',
        text,
        waehrung,
      );
    expect(text_({ code: 'NotNull' })).toBe(
      'finanzen.buchung.fehler.kontostand {"beispiel":"1.250,00"}',
    );
    expect(text_({ code: 'Digits' }, 'ISK')).toBe(
      'finanzen.buchung.fehler.kontostand {"beispiel":"1.250"}',
    );
    expect(text_({ code: 'Nachkommastellen', parameter: { stellen: 2 } })).toBeUndefined();
  });
});

describe('ibanGruppiert', () => {
  it('schreibt in Vierergruppen und Großbuchstaben', () => {
    expect(ibanGruppiert('de89370400440532013000')).toBe('DE89 3704 0044 0532 0130 00');
    expect(ibanGruppiert(' DE89  3704 0044')).toBe('DE89 3704 0044');
    expect(ibanGruppiert('DE89')).toBe('DE89');
    expect(ibanGruppiert('')).toBe('');
  });
});
