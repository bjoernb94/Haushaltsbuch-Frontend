import { computed, inject, Signal } from '@angular/core';
import {
  BankkontoDetailsAntwort,
  BuchungLoeschvorschauAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import {
  betragText,
  geldMitVorzeichenText,
  waehrungZeichen,
} from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { beispielBetrag, BuchungModus, zeitraumMitAuszug } from './buchung-werte';

/** Eine Zeile der Angaben einer Buchung aus einem Auszug: Beschriftung und Wert. */
export interface Angabe {
  name: string;
  wert: string;
}

/** IBAN in Vierergruppen, wie sie auf Karten und Auszügen steht: „DE89 3704 0044 0532 0130 00“. */
export function ibanText(iban: string): string {
  return iban.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Was sich bei einer Buchung aus einem Auszug nicht ändern lässt (BU-4, BU-5): Betrag mit Vorzeichen, Datum, Name laut
 * Bank und, wenn es sie gibt, Verwendungszweck und die Angaben der Bank (#425).
 */
export function buchungAngaben(
  buchung: MonatsbuchungAntwort,
  waehrung: string,
  format: string,
  text: TextFunktion,
): Angabe[] {
  const angaben: Angabe[] = [
    {
      name: text('finanzen.buchung.betrag'),
      wert: geldMitVorzeichenText(buchung.betragMitVorzeichen, waehrung, format),
    },
    { name: text('finanzen.buchung.datum'), wert: datumText(buchung.datum, format) },
  ];
  if (buchung.nameLautBank) {
    angaben.push({ name: text('finanzen.buchung.nameLautBank'), wert: buchung.nameLautBank });
  }
  if (buchung.verwendungszweck) {
    angaben.push({
      name: text('finanzen.buchung.verwendungszweck'),
      wert: buchung.verwendungszweck,
    });
  }
  const bank = [
    ['finanzen.buchung.buchungstext', buchung.buchungstext],
    ['finanzen.buchung.mandat', buchung.mandat],
    ['finanzen.buchung.referenz', buchung.referenz],
    ['finanzen.buchung.gegenIban', buchung.gegenIban && ibanText(buchung.gegenIban)],
  ] as const;
  for (const [schluessel, wert] of bank) {
    if (wert) {
      angaben.push({ name: text(schluessel), wert });
    }
  }
  return angaben;
}

/**
 * Text der Rückfrage beim Löschen (BU-3) mit den Beträgen vom Backend: „Dein Kontostand ändert sich dadurch von
 * −124,80 € auf −82,80 €. …“; war es die letzte Buchung, hat das Konto danach keinen Kontostand.
 */
export function buchungLoeschText(
  { kontostandVorher, kontostandNachher }: BuchungLoeschvorschauAntwort,
  format: string,
  text: TextFunktion,
): string {
  return kontostandNachher
    ? text('finanzen.buchung.loeschenFolge', {
        vorher: betragText(kontostandVorher, format),
        nachher: betragText(kontostandNachher, format),
      })
    : text('finanzen.buchung.loeschenLetzte');
}

/** Was {@link buchungAnzeige} vom Dialog braucht. */
export interface AnzeigeQuelle {
  konto: Signal<BankkontoDetailsAntwort | null>;
  waehrung: Signal<string>;
  modus: Signal<BuchungModus | null>;
  buchung: Signal<MonatsbuchungAntwort | null>;
  datum: Signal<string>;
}

/**
 * Die Texte des Dialogs als Signale, in Sprache und Format des Nutzers: Titel, Einheit und Beispiele in den
 * Betragsfeldern, Hinweis BE-5 und die Angaben einer Buchung aus einem Auszug. Im
 * Injektionskontext aufrufen.
 */
export function buchungAnzeige(q: AnzeigeQuelle) {
  const format = inject(FormatZustand).aktuell;
  const sprache = inject(SpracheZustand);
  const text: TextFunktion = (schluessel, platzhalter) => sprache.text(schluessel, platzhalter);
  const beispiel = (art: 'betrag' | 'kontostand') =>
    computed(() =>
      text('gemeinsam.zahl.beispiel', { beispiel: beispielBetrag(art, format(), q.waehrung()) }),
    );
  return {
    titel: computed(() => TITEL[q.modus() ?? 'neu']),
    einheit: computed(() => waehrungZeichen(q.waehrung(), format())),
    betragPlatzhalter: beispiel('betrag'),
    kontostandPlatzhalter: beispiel('kontostand'),
    /** Hinweis BE-5: Das Datum liegt in einem Zeitraum mit Auszug; speichern geht trotzdem. */
    imAuszug: computed(() => {
      const konto = q.konto();
      const zeitraum = konto && zeitraumMitAuszug(q.datum(), konto.abgedeckteZeitraeume);
      return zeitraum
        ? text(
            q.modus() === 'hand'
              ? 'finanzen.buchung.imAuszugLoeschen'
              : 'finanzen.buchung.imAuszug',
            { datum: datumText(konto.stand ?? zeitraum.bis, format()) },
          )
        : null;
    }),
    /** Bei einer Buchung aus einem Auszug: was sich nicht ändern lässt (BU-4, BU-5). */
    angaben: computed(() => {
      const buchung = q.buchung();
      return buchung && q.modus() === 'auszug'
        ? buchungAngaben(buchung, q.waehrung(), format(), text)
        : [];
    }),
  };
}

export type BuchungAnzeige = ReturnType<typeof buchungAnzeige>;

const TITEL = {
  neu: 'finanzen.buchung.erfassen',
  hand: 'finanzen.buchung.bearbeiten',
  auszug: 'finanzen.buchung.bearbeiten',
} as const satisfies Record<BuchungModus, string>;
