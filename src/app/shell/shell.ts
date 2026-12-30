import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { HAUSHALT_EINRICHTEN } from '../core/auth/auth.guards';
import { HaushaltZustand } from '../core/haushalt/haushalt-zustand';
import { Sitzung } from '../core/sitzung/sitzung';
import { Fusszeile } from '../shared/fusszeile/fusszeile';
import { HinweisBox } from '../shared/hinweis-box/hinweis-box';
import { Kopfzeile } from '../shared/kopfzeile/kopfzeile';
import { Seitenaktionen } from '../shared/seitenaktionen/seitenaktionen';
import { VerwerfenDialog } from '../shared/verwerfen-dialog/verwerfen-dialog';
import { Hauptmenue } from './hauptmenue/hauptmenue';
import { SitzungAnmelden } from './sitzung/sitzung-anmelden';
import { SitzungWarnung } from './sitzung/sitzung-warnung';
import { TextPipe } from '../core/sprache/text.pipe';

/**
 * Rahmen der angemeldeten Bereiche, auf allen Seiten gleich: ab 901 px links die Seitenleiste, daneben
 * die Kopfzeile mit Titel und Hauptaktion der Seite, darunter die Fußzeile über die ganze Breite. Bis
 * 900 px die Kopfzeile und unten die Tab-Leiste, ohne Fußzeile; eine Seite mit eigener Leiste
 * (Seitenaktionen) hat beides nicht. Den Systemstatus zeigen hier nur die Einstellungen. Hier läuft die Uhr der
 * Sitzung: Warnung vor dem Ablauf und neu anmelden danach. Zeigt ein Neuladen der Komponenten, dass es keinen
 * Haushalt gibt (z. B. nach „Erneut versuchen“), geht es zu Schritt 2 der Registrierung; beim Betreten prüft das der
 * {@code haushaltGuard}.
 */
@Component({
  selector: 'app-shell',
  imports: [
    TextPipe,
    RouterOutlet,
    Hauptmenue,
    Fusszeile,
    HinweisBox,
    Kopfzeile,
    VerwerfenDialog,
    SitzungWarnung,
    SitzungAnmelden,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly haushalt = inject(HaushaltZustand);

  protected readonly komponentenFehler = this.haushalt.komponentenFehlerGrund;
  protected readonly komponentenFehlerId = this.haushalt.komponentenFehlerId;
  protected readonly aktionen = inject(Seitenaktionen).aktionen;

  constructor() {
    inject(Sitzung).ueberwachen(inject(DestroyRef));

    const router = inject(Router);
    effect(() => {
      if (this.haushalt.ohneHaushalt()) {
        void router.navigateByUrl(HAUSHALT_EINRICHTEN);
      }
    });
  }

  protected komponentenLaden(): void {
    this.haushalt.laden().subscribe();
  }
}
