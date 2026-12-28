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
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { map } from 'rxjs';
import {
  BankAntwort,
  BankkontoDetailsAntwort,
  Feldfehler,
  Kontotyp,
  Waehrung,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { dezimalVergleichen } from '../../../core/dezimal/dezimal';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { waehrungOptionen } from '../../../core/waehrung/waehrung';
import { waehrungZeichen } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { Zahleingabe } from '../../../shared/format/zahl-eingabe';
import { Auswahl } from '../../../shared/formular/auswahl';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { ZahlFeld } from '../../../shared/formular/zahl-feld';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { inDenBlick } from '../../../shared/in-den-blick/in-den-blick';
import { KontoEingabe } from '../bankkonto.service';
import { KONTOTYP_TEXT } from '../kontotyp-texte';
import { IbanFeld } from './iban-feld';
import {
  aenderungAus,
  ANDERE_BANK,
  anfrageAus,
  bankWert,
  formularFeld,
  KontoFeld,
  kontoFehlerText,
  kontoPruefen,
  kontostandBeispiel,
  KontoWerte,
  mitZinssatz,
  werteAusKonto,
  zinssatzBeispiel,
} from './konto-werte';

const FEHLER_SPEICHERN: Nachricht = { schluessel: 'gemeinsam.meldung.bankkonto.speichernFehler' };

const KONTOTYPEN = (Object.keys(KONTOTYP_TEXT) as Kontotyp[]).map((wert) => ({
  wert,
  text: KONTOTYP_TEXT[wert],
}));

/** Zwei gleichzeitig mit derselben IBAN: Der zweite bekommt 409, für ihn ist sie dann vergeben (KA-10). */
const IBAN_VERGEBEN: Feldfehler[] = [{ feld: 'iban', code: 'IbanVergeben', parameter: {} }];

let letztesFormular = 0;

/**
 * Felder eines Bankkontos (KA-1 bis KA-12): Bank aus der Liste des Backends oder „Andere Bank …“ mit Textfeld,
 * Kontoname, Kontotyp, Zinssatz (nicht beim Girokonto), Währung (vorbelegt mit der des Haushalts) und IBAN in
 * Vierergruppen. Mit {@link konto} „Konto bearbeiten“ (KB-1): ausgefüllt mit dessen Angaben, Währung und IBAN nur
 * zum Lesen, wenn das Backend sie sperrt (KB-4, KB-8), und mit „Kontostand am …“, wenn der Nutzer ihn eingegeben hat
 * (KB-7); nach {@link stand} (409) beginnt es mit dem nächsten Stand neu, sonst bleiben die Eingaben. Inhaber und Sichtbarkeit fehlen, solange ein Haushalt aus einer Person besteht (HR-9). Fehler wie
 * in allen Formularen ({@link Formularfehler}); ohne Fehler meldet es {@link speichern}, das Speichern und die
 * Antwort liegen bei der Seite, die Fehler zurückgibt über {@link fehlerAntwort}.
 */
@Component({
  selector: 'app-konto-formular',
  imports: [ReactiveFormsModule, Auswahl, HinweisBox, IbanFeld, TextPipe, ZahlFeld],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-formular.html',
  styleUrl: './konto-formular.scss',
})
export class KontoFormular {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly sprache = inject(SpracheZustand);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  /** Die Auswahl des Backends, in seiner Reihenfolge (KA-3). */
  readonly banken = input.required<BankAntwort[]>();
  /** Die Währung des Haushalts als Vorbelegung beim Anlegen (ADR 0030 im Backend). */
  readonly vorgabeWaehrung = input<Waehrung | null>(null);
  /** Das Konto, das bearbeitet wird; {@code null} beim Anlegen. */
  readonly konto = input<BankkontoDetailsAntwort | null>(null);
  /**
   * Zählt die Seite hoch, wenn ihre Eingaben nicht mehr gelten (nach 409): Mit dem nächsten Konto beginnt das Formular
   * neu. Sonst bleiben die Eingaben, wenn ein neuer Stand desselben Kontos kommt.
   */
  readonly stand = input(0);
  readonly sendet = input(false);
  /** Fehler der letzten Anfrage, {@code null} wenn es keinen gibt. */
  readonly fehlerAntwort = input<unknown>(null);
  /** Für einen Absende-Knopf außerhalb des Formulars ({@code form}-Attribut). */
  readonly formularId = input<string | null>(null);

  readonly speichern = output<KontoEingabe>();
  readonly abbrechen = output<void>();

  protected readonly idPrefix = `konto-${++letztesFormular}`;
  protected readonly andereBank = ANDERE_BANK;
  protected readonly kontotypen = KONTOTYPEN;

  private readonly formularElement =
    viewChild.required<ElementRef<HTMLFormElement>>('formularElement');
  private readonly kontoGruppe = viewChild.required<ElementRef<HTMLElement>>('kontoGruppe');

  protected readonly formular = this.fb.group({
    bank: '',
    bankName: '',
    name: '',
    kontotyp: this.fb.control<Kontotyp | ''>(''),
    zinssatz: this.fb.control<Zahleingabe>(null),
    waehrung: this.fb.control<Waehrung | ''>(''),
    iban: '',
    kontostand: this.fb.control<Zahleingabe>(null),
  });

  private ausgangswerte = '';
  protected readonly werte = signal<KontoWerte>(this.formular.getRawValue());

  protected readonly bankOptionen = computed(() =>
    this.banken().map((bank) => ({ wert: bankWert(bank), bank })),
  );
  protected readonly waehrungen = computed(() => waehrungOptionen(this.sprache));
  protected readonly zinssatzPlatzhalter = computed(() =>
    this.sprache.text('finanzen.formular.zinssatzBeispiel', {
      beispiel: zinssatzBeispiel(this.format()),
    }),
  );

  protected readonly waehrungFest = computed(() => this.konto()?.waehrungAenderbar === false);
  protected readonly ibanFest = computed(() => this.konto()?.ibanAenderbar === false);
  /** Für das Feld zum Lesen: „EUR – Euro“ wie in der Auswahl. */
  protected readonly waehrungAnzeige = computed(() => {
    const wert = this.werte().waehrung;
    return this.waehrungen().find((option) => option.wert === wert)?.text ?? wert;
  });

  /** „Kontostand am 18.12.2026“, nur mit eingegebenem Kontostand (KB-7); der Tag steht fest. */
  protected readonly kontostandText = computed(() => {
    const eingegeben = this.konto()?.eingegebenerKontostand;
    return eingegeben
      ? this.sprache.text('finanzen.formular.kontostandAm', {
          datum: datumText(eingegeben.datum, this.format()),
        })
      : null;
  });
  protected readonly kontostandPlatzhalter = computed(() =>
    this.sprache.text('gemeinsam.zahl.beispiel', {
      beispiel: kontostandBeispiel(this.format(), this.werte().waehrung),
    }),
  );
  protected readonly einheit = computed(() =>
    waehrungZeichen(this.werte().waehrung, this.format()),
  );

  protected readonly mitBankName = computed(() => this.werte().bank === ANDERE_BANK);
  protected readonly mitZinssatz = computed(() => mitZinssatz(this.werte().kontotyp));
  /**
   * Hinweis unter der Bank, wenn sich ihre Auszüge noch nicht lesen lassen (KA-3); bei „Andere Bank …“ steht er
   * unter dem Namen, denn andere Banken haben nie lesbare Formate.
   */
  protected readonly nichtLesbar = computed(() => {
    const wert = this.werte().bank;
    const bank = this.bankOptionen().find((option) => option.wert === wert)?.bank;
    return !!bank && bank.lesbareFormate.length === 0;
  });

  private readonly fehler = new Formularfehler<KontoFeld>({
    pruefen: () => kontoPruefen(this.formular.getRawValue(), this.konto()),
    feld: (pfad) => formularFeld(pfad, this.formular.getRawValue()),
    text: (feld, fehler) =>
      kontoFehlerText(
        feld,
        fehler,
        this.format(),
        (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
        this.formular.controls.waehrung.value,
      ),
    format: this.format,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  protected readonly feldFehler = this.fehler.texte;
  protected readonly hinweis = this.fehler.hinweis;

  constructor() {
    for (const feld of Object.keys(this.formular.controls) as KontoFeld[]) {
      const control: AbstractControl = this.formular.controls[feld];
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        this.fehler.geaendert(feld);
        // Ausgeblendete Felder behalten keinen Fehler, den niemand mehr sieht.
        const w = this.formular.getRawValue();
        this.fehler.entfernen([
          ...(w.bank === ANDERE_BANK ? [] : (['bankName'] as const)),
          ...(mitZinssatz(w.kontotyp) ? [] : (['zinssatz'] as const)),
        ]);
      });
    }
    // Die Bank entscheidet, ob die IBAN passt (KA-12): Ein Fehler dazu galt der vorigen Bank.
    this.formular.controls.bank.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.fehler.geaendert('iban'));
    // Jede Änderung meldet neu, ohne distinctUntilChanged: Nach einem Neubeginn (409) meldet beginnen() direkt
    // „keine Eingaben“, und ein gemerkter alter Wert ließe die nächste Eingabe sonst unbemerkt.
    this.formular.valueChanges
      .pipe(
        map(() => JSON.stringify(this.formular.getRawValue()) !== this.ausgangswerte),
        takeUntilDestroyed(),
      )
      .subscribe((geaendert) => this.ungespeichert.melden(geaendert));
    this.formular.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.werte.set(this.formular.getRawValue()));
    this.destroyRef.onDestroy(() => this.ungespeichert.melden(false));
    // Ausgangswerte: die des Kontos oder die Vorgabe. Ein neuer Stand desselben Kontos (nach dem Löschen eines Imports)
    // bringt nur die Sperren neu; nach {@link stand} (409) ersetzt der nächste alle Eingaben.
    let vorher: BankkontoDetailsAntwort | null = null;
    let vorherStand = 0;
    effect(() => {
      const konto = this.konto();
      const stand = this.stand();
      const waehrung = this.vorgabeWaehrung();
      untracked(() => {
        if (konto === vorher && stand !== vorherStand) {
          return; // wartet auf den neuen Stand des Kontos
        }
        if (
          konto &&
          vorher &&
          konto !== vorher &&
          konto.id === vorher.id &&
          stand === vorherStand
        ) {
          this.auffrischen(vorher, konto);
        } else {
          this.beginnen(konto, waehrung);
        }
        vorher = konto;
        vorherStand = stand;
      });
    });
    effect(() => {
      const antwort = this.fehlerAntwort();
      if (antwort) {
        untracked(() => this.antwortZeigen(antwort));
      }
    });
  }

  /** Vorbelegung und Ausgangswerte zählen nicht als Änderung; Fehler zu früheren Eingaben gelten nicht mehr. */
  private beginnen(konto: BankkontoDetailsAntwort | null, waehrung: Waehrung | null): void {
    if (konto) {
      this.formular.setValue(werteAusKonto(konto), { emitEvent: false });
    } else if (waehrung) {
      this.formular.controls.waehrung.setValue(waehrung, { emitEvent: false });
    }
    this.fehler.entfernen(Object.keys(this.formular.controls) as KontoFeld[]);
    this.ausgangswerte = JSON.stringify(this.formular.getRawValue());
    this.werte.set(this.formular.getRawValue());
    this.ungespeichert.melden(false);
  }

  /**
   * Derselbe Stand mit neuen Sperren (IBAN, Währung): Alle Eingaben bleiben. „Kontostand am …“ gehört zu einem Saldo,
   * der mit dem Import fortfallen oder wieder zählen kann (IL-7, KS-12); ist es ein anderer, gilt dessen Wert, sonst
   * schriebe Speichern die alte Zahl auf einen anderen Tag.
   */
  private auffrischen(alt: BankkontoDetailsAntwort, neu: BankkontoDetailsAntwort): void {
    const vorher = alt.eingegebenerKontostand;
    const jetzt = neu.eingegebenerKontostand;
    const gleich =
      vorher && jetzt
        ? vorher.datum === jetzt.datum && dezimalVergleichen(vorher.betrag, jetzt.betrag) === 0
        : vorher === jetzt;
    if (gleich) {
      return;
    }
    const kontostand = werteAusKonto(neu).kontostand;
    this.ausgangswerte = JSON.stringify({
      ...(JSON.parse(this.ausgangswerte) as KontoWerte),
      kontostand,
    });
    // Mit valueChanges, damit die Meldung der ungespeicherten Eingaben neu rechnet.
    this.formular.controls.kontostand.setValue(kontostand);
    this.fehler.entfernen(['kontostand']);
  }

  /**
   * Fokus an die Gruppe „Konto“ oben im Formular, z. B. wenn die Karte darunter fortfällt; öffnet keine Tastatur.
   * Gescrollt wird ausdrücklich: Firefox scrollt ein fokussiertes Feldset nicht ins Bild ({@code scroll-margin} zählt mit).
   */
  fokussieren(): void {
    const gruppe = this.kontoGruppe().nativeElement;
    gruppe.focus({ preventScroll: true });
    inDenBlick(gruppe);
  }

  protected id(feld: KontoFeld): string {
    return `${this.idPrefix}-${feld}`;
  }

  protected fehlerText(feld: KontoFeld): string | null {
    return this.feldFehler().get(feld) ?? null;
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und ein Hinweis, wenn er zu sehen ist. */
  protected beschreibung(feld: KontoFeld, hinweis = false): string | null {
    const ids = [
      this.fehlerText(feld) ? `${this.id(feld)}-fehler` : null,
      hinweis ? `${this.id(feld)}-hinweis` : null,
    ];
    return ids.filter(Boolean).join(' ') || null;
  }

  protected absenden(): void {
    if (this.sendet()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    const werte = this.formular.getRawValue();
    const konto = this.konto();
    this.speichern.emit(konto ? aenderungAus(werte, konto) : anfrageAus(werte));
  }

  protected feldVerlassen(event: FocusEvent): void {
    const id = event.target instanceof HTMLElement ? event.target.id : '';
    const feld = id.startsWith(`${this.idPrefix}-`) ? id.slice(this.idPrefix.length + 1) : '';
    if (Object.hasOwn(this.formular.controls, feld)) {
      nachDemKlick(() => this.fehler.verlassen(feld as KontoFeld));
    }
  }

  private antwortZeigen(antwort: unknown): void {
    // Beim Bearbeiten heißt 409 „veraltet“; das behandelt die Seite, bevor es hier ankommt.
    const felder = !this.konto() && problemCode(antwort) === 'KONFLIKT' ? IBAN_VERGEBEN : undefined;
    if (this.fehler.antwort(antwort, felder)) {
      this.fehlerZeigen();
    } else {
      fehlerMelden(this.benachrichtigungen, FEHLER_SPEICHERN, antwort);
    }
  }

  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.formularElement().nativeElement), {
      injector: this.injector,
    });
  }
}
