import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { BankMitBankkontenAntwort } from '../../../core/api/api';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../bankkonto.service';
import { importierenZiel, KONTO_NEU } from '../finanzen-pfade';
import { KontoZeile } from './konto-zeile/konto-zeile';

/**
 * Finanzübersicht: je Bank eine Karte mit ihren Konten, in der Reihenfolge des Backends (FÜ-1). Lädt beim Öffnen; im
 * Kopf „Konto anlegen“, bis 900 px als „+“, daneben mit Konten „Importieren“ (IM-1). Ohne Konten der Leerzustand mit „Erstes Konto anlegen“ (FÜ-10).
 */
@Component({
  selector: 'app-finanzen-seite',
  imports: [RouterLink, HinweisBox, KontoZeile, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finanzen-seite.html',
  styleUrl: './finanzen-seite.scss',
})
export class FinanzenSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly sprache = inject(SpracheZustand);
  private readonly router = inject(Router);

  /** Jedes {@link laden} zählt hoch und bricht ein laufendes Laden ab ({@code reload()} täte währenddessen nichts). */
  private readonly stand = signal(0);
  private readonly ladung = rxResource({
    params: () => this.stand(),
    stream: () => this.bankkonten.auflisten(),
  });
  /** Bleibt beim Neuladen stehen. */
  readonly banken = geladen<BankMitBankkontenAntwort[]>(this.ladung);
  readonly fehler = ladefehler(this.ladung);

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
