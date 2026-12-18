import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Platzhalter, Schluessel } from './schluessel';
import { istSprache, QUELLSPRACHE, Sprache } from './sprachen';
import { QUELLTEXTE, TEXTE_LADEN } from './texte-laden';

/** Gemerkte Sprache im `localStorage`: gilt für alle Tabs dieses Browsers. */
export const SPRACHE_SPEICHER = 'haushaltsbuch.sprache';

/**
 * Sprache der Oberfläche als Signal. Ein Wechsel lädt erst die Texte und schaltet dann um, ohne Neuladen: Was
 * `TextPipe` oder `text()` liest, zeichnet sich neu, Fokus und Eingaben bleiben. `<html lang>` wechselt mit. Die Wahl
 * merkt sich der Browser; andere Tabs folgen über das `storage`-Ereignis. Zustand ohne Nutzer (Oberfläche), keine
 * Ausnahme von ADR 0018.
 */
@Injectable({ providedIn: 'root' })
export class SpracheZustand {
  private readonly transloco = inject(TranslocoService);
  private readonly dokument = inject(DOCUMENT);
  private readonly texteLaden = inject(TEXTE_LADEN);

  private readonly _aktuell = signal<Sprache>(QUELLSPRACHE);
  readonly aktuell = this._aktuell.asReadonly();

  /** Zählt die Wechsel, damit ein langsames Laden einen späteren Wechsel nicht überholt. */
  private wechsel = 0;

  constructor() {
    // Die Quellsprache gilt sofort, auch bevor starten() fertig ist (z. B. in Unit-Tests).
    this.transloco.setTranslation(QUELLTEXTE, QUELLSPRACHE, { emitChange: false });
    this.transloco.setActiveLang(QUELLSPRACHE);

    const fenster = this.dokument.defaultView;
    const beiSpeicher = (ereignis: StorageEvent): void => {
      if (ereignis.key === SPRACHE_SPEICHER && istSprache(ereignis.newValue)) {
        this.anwenden(ereignis.newValue).catch((fehler: unknown) => console.error(fehler));
      }
    };
    fenster?.addEventListener('storage', beiSpeicher);
    inject(DestroyRef).onDestroy(() => fenster?.removeEventListener('storage', beiSpeicher));
  }

  /**
   * Beim Start der App (`provideAppInitializer`): die gemerkte Sprache, sonst die Quellsprache. Lädt eine Sprache
   * nicht, bleibt die Quellsprache; die App startet trotzdem.
   */
  async starten(): Promise<void> {
    const gemerkt = this.gemerkt();
    try {
      await this.anwenden(gemerkt ?? QUELLSPRACHE);
    } catch (fehler) {
      console.error(fehler);
      await this.anwenden(QUELLSPRACHE);
    }
  }

  /**
   * Wechselt die Sprache und merkt sie sich für diesen Browser. Scheitert das Laden der Texte (z. B. offline), bleibt
   * die alte Sprache und das Promise schlägt fehl; die Aufrufer melden das.
   */
  async wechseln(sprache: Sprache): Promise<void> {
    await this.anwenden(sprache);
    try {
      this.dokument.defaultView?.localStorage.setItem(SPRACHE_SPEICHER, sprache);
    } catch {
      // Ohne Speicher (z. B. gesperrt) gilt die Wahl nur in diesem Tab.
    }
  }

  /**
   * Text zu einem Schlüssel in der aktuellen Sprache. Liest das Signal, also rechnet ein `computed()` oder Template
   * nach einem Wechsel neu.
   */
  text(schluessel: Schluessel, platzhalter?: Platzhalter): string {
    return this.transloco.translate(schluessel, { ...platzhalter }, this._aktuell());
  }

  private gemerkt(): Sprache | undefined {
    try {
      const wert = this.dokument.defaultView?.localStorage.getItem(SPRACHE_SPEICHER);
      return istSprache(wert) ? wert : undefined;
    } catch {
      return undefined;
    }
  }

  private async anwenden(sprache: Sprache): Promise<void> {
    const nummer = ++this.wechsel;
    const texte = sprache === QUELLSPRACHE ? QUELLTEXTE : await this.texteLaden(sprache);
    if (nummer !== this.wechsel) {
      return;
    }
    this.transloco.setTranslation(texte, sprache, { emitChange: false });
    this.transloco.setActiveLang(sprache);
    this._aktuell.set(sprache);
    this.dokument.documentElement.lang = sprache;
  }
}
