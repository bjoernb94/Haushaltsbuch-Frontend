import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { problemCode } from '../../../core/fehler/problem';
import { istNegativ } from '../../../core/dezimal/dezimal';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Chip } from '../../../shared/chip/chip';
import { anzahlText } from '../../../shared/format/anzahl';
import { BetragPipe, geldMitVorzeichenText } from '../../../shared/format/betrag.pipe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { InfoTitel } from '../../../shared/info-knopf/info-titel';
import { Kachel } from '../../../shared/kachel/kachel';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../bankkonto.service';
import { KONTO_NEU, kontoPfad } from '../finanzen-pfade';
import { kennzahlenInfo, veraenderungTitel } from '../uebersicht/kennzahlen-texte';

/**
 * Kachel „Finanzübersicht“: Gesamtsaldo und Veränderung im Monat mit denselben Info-Sätzen wie in der Finanzübersicht
 * (ST-1), darunter die höchstens vier Konten aus {@code startseite} in der Reihenfolge des Backends (ST-2), je mit
 * Kontostand in seiner Währung und dem Hinweis auf einen alten Auszug (FÜ-7). Ein Klick auf ein Konto öffnet es, „Alle
 * Konten“ die Finanzübersicht (ST-3); ohne Konten der Leerzustand mit „Erstes Konto anlegen“ (ST-4). Lädt beim Öffnen
 * der Seite, Laden und Fehler wie in der Kachel der Verträge.
 */
@Component({
  selector: 'app-finanz-kachel',
  imports: [RouterLink, Kachel, Chip, HinweisBox, InfoTitel, BetragPipe, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finanz-kachel.html',
  styleUrl: './finanz-kachel.scss',
})
export class FinanzKachel {
  private readonly bankkonten = inject(BankkontoService);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

  private readonly ladung = rxResource({ stream: () => this.bankkonten.uebersicht() });
  protected readonly uebersicht = geladen(this.ladung);
  protected readonly fehler = ladefehler(this.ladung);
  /** Komponente inzwischen abbestellt: keine Fehlermeldung, die Kachel verschwindet (ST-5). */
  protected readonly keinZugriff = computed(
    () => problemCode(this.ladung.error()) === 'KEIN_ZUGRIFF',
  );
  /** {@code startseite} enthält auch Konten ohne Buchungen: leer heißt ohne Konten. */
  protected readonly mitKonten = computed(() => !!this.uebersicht()?.startseite.length);

  protected readonly kennzahlen = computed(() => {
    const u = this.uebersicht();
    if (!u) {
      return null;
    }
    const format = this.format();
    const umgebung = {
      text: this.sprache.text.bind(this.sprache),
      format,
      sprache: this.sprache.aktuell(),
      // Der Kurs-Satz nennt die Währung des Haushalts; umgerechnet wird nur mit Buchungen, dann steht sie an der Summe.
      waehrung: u.gesamtsaldo?.waehrung ?? '',
    };
    const veraenderung = u.veraenderung;
    return {
      info: kennzahlenInfo(u, umgebung),
      veraenderungTitel: veraenderungTitel(u, umgebung),
      veraenderung:
        veraenderung && geldMitVorzeichenText(veraenderung.wert, veraenderung.waehrung, format),
    };
  });

  protected readonly konten = computed(() =>
    (this.uebersicht()?.startseite ?? []).map((konto) => {
      const tage = konto.tageOhneNeuenAuszug;
      return {
        ...konto,
        pfad: kontoPfad(konto.id),
        negativ: !!konto.kontostand && istNegativ(konto.kontostand.wert),
        // FÜ-7: Die Grenze je Kontotyp prüft das Backend, die SPA zeigt nur die Tage.
        alterAuszug: tage
          ? this.sprache.text('finanzen.konto.alterAuszug', {
              anzahl: tage,
              zahl: anzahlText(tage, this.format()),
            })
          : null,
      };
    }),
  );

  protected readonly negativ = istNegativ;
  protected readonly neu = KONTO_NEU;

  protected laden(): void {
    this.ladung.reload();
  }
}
