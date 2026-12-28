import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BankkontoAntwort } from '../../../../core/api/api';
import { istNegativ } from '../../../../core/dezimal/dezimal';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { Chip } from '../../../../shared/chip/chip';
import { anzahlText } from '../../../../shared/format/anzahl';
import { BetragPipe } from '../../../../shared/format/betrag.pipe';
import { DatumPipe } from '../../../../shared/format/datum.pipe';
import { MenueEintrag, Zeilenmenue } from '../../../../shared/zeilenmenue/zeilenmenue';
import { importierenZiel, kontoBearbeitenPfad, kontoPfad } from '../../finanzen-pfade';
import { KONTOTYP_TEXT } from '../../kontotyp-texte';

/**
 * Ein Konto in der Karte seiner Bank (Baustein Listenzeile): Name und Kontotyp, rechts Kontostand und Stand. Ein Klick
 * auf die Zeile öffnet das Konto; am Desktop dazu „…“ und Rechtsklick mit „Kontoauszüge importieren“ (IM-1, mit
 * offenem Import direkt zu ihm) und „Konto bearbeiten“ (FÜ-11, KB-2). Konten anderer Mitglieder ({@code bearbeitbar} {@code false})
 * ohne Menü (HR-3). Ohne Buchungen „–“ und „Noch keine Buchungen“ statt 0,00 (FÜ-8); Buchungen von Hand
 * nach dem letzten Auszug zählen im Kontostand mit, der Stand bleibt der Tag des Auszugs. In anderer Währung darunter
 * der umgerechnete Betrag (FÜ-6) oder „gerade kein Kurs“ (FÜ-13); ohne neuen Auszug ein gelber Hinweis (FÜ-7).
 */
@Component({
  selector: 'app-konto-zeile',
  imports: [RouterLink, TextPipe, BetragPipe, Chip, DatumPipe, MenueEintrag, Zeilenmenue],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-zeile.html',
  styleUrl: './konto-zeile.scss',
})
export class KontoZeile {
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

  readonly konto = input.required<BankkontoAntwort>();
  /** Die Währung des Haushalts: Ein Kontostand in einer anderen ohne umgerechneten Betrag fehlt in den Summen. */
  readonly haushaltswaehrung = input.required<string>();

  protected readonly alterAuszug = computed(() => {
    const tage = this.konto().tageOhneNeuenAuszug;
    return tage
      ? this.sprache.text('finanzen.konto.alterAuszug', {
          anzahl: tage,
          zahl: anzahlText(tage, this.format()),
        })
      : null;
  });
  protected readonly umgerechnet = computed(() => this.konto().kontostandUmgerechnet);
  protected readonly ohneKurs = computed(() => {
    const { kontostand, kontostandUmgerechnet } = this.konto();
    return (
      !!kontostand && !kontostandUmgerechnet && kontostand.waehrung !== this.haushaltswaehrung()
    );
  });

  private readonly menue = viewChild<Zeilenmenue>('menue');
  protected readonly menueOffen = computed(() => !!this.menue()?.offen());

  protected readonly pfad = computed(() => kontoPfad(this.konto().id));
  protected readonly kontotyp = computed(() => KONTOTYP_TEXT[this.konto().kontotyp]);
  protected kontextmenue(event: MouseEvent): void {
    this.menue()?.kontextmenue(event);
  }

  protected importieren(): void {
    void this.router.navigateByUrl(importierenZiel(this.router, this.konto()));
  }

  protected bearbeiten(): void {
    void this.router.navigate(kontoBearbeitenPfad(this.konto().id));
  }

  protected readonly negativ = computed(() => {
    const kontostand = this.konto().kontostand;
    return !!kontostand && istNegativ(kontostand.wert);
  });
}
