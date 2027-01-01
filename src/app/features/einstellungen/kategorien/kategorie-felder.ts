import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Kategorieart, Kategoriefarbe } from '../../../core/api/api';
import { KATEGORIEARTEN } from '../../../core/kategorien/kategorie-texte';
import { Schluessel } from '../../../core/sprache/schluessel';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Farbwahl } from '../../../shared/farbwahl/farbwahl';
import { Auswahl } from '../../../shared/formular/auswahl';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { formularAnzeige } from './kategorie-dialog-texte';
import { KategorieFeld, kategorieFeldId } from './kategorie-formular';
import { KategorieSichtbar } from './kategorie-sichtbar';
import { KategorieVerwendung } from './kategorie-verwendung';
import { KategorieWerte } from './kategorie-werte';

export function kategorieGruppe(fb: NonNullableFormBuilder) {
  return fb.group({
    name: '',
    art: fb.control<Kategorieart>('AUSGABE'),
    fuerBuchungen: false,
    fuerVertraege: false,
    farbe: fb.control<Kategoriefarbe>('GRAU'),
    ausgeblendet: false,
  });
}

export type KategorieGruppe = ReturnType<typeof kategorieGruppe>;
export type KategorieAnzeige = ReturnType<typeof formularAnzeige>;

/**
 * Formular „Neue Kategorie“ bzw. „Kategorie bearbeiten“: Name, Art, „Verwenden für“, Farbe und beim Bearbeiten „In
 * Auswahlen anzeigen“ (gilt wie alles andere erst mit Speichern), dazu „Abbrechen“ und
 * Speichern (bis 900 px in der Leiste des Dialogs). Werte, Texte und Fehler hält der Dialog; eigene Komponente, damit
 * die Stile je Komponente im Budget bleiben.
 */
@Component({
  selector: 'app-kategorie-felder',
  imports: [
    Auswahl,
    Farbwahl,
    HinweisBox,
    KategorieSichtbar,
    KategorieVerwendung,
    ReactiveFormsModule,
    TextPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-felder.html',
  styleUrl: './kategorie-felder.scss',
})
export class KategorieFelder {
  readonly formular = input.required<KategorieGruppe>();
  readonly modus = input.required<'neu' | 'bearbeiten'>();
  readonly anzeige = input.required<KategorieAnzeige>();
  readonly fehler = input.required<ReadonlyMap<KategorieFeld, string>>();
  readonly hinweis = input<string | null>(null);
  readonly werte = input.required<KategorieWerte>();
  readonly sendet = input(false);
  /** Solange gespeichert, aus- oder eingeblendet oder gelöscht wird. */
  readonly gesperrt = input(false);

  readonly absenden = output();
  readonly abbrechen = output();
  readonly farbe = output<Kategoriefarbe>();

  protected readonly arten = KATEGORIEARTEN.map((wert) => ({
    wert,
    text: `gemeinsam.kategorieart.${wert}` satisfies Schluessel,
  }));

  protected id(feld: KategorieFeld): string {
    return kategorieFeldId(feld);
  }
}
