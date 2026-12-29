import { Importzustand } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { fehlerSchluessel } from '../../../core/fehler/fehler-text';
import { problemCode } from '../../../core/fehler/problem';
import { Schluessel } from '../../../core/sprache/schluessel';

/** Ein offener Import, der gelesen wird oder gelesen ist: Hochladen geht dort nicht mehr, der Hinweis führt zu ihm. */
export type Gelesen = Extract<Importzustand, 'LESEN' | 'PRUEFEN' | 'FEHLGESCHLAGEN'>;

export function istGelesen(zustand: Importzustand): zustand is Gelesen {
  return zustand === 'LESEN' || zustand === 'PRUEFEN' || zustand === 'FEHLGESCHLAGEN';
}

/** Hinweis auf den offenen Import eines Kontos je Zustand, auf der Seite des Kontos und in Schritt 1. */
export const OFFEN_TEXT: Readonly<Record<Gelesen, { text: Schluessel; link: Schluessel }>> = {
  LESEN: { text: 'finanzen.offenerImport.lesen', link: 'finanzen.offenerImport.lesenLink' },
  PRUEFEN: { text: 'finanzen.offenerImport.pruefen', link: 'finanzen.offenerImport.pruefenLink' },
  FEHLGESCHLAGEN: {
    text: 'finanzen.offenerImport.fehlgeschlagen',
    link: 'finanzen.offenerImport.fehlgeschlagenLink',
  },
};

const TITEL = { schluessel: 'finanzen.import.meldung.hochladenFehler' } as const;

/** Grenzen für die Summe der Dateien, die nur das Backend prüft: Der Text sagt, was zu tun ist. */
const ZU_GROSS: Readonly<Record<string, Schluessel>> = {
  IMPORT_ZU_GROSS: 'finanzen.import.meldung.zuGross',
  DATEIEN_IM_HAUSHALT_ZU_GROSS: 'finanzen.import.meldung.haushaltZuGross',
};

/**
 * Toast, wenn „Weiter zur Vorschau“ abbricht. Die Auswahl bleibt; ein neuer Versuch lädt nur, was fehlt. Über
 * 100 MB zusammen ({@code IMPORT_ZU_GROSS}), über 500 MB in allen offenen Importen des Haushalts
 * ({@code DATEIEN_IM_HAUSHALT_ZU_GROSS}) und ohne Server bleibt er stehen wie im Canvas; der offene Import eines
 * anderen Tabs ({@code IMPORT_OFFEN}), ein Import, der schon gelesen wird, und einer, den es nicht mehr gibt,
 * melden sich als Info; dann {@code true}: Die Seite lädt neu.
 */
export function importFehlerMelden(
  benachrichtigungen: Benachrichtigungen,
  error: unknown,
): boolean {
  const code = problemCode(error);
  const zuGross = code && ZU_GROSS[code];
  if (zuGross) {
    benachrichtigungen.melden({
      art: 'fehler',
      titel: TITEL,
      text: { schluessel: zuGross },
      dauerhaft: true,
    });
    return false;
  }
  if (code === 'IMPORT_OFFEN' || code === 'IMPORT_NICHT_AENDERBAR' || code === 'NICHT_GEFUNDEN') {
    const titel: Record<string, Schluessel> = {
      IMPORT_OFFEN: 'finanzen.import.meldung.offen',
      IMPORT_NICHT_AENDERBAR: 'finanzen.import.meldung.nichtAenderbar',
      NICHT_GEFUNDEN: 'finanzen.import.meldung.nichtGefunden',
    };
    benachrichtigungen.melden({ art: 'info', titel: { schluessel: titel[code] } });
    return true;
  }
  if (fehlerSchluessel(error) === 'gemeinsam.fehler.erneut.nichtErreichbar') {
    benachrichtigungen.melden({
      art: 'fehler',
      titel: TITEL,
      text: { schluessel: 'finanzen.import.meldung.nichtErreichbar' },
      dauerhaft: true,
    });
  } else {
    fehlerMelden(benachrichtigungen, TITEL, error);
  }
  return false;
}
