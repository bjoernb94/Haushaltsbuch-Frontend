import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Schluessel } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { monatAus, monatKurzText, monatText } from '../format/monat';
import { imZeitraum, jahrVon, Monat, monateDesJahres, monatPlus } from './monate';

let letzteMonatswahl = 0;

interface Zelle {
  readonly monat: Monat;
  readonly kurz: string;
  readonly label: string;
  readonly gesperrt: boolean;
  readonly mitBuchungen: boolean;
  readonly laufend: boolean;
  readonly gewaehlt: boolean;
}

/**
 * Blättert eine Seite monatsweise (Baustein „Monatswahl“ im Design System): Pfeile für den vorigen und nächsten
 * Kalendermonat, an den Grenzen gesperrt, dazwischen der Monatsname. Er öffnet eine Ebene mit einem Jahr und zwölf
 * Monaten, ab 901 px als Popover darunter, bis 900 px als Blatt von unten. Die Seite hält den Monat (z. B. in der
 * Adresse) und gibt ihn zurück; der Baustein meldet nur die Wahl über {@link gewaehlt}.
 *
 * Nicht modal wie das Nutzermenü: Escape, ein Klick daneben und das Verlassen per Tab schließen die Ebene; außer beim
 * Verlassen per Tab geht der Fokus zurück auf den Monatsnamen. Welcher Monat der laufende ist, weiß nur das Backend.
 */
@Component({
  selector: 'app-monatswahl',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './monatswahl.html',
  styleUrl: './monatswahl.scss',
})
export class Monatswahl {
  private readonly sprache = inject(SpracheZustand);
  private readonly injector = inject(Injector);

  /** Der gewählte Monat, `JJJJ-MM`. */
  readonly monat = input.required<Monat>();
  /** Der früheste wählbare Monat, eingeschlossen. */
  readonly ersterMonat = input.required<Monat>();
  /** Der späteste wählbare Monat, eingeschlossen. */
  readonly letzterMonat = input.required<Monat>();
  /** Monate mit Buchungen: in der Ebene mit Punkt. */
  readonly monateMitBuchungen = input<readonly Monat[]>([]);
  /** Der laufende Monat vom Backend: Ziel von „Zum aktuellen Monat“, in der Ebene mit Rahmen. */
  readonly laufenderMonat = input.required<Monat>();

  /** Der Nutzer hat einen Monat gewählt (Pfeil, Ebene oder „Zum aktuellen Monat“). */
  readonly gewaehlt = output<Monat>();

  protected readonly ebeneId = `monatswahl-${++letzteMonatswahl}`;
  protected readonly offen = signal(false);
  /** Das Jahr, das die Ebene zeigt; beim Öffnen das des gewählten Monats. */
  protected readonly jahr = signal(0);

  private readonly titelKnopf = viewChild.required<ElementRef<HTMLButtonElement>>('titelKnopf');
  private readonly ebene = viewChild<ElementRef<HTMLElement>>('ebene');
  private readonly hintergrund = viewChild<ElementRef<HTMLButtonElement>>('hintergrund');

  protected readonly name = computed(() => this.monatName(this.monat()));
  /** Alle Monate des Jahres, unsichtbar unter dem Namen: Er ist so breit wie der längste. */
  protected readonly platzhalter = computed(() =>
    monateDesJahres(jahrVon(this.monat())).map((monat) => this.monatName(monat)),
  );
  protected readonly ohneZurueck = computed(() => this.monat() <= this.ersterMonat());
  protected readonly ohneVor = computed(() => this.monat() >= this.letzterMonat());
  protected readonly voriger = computed(() => this.monatName(monatPlus(this.monat(), -1)));
  protected readonly naechster = computed(() => this.monatName(monatPlus(this.monat(), 1)));
  /** „Zum aktuellen Monat“ in der Ebene: nur wenn ein anderer Monat gewählt ist und der laufende wählbar ist. */
  protected readonly zumAktuellen = computed(
    () =>
      this.monat() !== this.laufenderMonat() &&
      imZeitraum(this.laufenderMonat(), this.ersterMonat(), this.letzterMonat()),
  );
  protected readonly ohneJahrZurueck = computed(() => this.jahr() <= jahrVon(this.ersterMonat()));
  protected readonly ohneJahrVor = computed(() => this.jahr() >= jahrVon(this.letzterMonat()));

  protected readonly zellen = computed<Zelle[]>(() => {
    const sprache = this.sprache.aktuell();
    const mit = new Set(this.monateMitBuchungen());
    return monateDesJahres(this.jahr()).map((monat) => {
      const gesperrt = !imZeitraum(monat, this.ersterMonat(), this.letzterMonat());
      const mitBuchungen = mit.has(monat);
      const laufend = monat === this.laufenderMonat();
      const name = monatText(monatAus(monat), sprache);
      const schluessel = this.zellenSchluessel(laufend, !gesperrt && !mitBuchungen);
      return {
        monat,
        kurz: monatKurzText(monatAus(monat), sprache),
        label: schluessel ? this.sprache.text(schluessel, { monat: name }) : name,
        gesperrt,
        mitBuchungen,
        laufend,
        gewaehlt: monat === this.monat(),
      };
    });
  });

  /** An den Grenzen sind die Pfeile gesperrt, sie melden dort also nichts. */
  protected zurueck(): void {
    this.gewaehlt.emit(monatPlus(this.monat(), -1));
  }

  protected vor(): void {
    this.gewaehlt.emit(monatPlus(this.monat(), 1));
  }

  /** Offen liegt der Hintergrund über dem Monatsnamen; ein Klick darauf schließt, der Name öffnet also nur. */
  protected oeffnen(): void {
    this.jahr.set(jahrVon(this.monat()));
    this.offen.set(true);
    afterNextRender(
      () =>
        this.ebene()?.nativeElement.querySelector<HTMLElement>('[aria-current="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  /** Schließt die Ebene; der Fokus geht zurück auf den Monatsnamen. */
  protected schliessen(): void {
    this.offen.set(false);
    this.titelKnopf().nativeElement.focus();
  }

  protected waehlen(monat: Monat): void {
    this.schliessen();
    this.gewaehlt.emit(monat);
  }

  /** „Zum aktuellen Monat“ in der Ebene: Sie schließt, der Fokus geht auf den Monatsnamen. */
  protected zumLaufenden(): void {
    this.schliessen();
    this.gewaehlt.emit(this.laufenderMonat());
  }

  /** Erreicht das Jahr eine Grenze, ist der eben bediente Pfeil gesperrt; der Fokus geht dann auf den anderen. */
  protected jahrWechseln(anzahl: number, event: Event): void {
    this.jahr.update((jahr) => jahr + anzahl);
    const knopf = event.currentTarget as HTMLButtonElement;
    afterNextRender(
      () => {
        if (knopf.disabled) {
          this.ebene()
            ?.nativeElement.querySelector<HTMLButtonElement>('.jahr button:not(:disabled)')
            ?.focus();
        }
      },
      { injector: this.injector },
    );
  }

  /**
   * Ohne Ziel hat das Fenster den Fokus verloren, die Ebene bleibt offen. Der Hintergrund bekommt den Fokus beim
   * Klick; schließen soll dann der Klick selbst, damit der Fokus zurück zum Monatsnamen geht.
   */
  protected fokusVerlassen(event: FocusEvent): void {
    const ziel = event.relatedTarget;
    if (
      ziel instanceof Node &&
      !this.ebene()?.nativeElement.contains(ziel) &&
      ziel !== this.hintergrund()?.nativeElement
    ) {
      this.offen.set(false);
    }
  }

  private monatName(monat: Monat): string {
    return monatText(monatAus(monat), this.sprache.aktuell());
  }

  /** Zusatz zum Namen eines Monats in der Ebene; ohne Zusatz null. */
  private zellenSchluessel(laufend: boolean, ohneBuchungen: boolean): Schluessel | null {
    if (laufend) {
      return ohneBuchungen
        ? 'gemeinsam.monatswahl.monatAktuellOhneBuchungen'
        : 'gemeinsam.monatswahl.monatAktuell';
    }
    return ohneBuchungen ? 'gemeinsam.monatswahl.monatOhneBuchungen' : null;
  }
}
