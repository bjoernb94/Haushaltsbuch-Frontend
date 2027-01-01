import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KategorieAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode, problemFelder } from '../../../core/fehler/problem';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { kategorieName, kategorieNameParameter } from '../../../core/kategorien/kategorie-texte';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { BestaetigenDialog } from '../../../shared/bestaetigen-dialog/bestaetigen-dialog';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { Kategorieauswahl } from '../../../shared/kategorieauswahl/kategorieauswahl';
import { anzahlText } from '../../../shared/format/anzahl';
import { aufzaehlung, nutzungTexte, Umgebung } from './kategorie-anzeige';
import { benutzt, ersatzKandidaten, Gebucht, sichtbarkeitAnfrage } from './kategorie-werte';

/** Was geschehen ist; der Toast ist schon da. {@code veraltet}: 409 oder 404, die Seite lädt neu. */
export type Ergebnis = 'geaendert' | 'geloescht' | 'veraltet';

type Frage = 'ausblenden' | 'loeschen' | 'ersatz' | null;

/**
 * Ausblenden, Einblenden und Löschen einer Kategorie mit ihren Rückfragen, für das Menü an der Zeile und das Formular
 * (Löschen steht am Objekt selbst, das Menü ist die Abkürzung, docs/oberflaeche.md). Ausblenden fragt nur, wenn noch
 * Regeln auf die Kategorie zielen (KT-7); Löschen fragt bei einer unbenutzten einfach nach (KT-8), bei einer benutzten
 * nach der Ersatzkategorie (KT-9), mit dem Hinweis auf Verwendungen in Konten, die man nicht sieht (HK-5). War sie
 * eben noch unbenutzt (409 {@code WIRD_VERWENDET}), lädt es die Anzahlen neu und fragt nach dem Ersatz. Es nimmt immer
 * den gespeicherten Stand, nie Eingaben im Formular.
 */
@Component({
  selector: 'app-kategorie-aktionen',
  imports: [BestaetigenDialog, HinweisBox, Kategorieauswahl, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-aktionen.html',
  styleUrl: './kategorie-aktionen.scss',
})
export class KategorieAktionen {
  private readonly service = inject(KategorieService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  /** Der Katalog, für die passenden Ersatzkategorien. */
  readonly katalog = input.required<readonly KategorieAntwort[]>();
  readonly gebucht = input.required<Gebucht>();

  readonly erledigt = output<Ergebnis>();

  protected readonly kategorie = signal<KategorieAntwort | null>(null);
  protected readonly frage = signal<Frage>(null);
  readonly sendet = signal(false);
  protected readonly ersatz = signal<string | null>(null);
  protected readonly ersatzFehler = signal<string | null>(null);
  /** Nach 409 {@code WIRD_VERWENDET} die frisch geladenen Kategorien, bis die Seite neu geladen hat. */
  private readonly frisch = signal<readonly KategorieAntwort[] | null>(null);

  private readonly ersatzDialog = viewChild<ElementRef<HTMLDialogElement>>('ersatzDialog');

  private readonly umgebung = computed<Umgebung>(() => ({
    text: this.sprache.text.bind(this.sprache),
    format: this.format(),
    sprache: this.sprache.aktuell(),
  }));

  protected readonly name = computed(() => {
    const kategorie = this.kategorie();
    return kategorie ? kategorieName(kategorie, this.umgebung().text) : '';
  });

  protected readonly ausblendenText = computed(() => {
    const regeln = this.kategorie()?.nutzung.regeln ?? 0;
    return this.sprache.text('einstellungen.kategorien.frage.ausblendenText', {
      anzahl: regeln,
      zahl: anzahlText(regeln, this.format()),
    });
  });

  protected readonly ersatzText = computed(() => {
    const kategorie = this.kategorie();
    if (!kategorie) {
      return '';
    }
    const texte = nutzungTexte(kategorie.nutzung, this.gebucht(), this.umgebung());
    if (!texte.length) {
      return this.sprache.text('einstellungen.kategorien.frage.ersatzTextUnsichtbar');
    }
    const { buchungen, vertraege, regeln } = kategorie.nutzung;
    return this.sprache.text('einstellungen.kategorien.frage.ersatzText', {
      liste: aufzaehlung(texte, this.sprache.aktuell()),
      anzahl: buchungen + vertraege + regeln,
    });
  });

  protected readonly kandidaten = computed(() => {
    const kategorie = this.kategorie();
    return kategorie ? ersatzKandidaten(kategorie, this.frisch() ?? this.katalog()) : [];
  });

  /** Blendet ein; ohne Rückfrage, es ändert keine Zuordnung. */
  einblenden(kategorie: KategorieAntwort): void {
    this.sichtbarkeit(kategorie, false);
  }

  /** Blendet aus; zielen noch Regeln darauf (nur mit der Finanzübersicht), erst die Rückfrage (KT-7). */
  ausblenden(kategorie: KategorieAntwort): void {
    if (this.sendet()) {
      return;
    }
    if (kategorie.nutzung.regeln > 0 && this.gebucht() !== 'vertraege') {
      this.kategorie.set(kategorie);
      this.frage.set('ausblenden');
      return;
    }
    this.sichtbarkeit(kategorie, true);
  }

  /** Fragt nach: unbenutzt einfach, benutzt mit Ersatzkategorie. */
  loeschen(kategorie: KategorieAntwort): void {
    if (this.sendet()) {
      return;
    }
    this.kategorie.set(kategorie);
    if (benutzt(kategorie)) {
      this.ersatzFragen();
    } else {
      this.frage.set('loeschen');
    }
  }

  protected ausblendenAntwort(ja: boolean): void {
    const kategorie = this.kategorie();
    if (!ja || !kategorie) {
      if (!this.sendet()) {
        this.schliessen();
      }
      return;
    }
    this.sichtbarkeit(kategorie, true);
  }

  protected loeschenAntwort(ja: boolean): void {
    const kategorie = this.kategorie();
    if (!ja || !kategorie) {
      if (!this.sendet()) {
        this.schliessen();
      }
      return;
    }
    this.entfernen(kategorie, null);
  }

  protected ersatzWaehlen(id: string): void {
    this.ersatz.set(id);
    this.ersatzFehler.set(null);
  }

  protected ersetzen(): void {
    const kategorie = this.kategorie();
    if (!kategorie || this.sendet()) {
      return;
    }
    const ersatz = this.ersatz();
    if (!ersatz) {
      this.ersatzFehler.set(this.sprache.text('einstellungen.kategorien.fehler.ersatzFehlt'));
      this.ersatzFokussieren();
      return;
    }
    this.entfernen(kategorie, ersatz);
  }

  protected stattAusblenden(): void {
    const kategorie = this.kategorie();
    if (kategorie && !this.sendet()) {
      this.sichtbarkeit(kategorie, true);
    }
  }

  /** Esc und „Abbrechen“; solange gelöscht wird, bleibt der Dialog. */
  protected ersatzAbbrechen(event?: Event): void {
    event?.preventDefault();
    if (!this.sendet()) {
      this.schliessen();
    }
  }

  private ersatzFragen(): void {
    this.ersatz.set(null);
    this.ersatzFehler.set(null);
    this.frage.set('ersatz');
    afterNextRender(() => this.ersatzDialog()?.nativeElement.showModal(), {
      injector: this.injector,
    });
  }

  private ersatzFokussieren(): void {
    afterNextRender(() => document.getElementById('kategorie-ersatz')?.focus(), {
      injector: this.injector,
    });
  }

  private schliessen(): void {
    this.ersatzDialog()?.nativeElement.close();
    this.frage.set(null);
    this.kategorie.set(null);
    this.frisch.set(null);
  }

  private sichtbarkeit(kategorie: KategorieAntwort, ausgeblendet: boolean): void {
    if (this.sendet()) {
      return;
    }
    const parameter = { name: kategorieNameParameter(kategorie) };
    this.sendet.set(true);
    this.service
      .aendern(kategorie.id, sichtbarkeitAnfrage(kategorie, ausgeblendet))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.sendet.set(false);
          this.schliessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: ausgeblendet
                ? 'gemeinsam.meldung.kategorie.ausgeblendet'
                : 'gemeinsam.meldung.kategorie.eingeblendet',
              parameter,
            },
          });
          this.erledigt.emit('geaendert');
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          if (this.veraltet(error, 'gemeinsam.meldung.kategorie.konfliktBearbeiten')) {
            return;
          }
          fehlerMelden(
            this.benachrichtigungen,
            {
              schluessel: ausgeblendet
                ? 'gemeinsam.meldung.kategorie.ausblendenFehler'
                : 'gemeinsam.meldung.kategorie.einblendenFehler',
            },
            error,
          );
        },
      });
  }

  private entfernen(kategorie: KategorieAntwort, ersatzId: string | null): void {
    const ersatz = ersatzId
      ? (this.frisch() ?? this.katalog()).find((k) => k.id === ersatzId)
      : null;
    this.sendet.set(true);
    this.service
      .loeschen(kategorie.id, kategorie.version, ersatzId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.sendet.set(false);
          this.schliessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.kategorie.geloescht',
              parameter: { name: kategorieNameParameter(kategorie) },
            },
            text: ersatz
              ? {
                  schluessel: 'gemeinsam.meldung.kategorie.ersetzt',
                  parameter: { ersatz: kategorieNameParameter(ersatz) },
                }
              : undefined,
          });
          this.erledigt.emit('geloescht');
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          this.loeschenFehler(kategorie, error);
        },
      });
  }

  private loeschenFehler(kategorie: KategorieAntwort, error: unknown): void {
    if (problemCode(error) === 'WIRD_VERWENDET') {
      // Inzwischen benutzt (#198): Anzahlen neu laden, dann nach dem Ersatz fragen statt einfach nachzufragen.
      this.frage.set(null);
      this.neuFragen(kategorie);
      return;
    }
    if (this.veraltet(error, 'gemeinsam.meldung.kategorie.konfliktLoeschen')) {
      return;
    }
    // Ersatz inzwischen ausgeblendet, gelöscht oder unpassend: Fehler an der Auswahl, der Dialog bleibt.
    const feld = problemFelder(error).find((f) => f.feld === 'ersatzId');
    if (feld && this.frage() === 'ersatz') {
      this.ersatzFehler.set(
        this.sprache.text(
          feld.code === 'Unbekannt'
            ? 'einstellungen.kategorien.fehler.ersatzUnbekannt'
            : 'einstellungen.kategorien.fehler.ersatzPasstNicht',
        ),
      );
      this.ersatz.set(null);
      this.frisch.set(null);
      this.erledigt.emit('veraltet');
      this.ersatzFokussieren();
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      { schluessel: 'gemeinsam.meldung.kategorie.loeschenFehler' },
      error,
    );
  }

  /** Lädt den Katalog neu und fragt mit den neuen Anzahlen nach dem Ersatz. */
  private neuFragen(kategorie: KategorieAntwort): void {
    this.sendet.set(true);
    this.erledigt.emit('veraltet');
    this.service
      .abrufen()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (katalog) => {
          this.sendet.set(false);
          const neu = katalog.find((k) => k.id === kategorie.id);
          if (!neu) {
            this.schliessen();
            return;
          }
          this.frisch.set(katalog);
          this.kategorie.set(neu);
          this.ersatzFragen();
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          this.schliessen();
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'gemeinsam.meldung.kategorie.loeschenFehler' },
            error,
          );
        },
      });
  }

  /** 409 und 404: Info-Toast, die Rückfrage schließt, die Seite lädt neu. */
  private veraltet(error: unknown, konflikt: Nachricht['schluessel']): boolean {
    const code = problemCode(error);
    if (code !== 'KONFLIKT' && code !== 'NICHT_GEFUNDEN') {
      return false;
    }
    this.schliessen();
    this.benachrichtigungen.melden({
      art: 'info',
      titel: {
        schluessel: code === 'KONFLIKT' ? konflikt : 'gemeinsam.meldung.kategorie.nichtGefunden',
      },
    });
    this.erledigt.emit('veraltet');
    return true;
  }
}
