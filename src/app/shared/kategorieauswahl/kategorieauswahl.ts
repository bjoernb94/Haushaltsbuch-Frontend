import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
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
import { Schluessel } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { Auswahl } from '../formular/auswahl';
import { Auswahlkategorie } from './auswahlkategorie';
import { KategorieNeu, NeueKategorie } from './kategorie-neu';

export type { Auswahlkategorie } from './auswahlkategorie';

/** Wert der Option „Neue Kategorie anlegen …“; keine Kategorie hat ihn als ID. */
const NEU = '__neu';
/** Wert von „Ohne Kategorie“ als Filter, wie {@code ?kategorie=OHNE} der API. */
export const FILTER_OHNE = 'OHNE';

/**
 * Baustein Kategorieauswahl (Grundform): ein natives {@code select} in {@code app-auswahl} mit den Stilen des Felds,
 * gruppiert nach Art, darin alphabetisch nach dem angezeigten Namen. Die Seite gibt nur passende Kategorien; ausgeblendete
 * fehlen, außer der schon gewählten („(ausgeblendet)“, KT-6). Links im Feld der Punkt der gewählten Kategorie; ab
 * 901 px zeigt das aufgeklappte Menü ({@code base-select}, wo der Browser es kann) den Punkt auch vor jedem Eintrag,
 * im Menü des Systems steht nur der Name, der ohnehin die Bedeutung trägt. Pflicht mit „Bitte wählen“ vorweg, mit
 * {@code optional} statt dessen „Ohne Kategorie“ als erster Eintrag (AN-21; gewählt meldet er {@code ''}). Mit
 * {@code zuerst} steht die Gruppe dieser Art vorn, z. B. bei einer Einnahme die Einnahmen. Mit
 * {@code anlegen} steht am Ende „Neue Kategorie anlegen …“ (AN-20): Das öffnet darunter {@link KategorieNeu}, die neue
 * Kategorie meldet {@code angelegt} (damit die Seite sie in ihre Liste nimmt) und danach {@code gewaehlt}.
 *
 * Mit {@code filter} steht sie über einer Liste (Issue 415): Beschriftung nur für Screenreader, zuerst „Alle
 * Kategorien“ ({@code ''}, kein Filter), dann „Ohne Kategorie“ ({@link FILTER_OHNE}), nichts anlegen; mit einer Wahl
 * grün. Die Seite gibt genau, was zur Wahl steht, ausgeblendete also nur, wenn sie dort noch vorkommen.
 */
@Component({
  selector: 'app-kategorieauswahl',
  imports: [Auswahl, KategorieNeu, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorieauswahl.html',
  styleUrl: './kategorieauswahl.scss',
})
export class Kategorieauswahl {
  private readonly sprache = inject(SpracheZustand);

  readonly feldId = input.required<string>();
  readonly beschriftung = input.required<string>();
  readonly kategorien = input.required<readonly Auswahlkategorie[]>();
  /** Die gewählte Kategorie; {@code null}: „Bitte wählen“ im Feld, aber nicht in der Liste. */
  readonly wert = input<string | null>(null);
  readonly fehler = input<string | null>(null);
  readonly gesperrt = input(false);
  /** Freiwillig: „(optional)“ an der Beschriftung und „Ohne Kategorie“ statt „Bitte wählen“. */
  readonly optional = input(false);
  /** Diese Art steht als erste Gruppe; ohne die feste Reihenfolge. */
  readonly zuerst = input<Kategorieart | null>(null);
  /** Art und Verwendung einer neuen Kategorie; {@code null}: Anlegen gibt es hier nicht. */
  readonly anlegen = input<NeueKategorie | null>(null);
  /** Filter über einer Liste statt Feld eines Formulars. */
  readonly filter = input(false);
  /** Der ganze Katalog für Farbvorschlag und doppelte Namen beim Anlegen; ohne: {@code kategorien}. */
  readonly katalog = input<readonly Auswahlkategorie[] | null>(null);

  readonly gewaehlt = output<string>();
  readonly angelegt = output<KategorieAntwort>();

  protected readonly neuWert = NEU;
  protected readonly ohneWert = FILTER_OHNE;
  protected readonly neuOffen = signal(false);
  protected readonly alle = computed(() => this.katalog() ?? this.kategorien());
  private readonly auswahl = viewChild.required<ElementRef<HTMLSelectElement>>('auswahl');

  protected readonly fehlerId = computed(() => `${this.feldId()}-fehler`);

  private readonly text = this.sprache.text.bind(this.sprache);

  protected readonly gruppen = computed(() => {
    const wert = this.wert();
    const filter = this.filter();
    const sichtbar = this.kategorien().filter((k) => filter || !k.ausgeblendet || k.id === wert);
    const zuerst = this.zuerst();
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
      }))
      .filter((g) => g.eintraege.length > 0);
  });

  protected readonly punkt = computed(() => {
    const gewaehlt = this.kategorien().find((k) => k.id === this.wert());
    return gewaehlt ? kategoriefarbeToken(gewaehlt.farbe) : null;
  });

  protected aendern(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (select.value === NEU) {
      // Die Auswahl bleibt, bis die neue Kategorie da ist.
      select.value = this.wert() ?? '';
      this.neuOffen.set(true);
      return;
    }
    this.gewaehlt.emit(select.value);
  }

  protected neuAngelegt(kategorie: KategorieAntwort): void {
    this.angelegt.emit(kategorie);
    this.gewaehlt.emit(kategorie.id);
    this.neuSchliessen();
  }

  protected neuSchliessen(): void {
    this.neuOffen.set(false);
    this.auswahl().nativeElement.focus();
  }
}
