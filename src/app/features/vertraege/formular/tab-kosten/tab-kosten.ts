import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  ControlContainer,
  FormArray,
  FormGroupDirective,
  ReactiveFormsModule,
} from '@angular/forms';
import { VertragVorschauAntwort, Zahlungsweg, Zahlweise } from '../../../../core/api/api';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { waehrungOptionen } from '../../../../core/waehrung/waehrung';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { zahlEingabeText } from '../../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../../shared/formular/zahl-feld';
import { datumText } from '../../../../shared/format/datum.pipe';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import {
  aktuelleDarstellung,
  INFO_RUNDUNG,
  prozentText,
  ZAHLUNGSWEG_TEXT,
  ZAHLWEISE_TEXT,
} from '../../vertrag-texte';
import {
  EinmalkostenZeile,
  VertragEinmalkostenZeilen,
} from '../vertrag-einmalkosten-zeilen/vertrag-einmalkosten-zeilen';
import { EinmalkostenWerte, VertragWerte } from '../vertrag-werte';
import { optionen, VertragTab } from '../vertrag-tabs';
import { Auswahl } from '../../../../shared/formular/auswahl';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/**
 * Tab Kosten des Vertragsformulars: Währung, Betrag ab Vertragsbeginn, Zahlweise, Beginn, Zahlungsweg, Anteil
 * und Einmalkosten. Beträge der Vorschau sind Zahlen in der gewählten Währung.
 * Anteil und Summe der Einmalkosten kommen aus der Vorschau des Formulars; die Zeilen der Einmalkosten
 * fügt das Formular hinzu und entfernt sie.
 */
@Component({
  selector: 'app-vertrag-tab-kosten',
  imports: [ReactiveFormsModule, Auswahl, InfoKnopf, VertragEinmalkostenZeilen, ZahlFeld, TextPipe],
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tab-kosten.html',
  styleUrl: '../_tab.scss',
})
export class VertragTabKosten extends VertragTab {
  private readonly sprache = inject(SpracheZustand);
  private readonly darstellung = aktuelleDarstellung();

  readonly einmalkosten = input.required<FormArray<EinmalkostenZeile>>();
  /** Zeichen der gewählten Währung rechts in den Betragsfeldern, z. B. „€“. */
  readonly einheit = input.required<string>();
  /** Beim Bearbeiten der Hinweis an „Währung“, dass nichts umgerechnet wird. */
  readonly bearbeiten = input(false);
  readonly werte = input.required<VertragWerte>();
  readonly vorschau = input.required<VertragVorschauAntwort | null>();

  readonly hinzufuegen = output();
  readonly entfernen = output<number>();
  readonly geaendert = output<{ index: number; feld: keyof EinmalkostenWerte }>();

  protected readonly waehrungen = computed(() => waehrungOptionen(this.sprache));
  protected readonly zahlweisen = optionen<Zahlweise>(ZAHLWEISE_TEXT);
  protected readonly zahlungswege = optionen<Zahlungsweg>(ZAHLUNGSWEG_TEXT);

  /** Hinweis am Anteil mit einem Beispiel im Format („33,3“ / „33.3“). */
  protected readonly anteilHinweis = computed(() =>
    this.sprache.text('vertrag.anteilHinweis', {
      beispiel: zahlEingabeText('33.3', this.darstellung().format, 'prozent'),
    }),
  );

  /**
   * „50 % von 586,80 € = 293,40 € jährlich“: Prozent wie gelesen, beide Beträge aus der Vorschau.
   * Ohne Anteil unter 100 % (oder ohne Preis) keine Zeile.
   */
  protected readonly anteilText = computed(() => {
    const vorschau = this.vorschau();
    const w = this.werte();
    const anteil = w.anteilProzent;
    if (
      !vorschau?.eigenerAnteil ||
      vorschau.betrag == null ||
      typeof anteil !== 'string' ||
      !w.waehrung
    ) {
      return null;
    }
    const { text, format } = this.darstellung();
    const zeile = text('vertrag.formular.anteilVon', {
      prozent: prozentText(anteil, format),
      gesamt: geldText(vorschau.betrag, w.waehrung, format),
      betrag: geldText(vorschau.eigenerAnteil.betrag, w.waehrung, format),
    });
    return w.zahlweise ? `${zeile} ${text(ZAHLWEISE_TEXT[w.zahlweise])}` : zeile;
  });

  /**
   * „Aktuell: 52,20 € seit 01.07.2021“, wenn heute laut Vorschau ein späterer Preis gilt als der Betrag
   * ab Vertragsbeginn; sonst keine Zeile.
   */
  protected readonly aktuell = computed(() => {
    const preise = this.vorschau()?.preise ?? [];
    const aktuell = preise.find(({ art }) => art === 'AKTUELL');
    const waehrung = this.werte().waehrung;
    const { text, format } = this.darstellung();
    return aktuell && aktuell !== preise[0] && waehrung
      ? text('vertrag.preis.aktuellSeit', {
          betrag: geldText(aktuell.betrag, waehrung, format),
          datum: datumText(aktuell.gueltigAb, format),
        })
      : null;
  });

  protected readonly infoAnteil = computed(() =>
    this.anteilText() ? [this.darstellung().text(INFO_RUNDUNG)] : [],
  );

  /** Summe der vollständigen Zeilen aus der Vorschau; ohne Zeilen keine. */
  protected readonly summe = computed(() => {
    const summe = this.vorschau()?.einmalkosten;
    const { einmalkosten, waehrung } = this.werte();
    const { text, format } = this.darstellung();
    return einmalkosten.length && summe != null && waehrung
      ? text('vertrag.einmalkosten.summe', { betrag: geldText(summe, waehrung, format) })
      : null;
  });
}
