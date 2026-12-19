import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ControlContainer, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { VertragKategorieAntwort } from '../../../../core/api/api';
import { kategorieText } from '../../vertrag-texte';
import { VertragTab } from '../vertrag-tabs';
import { Auswahl } from '../../../../shared/formular/auswahl';
import { TextFunktion } from '../../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/** Tab Allgemein des Vertragsformulars: Anbieter, Bezeichnung, Kategorie, Nummer und Notiz. */
@Component({
  selector: 'app-vertrag-tab-allgemein',
  imports: [ReactiveFormsModule, Auswahl, TextPipe],
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tab-allgemein.html',
  styleUrl: '../_tab.scss',
})
export class VertragTabAllgemein extends VertragTab {
  readonly kategorien = input.required<VertragKategorieAntwort[]>();

  private readonly sprache = inject(SpracheZustand);
  protected readonly uebersetzen: TextFunktion = (schluessel, platzhalter) =>
    this.sprache.text(schluessel, platzhalter);
  protected readonly kategorieText = kategorieText;
}
