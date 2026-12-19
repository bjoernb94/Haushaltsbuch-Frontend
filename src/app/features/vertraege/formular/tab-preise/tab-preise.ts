import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormArray, FormControl } from '@angular/forms';
import { VertragVorschauAntwort } from '../../../../core/api/api';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Zahleingabe } from '../../../../shared/format/zahl-eingabe';
import { PreisZeile, VertragPreisliste } from '../vertrag-preisliste/vertrag-preisliste';
import {
  PrognoseAnzeige,
  VertragPreissteigerung,
} from '../vertrag-preissteigerung/vertrag-preissteigerung';
import { PreisEingabeFeld, VertragWerte } from '../vertrag-werte';
import { VertragTab } from '../vertrag-tabs';
import { aktuelleDarstellung } from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/**
 * Tab Preisverlauf des Vertragsformulars in zwei Abschnitten: „Preise“ (Preisliste mit Etiketten und
 * neuen Stufen aus der Vorschau) und „Künftige Erhöhungen“ (Preissteigerung mit Prognose aus der
 * Vorschau). Die Zeilen der Preisliste fügt das Formular hinzu und entfernt sie.
 */
@Component({
  selector: 'app-vertrag-tab-preise',
  imports: [VertragPreisliste, VertragPreissteigerung, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tab-preise.html',
  styleUrl: '../_tab.scss',
})
export class VertragTabPreise extends VertragTab {
  private readonly darstellung = aktuelleDarstellung();

  /** Der Betrag ab Vertragsbeginn, die erste Zeile der Preisliste (dasselbe Control wie im Tab Kosten). */
  readonly betrag = input.required<FormControl<Zahleingabe>>();
  readonly preise = input.required<FormArray<PreisZeile>>();
  /** Zeichen der Währung des Vertrags rechts in den Betragsfeldern, z. B. „€“. */
  readonly einheit = input.required<string>();
  readonly werte = input.required<VertragWerte>();
  readonly vorschau = input.required<VertragVorschauAntwort | null>();
  /** Die automatischen Preise des gespeicherten Stands (Kennzeichen in der Liste). */
  readonly geladen = input<ReadonlySet<string>>(new Set());
  /** Vorgeschlagener Termin, wenn der Beginn geändert wurde und das Feld nicht mehr folgt. */
  readonly terminVorschlag = input<string | null>(null);
  /** Die Regel weicht vom gespeicherten Stand ab, und es gibt schon automatische Preise. */
  readonly regelGeaendert = input(false);

  readonly hinzufuegen = output();
  readonly entfernen = output<number>();
  readonly geaendert = output<{ index: number; feld: PreisEingabeFeld }>();
  readonly vorschlagUebernehmen = output<string>();

  /**
   * Die nächsten drei Preise der Vorschau. Ohne Prognose ein Hinweis: Fehlen Wert oder Datum, dazu; sonst
   * verhindern Garantie oder Vertragsende jede Erhöhung. „–“, solange die Vorschau nichts liefert.
   */
  protected readonly prognose = computed<PrognoseAnzeige>(() => {
    const w = this.werte();
    const { text, format } = this.darstellung();
    if (w.steigerungswert === null || !w.naechsteErhoehungAm) {
      return { zeilen: [], hinweis: text('vertrag.steigerung.prognoseUnvollstaendig') };
    }
    const vorschau = this.vorschau();
    const waehrung = w.waehrung;
    if (!vorschau || !waehrung) {
      return { zeilen: [], hinweis: '–' };
    }
    const zeilen = vorschau.prognose.map(({ ab, betrag }) =>
      text('vertrag.preis.voraussichtlich', {
        datum: datumText(ab, format),
        betrag: geldText(betrag, waehrung, format),
      }),
    );
    return { zeilen, hinweis: zeilen.length ? null : text('vertrag.steigerung.prognoseKeine') };
  });
}
