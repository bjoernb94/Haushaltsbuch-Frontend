import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { BankMitBankkontenAntwort, FinanzuebersichtAntwort, Waehrung } from '../../../core/api/api';
import { istNegativ } from '../../../core/dezimal/dezimal';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { BetragPipe, geldMitVorzeichenText } from '../../../shared/format/betrag.pipe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { InfoTitel } from '../../../shared/info-knopf/info-titel';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../bankkonto.service';
import { importierenZiel, KONTO_NEU } from '../finanzen-pfade';
import { kennzahlenInfo, veraenderungTitel } from './kennzahlen-texte';
import { KontoZeile } from './konto-zeile/konto-zeile';

interface Daten {
  banken: BankMitBankkontenAntwort[];
  uebersicht: FinanzuebersichtAntwort;
  /** Die Währung des Haushalts, für den Kurs-Satz und die Zeilen in anderer Währung. */
  waehrung: Waehrung;
}

/**
 * Finanzübersicht: oben die vier Kennzahlen mit Info-Knöpfen (FÜ-3, FÜ-13), darunter je Bank eine Karte mit ihren
 * Konten, in der Reihenfolge des Backends (FÜ-1), ab zwei Konten mit Buchungen mit Zwischensumme (FÜ-4). Lädt Konten,
 * Kennzahlen und die Währung des Haushalts beim Öffnen; im Kopf „Konto anlegen“, bis 900 px als „+“, daneben mit
 * Konten „Importieren“ (IM-1). Ohne Konten der Leerzustand mit „Erstes Konto anlegen“, ohne Kennzahlen (FÜ-10).
 */
@Component({
  selector: 'app-finanzen-seite',
  imports: [RouterLink, HinweisBox, InfoTitel, KontoZeile, TextPipe, BetragPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finanzen-seite.html',
  styleUrl: './finanzen-seite.scss',
})
export class FinanzenSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly haushalt = inject(HaushaltService);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly router = inject(Router);

  /** Jedes {@link laden} zählt hoch und bricht ein laufendes Laden ab ({@code reload()} täte währenddessen nichts). */
  private readonly stand = signal(0);
  private readonly ladung = rxResource({
    params: () => this.stand(),
    stream: () =>
      forkJoin({
        banken: this.bankkonten.auflisten(),
        uebersicht: this.bankkonten.uebersicht(),
        waehrung: this.haushalt.lesen().pipe(map(({ waehrung }) => waehrung)),
      }),
  });
  /** Bleibt beim Neuladen stehen. */
  readonly daten = geladen<Daten>(this.ladung);
  readonly fehler = ladefehler(this.ladung);
  readonly banken = computed(() => this.daten()?.banken);

  /** Info-Sätze, Titel der Veränderung und ihr Wert, nur mit geladenen Daten gelesen. */
  protected readonly kennzahlen = computed(() => {
    const daten = this.daten();
    if (!daten) {
      return null;
    }
    const { uebersicht, waehrung } = daten;
    const format = this.format();
    const umgebung = {
      text: this.sprache.text.bind(this.sprache),
      format,
      sprache: this.sprache.aktuell(),
      waehrung,
    };
    const betrag = uebersicht.veraenderung;
    return {
      info: kennzahlenInfo(uebersicht, umgebung),
      veraenderungTitel: veraenderungTitel(uebersicht, umgebung),
      // Mit Vorzeichen wie die Monatssummen im Konto („+412,30 €“).
      veraenderung: betrag && geldMitVorzeichenText(betrag.wert, betrag.waehrung, format),
    };
  });
  protected readonly negativ = istNegativ;

  protected readonly neu = KONTO_NEU;

  constructor() {
    seitenaktionenMelden(() => ({
      titel: this.sprache.text('seite.finanzen'),
      neu: { ziel: KONTO_NEU, text: this.sprache.text('seite.kontoAnlegen') },
      // Nur mit einem Konto, in das man importieren darf; das wählt man in Schritt 1.
      zweit: this.banken()?.some((b) => b.bankkonten.some((k) => k.bearbeitbar))
        ? {
            ziel: importierenZiel(this.router),
            text: this.sprache.text('aktion.importieren'),
            label: this.sprache.text('seite.kontoauszuegeImportieren'),
          }
        : undefined,
    }));
  }

  laden(): void {
    this.stand.update((stand) => stand + 1);
  }
}
