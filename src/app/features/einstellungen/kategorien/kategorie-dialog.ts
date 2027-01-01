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
import { map } from 'rxjs';
import { KategorieAntwort, Kategoriefarbe } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { Standardnamen } from '../../../core/kategorien/kategorie-namen';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { anzahlText } from '../../../shared/format/anzahl';
import { kategorieName, kategorieNameParameter } from '../../../core/kategorien/kategorie-texte';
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
import { Ergebnis, KategorieAktionen } from './kategorie-aktionen';
import { formularAnzeige } from './kategorie-dialog-texte';
import { KategorieFelder, kategorieGruppe } from './kategorie-felder';
import {
  KATEGORIE_FELDER,
  KategorieFeld,
  kategorieFeld,
  kategorieFehlerText,
  kategorieFeldId,
  kategoriePruefen,
} from './kategorie-formular';
import { KategorieNavigation } from './kategorie-navigation';
import {
  aenderungAnfrage,
  anlegenAnfrage,
  artGewechselt,
  ausblendenFragen,
  KategorieWerte,
  leereWerte,
  werteAus,
} from './kategorie-werte';
import { KategorienSeite } from './kategorien-seite';

/**
 * „Neue Kategorie“ und „Kategorie bearbeiten“ (AN-4, Kind-Routen {@code neu} bzw. die ID der Kategorie) über der
 * Seite: am Desktop ein Dialog in der Fenstermitte, bis 900 px Vollbild mit Abbrechen und Sichern oben, wie „Buchung
 * erfassen“. Natives {@code dialog}; Schließen geht über die Route, damit der Guard bei Eingaben fragt. Die Kategorie
 * kommt von der Seite; eine, die es dort nicht gibt (geteilter Link, inzwischen gelöscht), schließt still. Ändert man die
 * Art einer Kategorie mit Buchungen, fragt es nach (KT-4); blendet man eine aus, auf die Regeln zielen, ebenso (KT-7).
 * Ausblenden ist ein Schalter im Formular und gilt mit Speichern. Darunter als einzige weitere Aktion „Kategorie
 * löschen“ mit dem gespeicherten Stand; Eingaben verwirft das wie das Löschen einer Buchung.
 */
@Component({
  selector: 'app-kategorie-dialog',
  imports: [BestaetigenDialog, KategorieAktionen, KategorieFelder, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-dialog.html',
  styleUrl: './kategorie-dialog.scss',
  host: { '(click)': 'klick($event)' },
})
export class KategorieDialog {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly service = inject(KategorieService);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly navigation = inject(KategorieNavigation);
  protected readonly seite = inject(KategorienSeite);

  /** Aus der Route; ohne legt das Formular eine neue Kategorie an. */
  readonly kategorieId = input<string | undefined>(undefined);

  protected readonly kategorie = computed(() => {
    const id = this.kategorieId();
    return id ? this.seite.kategorie(id) : null;
  });
  /** Erst fest, wenn vorbelegt ist; davor „Wird geladen …“. */
  protected readonly modus = signal<'neu' | 'bearbeiten' | null>(null);
  protected readonly gebucht = this.seite.gebucht;

  protected readonly formular = kategorieGruppe(this.fb);
  protected readonly werte = signal<KategorieWerte>(this.formular.getRawValue());

  protected readonly sendet = signal(false);
  /** KT-4: Die Art einer Kategorie mit Buchungen ändert sich erst nach der Rückfrage. */
  protected readonly artFrage = signal(false);
  /** KT-7: Ausblenden, obwohl Regeln auf die Kategorie zielen, gilt erst nach der Rückfrage. */
  protected readonly ausblendenFrage = signal(false);
  protected readonly ausblendenText = computed(() => {
    const regeln = this.kategorie()?.nutzung.regeln ?? 0;
    return this.sprache.text('einstellungen.kategorien.frage.ausblendenText', {
      anzahl: regeln,
      zahl: anzahlText(regeln, this.format()),
    });
  });
  protected readonly gespeicherterName = computed(() => {
    const kategorie = this.kategorie();
    return kategorie ? kategorieName(kategorie, this.sprache.text.bind(this.sprache)) : '';
  });
  protected readonly aktionen = viewChild.required(KategorieAktionen);
  protected readonly beschaeftigt = computed(() => this.sendet() || this.aktionen().sendet());

  /** Die Namen der Standardkategorien in allen Sprachen; bis sie geladen sind, nur die angezeigten. */
  private readonly standardnamen = signal<Standardnamen>([]);

  protected readonly anzeige = formularAnzeige({
    kategorie: this.kategorie,
    modus: this.modus,
    werte: this.werte,
    gebucht: this.gebucht,
    umgebung: computed(() => ({
      text: this.sprache.text.bind(this.sprache),
      format: this.format(),
      sprache: this.sprache.aktuell(),
    })),
  });

  private readonly fehler = new Formularfehler<KategorieFeld>({
    pruefen: () =>
      kategoriePruefen({
        werte: this.formular.getRawValue(),
        kategorie: this.modus() === 'bearbeiten' ? this.kategorie() : null,
        katalog: this.seite.katalog() ?? [],
        gebucht: this.gebucht(),
        standardnamen: this.standardnamen(),
        text: this.sprache.text.bind(this.sprache),
      }),
    feld: kategorieFeld,
    text: (feld, fehler) => kategorieFehlerText(feld, fehler, this.sprache.text.bind(this.sprache)),
    format: this.format,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });
  protected readonly feldFehler = this.fehler.texte;
  protected readonly hinweis = this.fehler.hinweis;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private ausgangswerte = '';
  /** Nach einem Konflikt: mit dem neuen Stand neu vorbelegen, sobald er da ist. */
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
    void this.sprache
      .ausAllenSprachen((texte) => texte.gemeinsam.kategorie)
      .then((namen) => this.standardnamen.set(namen));

    // Vorbelegen, sobald der Katalog da ist; nach einem Konflikt noch einmal mit dem neuen Stand.
    effect(() => {
      const katalog = this.seite.katalog();
      const kategorie = this.kategorie();
      if (!katalog || this.seite.laedtNeu() || (this.modus() && !this.neuBelegen)) {
        return;
      }
      untracked(() => this.vorbelegen(katalog, kategorie));
    });

    for (const feld of KATEGORIE_FELDER) {
      const controls: AbstractControl[] =
        feld === 'verwendung'
          ? [this.formular.controls.fuerBuchungen, this.formular.controls.fuerVertraege]
          : [this.formular.controls[feld]];
      for (const control of controls) {
        control.valueChanges
          .pipe(takeUntilDestroyed())
          .subscribe(() => this.fehler.geaendert(feld));
      }
    }
    // Verträge nur bei Ausgaben.
    this.formular.controls.art.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const werte = artGewechselt(this.formular.getRawValue());
      this.formular.controls.fuerVertraege.setValue(werte.fuerVertraege, { emitEvent: false });
    });
    this.formular.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.werte.set(this.formular.getRawValue()));
    // Jede Änderung meldet neu, ohne distinctUntilChanged (Regel in docs/oberflaeche.md).
    this.formular.valueChanges
      .pipe(
        map(() => JSON.stringify(this.formular.getRawValue()) !== this.ausgangswerte),
        takeUntilDestroyed(),
      )
      .subscribe((geaendert) => this.ungespeichert.melden(geaendert));
  }

  protected id(feld: KategorieFeld): string {
    return kategorieFeldId(feld);
  }

  protected abbrechen(): void {
    this.navigation.schliessen();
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

  protected farbeWaehlen(farbe: Kategoriefarbe): void {
    this.formular.controls.farbe.setValue(farbe);
  }

  protected feldVerlassen(event: FocusEvent): void {
    const id = event.target instanceof HTMLElement ? event.target.id : '';
    const feld = KATEGORIE_FELDER.find(
      (f) => this.id(f) === id || (f === 'verwendung' && id === 'kategorie-fuer-vertraege'),
    );
    if (feld) {
      nachDemKlick(() => this.fehler.verlassen(feld));
    }
  }

  protected absenden(): void {
    const modus = this.modus();
    if (!modus || this.beschaeftigt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    const kategorie = this.kategorie();
    if (
      modus === 'bearbeiten' &&
      kategorie &&
      this.formular.controls.art.value !== kategorie.art &&
      kategorie.nutzung.buchungen > 0 &&
      this.gebucht() !== 'vertraege'
    ) {
      this.artFrage.set(true);
      return;
    }
    this.weiter();
  }

  protected artAntwort(ja: boolean): void {
    if (!this.artFrage()) {
      return;
    }
    this.artFrage.set(false);
    if (ja) {
      this.weiter();
    }
  }

  protected ausblendenAntwort(ja: boolean): void {
    if (!this.ausblendenFrage() || this.sendet()) {
      return;
    }
    if (ja) {
      this.senden();
    } else {
      this.ausblendenFrage.set(false);
    }
  }

  protected loeschen(): void {
    const kategorie = this.kategorie();
    if (kategorie && !this.beschaeftigt()) {
      this.aktionen().loeschen(kategorie);
    }
  }

  /** Löschen oder „Stattdessen ausblenden“ ist durch: Eingaben verworfen, das Formular schließt. */
  protected aktionErledigt(ergebnis: Ergebnis): void {
    this.seite.neuLaden();
    this.ungespeichert.vergessen();
    if (ergebnis === 'veraltet') {
      this.neuBelegen = true;
    } else {
      this.abbrechen();
    }
  }

  /** Nach KT-4: KT-7, dann speichern. */
  private weiter(): void {
    const kategorie = this.kategorie();
    if (
      this.modus() === 'bearbeiten' &&
      kategorie &&
      ausblendenFragen(kategorie, this.formular.getRawValue(), this.gebucht())
    ) {
      this.ausblendenFrage.set(true);
      return;
    }
    this.senden();
  }

  private senden(): void {
    const kategorie = this.kategorie();
    const werte = this.formular.getRawValue();
    this.sendet.set(true);
    const anfrage =
      this.modus() === 'bearbeiten' && kategorie
        ? this.service.aendern(
            kategorie.id,
            aenderungAnfrage(
              kategorie,
              werte,
              kategorieName(kategorie, this.sprache.text.bind(this.sprache)),
            ),
          )
        : this.service.anlegen(anlegenAnfrage(werte));
    anfrage.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (gespeichert) => this.gespeichert(gespeichert),
      error: (error: unknown) => this.speichernFehler(error),
    });
  }

  private gespeichert(kategorie: KategorieAntwort): void {
    this.sendet.set(false);
    this.ausblendenFrage.set(false);
    this.ungespeichert.vergessen();
    this.benachrichtigungen.melden({
      art: 'erfolg',
      titel: {
        schluessel:
          this.modus() === 'neu'
            ? 'gemeinsam.meldung.kategorie.angelegt'
            : 'gemeinsam.meldung.kategorie.gespeichert',
        parameter: { name: kategorieNameParameter(kategorie) },
      },
    });
    this.seite.neuLaden();
    this.abbrechen();
  }

  private speichernFehler(error: unknown): void {
    this.sendet.set(false);
    this.ausblendenFrage.set(false);
    switch (problemCode(error)) {
      case 'KONFLIKT':
        this.ungespeichert.vergessen();
        this.benachrichtigungen.melden({
          art: 'info',
          titel: { schluessel: 'gemeinsam.meldung.kategorie.konfliktBearbeiten' },
        });
        this.neuBelegen = true;
        this.seite.neuLaden();
        return;
      case 'NICHT_GEFUNDEN':
        // Inzwischen gelöscht: Nach dem Neuladen fehlt sie, das Formular schließt still.
        this.ungespeichert.vergessen();
        this.benachrichtigungen.melden({
          art: 'info',
          titel: { schluessel: 'gemeinsam.meldung.kategorie.nichtGefunden' },
        });
        this.neuBelegen = true;
        this.seite.neuLaden();
        return;
      case 'ZU_VIELE_KATEGORIEN':
        // Die Eingaben bleiben, falls jemand erst eine andere löscht.
        this.benachrichtigungen.melden({
          art: 'fehler',
          titel: { schluessel: 'gemeinsam.meldung.kategorie.zuViele' },
          text: { schluessel: 'gemeinsam.meldung.kategorie.zuVieleText' },
        });
        return;
    }
    if (this.fehler.antwort(error)) {
      this.fehlerZeigen();
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      { schluessel: 'gemeinsam.meldung.kategorie.speichernFehler' },
      error,
    );
  }

  private vorbelegen(
    katalog: readonly KategorieAntwort[],
    kategorie: KategorieAntwort | null,
  ): void {
    if (this.kategorieId() && !kategorie) {
      // Nicht (mehr) im Katalog, z. B. ein geteilter Link oder inzwischen gelöscht.
      this.ungespeichert.vergessen();
      this.abbrechen();
      return;
    }
    const erstes = !this.modus();
    this.neuBelegen = false;
    this.modus.set(kategorie ? 'bearbeiten' : 'neu');
    const text = this.sprache.text.bind(this.sprache);
    this.formular.setValue(
      kategorie
        ? werteAus(kategorie, kategorieName(kategorie, text))
        : leereWerte(katalog, this.gebucht()),
      { emitEvent: false },
    );
    this.fehler.entfernen(KATEGORIE_FELDER);
    this.ausgangswerte = JSON.stringify(this.formular.getRawValue());
    this.werte.set(this.formular.getRawValue());
    this.ungespeichert.melden(false);
    if (erstes) {
      afterNextRender(() => document.getElementById(this.id('name'))?.focus(), {
        injector: this.injector,
      });
    }
  }

  /** Zum ersten markierten Feld, sonst zur Fehlerbox. */
  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.dialog().nativeElement), {
      injector: this.injector,
    });
  }
}
