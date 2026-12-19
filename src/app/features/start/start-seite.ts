import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  PendingTasks,
  untracked,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Komponente } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { istVerfuegbar, komponenteTitel } from '../../core/komponenten/komponente';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { monatText } from '../../shared/format/monat';
import { HinweisBox } from '../../shared/hinweis-box/hinweis-box';
import { Kachel } from '../../shared/kachel/kachel';
import { seitenaktionenMelden } from '../../shared/seitenaktionen/seitenaktionen';
import { geladen } from '../../shared/zustaende/ladezustand';
import { KachelLadung } from './kachel-ladung';
import { KACHELN } from './kacheln';

/**
 * Überblick nach der Anmeldung: je gebuchter Komponente eine Kachel, von dort geht es weiter. Noch nicht verfügbare
 * Komponenten zeigen ihre Platzhalter-Kachel immer, auch wenn sie ausgeschaltet sind. Die Kacheln liefern die
 * Fachmodule ({@link KACHELN}); ihr Code lädt erst, wenn sie angezeigt werden, bis dahin steht der Rahmen mit
 * „Wird geladen …“ wie beim Laden ihrer Daten.
 */
@Component({
  selector: 'app-start-seite',
  imports: [NgComponentOutlet, Kachel, HinweisBox, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './start-seite.html',
  styleUrl: './start-seite.scss',
})
export class StartSeite {
  private readonly auth = inject(AuthService);
  private readonly haushalt = inject(HaushaltZustand);

  protected readonly vorname = computed(() => this.auth.nutzer()?.vorname);

  /** Reine Anzeige, darf daher aus dem Browser kommen; der Monatsname folgt der Sprache. */
  private readonly heute = new Date();
  private readonly sprache = inject(SpracheZustand);
  protected readonly monat = computed(() => monatText(this.heute, this.sprache.aktuell()));
  protected readonly komponenteTitel = komponenteTitel;

  /**
   * Währung des Haushalts für die Beispielbeträge der Platzhalter-Kacheln. Reine Beispielwerte ohne fachliche
   * Bedeutung, daher ohne Lade- und Fehlerzustand: bis zur Antwort und ohne Antwort Euro.
   */
  private readonly haushalte = inject(HaushaltService);
  private readonly haushaltswaehrung = geladen(
    rxResource({ stream: () => this.haushalte.lesen().pipe(map(({ waehrung }) => waehrung)) }),
  );
  protected readonly waehrung = computed(() => this.haushaltswaehrung() ?? 'EUR');

  private readonly ladungen = KACHELN.map(
    (eintrag) => new KachelLadung(eintrag, inject(PendingTasks)),
  );
  /** Angezeigte Kacheln in fester Reihenfolge. */
  protected readonly kacheln = computed(() =>
    this.ladungen.filter(({ eintrag }) => this.zeigen(eintrag.komponente)),
  );

  constructor() {
    effect(() => {
      const kacheln = this.kacheln();
      untracked(() => kacheln.forEach((kachel) => kachel.laden()));
    });
    seitenaktionenMelden(() => ({ titel: this.sprache.text('seite.uebersicht') }));
  }

  /** Ohne geladene Komponenten keine Kachel: Die Shell zeigt dann einen Hinweis. */
  private zeigen(komponente: Komponente): boolean {
    if (this.haushalt.komponentenFehler()) {
      return false;
    }
    return !istVerfuegbar(komponente) || this.haushalt.komponenten().includes(komponente);
  }
}
