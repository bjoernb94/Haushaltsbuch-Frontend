import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BankkontoDetailsAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { BestaetigenDialog } from '../../../shared/bestaetigen-dialog/bestaetigen-dialog';
import { anzahlText } from '../../../shared/format/anzahl';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService, KontoEingabe } from '../bankkonto.service';
import { kontoPfad } from '../finanzen-pfade';
import { KontoFormular } from '../konto-formular/konto-formular';

// Nach dem Löschen und wenn das Konto fort ist; Pfad, „Abbrechen“ und Speichern führen zum Konto (KB-3).
const UEBERSICHT = '/finanzen';

/**
 * „Konto bearbeiten“ (KB-1 bis KB-6, KB-8): das Formular aus „Konto anlegen“ mit den Angaben des Kontos, darunter
 * abgesetzt „Konto löschen“ mit Rückfrage (Name und Anzahl der Buchungen). Nach dem Speichern ein Toast und zurück zum
 * Konto, nach dem Löschen zur Übersicht. 409 {@code KONFLIKT} verwirft die Eingaben und lädt neu (docs/oberflaeche.md „Konflikte“); ein Fehler
 * beim Löschen lässt die Rückfrage offen. Bis 900 px mit eigener Leiste oben wie „Konto anlegen“.
 */
@Component({
  selector: 'app-konto-bearbeiten-seite',
  imports: [BestaetigenDialog, HinweisBox, KontoFormular, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-bearbeiten-seite.html',
  styleUrl: './konto-bearbeiten-seite.scss',
})
export class KontoBearbeitenSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly destroyRef = inject(DestroyRef);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  /** Aus der Route ({@code konten/:id/bearbeiten}). */
  readonly id = input.required<string>();

  /** Zählt nach einem Konflikt hoch: lädt den aktuellen Stand. */
  private readonly stand = signal(0);
  private readonly ladung = rxResource({
    params: () => ({ id: this.id(), stand: this.stand() }),
    stream: ({ params }) =>
      forkJoin({
        banken: this.bankkonten.banken(),
        konto: this.bankkonten.abrufen(params.id),
      }),
  });
  /** Banken und Konto; {@code null}, solange sie zum ersten Mal laden. */
  protected readonly daten = geladen(this.ladung);
  protected readonly ladefehler = ladefehler(this.ladung);
  /** Gelöscht oder nicht (mehr) sichtbar: statt „Erneut versuchen“ zurück zur Übersicht. */
  protected readonly nichtGefunden = computed(
    () => !this.ladung.isLoading() && problemCode(this.ladung.error()) === 'NICHT_GEFUNDEN',
  );

  protected readonly sendet = signal(false);
  protected readonly speicherfehler = signal<unknown>(null);
  protected readonly loeschFrage = signal(false);
  protected readonly loescht = signal(false);
  protected readonly formularId = 'konto-bearbeiten';

  protected readonly loeschTitel = computed(() => {
    const konto = this.daten()?.konto;
    return konto ? this.sprache.text('finanzen.loeschen.frage', { name: konto.name }) : '';
  });
  /** „Das Konto und 1.213 Buchungen werden endgültig gelöscht.“ (KB-6) */
  protected readonly loeschText = computed(() => {
    const anzahl = this.daten()?.konto.anzahlBuchungen ?? 0;
    return this.sprache.text('finanzen.loeschen.folge', {
      anzahl,
      zahl: anzahlText(anzahl, this.format()),
    });
  });

  constructor() {
    seitenaktionenMelden(() => ({
      titel: this.sprache.text('seite.kontoBearbeiten'),
      pfad: {
        ziel: this.router.createUrlTree(kontoPfad(this.id())),
        label: null,
        text: this.daten()?.konto.name ?? this.sprache.text('seite.konto'),
      },
      eigeneLeiste: true,
      schmal: true,
    }));
  }

  protected laden(): void {
    this.ladung.reload();
  }

  protected speichern(konto: BankkontoDetailsAntwort, eingabe: KontoEingabe): void {
    this.sendet.set(true);
    this.speicherfehler.set(null);
    this.bankkonten
      .aendern(konto.id, {
        ...eingabe,
        kontostand: eingabe.kontostand ?? null,
        version: konto.version,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gespeichert) => {
          this.ungespeichert.vergessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.bankkonto.gespeichert',
              parameter: { name: gespeichert.name },
            },
          });
          this.zurueck();
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          if (!this.konfliktOderFort(error, 'gemeinsam.meldung.bankkonto.konfliktBearbeiten')) {
            this.speicherfehler.set(error);
          }
        },
      });
  }

  /** „Ja“ in der Rückfrage löscht; „nein“ kommt auch beim Schließen nach der Antwort und ändert dann nichts. */
  protected loeschAntwort(konto: BankkontoDetailsAntwort, ja: boolean): void {
    if (!ja) {
      if (!this.loescht()) {
        this.loeschFrage.set(false);
      }
      return;
    }
    this.loescht.set(true);
    this.bankkonten
      .loeschen(konto.id, konto.version)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.ungespeichert.vergessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.bankkonto.geloescht',
              parameter: { name: konto.name },
            },
          });
          this.zurUebersicht();
        },
        error: (error: unknown) => {
          this.loescht.set(false);
          if (this.konfliktOderFort(error, 'gemeinsam.meldung.bankkonto.konfliktLoeschen')) {
            this.loeschFrage.set(false);
            return;
          }
          // Die Rückfrage bleibt offen; ein neuer Versuch geht von dort.
          fehlerMelden(
            this.benachrichtigungen,
            {
              schluessel: 'gemeinsam.meldung.bankkonto.loeschenFehler',
              parameter: { name: konto.name },
            },
            error,
          );
        },
      });
  }

  /** „Abbrechen“ und nach dem Speichern: zurück zum Konto. */
  protected zurueck(): void {
    void this.router.navigate(kontoPfad(this.id()));
  }

  /** Nach dem Löschen und wenn das Konto fort ist. */
  protected zurUebersicht(): void {
    void this.router.navigate([UEBERSICHT]);
  }

  /**
   * 409: Eingaben verwerfen, aktuellen Stand laden, Info-Toast. 404: Das Konto ist fort, zurück zur Übersicht.
   * {@code false} für jeden anderen Fehler.
   */
  private konfliktOderFort(
    error: unknown,
    konflikt:
      | 'gemeinsam.meldung.bankkonto.konfliktBearbeiten'
      | 'gemeinsam.meldung.bankkonto.konfliktLoeschen',
  ): boolean {
    switch (problemCode(error)) {
      case 'KONFLIKT':
        this.ungespeichert.vergessen();
        this.benachrichtigungen.melden({ art: 'info', titel: { schluessel: konflikt } });
        this.stand.update((stand) => stand + 1);
        return true;
      case 'NICHT_GEFUNDEN':
        this.ungespeichert.vergessen();
        this.benachrichtigungen.melden({
          art: 'info',
          titel: { schluessel: 'gemeinsam.meldung.bankkonto.nichtGefunden' },
        });
        this.zurUebersicht();
        return true;
      default:
        return false;
    }
  }
}
