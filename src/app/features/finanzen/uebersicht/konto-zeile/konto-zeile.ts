import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BankkontoAntwort, Kontotyp } from '../../../../core/api/api';
import { istNegativ } from '../../../../core/dezimal/dezimal';
import { Schluessel } from '../../../../core/sprache/schluessel';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { BetragPipe } from '../../../../shared/format/betrag.pipe';
import { DatumPipe } from '../../../../shared/format/datum.pipe';
import { kontoPfad } from '../../finanzen-pfade';

export const KONTOTYP_TEXT: Record<Kontotyp, Schluessel> = {
  GIROKONTO: 'finanzen.kontotyp.GIROKONTO',
  TAGESGELD: 'finanzen.kontotyp.TAGESGELD',
  FESTGELD: 'finanzen.kontotyp.FESTGELD',
  SPARKONTO: 'finanzen.kontotyp.SPARKONTO',
};

/**
 * Ein Konto in der Karte seiner Bank (Baustein Listenzeile): Name und Kontotyp, rechts Kontostand und Stand. Ein Klick
 * auf die Zeile öffnet das Konto. Ohne Buchungen „–“ und „Noch keine Buchungen“ statt 0,00 (FÜ-8); Buchungen von Hand
 * nach dem letzten Auszug zählen im Kontostand mit, der Stand bleibt der Tag des Auszugs.
 */
@Component({
  selector: 'app-konto-zeile',
  imports: [RouterLink, TextPipe, BetragPipe, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-zeile.html',
  styleUrl: './konto-zeile.scss',
})
export class KontoZeile {
  readonly konto = input.required<BankkontoAntwort>();

  protected readonly pfad = computed(() => kontoPfad(this.konto().id));
  protected readonly kontotyp = computed(() => KONTOTYP_TEXT[this.konto().kontotyp]);
  protected readonly negativ = computed(() => {
    const kontostand = this.konto().kontostand;
    return !!kontostand && istNegativ(kontostand.wert);
  });
}
