import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { KategorieAntwort } from '../../../core/api/api';
import { kategoriefarbeToken, kategorieName } from '../../../core/kategorien/kategorie-texte';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Chip } from '../../../shared/chip/chip';
import { MenueEintrag, Zeilenmenue } from '../../../shared/zeilenmenue/zeilenmenue';
import { nutzungTexte, unterzeile } from './kategorie-anzeige';
import { Gebucht } from './kategorie-werte';

/**
 * Eine Kategorie in der Karte ihrer Art (Baustein Listenzeile): der Punkt vor dem Namen, darunter die Verwendung bzw.
 * Standard oder eigen, rechts die Anzahlen wie der Betrag bei Konten und Verträgen (AN-2). Ein Klick öffnet „Kategorie
 * bearbeiten“; am Desktop dazu „…“ und Rechtsklick mit Bearbeiten, Ausblenden oder Einblenden und Löschen.
 */
@Component({
  selector: 'app-kategorie-zeile',
  imports: [Chip, MenueEintrag, TextPipe, Zeilenmenue],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-zeile.html',
  styleUrl: './kategorie-zeile.scss',
})
export class KategorieZeile {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

  readonly kategorie = input.required<KategorieAntwort>();
  readonly gebucht = input.required<Gebucht>();
  /** Eine Anfrage zur Zeile läuft: „…“ gesperrt. */
  readonly gesperrt = input(false);

  readonly bearbeiten = output();
  readonly ausblenden = output();
  readonly einblenden = output();
  readonly loeschen = output();

  private readonly text = this.sprache.text.bind(this.sprache);

  protected readonly name = computed(() => kategorieName(this.kategorie(), this.text));
  protected readonly punkt = computed(() => kategoriefarbeToken(this.kategorie().farbe));
  protected readonly unter = computed(() =>
    unterzeile(this.kategorie(), this.gebucht(), this.text),
  );
  protected readonly anzahlen = computed(() =>
    nutzungTexte(this.kategorie().nutzung, this.gebucht(), {
      text: this.text,
      format: this.format(),
      sprache: this.sprache.aktuell(),
    }),
  );

  private readonly menue = viewChild<Zeilenmenue>('menue');
  protected readonly menueOffen = computed(() => !!this.menue()?.offen());

  protected kontextmenue(event: MouseEvent): void {
    this.menue()?.kontextmenue(event);
  }
}
