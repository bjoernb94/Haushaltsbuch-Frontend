import { Dezimal, dezimalKanonisch, istNegativ, ohneVorzeichen } from '../../core/dezimal/dezimal';
import { waehrungStellen } from '../../core/waehrung/waehrung';

/**
 * Zahlen in Eingabefeldern (Beträge, Prozent) nach dem Format des Nutzers lesen und zeigen (#319). Das Feld hält immer
 * den gelesenen Wert ({@link Zahleingabe}) als Dezimal-String wie die API (#325), nie den Text: Ein Formatwechsel ändert
 * so nur die Anzeige. Gelesen wird streng, lieber abgelehnt als geraten: nur die Schreibweise des Formats,
 * Tausendertrenner nur korrekt gesetzt und nur bei Beträgen. Zu viele Nachkommastellen lehnt nicht das Lesen ab, sondern die Prüfung des Werts ({@code Digits},
 * {@code Nachkommastellen}).
 */

/** Was sich nicht lesen ließ, mit dem Text, damit ein zweites Feld am selben Wert ihn zeigen kann. */
export type Lesefehler =
  | { lesefehler: 'unlesbar'; text: string }
  /** Nach dem Dezimaltrenner genau drei Ziffern: „1.234“ bei {@code en-GB} kann auch 1234 heißen. */
  | { lesefehler: 'mehrdeutig'; text: string; gemeint: Dezimal };

/** Der Wert eines Zahlenfelds: der Dezimal-String, {@code null} für leer, sonst der {@link Lesefehler}. */
export type Zahleingabe = Dezimal | null | Lesefehler;

/** Betrag: mit Tausendertrennern und Minus (sinkender Preis); Prozent: ohne beides. */
export type Zahlart = 'betrag' | 'prozent';

interface Trenner {
  gruppe: string;
  dezimal: string;
}

const TRENNER = new Map<string, Trenner>();

/** Tausender- und Dezimaltrenner des Formats, z. B. „.“ und „,“ bei {@code de-DE}. */
export function trenner(format: string): Trenner {
  let t = TRENNER.get(format);
  if (!t) {
    const teile = new Intl.NumberFormat(format).formatToParts(12345.6);
    t = {
      gruppe: teile.find(({ type }) => type === 'group')?.value ?? '',
      dezimal: teile.find(({ type }) => type === 'decimal')?.value ?? '.',
    };
    TRENNER.set(format, t);
  }
  return t;
}

function maskiert(zeichen: string): string {
  return zeichen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Nachkommastellen eines Betrags in der Währung (ISK keine); ohne gewählte Währung zwei. */
export function betragStellen(waehrung: string): number {
  return waehrung ? waehrungStellen(waehrung) : 2;
}

export function istLesefehler(eingabe: Zahleingabe): eingabe is Lesefehler {
  return eingabe !== null && typeof eingabe === 'object';
}

/** Der Dezimal-String für die Anfrage; leer und nicht lesbar sind {@code null}. */
export function zahlWert(eingabe: Zahleingabe): Dezimal | null {
  return typeof eingabe === 'string' ? eingabe : null;
}

/**
 * Liest eine Eingabe im Format, z. B. bei {@code de-DE} „1.234,50“, „1234,5“ und „,5“; bei {@code en-GB} „1,234.50“.
 * Leerraum am Rand zählt nicht, leer ist {@code null}. Abgelehnt werden andere Zeichen (auch Währungszeichen und
 * Leerzeichen als Tausendertrenner), falsch gesetzte Tausendertrenner („12.50“ bei {@code de-DE}), ein Trenner am Ende
 * und eine Eingabe ohne Ziffer; „1.234“ bei {@code en-GB} ist {@code mehrdeutig}. Wie viele Stellen erlaubt sind, prüft
 * nicht das Lesen, sondern die Regel {@code Digits}. Ergebnis kanonisch ({@code dezimalKanonisch}): „1.234,50“ wird
 * {@code "1234.5"}.
 */
export function zahlLesen(eingabe: string, format: string, art: Zahlart): Zahleingabe {
  const text = eingabe.trim();
  if (!text) {
    return null;
  }
  const { gruppe, dezimal } = trenner(format);
  const g = maskiert(gruppe);
  const d = maskiert(dezimal);
  const ganz = art === 'betrag' && gruppe ? `\\d+|\\d{1,3}(?:${g}\\d{3})+` : '\\d+';
  const minus = art === 'betrag' ? '-?' : '';
  const teile = new RegExp(`^(${minus})(${ganz})?(?:${d}(\\d+))?$`).exec(text);
  const [, vorzeichen = '', vorKomma = '', nachKomma] = teile ?? [];
  const ziffern = (vorKomma + (nachKomma ?? '')).replace(/\D/g, '');
  if (!teile || !ziffern) {
    return { lesefehler: 'unlesbar', text: eingabe };
  }
  if (art === 'betrag' && /^[1-9]\d{0,2}$/.test(vorKomma) && nachKomma?.length === 3) {
    return {
      lesefehler: 'mehrdeutig',
      text: eingabe,
      gemeint: dezimalKanonisch(vorzeichen + vorKomma + nachKomma),
    };
  }
  // Ab hier kanonisch („-1234.5“), kein Text des Nutzers mehr.
  return dezimalKanonisch(
    `${vorzeichen}${vorKomma.split(gruppe).join('') || '0'}.${nachKomma ?? '0'}`,
  );
}

/**
 * Eine Zahl, wie das Feld sie zeigt: mit mindestens {@code stellen} Nachkommastellen, nie gerundet (so sieht man, wie
 * die Eingabe gelesen wurde), Beträge mit Tausendertrennern. „1234,5“ wird bei {@code de-DE} mit 2 Stellen „1.234,50“.
 */
export function zahlEingabeText(wert: Dezimal, format: string, art: Zahlart, stellen = 0): string {
  const { gruppe, dezimal } = trenner(format);
  const [ganz, bruch = ''] = ohneVorzeichen(dezimalKanonisch(wert)).split('.');
  const gruppiert = art === 'betrag' ? ganz.replace(/\B(?=(\d{3})+$)/g, gruppe) : ganz;
  const nachKomma = bruch.padEnd(stellen, '0');
  return `${istNegativ(wert) ? '-' : ''}${gruppiert}${nachKomma ? dezimal + nachKomma : ''}`;
}

/** Platzhalter eines Betragsfelds: „0,00“ bzw. „0.00“, ohne Nachkommastellen (ISK) „0“. */
export function zahlPlatzhalter(format: string, stellen: number): string {
  return zahlEingabeText('0', format, 'betrag', stellen);
}

/** Beispiel eines Betrags für Fehlertexte, mit Tausendertrenner: „1.234,50“, ohne Nachkommastellen „1.234“. */
export function betragBeispiel(format: string, stellen: number): string {
  return zahlEingabeText(stellen ? '1234.5' : '1234', format, 'betrag', stellen);
}
