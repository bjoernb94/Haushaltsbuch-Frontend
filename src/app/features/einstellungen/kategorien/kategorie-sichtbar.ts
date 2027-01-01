import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TextPipe } from '../../../core/sprache/text.pipe';
import type { KategorieGruppe } from './kategorie-felder';

/**
 * „In Auswahlen anzeigen“ beim Bearbeiten: Ausblenden ist eine Angabe wie die anderen und gilt erst mit Speichern;
 * zielen Regeln darauf, fragt Speichern vorher nach (KT-7). Der Schalter ist die umgekehrte {@code ausgeblendet}.
 */
@Component({
  selector: 'app-kategorie-sichtbar',
  imports: [ReactiveFormsModule, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-sichtbar.html',
  styleUrl: './kategorie-sichtbar.scss',
})
export class KategorieSichtbar {
  readonly formular = input.required<KategorieGruppe>();
  /** Der Wert im Formular, als Signal, damit der Schalter auch dem Vorbelegen folgt. */
  readonly ausgeblendet = input.required<boolean>();

  protected umschalten(event: Event): void {
    const an = (event.target as HTMLInputElement).checked;
    this.formular().controls.ausgeblendet.setValue(!an);
  }
}
