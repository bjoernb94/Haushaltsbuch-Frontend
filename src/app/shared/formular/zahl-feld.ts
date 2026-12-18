import {
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  OnInit,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { FormatZustand } from '../../core/sprache/format-zustand';
import {
  betragStellen,
  istLesefehler,
  Zahlart,
  Zahleingabe,
  zahlEingabeText,
  zahlLesen,
  zahlPlatzhalter,
} from '../format/zahl-eingabe';

/**
 * Zahlenfeld für Beträge und Prozent (#319): {@code <input type="text" appZahl="betrag" [waehrung]="…"
 * formControlName="betrag">}. Der Wert im Formular ist immer der gelesene ({@link Zahleingabe}), nie der Text:
 * <ul>
 *   <li>Jede Eingabe wird sofort nach dem Format gelesen ({@code zahlLesen}); was sich nicht lesen lässt, ist ein
 *   {@code Lesefehler}, den das Formular als Feldfehler zeigt.</li>
 *   <li>Beim Verlassen zeigt das Feld den Wert neu formatiert („1234,5“ → „1.234,50“), damit man sieht, wie er gelesen
 *   wurde; was sich nicht lesen ließ, bleibt stehen.</li>
 *   <li>Ein Formatwechsel (auch aus einem anderen Tab) ändert nur die Anzeige, nie den Wert. Im Feld, in dem man gerade
 *   tippt, gilt bis zum Verlassen das Format vom Betreten.</li>
 *   <li>Zwei Felder am selben Control (der Betrag ab Vertragsbeginn steht in zwei Tabs) zeigen beide den Wert.</li>
 * </ul>
 * Der Platzhalter folgt dem Format („0,00“ / „0.00“), für Prozent bleibt der des Templates.
 */
@Directive({
  selector: 'input[appZahl]',
  host: {
    inputmode: 'decimal',
    '[attr.placeholder]': 'platzhalterText()',
    '(focus)': 'betreten()',
    '(input)': 'eingabe()',
    '(blur)': 'verlassen()',
  },
})
export class ZahlFeld implements ControlValueAccessor, OnInit {
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private readonly control = inject(NgControl, { self: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly format = inject(FormatZustand).aktuell;

  /** {@code betrag} (Standard) oder {@code prozent}. */
  readonly art = input<Zahlart, Zahlart | ''>('betrag', {
    alias: 'appZahl',
    transform: (art) => art || 'betrag',
  });
  /** Währung eines Betrags: Nachkommastellen der Anzeige und des Platzhalters; leer wie zwei Stellen. */
  readonly waehrung = input('');
  /** Eigener Platzhalter, z. B. „100“ beim Anteil; sonst bei Beträgen der nach Format. */
  readonly placeholder = input<string | null>(null);

  private readonly stellen = computed(() =>
    this.art() === 'betrag' ? betragStellen(this.waehrung()) : 0,
  );

  protected readonly platzhalterText = computed(
    () =>
      this.placeholder() ??
      (this.art() === 'betrag' ? zahlPlatzhalter(this.format(), this.stellen()) : null),
  );

  private wert: Zahleingabe = null;
  /** Das Format beim Betreten; gilt beim Tippen, bis man das Feld verlässt. */
  private leseformat: string | null = null;
  private onChange: (wert: Zahleingabe) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    this.control.valueAccessor = this;
    // Format, Art oder Währung gewechselt: nur die Anzeige.
    effect(() => {
      this.format();
      this.stellen();
      untracked(() => this.zeigen());
    });
  }

  ngOnInit(): void {
    // Hat ein anderes Feld am selben Control den Wert geändert, bekommt dieses kein writeValue.
    this.control.valueChanges?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((wert) => {
      if (!this.leseformat) {
        this.wert = (wert ?? null) as Zahleingabe;
        this.zeigen();
      }
    });
  }

  writeValue(wert: Zahleingabe | undefined): void {
    this.wert = wert ?? null;
    this.zeigen();
  }

  registerOnChange(fn: (wert: Zahleingabe) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(gesperrt: boolean): void {
    this.element.disabled = gesperrt;
  }

  protected betreten(): void {
    this.leseformat ??= this.format();
  }

  protected eingabe(): void {
    this.wert = zahlLesen(this.element.value, this.leseformat ?? this.format(), this.art());
    this.onChange(this.wert);
  }

  protected verlassen(): void {
    this.leseformat = null;
    this.zeigen();
    this.onTouched();
  }

  /** Den Wert im Format zeigen; nicht, solange man tippt. */
  private zeigen(): void {
    if (this.leseformat) {
      return;
    }
    const wert = this.wert;
    this.element.value =
      wert === null
        ? ''
        : istLesefehler(wert)
          ? wert.text
          : zahlEingabeText(wert, this.format(), this.art(), this.stellen());
  }
}
