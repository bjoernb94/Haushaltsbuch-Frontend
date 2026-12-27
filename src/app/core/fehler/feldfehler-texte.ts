import { Feldfehler } from '../api/api';
import { RegelCode } from '../api/pruefregeln.generated';
import { TextFunktion } from '../sprache/schluessel';

/**
 * Texte zu Feldfehlern je {@code code} für alle Formulare, Schlüssel unter {@code gemeinsam.fehler.feld.*} (ADR 0007,
 * ADR 0025 im Backend). Werte wie Grenzen kommen aus den {@code parameter}n des Feldfehlers, nie aus der SPA. Ein Formular kann einen Text für ein Feld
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

type Regeltext = (p: Parameter, text: TextFunktion, format: string) => string;

const allgemein: Regeltext = (_p, text) => text('gemeinsam.fehler.feld.allgemein');

const pflicht: Regeltext = (_p, text) => text('gemeinsam.fehler.feld.pflicht');

/**
 * Für jede Feldregel aus der OpenAPI ein Text; ein neuer {@code code} im Backend ist ein Typfehler, bis er hier
 * steht.
 */
const TEXTE: Readonly<Record<RegelCode, Regeltext>> = {
  NotNull: pflicht,
  NotEmpty: pflicht,
  Size: (p, text) => {
    const [min, max] = [Number(p['min'] ?? 0), Number(p['max'])];
    if (min <= 0) {
      return text('gemeinsam.fehler.feld.zeichenMax', { max });
    }
    return p['max'] == null
      ? text('gemeinsam.fehler.feld.zeichenMin', { min })
      : text('gemeinsam.fehler.feld.zeichenVonBis', { min, max });
  },
  Email: (_p, text) => text('gemeinsam.fehler.feld.email'),
  Min: (p, text, f) => text('gemeinsam.fehler.feld.min', { wert: zahl(p['value'], f) }),
  Max: (p, text, f) => text('gemeinsam.fehler.feld.max', { wert: zahl(p['value'], f) }),
  DecimalMin: (p, text, f) =>
    text(
      p['inclusive'] === false ? 'gemeinsam.fehler.feld.groesserAls' : 'gemeinsam.fehler.feld.min',
      { wert: zahl(p['value'], f) },
    ),
  DecimalMax: (p, text, f) =>
    text(
      p['inclusive'] === false ? 'gemeinsam.fehler.feld.kleinerAls' : 'gemeinsam.fehler.feld.max',
      { wert: zahl(p['value'], f) },
    ),
  Digits: (p, text) =>
    Number(p['fraction']) === 0
      ? text('gemeinsam.fehler.feld.ohneNachkommastellen')
      : text('gemeinsam.fehler.feld.nachkommastellen', { stellen: Number(p['fraction']) }),
  PlausiblesDatum: (p, text, f) =>
    text('gemeinsam.fehler.feld.datumVonBis', { von: datum(p['von'], f), bis: datum(p['bis'], f) }),
  // Ein Feldcode bedeutet app-weit dieselbe Regel, nicht nur bei Beträgen.
  Positive: (_p, text) => text('gemeinsam.fehler.feld.positiv'),
  PositiveOrZero: (_p, text, f) => text('gemeinsam.fehler.feld.min', { wert: zahl(0, f) }),
  OhneVorzeichen: (_p, text) => text('gemeinsam.fehler.feld.ohneVorzeichen'),
  ErlaubteWaehrung: (_p, text) => text('gemeinsam.fehler.feld.waehrungNichtMoeglich'),
  Iban: (_p, text) => text('gemeinsam.fehler.feld.iban'),
  // Sprache und Format wählt man nur aus einer Liste.
  ErlaubteSprache: allgemein,
  ErlaubtesFormat: allgemein,
  // Schreibweise von Zahl und Datum in der Anfrage: Die SPA schickt beide immer kanonisch, ein Fehler ist ein Fehler
  // der SPA, kein Text für den Nutzer.
  Dezimalzahl: allgemein,
  Datum: allgemein,
};

/**
 * Codes von Regeln des Objekts, die mehr als ein Formular kennt (nicht in {@code x-regeln}). An Beträgen nennt
 * {@code betragFehlerText} in {@code shared/formular} ein Beispiel im Format.
 */
const WEITERE_TEXTE: Readonly<Record<string, Regeltext>> = {
  // stellen: die der Währung (ISK 0); mehr als 2 lehnt schon Digits ab.
  Nachkommastellen: (p, text) =>
    Number(p['stellen']) === 0
      ? text('gemeinsam.fehler.feld.betragOhneNachkommastellen')
      : text('gemeinsam.fehler.feld.nachkommastellen', { stellen: Number(p['stellen']) }),
};

function istRegelCode(code: string): code is RegelCode {
  return Object.hasOwn(TEXTE, code);
}

/**
 * Allgemeiner Text zu einem Feldfehler aus der Übersetzung ({@code text}), Zahlen und Daten der Grenzen im
 * {@code format}. Codes von Regeln über mehrere Felder (z. B. {@code LaufzeitendeNachBeginn}) gehören zum Formular,
 * das sie zeigt; ohne eigenen Text dort steht „Bitte prüfe diese Eingabe.“.
 */
export function feldfehlerText(
  { code, parameter }: Pick<Feldfehler, 'code' | 'parameter'>,
  text: TextFunktion,
  format = 'de-DE',
): string {
  const regel = istRegelCode(code)
    ? TEXTE[code]
    : Object.hasOwn(WEITERE_TEXTE, code)
      ? WEITERE_TEXTE[code]
      : allgemein;
  return regel(parameter ?? {}, text, format);
}
