import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TextPipe } from '../../core/sprache/text.pipe';

/** Ab hier gibt es „…“ und Rechtsklick; darunter öffnet ein Tippen die Zeile mit allen Aktionen. */
const DESKTOP = '(min-width: 901px)';

let letztesMenue = 0;

/**
 * „…“ an einer Listenzeile mit dem Kontextmenü dazu (Baustein Menü), nur ab 901 px. Die Einträge legt die Zeile als
 * {@code <button appMenueEintrag>} hinein. Pfeiltasten, Pos1 und Ende wandern durch sie, Esc schließt und gibt den
 * Fokus an „…“ zurück, Tab verlässt das Menü. Ein Rechtsklick auf die Zeile öffnet es auch: Die Zeile leitet ihn an
 * {@link kontextmenue} weiter. Die Zeile muss {@code position: relative} haben, das Menü hängt an ihr.
 *
 * Mit {@code schmal} umgekehrt nur bis 900 px: „…“ rechts in der Kopfzeile für die weiteren Aktionen einer Seite
 * (Seitenaktion {@code mehr}), das Menü hängt dann darunter, mit 44 px hohen Einträgen.
 */
@Component({
  selector: 'app-zeilenmenue',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.schmal]': 'schmal()' },
  templateUrl: './zeilenmenue.html',
  styleUrl: './zeilenmenue.scss',
})
export class Zeilenmenue {
  private readonly injector = inject(Injector);

  /** „Aktionen für Kfz-Versicherung“: Beschriftung von „…“ und Menü. */
  readonly label = input.required<string>();
  /** Eine Anfrage zur Zeile läuft (z. B. Löschen): „…“ gesperrt und {@code aria-busy}. */
  readonly gesperrt = input(false);
  /** Nur bis 900 px, in der Kopfzeile statt an einer Zeile. */
  readonly schmal = input(false);

  protected readonly id = `zeilenmenue-${++letztesMenue}`;
  readonly offen = signal(false);

  private readonly menue = viewChild<ElementRef<HTMLElement>>('menue');
  private readonly mehrKnopf = viewChild.required<ElementRef<HTMLButtonElement>>('mehrKnopf');

  protected umschalten(): void {
    if (this.offen()) {
      this.schliessen();
    } else {
      this.oeffnen();
    }
  }

  /** Rechtsklick wie „…“; bis 900 px bleibt das Menü des Browsers. */
  kontextmenue(event: MouseEvent): void {
    if (!matchMedia(DESKTOP).matches || this.gesperrt()) {
      return;
    }
    event.preventDefault();
    this.oeffnen();
  }

  /** Mit {@code fokus} kommt der Fokus zurück auf „…“, damit er nach dem Schließen nicht verloren geht. */
  schliessen(fokus = true): void {
    this.offen.set(false);
    if (fokus) {
      this.mehrKnopf().nativeElement.focus();
    }
  }

  protected taste(event: KeyboardEvent): void {
    const eintraege = [
      ...(this.menue()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    ];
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
      event.preventDefault();
      this.schliessen();
    } else if (event.key === 'Tab') {
      this.schliessen(false);
    }
  }

  private oeffnen(): void {
    this.offen.set(true);
    afterNextRender(
      () => this.menue()?.nativeElement.querySelector<HTMLElement>('[role="menuitem"]')?.focus(),
      { injector: this.injector },
    );
  }
}

/**
 * Ein Eintrag im {@link Zeilenmenue}. Erst schließt das Menü und der Fokus geht zurück auf „…“, dann kommt
 * {@link gewaehlt}: So kann ein Dialog, den der Eintrag öffnet, den Fokus danach dorthin zurückgeben.
 */
@Directive({
  selector: 'button[appMenueEintrag]',
  host: {
    type: 'button',
    role: 'menuitem',
    class: 'menue-eintrag',
    '[class.gefahr]': 'gefahr()',
    '(click)': 'waehlen()',
  },
})
export class MenueEintrag {
  private readonly menue = inject(Zeilenmenue);

  /** Endgültiges wie Löschen, rot. */
  readonly gefahr = input(false);
  readonly gewaehlt = output();

  protected waehlen(): void {
    this.menue.schliessen();
    this.gewaehlt.emit();
  }
}
