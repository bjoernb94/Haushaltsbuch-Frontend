import { InjectionToken } from '@angular/core';
import de from './texte/de.json';
import { Sprache } from './sprachen';

/** Texte einer Sprache: verschachtelt wie `de.json`. */
export type Texte = typeof de;

/** Texte der Quellsprache, ohne Laden verfügbar. */
export const QUELLTEXTE: Texte = de;

/**
 * Texte einer anderen Sprache als der Quellsprache (deren Texte liegen als `QUELLTEXTE` im Start-Bundle): per
 * `import()` aus einer eigenen Datei mit Hash im Namen. So holt der Browser nach einem Update die neuen Texte, nginx
 * und CSP brauchen nichts Eigenes, und die Anfrage läuft nicht über `HttpClient` (also nicht unter `/api`, ADR 0029).
 * Den Pfad mit Platzhalter löst esbuild auf alle Dateien in `texte/` auf: Eine neue Sprache braucht hier keinen Code.
 */
export async function texteLaden(sprache: Sprache): Promise<Texte> {
  const modul = (await import(`./texte/${sprache}.json`)) as { default: Texte };
  return modul.default;
}

/** Lädt die Texte einer Sprache; in Tests austauschbar (z. B. für ein scheiterndes Laden). */
export const TEXTE_LADEN = new InjectionToken<(sprache: Sprache) => Promise<Texte>>('TEXTE_LADEN', {
  factory: () => texteLaden,
});
