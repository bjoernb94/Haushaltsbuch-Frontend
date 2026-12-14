import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BestaetigenDialog } from './bestaetigen-dialog';

@Component({
  imports: [BestaetigenDialog],
  template: `<app-bestaetigen-dialog
    [offen]="offen()"
    titel="„Kfz“ löschen?"
    text="Das lässt sich nicht rückgängig machen."
    neinText="Abbrechen"
    jaText="Ja, löschen"
    (antwort)="antworten.push($event); offen.set(false)"
  />`,
})
class Host {
  readonly offen = signal(false);
  readonly antworten: boolean[] = [];
}

const naechsteTask = () => new Promise((fertig) => setTimeout(fertig));

describe('BestaetigenDialog', () => {
  beforeEach(() => {
    // Gibt es in jsdom nicht; wie im Browser meldet das Schließen `close` erst in einer eigenen Task.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      if (this.open) {
        this.open = false;
        setTimeout(() => this.dispatchEvent(new Event('close')));
      }
    };
  });

  async function aufbauen() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const dialog = () => element.querySelector('dialog')!;
    const knopf = (text: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
    const oeffnen = async () => {
      fixture.componentInstance.offen.set(true);
      await fixture.whenStable();
    };
    return { fixture, host: fixture.componentInstance, dialog, knopf, oeffnen };
  }

  it('öffnet modal mit Titel und Text als Beschriftung', async () => {
    const { dialog, oeffnen } = await aufbauen();
    expect(dialog().open).toBe(false);
    await oeffnen();

    expect(dialog().open).toBe(true);
    const titel = document.getElementById(dialog().getAttribute('aria-labelledby')!);
    const text = document.getElementById(dialog().getAttribute('aria-describedby')!);
    expect(dialog().contains(titel)).toBe(true);
    expect(titel?.textContent).toBe('„Kfz“ löschen?');
    expect(text?.textContent).toBe('Das lässt sich nicht rückgängig machen.');
  });

  it('hat je Dialog eigene IDs', async () => {
    const a = await aufbauen();
    const b = await aufbauen();
    expect(a.dialog().getAttribute('aria-labelledby')).not.toBe(
      b.dialog().getAttribute('aria-labelledby'),
    );
  });

  it('„Ja“ schließt und antwortet ja', async () => {
    const { fixture, dialog, knopf, oeffnen, host } = await aufbauen();
    await oeffnen();
    knopf('Ja, löschen').click();
    expect(dialog().open).toBe(false);
    expect(host.antworten).toEqual([true]);

    // Danach meldet das Schließen selbst noch „nein“; die Seite hat die Frage da schon beantwortet.
    await naechsteTask();
    await fixture.whenStable();
    expect(host.antworten).toEqual([true, false]);
  });

  it('„Abbrechen“ und Esc (Schließen durch den Browser) antworten nein', async () => {
    const { fixture, dialog, knopf, oeffnen, host } = await aufbauen();
    await oeffnen();
    knopf('Abbrechen').click();
    expect(dialog().open).toBe(false);
    expect(host.antworten).toEqual([false]);
    await naechsteTask();

    host.antworten.length = 0;
    await oeffnen();
    dialog().close();
    await naechsteTask();
    await fixture.whenStable();
    expect(host.antworten).toEqual([false]);
  });

  it('schließt, wenn die Seite die Frage zurückzieht', async () => {
    const { fixture, dialog, oeffnen, host } = await aufbauen();
    await oeffnen();
    host.offen.set(false);
    await fixture.whenStable();
    expect(dialog().open).toBe(false);
  });
});
