import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { KategorieAntwort } from '../../core/api/api';
import {
  KATEGORIEARTEN,
  kategoriefarbeToken,
  kategorieName,
  nachName,
} from '../../core/kategorien/kategorie-texte';
import { Schluessel } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { Auswahl } from '../formular/auswahl';

/** Was die Auswahl von einer Kategorie braucht. */
export type Auswahlkategorie = Pick<
  KategorieAntwort,
  'id' | 'schluessel' | 'name' | 'art' | 'farbe' | 'ausgeblendet'
>;

/**
 * Baustein Kategorieauswahl (Grundform): ein natives {@code select} in {@code app-auswahl} mit den Stilen des Felds,
 * gruppiert nach Art, darin alphabetisch nach dem angezeigten Namen. Die Seite gibt nur passende Kategorien; ausgeblendete
 * fehlen, außer der schon gewählten („(ausgeblendet)“, KT-6). Links im Feld der Punkt der gewählten Kategorie; ab
 * 901 px zeigt das aufgeklappte Menü ({@code base-select}, wo der Browser es kann) den Punkt auch vor jedem Eintrag,
 * im Menü des Systems steht nur der Name, der ohnehin die Bedeutung trägt. Pflicht mit „Bitte wählen“ vorweg.
 */
@Component({
  selector: 'app-kategorieauswahl',
  imports: [Auswahl, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorieauswahl.html',
  styleUrl: './kategorieauswahl.scss',
})
export class Kategorieauswahl {
  private readonly sprache = inject(SpracheZustand);

  readonly feldId = input.required<string>();
  readonly beschriftung = input.required<string>();
  readonly kategorien = input.required<readonly Auswahlkategorie[]>();
  /** Die gewählte Kategorie; {@code null}: „Bitte wählen“. */
  readonly wert = input<string | null>(null);
  readonly fehler = input<string | null>(null);
  readonly gesperrt = input(false);

  readonly gewaehlt = output<string>();

  protected readonly fehlerId = computed(() => `${this.feldId()}-fehler`);

  private readonly text = this.sprache.text.bind(this.sprache);

  protected readonly gruppen = computed(() => {
    const wert = this.wert();
    const sichtbar = this.kategorien().filter((k) => !k.ausgeblendet || k.id === wert);
    return KATEGORIEARTEN.map((art) => ({
      art,
      titel: `gemeinsam.kategoriegruppe.${art}` satisfies Schluessel,
      eintraege: nachName(
        sichtbar.filter((k) => k.art === art),
        this.text,
        this.sprache.aktuell(),
      ).map((k) => {
        const name = kategorieName(k, this.text);
        return {
          id: k.id,
          punkt: kategoriefarbeToken(k.farbe),
          text: k.ausgeblendet
            ? this.text('gemeinsam.kategorieauswahl.ausgeblendet', { name })
            : name,
        };
      }),
    })).filter((g) => g.eintraege.length > 0);
  });

  protected readonly punkt = computed(() => {
    const gewaehlt = this.kategorien().find((k) => k.id === this.wert());
    return gewaehlt ? kategoriefarbeToken(gewaehlt.farbe) : null;
  });

  protected aendern(event: Event): void {
    this.gewaehlt.emit((event.target as HTMLSelectElement).value);
  }
}
