import { Feldfehler } from '../../core/api/api';
import { NACHKOMMASTELLEN } from '../../core/pruefung/pruefung';
import { Platzhalter, Schluessel } from '../../core/sprache/schluessel';
import { betragBeispiel, Zahleingabe, zahlEingabeText } from '../format/zahl-eingabe';

/** Code für eine Zahl, die sich nicht lesen lässt (z. B. „abc“ oder „12.50“ bei {@code de-DE}); nur in der SPA. */
export const UNLESBAR = 'Unlesbar';

/** Code für einen mehrdeutigen Betrag („1.234“ bei {@code en-GB}), Parameter {@code gemeint}; nur in der SPA. */
export const MEHRDEUTIG = 'Mehrdeutig';

/** Text aus der Übersetzung, meist {@code SpracheZustand.text}. */
export type TextFunktion = (schluessel: Schluessel, platzhalter?: Platzhalter) => string;

/**
 * Feldfehler zu einem Zahlenfeld, das sich nicht lesen ließ (Pfad wie im Backend); für Zahlen und leer keiner. Er
 * gehört vor die Feldregeln: Ohne Zahl fehlt der Wert in der Anfrage, und {@code NotNull} sagte nicht, was falsch ist.
 */
export function lesefehlerPruefen(feld: string, eingabe: Zahleingabe): Feldfehler[] {
  if (eingabe === null || typeof eingabe === 'number') {
    return [];
  }
  return eingabe.lesefehler === 'mehrdeutig'
    ? [{ feld, code: MEHRDEUTIG, parameter: { gemeint: eingabe.gemeint } }]
    : [{ feld, code: UNLESBAR, parameter: {} }];
}

/**
 * Text zu einem Fehler an einem Betragsfeld, wo er vom Format abhängt; sonst {@code undefined}. Mit Beispiel bzw.
 * gemeintem Betrag im Format und mit den Nachkommastellen der Währung ({@code stellen}):
 * „Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.“, „Nicht eindeutig. Meinst du 1,234.00?“.
 */
export function betragFehlerText(
  { code, parameter }: Feldfehler,
  format: string,
  stellen: number,
  text: TextFunktion,
): string | undefined {
  switch (code) {
    case 'NotNull':
    case 'NotEmpty':
    case UNLESBAR:
      return text('gemeinsam.zahl.betragUngueltig', { beispiel: betragBeispiel(format, stellen) });
    case MEHRDEUTIG:
      return text('gemeinsam.zahl.mehrdeutig', {
        betrag: zahlEingabeText(Number(parameter['gemeint']), format, 'betrag', stellen),
      });
    case NACHKOMMASTELLEN:
      return Number(parameter['stellen']) === 0
        ? text('gemeinsam.zahl.ohneNachkommastellen', { beispiel: betragBeispiel(format, 0) })
        : undefined;
    default:
      return undefined;
  }
}
