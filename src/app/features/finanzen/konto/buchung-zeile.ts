import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Buchungskennzeichen, MonatsbuchungAntwort } from '../../../core/api/api';
import { kategoriefarbeToken, kategorieName } from '../../../core/kategorien/kategorie-texte';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { Schluessel } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Chip, ChipTon } from '../../../shared/chip/chip';
import { geldMitVorzeichenText, geldText } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { monatAus, monatText } from '../../../shared/format/monat';
import { InfoKnopf } from '../../../shared/info-knopf/info-knopf';
import { MenueEintrag, Zeilenmenue } from '../../../shared/zeilenmenue/zeilenmenue';
import { modusVon } from '../buchung-dialog/buchung-werte';
import { berechnungInfo } from './konto-info-texte';

/** Label je Kennzeichen (KO-4): „noch nicht im Auszug“ gelb, berechnete blau, von Hand neutral. */
const KENNZEICHEN: Readonly<Record<Buchungskennzeichen, { text: Schluessel; ton: ChipTon }>> = {
  VON_HAND_ERFASST: { text: 'gemeinsam.buchungskennzeichen.VON_HAND_ERFASST', ton: 'neutral' },
  NOCH_NICHT_IM_AUSZUG: {
    text: 'gemeinsam.buchungskennzeichen.NOCH_NICHT_IM_AUSZUG',
    ton: 'warnung',
  },
  AUTOMATISCH_BERECHNET: {
    text: 'gemeinsam.buchungskennzeichen.AUTOMATISCH_BERECHNET',
    ton: 'info',
  },
};

/**
 * Eine Buchung in der Karte ihres Monats (KO-3, KO-4): Name, darunter Datum und Verwendungszweck, das Label nach
 * {@code kennzeichen}, rechts der Betrag mit Vorzeichen, Einnahmen grün, Ausgaben rot. Anfangsbestand und Ausgleich
 * benennt die SPA selbst; ihr Betrag steht ohne diese Farben, der Anfangsbestand ohne „+“, und das Label hat einen
 * Info-Knopf mit den Werten aus {@code berechnung}. Die Zeile selbst reagiert nicht auf Klicks (BU-1): Mit
 * {@link mitStift} steht rechts bis 900 px ein Stift, der {@link bearbeiten} meldet; ab 901 px statt dessen „…“ mit
 * dem Kontextmenü, auch per Rechtsklick: „Bearbeiten“ und bei löschbaren Buchungen „Löschen“
 * ({@link loeschen}). Bei Anfangsbestand und Ausgleich hält ein leerer Platz die Beträge an einer Kante (BU-6).
 * Hat die Buchung eine Kategorie, steht sie nur als Anzeige mit Punkt und Name hinter dem Datum, bis 900 px in einer
 * eigenen Zeile darunter (AN-10); ohne steht dort nichts. Geändert wird sie im Dialog.
 */
@Component({
  selector: 'app-buchung-zeile',
  imports: [Chip, InfoKnopf, MenueEintrag, TextPipe, Zeilenmenue],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './buchung-zeile.html',
  styleUrl: './buchung-zeile.scss',
  host: { '(contextmenu)': 'kontextmenue($event)' },
})
export class BuchungZeile {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

  readonly buchung = input.required<MonatsbuchungAntwort>();
  readonly waehrung = input.required<string>();
  /** Das Konto ist bearbeitbar: Stift an jeder Buchung, die sich ändern lässt. */
  readonly mitStift = input(false);

  readonly bearbeiten = output();
  readonly loeschen = output();

  private readonly menue = viewChild<Zeilenmenue>('menue');

  /** Von Hand ganz, aus einem Auszug nur der Name, berechnete gar nicht ({@code null}). */
  protected readonly modus = computed(() => modusVon(this.buchung()));

  /** Name des Stifts für Screenreader, mit Name und Datum: „Bearbeiten: Konzertkarten vom 20.12.2026“. */
  protected readonly stiftLabel = computed(() =>
    this.sprache.text('finanzen.kontoseite.stift.bearbeitenLabel', {
      name: this.name(),
      datum: datumText(this.buchung().datum, this.format()),
    }),
  );

  /** „Aktionen für Konzertkarten vom 20.12.2026“: „…“ und das Menü. */
  protected readonly menueLabel = computed(() =>
    this.sprache.text('finanzen.kontoseite.stift.menueLabel', {
      name: this.name(),
      datum: datumText(this.buchung().datum, this.format()),
    }),
  );

  /** Rechtsklick auf die Zeile wie „…“ (nur ab 901 px, sonst das Menü des Browsers). */
  protected kontextmenue(event: MouseEvent): void {
    this.menue()?.kontextmenue(event);
  }

  protected readonly name = computed(() => {
    const b = this.buchung();
    switch (b.herkunft) {
      case 'ANFANGSBESTAND':
        return this.sprache.text('finanzen.kontoseite.anfangsbestand');
      case 'AUSGLEICH':
        return this.sprache.text('finanzen.kontoseite.ausgleich', {
          monat: monatText(monatAus(b.datum), this.sprache.aktuell()),
        });
      default:
        return b.name ?? '';
    }
  });

  protected readonly datum = computed(() => datumText(this.buchung().datum, this.format()));

  /** „ · Verwendungszweck“ hinter Datum bzw. Kategorie; leer ohne. */
  protected readonly zweckAnhang = computed(() => {
    const zweck = this.buchung().verwendungszweck;
    return zweck ? this.sprache.text('finanzen.kontoseite.zweckAnhang', { zweck }) : '';
  });

  /** Punkt und Name der Kategorie; Anfangsbestand und Ausgleich haben nie eine. */
  protected readonly kategorie = computed(() => {
    const kategorie = this.buchung().kategorie;
    return kategorie
      ? {
          name: kategorieName(kategorie, this.sprache.text.bind(this.sprache)),
          punkt: kategoriefarbeToken(kategorie.farbe),
        }
      : null;
  });

  protected readonly label = computed(() => {
    const kennzeichen = this.buchung().kennzeichen;
    return kennzeichen ? KENNZEICHEN[kennzeichen] : null;
  });

  /** Ohne Richtung (Anfangsbestand, Ausgleich) weder Ein- noch Ausgabe. */
  protected readonly richtung = computed(() => this.buchung().richtung);

  protected readonly betrag = computed(() => {
    const b = this.buchung();
    return b.herkunft === 'ANFANGSBESTAND'
      ? geldText(b.betragMitVorzeichen, this.waehrung(), this.format())
      : geldMitVorzeichenText(b.betragMitVorzeichen, this.waehrung(), this.format());
  });

  /** Sätze des Info-Knopfs am Label „automatisch berechnet“ (BU-6), je Grund der Berechnung. */
  protected readonly info = computed<readonly string[]>(() =>
    berechnungInfo(this.buchung(), {
      text: this.sprache.text.bind(this.sprache),
      format: this.format(),
      sprache: this.sprache.aktuell(),
      waehrung: this.waehrung(),
    }),
  );
}
