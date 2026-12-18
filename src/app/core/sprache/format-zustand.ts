import { computed, DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { Format, FORMAT_ZUR_SPRACHE, istFormat } from './formate';
import { SpracheZustand } from './sprache-zustand';

/** Gemerktes Format im `localStorage`: gilt für alle Tabs dieses Browsers. */
export const FORMAT_SPEICHER = 'haushaltsbuch.format';

/**
 * Format der Oberfläche als Signal: Reihenfolge und Trennzeichen von Datum, Zahlen und Beträgen. Gilt das gemerkte
 * Format, sonst das zur Sprache passende. Wer formatiert, liest `aktuell()` in einem `computed()`, Template oder einer
 * nicht reinen Pipe; ein Wechsel zeichnet so alle Beträge und Daten der offenen Seite neu, ohne Neuladen. Andere Tabs
 * folgen über das `storage`-Ereignis. Zustand ohne Nutzer (Oberfläche), keine Ausnahme von ADR 0018.
 */
@Injectable({ providedIn: 'root' })
export class FormatZustand {
  private readonly sprache = inject(SpracheZustand);
  private readonly dokument = inject(DOCUMENT);

  private readonly gemerkt = signal<Format | undefined>(this.lesen());

  readonly aktuell = computed<Format>(
    () => this.gemerkt() ?? FORMAT_ZUR_SPRACHE[this.sprache.aktuell()],
  );

  constructor() {
    const fenster = this.dokument.defaultView;
    const beiSpeicher = (ereignis: StorageEvent): void => {
      if (ereignis.key === FORMAT_SPEICHER || ereignis.key === null) {
        this.gemerkt.set(this.lesen());
      }
    };
    fenster?.addEventListener('storage', beiSpeicher);
    inject(DestroyRef).onDestroy(() => fenster?.removeEventListener('storage', beiSpeicher));
  }

  /** Übernimmt ein Format (z. B. das des Kontos) und merkt es sich für diesen Browser. */
  uebernehmen(format: Format): void {
    this.gemerkt.set(format);
    this.speichern(format);
  }

  /** Vergisst das gemerkte Format; danach folgt es wieder der Sprache (Sprachwahl vor der Anmeldung, #323). */
  vergessen(): void {
    this.gemerkt.set(undefined);
    this.speichern(undefined);
  }

  private lesen(): Format | undefined {
    try {
      const wert = this.dokument.defaultView?.localStorage.getItem(FORMAT_SPEICHER);
      return istFormat(wert) ? wert : undefined;
    } catch {
      return undefined;
    }
  }

  private speichern(format: Format | undefined): void {
    try {
      const speicher = this.dokument.defaultView?.localStorage;
      if (format) {
        speicher?.setItem(FORMAT_SPEICHER, format);
      } else {
        speicher?.removeItem(FORMAT_SPEICHER);
      }
    } catch {
      // Ohne Speicher (z. B. gesperrt) gilt die Wahl nur in diesem Tab.
    }
  }
}
