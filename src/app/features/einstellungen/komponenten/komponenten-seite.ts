import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Komponente } from '../../../core/api/api';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { NachrichtParameter } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { KOMPONENTEN } from '../../../core/komponenten/komponente';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { zurueckZuEinstellungen } from '../unterseite';
import { TextPipe } from '../../../core/sprache/text.pipe';

type Eintrag = (typeof KOMPONENTEN)[number];

/** Name der Komponente in einer Meldung; folgt der Sprache. */
function komponentenName({ titel }: Eintrag): NachrichtParameter {
  return { typ: 'text', schluessel: titel };
}

/**
 * Komponenten ein- und ausschalten; jeder Schalter speichert sofort. Lädt den Haushalt beim Öffnen selbst
 * (ADR 0018) und schickt jede Änderung mit seiner {@code version}; die Komponenten jeder Antwort gehen an
 * {@code HaushaltZustand}, damit Hauptmenü und Startseite sofort passen. Rückmeldung als Toast, nur der 409-Hinweis
 * steht auf der Seite. Ob mindestens eine aktiv bleibt, entscheidet das Backend (VALIDIERUNG); die Sperre
 * der letzten dient nur der Bedienung.
 */
@Component({
  selector: 'app-komponenten-seite',
  imports: [TextPipe, HinweisBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './komponenten-seite.html',
  styleUrl: './komponenten-seite.scss',
})
export class KomponentenSeite {
  private readonly service = inject(HaushaltService);
  private readonly haushaltZustand = inject(HaushaltZustand);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  protected readonly komponenten = KOMPONENTEN;

  /** Lädt beim Öffnen und nach 409; nach dem Speichern steht dort die Antwort ({@code set()}). */
  private readonly ladung = rxResource({ stream: () => this.service.lesen() });
  /** Der gespeicherte Stand samt {@code version}. */
  private readonly gespeichert = geladen(this.ladung);
  /**
   * Einmal geladen bleibt die Liste stehen: auch während des Neuladens nach 409 und wenn es scheitert (dann gilt
   * weiter der bisherige Stand, der Hinweis zum Konflikt steht schon).
   */
  protected readonly zustand = computed<'laedt' | 'fehler' | 'da'>(() =>
    this.gespeichert() ? 'da' : this.ladefehler() ? 'fehler' : 'laedt',
  );
  protected readonly ladefehler = ladefehler(this.ladung);
  /** Was die Schalter zeigen: der gespeicherte Stand, während einer Anfrage schon mit der Änderung. */
  protected readonly auswahl = linkedSignal<ReadonlySet<Komponente>>(
    () => new Set(this.gespeichert()?.komponenten),
  );
  /** Die Komponente, deren Änderung gerade gespeichert wird; solange nimmt kein Schalter Eingaben an. */
  protected readonly speichert = signal<Komponente | null>(null);
  protected readonly konflikt = signal(false);

  protected readonly anzahl = computed(() => this.auswahl().size);

  constructor() {
    zurueckZuEinstellungen('seite.komponenten');
    // Jeder geladene Stand geht an HaushaltZustand, damit Hauptmenü und Startseite ohne Anfrage nachziehen.
    effect(() => {
      const antwort = this.ladung.status() === 'resolved' ? this.ladung.value() : undefined;
      if (antwort) {
        untracked(() => this.haushaltZustand.uebernehmen(antwort.komponenten));
      }
    });
  }

  protected laden(): void {
    this.ladung.reload();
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
        // Auch nach dem Verlassen der Seite; die Resource nimmt dann nichts mehr an.
        this.haushaltZustand.uebernehmen(antwort.komponenten);
        this.ladung.set(antwort);
        this.benachrichtigungen.melden(
          an
            ? {
                art: 'erfolg',
                titel: {
                  schluessel: 'gemeinsam.meldung.komponente.eingeschaltet',
                  parameter: { name: komponentenName(eintrag) },
                },
                text: { schluessel: 'gemeinsam.meldung.komponente.eingeschaltetText' },
              }
            : {
                art: 'erfolg',
                titel: {
                  schluessel: 'gemeinsam.meldung.komponente.ausgeschaltet',
                  parameter: { name: komponentenName(eintrag) },
                },
                text: { schluessel: 'gemeinsam.meldung.komponente.ausgeschaltetText' },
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
      this.laden();
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      {
        schluessel: an
          ? 'gemeinsam.meldung.komponente.einschaltenFehler'
          : 'gemeinsam.meldung.komponente.ausschaltenFehler',
        parameter: { name: komponentenName(eintrag) },
      },
      error,
    );
  }
}
