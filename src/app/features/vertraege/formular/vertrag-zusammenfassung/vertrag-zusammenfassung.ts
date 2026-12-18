import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { VertragKategorieAntwort, VertragVorschauAntwort } from '../../../../core/api/api';
import { Dezimal } from '../../../../core/dezimal/dezimal';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import {
  INFO_RUNDUNG,
  kategorieText,
  kuendigungText,
  PREISAENDERUNG_ART_TEXT,
  ZAHLWEISE_TEXT,
} from '../../vertrag-texte';
import { VertragWerte } from '../vertrag-werte';

export interface Uebersicht {
  name: string;
  /** „Anbieter · Kategorie“ */
  unter: string;
  /** {@code info}: Sätze für den Info-Knopf an der Zeile, ohne keiner. */
  zeilen: { label: string; wert: string; info?: string[] }[];
}

const NOCH_OFFEN = 'Noch offen';

/**
 * Berechnete Werte aus der Vorschau des Backends in der gewählten Währung, die SPA formatiert nur (ADR 0010). Scheitert die
 * Vorschau, sind sie „Noch offen“; der Vertragsbeginn ist eine Eingabe und bleibt stehen.
 * {@code null} trotz ausgefüllter Einmalkosten heißt: noch keine vollständige Zeile.
 */
export function uebersichtAus(
  w: VertragWerte,
  v: VertragVorschauAntwort | null,
  kategorien: VertragKategorieAntwort[],
  format: string,
): Uebersicht {
  const anbieter = w.anbieter.trim();
  const bezeichnung = w.bezeichnung.trim();
  const kategorie = kategorien.find(({ id }) => id === w.kategorieId);
  // Ohne Währung (nur, solange das Formular nicht vorbelegt ist) gibt es auch keine Vorschau.
  const text = (wert: Dezimal) => (w.waehrung ? geldText(wert, w.waehrung, format) : NOCH_OFFEN);
  const zahlweise = w.zahlweise ? ` ${ZAHLWEISE_TEXT[w.zahlweise]}` : '';

  const proMonat =
    v?.kostenProMonat != null
      ? text(v.kostenProMonat) +
        (v.eigenerAnteil?.kostenProMonat != null
          ? `, dein Anteil ${text(v.eigenerAnteil.kostenProMonat)}`
          : '')
      : NOCH_OFFEN;
  const kuendigung = w.nichtKuendbar
    ? 'Nicht kündbar'
    : v
      ? kuendigungText(v.kuendigung, format)
      : NOCH_OFFEN;
  const aenderung = v?.naechstePreisaenderung;
  const preis = !v
    ? NOCH_OFFEN
    : aenderung
      ? `ab ${datumText(aenderung.ab, format)}: ${text(aenderung.betrag)} (${PREISAENDERUNG_ART_TEXT[aenderung.art]})`
      : 'Keine bekannt';
  const einmalkosten =
    v?.einmalkosten != null ? text(v.einmalkosten) : w.einmalkosten.length ? NOCH_OFFEN : 'Keine';
  return {
    name: bezeichnung || anbieter || 'Neuer Vertrag',
    unter:
      [bezeichnung ? anbieter : '', kategorie ? kategorieText(kategorie) : '']
        .filter(Boolean)
        .join(' · ') || 'Noch keine Angaben',
    zeilen: [
      { label: 'Betrag', wert: v?.betrag != null ? text(v.betrag) + zahlweise : NOCH_OFFEN },
      // Umgerechnet und damit gerundet, sobald ein Wert dasteht.
      { label: 'Pro Monat', wert: proMonat, info: v?.kostenProMonat != null ? [INFO_RUNDUNG] : [] },
      { label: 'Vertragsbeginn', wert: datumText(w.beginn, format) || NOCH_OFFEN },
      { label: 'Kündigung', wert: kuendigung },
      { label: 'Nächste Preisänderung', wert: preis },
      { label: 'Einmalkosten', wert: einmalkosten },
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
  imports: [InfoKnopf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h2 [id]="titelId">Zusammenfassung</h2>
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
