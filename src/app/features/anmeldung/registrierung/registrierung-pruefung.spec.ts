import { Feldfehler, Passwortregel } from '../../../core/api/api';
import { testText } from '../../../core/sprache/sprache-testdaten';
import {
  registrierungAnfrage,
  registrierungFehlerText,
  registrierungFeld,
  registrierungPruefen,
  RegistrierungWerte,
} from './registrierung-pruefung';

const GUELTIG: RegistrierungWerte = {
  email: 'max@beispiel.de',
  passwort: 'Geheim12!',
  name: 'Muster',
  vorname: 'Max',
};

const REGELN: Passwortregel[] = [
  { code: 'Size', parameter: { min: 8 } },
  { code: 'Grossbuchstaben', parameter: { min: 1 } },
];

const felder = (fehler: Feldfehler[]) => fehler.map((f) => `${f.feld}:${f.code}`);

describe('registrierungAnfrage', () => {
  it('schickt die Sprache der Oberfläche und das Format zu ihr mit', () => {
    expect(registrierungAnfrage({ ...GUELTIG, vorname: ' Max ' }, 'en')).toEqual({
      email: 'max@beispiel.de',
      passwort: 'Geheim12!',
      name: 'Muster',
      vorname: 'Max',
      sprache: 'en',
      format: 'en-GB',
    });
    expect(registrierungAnfrage(GUELTIG, 'de')).toMatchObject({ sprache: 'de', format: 'de-DE' });
  });
});

describe('registrierungPruefen', () => {
  it('lässt gültige Daten durch', () => {
    expect(registrierungPruefen(GUELTIG, REGELN, 'de')).toEqual([]);
  });

  it('prüft mit den Feldregeln der Anfrage, Leerraum zählt als leer', () => {
    const fehler = registrierungPruefen(
      { ...GUELTIG, email: 'max@', name: ' ', vorname: '' },
      REGELN,
      'de',
    );
    expect(felder(fehler)).toEqual(['email:Email', 'name:NotNull', 'vorname:NotNull']);
  });

  it('prüft das Passwort mit der Richtlinie', () => {
    expect(felder(registrierungPruefen({ ...GUELTIG, passwort: 'geheim' }, REGELN, 'de'))).toEqual([
      'passwort:Size',
      'passwort:Grossbuchstaben',
    ]);
    expect(felder(registrierungPruefen({ ...GUELTIG, passwort: '' }, REGELN, 'de'))).toEqual([
      'passwort:NotEmpty',
    ]);
  });

  it('ordnet Pfade den Feldern zu', () => {
    expect(registrierungFeld('email')).toBe('email');
    expect(registrierungFeld('haushalt')).toBeUndefined();
  });

  it('hat eigene Texte für Pflichtfelder, vergebene E-Mail-Adresse und Passwort', () => {
    const text = (
      feld: Parameters<typeof registrierungFehlerText>[0],
      code: string,
      parameter = {},
    ) => registrierungFehlerText(feld, { feld, code, parameter }, testText);
    expect(text('vorname', 'NotNull')).toBe('Bitte gib deinen Vornamen ein.');
    expect(text('email', 'EMAIL_BEREITS_VERGEBEN')).toBe(
      'Für diese E-Mail-Adresse gibt es bereits ein Konto.',
    );
    expect(text('passwort', 'Size', { max: 255 })).toBe(
      'Das Passwort darf höchstens 255 Zeichen lang sein.',
    );
    expect(text('passwort', 'Ziffern', { min: 2 })).toBe(
      'Das Passwort muss mindestens 2 Zahlen enthalten.',
    );
    expect(text('email', 'Email')).toBeUndefined();
  });

  it('nennt am Passwort nur den allgemeinen Text, wenn die Abhakliste die Regel markiert (#295)', () => {
    const fehler = { feld: 'passwort', code: 'Size', parameter: { min: 8 } };
    expect(registrierungFehlerText('passwort', fehler, testText, true)).toBe(
      'Das Passwort erfüllt noch nicht alle Regeln.',
    );
    expect(registrierungFehlerText('passwort', fehler, testText, false)).toBe(
      'Das Passwort muss mindestens 8 Zeichen lang sein.',
    );
    expect(
      registrierungFehlerText(
        'passwort',
        { feld: 'passwort', code: 'NotEmpty', parameter: {} },
        testText,
        true,
      ),
    ).toBe('Bitte gib ein Passwort ein.');
  });
});
