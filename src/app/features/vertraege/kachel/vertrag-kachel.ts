import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { problemCode } from '../../../core/fehler/problem';
import { Chip } from '../../../shared/chip/chip';
import { BetragPipe } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { InfoTitel } from '../../../shared/info-knopf/info-titel';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import {
  aktuelleDarstellung,
  fristChip,
  INFO_NUR_ANTEIL,
  INFO_OHNE_NICHT_BEGONNENE,
  INFO_RUNDUNG,
  infoUmrechnung,
  jetztKuendigenText,
  vertragName,
  ZAHLWEISE_EINHEIT,
} from '../vertrag-texte';
import { VertragService } from '../vertrag.service';
import { Kachel } from '../../../shared/kachel/kachel';
import { TextPipe } from '../../../core/sprache/text.pipe';

/** Kachel „Verträge“ mit Kennzahlen und nächsten Fristen; lädt beim Öffnen der Seite. */
@Component({
  selector: 'app-vertrag-kachel',
  imports: [RouterLink, Kachel, Chip, HinweisBox, BetragPipe, InfoTitel, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-kachel.html',
  styleUrl: './vertrag-kachel.scss',
})
export class VertragKachel {
  private readonly darstellung = aktuelleDarstellung();
  private readonly vertraege = inject(VertragService);

  private readonly ladung = rxResource({ stream: () => this.vertraege.uebersicht() });
  protected readonly uebersicht = geladen(this.ladung);
  protected readonly fehler = ladefehler(this.ladung);
  /** Komponente inzwischen abbestellt: keine Fehlermeldung, die Kachel verschwindet. */
  protected readonly keinZugriff = computed(
    () => problemCode(this.ladung.error()) === 'KEIN_ZUGRIFF',
  );

  /** Hinweise zu „Kosten pro Monat“, nur die zutreffenden; gerundet ist der Wert immer. */
  protected readonly infoKosten = computed(() => {
    const daten = this.uebersicht();
    const { text } = this.darstellung();
    return [
      ...infoUmrechnung(daten, 'monat', this.darstellung()),
      ...(daten?.hatAnteile ? [text(INFO_NUR_ANTEIL)] : []),
      ...(daten?.hatNichtBegonnene ? [text(INFO_OHNE_NICHT_BEGONNENE)] : []),
      text(INFO_RUNDUNG),
    ];
  });

  protected readonly fristen = computed(() =>
    (this.uebersicht()?.naechsteKuendigungsfristen ?? []).map((frist) => ({
      ...frist,
      name: vertragName(frist),
      einheit: ZAHLWEISE_EINHEIT[frist.zahlweise],
      // Wie in Liste und Details (DS-01); nicht dringend kurz „bis …“, damit es schmal in die Zeile passt.
      termin: frist.dringend
        ? jetztKuendigenText(frist.kuendigenBis, this.darstellung())
        : this.darstellung().text('vertrag.details.bis', {
            datum: datumText(frist.kuendigenBis, this.darstellung().format),
          }),
      ...fristChip(frist.dringend),
    })),
  );

  protected laden(): void {
    this.ladung.reload();
  }
}
