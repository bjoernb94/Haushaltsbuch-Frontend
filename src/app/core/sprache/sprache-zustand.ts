import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Platzhalter, Schluessel } from './schluessel';
import { browserSprache, istSprache, QUELLSPRACHE, Sprache, SPRACHEN } from './sprachen';
import { QUELLTEXTE, Texte, TEXTE_LADEN } from './texte-laden';

/** Gemerkte Sprache im `localStorage`: gilt für alle Tabs dieses Browsers. */
export const SPRACHE_SPEICHER = 'haushaltsbuch.sprache';

/**
 * Sprache der Oberfläche als Signal. Ein Wechsel lädt erst die Texte und schaltet dann um, ohne Neuladen: Was
 * `TextPipe` oder `text()` liest, zeichnet sich neu, Fokus und Eingaben bleiben. `<html lang>` wechselt mit. Die Wahl
 * merkt sich der Browser; andere Tabs folgen über das `storage`-Ereignis. Nach dem Login gilt die Sprache des Kontos
 * (`AuthService`), sie bleibt auch nach dem Abmelden gemerkt. Zustand ohne Nutzer (Oberfläche), keine Ausnahme von
 * ADR 0018.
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

  /** Schon geladene Texte je Sprache: Ein Wechsel nach {@link vorladen} kann nicht mehr am Laden scheitern. */
  private readonly geladen = new Map<Sprache, Texte>([[QUELLSPRACHE, QUELLTEXTE]]);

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
   * Beim Start der App (`provideAppInitializer`): die gemerkte Sprache (eigene Wahl oder die des Kontos), sonst die
   * des Browsers. Die Sprache des Browsers merkt sich die App nicht, damit eine spätere Änderung dort noch greift. Lädt
   * eine Sprache nicht, bleibt die Quellsprache; die App startet trotzdem.
   */
  async starten(): Promise<void> {
    const navigator = this.dokument.defaultView?.navigator;
    const gemerkt =
      this.gemerkt() ??
      browserSprache(navigator?.languages ?? (navigator?.language ? [navigator.language] : []));
    try {
      await this.anwenden(gemerkt);
    } catch (fehler) {
      console.error(fehler);
      await this.anwenden(QUELLSPRACHE);
    }
  }

  /**
   * Wechselt die Sprache und merkt sie sich für diesen Browser. Gilt sie schon, merkt sie sich die App sofort, ohne zu
   * laden (z. B. die Sprache des Kontos nach dem Login). Scheitert das Laden der Texte (z. B. offline), bleibt die alte
   * Sprache und das Promise schlägt fehl; die Aufrufer melden das. Überholt ein späterer Wechsel diesen, merkt sich die
   * App nur den späteren.
   */
  async wechseln(sprache: Sprache): Promise<void> {
    if (sprache === this._aktuell()) {
      // Ein noch laufendes Laden einer anderen Sprache darf danach nicht mehr umschalten.
      this.wechsel++;
    } else if (!(await this.anwenden(sprache))) {
      return;
    }
    try {
      this.dokument.defaultView?.localStorage.setItem(SPRACHE_SPEICHER, sprache);
    } catch {
      // Ohne Speicher (z. B. gesperrt) gilt die Wahl nur in diesem Tab.
    }
  }

  /**
   * Lädt die Texte einer Sprache, ohne umzuschalten. Scheitert das Laden (z. B. offline), schlägt das Promise fehl.
   * Wer erst etwas speichern und dann umschalten will (Einstellungen), lädt so vorher: Danach scheitert `wechseln()`
   * nicht mehr am Laden.
   */
  async vorladen(sprache: Sprache): Promise<void> {
    await this.texte(sprache);
  }

  /**
   * Liest aus den Texten jeder Sprache, ohne umzuschalten, z. B. alle Übersetzungen eines Namens. Sprachen, deren Texte
   * nicht laden (offline), fehlen im Ergebnis; die aktuelle ist immer dabei.
   */
  async ausAllenSprachen<T>(lesen: (texte: Texte) => T): Promise<T[]> {
    const texte = await Promise.all(
      SPRACHEN.map((sprache) => this.texte(sprache).catch(() => null)),
    );
    return texte.filter((t): t is Texte => t !== null).map(lesen);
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

  /** Schaltet um, sobald die Texte da sind; `false`, wenn inzwischen ein späterer Wechsel kam. */
  private async anwenden(sprache: Sprache): Promise<boolean> {
    const nummer = ++this.wechsel;
    const texte = await this.texte(sprache);
    if (nummer !== this.wechsel) {
      return false;
    }
    this.transloco.setTranslation(texte, sprache, { emitChange: false });
    this.transloco.setActiveLang(sprache);
    this._aktuell.set(sprache);
    this.dokument.documentElement.lang = sprache;
    return true;
  }

  private async texte(sprache: Sprache): Promise<Texte> {
    const bekannt = this.geladen.get(sprache);
    if (bekannt) {
      return bekannt;
    }
    const texte = await this.texteLaden(sprache);
    this.geladen.set(sprache, texte);
    return texte;
  }
}
