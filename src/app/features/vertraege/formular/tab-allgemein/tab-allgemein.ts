import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ControlContainer, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { KategorieAntwort } from '../../../../core/api/api';
import { Kategorieauswahl } from '../../../../shared/kategorieauswahl/kategorieauswahl';
import { NeueKategorie } from '../../../../shared/kategorieauswahl/kategorie-neu';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { VertragTab } from '../vertrag-tabs';

/** Eine neue Kategorie im Vertrag ist eine Ausgabe für Verträge (AN-20). */
const NEUE_KATEGORIE: NeueKategorie = {
  art: 'AUSGABE',
  fuerBuchungen: false,
  fuerVertraege: true,
  hilfe: 'gemeinsam.kategorieauswahl.hilfeVertrag',
};

/**
 * Tab Allgemein des Vertragsformulars: Anbieter, Bezeichnung, Kategorie, Nummer und Notiz. Die Kategorieauswahl zeigt
 * Ausgaben für Verträge; die gespeicherte bleibt, auch wenn sie nicht mehr passt oder ausgeblendet ist (AN-19).
 */
@Component({
  selector: 'app-vertrag-tab-allgemein',
  imports: [ReactiveFormsModule, Kategorieauswahl, TextPipe],
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tab-allgemein.html',
  styleUrl: '../_tab.scss',
})
export class VertragTabAllgemein extends VertragTab {
  private readonly formular = inject(FormGroupDirective);

  /** Der ganze Katalog mit den im Formular angelegten Kategorien. */
  readonly katalog = input.required<readonly KategorieAntwort[]>();
  /** Die gewählte Kategorie. */
  readonly kategorieId = input.required<string>();
  /** Die gespeicherte Kategorie des Vertrags; {@code null} bei einem neuen. */
  readonly gespeicherteKategorie = input<string | null>(null);

  readonly kategorieAngelegt = output<KategorieAntwort>();

  protected readonly neueKategorie = NEUE_KATEGORIE;
  protected readonly auswahl = computed(() => {
    const gespeichert = this.gespeicherteKategorie();
    return this.katalog().filter(
      (k) => (k.art === 'AUSGABE' && k.fuerVertraege) || k.id === gespeichert,
    );
  });

  protected kategorieWaehlen(id: string): void {
    this.formular.form.get('kategorieId')?.setValue(id);
  }
}
