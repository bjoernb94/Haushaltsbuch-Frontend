import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { Schluessel } from '../sprache/schluessel';

/**
 * Eigene Texte der Rückfrage, z. B. „Import verwerfen?“; ohne fragt der Dialog nach ungespeicherten Eingaben.
 * {@code verworfen} läuft, wenn jemand im Dialog „Verwerfen“ wählt, z. B. um den angelegten Import zu löschen; nie
 * ohne diese Antwort (etwa wenn die Sitzung endet).
 */
export interface Rueckfrage {
  titel: Schluessel;
  text: Schluessel;
  verworfen?: () => void;
}

/**
 * Weiß, ob ein offenes Formular ungespeicherte Eingaben hat, und fragt vor dem Verlassen nach. Hält
 * keine Fachdaten, nur diesen Zustand; den Dialog dazu zeigt die Shell.
 */
@Injectable({ providedIn: 'root' })
export class UngespeicherteEingaben {
  private readonly _vorhanden = signal(false);
  private readonly _frageOffen = signal(false);
  private readonly _rueckfrage = signal<Rueckfrage | null>(null);

  private offeneFrage: Promise<boolean> | null = null;
  private antwort: ((verwerfen: boolean) => void) | null = null;

  readonly vorhanden = this._vorhanden.asReadonly();
  readonly frageOffen = this._frageOffen.asReadonly();
  /** Texte der Seite für die Rückfrage, {@code null} für die allgemeinen. */
  readonly rueckfrage = this._rueckfrage.asReadonly();

  constructor() {
    // Tab schließen oder neu laden: Hier geht nur der Standarddialog des Browsers.
    const fenster = inject(DOCUMENT).defaultView;
    const verlassen = (event: BeforeUnloadEvent) => {
      if (this._vorhanden()) {
        event.preventDefault();
      }
    };
    fenster?.addEventListener('beforeunload', verlassen);
    // Sonst bliebe der Listener eines zerstörten Injectors (z. B. in Tests) am Fenster hängen.
    inject(DestroyRef).onDestroy(() => fenster?.removeEventListener('beforeunload', verlassen));
  }

  /** Mit {@code rueckfrage} fragt der Dialog mit den Texten der Seite; jede Meldung ohne setzt sie zurück. */
  melden(vorhanden: boolean, rueckfrage: Rueckfrage | null = null): void {
    this._vorhanden.set(vorhanden);
    this._rueckfrage.set(rueckfrage);
  }

  /** Darf es weitergehen? Ohne ungespeicherte Eingaben sofort, sonst nach der Antwort im Dialog. */
  bestaetigen(): Promise<boolean> {
    if (!this._vorhanden()) {
      return Promise.resolve(true);
    }
    this.offeneFrage ??= new Promise((antwort) => {
      this.antwort = antwort;
      this._frageOffen.set(true);
    });
    return this.offeneFrage;
  }

  antworten(verwerfen: boolean): void {
    const antwort = this.antwort;
    if (!antwort) {
      return;
    }
    this.antwort = null;
    this.offeneFrage = null;
    this._frageOffen.set(false);
    if (verwerfen) {
      this._vorhanden.set(false);
      this._rueckfrage()?.verworfen?.();
    }
    antwort(verwerfen);
  }

  /** Für Wechsel, bei denen niemand gefragt werden soll: gespeichert, Sitzung fort, kein Zugriff. */
  vergessen(): void {
    this._vorhanden.set(false);
    this.antworten(false);
  }
}
