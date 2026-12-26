import { computed, DestroyRef, inject, Injectable, signal, Signal } from '@angular/core';
import { UrlTree } from '@angular/router';

export interface Seitenaktion {
  ziel: string | UrlTree;
  /** Beschriftung für Screenreader; ohne bleibt es beim sichtbaren Text. */
  label: string | null;
  /** Sichtbarer Text bei „Zurück“, z. B. „Einstellungen“; ohne „Zurück“. */
  text?: string;
  /** „Zurück“ geht im Verlauf zurück statt vorwärts zu {@code ziel} (siehe {@code ZurueckLink}). */
  verlauf?: boolean;
}

/** Hauptaktion der Seite, z. B. „Neuer Vertrag“. */
export interface Hauptaktion {
  ziel: string | UrlTree;
  /** Ab 901 px Text des Knopfs, bis 900 px Beschriftung des „+“. */
  text: string;
  /** Tastenkürzel, das die Seite selbst behandelt; nur für Tooltip und {@code aria-keyshortcuts}. */
  taste?: string;
  /**
   * Öffnet einen Dialog über der Seite (Kind-Route, z. B. „Buchung erfassen“): Navigations-State fürs Schließen,
   * und die Seite bleibt, wo sie ist ({@code scroll: 'manual'}).
   */
  ueberDerSeite?: Readonly<Record<string, unknown>>;
}

/** Zweite Aktion links neben der Hauptaktion, z. B. „Importieren“. */
export interface Zweitaktion {
  ziel: string | UrlTree;
  /** Ab 901 px Text des Knopfs, z. B. „Importieren“. */
  text: string;
  /** Ausführlicher Name für Tooltip und Screenreader, z. B. „Kontoauszüge importieren“; enthält {@code text}. */
  label: string;
}

/** Eine weitere Aktion der Seite im Menü hinter „…“, z. B. „Konto bearbeiten“. */
export interface Menueaktion {
  ziel: string | UrlTree;
  text: string;
}

/** Was eine Seite in der Kopfzeile anbietet. */
export interface Aktionen {
  /** Ab 901 px der Seitentitel (die {@code h1}); bis 900 px trägt ihn die Seite selbst. */
  titel?: string;
  /** Ab 901 px klein und gedämpft hinter dem Titel, z. B. „Schritt 1 von 2“. */
  titelZusatz?: string;
  /** Ab 901 px die übergeordnete Seite vor dem Titel, z. B. „Einstellungen ›“. */
  pfad?: Seitenaktion & { text: string };
  /** Bis 900 px links im Kopf, statt „Zurück“ im Inhalt. */
  zurueck?: Seitenaktion;
  /** Ab 901 px kleiner Primärknopf rechts, bis 900 px „+“. */
  neu?: Hauptaktion;
  /**
   * Ab 901 px sekundärer kleiner Knopf mit Symbol „hochladen“ links neben der Hauptaktion (wird es eng, nur das
   * Symbol), bis 900 px nur das Symbol; gibt es {@code mehr}, steht sie bis 900 px stattdessen dort.
   */
  zweit?: Zweitaktion;
  /**
   * Bis 900 px weitere Aktionen hinter „…“ rechts im Kopf, statt ihn mit Symbolen zu füllen; ab 901 px stehen sie
   * auf der Seite selbst.
   */
  mehr?: readonly Menueaktion[];
  /** Die Seite bringt bis 900 px eine eigene Leiste mit; Kopf und Tab-Leiste entfallen dann. */
  eigeneLeiste?: boolean;
  /**
   * Ab 901 px steht der Inhalt in einer schmalen Spalte (768 px, mittig) wie in den Einstellungen;
   * Titel, Pfad und Hauptaktion richten sich daran aus statt an der vollen Breite.
   */
  schmal?: boolean;
}

/**
 * Aktionen der aktuellen Seite für die Kopfzeile. Die Seiten melden sie über
 * {@link seitenaktionenMelden}; so bleibt die Kopfzeile in Shell und rechtlichem Rahmen dieselbe.
 */
@Injectable({ providedIn: 'root' })
export class Seitenaktionen {
  private readonly quelle = signal<Signal<Aktionen> | null>(null);

  readonly aktionen = computed<Aktionen>(() => this.quelle()?.() ?? {});

  melden(aktionen: Signal<Aktionen>): () => void {
    this.quelle.set(aktionen);
    // Nur die eigenen entfernen, falls die nächste Seite ihre schon gemeldet hat.
    return () => {
      if (this.quelle() === aktionen) {
        this.quelle.set(null);
      }
    };
  }
}

/** Meldet die Aktionen der Seite (Injection-Kontext), bis sie zerstört wird. */
export function seitenaktionenMelden(aktionen: () => Aktionen): void {
  const entfernen = inject(Seitenaktionen).melden(computed(aktionen));
  inject(DestroyRef).onDestroy(entfernen);
}
