import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { Schluessel } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { EINSTELLUNGEN } from '../../shared/nutzermenue/nutzermenue';
import { Hauptaktion, seitenaktionenMelden } from '../../shared/seitenaktionen/seitenaktionen';

/**
 * Im Navigations-State: Die Einstellungen haben die Unterseite selbst geöffnet, der vorige Eintrag im
 * Verlauf sind also sie, samt ihrer eigenen Herkunft.
 */
const INTERN = 'intern';

/** State für die Links der Einstellungen auf ihre Unterseiten. */
export const UNTERSEITE_STATE = { [INTERN]: true };

/**
 * Meldet Titel, Pfad „Einstellungen ›“ (ab 901 px), „Zurück“ (bis 900 px) und die schmale Spalte einer
 * Unterseite der Kopfzeile (Injection-Kontext). Die Texte folgen einem Sprachwechsel. Pfad und „Zurück“ führen
 * immer zu den Einstellungen, von dort geöffnet im Verlauf zurück, damit deren „Zurück“ weiter zur ursprünglichen
 * Herkunft führt. Eine Liste über die volle Breite (Kategorien) meldet {@code breit} und ihre Hauptaktion.
 */
export function zurueckZuEinstellungen(
  titel: Schluessel,
  { breit = false, neu }: { breit?: boolean; neu?: () => Hauptaktion | undefined } = {},
): void {
  const sprache = inject(SpracheZustand);
  const intern = !!(inject(Location).getState() as Record<string, unknown> | null)?.[INTERN];
  seitenaktionenMelden(() => {
    const text = sprache.text('seite.einstellungen');
    const ziel = { ziel: EINSTELLUNGEN, text, verlauf: intern };
    return {
      titel: sprache.text(titel),
      pfad: { ...ziel, label: null },
      zurueck: { ...ziel, label: sprache.text('aktion.zurueckZu', { seite: text }) },
      neu: neu?.(),
      schmal: !breit,
    };
  });
}
