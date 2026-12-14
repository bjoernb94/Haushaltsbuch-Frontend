import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HaushaltAntwort, Komponente } from '../../../core/api/api';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { fehlerGrund } from '../../../core/fehler/fehler-text';
import { problemCode } from '../../../core/fehler/problem';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { KOMPONENTEN } from '../../../core/komponenten/komponente';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { zurueckZuEinstellungen } from '../unterseite';

type Eintrag = (typeof KOMPONENTEN)[number];

/**
 * Komponenten ein- und ausschalten; jeder Schalter speichert sofort. Lädt den Haushalt beim Öffnen selbst
 * (ADR 0018) und schickt jede Änderung mit seiner {@code version}; die Komponenten jeder Antwort gehen an
 * {@code HaushaltZustand}, damit Hauptmenü und Startseite sofort passen. Rückmeldung als Toast, nur der 409-Hinweis
 * steht auf der Seite. Ob mindestens eine aktiv bleibt, entscheidet das Backend (VALIDIERUNG); die Sperre
 * der letzten dient nur der Bedienung.
 */
@Component({
  selector: 'app-komponenten-seite',
  imports: [HinweisBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './komponenten-seite.html',
  styleUrl: './komponenten-seite.scss',
})
export class KomponentenSeite {
  private readonly service = inject(HaushaltService);
  private readonly haushaltZustand = inject(HaushaltZustand);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly komponenten = KOMPONENTEN;

  protected readonly zustand = signal<'laedt' | 'fehler' | 'da'>('laedt');
  /** Grund des Ladefehlers ({@code fehlerGrund()}). */
  protected readonly ladefehler = signal('');
  /** Der gespeicherte Stand samt {@code version}. */
  private readonly gespeichert = signal<HaushaltAntwort | null>(null);
  /** Was die Schalter zeigen: der gespeicherte Stand, während einer Anfrage schon mit der Änderung. */
  protected readonly auswahl = signal<ReadonlySet<Komponente>>(new Set());
  /** Die Komponente, deren Änderung gerade gespeichert wird; solange nimmt kein Schalter Eingaben an. */
  protected readonly speichert = signal<Komponente | null>(null);
  protected readonly konflikt = signal(false);

  protected readonly anzahl = computed(() => this.auswahl().size);

  constructor() {
    zurueckZuEinstellungen('Komponenten');
    this.laden();
  }

  protected laden(): void {
    this.zustand.set('laedt');
    this.service
      .lesen()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (antwort) => {
          this.uebernehmen(antwort);
          this.zustand.set('da');
        },
        error: (error: unknown) => {
          this.ladefehler.set(fehlerGrund(error));
          this.zustand.set('fehler');
        },
      });
  }

  /** Die letzte eingeschaltete Komponente lässt sich nicht ausschalten. */
  protected letzte(komponente: Komponente): boolean {
    return this.anzahl() === 1 && this.auswahl().has(komponente);
  }

  protected umschalten(event: Event, eintrag: Eintrag): void {
    const gespeichert = this.gespeichert();
    if (!gespeichert || this.speichert() || this.letzte(eintrag.wert)) {
      // aria-disabled statt disabled, damit der Fokus bleibt; der Klick darf den Schalter nicht umlegen.
      event.preventDefault();
      return;
    }
    const auswahl = new Set(this.auswahl());
    const an = !auswahl.delete(eintrag.wert);
    if (an) {
      auswahl.add(eintrag.wert);
    }
    this.auswahl.set(auswahl);
    this.speichert.set(eintrag.wert);
    this.konflikt.set(false);
    // In der Reihenfolge der Liste, damit die Anfrage nicht von der Klickfolge abhängt.
    const komponenten = KOMPONENTEN.map((k) => k.wert).filter((k) => auswahl.has(k));
    // Nicht abbrechen, wenn man die Seite verlässt: Die Änderung gilt trotzdem, der Toast meldet sie.
    this.service.komponentenAendern({ komponenten, version: gespeichert.version }).subscribe({
      next: (antwort) => {
        this.speichert.set(null);
        this.uebernehmen(antwort);
        this.benachrichtigungen.melden(
          an
            ? {
                art: 'erfolg',
                titel: `${eintrag.kurz} eingeschaltet.`,
                text: 'Der Bereich steht jetzt im Hauptmenü und auf der Startseite.',
              }
            : {
                art: 'erfolg',
                titel: `${eintrag.kurz} ausgeschaltet.`,
                text: 'Deine Daten bleiben erhalten.',
              },
        );
      },
      error: (error: unknown) => this.fehlerBehandeln(error, eintrag, an),
    });
  }

  private fehlerBehandeln(error: unknown, eintrag: Eintrag, an: boolean): void {
    // Der Schalter springt zurück auf den gespeicherten Stand.
    this.speichert.set(null);
    this.auswahl.set(new Set(this.gespeichert()?.komponenten));
    if (problemCode(error) === 'KONFLIKT') {
      // Geändert wurde anderswo (anderer Tab), die eigene Version stammt aus der letzten Antwort (ADR 0034). Der neue
      // Stand ersetzt die eigene Auswahl; Hauptmenü und Startseite ziehen mit ihm nach.
      this.konflikt.set(true);
      this.service
        .lesen()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (antwort) => this.uebernehmen(antwort), error: () => undefined });
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      `${eintrag.kurz} konnte nicht ${an ? 'eingeschaltet' : 'ausgeschaltet'} werden.`,
      error,
    );
  }

  private uebernehmen(antwort: HaushaltAntwort): void {
    this.gespeichert.set(antwort);
    this.auswahl.set(new Set(antwort.komponenten));
    this.haushaltZustand.uebernehmen(antwort.komponenten);
  }
}
