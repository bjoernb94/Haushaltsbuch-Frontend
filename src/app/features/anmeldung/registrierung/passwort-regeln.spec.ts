import { TestBed } from '@angular/core/testing';
import { Passwortregel } from '../../../core/api/api';
import { testText } from '../../../core/sprache/sprache-testdaten';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import {
  passwortFehlerText as fehlerText,
  passwortInListeVerletzt,
  passwortListe as liste,
  passwortPruefen,
  passwortregelnSortiert,
} from './passwort-regeln';

const passwortFehlerText = (fehler: Parameters<typeof fehlerText>[0]) =>
  fehlerText(fehler, testText);
const passwortListe = (regeln: Passwortregel[], passwort: string, email: string) =>
  liste(regeln, passwort, email, testText);

const EMAIL = 'max@beispiel.de';

const regel = (code: string, parameter: Record<string, unknown> = {}): Passwortregel => ({
  code,
  parameter,
});

/** Wie die Richtlinie des Realms, in ihrer Reihenfolge. */
const RICHTLINIE: Passwortregel[] = [
  regel('Size', { min: 8 }),
  regel('NichtEmail'),
  regel('Ziffern', { min: 1 }),
  regel('Grossbuchstaben', { min: 1 }),
  regel('Kleinbuchstaben', { min: 1 }),
  regel('Sonderzeichen', { min: 1 }),
  regel('PasswortHistorie', { anzahl: 3 }),
];

const fehlerTexte = (passwort: string, email = EMAIL) =>
  passwortPruefen(RICHTLINIE, passwort, email).map(passwortFehlerText);

describe('Passwortregeln', () => {
  it('ordnet die Liste wie im Design, die nicht prüfbaren und unbekannten ans Ende', () => {
    const regeln = passwortregelnSortiert([regel('neueRegel', { wert: '2' }), ...RICHTLINIE]);
    expect(regeln.map((r) => r.code)).toEqual([
      'Size',
      'Grossbuchstaben',
      'Kleinbuchstaben',
      'Ziffern',
      'Sonderzeichen',
      'NichtEmail',
      'PasswortHistorie',
      'neueRegel',
    ]);
  });

  it('zeigt die Liste vor der ersten Eingabe neutral, danach abgehakt', () => {
    expect(passwortListe(RICHTLINIE, '', EMAIL)).toEqual([
      { text: 'Mindestens 8 Zeichen', zustand: 'offen' },
      { text: 'Ein Großbuchstabe', zustand: 'offen' },
      { text: 'Ein Kleinbuchstabe', zustand: 'offen' },
      { text: 'Eine Zahl', zustand: 'offen' },
      { text: 'Ein Sonderzeichen', zustand: 'offen' },
      { text: 'Nicht deine E-Mail-Adresse', zustand: 'offen' },
      { text: 'Keines deiner letzten 3 Passwörter', zustand: 'offen' },
    ]);
    expect(passwortListe(RICHTLINIE, 'geheim', EMAIL).map((r) => r.zustand)).toEqual([
      'verletzt',
      'verletzt',
      'erfuellt',
      'verletzt',
      'verletzt',
      'erfuellt',
      'offen',
    ]);
  });

  it('akzeptiert ein Passwort, das alle prüfbaren Regeln erfüllt', () => {
    expect(fehlerTexte('Geheim12!')).toEqual([]);
  });

  it('meldet ein leeres Passwort nicht, das ist die Feldregel NotEmpty', () => {
    expect(fehlerTexte('')).toEqual([]);
  });

  it.each([
    ['Ge1!abc', 'Das Passwort muss mindestens 8 Zeichen lang sein.'],
    ['geheim12!', 'Das Passwort muss mindestens einen Großbuchstaben enthalten.'],
    ['GEHEIM12!', 'Das Passwort muss mindestens einen Kleinbuchstaben enthalten.'],
    ['Geheimnis!', 'Das Passwort muss mindestens eine Zahl enthalten.'],
    ['Geheim123', 'Das Passwort muss mindestens ein Sonderzeichen enthalten.'],
  ])('meldet bei %s zuerst: %s', (passwort, text) => {
    expect(fehlerTexte(passwort)[0]).toBe(text);
  });

  it('lehnt die E-Mail-Adresse als Passwort ab, auch in anderer Schreibweise', () => {
    expect(fehlerTexte('Max1@Beispiel.de', 'max1@beispiel.de ')).toEqual([
      'Das Passwort darf nicht deine E-Mail-Adresse sein.',
    ]);
  });

  it('zählt wie Keycloak Umlaute als Buchstaben und Leerzeichen als Sonderzeichen', () => {
    expect(fehlerTexte('Ärger 123')).toEqual([]);
    expect(fehlerTexte('ärger1234!')[0]).toContain('Großbuchstaben');
  });

  it('nimmt die Werte aus den Parametern', () => {
    const regeln = [regel('Ziffern', { min: 2 }), regel('Size', { max: 12 })];
    expect(passwortListe(regeln, '', EMAIL).map((r) => r.text)).toEqual([
      'Höchstens 12 Zeichen',
      'Mindestens 2 Zahlen',
    ]);
    expect(passwortPruefen(regeln, 'abc1defghijklm', EMAIL).map(passwortFehlerText)).toEqual([
      'Das Passwort darf höchstens 12 Zeichen lang sein.',
      'Das Passwort muss mindestens 2 Zahlen enthalten.',
    ]);
  });

  it('prüft einen Ausdruck auf das ganze Passwort, einen unbekannten Ausdruck nicht', () => {
    const muster = [regel('Pattern', { regexp: '[a-z]+' })];
    expect(passwortPruefen(muster, 'abc', EMAIL)).toEqual([]);
    expect(passwortPruefen(muster, 'abc1', EMAIL).map(passwortFehlerText)).toEqual([
      'Das Passwort passt nicht zum vorgegebenen Muster.',
    ]);
    const ungueltig = [regel('Pattern', { regexp: '(?<x' })];
    expect(passwortPruefen(ungueltig, 'abc', EMAIL)).toEqual([]);
    expect(passwortListe(ungueltig, 'abc', EMAIL)[0].zustand).toBe('offen');
  });

  it('prüft, ob das Passwort die E-Mail-Adresse enthält', () => {
    const regeln = [regel('EnthaeltNichtEmail')];
    expect(passwortPruefen(regeln, `x${EMAIL.toUpperCase()}1`, EMAIL)).toHaveLength(1);
    expect(passwortPruefen(regeln, 'Geheim12!', '')).toEqual([]);
  });

  it('zeigt Regeln ohne Prüfung und unbekannte ohne Häkchen, mit Text am Feld von Keycloak', () => {
    const regeln = [
      regel('PasswortHistorieTage', { tage: 30 }),
      regel('NichtGesperrt'),
      regel('neueRegel'),
    ];
    expect(passwortListe(regeln, 'Geheim12!', EMAIL)).toEqual([
      { text: 'Kein Passwort der letzten 30 Tage', zustand: 'offen' },
      { text: 'Kein häufig genutztes Passwort', zustand: 'offen' },
      { text: 'Weitere Anforderung des Servers', zustand: 'offen' },
    ]);
    expect(passwortPruefen(regeln, 'Geheim12!', EMAIL)).toEqual([]);
    expect(passwortFehlerText(regel('NichtGesperrt'))).toBe(
      'Das Passwort ist zu leicht zu erraten. Bitte wähle ein anderes.',
    );
    expect(passwortFehlerText(regel('neueRegel'))).toBe(
      'Das Passwort erfüllt eine Anforderung des Servers nicht.',
    );
  });
});

describe('Passwortregeln: Historie und fehlende Parameter', () => {
  it('nennt das letzte Passwort in der Einzahl, sonst die Anzahl', () => {
    expect(passwortListe([regel('PasswortHistorie', { anzahl: 1 })], '', EMAIL)[0].text).toBe(
      'Nicht dein letztes Passwort',
    );
    expect(passwortFehlerText(regel('PasswortHistorie', { anzahl: 1 }))).toBe(
      'Das Passwort darf nicht dein letztes sein.',
    );
    expect(passwortFehlerText(regel('PasswortHistorie', { anzahl: 3 }))).toBe(
      'Das Passwort darf keines deiner letzten 3 sein.',
    );
  });

  it('ohne lesbare Anzahl gilt 1, ohne Parameter auch', () => {
    expect(passwortFehlerText(regel('PasswortHistorie', { anzahl: 'viele' }))).toBe(
      'Das Passwort darf nicht dein letztes sein.',
    );
    expect(passwortFehlerText({ code: 'PasswortHistorie' } as Passwortregel)).toBe(
      'Das Passwort darf nicht dein letztes sein.',
    );
  });
});

describe('Passwortregeln auf Englisch', () => {
  afterEach(() => localStorage.clear());

  it('nennt Regeln und Fehler in der Sprache der Oberfläche', async () => {
    await TestBed.inject(SpracheZustand).wechseln('en');
    expect(
      passwortListe([...RICHTLINIE, regel('Ziffern', { min: 2 })], '', EMAIL).map((r) => r.text),
    ).toEqual([
      'At least 8 characters',
      'One uppercase letter',
      'One lowercase letter',
      'One number',
      'At least 2 numbers',
      'One special character',
      'Not your email address',
      'None of your last 3 passwords',
    ]);
    expect(passwortFehlerText(regel('Grossbuchstaben', { min: 1 }))).toBe(
      'The password must contain at least one uppercase letter.',
    );
  });
});

describe('passwortInListeVerletzt', () => {
  const verletzt = (fehler: Passwortregel, passwort: string, regeln = RICHTLINIE) =>
    passwortInListeVerletzt(regeln, fehler, passwort, EMAIL);

  it('ja, wenn die Abhakliste die Regel gerade rot markiert', () => {
    expect(verletzt(regel('Size', { min: 8 }), 'Ge1!abc')).toBe(true);
    expect(verletzt(regel('Grossbuchstaben', { min: 1 }), 'geheim12!')).toBe(true);
  });

  it('nein, wenn die Liste die Regel nicht rot zeigt: erfüllt, nur Keycloak prüft sie oder sie fehlt', () => {
    expect(verletzt(regel('Size', { min: 8 }), 'Geheim12!')).toBe(false);
    expect(verletzt(regel('PasswortHistorie', { anzahl: 3 }), 'Geheim12!')).toBe(false);
    expect(verletzt(regel('NichtGesperrt'), 'Geheim12!')).toBe(false);
    // Höchstlänge des Felds, die Richtlinie hat keine.
    expect(verletzt(regel('Size', { max: 255 }), 'x'.repeat(256))).toBe(false);
    expect(verletzt(regel('Size', { min: 8 }), '')).toBe(false);
  });
});
