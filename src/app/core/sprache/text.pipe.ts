import { inject, Pipe, PipeTransform } from '@angular/core';
import { Platzhalter, Schluessel } from './schluessel';
import { SpracheZustand } from './sprache-zustand';

/**
 * Text zu einem Schlüssel: `{{ 'aktion.abmelden' | text }}`, mit Platzhaltern `{{ 'x.y' | text: { anzahl } }}`. Nimmt
 * nur bekannte Schlüssel (`Schluessel`), ein Tippfehler bricht also den Build. Nicht rein, weil das Ergebnis von der
 * Sprache abhängt: Die Pipe liest das Signal der Sprache, so zeichnet ein Wechsel auch `OnPush`-Komponenten neu.
 */
@Pipe({ name: 'text', pure: false })
export class TextPipe implements PipeTransform {
  private readonly sprache = inject(SpracheZustand);

  transform(schluessel: Schluessel, platzhalter?: Platzhalter): string {
    return this.sprache.text(schluessel, platzhalter);
  }
}
