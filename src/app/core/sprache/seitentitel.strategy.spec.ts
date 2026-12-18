import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { SpracheZustand } from './sprache-zustand';

describe('SeitentitelStrategy', () => {
  afterEach(() => localStorage.clear());

  function einrichten() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'schluessel', title: 'aktion.abmelden', children: [] },
          { path: 'text', title: 'Verträge – Haushaltsbuch', children: [] },
          { path: 'ohne', children: [] },
        ]),
      ],
    });
    return {
      router: TestBed.inject(Router),
      titel: TestBed.inject(Title),
      sprache: TestBed.inject(SpracheZustand),
    };
  }

  it('übersetzt einen Schlüssel und hängt den Produktnamen an, auch nach einem Sprachwechsel', async () => {
    const { router, titel, sprache } = einrichten();
    await router.navigateByUrl('/schluessel');
    expect(titel.getTitle()).toBe('Abmelden – Haushaltsbuch');

    await sprache.wechseln('en');
    TestBed.tick();
    expect(titel.getTitle()).toBe('Sign out – Haushaltsbuch');
  });

  it('lässt einen fertigen Text, wie er ist', async () => {
    const { router, titel } = einrichten();
    await router.navigateByUrl('/text');
    expect(titel.getTitle()).toBe('Verträge – Haushaltsbuch');
  });

  it('lässt den Titel ohne title an der Route stehen', async () => {
    const { router, titel, sprache } = einrichten();
    titel.setTitle('Vorher');
    await router.navigateByUrl('/ohne');
    await sprache.wechseln('en');
    TestBed.tick();
    expect(titel.getTitle()).toBe('Vorher');
  });
});
