import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Buchungsrichtung, MonatsbuchungAntwort } from '../../../core/api/api';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Zahleingabe } from '../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../shared/formular/zahl-feld';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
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
  });
}

export type BuchungGruppe = ReturnType<typeof buchungGruppe>;

/**
 * Formular des Dialogs „Buchung erfassen“ bzw. „Buchung bearbeiten“ und „Name ändern“: von Hand Art, Betrag, Datum,
 * Name, Verwendungszweck und bei der ersten Buchung der Kontostand davor, aus einem Auszug nur der Name mit den übrigen
 * Angaben; dazu die Knöpfe (bis 900 px in der Leiste des Dialogs). Werte, Texte und Fehler hält der Dialog.
 */
@Component({
  selector: 'app-buchung-felder',
  imports: [HinweisBox, ReactiveFormsModule, TextPipe, ZahlFeld],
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

  readonly absenden = output();
  readonly abbrechen = output();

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
