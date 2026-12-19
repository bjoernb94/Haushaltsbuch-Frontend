import { PendingTasks, signal, Type } from '@angular/core';
import { fehlerGrund } from '../../core/fehler/fehler-text';
import { Schluessel } from '../../core/sprache/schluessel';
import { KachelEintrag } from './kacheln';

/** Ladezustand des Codes einer Kachel: erst beim ersten Anzeigen, nach einem Fehler erneut mit {@link laden}. */
export class KachelLadung {
  private readonly geladen = signal<Type<unknown> | null>(null);
  private readonly grund = signal<Schluessel | null>(null);
  private laeuft = false;

  /** Die Komponente der Kachel, solange sie lädt oder nach einem Fehler {@code null}. */
  readonly komponente = this.geladen.asReadonly();
  /** Grund des Ladefehlers (Schlüssel aus {@code fehlerGrund()}), sonst {@code null}. */
  readonly fehler = this.grund.asReadonly();

  /** {@code aufgaben}: Das Laden zählt als offene Aufgabe, so wartet {@code whenStable()} darauf. */
  constructor(
    readonly eintrag: KachelEintrag,
    private readonly aufgaben: PendingTasks,
  ) {}

  /** Lädt den Code, wenn er weder da ist noch gerade lädt. */
  laden(): void {
    if (this.laeuft || this.geladen()) {
      return;
    }
    this.laeuft = true;
    this.grund.set(null);
    const fertig = this.aufgaben.add();
    void this.eintrag
      .laden()
      .then(
        (komponente) => this.geladen.set(komponente),
        (error: unknown) => this.grund.set(fehlerGrund(error)),
      )
      .finally(() => {
        this.laeuft = false;
        fertig();
      });
  }
}
