import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder } from '@angular/forms';
import { distinctUntilChanged, map } from 'rxjs';
import {
  BuchungAntwort,
  BuchungLoeschvorschauAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode, problemFelder } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { BestaetigenDialog } from '../../../shared/bestaetigen-dialog/bestaetigen-dialog';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { BuchungService } from '../buchung.service';
import { KontoNavigation } from '../konto/konto-navigation';
import { KontoSeite } from '../konto/konto-seite';
import { BuchungFelder, buchungGruppe } from './buchung-felder';
import { buchungAnzeige } from './buchung-texte';
import {
  aendernAnfrage,
  BUCHUNG_FELDER,
  buchungFehlerText,
  BuchungFeld,
  buchungFeld,
  buchungFeldId,
  BuchungModus,
  buchungPruefen,
  BuchungWerte,
  erfassenAnfrage,
  heuteIso,
  leereWerte,
  mitKontostandDavor,
  modusVon,
  werteAusBuchung,
} from './buchung-werte';

/**
 * Dialog „Buchung erfassen“ (BE-1 bis BE-7, Route {@code buchung-erfassen}) und „Buchung bearbeiten“ bzw. „Name
 * ändern“ (BU-1 bis BU-5, Route {@code buchungen/:buchungId}) über der Kontoseite: am Desktop in der Fenstermitte, bis
 * 900 px Vollbild mit Abbrechen und Sichern oben, wie „Wieder aufnehmen“ bei den Verträgen. Natives {@code dialog};
 * Schließen geht über die Route, damit der Guard bei Eingaben fragt, auch bei Esc, Klick daneben und der Zurück-Taste.
 * Konto und Buchung kommen von der Kontoseite; eine Buchung, die dort nicht geladen ist (geteilter Link), schließt den
 * Dialog still. Nach einem Fehler bleiben Dialog und Eingaben, 409 lädt neu und füllt ihn mit dem neuen Stand.
 */
@Component({
  selector: 'app-buchung-dialog',
  imports: [BestaetigenDialog, BuchungFelder, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './buchung-dialog.html',
  styleUrl: './buchung-dialog.scss',
  host: { '(click)': 'klick($event)' },
})
export class BuchungDialog {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly buchungen = inject(BuchungService);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly sprache = inject(SpracheZustand);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly navigation = inject(KontoNavigation);
  protected readonly seite = inject(KontoSeite);

  /** Aus der Route ({@code buchungen/:buchungId}); ohne erfasst der Dialog eine neue Buchung. */
  readonly buchungId = input<string | undefined>(undefined);

  protected readonly konto = this.seite.konto;
  /** Die Buchung zum Bearbeiten, wie die Kontoseite sie geladen hat; nach einem Konflikt der neue Stand. */
  protected readonly buchung = computed(() => {
    const id = this.buchungId();
    return id ? this.seite.buchung(id) : null;
  });
  /** Erst fest, wenn vorbelegt ist; davor zeigt der Dialog „Wird geladen …“. */
  protected readonly modus = signal<BuchungModus | null>(null);

  protected readonly formular = buchungGruppe(this.fb);
  private readonly werte = signal<BuchungWerte>(this.formular.getRawValue());

  protected readonly sendet = signal(false);
  protected readonly vorschauLaedt = signal(false);
  protected readonly vorschau = signal<BuchungLoeschvorschauAntwort | null>(null);
  protected readonly loescht = signal(false);
  protected readonly beschaeftigt = computed(
    () => this.sendet() || this.vorschauLaedt() || this.loescht(),
  );

  protected readonly erste = computed(() => {
    const modus = this.modus();
    const konto = this.konto();
    return !!modus && !!konto && mitKontostandDavor(modus, konto);
  });
  /** Titel, Beispiele, Hinweis BE-5, Angaben und Rückfrage (buchung-texte.ts). */
  protected readonly anzeige = buchungAnzeige({
    konto: this.konto,
    waehrung: this.seite.waehrung,
    modus: this.modus,
    buchung: this.buchung,
    datum: computed(() => this.werte().datum),
    vorschau: this.vorschau,
  });

  private readonly fehler = new Formularfehler<BuchungFeld>({
    pruefen: () => {
      const konto = this.konto();
      const modus = this.modus();
      return konto && modus
        ? buchungPruefen(this.formular.getRawValue(), modus, konto, this.buchung())
        : [];
    },
    feld: buchungFeld,
    text: (feld, fehler) =>
      buchungFehlerText(feld, fehler, this.format(), this.seite.waehrung(), (s, p) =>
        this.sprache.text(s, p),
      ),
    format: this.format,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });
  protected readonly feldFehler = this.fehler.texte;
  protected readonly hinweis = this.fehler.hinweis;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private ausgangswerte = '';
  /** Nach einem Konflikt: mit dem neuen Stand der Buchung neu vorbelegen, sobald er da ist. */
  private neuBelegen = false;
  private zerstoert = false;

  constructor() {
    const vorher = document.activeElement;
    afterNextRender(() => this.dialog().nativeElement.showModal());
    this.destroyRef.onDestroy(() => {
      this.zerstoert = true;
      this.ungespeichert.melden(false);
      if (vorher instanceof HTMLElement && vorher.isConnected) {
        vorher.focus();
      }
    });

    // Vorbelegen, sobald Konto und Liste da sind; nach einem Konflikt noch einmal mit dem neuen Stand.
    effect(() => {
      const konto = this.konto();
      const geladen = this.seite.listeGeladen();
      const buchung = this.buchung();
      if (!konto || !geladen || this.seite.laedtNeu() || (this.modus() && !this.neuBelegen)) {
        return;
      }
      untracked(() => this.vorbelegen(buchung));
    });

    for (const feld of BUCHUNG_FELDER) {
      const control: AbstractControl = this.formular.controls[feld];
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.fehler.geaendert(feld));
    }
    this.formular.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.werte.set(this.formular.getRawValue()));
    this.formular.valueChanges
      .pipe(
        map(() => JSON.stringify(this.formular.getRawValue()) !== this.ausgangswerte),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((geaendert) => this.ungespeichert.melden(geaendert));
  }

  protected abbrechen(): void {
    this.navigation.schliessen(this.seite.id());
  }

  /** Esc: nicht selbst schließen, sondern über die Route (Rückfrage). */
  protected esc(event: Event): void {
    event.preventDefault();
    if (!this.beschaeftigt()) {
      this.abbrechen();
    }
  }

  /** Der Browser schließt den Dialog bei wiederholtem Esc auch ohne uns; solange die Route steht, bleibt er offen. */
  protected geschlossen(): void {
    if (this.zerstoert) {
      return;
    }
    this.dialog().nativeElement.showModal();
    this.abbrechen();
  }

  /** Klick auf die abgedunkelte Fläche um den Dialog. */
  protected klick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement && !this.beschaeftigt()) {
      this.abbrechen();
    }
  }

  protected id(feld: BuchungFeld): string {
    return buchungFeldId(feld);
  }

  protected feldVerlassen(event: FocusEvent): void {
    const id = event.target instanceof HTMLElement ? event.target.id : '';
    const feld = id.startsWith('buchung-') ? buchungFeld(id.slice('buchung-'.length)) : undefined;
    if (feld) {
      nachDemKlick(() => this.fehler.verlassen(feld));
    }
  }

  protected absenden(): void {
    const konto = this.konto();
    const modus = this.modus();
    if (!konto || !modus || this.beschaeftigt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    const werte = this.formular.getRawValue();
    const buchung = this.buchung();
    this.sendet.set(true);
    const anfrage =
      modus === 'neu' || !buchung
        ? this.buchungen.erfassen(konto.id, erfassenAnfrage(werte, this.erste()))
        : this.buchungen.aendern(konto.id, buchung.id!, aendernAnfrage(werte, modus, buchung));
    anfrage.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (gespeichert) => this.gespeichert(modus, gespeichert),
      error: (error: unknown) => this.speichernFehler(werte, error),
    });
  }

  /** „Buchung löschen“: erst die Beträge vom Backend, dann die Rückfrage (BU-3). */
  protected loeschenFragen(): void {
    const buchung = this.buchung();
    if (!buchung?.id || this.beschaeftigt()) {
      return;
    }
    this.vorschauLaedt.set(true);
    this.buchungen
      .loeschvorschau(this.seite.id(), buchung.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vorschau) => {
          this.vorschauLaedt.set(false);
          this.vorschau.set(vorschau);
        },
        error: (error: unknown) => {
          this.vorschauLaedt.set(false);
          this.loeschenFehler(buchung, error);
        },
      });
  }

  /** „Ja“ in der Rückfrage löscht; „nein“ kommt auch beim Schließen nach der Antwort und ändert dann nichts. */
  protected loeschAntwort(ja: boolean): void {
    const buchung = this.buchung();
    if (!ja || !buchung?.id) {
      if (!this.loescht()) {
        this.vorschau.set(null);
      }
      return;
    }
    this.loescht.set(true);
    this.buchungen
      .loeschen(this.seite.id(), buchung.id, buchung.version ?? 0)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.ungespeichert.vergessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.buchung.geloescht',
              parameter: { name: buchung.name ?? '' },
            },
          });
          this.seite.nachAenderung({ art: 'geloescht', buchung });
          this.abbrechen();
        },
        error: (error: unknown) => {
          this.loescht.set(false);
          this.loeschenFehler(buchung, error);
        },
      });
  }

  private vorbelegen(buchung: MonatsbuchungAntwort | null): void {
    const modus = buchung ? modusVon(buchung) : null;
    if (this.buchungId() && (!buchung || !modus)) {
      // Nicht (mehr) in der Liste, z. B. ein geteilter Link oder nach dem Konflikt gelöscht.
      this.ungespeichert.vergessen();
      this.abbrechen();
      return;
    }
    const neu = !this.modus();
    this.neuBelegen = false;
    this.modus.set(modus ?? 'neu');
    this.formular.setValue(buchung ? werteAusBuchung(buchung) : leereWerte(heuteIso()), {
      emitEvent: false,
    });
    this.fehler.entfernen(BUCHUNG_FELDER);
    this.ausgangswerte = JSON.stringify(this.formular.getRawValue());
    this.werte.set(this.formular.getRawValue());
    this.ungespeichert.melden(false);
    if (neu) {
      // Cursor im Betrag (BE-3), bei einer Buchung aus einem Auszug im Namen.
      const feld = modus === 'auszug' ? 'name' : 'betrag';
      afterNextRender(() => document.getElementById(this.id(feld))?.focus(), {
        injector: this.injector,
      });
    }
  }

  private gespeichert(modus: BuchungModus, buchung: BuchungAntwort): void {
    this.ungespeichert.vergessen();
    this.benachrichtigungen.melden({
      art: 'erfolg',
      titel: {
        schluessel:
          modus === 'neu'
            ? 'gemeinsam.meldung.buchung.erfasst'
            : 'gemeinsam.meldung.buchung.gespeichert',
        parameter: { name: buchung.name },
      },
    });
    this.seite.nachAenderung({ art: modus === 'neu' ? 'erfasst' : 'geaendert', buchung });
    this.abbrechen();
  }

  private speichernFehler(werte: BuchungWerte, error: unknown): void {
    this.sendet.set(false);
    if (this.veraltet(error, 'gemeinsam.meldung.buchung.konfliktBearbeiten')) {
      return;
    }
    // Die erste Buchung hat inzwischen jemand anders erfasst: Das Feld „Kontostand davor“ entfällt.
    if (
      problemFelder(error).some((f) => f.feld === 'kontostandDavor' && f.code === 'NichtAenderbar')
    ) {
      this.benachrichtigungen.melden({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.buchung.kontostandInzwischen' },
      });
      this.fehler.entfernen(['kontostandDavor']);
      this.seite.nachAenderung({ art: 'veraltet' });
      return;
    }
    if (this.fehler.antwort(error)) {
      this.fehlerZeigen();
      return;
    }
    const name = werte.name.trim() || this.buchung()?.nameLautBank || this.buchung()?.name || '';
    fehlerMelden(
      this.benachrichtigungen,
      { schluessel: 'gemeinsam.meldung.buchung.speichernFehler', parameter: { name } },
      error,
    );
  }

  private loeschenFehler(buchung: MonatsbuchungAntwort, error: unknown): void {
    if (this.veraltet(error, 'gemeinsam.meldung.buchung.konfliktLoeschen')) {
      this.vorschau.set(null);
      return;
    }
    // Die Rückfrage bleibt offen, wenn sie schon steht; ein neuer Versuch geht von dort.
    fehlerMelden(
      this.benachrichtigungen,
      {
        schluessel: 'gemeinsam.meldung.buchung.loeschenFehler',
        parameter: { name: buchung.name ?? '' },
      },
      error,
    );
  }

  /**
   * 409 (veraltet oder inzwischen aus einem Auszug): Eingaben verwerfen, neu laden und mit dem neuen Stand füllen,
   * Info-Toast. 404: Die Buchung ist fort, der Dialog schließt. {@code false} für jeden anderen Fehler.
   */
  private veraltet(
    error: unknown,
    konflikt:
      'gemeinsam.meldung.buchung.konfliktBearbeiten' | 'gemeinsam.meldung.buchung.konfliktLoeschen',
  ): boolean {
    switch (problemCode(error)) {
      case 'KONFLIKT':
      case 'AUS_KONTOAUSZUG':
        this.ungespeichert.vergessen();
        this.benachrichtigungen.melden({ art: 'info', titel: { schluessel: konflikt } });
        this.neuBelegen = true;
        this.seite.nachAenderung({ art: 'veraltet' });
        return true;
      case 'NICHT_GEFUNDEN':
        this.ungespeichert.vergessen();
        this.benachrichtigungen.melden({
          art: 'info',
          titel: { schluessel: 'gemeinsam.meldung.buchung.nichtGefunden' },
        });
        this.seite.nachAenderung({ art: 'veraltet' });
        this.abbrechen();
        return true;
      default:
        return false;
    }
  }

  /** Zum ersten markierten Feld, sonst zur Fehlerbox. */
  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.dialog().nativeElement), {
      injector: this.injector,
    });
  }
}
