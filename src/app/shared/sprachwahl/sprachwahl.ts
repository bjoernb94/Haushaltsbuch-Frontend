import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { Sprache, SPRACHEN, SPRACHNAMEN } from '../../core/sprache/sprachen';
import { TextPipe } from '../../core/sprache/text.pipe';

/**
 * Sprachwahl ohne Session (Login, Registrierung, Impressum und Datenschutz): leiser Textknopf mit Weltkugel, aktueller
 * Sprache und Pfeil; darunter eine kleine Liste wie im Nutzermenü, jede Sprache in ihrer eigenen Sprache, die
 * aktuelle mit Haken. Schließt mit Esc, Klick daneben oder nach der Wahl, der Fokus geht zurück auf den Knopf. Vor der
 * Anmeldung folgt das Format der Sprache; mit Session gilt die Sprache des Kontos (Einstellungen).
 *
 * Farben setzt die Seite über `--sprachwahl-farbe`, `--sprachwahl-hover-grund`, `--sprachwahl-hover-farbe` und
 * `--sprachwahl-fokus` (auf Grün hell, sonst gedämpft).
 */
@Component({
  selector: 'app-sprachwahl',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sprachwahl.html',
  styleUrl: './sprachwahl.scss',
  host: {
    '(keydown.escape)': 'escape()',
    '(focusout)': 'fokusVerlassen($event)',
  },
})
export class Sprachwahl {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  private readonly knopf = viewChild.required<ElementRef<HTMLButtonElement>>('knopf');
  private readonly liste = viewChild<ElementRef<HTMLElement>>('liste');
  private readonly hintergrund = viewChild<ElementRef<HTMLButtonElement>>('hintergrund');

  protected readonly offen = signal(false);
  protected readonly aktuell = this.sprache.aktuell;
  protected readonly name = computed(() => SPRACHNAMEN[this.aktuell()]);
  protected readonly sprachen = SPRACHEN.map((code) => ({ code, name: SPRACHNAMEN[code] }));

  constructor() {
    // Beim Öffnen auf die aktuelle Sprache: Mit Tab geht es zur nächsten, Esc schließt.
    effect(() => {
      this.liste()
        ?.nativeElement.querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus();
    });
  }

  protected umschalten(): void {
    if (this.offen()) {
      this.schliessen();
    } else {
      this.offen.set(true);
    }
  }

  protected escape(): void {
    if (this.offen()) {
      this.schliessen();
    }
  }

  protected schliessen(): void {
    this.offen.set(false);
    this.knopf().nativeElement.focus();
  }

  /** Verlässt der Fokus Knopf und Liste (Tab), schließt sie, ohne den Fokus zurückzuholen. */
  protected fokusVerlassen(event: FocusEvent): void {
    const ziel = event.relatedTarget;
    if (
      ziel instanceof Node &&
      !this.liste()?.nativeElement.contains(ziel) &&
      ziel !== this.knopf().nativeElement &&
      ziel !== this.hintergrund()?.nativeElement
    ) {
      this.offen.set(false);
    }
  }

  protected waehlen(sprache: Sprache): void {
    this.schliessen();
    if (sprache !== this.aktuell()) {
      void this.wechseln(sprache);
    }
  }

  private async wechseln(sprache: Sprache): Promise<void> {
    try {
      await this.sprache.wechseln(sprache);
      // Vor der Anmeldung folgt das Format der Sprache, auch wenn ein Konto vorher ein anderes hatte.
      this.format.vergessen();
    } catch (fehler) {
      console.error(fehler);
      this.benachrichtigungen.melden({
        art: 'fehler',
        titel: this.sprache.text('sprachwahl.fehler.titel'),
        text: this.sprache.text('gemeinsam.verbindungPruefen'),
      });
    }
  }
}
