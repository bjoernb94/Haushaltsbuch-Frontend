import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { Zahlart, Zahleingabe } from '../format/zahl-eingabe';
import { ZahlFeld } from './zahl-feld';

@Component({
  imports: [ReactiveFormsModule, ZahlFeld],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <input id="a" type="text" [appZahl]="art()" [waehrung]="waehrung()" [formControl]="wert" />
    <input id="b" type="text" appZahl [waehrung]="waehrung()" [formControl]="wert" />
    <input id="p" type="text" appZahl="prozent" placeholder="100" [formControl]="prozent" />
  `,
})
class Gastgeber {
  readonly wert = new FormControl<Zahleingabe>(null);
  readonly prozent = new FormControl<Zahleingabe>(null);
  readonly art = signal<Zahlart>('betrag');
  readonly waehrung = signal('EUR');
}

describe('ZahlFeld', () => {
  let fixture: ComponentFixture<Gastgeber>;
  let gastgeber: Gastgeber;
  let format: FormatZustand;

  const feld = (id: string) => fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;

  /** Tippen wie im Browser: Fokus, Text, input; ohne Verlassen. */
  function tippen(id: string, text: string): void {
    const input = feld(id);
    input.dispatchEvent(new Event('focus'));
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function verlassen(id: string): void {
    feld(id).dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    format = TestBed.inject(FormatZustand);
    fixture = TestBed.createComponent(Gastgeber);
    gastgeber = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('liest jede Eingabe sofort nach dem Format, das Control hält die Zahl', () => {
    tippen('a', '1.234');
    expect(gastgeber.wert.value).toBe('1234');
    tippen('a', '1.234,5');
    expect(gastgeber.wert.value).toBe('1234.5');
    expect(feld('a').value).toBe('1.234,5');
  });

  it('zeigt den Wert beim Verlassen neu formatiert, mit den Stellen der Währung', () => {
    tippen('a', '1234,5');
    verlassen('a');
    expect(feld('a').value).toBe('1.234,50');

    gastgeber.waehrung.set('ISK');
    fixture.detectChanges();
    tippen('a', '12500');
    verlassen('a');
    expect(feld('a').value).toBe('12.500');
  });

  it('lässt stehen, was sich nicht lesen ließ, und meldet es als Lesefehler', () => {
    tippen('a', '12.50');
    verlassen('a');
    expect(feld('a').value).toBe('12.50');
    expect(gastgeber.wert.value).toEqual({ lesefehler: 'unlesbar', text: '12.50' });

    tippen('a', '1,234');
    expect(gastgeber.wert.value).toEqual({
      lesefehler: 'mehrdeutig',
      text: '1,234',
      gemeint: '1234',
    });
  });

  it('ein Formatwechsel ändert nur die Anzeige, nie den Wert', () => {
    tippen('a', '1234,5');
    verlassen('a');
    format.uebernehmen('en-GB');
    fixture.detectChanges();
    expect(feld('a').value).toBe('1,234.50');
    expect(gastgeber.wert.value).toBe('1234.5');
    expect(feld('a').placeholder).toBe('0.00');
  });

  it('liest im Feld, in dem man tippt, bis zum Verlassen mit dem Format vom Betreten', () => {
    tippen('a', '1.234');
    format.uebernehmen('en-GB');
    fixture.detectChanges();
    expect(feld('a').value).toBe('1.234');

    tippen('a', '1.234,5');
    expect(gastgeber.wert.value).toBe('1234.5');
    verlassen('a');
    expect(feld('a').value).toBe('1,234.50');

    tippen('a', '1,234.5');
    expect(gastgeber.wert.value).toBe('1234.5');
  });

  it('zwei Felder am selben Control zeigen beide jede Eingabe', () => {
    tippen('a', '19,9');
    expect(feld('b').value).toBe('19,90');
    verlassen('a');
    tippen('b', 'abc');
    verlassen('b');
    expect(feld('a').value).toBe('abc');
  });

  it('zeigt einen gesetzten Wert im Format, leer bleibt leer', () => {
    gastgeber.wert.setValue('586.80');
    fixture.detectChanges();
    expect(feld('a').value).toBe('586,80');
    gastgeber.wert.setValue(null);
    fixture.detectChanges();
    expect(feld('a').value).toBe('');
  });

  it('Platzhalter nach Format, Prozent mit eigenem und ohne Tausendertrenner', () => {
    expect(feld('a').placeholder).toBe('0,00');
    expect(feld('a').getAttribute('inputmode')).toBe('decimal');
    expect(feld('p').placeholder).toBe('100');

    tippen('p', '33,3');
    expect(gastgeber.prozent.value).toBe('33.3');
    tippen('p', '1.000');
    expect(gastgeber.prozent.value).toEqual({ lesefehler: 'unlesbar', text: '1.000' });
  });

  it('wechselt die Art, ohne den Wert zu ändern (Erhöhung in % oder Betrag)', () => {
    tippen('a', '2,5');
    verlassen('a');
    expect(feld('a').value).toBe('2,50');
    gastgeber.art.set('prozent');
    fixture.detectChanges();
    expect(feld('a').value).toBe('2,5');
    expect(gastgeber.wert.value).toBe('2.5');
  });

  it('sperrt das Feld mit dem Control', () => {
    gastgeber.wert.disable();
    fixture.detectChanges();
    expect(feld('a').disabled).toBe(true);
  });
});
