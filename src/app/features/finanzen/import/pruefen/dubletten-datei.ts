import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Dateiauswahl, Dublettenauswahl, DublettendateiAntwort } from '../../../../core/api/api';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { Chip } from '../../../../shared/chip/chip';
import { HinweisBox } from '../../../../shared/hinweis-box/hinweis-box';
import { geladen, ladefehler } from '../../../../shared/zustaende/ladezustand';
import { KontoimportService } from '../kontoimport.service';
import { DateiWahl, einzelnGewaehlt, fuerAlleGewaehlt } from './vorschau-auswahl';
import { dublettenZeile, mehrText, umfangText } from './dubletten-texte';
import { Umgebung } from './vorschau-texte';

/**
 * Eine Datei unter „Dubletten“ (PR-3, PR-11): Anzahl, Auswahl für alle und darunter jede Dublette einzeln. Offen ist
 * sie von selbst, solange sie nicht ausgelassen ist; die einzelnen Dubletten lädt sie erst, wenn sie offen ist, und
 * behält sie dann (die Treffer hängen nicht von der Auswahl ab, ADR 0051 im Backend).
 */
@Component({
  selector: 'app-dubletten-datei',
  imports: [Chip, HinweisBox, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dubletten-datei.html',
  styleUrl: './dubletten-datei.scss',
})
export class DublettenDatei {
  private readonly kontoimporte = inject(KontoimportService);

  readonly importId = input.required<string>();
  readonly datei = input.required<DublettendateiAntwort>();
  readonly wahl = input.required<DateiWahl>();
  readonly umgebung = input.required<Umgebung>();

  readonly fuerAlle = output<Dateiauswahl>();
  readonly einzeln = output<{ position: number; auswahl: Dublettenauswahl }>();

  private readonly umgeschaltet = signal<boolean | null>(null);
  protected readonly offen = computed(
    () => this.umgeschaltet() ?? this.wahl().auswahl !== 'AUSLASSEN',
  );
  /** Einmal offen, bleibt die Liste geladen. */
  private readonly geoeffnet = linkedSignal<boolean, boolean>({
    source: this.offen,
    computation: (offen, vorher) => offen || (vorher?.value ?? false),
  });

  /** Nur die ID: Jede neue Vorschau bringt ein neues Objekt der Datei, geladen wird deshalb nicht neu. */
  private readonly dateiId = computed(() => this.datei().id);

  private readonly ladung = rxResource({
    params: () => (this.geoeffnet() ? { id: this.importId(), dateiId: this.dateiId() } : undefined),
    stream: ({ params }) => this.kontoimporte.dubletten(params.id, params.dateiId),
  });
  protected readonly liste = geladen(this.ladung);
  protected readonly ladefehler = ladefehler(this.ladung);

  protected readonly gruppe = computed(() => `datei-${this.dateiId()}`);
  protected readonly fuerAlleWahl = computed(() => fuerAlleGewaehlt(this.wahl()));
  protected readonly umfang = computed(() => umfangText(this.datei(), this.umgebung()));
  protected readonly mehr = computed(() => mehrText(this.datei(), this.offen(), this.umgebung()));
  protected readonly zeilen = computed(() =>
    (this.liste()?.dubletten ?? []).map((d) => ({
      ...dublettenZeile(d, this.umgebung()),
      gewaehlt: einzelnGewaehlt(this.wahl(), d.position),
    })),
  );

  protected umschalten(): void {
    this.umgeschaltet.set(!this.offen());
  }

  protected laden(): void {
    this.ladung.reload();
  }
}
