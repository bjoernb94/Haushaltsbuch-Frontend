import { Feldfehler, HaushaltAnfrage, Komponente, Waehrung } from '../../../core/api/api';
import { anfragePruefen } from '../../../core/pruefung/pruefung';

export const FELDER = ['waehrung', 'komponenten'] as const;

export type Feld = (typeof FELDER)[number];

export interface HaushaltWerte {
  waehrung: Waehrung;
  komponenten: Komponente[];
}

export function haushaltAnfrage(w: HaushaltWerte): HaushaltAnfrage {
  return { waehrung: w.waehrung, komponenten: w.komponenten };
}

/** Feldfehler vor dem Absenden: die Feldregeln der Anfrage (ADR 0025 im Backend). */
export function haushaltPruefen(w: HaushaltWerte): Feldfehler[] {
  return anfragePruefen('HaushaltAnfrage', haushaltAnfrage(w));
}

/** Das Formularfeld zum Pfad eines Feldfehlers; {@code komponenten[1]} gehört zur ganzen Auswahl. */
export function haushaltFeld(pfad: string): Feld | undefined {
  const name = pfad.replace(/\[\d+\]$/, '');
  return FELDER.find((feld) => feld === name);
}

/** Eigener Text der Seite; {@code undefined}, wenn der allgemeine aus {@code core/fehler} passt. */
export function haushaltFehlerText(feld: Feld, { code }: Feldfehler): string | undefined {
  if (code !== 'NotNull' && code !== 'NotEmpty') {
    return undefined;
  }
  return feld === 'komponenten'
    ? 'Bitte wähle mindestens eine Komponente aus.'
    : 'Bitte wähle eine Währung aus.';
}
