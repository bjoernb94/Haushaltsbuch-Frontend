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

  it('„Ja“ ist gefährlich, außer die Seite will es primär (Art ändern)', async () => {
    const { knopf, oeffnen } = await aufbauen();
    await oeffnen();
    expect(knopf('Ja, löschen').classList).toContain('knopf-gefahr');

    const primaer = TestBed.createComponent(BestaetigenDialog);
    primaer.componentRef.setInput('offen', true);
    primaer.componentRef.setInput('titel', 'Art ändern?');
    primaer.componentRef.setInput('text', '');
    primaer.componentRef.setInput('neinText', 'Abbrechen');
    primaer.componentRef.setInput('jaText', 'Art ändern');
    primaer.componentRef.setInput('jaArt', 'primaer');
    await primaer.whenStable();
    const ja = [...(primaer.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Art ändern',
    )!;
    expect(ja.classList).toContain('knopf-primaer');
    expect(ja.classList).not.toContain('knopf-gefahr');
  });

  describe('offen bis zur Antwort (sendetText)', () => {
    @Component({
      imports: [BestaetigenDialog],
      template: `<app-bestaetigen-dialog
        [offen]="offen()"
        titel="„Haushaltskonto“ löschen?"
        text="Das Konto wird endgültig gelöscht."
        neinText="Abbrechen"
        jaText="Konto löschen"
        sendetText="Wird gelöscht …"
        [sendet]="sendet()"
        (antwort)="antworten.push($event)"
      />`,
    })
    class Wartend {
      readonly offen = signal(true);
      readonly sendet = signal(false);
      readonly antworten: boolean[] = [];
    }

    async function wartend() {
      const fixture = TestBed.createComponent(Wartend);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      const knopf = (text: string) =>
        [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
      return {
        fixture,
        host: fixture.componentInstance,
        dialog: element.querySelector('dialog')!,
        knopf,
      };
    }

    it('„Ja“ antwortet, ohne zu schließen', async () => {
      const { dialog, knopf, host } = await wartend();
      knopf('Konto löschen').click();
      expect(dialog.open).toBe(true);
      expect(host.antworten).toEqual([true]);
    });

    it('nimmt nichts an, solange die Anfrage läuft, auch kein Esc', async () => {
      const { fixture, dialog, knopf, host } = await wartend();
      host.sendet.set(true);
      await fixture.whenStable();
      const ja = knopf('Wird gelöscht …');
      expect(ja.getAttribute('aria-busy')).toBe('true');
      expect(ja.getAttribute('aria-disabled')).toBe('true');
      expect(knopf('Abbrechen').disabled).toBe(true);

      ja.click();
      const esc = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(esc);
      expect(esc.defaultPrevented).toBe(true);
      expect(host.antworten).toEqual([]);
      expect(dialog.open).toBe(true);
    });

    it('schließt, wenn die Seite die Frage zurückzieht', async () => {
      const { fixture, dialog, host } = await wartend();
      host.offen.set(false);
      await fixture.whenStable();
      expect(dialog.open).toBe(false);
    });
  });
});
