import { zahlEingabeText } from './zahl-eingabe';

/** Eine ganze Anzahl mit Tausendertrennern im Format, z. B. „1.213“ für Texte wie die Rückfrage beim Löschen. */
export function anzahlText(anzahl: number, format: string): string {
  return zahlEingabeText(String(anzahl), format, 'betrag');
}
