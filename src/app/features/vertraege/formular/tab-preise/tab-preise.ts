import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FormArray } from '@angular/forms';
import { VertragVorschauAntwort } from '../../../../core/api/api';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { PreisZeile, VertragPreisliste } from '../vertrag-preisliste/vertrag-preisliste';
import {
  PrognoseAnzeige,
  VertragPreissteigerung,
} from '../vertrag-preissteigerung/vertrag-preissteigerung';
import { PreisEingabeFeld, VertragWerte } from '../vertrag-werte';
import { VertragTab } from '../vertrag-tabs';

const PROGNOSE_UNVOLLSTAENDIG =
  'Gib Wert und Datum der ersten Erhöhung ein, dann zeigen wir hier die nächsten drei Preise.';

const PROGNOSE_KEINE = 'Bis zum Vertragsende ist keine Erhöhung zu erwarten.';

/**
 * Tab Preisverlauf des Vertragsformulars in zwei Abschnitten: „Preise“ (Preisliste mit Etiketten und
 * neuen Stufen aus der Vorschau) und „Künftige Erhöhungen“ (Preissteigerung mit Prognose aus der
 * Vorschau). Die Zeilen der Preisliste fügt das Formular hinzu und entfernt sie.
 */
@Component({
  selector: 'app-vertrag-tab-preise',
  imports: [VertragPreisliste, VertragPreissteigerung],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tab-preise.html',
  styleUrl: '../_tab.scss',
})
export class VertragTabPreise extends VertragTab {
  private readonly format = inject(FormatZustand).aktuell;

  readonly preise = input.required<FormArray<PreisZeile>>();
  /** Zeichen der Währung des Vertrags rechts in den Betragsfeldern, z. B. „€“. */
  readonly einheit = input.required<string>();
  /** Platzhalter der Betragsfelder mit den Nachkommastellen der Währung („0,00“, ISK „0“). */
  readonly platzhalter = input.required<string>();
  readonly werte = input.required<VertragWerte>();
  readonly vorschau = input.required<VertragVorschauAntwort | null>();
  /** Die automatischen Preise des gespeicherten Stands (Kennzeichen in der Liste). */
  readonly geladen = input<ReadonlySet<string>>(new Set());
  /** Vorgeschlagener Termin, wenn der Beginn geändert wurde und das Feld nicht mehr folgt. */
  readonly terminVorschlag = input<string | null>(null);
  /** Die Regel weicht vom gespeicherten Stand ab, und es gibt schon automatische Preise. */
  readonly regelGeaendert = input(false);

  /** Eingabe in der ersten Zeile der Preisliste, dem Betrag aus dem Tab Kosten. */
  readonly betragGeaendert = output<string>();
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
    if (!w.steigerungswert.trim() || !w.naechsteErhoehungAm) {
      return { zeilen: [], hinweis: PROGNOSE_UNVOLLSTAENDIG };
    }
    const vorschau = this.vorschau();
    const waehrung = w.waehrung;
    if (!vorschau || !waehrung) {
      return { zeilen: [], hinweis: '–' };
    }
    const zeilen = vorschau.prognose.map(
      ({ ab, betrag }) =>
        `ab ${datumText(ab, this.format())} voraussichtlich ${geldText(betrag, waehrung, this.format())}`,
    );
    return { zeilen, hinweis: zeilen.length ? null : PROGNOSE_KEINE };
  });
}
