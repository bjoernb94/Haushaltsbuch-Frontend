import { Feldfehler } from '../api/api';
import { Dezimal, dezimalStellen, dezimalVergleichen, istDezimal } from '../dezimal/dezimal';
import { waehrungStellen } from '../waehrung/waehrung';
import { Anfrage, Feldregeln, PRUEFREGELN, Regel, RegelCode } from '../api/pruefregeln.generated';

/**
 * Prüft Anfragen vor dem Absenden mit den Feldregeln des Backends (ADR 0025 im Backend, #193). Die Regeln kommen
 * aus der OpenAPI ({@code npm run api:typen}); hier steht je {@code code} nur, was er bedeutet, wie im Validator des
 * Backends. Ergebnis sind Feldfehler im selben Format wie die des Backends, damit Formulare beide gleich anzeigen.
 * Regeln über mehrere Felder prüft nur das Backend.
 */

type Parameter = Regel['parameter'];

/** Leerraum wie {@code Character.isWhitespace} in Java, ohne geschützte Leerzeichen (anders als {@code trim()}). */
const LEERRAUM =
  '\\t-\\r\\x1C-\\x1F \\u1680\\u2000-\\u2006\\u2008-\\u200A\\u2028\\u2029\\u205F\\u3000';
const RAND = new RegExp(`^[${LEERRAUM}]+|[${LEERRAUM}]+$`, 'g');

/**
 * Bereinigt einen Text wie das Backend vor der Prüfung ({@code strip()}, leer wird {@code null}, Backend
 * {@code Textbereinigung}). Formulare können damit auch schicken, was das Backend speichert.
 */
export function textBereinigen(text: string): string | null {
  const bereinigt = text.replace(RAND, '');
  return bereinigt === '' ? null : bereinigt;
}

function zahl(wert: unknown): number | null {
  return typeof wert === 'number' && Number.isFinite(wert) ? wert : null;
}

function grenze(parameter: Parameter, name: string): number | null {
  const wert = parameter[name];
  return typeof wert === 'string' ? Number(wert) : zahl(wert);
}

function laenge(wert: unknown): number | null {
  return typeof wert === 'string' || Array.isArray(wert) ? wert.length : null;
}

/**
 * Ein Dezimalwert für die Regeln zu Dezimalzahlen ({@code DecimalMin}, {@code Digits} …): der Dezimal-String der
 * Anfrage (#325), eine ganze Zahl (z. B. Monate) als String; alles andere prüft die Regel nicht ({@code null}).
 */
function dezimal(wert: unknown): Dezimal | null {
  if (istDezimal(wert)) {
    return wert;
  }
  return Number.isSafeInteger(wert) ? String(wert) : null;
}

/** Eine Grenze aus den Parametern ({@code "100"}, {@code "0.01"}) als Dezimal-String. */
function dezimalGrenze(parameter: Parameter, name: string): Dezimal {
  return String(parameter[name]);
}

/** Wie {@code DecimalMin}/{@code DecimalMax} im Backend: Vergleich mit der Grenze, {@code inclusive} als Standard. */
function grenzePruefen(
  wert: unknown,
  p: Parameter,
  erlaubt: (vergleich: number) => boolean,
): boolean {
  const d = dezimal(wert);
  if (d === null) {
    return true;
  }
  const vergleich = dezimalVergleichen(d, dezimalGrenze(p, 'value'));
  return erlaubt(vergleich) && (p['inclusive'] !== false || vergleich !== 0);
}

const ISO_DATUM = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Ob ein Text dem Muster eines Parameters folgt ({@code Dezimalzahl}, {@code Datum}); kein Text erfüllt die Regel. */
function musterPruefen(wert: unknown, p: Parameter): boolean {
  return (
    typeof wert !== 'string' ||
    typeof p['muster'] !== 'string' ||
    new RegExp(p['muster'], 'u').test(wert)
  );
}

/** Ob ein Wert die Regel erfüllt, je Code wie der Validator im Backend; {@code null} erfüllt alle außer Pflicht. */
const PRUEFER: Readonly<Record<RegelCode, (wert: unknown, parameter: Parameter) => boolean>> = {
  NotNull: (wert) => wert != null,
  NotEmpty: (wert) => (laenge(wert) ?? 0) > 0,
  Size: (wert, p) => {
    const n = laenge(wert);
    return n === null || (n >= (grenze(p, 'min') ?? 0) && n <= (grenze(p, 'max') ?? Infinity));
  },
  Email: (wert, p) =>
    typeof wert !== 'string' ||
    wert === '' ||
    typeof p['regexp'] !== 'string' ||
    new RegExp(p['regexp'], 'u').test(wert),
  Min: (wert, p) => (zahl(wert) ?? Infinity) >= grenze(p, 'value')!,
  Max: (wert, p) => (zahl(wert) ?? -Infinity) <= grenze(p, 'value')!,
  PositiveOrZero: (wert) => (zahl(wert) ?? 0) >= 0,
  DecimalMin: (wert, p) => grenzePruefen(wert, p, (vergleich) => vergleich >= 0),
  DecimalMax: (wert, p) => grenzePruefen(wert, p, (vergleich) => vergleich <= 0),
  Digits: (wert, p) => {
    const d = dezimal(wert);
    if (d === null) return true;
    const { vorKomma, nachKomma } = dezimalStellen(d);
    return vorKomma <= grenze(p, 'integer')! && nachKomma <= grenze(p, 'fraction')!;
  },
  Dezimalzahl: musterPruefen,
  Datum: musterPruefen,
  // Ein Text, der kein ISO-Datum ist, bekommt nur den Fehler Datum.
  PlausiblesDatum: (wert, p) =>
    typeof wert !== 'string' ||
    !ISO_DATUM.test(wert) ||
    (wert >= String(p['von']) && wert <= String(p['bis'])),
  Positive: (wert) => {
    const d = dezimal(wert);
    return d === null || dezimalVergleichen(d, '0') > 0;
  },
  // Wie im Backend: Das Vorzeichen bestimmt die Richtung, nicht der Betrag („-42“ gibt dazu Positive).
  OhneVorzeichen: (wert) => typeof wert !== 'string' || !/^[-+]/.test(wert.trim()),
  ErlaubteWaehrung: (wert, p) =>
    typeof wert !== 'string' || (Array.isArray(p['waehrungen']) && p['waehrungen'].includes(wert)),
  ErlaubteSprache: (wert, p) =>
    typeof wert !== 'string' || (Array.isArray(p['sprachen']) && p['sprachen'].includes(wert)),
  ErlaubtesFormat: (wert, p) =>
    typeof wert !== 'string' || (Array.isArray(p['formate']) && p['formate'].includes(wert)),
  Iban: (wert) => typeof wert !== 'string' || ibanGueltig(wert),
};

/** Leerraum wie {@code \s} in Java (Backend {@code Ibans.bereinigt}), ohne die weiteren Zeichen von {@code \s} in JS. */
const IBAN_LEERRAUM = /[ \t\n\v\f\r]+/g;
const IBAN_FORM = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}$/;
const IBAN_DEUTSCH = /^DE[0-9]{20}$/;

/**
 * Ob eine IBAN gültig ist wie {@code Ibans.gueltig} im Backend (KA-4): Leerzeichen und Kleinbuchstaben erlaubt, Form,
 * bei {@code DE} 22 Zeichen und die Prüfsumme (ISO 13616, Modulo 97). Ob sie zur Bank passt und im Haushalt frei ist,
 * prüft nur das Backend beim Speichern.
 */
export function ibanGueltig(eingabe: string): boolean {
  const iban = eingabe.replace(IBAN_LEERRAUM, '').toUpperCase();
  if (!IBAN_FORM.test(iban) || (iban.startsWith('DE') && !IBAN_DEUTSCH.test(iban))) {
    return false;
  }
  // A = 10 … Z = 35, Ziffern bleiben; der Rest stückweise, die Zahl wäre zu groß für number.
  const ziffern = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (zeichen) =>
    String(zeichen.charCodeAt(0) - 55),
  );
  let rest = 0;
  for (const ziffer of ziffern) {
    rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest === 1;
}

/** Verletzte Regeln eines Felds, in der Reihenfolge der OpenAPI. Texte mit x-bereinigt vorher bereinigt wie im Backend. */
export function feldPruefen(feld: Feldregeln, wert: unknown): Regel[] {
  const geprueft = feld.bereinigt && typeof wert === 'string' ? textBereinigen(wert) : wert;
  return feld.regeln.filter(({ code, parameter }) => !PRUEFER[code](geprueft, parameter));
}

/** Werte eines Regelpfads (preise[].betrag.wert) mit dem Pfad, wie das Backend ihn meldet (preise[2].betrag.wert). */
function werteAm(pfad: string, anfrage: object): [string, unknown][] {
  let werte: [string, unknown][] = [['', anfrage]];
  for (const teil of pfad.split('.')) {
    const name = teil.replace(/(\[\])+$/, '');
    werte = werte.flatMap(([bisher, wert]) =>
      wert !== null && typeof wert === 'object' && !Array.isArray(wert)
        ? [[bisher ? `${bisher}.${name}` : name, (wert as Record<string, unknown>)[name]]]
        : [],
    );
    for (let listen = (teil.length - name.length) / 2; listen > 0; listen--) {
      werte = werte.flatMap(([bisher, wert]) =>
        Array.isArray(wert)
          ? wert.map((eintrag, i): [string, unknown] => [`${bisher}[${i}]`, eintrag])
          : [],
      );
    }
  }
  return werte;
}

/**
 * Prüft eine Anfrage mit allen Feldregeln. Felder in Objekten, die fehlen, prüft das Backend nicht ({@code @Valid}),
 * hier ebenso. Ergebnis wie {@code felder} einer Antwort {@code VALIDIERUNG}.
 */
export function anfragePruefen(anfrage: Anfrage, werte: object): Feldfehler[] {
  return Object.entries(PRUEFREGELN[anfrage]).flatMap(([pfad, feld]) =>
    werteAm(pfad, werte).flatMap(([pfadMitIndex, wert]) =>
      feldPruefen(feld, wert).map(({ code, parameter }) => ({
        feld: pfadMitIndex,
        code,
        parameter,
      })),
    ),
  );
}

/** Code der Regel des Objekts, die keine Feldregel ist und darum nicht in der OpenAPI steht ({@code x-regeln}). */
export const NACHKOMMASTELLEN = 'Nachkommastellen';

/**
 * Höchstens so viele Nachkommastellen wie die Währung hat (ISK keine), wie die Regel {@code Nachkommastellen} des
 * Backends (Parameter {@code stellen}). Sie gilt für das ganze Objekt, weil die Währung ein anderes Feld ist; die
 * Formulare prüfen damit jedes Betragsfeld selbst. {@code null} und Werte, die {@code Digits} schon ablehnt, prüft
 * sie wie das Backend trotzdem: Mehr als 2 Stellen hat keine Währung.
 */
export function nachkommastellenPruefen(
  feld: string,
  wert: Dezimal | null,
  waehrung: string | null,
): Feldfehler[] {
  if (wert === null || !waehrung || !istDezimal(wert)) {
    return [];
  }
  const erlaubt = waehrungStellen(waehrung);
  return dezimalStellen(wert).nachKomma > erlaubt
    ? [{ feld, code: NACHKOMMASTELLEN, parameter: { stellen: erlaubt } }]
    : [];
}
