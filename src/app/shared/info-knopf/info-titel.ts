import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { InfoKnopf } from './info-knopf';

/**
 * Beschriftung einer Zahl mit ⓘ dahinter: Bricht sie um, bleibt das ⓘ beim letzten Wort. Das letzte Wort trennt erst
 * diese Komponente ab, so bleibt die Beschriftung in der Übersetzung ein ganzer Text.
 */
@Component({
  selector: 'app-info-titel',
  imports: [InfoKnopf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ anfang() }}
    <span class="ende"
      >{{ ende() }}<app-info-knopf [beschriftung]="titel()" [saetze]="saetze()"
    /></span>`,
  styles: `
    .ende {
      white-space: nowrap;
    }
  `,
})
export class InfoTitel {
  readonly titel = input.required<string>();
  readonly saetze = input.required<readonly string[]>();

  private readonly trennung = computed(() => this.titel().lastIndexOf(' ') + 1);
  protected readonly anfang = computed(() => this.titel().slice(0, this.trennung()).trimEnd());
  protected readonly ende = computed(() => this.titel().slice(this.trennung()));
}
