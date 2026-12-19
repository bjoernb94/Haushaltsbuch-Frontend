import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Verlaengerung, VertragAntwort } from '../../../../core/api/api';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { waehrungZeichen } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { fristenMit, VERLAENGERUNGEN } from '../tab-laufzeit/tab-laufzeit';
import {
  betragStellen,
  Zahleingabe,
  zahlEingabeText,
} from '../../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../../shared/formular/zahl-feld';
import { WiederaufnahmeFeld } from './wiederaufnahme-pruefung';
import { Auswahl } from '../../../../shared/formular/auswahl';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/** Die Felder des Dialogs, leer; {@code getRawValue()} ergibt {@code WiederaufnahmeWerte}. */
export function wiederaufnahmeGruppe(fb: NonNullableFormBuilder) {
  return fb.group({
    datum: [''],
    verlaengerung: fb.control<Verlaengerung | ''>(''),
    laufzeitende: [''],
    kuendigungsfristMonate: [''],
    betrag: fb.control<Zahleingabe>(null),
  });
}

export type WiederaufnahmeGruppe = ReturnType<typeof wiederaufnahmeGruppe>;

/** Für Absende-Knöpfe außerhalb des Formulars ({@code form}-Attribut). */
export const WIEDERAUFNAHME_FORMULAR_ID = 'wieder-formular';

/**
 * Formular des Dialogs „Wieder aufnehmen“: Datum, „Laufzeit ab dann“ (nur bei kündbaren Verträgen)
 * und „Preis“, dazu die Knöpfe (bis 900 px in der Leiste des Dialogs). Werte und Fehler hält der
 * Dialog.
 */
@Component({
  selector: 'app-wiederaufnahme-felder',
  imports: [ReactiveFormsModule, Auswahl, ZahlFeld, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './wiederaufnahme-felder.html',
  styleUrl: './wiederaufnahme-felder.scss',
})
export class WiederaufnahmeFelder {
  private readonly format = inject(FormatZustand).aktuell;

  readonly formular = input.required<WiederaufnahmeGruppe>();
  readonly vertrag = input.required<VertragAntwort>();
  readonly fehler = input.required<ReadonlyMap<WiederaufnahmeFeld, string>>();
  readonly sendet = input(false);

  readonly absenden = output();
  readonly abbrechen = output();

  protected readonly formularId = WIEDERAUFNAHME_FORMULAR_ID;
  protected readonly verlaengerungen = VERLAENGERUNGEN;

  protected readonly fruehestens = computed(() =>
    datumText(this.vertrag().berechnet.wiederaufnahme?.fruehestens ?? null, this.format()),
  );
  /** Zeichen der Währung des Vertrags rechts im Feld. */
  protected readonly einheit = computed(() =>
    waehrungZeichen(this.vertrag().waehrung, this.format()),
  );
  /** Der aktuelle Betrag im Format; wer nichts einträgt, behält ihn. */
  protected readonly platzhalter = computed(() =>
    zahlEingabeText(
      this.vertrag().betrag,
      this.format(),
      'betrag',
      betragStellen(this.vertrag().waehrung),
    ),
  );
  protected readonly fristen = computed(() => fristenMit(this.vertrag().kuendigungsfristMonate));

  protected fehlerText(feld: WiederaufnahmeFeld): string | null {
    return this.fehler().get(feld) ?? null;
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und ein fester Hinweis. */
  protected beschreibung(feld: WiederaufnahmeFeld, hinweis = false): string | null {
    const ids = [
      this.fehlerText(feld) ? `wieder-${feld}-fehler` : null,
      hinweis ? `wieder-${feld}-hinweis` : null,
    ];
    return ids.filter(Boolean).join(' ') || null;
  }
}
