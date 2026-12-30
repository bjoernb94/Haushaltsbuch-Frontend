import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoEingabe, BankkontoService } from '../bankkonto.service';
import { IMPORTIEREN } from '../finanzen-pfade';
import { KontoFormular } from '../konto-formular/konto-formular';

const UEBERSICHT = '/finanzen';

/**
 * „Konto anlegen“ (KA): lädt die Auswahl der Banken und die Währung des Haushalts, mit der das Formular „Währung“
 * vorbelegt. Nach dem Speichern ein Toast (mit „Kontoauszüge importieren“, wenn die Bank lesbar ist) und zurück zur Finanzübersicht, die beim Öffnen neu lädt und das Konto
 * zeigt. Schlägt das Speichern fehl, bleiben die Eingaben stehen. Bis 900 px mit eigener Leiste oben (Abbrechen,
 * Sichern) statt Kopfzeile und Tab-Leiste.
 */
@Component({
  selector: 'app-konto-neu-seite',
  imports: [HinweisBox, KontoFormular, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-neu-seite.html',
  styleUrl: './konto-neu-seite.scss',
})
export class KontoNeuSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly haushalt = inject(HaushaltService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  private readonly ladung = rxResource({
    stream: () =>
      forkJoin({
        banken: this.bankkonten.banken(),
        waehrung: this.haushalt.lesen().pipe(map(({ waehrung }) => waehrung)),
      }),
  });
  /** Banken und Vorbelegung der Währung; {@code null}, solange sie laden. */
  protected readonly daten = geladen(this.ladung);
  protected readonly ladefehler = ladefehler(this.ladung);
  protected readonly sendet = signal(false);
  protected readonly speicherfehler = signal<unknown>(null);
  protected readonly formularId = 'konto-neu';

  constructor() {
    seitenaktionenMelden(() => ({
      titel: this.sprache.text('seite.kontoAnlegen'),
      pfad: { ziel: UEBERSICHT, label: null, text: this.sprache.text('seite.finanzen') },
      eigeneLeiste: true,
      schmal: true,
    }));
  }

  protected laden(): void {
    this.ladung.reload();
  }

  protected speichern(anfrage: BankkontoEingabe): void {
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.sendet()) {
      return;
    }
    this.sendet.set(true);
    this.speicherfehler.set(null);
    this.bankkonten
      .anlegen(anfrage)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (konto) => {
          this.ungespeichert.vergessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.bankkonto.angelegt',
              parameter: { name: konto.name },
            },
            // Weiter zum Import, wenn sich die Auszüge der Bank lesen lassen; dann bleibt der Toast stehen.
            ...(konto.bank.lesbareFormate.length && {
              link: {
                ziel: IMPORTIEREN,
                abfrage: { konto: konto.id },
                text: { schluessel: 'finanzen.konto.importieren' },
              },
              dauerhaft: true,
            }),
          });
          void this.router.navigate([UEBERSICHT]);
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          this.speicherfehler.set(error);
        },
      });
  }

  protected zurueck(): void {
    void this.router.navigate([UEBERSICHT]);
  }
}
