import { PRUEFREGELN } from '../api/pruefregeln.generated';
import { anfragePruefen, feldPruefen, nachkommastellenPruefen, textBereinigen } from './pruefung';

/** Codes der verletzten Regeln eines Felds der Vertragsanfrage. */
function vertrag(pfad: string, wert: unknown): string[] {
  return feldPruefen(PRUEFREGELN.VertragAnfrage[pfad], wert).map(({ code }) => code);
}

function registrierung(pfad: string, wert: unknown): string[] {
  return feldPruefen(PRUEFREGELN.RegistrierungAnfrage[pfad], wert).map(({ code }) => code);
}

/** Gültige Vertragsanfrage; Tests ändern einzelne Felder. */
const GUELTIG = {
  anbieter: 'Netflix',
  kategorieId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  beginn: '2026-01-01',
  waehrung: 'EUR',
  zahlweise: 'MONATLICH',
  kuendbar: true,
  erinnerungSonderkuendigung: false,
  preise: [{ betrag: '19.99', gueltigAb: '2026-01-01' }],
  einmalkosten: [],
};

describe('Prüfregeln aus der OpenAPI', () => {
  it('enthalten die Regeln je Feld, auch in Listen und verschachtelten Objekten', () => {
    const regeln = PRUEFREGELN.VertragAnfrage;
    expect(regeln['anbieter']).toEqual({
      bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: { max: 200 } },
      ],
    });
    expect(regeln['preise[]'].regeln.map(({ code }) => code)).toEqual(['NotNull']);
    expect(regeln['preise[].betrag'].regeln.map(({ code }) => code)).toEqual([
      'Dezimalzahl',
      'Digits',
      'NotNull',
      'Positive',
    ]);
    expect(regeln['preise[].gueltigAb'].bereinigt).toBeUndefined();
    expect(regeln['waehrung'].regeln.map(({ code }) => code)).toEqual([
      'ErlaubteWaehrung',
      'NotNull',
    ]);
    expect(PRUEFREGELN.BuchungAnfrage['betrag'].regeln.map(({ code }) => code)).toContain(
      'OhneVorzeichen',
    );
    expect(PRUEFREGELN.RegistrierungAnfrage['email'].bereinigt).toBe(true);
    expect(PRUEFREGELN.RegistrierungAnfrage['passwort'].bereinigt).toBeUndefined();
  });
});

describe('textBereinigen', () => {
  it('entfernt Leerraum am Rand wie strip() in Java, leer wird null', () => {
    expect(textBereinigen('  Netflix \t')).toBe('Netflix');
    expect(textBereinigen(' \n  ')).toBeNull();
    expect(textBereinigen('')).toBeNull();
    expect(textBereinigen('a  b')).toBe('a  b');
  });

  it('lässt geschützte Leerzeichen stehen wie Java (anders als trim())', () => {
    expect(textBereinigen(' ')).toBe(' ');
    expect(textBereinigen(' a ')).toBe('a ');
  });
});

describe('feldPruefen', () => {
  it('Pflichttext: leer oder nur Leerzeichen fehlt, Länge zählt bereinigt', () => {
    expect(vertrag('anbieter', null)).toEqual(['NotNull']);
    expect(vertrag('anbieter', '   ')).toEqual(['NotNull']);
    expect(vertrag('anbieter', ' ' + 'x'.repeat(200) + ' ')).toEqual([]);
    expect(vertrag('anbieter', 'x'.repeat(201))).toEqual(['Size']);
    expect(vertrag('bezeichnung', '')).toEqual([]);
  });

  it('Passwort bleibt unbereinigt: nur ein leeres fehlt', () => {
    const passwort = (wert: unknown) =>
      feldPruefen(PRUEFREGELN.RegistrierungAnfrage['passwort'], wert).map(({ code }) => code);
    expect(passwort('')).toEqual(['NotEmpty']);
    expect(passwort(null)).toEqual(['NotEmpty']);
    expect(passwort('   ')).toEqual([]);
    expect(passwort(' '.repeat(256))).toEqual(['Size']);
  });

  it('E-Mail mit dem Muster des Backends', () => {
    expect(registrierung('email', 'max@example.org')).toEqual([]);
    expect(registrierung('email', ' max@example.org ')).toEqual([]);
    expect(registrierung('email', 'a@localhost')).toEqual(['Email']);
    expect(registrierung('email', 'a@müller.de')).toEqual(['Email']);
    expect(registrierung('email', ' ')).toEqual(['NotNull']);
  });

  it('Listen: NotEmpty, Size und NotNull je Eintrag', () => {
    expect(vertrag('preise', [])).toEqual(['NotEmpty']);
    expect(vertrag('preise', null)).toEqual(['NotEmpty']);
    expect(vertrag('preise', new Array(1201).fill({}))).toEqual(['Size']);
    expect(vertrag('einmalkosten', [])).toEqual([]);
    expect(vertrag('preise[]', null)).toEqual(['NotNull']);
  });

  it('Digits wie BigDecimal: Stellen vor und nach dem Komma', () => {
    expect(vertrag('preise[].betrag', '19.99')).toEqual([]);
    expect(vertrag('preise[].betrag', '19.999')).toEqual(['Digits']);
    expect(vertrag('preise[].betrag', '1.1')).toEqual([]);
    // Nullen am Ende zählen nicht, wie stripTrailingZeros().
    expect(vertrag('preise[].betrag', '19.9900')).toEqual([]);
    // Digits allein; kleiner oder gleich 0 meldet zusätzlich Positive.
    expect(vertrag('preise[].betrag', '-0.5')).toEqual(['Positive']);
    expect(vertrag('preise[].betrag', '0')).toEqual(['Positive']);
    expect(vertrag('preise[].betrag', '0.00')).toEqual(['Positive']);
    expect(vertrag('preise[].betrag', '99999999999999999.99')).toEqual([]);
    expect(vertrag('preise[].betrag', '100000000000000000')).toEqual(['Digits']);
    expect(vertrag('preise[].betrag', '0.0000001')).toEqual(['Digits']);
    expect(vertrag('anteilProzent', '33.3')).toEqual([]);
    expect(vertrag('anteilProzent', '33.33')).toEqual(['Digits']);
  });

  it('Dezimalzahl: nur die Schreibweise der API, die übrigen Regeln übergehen den Wert', () => {
    expect(vertrag('preise[].betrag', '1234.50')).toEqual([]);
    expect(vertrag('preise[].betrag', '1,5')).toEqual(['Dezimalzahl']);
    expect(vertrag('preise[].betrag', '1e5')).toEqual(['Dezimalzahl']);
    expect(vertrag('preise[].betrag', ' 5')).toEqual(['Dezimalzahl']);
    expect(vertrag('anteilProzent', '150.55')).toEqual(['DecimalMax', 'Digits']);
  });

  it('Datum: nur ISO-Daten', () => {
    expect(vertrag('beginn', '2026-01-01')).toEqual([]);
    expect(vertrag('beginn', '01.01.2026')).toEqual(['Datum']);
  });

  it('Wertebereiche: DecimalMin/-Max mit und ohne inclusive, Min/Max', () => {
    expect(vertrag('anteilProzent', '1')).toEqual([]);
    expect(vertrag('anteilProzent', '1.0')).toEqual([]);
    expect(vertrag('anteilProzent', '0.5')).toEqual(['DecimalMin']);
    expect(vertrag('anteilProzent', '100.1')).toEqual(['DecimalMax']);
    expect(vertrag('anteilProzent', '100')).toEqual([]);
    const prozent = PRUEFREGELN.VertragAnfrage['preissteigerung.prozent'];
    expect(feldPruefen(prozent, '0').map(({ code }) => code)).toEqual(['DecimalMin']);
    expect(feldPruefen(prozent, '0.01')).toEqual([]);
    expect(feldPruefen(prozent, '100')).toEqual([]);
    expect(vertrag('kuendigungsfristMonate', 0)).toEqual([]);
    expect(vertrag('kuendigungsfristMonate', 24)).toEqual([]);
    expect(vertrag('kuendigungsfristMonate', 25)).toEqual(['Max']);
    expect(vertrag('kuendigungsfristMonate', -1)).toEqual(['Min']);
    expect(vertrag('kuendigungsfristMonate', null)).toEqual([]);
  });

  it('Size ohne Grenzen und DecimalMax ohne inclusive wie im Backend', () => {
    const codes = (
      code: 'Size' | 'DecimalMax',
      parameter: Record<string, unknown>,
      wert: unknown,
    ) => feldPruefen({ regeln: [{ code, parameter }] }, wert).map((r) => r.code);
    expect(codes('Size', {}, '')).toEqual([]);
    expect(codes('Size', {}, 'x'.repeat(10_000))).toEqual([]);
    expect(codes('DecimalMax', { value: '100', inclusive: false }, 100)).toEqual(['DecimalMax']);
    expect(codes('DecimalMax', { value: '100', inclusive: false }, 99.99)).toEqual([]);
  });

  it('prüft Einträge einer Liste nicht, wenn statt der Liste etwas anderes kommt', () => {
    expect(
      anfragePruefen('VertragAnfrage', { ...GUELTIG, preise: null }).map(({ feld }) => feld),
    ).toEqual(['preise']);
  });

  it('PlausiblesDatum: Grenzen gehören dazu', () => {
    expect(vertrag('beginn', '1900-01-01')).toEqual([]);
    expect(vertrag('beginn', '2199-12-31')).toEqual([]);
    expect(vertrag('beginn', '1899-12-31')).toEqual(['PlausiblesDatum']);
    expect(vertrag('beginn', '2200-01-01')).toEqual(['PlausiblesDatum']);
    expect(vertrag('laufzeitende', null)).toEqual([]);
  });

  it('PositiveOrZero: 0 und mehr, ohne Wert nur NotNull', () => {
    const position = (wert: unknown) =>
      feldPruefen(PRUEFREGELN.KontoimportEntscheidungen['dateien[].einzeln[].position'], wert).map(
        ({ code }) => code,
      );
    expect(position(0)).toEqual([]);
    expect(position(3)).toEqual([]);
    expect(position(-1)).toEqual(['PositiveOrZero']);
    expect(position(null)).toEqual(['NotNull']);
  });

  it('Positive und ErlaubteWaehrung', () => {
    expect(vertrag('preise[].betrag', 0.01)).toEqual([]);
    expect(vertrag('preise[].betrag', 0)).toEqual(['Positive']);
    expect(vertrag('preise[].betrag', -5)).toEqual(['Positive']);
    expect(vertrag('preise[].betrag', null)).toEqual(['NotNull']);
    expect(vertrag('waehrung', 'JPY')).toEqual(['ErlaubteWaehrung']);
    expect(vertrag('waehrung', 'ISK')).toEqual([]);
  });

  it('OhneVorzeichen wie im Backend: „-42“ meldet dazu Positive', () => {
    const betrag = (wert: unknown) =>
      feldPruefen(PRUEFREGELN.BuchungAnfrage['betrag'], wert).map(({ code }) => code);
    expect(betrag('42.00')).toEqual([]);
    expect(betrag('-42')).toEqual(['OhneVorzeichen', 'Positive']);
    expect(betrag(null)).toEqual(['NotNull']);
  });

  it('ErlaubteSprache und ErlaubtesFormat', () => {
    expect(registrierung('sprache', 'en')).toEqual([]);
    expect(registrierung('sprache', 'fr')).toEqual(['ErlaubteSprache']);
    expect(registrierung('sprache', null)).toEqual(['NotNull']);
    expect(registrierung('format', 'en-US')).toEqual([]);
    expect(registrierung('format', 'fr-FR')).toEqual(['ErlaubtesFormat']);
    expect(registrierung('format', null)).toEqual(['NotNull']);
  });

  it('Iban wie im Backend: Leerzeichen und Kleinbuchstaben erlaubt, deutsche mit 22 Zeichen, Prüfsumme', () => {
    const iban = (wert: unknown) =>
      feldPruefen(PRUEFREGELN.BankkontoAnfrage['iban'], wert).map(({ code }) => code);
    expect(iban('DE89370400440532013000')).toEqual([]);
    expect(iban(' de89 3704 0044 0532 0130 00 ')).toEqual([]);
    expect(iban('GB82 WEST 1234 5698 7654 32')).toEqual([]);
    expect(iban('CH9300762011623852957')).toEqual([]);
    // Zahlendreher: Prüfsumme falsch.
    expect(iban('DE98370400440532013000')).toEqual(['Iban']);
    // Deutsche IBAN mit 21 Zeichen, auch wenn die Prüfsumme stimmen könnte.
    expect(iban('DE8937040044053201300')).toEqual(['Iban']);
    expect(iban('DE89-3704-0044-0532-0130-00')).toEqual(['Iban']);
    expect(iban(null)).toEqual(['NotNull']);
    expect(iban('  ')).toEqual(['NotNull']);
  });
});

describe('nachkommastellenPruefen', () => {
  it('erlaubt so viele Nachkommastellen, wie die Währung hat (ISK keine)', () => {
    expect(nachkommastellenPruefen('betrag', '12.5', 'EUR')).toEqual([]);
    expect(nachkommastellenPruefen('betrag', '12500', 'ISK')).toEqual([]);
    expect(nachkommastellenPruefen('betrag', '12500.5', 'ISK')).toEqual([
      { feld: 'betrag', code: 'Nachkommastellen', parameter: { stellen: 0 } },
    ]);
    expect(nachkommastellenPruefen('preise[1].betrag', '1.005', 'EUR')).toEqual([
      { feld: 'preise[1].betrag', code: 'Nachkommastellen', parameter: { stellen: 2 } },
    ]);
  });

  it('prüft ohne Betrag oder ohne Währung nichts', () => {
    expect(nachkommastellenPruefen('betrag', null, 'ISK')).toEqual([]);
    expect(nachkommastellenPruefen('betrag', '0.5', null)).toEqual([]);
  });
});

describe('anfragePruefen', () => {
  it('eine gültige Anfrage hat keine Fehler', () => {
    expect(anfragePruefen('VertragAnfrage', GUELTIG)).toEqual([]);
  });

  it('meldet Feldfehler mit Pfaden wie das Backend, auch mit Index', () => {
    expect(
      anfragePruefen('VertragAnfrage', {
        ...GUELTIG,
        anbieter: ' ',
        preise: [
          { betrag: '19.99', gueltigAb: '2026-01-01' },
          { betrag: '0', gueltigAb: '1800-01-01' },
          null,
        ],
        einmalkosten: [{ bezeichnung: '', betrag: null, faelligAm: '2026-02-01' }],
      }),
    ).toEqual([
      { feld: 'anbieter', code: 'NotNull', parameter: {} },
      { feld: 'einmalkosten[0].betrag', code: 'NotNull', parameter: {} },
      { feld: 'einmalkosten[0].bezeichnung', code: 'NotNull', parameter: {} },
      { feld: 'preise[2]', code: 'NotNull', parameter: {} },
      { feld: 'preise[1].betrag', code: 'Positive', parameter: {} },
      {
        feld: 'preise[1].gueltigAb',
        code: 'PlausiblesDatum',
        parameter: { bis: '2199-12-31', von: '1900-01-01' },
      },
    ]);
  });

  it('prüft Felder fehlender Objekte nicht, wie @Valid im Backend', () => {
    expect(anfragePruefen('VertragAnfrage', { ...GUELTIG, preissteigerung: null })).toEqual([]);
    expect(
      anfragePruefen('VertragAnfrage', {
        ...GUELTIG,
        preissteigerung: { art: 'PROZENT', rhythmus: null, naechsteAm: '2027-01-01', prozent: '0' },
      }).map(({ feld, code }) => `${feld} ${code}`),
    ).toEqual(['preissteigerung.prozent DecimalMin', 'preissteigerung.rhythmus NotNull']);
  });

  it('fehlende Felder zählen als null', () => {
    expect(
      anfragePruefen('AnmeldungAnfrage', {}).map(({ feld, code }) => `${feld} ${code}`),
    ).toEqual(['email NotNull', 'passwort NotEmpty']);
  });
});
