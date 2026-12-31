import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Blaetterrichtung, KontoWischen } from './konto-wischen';

@Component({
  imports: [KontoWischen],
  template: `<section [appKontoWischen]="aktiv()" (gewischt)="gewischt.push($event)"></section>`,
})
class Gastgeber {
  readonly aktiv = signal(true);
  readonly gewischt: Blaetterrichtung[] = [];
}

function zeiger(typ: string, x: number, y: number, angaben: PointerEventInit = {}) {
  return new PointerEvent(typ, {
    clientX: x,
    clientY: y,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    bubbles: true,
    ...angaben,
  });
}

describe('KontoWischen', () => {
  let schmal: boolean;

  function erstellen() {
    window.matchMedia = vi.fn((abfrage: string) => ({
      matches: abfrage === '(max-width: 900px)' && schmal,
    })) as unknown as typeof window.matchMedia;
    const fixture = TestBed.createComponent(Gastgeber);
    fixture.detectChanges();
    const flaeche = fixture.nativeElement.querySelector('section') as HTMLElement;
    const wischen = (dx: number, dy: number, ende: PointerEventInit = {}) => {
      flaeche.dispatchEvent(zeiger('pointerdown', 200, 300));
      flaeche.dispatchEvent(zeiger('pointerup', 200 + dx, 300 + dy, ende));
    };
    return { fixture, flaeche, wischen, gewischt: fixture.componentInstance.gewischt };
  }

  beforeEach(() => {
    schmal = true;
  });

  it('blättert nach links zum nächsten, nach rechts zum vorigen Monat', () => {
    const { wischen, gewischt } = erstellen();
    wischen(-80, 10);
    wischen(80, -10);
    expect(gewischt).toEqual(['vor', 'zurueck']);
  });

  it('zählt ab 60 px und mindestens 1,5-mal so weit waagerecht wie senkrecht', () => {
    const { wischen, gewischt } = erstellen();
    wischen(-59, 0);
    wischen(-90, 61);
    expect(gewischt).toEqual([]);
    wischen(-60, 0);
    wischen(-90, 60);
    expect(gewischt).toEqual(['vor', 'vor']);
  });

  it('zählt nicht, wenn der Browser die Geste zum Scrollen übernimmt', () => {
    const { flaeche, gewischt } = erstellen();
    flaeche.dispatchEvent(zeiger('pointerdown', 200, 300));
    flaeche.dispatchEvent(zeiger('pointercancel', 200, 300));
    flaeche.dispatchEvent(zeiger('pointerup', 100, 300));
    expect(gewischt).toEqual([]);
  });

  it('reagiert nur auf einen Finger, nicht auf Maus oder einen zweiten Finger', () => {
    const { flaeche, gewischt } = erstellen();
    flaeche.dispatchEvent(zeiger('pointerdown', 200, 300, { pointerType: 'mouse' }));
    flaeche.dispatchEvent(zeiger('pointerup', 100, 300, { pointerType: 'mouse' }));
    flaeche.dispatchEvent(zeiger('pointerdown', 200, 300));
    flaeche.dispatchEvent(zeiger('pointerdown', 250, 300, { pointerId: 2, isPrimary: false }));
    flaeche.dispatchEvent(zeiger('pointerup', 100, 300));
    expect(gewischt).toEqual([]);
  });

  it('blättert nur bis 900 px', () => {
    schmal = false;
    const { wischen, gewischt } = erstellen();
    wischen(-80, 0);
    expect(gewischt).toEqual([]);
  });

  it('lässt senkrechtes Scrollen und Zoomen beim Browser; abgeschaltet (Suche) weder Geste noch touch-action', () => {
    const { fixture, flaeche, wischen, gewischt } = erstellen();
    expect(flaeche.style.touchAction).toBe('pan-y pinch-zoom');
    fixture.componentInstance.aktiv.set(false);
    fixture.detectChanges();
    expect(flaeche.style.touchAction).toBe('');
    wischen(-80, 0);
    expect(gewischt).toEqual([]);
  });
});
