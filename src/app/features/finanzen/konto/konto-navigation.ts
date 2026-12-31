import { Location } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Router,
  Scroll,
} from '@angular/router';
import { buchungPfad, kontoPfad } from '../finanzen-pfade';

/**
 * Im Navigations-State: Die Kontoseite hat den Dialog selbst geöffnet, der vorige Eintrag im Verlauf ist also das
 * Ziel beim Schließen. Ohne (Link geteilt, neu geladen) ersetzt das Schließen den Eintrag.
 */
const INTERN = 'intern';

/**
 * Öffnen und Schließen des Dialogs „Buchung erfassen“ und „Buchung bearbeiten“ (Kind-Routen der Kontoseite), sodass
 * die Zurück-Taste schließt und geteilte Links funktionieren, wie bei den Verträgen (docs/oberflaeche.md). Die
 * Kontoseite stellt sie bereit, der Dialog nutzt dieselbe.
 */
@Injectable()
export class KontoNavigation {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  /** State für die Hauptaktion „Buchung erfassen“, damit Schließen im Verlauf zurückgeht. */
  readonly state = { [INTERN]: true };

  /**
   * Der Dialog schließt gerade. Geht das zurück im Verlauf, stellt der Router danach die alte Scrollposition her; wer
   * danach zu einer Zeile scrollen will, wartet, bis das vorbei ist ({@code Scroll}, ohne Scroller nach einer Task).
   */
  readonly schliesst = signal(false);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof Scroll || e instanceof NavigationCancel || e instanceof NavigationError) {
        this.schliesst.set(false);
      } else if (e instanceof NavigationEnd || e instanceof NavigationSkipped) {
        setTimeout(() => this.schliesst.set(false));
      }
    });
  }

  /** Mit dem Monat der Seite ({@code ?monat=}), damit Schließen zu ihm zurückkehrt, auch ohne Verlauf. */
  bearbeiten(kontoId: string, buchungId: string, monat: string | undefined): void {
    void this.router.navigate(buchungPfad(kontoId, buchungId), {
      queryParams: { monat },
      scroll: 'manual',
      state: this.state,
    });
  }

  /**
   * Schließt den Dialog: zurück im Verlauf, wenn die Seite ihn geöffnet hat (so führt die Zurück-Taste nicht wieder
   * hinein), sonst zur Seite des Kontos, im Monat aus der Adresse des Dialogs. Ungespeicherte Eingaben fragt der Guard der Route.
   */
  schliessen(kontoId: string): void {
    this.schliesst.set(true);
    if ((this.location.getState() as Record<string, unknown> | null)?.[INTERN]) {
      this.location.back();
    } else {
      void this.router.navigate(kontoPfad(kontoId), {
        queryParamsHandling: 'preserve',
        replaceUrl: true,
        scroll: 'manual',
      });
    }
  }
}
