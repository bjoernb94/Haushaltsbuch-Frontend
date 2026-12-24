import { Kontotyp } from '../../core/api/api';
import { Schluessel } from '../../core/sprache/schluessel';

/** Texte der Kontotypen (KA-2), in der Reihenfolge der Auswahl. */
export const KONTOTYP_TEXT: Readonly<Record<Kontotyp, Schluessel>> = {
  GIROKONTO: 'finanzen.kontotyp.GIROKONTO',
  TAGESGELD: 'finanzen.kontotyp.TAGESGELD',
  FESTGELD: 'finanzen.kontotyp.FESTGELD',
  SPARKONTO: 'finanzen.kontotyp.SPARKONTO',
};
