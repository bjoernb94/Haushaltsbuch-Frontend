import { Directive, ElementRef, inject } from '@angular/core';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { ibanGruppiert } from './konto-werte';

/**
 * IBAN-Feld: {@code <input type="text" appIban formControlName="iban">}. Schreibt die Eingabe beim Tippen in
 * Vierergruppen und Großbuchstaben ({@link ibanGruppiert}); der Wert im Formular ist der gruppierte Text. Die
 * Schreibmarke bleibt hinter demselben Zeichen, auch wenn man in der Mitte tippt oder löscht.
 */
@Directive({
  selector: 'input[appIban]',
  host: {
    autocapitalize: 'characters',
    spellcheck: 'false',
    '(input)': 'eingabe()',
    '(blur)': 'onTouched()',
  },
})
export class IbanFeld implements ControlValueAccessor {
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (wert: string) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  constructor() {
    inject(NgControl, { self: true }).valueAccessor = this;
  }

  writeValue(wert: string | null | undefined): void {
    this.element.value = ibanGruppiert(wert ?? '');
  }

  registerOnChange(fn: (wert: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(gesperrt: boolean): void {
    this.element.disabled = gesperrt;
  }

  protected eingabe(): void {
    const roh = this.element.value;
    const gruppiert = ibanGruppiert(roh);
    if (gruppiert !== roh) {
      const marke = this.element.selectionStart ?? roh.length;
      const zeichenDavor = roh.slice(0, marke).replace(/\s+/g, '').length;
      this.element.value = gruppiert;
      const neu = markeNach(gruppiert, zeichenDavor);
      this.element.setSelectionRange(neu, neu);
    }
    this.onChange(gruppiert);
  }
}

/** Die Stelle im gruppierten Text hinter dem n-ten Zeichen ohne Leerzeichen. */
function markeNach(gruppiert: string, zeichen: number): number {
  let gezaehlt = 0;
  for (let i = 0; i < gruppiert.length; i++) {
    if (gezaehlt === zeichen) {
      return i;
    }
    if (gruppiert[i] !== ' ') {
      gezaehlt++;
    }
  }
  return gruppiert.length;
}
