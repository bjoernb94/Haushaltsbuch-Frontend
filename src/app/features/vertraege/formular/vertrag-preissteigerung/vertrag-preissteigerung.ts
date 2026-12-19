import { ChangeDetectionStrategy, Component, computed, input, output, inject } from '@angular/core';
import { ControlContainer, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { Erhoehungsrhythmus, Steigerungsart } from '../../../../core/api/api';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { zahlEingabeText } from '../../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../../shared/formular/zahl-feld';
import { datumText } from '../../../../shared/format/datum.pipe';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import { VertragFeld } from '../vertrag-werte';
import { optionen } from '../vertrag-tabs';
import { INFO_RUNDUNG_PROGNOSE, prozentText, RHYTHMUS_TEXT } from '../../vertrag-texte';
import { Auswahl } from '../../../../shared/formular/auswahl';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/** Die Prognose in der Box: drei Zeilen oder ein Hinweis, warum es keine gibt. */
export interface PrognoseAnzeige {
  zeilen: string[];
  hinweis: string | null;
}

/**
 * Abschnitt „Künftige Erhöhungen“ im Tab Preisverlauf des Vertragsformulars: regelmäßige Erhöhung mit
 * Prognose und Preisgarantie (gilt auch ohne Erhöhung). Die Felder gehören zum Formular
 * ({@code formControlName} im umgebenden {@code formGroup}); Fehler und Prognose kommen von dort.
 */
@Component({
  selector: 'app-vertrag-preissteigerung',
  imports: [ReactiveFormsModule, Auswahl, InfoKnopf, ZahlFeld, TextPipe],
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-preissteigerung.html',
  styleUrl: './vertrag-preissteigerung.scss',
})
export class VertragPreissteigerung {
  private readonly format = inject(FormatZustand).aktuell;
  private readonly sprache = inject(SpracheZustand);
  readonly idPrefix = input.required<string>();
  readonly fehler = input.required<ReadonlyMap<VertragFeld, string>>();
  /** Zeichen der Währung des Vertrags für die Einheit der Erhöhung, z. B. „€“. */
  readonly einheit = input.required<string>();
  /** Die gewählte Währung (Code): Nachkommastellen einer Erhöhung um einen Betrag. */
  readonly waehrung = input.required<string>();
  readonly steigt = input.required<boolean>();
  readonly art = input.required<Steigerungsart>();
  readonly prognose = input.required<PrognoseAnzeige>();
  /**
   * Der vom Backend vorgeschlagene Termin, wenn sich der Beginn geändert hat und das Feld ihm nicht
   * mehr folgt; dann steht ein Hinweis mit „Vorschlag übernehmen“ am Feld.
   */
  readonly terminVorschlag = input<string | null>(null);
  /** Hinweis, dass eine geänderte Regel bereits angelegte Preise nicht ändert. */
  readonly regelGeaendert = input(false);

  readonly vorschlagUebernehmen = output<string>();

  protected readonly vorschlagText = computed(() => {
    const vorschlag = this.terminVorschlag();
    return vorschlag ? datumText(vorschlag, this.format()) : '';
  });

  protected readonly rhythmen = optionen<Erhoehungsrhythmus>(RHYTHMUS_TEXT);

  protected readonly beispielProzent = computed(() => prozentText('2.5', this.format()));

  protected readonly infoPrognose = computed(() =>
    this.prognose().zeilen.length ? [this.sprache.text(INFO_RUNDUNG_PROGNOSE)] : [],
  );

  /** „z. B. 2,5“ bzw. „z. B. 100“, im Format. */
  protected readonly wertPlatzhalter = computed(() =>
    this.sprache.text('gemeinsam.zahl.beispiel', {
      beispiel: this.art() === 'PROZENT' ? zahlEingabeText('2.5', this.format(), 'prozent') : '100',
    }),
  );

  protected id(feld: string): string {
    return `${this.idPrefix()}-${feld}`;
  }

  protected fehlerText(feld: VertragFeld): string | null {
    return this.fehler().get(feld) ?? null;
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und feste Hinweise. */
  protected beschreibung(feld: VertragFeld, ...hinweisIds: (string | null)[]): string | null {
    const fehlerId = this.fehlerText(feld) ? `${this.id(feld)}-fehler` : null;
    return [fehlerId, ...hinweisIds].filter(Boolean).join(' ') || null;
  }
}
