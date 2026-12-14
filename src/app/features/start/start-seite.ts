import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Komponente, Waehrung } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { istVerfuegbar } from '../../core/komponenten/komponente';
import { BetragPipe } from '../../shared/format/betrag.pipe';
import { seitenaktionenMelden } from '../../shared/seitenaktionen/seitenaktionen';
import { FinanzKachel } from './finanz-kachel/finanz-kachel';
import { Kachel } from './kachel/kachel';
import { VertragKachel } from './vertrag-kachel/vertrag-kachel';

/**
 * Überblick nach der Anmeldung: je gebuchter Komponente eine Kachel, von dort geht es weiter. Noch nicht verfügbare
 * Bereiche zeigen ihre Platzhalter-Kachel immer, auch wenn sie ausgeschaltet sind.
 */
@Component({
  selector: 'app-start-seite',
  imports: [Kachel, FinanzKachel, VertragKachel, BetragPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './start-seite.html',
  styleUrl: './start-seite.scss',
})
export class StartSeite {
  private readonly auth = inject(AuthService);
  private readonly haushalt = inject(HaushaltZustand);

  protected readonly vorname = computed(() => this.auth.nutzer()?.vorname);

  /** Reine Anzeige, darf daher aus dem Browser kommen. */
  protected readonly monat = new Intl.DateTimeFormat(inject(LOCALE_ID), {
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  /**
   * Währung des Haushalts für die Beispielbeträge der Platzhalter-Kacheln. Reine Beispielwerte ohne fachliche
   * Bedeutung, daher ohne Lade- und Fehlerzustand: bis zur Antwort und ohne Antwort Euro.
   */
  protected readonly waehrung = signal<Waehrung>('EUR');

  constructor() {
    seitenaktionenMelden(() => ({ titel: 'Übersicht' }));
    inject(HaushaltService)
      .lesen()
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe({ next: ({ waehrung }) => this.waehrung.set(waehrung), error: () => undefined });
  }

  /** Ohne geladene Komponenten keine Kachel: Die Shell zeigt dann einen Hinweis. */
  protected zeigen(komponente: Komponente): boolean {
    if (this.haushalt.komponentenFehler()) {
      return false;
    }
    return !istVerfuegbar(komponente) || this.haushalt.komponenten().includes(komponente);
  }
}
