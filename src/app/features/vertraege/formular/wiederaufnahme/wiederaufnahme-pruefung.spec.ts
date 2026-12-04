import { Feldfehler, VertragAntwort } from '../../../../core/api/api';
import {
  WiederaufnahmeFeld,
  wiederaufnahmeFehlerText,
  wiederaufnahmeFeld,
  wiederaufnahmePruefen,
} from './wiederaufnahme-pruefung';

const LEER = {
  datum: '',
  verlaengerung: '',
  laufzeitende: '',
  kuendigungsfristMonate: '',
  betrag: '',
} as const;

const VERTRAG = {
  version: 3,
  kuendbar: true,
  betrag: { wert: 9.99, waehrung: 'EUR' },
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
  wiederaufnahmeFehlerText(wiederaufnahmeFeld(f.feld!) as WiederaufnahmeFeld, f);

describe('Prüfung „Wieder aufnehmen“', () => {
  it('prüft die Feldregeln; die Verlängerung kündbarer Verträge prüft nur das Backend', () => {
    expect(wiederaufnahmePruefen(LEER, VERTRAG).map((f) => `${f.feld}:${f.code}`)).toEqual([
      'datum:NotNull',
    ]);
  });

  it('nimmt einen leeren Betrag hin, aber keinen unlesbaren', () => {
    const werte = { ...LEER, datum: '2026-12-01', verlaengerung: 'MONATLICH' } as const;
    expect(wiederaufnahmePruefen(werte, VERTRAG)).toEqual([]);
    const unlesbar = wiederaufnahmePruefen({ ...werte, betrag: '1.5' }, VERTRAG);
    expect(unlesbar.map(text)).toEqual(['Bitte gib einen gültigen Betrag ein, z. B. 13,99.']);
  });

  it('prüft Grenzen aus den Regeln, z. B. das Datum', () => {
    const werte = { ...LEER, datum: '1800-01-01' };
    expect(wiederaufnahmePruefen(werte, VERTRAG).map((f) => f.code)).toEqual(['PlausiblesDatum']);
  });

  it('ordnet die Fehler des Backends den Feldern zu, mit eigenen Texten', () => {
    expect(wiederaufnahmeFeld('betrag.waehrung')).toBe('betrag');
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
    expect(text(fehler('betrag.waehrung', 'GleicheWaehrung'))).toBe(
      'Der Betrag braucht dieselbe Währung wie die Preise.',
    );
    expect(text(fehler('betrag.wert', 'NotNull'))).toBe(
      'Bitte gib einen gültigen Betrag ein, z. B. 13,99.',
    );
  });

  it('nimmt sonst den allgemeinen Text', () => {
    expect(text(fehler('datum', 'PlausiblesDatum'))).toBeUndefined();
    expect(text(fehler('betrag', 'PositiverBetrag'))).toBeUndefined();
  });
});
