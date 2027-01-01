import { KategorieAntwort, Kategorieart, Kategoriefarbe, KategorieSchluessel } from '../api/api';
import { TextFunktion } from '../sprache/schluessel';
import { Benannt, KATEGORIEFARBEN, kategorieName } from './kategorie-texte';

/**
 * Was Einstellungen und Kategorieauswahl beim Anlegen gleich prüfen und vorschlagen: die Farbe und ob ein Name schon
 * vergeben ist.
 */

/** Vorschlag beim Anlegen: die erste Farbe der Palette, die in der Art noch frei ist, sonst Grau (AN-20). */
export function farbvorschlag(
  katalog: readonly Pick<KategorieAntwort, 'art' | 'farbe'>[],
  art: Kategorieart,
): Kategoriefarbe {
  const belegt = new Set(katalog.filter((k) => k.art === art).map((k) => k.farbe));
  return KATEGORIEFARBEN.find((farbe) => !belegt.has(farbe)) ?? 'GRAU';
}

/** Der Vergleich beim Namen: ohne Groß- und Kleinschreibung, wie im Backend. */
export function nameVergleich(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/** Die Namen der Standardkategorien je Sprache, für den Vergleich mit neuen Namen. */
export type Standardnamen = readonly Readonly<Record<KategorieSchluessel, string>>[];

/**
 * Ob eine andere Kategorie des Katalogs (auch eine ausgeblendete) schon so heißt. Die übersetzten Namen der
 * Standardkategorien kennt nur die SPA: Ein neuer Name darf keinem davon gleichen, in keiner Sprache, sonst stünde er
 * in einer Oberfläche doppelt da.
 */
export function nameVergeben(
  name: string,
  katalog: readonly (Benannt & Pick<KategorieAntwort, 'id'>)[],
  standardnamen: Standardnamen,
  text: TextFunktion,
  ausser: string | null = null,
): boolean {
  const gesucht = nameVergleich(name);
  return katalog
    .filter((k) => k.id !== ausser)
    .some((k) => {
      const schluessel = k.schluessel;
      const namen = schluessel
        ? [
            kategorieName(k, text),
            // Fehlt einer Sprache ein Name, zählt sie für diese Kategorie nicht.
            ...standardnamen
              .map((n): string | undefined => n[schluessel])
              .filter((n) => n !== undefined),
          ]
        : [k.name ?? ''];
      return namen.some((n) => nameVergleich(n) === gesucht);
    });
}
