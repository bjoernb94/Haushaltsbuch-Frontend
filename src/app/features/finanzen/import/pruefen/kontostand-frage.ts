import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import {
  Feldfehler,
  KontoimportEntscheidungen,
  Kontostandbestaetigung,
  KontostandfrageAntwort,
} from '../../../../core/api/api';
import { anfragePruefen, nachkommastellenPruefen } from '../../../../core/pruefung/pruefung';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { Chip } from '../../../../shared/chip/chip';
import { geldText, waehrungZeichen } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import {
  betragStellen,
  istLesefehler,
  Zahleingabe,
  zahlEingabeText,
  zahlWert,
} from '../../../../shared/format/zahl-eingabe';
import { fehlerFokussieren, Formularfehler } from '../../../../shared/formular/formularfehler';
import { betragFehlerText, lesefehlerPruefen } from '../../../../shared/formular/zahl-fehler';
import { ZahlFeld } from '../../../../shared/formular/zahl-feld';

type Feld = 'kontostandBetrag' | 'kontostandAntwort';

/** Die Antworten zum Kontostand, wie sie in Entscheidungen und Übernahme stehen. */
export type Kontostandentscheidung = Pick<
  KontoimportEntscheidungen,
  'kontostandAntwort' | 'kontostandBetrag'
>;

/**
 * Frage nach dem Kontostand (KS-3, „Wie viel Geld war auf dem Konto?“) oder Vergleich mit der Banking-App (KS-13,
 * „Waren am … auf dem Konto?“). Zeigt die gespeicherten Antworten aus der Vorschau; jede lesbare Änderung meldet
 * {@link geaendert}, die Seite schickt sie verzögert ans Backend. Beim Vergleich ohne Pflicht ist „Ja“ vorgewählt,
 * gesendet wird es aber erst, wenn der Nutzer es wählt: Die Voreinstellung allein bestätigt keinen Kontostand.
 */
@Component({
  selector: 'app-kontostand-frage',
  imports: [Chip, ReactiveFormsModule, TextPipe, ZahlFeld],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kontostand-frage.html',
  styleUrl: './kontostand-frage.scss',
})
export class KontostandFrage implements OnInit {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  readonly frage = input.required<KontostandfrageAntwort>();
  readonly waehrung = input.required<string>();
  /** Eine Antwort hat sich geändert und lässt sich senden ({@link entscheidung}). */
  readonly geaendert = output<void>();

  private readonly fb = inject(FormBuilder);
  protected readonly formular = this.fb.group({
    antwort: this.fb.control<Kontostandbestaetigung | null>(null),
    betrag: this.fb.control<Zahleingabe>(null),
  });
  /** Die gewählte Antwort; ein Signal, damit das Feld bei „Nein“ erscheint. */
  private readonly gewaehlteAntwort = signal<Kontostandbestaetigung | null>(null);

  protected readonly vergleich = computed(() => this.frage().art === 'VERGLEICH');
  protected readonly mitFeld = computed(
    () => !this.vergleich() || this.gewaehlteAntwort() === 'NEIN',
  );

  protected readonly datum = computed(() => datumText(this.frage().datum, this.format()));
  protected readonly berechnet = computed(() => {
    const b = this.frage().berechnet;
    return b ? geldText(b, this.waehrung(), this.format()) : '';
  });
  protected readonly luecke = computed(() => {
    const { fehltVon, fehltBis } = this.frage();
    return fehltVon && fehltBis
      ? this.sprache.text('finanzen.import.pruefen.vergleich.luecke', {
          von: datumText(fehltVon, this.format()),
          bis: datumText(fehltBis, this.format()),
        })
      : null;
  });
  protected readonly einheit = computed(() => waehrungZeichen(this.waehrung(), this.format()));
  private readonly beispiel = computed(() =>
    zahlEingabeText('1250', this.format(), 'betrag', betragStellen(this.waehrung())),
  );
  protected readonly platzhalter = computed(() =>
    this.sprache.text('finanzen.import.pruefen.frage.platzhalter', { beispiel: this.beispiel() }),
  );

  private readonly fehler = new Formularfehler<Feld>({
    pruefen: () => this.pruefen(),
    feld: (pfad) =>
      pfad === 'kontostandBetrag' || pfad === 'kontostandAntwort' ? pfad : undefined,
    text: (feld, f) =>
      feld === 'kontostandAntwort'
        ? this.sprache.text('finanzen.import.pruefen.vergleich.waehlen')
        : f.code === 'NotNull'
          ? this.sprache.text('finanzen.import.pruefen.frage.fehlt', { beispiel: this.beispiel() })
          : betragFehlerText(f, this.format(), betragStellen(this.waehrung()), (s, p) =>
              this.sprache.text(s, p),
            ),
    format: this.format,
    uebersetzen: (s, p) => this.sprache.text(s, p),
  });

  protected fehlerText(feld: Feld): string | null {
    return this.fehler.text(feld);
  }

  ngOnInit(): void {
    const { antwort, antwortPflicht, betrag } = this.frage();
    const vorgewaehlt = antwort ?? (this.vergleich() && !antwortPflicht ? 'JA' : null);
    this.formular.setValue({ antwort: vorgewaehlt, betrag }, { emitEvent: false });
    this.gewaehlteAntwort.set(vorgewaehlt);
    this.formular.controls.antwort.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((wert) => {
        this.gewaehlteAntwort.set(wert);
        this.fehler.geaendert('kontostandAntwort');
        // Bei „Ja“ gilt der berechnete Betrag; ein eingegebener wäre nur verwirrend, wenn man wieder „Nein“ wählt.
        if (wert === 'JA') {
          this.formular.controls.betrag.setValue(null, { emitEvent: false });
          this.fehler.entfernen(['kontostandBetrag']);
        } else if (wert === 'NEIN') {
          // Wie im Canvas: Wer „Nein“ wählt, gibt gleich den Betrag aus der Banking-App ein.
          setTimeout(() =>
            this.element.querySelector<HTMLInputElement>('#kontostand-betrag')?.focus(),
          );
        }
        this.geaendert.emit();
      });
    this.formular.controls.betrag.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((wert) => {
        this.fehler.geaendert('kontostandBetrag');
        if (!istLesefehler(wert)) {
          this.geaendert.emit();
        }
      });
  }

  protected verlassen(): void {
    this.fehler.verlassen('kontostandBetrag');
  }

  /** Was gesendet wird; {@code null}, solange sich der Betrag nicht lesen lässt. */
  entscheidung(): Kontostandentscheidung | null {
    const { antwort, betrag } = this.formular.getRawValue();
    if (istLesefehler(betrag)) {
      return null;
    }
    if (!this.vergleich()) {
      return { kontostandAntwort: null, kontostandBetrag: zahlWert(betrag) };
    }
    const gewaehlt = this.formular.controls.antwort.dirty || this.frage().antwort !== null;
    const kontostandAntwort: Kontostandbestaetigung | null = gewaehlt ? antwort : null;
    return {
      kontostandAntwort,
      kontostandBetrag: kontostandAntwort === 'NEIN' ? zahlWert(betrag) : null,
    };
  }

  /** Vor dem Import: prüft alles; mit Fehler {@code false} und der Fokus aufs erste Feld mit Fehler. */
  absenden(): boolean {
    if (this.fehler.absenden()) {
      return true;
    }
    this.fokussieren();
    return false;
  }

  /** 400 {@code VALIDIERUNG} des Backends; {@code false}, wenn kein Fehler zu einem Feld passt. */
  antwort(error: unknown): boolean {
    if (!this.fehler.antwort(error)) {
      return false;
    }
    this.fokussieren();
    return true;
  }

  private fokussieren(): void {
    // Nach dem Zeichnen: Feld oder Fehlertext erscheinen erst mit dem Fehler.
    setTimeout(() => fehlerFokussieren(this.element));
  }

  private pruefen(): Feldfehler[] {
    const { antwort, betrag } = this.formular.getRawValue();
    if (this.vergleich() && antwort === null && this.frage().antwortPflicht) {
      return [{ feld: 'kontostandAntwort', code: 'NotNull', parameter: {} }];
    }
    if (!this.mitFeld()) {
      return [];
    }
    const lesefehler = lesefehlerPruefen('kontostandBetrag', betrag);
    if (lesefehler.length) {
      return lesefehler;
    }
    const wert = zahlWert(betrag);
    if (wert === null) {
      return [{ feld: 'kontostandBetrag', code: 'NotNull', parameter: {} }];
    }
    return [
      ...anfragePruefen('KontoimportEntscheidungen', { kontostandBetrag: wert }),
      ...nachkommastellenPruefen('kontostandBetrag', wert, this.waehrung()),
    ];
  }
}
