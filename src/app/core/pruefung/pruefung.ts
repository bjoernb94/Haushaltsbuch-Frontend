import { Feldfehler } from '../api/api';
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
 * Stellen vor und nach dem Komma wie {@code BigDecimal} in Java ({@code Digits}): aus dem Text, den
 * {@code JSON.stringify} schickt, ohne Nullen am Ende des Nachkommateils.
 */
function stellen(wert: number): { vorKomma: number; nachKomma: number } {
  const [mantisse, exponent = '0'] = String(Math.abs(wert)).split('e');
  const [ganz, bruch = ''] = mantisse.split('.');
  let ziffern = (ganz + bruch).replace(/^0+/, '');
  let skala = bruch.length - Number(exponent);
  while (ziffern.endsWith('0')) {
    ziffern = ziffern.slice(0, -1);
    skala--;
  }
  if (ziffern === '') {
    return { vorKomma: 1, nachKomma: 0 };
  }
  return { vorKomma: ziffern.length - skala, nachKomma: Math.max(skala, 0) };
}

/** Nachkommastellen einer Zahl wie {@code Digits} im Backend sie zählt: „12.50“ hat eine. */
export function nachkommastellen(wert: number): number {
  return stellen(wert).nachKomma;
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
  DecimalMin: (wert, p) => {
    const n = zahl(wert);
    const g = grenze(p, 'value')!;
    return n === null || (p['inclusive'] === false ? n > g : n >= g);
  },
  DecimalMax: (wert, p) => {
    const n = zahl(wert);
    const g = grenze(p, 'value')!;
    return n === null || (p['inclusive'] === false ? n < g : n <= g);
  },
  Digits: (wert, p) => {
    const n = zahl(wert);
    if (n === null) return true;
    const { vorKomma, nachKomma } = stellen(n);
    return vorKomma <= grenze(p, 'integer')! && nachKomma <= grenze(p, 'fraction')!;
  },
  PlausiblesDatum: (wert, p) =>
    typeof wert !== 'string' || (wert >= String(p['von']) && wert <= String(p['bis'])),
  Positive: (wert) => (zahl(wert) ?? 1) > 0,
  ErlaubteWaehrung: (wert, p) =>
    typeof wert !== 'string' || (Array.isArray(p['waehrungen']) && p['waehrungen'].includes(wert)),
  ErlaubteSprache: (wert, p) =>
    typeof wert !== 'string' || (Array.isArray(p['sprachen']) && p['sprachen'].includes(wert)),
  ErlaubtesFormat: (wert, p) =>
    typeof wert !== 'string' || (Array.isArray(p['formate']) && p['formate'].includes(wert)),
};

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
  wert: number | null,
  waehrung: string | null,
): Feldfehler[] {
  if (wert === null || !waehrung) {
    return [];
  }
  const erlaubt = waehrungStellen(waehrung);
  return stellen(wert).nachKomma > erlaubt
    ? [{ feld, code: NACHKOMMASTELLEN, parameter: { stellen: erlaubt } }]
    : [];
}
