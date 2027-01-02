import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { KategorieAntwort, Kategorieart } from '../../core/api/api';
import {
  KATEGORIEARTEN,
  kategoriefarbeToken,
  kategorieName,
  nachName,
} from '../../core/kategorien/kategorie-texte';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { Schluessel } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { anzahlText } from '../format/anzahl';
import { KategorieNeu, NeueKategorie } from '../kategorieauswahl/kategorie-neu';

let letztesMenue = 0;

/**
 * Baustein Kategoriemenü (Mehrfachauswahl, Issue 415): der eine Knopf der Auswahlleiste. Er öffnet die Kategorien für
 * Buchungen als Menü, ab 901 px ein Popover am Knopf, bis 900 px ein Blatt von unten; ein Klick ordnet sofort zu
 * ({@link gewaehlt}, {@code null} für „Ohne Kategorie lassen“). Bewusst kein {@code select}: Ein geschlossenes
 * {@code select} ändert seinen Wert schon mit den Pfeiltasten und würde unbeabsichtigt zuordnen. Gruppen wie in der
 * Kategorieauswahl, die Richtung der Auswahl ({@code art}) zuerst; ausgeblendete fehlen. „Neue Kategorie anlegen …“
 * nur, wenn alle gewählten dieselbe Richtung haben: Ein Dialog fragt Name und Farbe und meldet die neue mit
 * {@link angelegt}, dann {@link gewaehlt}. Tastatur: Pfeile, Pos1, Ende, Esc; der Fokus geht zurück auf den Knopf.
 */
@Component({
  selector: 'app-kategoriemenue',
  imports: [KategorieNeu, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategoriemenue.html',
  styleUrl: './kategoriemenue.scss',
  host: { '[class.menue-offen]': 'offen() || neuOffen()' },
})
export class Kategoriemenue {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly injector = inject(Injector);

  /** Der ganze Katalog; das Menü zeigt die für Buchungen, die nicht ausgeblendet sind. */
  readonly kategorien = input.required<readonly KategorieAntwort[]>();
  /** Wie viele gewählt sind: Titel des Blatts und Text des Dialogs. */
  readonly anzahl = input.required<number>();
  /** Alle gewählten haben diese Richtung; {@code null}: beide, dann gibt es kein Anlegen. */
  readonly art = input<Extract<Kategorieart, 'AUSGABE' | 'EINNAHME'> | null>(null);
  /** Nichts gewählt oder eine Zuordnung läuft. */
  readonly gesperrt = input(false);

  readonly gewaehlt = output<string | null>();
  readonly angelegt = output<KategorieAntwort>();

  protected readonly id = `kategoriemenue-${++letztesMenue}`;
  protected readonly offen = signal(false);
  protected readonly neuOffen = signal(false);

  private readonly knopf = viewChild.required<ElementRef<HTMLButtonElement>>('knopf');
  private readonly menue = viewChild<ElementRef<HTMLElement>>('menue');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly text = this.sprache.text.bind(this.sprache);

  protected readonly menge = computed(() => ({
    anzahl: this.anzahl(),
    zahl: anzahlText(this.anzahl(), this.format()),
  }));

  protected readonly gruppen = computed(() => {
    const sichtbar = this.kategorien().filter((k) => k.fuerBuchungen && !k.ausgeblendet);
    const zuerst = this.art();
    const arten = zuerst
      ? [zuerst, ...KATEGORIEARTEN.filter((art) => art !== zuerst)]
      : KATEGORIEARTEN;
    return arten
      .map((art) => ({
        art,
        titel: `gemeinsam.kategoriegruppe.${art}` satisfies Schluessel,
        eintraege: nachName(
          sichtbar.filter((k) => k.art === art),
          this.text,
          this.sprache.aktuell(),
        ).map((k) => ({
          id: k.id,
          punkt: kategoriefarbeToken(k.farbe),
          name: kategorieName(k, this.text),
        })),
      }))
      .filter((g) => g.eintraege.length > 0);
  });

  /** Art der neuen Kategorie; gilt für Buchungen, was sie gilt, sagt der Dialog. */
  protected readonly neu = computed<NeueKategorie | null>(() => {
    const art = this.art();
    return art ? { art, fuerBuchungen: true, fuerVertraege: false } : null;
  });

  constructor() {
    // Gesperrt, während es offen ist (z. B. die Auswahl wurde leer): zu.
    effect(() => {
      if (this.gesperrt() && this.offen()) {
        this.offen.set(false);
      }
    });
  }

  protected umschalten(): void {
    if (this.offen()) {
      this.schliessen();
      return;
    }
    this.offen.set(true);
    afterNextRender(() => this.eintraege()[0]?.focus(), { injector: this.injector });
  }

  /** Mit {@code fokus} zurück auf den Knopf, damit der Fokus nach dem Schließen nicht verloren geht. */
  protected schliessen(fokus = true): void {
    this.offen.set(false);
    if (fokus) {
      this.knopf().nativeElement.focus();
    }
  }

  protected waehlen(id: string | null): void {
    this.schliessen();
    this.gewaehlt.emit(id);
  }

  protected taste(event: KeyboardEvent): void {
    const eintraege = this.eintraege();
    const aktuell = eintraege.indexOf(document.activeElement as HTMLElement);
    const ziel: Record<string, number> = {
      ArrowDown: (aktuell + 1) % eintraege.length,
      ArrowUp: (aktuell - 1 + eintraege.length) % eintraege.length,
      Home: 0,
      End: eintraege.length - 1,
    };
    if (event.key in ziel) {
      event.preventDefault();
      eintraege[ziel[event.key]]?.focus();
    } else if (event.key === 'Escape') {
      // Sonst beendete Esc auch die Auswahl.
      event.preventDefault();
      event.stopPropagation();
      this.schliessen();
    } else if (event.key === 'Tab') {
      this.schliessen(false);
    }
  }

  protected neuOeffnen(): void {
    this.offen.set(false);
    this.neuOffen.set(true);
    afterNextRender(() => this.dialog().nativeElement.showModal(), { injector: this.injector });
  }

  protected neuAngelegt(kategorie: KategorieAntwort): void {
    this.neuSchliessen();
    this.angelegt.emit(kategorie);
    this.gewaehlt.emit(kategorie.id);
  }

  protected neuSchliessen(): void {
    // Auch schon zu (Esc, cancel): close() ändert dann nichts.
    this.dialog().nativeElement.close();
    this.neuOffen.set(false);
    this.knopf().nativeElement.focus();
  }

  /** Esc im Dialog beendet nicht die Auswahl dahinter. */
  protected dialogTaste(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  }

  private eintraege(): HTMLElement[] {
    return [
      ...(this.menue()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    ];
  }
}
