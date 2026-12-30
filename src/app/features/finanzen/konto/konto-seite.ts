import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  Signal,
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { debounce, distinctUntilChanged, of, Subscription, timer } from 'rxjs';
import {
  BankkontoDetailsAntwort,
  BuchungslisteAntwort,
  BuchungsmonatAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { istNegativ } from '../../../core/dezimal/dezimal';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Chip } from '../../../shared/chip/chip';
import { BetragPipe, geldMitVorzeichenText } from '../../../shared/format/betrag.pipe';
import { DatumPipe } from '../../../shared/format/datum.pipe';
import { monatAus, monatText } from '../../../shared/format/monat';
import { prozentText } from '../../../shared/format/prozent';
import { zahlEingabeText } from '../../../shared/format/zahl-eingabe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { InfoTitel } from '../../../shared/info-knopf/info-titel';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../bankkonto.service';
import { BuchungLoeschen } from '../buchung-dialog/buchung-loeschen';
import { BuchungService } from '../buchung.service';
import { buchungErfassenPfad, kontoBearbeitenPfad } from '../finanzen-pfade';
import { KONTOTYP_TEXT } from '../kontotyp-texte';
import { buchungssuche, SUCHE_VERZOEGERUNG } from './buchung-suche';
import { BuchungZeile } from './buchung-zeile';
import { importAktion, offenerImportHinweis } from './konto-import';
import { bilanzKennzahlen, kontostandInfo } from './konto-info-texte';
import { KontoNavigation } from './konto-navigation';
import {
  Aenderung,
  mehrNoetig,
  monatFuerFokus,
  Nachladeziel,
  nachladeziel,
} from './nach-aenderung';

const UEBERSICHT = '/finanzen';

/** Ein Monat, wie die Seite ihn zeigt: Name in der Sprache, Summe fertig formatiert. */
interface Monat {
  id: string;
  name: string;
  summe: string | null;
  antwort: BuchungsmonatAntwort;
}

/**
 * Seite eines Kontos (KO-1 bis KO-7, KO-11): oben Bank, Kontotyp und Zinssatz mit den Labels zur Sichtbarkeit, daneben
 * ab 901 px „Konto bearbeiten“ (bis 900 px hinter „…“ im Kopf), darunter die Kennzahlen Kontostand und Stand (Einnahmen
 * und Ausgaben folgen mit #358), die Suche und die Buchungen nach Monaten. „Ältere Buchungen anzeigen“ hängt die
 * nächste Seite an, solange das Backend einen {@code naechsterMonat} nennt. Die Suche fragt erst, wenn eine Weile
 * nichts getippt wurde, und schickt die Eingabe als Text, Betrag und Datum ({@link buchungssuche}). Ein Konto eines
 * anderen Mitglieds ({@code bearbeitbar} {@code false}) ist nur zum Ansehen da, mit „Konto von …“, ohne „Buchung
 * erfassen“ und ohne Stifte. „Buchung erfassen“ (Hauptaktion) und der Stift an einer Buchung öffnen den Dialog als
 * Kind-Route ({@code BuchungDialog}), ab 901 px „…“ an der Buchung mit denselben Aktionen; „Löschen“ dort fragt gleich
 * auf der Seite ({@code BuchungLoeschen}). Nach einer Änderung lädt die Seite Konto und Liste neu ({@link nachAenderung}).
 * „Importieren“ ({@link importAktion}) und der Hinweis auf einen offenen Import kommen aus {@code konto-import.ts}.
 */
@Component({
  selector: 'app-konto-seite',
  imports: [
    BetragPipe,
    BuchungLoeschen,
    BuchungZeile,
    Chip,
    DatumPipe,
    HinweisBox,
    InfoTitel,
    RouterLink,
    RouterOutlet,
    TextPipe,
  ],
  providers: [KontoNavigation],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-seite.html',
  styleUrl: './konto-seite.scss',
})
export class KontoSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly buchungen = inject(BuchungService);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly router = inject(Router);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly navigation = inject(KontoNavigation);

  /** Aus der Route ({@code konten/:id}). */
  readonly id = input.required<string>();

  /** Jedes „Erneut versuchen“ zählt hoch und lädt Konto und Buchungen neu. */
  private readonly stand = signal(0);

  private readonly kontoLadung = rxResource({
    params: () => ({ id: this.id(), stand: this.stand() }),
    stream: ({ params }) => this.bankkonten.abrufen(params.id),
  });
  /** Das Konto; {@code null}, solange es zum ersten Mal lädt. Der Dialog liest es von hier. */
  readonly konto: Signal<BankkontoDetailsAntwort | null> = geladen(this.kontoLadung);

  /** Was im Suchfeld steht; gefragt wird erst nach {@link SUCHE_VERZOEGERUNG}, Leeren gilt sofort. */
  protected readonly eingabe = signal('');
  /** Gesucht wird mit diesem Text; nach dem Erfassen leert die Seite ihn sofort, ohne auf die Verzögerung zu warten. */
  private readonly suchtext = signal('');
  protected readonly filter = computed(() => buchungssuche(this.suchtext(), this.format()));

  private readonly buchungLadung = rxResource({
    params: () => ({ id: this.id(), stand: this.stand(), filter: this.filter() }),
    stream: ({ params }) => this.buchungen.auflisten(params.id, params.filter ?? {}),
  });
  /** Erste Seite der Liste; bleibt stehen, während eine Suche lädt. */
  private readonly ersteSeite = geladen(this.buchungLadung);
  /** Mit „Ältere Buchungen anzeigen“ angehängte Seiten; eine neue erste Seite verwirft sie. */
  private readonly weitere = linkedSignal<BuchungslisteAntwort | null, BuchungslisteAntwort[]>({
    source: this.ersteSeite,
    computation: () => [],
  });
  protected readonly mehrLaedt = signal(false);
  private mehrAnfrage: Subscription | null = null;

  /** Nach einer Änderung im Dialog: bis wohin nachladen und wohin danach der Fokus geht. */
  private readonly ziel = signal<Nachladeziel | null>(null);

  private readonly kontoFehler = ladefehler(this.kontoLadung);
  private readonly buchungFehler = ladefehler(this.buchungLadung);
  protected readonly fehler = computed(() => this.kontoFehler() ?? this.buchungFehler());
  /** Gelöscht oder nicht (mehr) sichtbar: statt „Erneut versuchen“ zurück zur Übersicht. */
  protected readonly nichtGefunden = computed(
    () =>
      !this.kontoLadung.isLoading() && problemCode(this.kontoLadung.error()) === 'NICHT_GEFUNDEN',
  );

  protected readonly seiten = computed(() => {
    const erste = this.ersteSeite();
    return erste ? [erste, ...this.weitere()] : [];
  });
  protected readonly monate = computed<Monat[]>(() => {
    const sprache = this.sprache.aktuell();
    const format = this.format();
    return this.seiten().flatMap(({ monate, waehrung }) =>
      monate.map((antwort) => ({
        id: `monat-${antwort.monat}`,
        name: monatText(monatAus(antwort.monat), sprache),
        summe:
          antwort.summe === null ? null : geldMitVorzeichenText(antwort.summe, waehrung, format),
        antwort,
      })),
    );
  });
  protected readonly naechsterMonat = computed(() => this.seiten().at(-1)?.naechsterMonat ?? null);
  /** Mehr Treffer, als das Backend liefert: Statt zu blättern, bittet die Seite, genauer zu suchen. */
  protected readonly weitereTreffer = computed(
    () => !!this.filter() && !!this.ersteSeite()?.weitereTreffer,
  );
  /** Währung der Liste, für die Zeilen und den Dialog. */
  readonly waehrung = computed(() => this.seiten()[0]?.waehrung ?? this.konto()?.waehrung ?? '');
  /** Ohne Buchungen und ohne Suche: Leerzustand statt Kennzahlen, Suche und Liste (KO-7). */
  protected readonly leer = computed(
    () => !this.filter() && this.ersteSeite()?.monate.length === 0,
  );

  protected readonly kopfText = computed(() => {
    const konto = this.konto();
    if (!konto) {
      return '';
    }
    const teile = {
      bank: konto.bank.name,
      kontotyp: this.sprache.text(KONTOTYP_TEXT[konto.kontotyp]),
    };
    return konto.zinssatz === null
      ? this.sprache.text('finanzen.kontoseite.kopf', teile)
      : this.sprache.text('finanzen.kontoseite.kopfMitZins', {
          ...teile,
          zinssatz: prozentText(konto.zinssatz, this.format(), 2),
        });
  });
  protected readonly negativ = computed(() => {
    const kontostand = this.konto()?.kontostand;
    return !!kontostand && istNegativ(kontostand.wert);
  });
  private readonly umgebung = computed(() => ({
    text: this.sprache.text.bind(this.sprache),
    format: this.format(),
    waehrung: this.konto()?.waehrung ?? '',
  }));
  /** Sätze am Kontostand (KS-9); ohne Abweichung vom Auszug keine, dann kein Knopf. */
  protected readonly kontostandInfo = computed(() => {
    const konto = this.konto();
    return konto ? kontostandInfo(konto, this.umgebung()) : [];
  });
  /** Einnahmen und Ausgaben des letzten ganz abgedeckten Monats (KO-8, KO-9). */
  protected readonly bilanz = computed(() => {
    const konto = this.konto();
    return konto ? bilanzKennzahlen(konto, this.umgebung()) : null;
  });
  protected readonly suchePlatzhalter = computed(() =>
    this.sprache.text('finanzen.kontoseite.sucheBeispiel', {
      betrag: zahlEingabeText('86.40', this.format(), 'betrag', 2),
    }),
  );
  protected readonly bearbeitenPfad = computed(() => kontoBearbeitenPfad(this.id()));
  private readonly importieren = computed(() => {
    const konto = this.konto();
    return konto?.bearbeitbar
      ? importAktion(this.router, this.sprache.text.bind(this.sprache), konto)
      : null;
  });
  protected readonly importZiel = computed(() => this.importieren()?.zweit.ziel);
  protected readonly offenerImport = computed(() => {
    const konto = this.konto();
    return konto ? offenerImportHinweis(this.router, konto) : null;
  });

  constructor() {
    seitenaktionenMelden(() => {
      const konto = this.konto();
      const finanzen = this.sprache.text('seite.finanzen');
      return {
        titel: konto?.name ?? this.sprache.text('seite.konto'),
        pfad: { ziel: UEBERSICHT, label: null, text: finanzen },
        zurueck: {
          ziel: UEBERSICHT,
          label: this.sprache.text('aktion.zurueckZu', { seite: finanzen }),
        },
        neu: konto?.bearbeitbar
          ? {
              ziel: this.router.createUrlTree(buchungErfassenPfad(konto.id)),
              text: this.sprache.text('finanzen.buchung.erfassen'),
              ueberDerSeite: this.navigation.state,
            }
          : undefined,
        zweit: this.importieren()?.zweit,
        mehr: konto?.bearbeitbar
          ? [
              this.importieren()!.mehr,
              {
                text: this.sprache.text('finanzen.konto.bearbeiten'),
                ziel: this.router.createUrlTree(kontoBearbeitenPfad(konto.id)),
              },
            ]
          : [],
      };
    });
    toObservable(this.eingabe)
      .pipe(
        debounce((text) => (text.trim() ? timer(SUCHE_VERZOEGERUNG) : of(0))),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((text) => this.suchtext.set(text));
    // Nach einer Änderung: Seiten nachladen, bis das Ziel erreicht ist, dann den Fokus setzen.
    effect(() => {
      // mehrLaedt mitlesen: Bricht die neue erste Seite eine Anfrage ab, beginnt sie hier neu.
      const ziel = this.ziel();
      if (
        !ziel ||
        this.navigation.schliesst() ||
        this.mehrLaedt() ||
        this.buchungLadung.isLoading() ||
        this.kontoLadung.isLoading()
      ) {
        return;
      }
      const aeltester = this.monate().at(-1)?.antwort.monat ?? null;
      const naechster = this.naechsterMonat();
      untracked(() => {
        if (mehrNoetig(ziel, aeltester, naechster)) {
          this.mehrLaden(false);
        } else {
          this.ziel.set(null);
          this.fokusNachAenderung(ziel);
        }
      });
    });
    // Eine neue erste Seite (Suche, neues Konto) bricht das Nachladen ab, sonst hinge es die falsche an.
    effect(() => {
      this.ersteSeite();
      untracked(() => {
        this.mehrAnfrage?.unsubscribe();
        this.mehrLaedt.set(false);
      });
    });
  }

  protected laden(): void {
    this.stand.update((stand) => stand + 1);
  }

  /** Eine Buchung der geladenen Seiten; der Dialog öffnet sie zum Bearbeiten. */
  buchung(id: string): MonatsbuchungAntwort | null {
    for (const seite of this.seiten()) {
      for (const monat of seite.monate) {
        const buchung = monat.buchungen.find((b) => b.id === id);
        if (buchung) {
          return buchung;
        }
      }
    }
    return null;
  }

  /** Nach einer Änderung, bis alles neu geladen ist; der Dialog belegt erst danach mit dem neuen Stand vor. */
  readonly laedtNeu = computed(() => this.ziel() !== null);

  /** Ob die erste Seite geladen ist; vorher weiß der Dialog nicht, ob es die Buchung gibt. */
  readonly listeGeladen = computed(() => this.ersteSeite() !== null);

  /**
   * Nach einer Änderung im Dialog: Konto (Kontostand, Stand) und Liste neu laden, bis zum Ziel aus
   * {@link nachladeziel}; nach dem Erfassen ohne Suche, damit die neue Buchung zu sehen ist.
   */
  nachAenderung(aenderung: Aenderung): void {
    const aeltester = this.monate().at(-1)?.antwort.monat ?? null;
    if (aenderung.art === 'erfasst') {
      this.eingabe.set('');
      this.suchtext.set('');
    }
    this.ziel.set(nachladeziel(aenderung, aeltester));
    this.mehrAnfrage?.unsubscribe();
    this.mehrLaedt.set(false);
    this.laden();
  }

  /**
   * Stabil über Einfügen und Löschen, damit der Zustand einer Zeile (z. B. die offene Info-Blase) bei ihrer Buchung
   * bleibt. Nur der berechnete Anfangsbestand hat keine ID; es gibt ihn höchstens einmal je Konto.
   */
  protected schluessel(buchung: MonatsbuchungAntwort): string {
    return buchung.id ?? buchung.herkunft;
  }

  /** Bearbeitbare Buchungen haben einen Stift; nur dann rückt die Monatssumme an die Kante der Beträge. */
  protected readonly mitStift = computed(() => !!this.konto()?.bearbeitbar);

  protected bearbeiten(buchung: MonatsbuchungAntwort): void {
    if (buchung.id) {
      this.navigation.bearbeiten(this.id(), buchung.id);
    }
  }

  protected suchen(event: Event): void {
    this.eingabe.set((event.target as HTMLInputElement).value);
  }

  protected zurueck(): void {
    void this.router.navigate([UEBERSICHT]);
  }

  /**
   * „Ältere Buchungen anzeigen“; danach steht der Fokus auf dem ersten neuen Monat, denn der Knopf kann wegfallen.
   * Beim Nachladen nach einer Änderung ({@code fokus} {@code false}) setzt ihn erst das Ende.
   */
  protected mehrLaden(fokus = true): void {
    const monat = this.naechsterMonat();
    if (!monat || this.mehrLaedt()) {
      return;
    }
    this.mehrLaedt.set(true);
    this.mehrAnfrage = this.buchungen
      .auflisten(this.id(), { monat })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (seite) => {
          this.mehrLaedt.set(false);
          this.weitere.update((weitere) => [...weitere, seite]);
          if (fokus) {
            const erster = seite.monate[0]?.monat;
            afterNextRender(() => document.getElementById(`monat-${erster}`)?.focus(), {
              injector: this.injector,
            });
          }
        },
        error: (error: unknown) => {
          this.mehrLaedt.set(false);
          this.ziel.set(null);
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'gemeinsam.meldung.buchungen.aeltereFehler' },
            error,
          );
        },
      });
  }

  /**
   * Auf den Stift der Buchung (ab 901 px ist er ausgeblendet, dann auf „…“ derselben Zeile), nach dem Löschen auf die
   * Überschrift ihres Monats; die Zeile steht mittig.
   */
  private fokusNachAenderung({ fokus }: Nachladeziel): void {
    afterNextRender(
      () => {
        const monate = this.monate().map(({ antwort }) => antwort.monat);
        const monat = fokus && 'monat' in fokus ? monatFuerFokus(fokus.monat, monate) : null;
        const id =
          fokus && 'buchung' in fokus ? `stift-${fokus.buchung}` : monat ? `monat-${monat}` : null;
        const ziel = id ? document.getElementById(id) : null;
        const element =
          ziel && getComputedStyle(ziel).display === 'none'
            ? (ziel
                .closest('app-buchung-zeile')
                ?.querySelector<HTMLElement>('app-zeilenmenue .mehr') ?? ziel)
            : ziel;
        element?.scrollIntoView({ block: 'center' });
        element?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
}
