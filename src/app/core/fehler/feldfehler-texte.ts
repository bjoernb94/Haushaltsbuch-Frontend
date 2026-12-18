import { Feldfehler } from '../api/api';
import { RegelCode } from '../api/pruefregeln.generated';

/**
 * Texte zu Feldfehlern je {@code code} (ADR 0007, ADR 0025 im Backend), für alle Formulare. Werte wie Grenzen
 * kommen aus den {@code parameter}n des Feldfehlers, nie aus der SPA. Ein Formular kann einen Text für ein Feld
 * überschreiben (z. B. „Bitte gib den Anbieter ein.“ statt des allgemeinen Pflichttexts).
 */

type Parameter = Feldfehler['parameter'];

/**
 * Zahl aus einem Parameter im Format, z. B. {@code "0.01"} → „0,01“ bei {@code de-DE}. Der Dezimal-String geht
 * unverändert an {@code Intl.NumberFormat} (#325); zehn Stellen reichen für jede Grenze.
 */
function zahl(wert: unknown, format: string): string {
  return new Intl.NumberFormat(format, { maximumFractionDigits: 10 }).format(
    String(wert) as Intl.StringNumericLiteral,
  );
}

/** ISO-Datum in Ziffern im Format, in UTC (wie {@code datumText} in {@code shared/format}). */
function datum(wert: unknown, format: string): string {
  return new Intl.DateTimeFormat(format, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${String(wert)}T00:00:00Z`));
}

const ALLGEMEIN = 'Bitte prüfe diese Eingabe.';

const PFLICHT = 'Bitte fülle dieses Feld aus.';

/**
 * Für jede Feldregel aus der OpenAPI ein Text; ein neuer {@code code} im Backend ist ein Typfehler, bis er hier
 * steht.
 */
const TEXTE: Readonly<Record<RegelCode, (p: Parameter, format: string) => string>> = {
  NotNull: () => PFLICHT,
  NotEmpty: () => PFLICHT,
  Size: (p) =>
    p['min'] != null && Number(p['min']) > 0
      ? p['max'] != null
        ? `Bitte ${p['min']} bis ${p['max']} Zeichen.`
        : `Mindestens ${p['min']} Zeichen.`
      : `Höchstens ${p['max']} Zeichen.`,
  Email: () => 'Bitte gib eine gültige E-Mail-Adresse ein.',
  Min: (p, f) => `Mindestens ${zahl(p['value'], f)}.`,
  Max: (p, f) => `Höchstens ${zahl(p['value'], f)}.`,
  DecimalMin: (p, f) =>
    p['inclusive'] === false
      ? `Bitte eine Zahl größer als ${zahl(p['value'], f)}.`
      : `Mindestens ${zahl(p['value'], f)}.`,
  DecimalMax: (p, f) =>
    p['inclusive'] === false
      ? `Bitte eine Zahl kleiner als ${zahl(p['value'], f)}.`
      : `Höchstens ${zahl(p['value'], f)}.`,
  Digits: (p) =>
    Number(p['fraction']) === 0
      ? 'Bitte ohne Nachkommastellen.'
      : `Höchstens ${p['fraction']} Nachkommastellen.`,
  PlausiblesDatum: (p, f) =>
    `Bitte gib ein Datum zwischen dem ${datum(p['von'], f)} und dem ${datum(p['bis'], f)} ein.`,
  // Ein Feldcode bedeutet app-weit dieselbe Regel, nicht nur bei Beträgen.
  Positive: () => 'Der Wert muss größer als 0 sein.',
  ErlaubteWaehrung: () => 'Diese Währung ist nicht möglich.',
  // Sprache und Format wählt man nur aus einer Liste; ein eigener Text kommt mit den Einstellungen (#324).
  ErlaubteSprache: () => ALLGEMEIN,
  ErlaubtesFormat: () => ALLGEMEIN,
  // Schreibweise von Zahl und Datum in der Anfrage: Die SPA schickt beide immer kanonisch, ein Fehler ist ein Fehler
  // der SPA, kein Text für den Nutzer.
  Dezimalzahl: () => ALLGEMEIN,
  Datum: () => ALLGEMEIN,
};

/**
 * Codes von Regeln des Objekts, die mehr als ein Formular kennt (nicht in {@code x-regeln}). An Beträgen nennt
 * {@code betragFehlerText} in {@code shared/formular} ein Beispiel im Format.
 */
const WEITERE_TEXTE: Readonly<Record<string, (p: Parameter) => string>> = {
  // stellen: die der Währung (ISK 0); mehr als 2 lehnt schon Digits ab.
  Nachkommastellen: (p) =>
    Number(p['stellen']) === 0
      ? 'Bitte ohne Nachkommastellen eingeben.'
      : `Höchstens ${p['stellen']} Nachkommastellen.`,
};

function istRegelCode(code: string): code is RegelCode {
  return Object.hasOwn(TEXTE, code);
}

/**
 * Allgemeiner Text zu einem Feldfehler, Zahlen und Daten der Grenzen im {@code format}. Codes von Regeln über mehrere
 * Felder (z. B. {@code LaufzeitendeNachBeginn}) gehören zum Formular, das sie zeigt; ohne eigenen Text dort steht
 * „Bitte prüfe diese Eingabe.“.
 */
export function feldfehlerText(
  { code, parameter }: Pick<Feldfehler, 'code' | 'parameter'>,
  format = 'de-DE',
): string {
  if (istRegelCode(code)) {
    return TEXTE[code](parameter ?? {}, format);
  }
  return Object.hasOwn(WEITERE_TEXTE, code) ? WEITERE_TEXTE[code](parameter ?? {}) : ALLGEMEIN;
}
