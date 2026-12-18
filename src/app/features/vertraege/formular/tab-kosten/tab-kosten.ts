import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  ControlContainer,
  FormArray,
  FormGroupDirective,
  ReactiveFormsModule,
} from '@angular/forms';
import { VertragVorschauAntwort, Zahlungsweg, Zahlweise } from '../../../../core/api/api';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { waehrungOptionen } from '../../../../core/waehrung/waehrung';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { zahlEingabeText } from '../../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../../shared/formular/zahl-feld';
import { datumText } from '../../../../shared/format/datum.pipe';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import { INFO_RUNDUNG, ZAHLUNGSWEG_TEXT, ZAHLWEISE_TEXT } from '../../vertrag-texte';
import {
  EinmalkostenZeile,
  VertragEinmalkostenZeilen,
} from '../vertrag-einmalkosten-zeilen/vertrag-einmalkosten-zeilen';
import { EinmalkostenWerte, VertragWerte } from '../vertrag-werte';
import { optionen, VertragTab } from '../vertrag-tabs';
import { Auswahl } from '../../../../shared/formular/auswahl';

/**
 * Tab Kosten des Vertragsformulars: Währung, Betrag ab Vertragsbeginn, Zahlweise, Beginn, Zahlungsweg, Anteil
 * und Einmalkosten. Beträge der Vorschau sind Zahlen in der gewählten Währung.
 * Anteil und Summe der Einmalkosten kommen aus der Vorschau des Formulars; die Zeilen der Einmalkosten
 * fügt das Formular hinzu und entfernt sie.
 */
@Component({
  selector: 'app-vertrag-tab-kosten',
  imports: [ReactiveFormsModule, Auswahl, InfoKnopf, VertragEinmalkostenZeilen, ZahlFeld],
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tab-kosten.html',
  styleUrl: '../_tab.scss',
})
export class VertragTabKosten extends VertragTab {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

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
      beispiel: zahlEingabeText('33.3', this.format(), 'prozent'),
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
    const zahlweise = w.zahlweise ? ` ${ZAHLWEISE_TEXT[w.zahlweise]}` : '';
    return (
      `${zahlEingabeText(anteil, this.format(), 'prozent')} % von ${geldText(vorschau.betrag, w.waehrung, this.format())} = ` +
      `${geldText(vorschau.eigenerAnteil.betrag, w.waehrung, this.format())}${zahlweise}`
    );
  });

  /**
   * „Aktuell: 52,20 € seit 01.07.2021“, wenn heute laut Vorschau ein späterer Preis gilt als der Betrag
   * ab Vertragsbeginn; sonst keine Zeile.
   */
  protected readonly aktuell = computed(() => {
    const preise = this.vorschau()?.preise ?? [];
    const aktuell = preise.find(({ art }) => art === 'AKTUELL');
    const waehrung = this.werte().waehrung;
    return aktuell && aktuell !== preise[0] && waehrung
      ? `Aktuell: ${geldText(aktuell.betrag, waehrung, this.format())} seit ${datumText(aktuell.gueltigAb, this.format())}`
      : null;
  });

  protected readonly infoAnteil = computed(() => (this.anteilText() ? [INFO_RUNDUNG] : []));

  /** Summe der vollständigen Zeilen aus der Vorschau; ohne Zeilen keine. */
  protected readonly summe = computed(() => {
    const summe = this.vorschau()?.einmalkosten;
    const { einmalkosten, waehrung } = this.werte();
    return einmalkosten.length && summe != null && waehrung
      ? `Einmalkosten gesamt: ${geldText(summe, waehrung, this.format())}`
      : null;
  });
}
