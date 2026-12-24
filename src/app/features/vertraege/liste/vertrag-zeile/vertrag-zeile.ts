import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { VertragAntwort } from '../../../../core/api/api';
import { dezimalVergleichen } from '../../../../core/dezimal/dezimal';
import { BetragPipe, geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Chip } from '../../../../shared/chip/chip';
import { MenueEintrag, Zeilenmenue } from '../../../../shared/zeilenmenue/zeilenmenue';
import { VertragChip, VertragChips } from '../vertrag-chips/vertrag-chips';
import {
  aktuelleDarstellung,
  kategorieText,
  kuendigungAnzeige,
  laufzeitZeile,
  PREISAENDERUNG_ART_TEXT,
  prozentText,
  vertragName,
  vorbei,
  ZAHLWEISE_EINHEIT,
  ZAHLWEISE_TEXT,
} from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/**
 * Eine Zeile der Vertragsliste; Werte kommen vom Backend. Ein Klick auf die Zeile öffnet die Details.
 * Am Desktop gibt es dazu ein Kontextmenü über „…“ oder Rechtsklick ({@link Zeilenmenue}).
 */
@Component({
  selector: 'app-vertrag-zeile',
  imports: [BetragPipe, Chip, MenueEintrag, VertragChips, TextPipe, Zeilenmenue],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-zeile.html',
  styleUrl: './vertrag-zeile.scss',
})
export class VertragZeile {
  private readonly darstellung = aktuelleDarstellung();

  readonly vertrag = input.required<VertragAntwort>();
  /** Die Details dieses Vertrags sind offen. */
  readonly offen = input(false);
  /** Die Anfrage zum Löschen läuft. */
  readonly loescht = input(false);

  readonly details = output();
  readonly bearbeiten = output();
  readonly wiederaufnehmen = output();
  readonly loeschen = output();

  protected readonly name = computed(() => vertragName(this.vertrag()));
  protected readonly beendet = computed(() => vorbei(this.vertrag().berechnet));
  protected readonly wiederaufnehmbar = computed(() => !!this.vertrag().berechnet.wiederaufnahme);
  protected readonly kuendigung = computed(() =>
    kuendigungAnzeige(this.vertrag().berechnet.kuendigung, this.darstellung()),
  );

  protected readonly meta = computed(() => {
    const v = this.vertrag();
    const { text } = this.darstellung();
    return [
      v.bezeichnung ? v.anbieter : '',
      kategorieText(v.kategorie, text),
      v.vertragsnummer ? text('vertrag.liste.nummer', { nummer: v.vertragsnummer }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  /** „jährlich · 48,90 €/Monat“; bei monatlicher Zahlung ohne Umrechnung. */
  protected readonly zahlweise = computed(() => {
    const { zahlweise, berechnet, waehrung } = this.vertrag();
    const { text, format } = this.darstellung();
    const name = text(ZAHLWEISE_TEXT[zahlweise]);
    return zahlweise === 'MONATLICH'
      ? name
      : `${name} · ${geldText(berechnet.kostenProMonat, waehrung, format)}/${text(ZAHLWEISE_EINHEIT.MONATLICH)}`;
  });

  protected readonly laufzeit = computed(() => laufzeitZeile(this.vertrag(), this.darstellung()));

  /**
   * „Preis ↑ ab 01.01.2027“ (der Pfeil vergleicht nur die beiden Beträge des Backends) und bei
   * geteilten Verträgen „Anteil 50 %“, wie das Backend nur unter 100 %.
   */
  protected readonly chips = computed(() => {
    const { betrag, anteilProzent, berechnet } = this.vertrag();
    const { text, format } = this.darstellung();
    const chips: VertragChip[] = [];
    const aenderung = berechnet.naechstePreisaenderung;
    if (aenderung) {
      const preis = text(
        dezimalVergleichen(aenderung.betrag, betrag) < 0
          ? 'vertrag.liste.preisSinkt'
          : 'vertrag.liste.preisSteigt',
        { datum: datumText(aenderung.ab, format) },
      );
      const prognose =
        aenderung.art === 'PROGNOSE' ? ` (${text(PREISAENDERUNG_ART_TEXT.PROGNOSE)})` : '';
      chips.push({
        text: preis + prognose,
        ton: 'warnung',
      });
    }
    if (berechnet.eigenerAnteil && anteilProzent !== null) {
      chips.push({
        text: text('vertrag.liste.anteil', { prozent: prozentText(anteilProzent, format) }),
        ton: 'info',
      });
    }
    return chips;
  });
}
