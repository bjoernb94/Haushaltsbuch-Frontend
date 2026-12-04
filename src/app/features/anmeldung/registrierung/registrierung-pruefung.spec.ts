import { Feldfehler, Passwortregel } from '../../../core/api/api';
import {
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
  komponenten: ['PORTFOLIO'],
};

const REGELN: Passwortregel[] = [
  { code: 'Size', parameter: { min: 8 } },
  { code: 'Grossbuchstaben', parameter: { min: 1 } },
];

const felder = (fehler: Feldfehler[]) => fehler.map((f) => `${f.feld}:${f.code}`);

describe('registrierungPruefen', () => {
  it('lässt gültige Daten durch', () => {
    expect(registrierungPruefen(GUELTIG, REGELN)).toEqual([]);
  });

  it('prüft mit den Feldregeln der Anfrage, Leerraum zählt als leer', () => {
    const fehler = registrierungPruefen(
      { ...GUELTIG, email: 'max@', name: ' ', vorname: '', komponenten: [] },
      REGELN,
    );
    expect(felder(fehler)).toEqual([
      'email:Email',
      'komponenten:NotEmpty',
      'name:NotNull',
      'vorname:NotNull',
    ]);
  });

  it('prüft das Passwort mit der Richtlinie', () => {
    expect(felder(registrierungPruefen({ ...GUELTIG, passwort: 'geheim' }, REGELN))).toEqual([
      'passwort:Size',
      'passwort:Grossbuchstaben',
    ]);
    expect(felder(registrierungPruefen({ ...GUELTIG, passwort: '' }, REGELN))).toEqual([
      'passwort:NotEmpty',
    ]);
  });

  it('ordnet Pfade den Feldern zu, einzelne Komponenten der Auswahl', () => {
    expect(registrierungFeld('email')).toBe('email');
    expect(registrierungFeld('komponenten[1]')).toBe('komponenten');
    expect(registrierungFeld('haushalt')).toBeUndefined();
  });

  it('hat eigene Texte für Pflichtfelder, vergebene E-Mail-Adresse und Passwort', () => {
    const text = (
      feld: Parameters<typeof registrierungFehlerText>[0],
      code: string,
      parameter = {},
    ) => registrierungFehlerText(feld, { feld, code, parameter });
    expect(text('vorname', 'NotNull')).toBe('Bitte gib deinen Vornamen ein.');
    expect(text('komponenten', 'NotEmpty')).toBe('Bitte wähle mindestens eine Komponente aus.');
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
});
