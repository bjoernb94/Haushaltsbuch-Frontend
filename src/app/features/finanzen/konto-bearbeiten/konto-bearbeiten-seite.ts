import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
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
import { KontoimportService } from '../import/kontoimport.service';
import { KontoFormular } from '../konto-formular/konto-formular';
import { KontoImporte } from './konto-importe';

// Nach dem Löschen und wenn das Konto fort ist; Pfad, „Abbrechen“ und Speichern führen zum Konto (KB-3).
const UEBERSICHT = '/finanzen';

/**
 * „Konto bearbeiten“ (KB-1 bis KB-6, KB-8): das Formular aus „Konto anlegen“ mit den Angaben des Kontos, darunter die
 * Karte „Importe“ (IL-1 bis IL-3) und abgesetzt „Konto löschen“ mit Rückfrage (Name und Anzahl der Buchungen). Nach dem Speichern ein Toast und zurück zum
 * Konto, nach dem Löschen zur Übersicht. 409 {@code KONFLIKT} verwirft die Eingaben und lädt neu (docs/oberflaeche.md „Konflikte“); ein Fehler
 * beim Löschen lässt die Rückfrage offen. Bis 900 px mit eigener Leiste oben wie „Konto anlegen“.
 */
@Component({
  selector: 'app-konto-bearbeiten-seite',
  imports: [BestaetigenDialog, HinweisBox, KontoFormular, KontoImporte, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-bearbeiten-seite.html',
  styleUrl: './konto-bearbeiten-seite.scss',
})
export class KontoBearbeitenSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly kontoimporte = inject(KontoimportService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly formular = viewChild(KontoFormular);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  /** Aus der Route ({@code konten/:id/bearbeiten}). */
  readonly id = input.required<string>();

  /** Zählt nach einem Konflikt hoch: lädt den aktuellen Stand, und das Formular beginnt damit neu. */
  protected readonly stand = signal(0);
  private readonly ladung = rxResource({
    params: () => ({ id: this.id(), stand: this.stand() }),
    stream: ({ params }) =>
      forkJoin({
        banken: this.bankkonten.banken(),
        konto: this.bankkonten.abrufen(params.id),
        importe: this.kontoimporte.uebernommene(params.id),
      }),
  });
  /** Banken, Konto und seine Importe; {@code null}, solange sie zum ersten Mal laden. */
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
  /** Ein gemeinsames Konto betrifft alle im Haushalt; das sagen die Rückfragen (KB-6, IL-3). */
  protected readonly gemeinsam = computed(() => this.daten()?.konto.inhaberId === null);
  /** „Das Konto und 1.213 Buchungen werden für alle in deinem Haushalt endgültig gelöscht.“ (KB-6) */
  protected readonly loeschText = computed(() => {
    const anzahl = this.daten()?.konto.anzahlBuchungen ?? 0;
    return this.sprache.text('finanzen.loeschen.folge', {
      anzahl,
      zahl: anzahlText(anzahl, this.format()),
      gemeinsam: this.gemeinsam() ? 'ja' : 'nein',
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
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.sendet()) {
      return;
    }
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
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.loescht()) {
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

  /**
   * Ein Import ist gelöscht (oder war schon fort): Der Eintrag geht sofort, dann kommen Konto und Importe neu, mit den
   * Sperren (IBAN, Währung) und dem Kontostand danach. Die Eingaben im Formular bleiben, denn das Löschen ändert die
   * {@code version} nicht. Hat jemand das Konto inzwischen geändert (andere {@code version}), bleibt der alte Stand:
   * Speichern meldet dann 409 wie sonst, statt die Änderung des anderen mit den eigenen Eingaben zu überschreiben. Scheitert das Nachladen, bleibt es beim Stand ohne den Eintrag; das Backend prüft beim Speichern.
   * War es der letzte, fällt die Karte fort; der Fokus geht dann zurück ins Formular, nicht an „Konto löschen“.
   */
  protected importWeg(importId: string): void {
    this.ladung.update(
      (daten) => daten && { ...daten, importe: daten.importe.filter((i) => i.id !== importId) },
    );
    if (this.ladung.value()?.importe.length === 0) {
      afterNextRender(() => this.formular()?.fokussieren(), { injector: this.injector });
    }
    const id = this.id();
    forkJoin({ konto: this.bankkonten.abrufen(id), importe: this.kontoimporte.uebernommene(id) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ konto, importe }) =>
          this.ladung.update(
            (daten) =>
              daten && {
                ...daten,
                importe,
                konto: konto.version === daten.konto.version ? konto : daten.konto,
              },
          ),
        error: () => undefined,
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
