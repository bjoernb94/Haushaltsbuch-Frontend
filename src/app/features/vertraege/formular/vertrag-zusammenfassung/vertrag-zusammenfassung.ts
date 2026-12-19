import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { VertragKategorieAntwort, VertragVorschauAntwort } from '../../../../core/api/api';
import { Dezimal } from '../../../../core/dezimal/dezimal';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import {
  Darstellung,
  INFO_RUNDUNG,
  kategorieText,
  kuendigungText,
  PREISAENDERUNG_ART_TEXT,
  ZAHLWEISE_TEXT,
} from '../../vertrag-texte';
import { VertragWerte } from '../vertrag-werte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

export interface Uebersicht {
  name: string;
  /** „Anbieter · Kategorie“ */
  unter: string;
  /** {@code info}: Sätze für den Info-Knopf an der Zeile, ohne keiner. */
  zeilen: { label: string; wert: string; info?: string[] }[];
}

/**
 * Berechnete Werte aus der Vorschau des Backends in der gewählten Währung, die SPA formatiert nur (ADR 0010). Scheitert die
 * Vorschau, sind sie „Noch offen“; der Vertragsbeginn ist eine Eingabe und bleibt stehen.
 * {@code null} trotz ausgefüllter Einmalkosten heißt: noch keine vollständige Zeile.
 */
export function uebersichtAus(
  w: VertragWerte,
  v: VertragVorschauAntwort | null,
  kategorien: VertragKategorieAntwort[],
  d: Darstellung,
): Uebersicht {
  const anbieter = w.anbieter.trim();
  const bezeichnung = w.bezeichnung.trim();
  const kategorie = kategorien.find(({ id }) => id === w.kategorieId);
  // Ohne Währung (nur, solange das Formular nicht vorbelegt ist) gibt es auch keine Vorschau.
  const { text, format } = d;
  const offen = text('vertrag.zusammenfassung.offen');
  const geld = (wert: Dezimal) => (w.waehrung ? geldText(wert, w.waehrung, format) : offen);
  const zahlweise = w.zahlweise ? ` ${text(ZAHLWEISE_TEXT[w.zahlweise])}` : '';

  const proMonat =
    v?.kostenProMonat == null
      ? offen
      : v.eigenerAnteil?.kostenProMonat == null
        ? geld(v.kostenProMonat)
        : text('vertrag.zusammenfassung.mitAnteil', {
            betrag: geld(v.kostenProMonat),
            anteil: geld(v.eigenerAnteil.kostenProMonat),
          });
  const kuendigung = w.nichtKuendbar
    ? text('gemeinsam.kuendigung.nichtKuendbar')
    : v
      ? kuendigungText(v.kuendigung, d)
      : offen;
  const aenderung = v?.naechstePreisaenderung;
  const preis = !v
    ? offen
    : aenderung
      ? `${text('vertrag.preis.abBetrag', { datum: datumText(aenderung.ab, format), betrag: geld(aenderung.betrag) })} (${text(PREISAENDERUNG_ART_TEXT[aenderung.art])})`
      : text('vertrag.details.keineBekannt');
  const einmalkosten =
    v?.einmalkosten != null
      ? geld(v.einmalkosten)
      : w.einmalkosten.length
        ? offen
        : text('vertrag.details.keine');
  return {
    name: bezeichnung || anbieter || text('seite.neuerVertrag'),
    unter:
      [bezeichnung ? anbieter : '', kategorie ? kategorieText(kategorie, text) : '']
        .filter(Boolean)
        .join(' · ') || text('vertrag.zusammenfassung.leer'),
    zeilen: [
      {
        label: text('vertrag.feld.betrag'),
        wert: v?.betrag != null ? geld(v.betrag) + zahlweise : offen,
      },
      // Umgerechnet und damit gerundet, sobald ein Wert dasteht.
      {
        label: text('vertrag.kennzahl.proMonat'),
        wert: proMonat,
        info: v?.kostenProMonat != null ? [text(INFO_RUNDUNG)] : [],
      },
      { label: text('vertrag.feld.beginn'), wert: datumText(w.beginn, format) || offen },
      { label: text('vertrag.feld.kuendigung'), wert: kuendigung },
      { label: text('vertrag.kennzahl.naechstePreisaenderung'), wert: preis },
      { label: text('vertrag.kennzahl.einmalkosten'), wert: einmalkosten },
    ],
  };
}

let letzte = 0;

/**
 * Zusammenfassung neben dem Formular „Neuer Vertrag“; die Werte bereitet
 * {@link uebersichtAus} aus Eingaben und Vorschau des Formulars auf. „Pro Monat“ und
 * der Anteil sind gerundet, das sagt der Info-Knopf an der Zeile.
 */
@Component({
  selector: 'app-vertrag-zusammenfassung',
  imports: [InfoKnopf, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h2 [id]="titelId">{{ 'vertrag.zusammenfassung.titel' | text }}</h2>
    <div class="titel">
      <span class="name">{{ uebersicht().name }}</span>
      <span class="unter">{{ uebersicht().unter }}</span>
    </div>
    <dl>
      @for (zeile of uebersicht().zeilen; track zeile.label) {
        <div>
          <dt>
            {{ zeile.label
            }}<app-info-knopf [beschriftung]="zeile.label" [saetze]="zeile.info ?? []" />
          </dt>
          <dd>{{ zeile.wert }}</dd>
        </div>
      }
    </dl>`,
  styleUrl: './vertrag-zusammenfassung.scss',
  host: { role: 'complementary', '[attr.aria-labelledby]': 'titelId' },
})
export class VertragZusammenfassung {
  readonly uebersicht = input.required<Uebersicht>();

  protected readonly titelId = `zusammenfassung-${++letzte}`;
}
