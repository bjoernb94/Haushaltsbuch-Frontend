import Big from 'big.js';

/**
 * Dezimalwerte der API (Beträge, Prozent) als Dezimal-String, z. B. {@code "1234.50"} (#325, Backend #301). Die SPA
 * hält sie überall als String und wandelt sie nie in {@code number}: Eine JavaScript-Zahl trifft nicht jeden
 * Dezimalwert genau. Angezeigt wird der String direkt mit {@code Intl.NumberFormat} ({@code shared/format}).
 *
 * Vergleichen, Stellen zählen und Lesen geht nur über dieses Modul; nur hier darf {@code big.js} importiert werden
 * (ESLint). Nach außen gibt es nur Strings, kein {@code Big}. Rechnen ist Sache des Backends (ADR 0010); dafür gibt es
 * hier bewusst nichts.
 */

/** Ein Dezimal-String wie in der API: {@code ^-?[0-9]+(\.[0-9]+)?$}, z. B. {@code "52.20"} oder {@code "-3"}. */
export type Dezimal = string;

/** Eigener Konstruktor, damit die Einstellung nicht global gilt; streng: keine {@code number} hinein oder heraus. */
const D = Big();
D.strict = true;

/** Das Muster der Regel {@code Dezimalzahl} im Backend. */
const MUSTER = /^-?[0-9]+(\.[0-9]+)?$/;

/** Ob ein Wert ein Dezimal-String in der Schreibweise der API ist. */
export function istDezimal(wert: unknown): wert is Dezimal {
  return typeof wert === 'string' && MUSTER.test(wert);
}

/**
 * Kanonische Schreibweise: ohne führende Nullen und ohne Nullen am Ende des Nachkommateils, {@code "-0"} wird
 * {@code "0"}; z. B. {@code "007.50"} → {@code "7.5"}. Nur für Dezimal-Strings ({@link istDezimal}).
 */
export function dezimalKanonisch(wert: Dezimal): Dezimal {
  const zahl = new D(wert);
  return zahl.eq('0') ? '0' : zahl.toFixed();
}

/** Vergleicht genau: negativ, wenn {@code a < b}, 0 bei gleich, positiv, wenn {@code a > b}; „1.50“ gleich „1.5“. */
export function dezimalVergleichen(a: Dezimal, b: Dezimal): -1 | 0 | 1 {
  return new D(a).cmp(b);
}

/** Ob der Wert kleiner als 0 ist; „-0“ nicht. */
export function istNegativ(wert: Dezimal): boolean {
  return new D(wert).lt('0');
}

/** Betrag ohne Vorzeichen als String, z. B. {@code "-12.50"} → {@code "12.50"} (Schreibweise bleibt). */
export function ohneVorzeichen(wert: Dezimal): Dezimal {
  return wert.startsWith('-') ? wert.slice(1) : wert;
}

/**
 * Stellen vor und nach dem Komma wie {@code @Digits} im Backend ({@code BigDecimal.stripTrailingZeros()}): „12.50“ hat
 * 2 vor und 1 nach dem Komma, „0.05“ −1 vor und 2 nach dem Komma, „0“ 1 und 0.
 */
export function dezimalStellen(wert: Dezimal): { vorKomma: number; nachKomma: number } {
  // c: Ziffern ohne Nullen am Ende, e: Exponent der ersten Ziffer (öffentliche Felder von big.js).
  const { c, e } = new D(wert);
  if (c.length === 1 && c[0] === 0) {
    return { vorKomma: 1, nachKomma: 0 };
  }
  const skala = c.length - e - 1;
  return { vorKomma: c.length - skala, nachKomma: Math.max(skala, 0) };
}

/** Nachkommastellen wie {@code @Digits} im Backend sie zählt: „12.50“ hat eine. */
export function nachkommastellen(wert: Dezimal): number {
  return dezimalStellen(wert).nachKomma;
}

/**
 * Nur zum Zeichnen (Preisverlauf): wo {@code wert} zwischen {@code min} und {@code max} liegt, als Anteil von 0 bis 1;
 * bei {@code min = max} 0. Ein Anteil für Koordinaten, kein Dezimalwert: Die Genauigkeit einer {@code number} reicht.
 */
export function dezimalLage(wert: Dezimal, min: Dezimal, max: Dezimal): number {
  const spanne = new D(max).minus(min);
  if (spanne.eq('0')) {
    return 0;
  }
  return Number(new D(wert).minus(min).div(spanne).toFixed(6));
}

/**
 * Nur zum Zeichnen (Preisverlauf): Grenzen der Achse für {@code werte}, bei nur einem Wert 10 % darunter und darüber,
 * damit die Linie nicht am Rand liegt.
 */
export function achsenGrenzen(werte: readonly Dezimal[]): { min: Dezimal; max: Dezimal } {
  const sortiert = werte.map((wert) => new D(wert)).sort((a, b) => a.cmp(b));
  const min = sortiert[0];
  const max = sortiert[sortiert.length - 1];
  return min.eq(max)
    ? { min: min.times('0.9').toFixed(), max: max.times('1.1').toFixed() }
    : { min: min.toFixed(), max: max.toFixed() };
}
