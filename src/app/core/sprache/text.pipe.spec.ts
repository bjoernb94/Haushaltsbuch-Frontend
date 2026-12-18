import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SpracheZustand } from './sprache-zustand';
import { TextPipe } from './text.pipe';

@Component({
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<label>Name <input /></label
    ><button type="button">{{ 'aktion.abmelden' | text }}</button>`,
})
class Gastgeber {}

describe('TextPipe', () => {
  afterEach(() => localStorage.clear());

  it('zeigt den Text und wechselt die Sprache ohne Neuaufbau, der Fokus bleibt', async () => {
    const fixture = TestBed.createComponent(Gastgeber);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const knopf = element.querySelector('button')!;
    const eingabe = element.querySelector('input')!;
    expect(knopf.textContent).toBe('Abmelden');

    eingabe.focus();
    eingabe.value = 'Max';
    await TestBed.inject(SpracheZustand).wechseln('en');
    await fixture.whenStable();

    expect(knopf.textContent).toBe('Sign out');
    expect(element.querySelector('button')).toBe(knopf);
    expect(document.activeElement).toBe(eingabe);
    expect(eingabe.value).toBe('Max');
    fixture.nativeElement.remove();
  });
});
