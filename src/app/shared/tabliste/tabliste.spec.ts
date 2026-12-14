import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Tab, Tabliste } from './tabliste';

@Component({
  imports: [Tabliste],
  template: `<app-tabliste
    [tabs]="tabs()"
    [aktiv]="aktiv()"
    label="Bereiche"
    idPrefix="test"
    panelId="test-panel"
    (waehlen)="aktiv.set($event)"
  />`,
})
class Host {
  readonly tabs = signal<Tab[]>([
    { key: 'allgemein', label: 'Allgemein' },
    { key: 'kosten', label: 'Kosten', fehler: 1 },
    { key: 'laufzeit', label: 'Laufzeit', fehler: 3 },
  ]);
  readonly aktiv = signal('allgemein');
}

describe('Tabliste', () => {
  async function aufbauen() {
    const fixture = TestBed.createComponent(Host);
    // Fokus nur im Dokument.
    document.body.appendChild(fixture.nativeElement);
    onTestFinished(() => (fixture.nativeElement as HTMLElement).remove());
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const tabs = () => [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const taste = async (index: number, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      tabs()[index].dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    return { fixture, element, tabs, taste, host: fixture.componentInstance };
  }

  it('beschriftet Liste und Tabs nach dem ARIA-Muster, nur der aktive in der Tab-Reihenfolge', async () => {
    const { element, tabs } = await aufbauen();
    const liste = element.querySelector('app-tabliste')!;
    expect(liste.getAttribute('role')).toBe('tablist');
    expect(liste.getAttribute('aria-label')).toBe('Bereiche');
    expect(tabs().map((t) => t.id)).toEqual(['test-allgemein', 'test-kosten', 'test-laufzeit']);
    expect(tabs().map((t) => t.getAttribute('aria-controls'))).toEqual(Array(3).fill('test-panel'));
    expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });

  it('zählt Fehler je Tab, für Screenreader in Worten', async () => {
    const { tabs } = await aufbauen();
    expect(tabs()[0].querySelector('.zaehler')).toBeNull();
    expect(tabs()[1].querySelector('.zaehler')?.textContent).toBe('1');
    expect(tabs()[1].querySelector('.sr-only')?.textContent).toBe(', 1 Fehler');
    expect(tabs()[2].querySelector('.sr-only')?.textContent).toBe(', 3 Fehler');
  });

  it('wählt per Klick', async () => {
    const { fixture, tabs, host } = await aufbauen();
    tabs()[2].click();
    await fixture.whenStable();
    expect(host.aktiv()).toBe('laufzeit');
    expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
  });

  it('Pfeiltasten wählen und fokussieren, auch über das Ende hinaus', async () => {
    const { tabs, taste, host } = await aufbauen();
    expect((await taste(0, 'ArrowRight')).defaultPrevented).toBe(true);
    expect(host.aktiv()).toBe('kosten');
    expect(document.activeElement).toBe(tabs()[1]);

    await taste(1, 'ArrowLeft');
    await taste(0, 'ArrowLeft');
    expect(host.aktiv()).toBe('laufzeit');
    expect(document.activeElement).toBe(tabs()[2]);

    await taste(2, 'ArrowRight');
    expect(host.aktiv()).toBe('allgemein');
  });

  it('Pos1 und Ende springen zum ersten und letzten Tab', async () => {
    const { tabs, taste, host } = await aufbauen();
    await taste(0, 'End');
    expect(host.aktiv()).toBe('laufzeit');
    expect(document.activeElement).toBe(tabs()[2]);
    await taste(2, 'Home');
    expect(host.aktiv()).toBe('allgemein');
    expect(document.activeElement).toBe(tabs()[0]);
  });

  it('andere Tasten bleiben beim Browser', async () => {
    const { taste, host } = await aufbauen();
    const event = await taste(0, 'Tab');
    expect(event.defaultPrevented).toBe(false);
    expect(host.aktiv()).toBe('allgemein');
  });
});
