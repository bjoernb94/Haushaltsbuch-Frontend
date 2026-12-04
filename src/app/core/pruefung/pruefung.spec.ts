import { PRUEFREGELN } from '../api/pruefregeln.generated';
import { anfragePruefen, feldPruefen, textBereinigen } from './pruefung';

const EUR = (wert: number | null) => ({ wert, waehrung: 'EUR' });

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
  zahlweise: 'MONATLICH',
  kuendbar: true,
  erinnerungSonderkuendigung: false,
  preise: [{ betrag: EUR(19.99), gueltigAb: '2026-01-01' }],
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
    expect(regeln['preise[].betrag.wert'].regeln.map(({ code }) => code)).toEqual([
      'Digits',
      'NotNull',
    ]);
    expect(regeln['preise[].gueltigAb'].bereinigt).toBeUndefined();
    expect(regeln['preise[].betrag.waehrung'].bereinigt).toBeUndefined();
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
    expect(vertrag('preise[].betrag.wert', 19.99)).toEqual([]);
    expect(vertrag('preise[].betrag.wert', 19.999)).toEqual(['Digits']);
    expect(vertrag('preise[].betrag.wert', 1.1)).toEqual([]);
    expect(vertrag('preise[].betrag.wert', -0.5)).toEqual([]);
    expect(vertrag('preise[].betrag.wert', 0)).toEqual([]);
    expect(vertrag('preise[].betrag.wert', 1e16)).toEqual([]);
    expect(vertrag('preise[].betrag.wert', 1e17)).toEqual(['Digits']);
    expect(vertrag('preise[].betrag.wert', 1e-7)).toEqual(['Digits']);
    expect(vertrag('anteilProzent', 33.3)).toEqual([]);
    expect(vertrag('anteilProzent', 33.33)).toEqual(['Digits']);
  });

  it('Wertebereiche: DecimalMin/-Max mit und ohne inclusive, Min/Max', () => {
    expect(vertrag('anteilProzent', 1)).toEqual([]);
    expect(vertrag('anteilProzent', 0.5)).toEqual(['DecimalMin']);
    expect(vertrag('anteilProzent', 100.1)).toEqual(['DecimalMax']);
    const prozent = PRUEFREGELN.VertragAnfrage['preissteigerung.prozent'];
    expect(feldPruefen(prozent, 0).map(({ code }) => code)).toEqual(['DecimalMin']);
    expect(feldPruefen(prozent, 0.01)).toEqual([]);
    expect(feldPruefen(prozent, 100)).toEqual([]);
    expect(vertrag('kuendigungsfristMonate', 0)).toEqual([]);
    expect(vertrag('kuendigungsfristMonate', 24)).toEqual([]);
    expect(vertrag('kuendigungsfristMonate', 25)).toEqual(['Max']);
    expect(vertrag('kuendigungsfristMonate', -1)).toEqual(['Min']);
    expect(vertrag('kuendigungsfristMonate', null)).toEqual([]);
  });

  it('PlausiblesDatum: Grenzen gehören dazu', () => {
    expect(vertrag('beginn', '1900-01-01')).toEqual([]);
    expect(vertrag('beginn', '2199-12-31')).toEqual([]);
    expect(vertrag('beginn', '1899-12-31')).toEqual(['PlausiblesDatum']);
    expect(vertrag('beginn', '2200-01-01')).toEqual(['PlausiblesDatum']);
    expect(vertrag('laufzeitende', null)).toEqual([]);
  });

  it('PositiverBetrag und ErlaubteWaehrung', () => {
    expect(vertrag('preise[].betrag', EUR(0.01))).toEqual([]);
    expect(vertrag('preise[].betrag', EUR(0))).toEqual(['PositiverBetrag']);
    expect(vertrag('preise[].betrag', EUR(-5))).toEqual(['PositiverBetrag']);
    expect(vertrag('preise[].betrag', EUR(null))).toEqual([]);
    expect(vertrag('preise[].betrag.waehrung', 'USD')).toEqual(['ErlaubteWaehrung']);
    expect(vertrag('preise[].betrag.waehrung', 'EUR')).toEqual([]);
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
          { betrag: EUR(19.99), gueltigAb: '2026-01-01' },
          { betrag: EUR(0), gueltigAb: '1800-01-01' },
          null,
        ],
        einmalkosten: [{ bezeichnung: '', betrag: null, faelligAm: '2026-02-01' }],
      }),
    ).toEqual([
      { feld: 'anbieter', code: 'NotNull', parameter: {} },
      { feld: 'einmalkosten[0].betrag', code: 'NotNull', parameter: {} },
      { feld: 'einmalkosten[0].bezeichnung', code: 'NotNull', parameter: {} },
      { feld: 'preise[2]', code: 'NotNull', parameter: {} },
      { feld: 'preise[1].betrag', code: 'PositiverBetrag', parameter: {} },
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
        preissteigerung: { art: 'PROZENT', rhythmus: null, naechsteAm: '2027-01-01', prozent: 0 },
      }).map(({ feld, code }) => `${feld} ${code}`),
    ).toEqual(['preissteigerung.prozent DecimalMin', 'preissteigerung.rhythmus NotNull']);
  });

  it('fehlende Felder zählen als null', () => {
    expect(
      anfragePruefen('AnmeldungAnfrage', {}).map(({ feld, code }) => `${feld} ${code}`),
    ).toEqual(['email NotNull', 'passwort NotEmpty']);
  });
});
