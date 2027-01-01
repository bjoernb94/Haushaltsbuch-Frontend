import { Location } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { EINSTELLUNGEN } from '../../../shared/nutzermenue/nutzermenue';

/** Die Seite; das Formular liegt als Kind-Route darüber ({@code neu} bzw. die ID der Kategorie). */
export const KATEGORIEN = `${EINSTELLUNGEN}/kategorien`;

/**
 * Im Navigations-State: Die Seite hat das Formular selbst geöffnet, der vorige Eintrag im Verlauf ist also das Ziel
 * beim Schließen. Ohne (Link geteilt, neu geladen) ersetzt das Schließen den Eintrag.
 */
const INTERN = 'intern';

/**
 * Öffnen und Schließen des Formulars „Neue Kategorie“ und „Kategorie bearbeiten“ (Kind-Routen der Seite), sodass die
 * Zurück-Taste schließt und geteilte Links funktionieren, wie bei „Buchung erfassen“ (docs/oberflaeche.md). Die Seite
 * stellt sie bereit, das Formular nutzt dieselbe.
 */
@Injectable()
export class KategorieNavigation {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  /** State für die Hauptaktion „Neue Kategorie“, damit Schließen im Verlauf zurückgeht. */
  readonly state = { [INTERN]: true };

  neu(): void {
    void this.router.navigate([KATEGORIEN, 'neu'], { scroll: 'manual', state: this.state });
  }

  bearbeiten(id: string): void {
    void this.router.navigate([KATEGORIEN, id], { scroll: 'manual', state: this.state });
  }

  /** Zurück im Verlauf, wenn die Seite das Formular geöffnet hat, sonst zur Seite. Eingaben fragt der Guard. */
  schliessen(): void {
    if ((this.location.getState() as Record<string, unknown> | null)?.[INTERN]) {
      this.location.back();
    } else {
      void this.router.navigateByUrl(KATEGORIEN, { replaceUrl: true, scroll: 'manual' });
    }
  }
}
