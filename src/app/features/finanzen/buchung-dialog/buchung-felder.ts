import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Buchungsrichtung, KategorieAntwort, MonatsbuchungAntwort } from '../../../core/api/api';
import { TextPipe } from '../../../core/sprache/text.pipe';
import {
  Auswahlkategorie,
  Kategorieauswahl,
} from '../../../shared/kategorieauswahl/kategorieauswahl';
import { Zahleingabe } from '../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../shared/formular/zahl-feld';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { neueBuchungskategorie } from './buchung-kategorien';
import { BuchungAnzeige } from './buchung-texte';
import { BuchungFeld, buchungFeldId, BuchungModus } from './buchung-werte';

/** Die Felder des Dialogs, leer; {@code getRawValue()} ergibt {@code BuchungWerte}. */
export function buchungGruppe(fb: NonNullableFormBuilder) {
  return fb.group({
    richtung: fb.control<Buchungsrichtung>('AUSGABE'),
    betrag: fb.control<Zahleingabe>(null),
    datum: '',
    name: '',
    verwendungszweck: '',
    kontostandDavor: fb.control<Zahleingabe>(null),
    kategorieId: '',
  });
}

export type BuchungGruppe = ReturnType<typeof buchungGruppe>;

/**
 * Formular des Dialogs „Buchung erfassen“ bzw. „Buchung bearbeiten“: von Hand Art, Betrag, Datum,
 * Name, Verwendungszweck, Kategorie und bei der ersten Buchung der Kontostand davor, aus einem Auszug nur Name und
 * Kategorie mit den übrigen Angaben; dazu die Knöpfe (bis 900 px in der Leiste des Dialogs). Die Kategorie ist
 * freiwillig (AN-21), die Gruppe der Richtung steht vorn, eine neue hat deren Art. Werte, Texte und Fehler hält der
 * Dialog.
 */
@Component({
  selector: 'app-buchung-felder',
  imports: [
    HinweisBox,
    Kategorieauswahl,
    NgTemplateOutlet,
    ReactiveFormsModule,
    TextPipe,
    ZahlFeld,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './buchung-felder.html',
  styleUrl: './buchung-felder.scss',
})
export class BuchungFelder {
  readonly formular = input.required<BuchungGruppe>();
  readonly modus = input.required<BuchungModus>();
  readonly buchung = input<MonatsbuchungAntwort | null>(null);
  /** Erste Buchung: mit dem Kontostand davor (BE-6). */
  readonly erste = input(false);
  readonly waehrung = input.required<string>();
  readonly anzeige = input.required<BuchungAnzeige>();
  readonly fehler = input.required<ReadonlyMap<BuchungFeld, string>>();
  /** „Bitte prüfe die markierten Felder.“ über den Feldern. */
  readonly hinweis = input<string | null>(null);
  readonly sendet = input(false);
  /** Während Löschvorschau und Löschen. */
  readonly gesperrt = input(false);
  /** Was die Kategorieauswahl zeigt, und der ganze Katalog (Farbvorschlag, doppelte Namen). */
  readonly kategorien = input.required<readonly Auswahlkategorie[]>();
  readonly katalog = input.required<readonly Auswahlkategorie[]>();
  /** Die gewählte Kategorie, leer: ohne. */
  readonly kategorieId = input.required<string>();
  /** Die Richtung der Buchung, wie sie gerade im Formular bzw. im Auszug steht. */
  readonly richtung = input.required<Buchungsrichtung>();

  readonly absenden = output();
  readonly abbrechen = output();
  readonly kategorieAngelegt = output<KategorieAntwort>();

  protected readonly neueKategorie = computed(() => neueBuchungskategorie(this.richtung()));

  protected kategorieWaehlen(id: string): void {
    this.formular().controls.kategorieId.setValue(id);
  }

  protected id(feld: BuchungFeld): string {
    return buchungFeldId(feld);
  }

  protected fehlerText(feld: BuchungFeld): string | null {
    return this.fehler().get(feld) ?? null;
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und ein Hinweis, wenn er zu sehen ist. */
  protected beschreibung(feld: BuchungFeld, hinweis = false): string | null {
    const ids = [
      this.fehlerText(feld) ? `${this.id(feld)}-fehler` : null,
      hinweis ? `${this.id(feld)}-hinweis` : null,
    ];
    return ids.filter(Boolean).join(' ') || null;
  }
}
