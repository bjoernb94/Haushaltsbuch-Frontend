import { TestBed } from '@angular/core/testing';
import { Feldfehler, VertragAntwort } from '../../../../core/api/api';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { deBetrag } from '../vertrag-testdaten';
import {
  WiederaufnahmeFeld,
  wiederaufnahmeFehlerText,
  wiederaufnahmeFeld,
  wiederaufnahmePruefen,
  wiederaufnahmeWerte,
} from './wiederaufnahme-pruefung';

const LEER = {
  datum: '',
  verlaengerung: '',
  laufzeitende: '',
  kuendigungsfristMonate: '',
  betrag: null,
} as const;

const VERTRAG = {
  version: 3,
  kuendbar: true,
  betrag: '9.99',
  waehrung: 'EUR',
} as VertragAntwort;

const fehler = (
  feld: string,
  code: string,
  parameter: Record<string, unknown> = {},
): Feldfehler => ({
  feld,
  code,
  parameter,
});

/** Text am Feld, wie ihn der Dialog zeigt: der eigene, sonst {@code undefined} für den allgemeinen. */
const text = (f: Feldfehler) =>
  wiederaufnahmeFehlerText(
    wiederaufnahmeFeld(f.feld!) as WiederaufnahmeFeld,
    f,
    'de-DE',
    2,
    (schluessel, platzhalter) => TestBed.inject(SpracheZustand).text(schluessel, platzhalter),
  );

describe('Prüfung „Wieder aufnehmen“', () => {
  it('prüft die Feldregeln; die Verlängerung kündbarer Verträge prüft nur das Backend', () => {
    expect(wiederaufnahmePruefen(LEER, VERTRAG).map((f) => `${f.feld}:${f.code}`)).toEqual([
      'datum:NotNull',
    ]);
  });

  it('nimmt einen leeren Betrag hin, aber keinen unlesbaren', () => {
    const werte = { ...LEER, datum: '2026-12-01', verlaengerung: 'MONATLICH' } as const;
    expect(wiederaufnahmePruefen(werte, VERTRAG)).toEqual([]);
    const unlesbar = wiederaufnahmePruefen({ ...werte, betrag: deBetrag('1.5') }, VERTRAG);
    expect(unlesbar.map(text)).toEqual(['Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.']);
  });

  it('prüft die Nachkommastellen der Währung des Vertrags (ISK ohne)', () => {
    const werte = { ...LEER, datum: '2026-12-01', verlaengerung: 'MONATLICH' } as const;
    const isk = { ...VERTRAG, waehrung: 'ISK' } as VertragAntwort;
    expect(wiederaufnahmePruefen({ ...werte, betrag: deBetrag('13.000') }, isk)).toEqual([]);
    expect(wiederaufnahmePruefen({ ...werte, betrag: deBetrag('100,5') }, isk)).toEqual([
      { feld: 'betrag', code: 'Nachkommastellen', parameter: { stellen: 0 } },
    ]);
    expect(wiederaufnahmePruefen({ ...werte, betrag: deBetrag('100,5') }, VERTRAG)).toEqual([]);
  });

  it('prüft Grenzen aus den Regeln, z. B. das Datum', () => {
    const werte = { ...LEER, datum: '1800-01-01' };
    expect(wiederaufnahmePruefen(werte, VERTRAG).map((f) => f.code)).toEqual(['PlausiblesDatum']);
  });

  it('ordnet die Fehler des Backends den Feldern zu, mit eigenen Texten', () => {
    expect(wiederaufnahmeFeld('betrag')).toBe('betrag');
    expect(wiederaufnahmeFeld('version')).toBeUndefined();
    expect(text(fehler('datum', 'NachVertragsende', { vertragsende: '2026-05-31' }))).toBe(
      'Das Datum muss nach dem Vertragsende (31.05.2026) liegen.',
    );
    expect(text(fehler('verlaengerung', 'NotNull'))).toBe(
      'Bitte wähle, wie sich der Vertrag verlängert.',
    );
    expect(text(fehler('laufzeitende', 'LaufzeitendeNachBeginn'))).toBe(
      'Das Laufzeitende liegt vor der Wiederaufnahme.',
    );
    expect(text(fehler('kuendigungsfristMonate', 'Max', { value: 24 }))).toBe(
      'Höchstens 24 Monate.',
    );
    expect(text(fehler('kuendigungsfristMonate', 'Min', { value: 0 }))).toBe(
      'Mindestens 0 Monate.',
    );
    expect(text(fehler('betrag', 'Positive'))).toBe('Der Betrag muss größer als 0 sein.');
    expect(text(fehler('betrag', 'NotNull'))).toBe(
      'Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.',
    );
  });

  it('nennt am Betrag Beispiele im Format', () => {
    expect(text(fehler('betrag', 'Unlesbar'))).toBe(
      'Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.',
    );
    expect(text(fehler('betrag', 'Mehrdeutig', { gemeint: '1500' }))).toBe(
      'Nicht eindeutig. Meinst du 1.500,00?',
    );
    expect(text(fehler('betrag', 'Nachkommastellen', { stellen: 0 }))).toBe(
      'Bitte ohne Nachkommastellen eingeben, z. B. 1.234.',
    );
  });

  it('nimmt sonst den allgemeinen Text', () => {
    expect(text(fehler('datum', 'PlausiblesDatum'))).toBeUndefined();
    expect(text(fehler('laufzeitende', 'NotNull'))).toBeUndefined();
  });

  it('belegt ohne Angebot des Backends und ohne Laufzeit leer vor', () => {
    const vertrag = {
      ...VERTRAG,
      verlaengerung: null,
      kuendigungsfristMonate: null,
      berechnet: { wiederaufnahme: null },
    } as unknown as VertragAntwort;
    expect(wiederaufnahmeWerte(vertrag)).toEqual(LEER);
  });
});
