import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Auswahlleiste } from './auswahlleiste';

@Component({
  imports: [Auswahlleiste],
  template: `<app-auswahlleiste
    beschriftung="Auswahl von Buchungen"
    [anzahl]="anzahl()"
    [gesamt]="gesamt()"
    (beenden)="beendet = beendet + 1"
    (alle)="alle.push($event)"
    ><button type="button" class="handlung-knopf">Zuordnen</button></app-auswahlleiste
  >`,
})
class Rahmen {
  readonly anzahl = signal(0);
  readonly gesamt = signal(3);
  beendet = 0;
  alle: boolean[] = [];
}

describe('Auswahlleiste', () => {
  async function aufbauen() {
    const fixture = TestBed.createComponent(Rahmen);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const leiste = element.querySelector<HTMLElement>('app-auswahlleiste')!;
    const alleKnopf = () => leiste.querySelector<HTMLButtonElement>('button.alle');
    return { fixture, rahmen: fixture.componentInstance, leiste, alleKnopf };
  }

  it('ist eine Region mit Namen, Anzahl als Status und der Handlung der Seite', async () => {
    const { leiste } = await aufbauen();
    expect(leiste.getAttribute('role')).toBe('region');
    expect(leiste.getAttribute('aria-label')).toBe('Auswahl von Buchungen');
    expect(leiste.hasAttribute('data-toasts-unten')).toBe(true);
    expect(leiste.hasAttribute('data-fuss')).toBe(true);
    expect(leiste.querySelector('[role="status"]')?.textContent?.trim()).toBe('0 ausgewählt');
    expect(leiste.querySelector('.handlung .handlung-knopf')).not.toBeNull();
    expect(leiste.querySelector('#auswahl-beenden')?.getAttribute('aria-label')).toBe(
      'Auswahl beenden',
    );
  });

  it('wechselt von „Alle auswählen“ zu „Keine auswählen“, ab zwei wählbaren', async () => {
    const { fixture, rahmen, alleKnopf } = await aufbauen();
    expect(alleKnopf()?.getAttribute('aria-label')).toBe('Alle auswählen');
    alleKnopf()!.click();
    rahmen.anzahl.set(3);
    await fixture.whenStable();
    expect(alleKnopf()?.getAttribute('aria-label')).toBe('Keine auswählen');
    alleKnopf()!.click();
    expect(rahmen.alle).toEqual([true, false]);

    rahmen.gesamt.set(1);
    await fixture.whenStable();
    expect(alleKnopf()).toBeNull();
  });

  it('beendet über × und Esc, nicht wenn Esc schon behandelt ist; fokus() setzt den Fokus auf ×', async () => {
    const { fixture, rahmen, leiste } = await aufbauen();
    document.body.appendChild(fixture.nativeElement);
    const beenden = leiste.querySelector<HTMLButtonElement>('#auswahl-beenden')!;
    beenden.click();
    const esc = () =>
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    leiste.dispatchEvent(esc());
    const behandelt = esc();
    behandelt.preventDefault();
    leiste.dispatchEvent(behandelt);
    expect(rahmen.beendet).toBe(2);

    fixture.debugElement.children[0].componentInstance.fokus();
    expect(document.activeElement).toBe(beenden);
    document.body.replaceChildren();
  });
});
