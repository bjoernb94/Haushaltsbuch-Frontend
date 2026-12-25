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
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { debounce, distinctUntilChanged, of, Subscription, timer } from 'rxjs';
import { BuchungslisteAntwort, BuchungsmonatAntwort } from '../../../core/api/api';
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
import { monatText } from '../../../shared/format/monat';
import { prozentText } from '../../../shared/format/prozent';
import { zahlEingabeText } from '../../../shared/format/zahl-eingabe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../bankkonto.service';
import { BuchungService } from '../buchung.service';
import { kontoBearbeitenPfad } from '../finanzen-pfade';
import { KONTOTYP_TEXT } from '../kontotyp-texte';
import { buchungssuche, SUCHE_VERZOEGERUNG } from './buchung-suche';
import { BuchungZeile, monatAus } from './buchung-zeile';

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
 * anderen Mitglieds ({@code bearbeitbar} {@code false}) ist nur zum Ansehen da, mit „Konto von …“.
 * „Buchung erfassen“ und „Importieren“ kommen mit #351 und #352.
 */
@Component({
  selector: 'app-konto-seite',
  imports: [BetragPipe, BuchungZeile, Chip, DatumPipe, HinweisBox, RouterLink, TextPipe],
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

  /** Aus der Route ({@code konten/:id}). */
  readonly id = input.required<string>();

  /** Jedes „Erneut versuchen“ zählt hoch und lädt Konto und Buchungen neu. */
  private readonly stand = signal(0);

  private readonly kontoLadung = rxResource({
    params: () => ({ id: this.id(), stand: this.stand() }),
    stream: ({ params }) => this.bankkonten.abrufen(params.id),
  });
  protected readonly konto = geladen(this.kontoLadung);

  /** Was im Suchfeld steht; gefragt wird erst nach {@link SUCHE_VERZOEGERUNG}, Leeren gilt sofort. */
  protected readonly eingabe = signal('');
  private readonly suchtext = toSignal(
    toObservable(this.eingabe).pipe(
      debounce((text) => (text.trim() ? timer(SUCHE_VERZOEGERUNG) : of(0))),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );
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
  protected readonly suchePlatzhalter = computed(() =>
    this.sprache.text('finanzen.kontoseite.sucheBeispiel', {
      betrag: zahlEingabeText('86.40', this.format(), 'betrag', 2),
    }),
  );
  protected readonly bearbeitenPfad = computed(() => kontoBearbeitenPfad(this.id()));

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
        mehr: konto?.bearbeitbar
          ? [
              {
                text: this.sprache.text('finanzen.konto.bearbeiten'),
                ziel: this.router.createUrlTree(kontoBearbeitenPfad(konto.id)),
              },
            ]
          : [],
      };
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

  protected suchen(event: Event): void {
    this.eingabe.set((event.target as HTMLInputElement).value);
  }

  protected zurueck(): void {
    void this.router.navigate([UEBERSICHT]);
  }

  /** „Ältere Buchungen anzeigen“; danach steht der Fokus auf dem ersten neuen Monat, denn der Knopf kann wegfallen. */
  protected mehrLaden(): void {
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
          const erster = seite.monate[0]?.monat;
          afterNextRender(() => document.getElementById(`monat-${erster}`)?.focus(), {
            injector: this.injector,
          });
        },
        error: (error: unknown) => {
          this.mehrLaedt.set(false);
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'gemeinsam.meldung.buchungen.aeltereFehler' },
            error,
          );
        },
      });
  }
}
