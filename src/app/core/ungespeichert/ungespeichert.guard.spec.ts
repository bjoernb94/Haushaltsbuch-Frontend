import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { UngespeicherteEingaben } from './ungespeicherte-eingaben';
import { ungespeichertGuard } from './ungespeichert.guard';

@Component({ template: '' })
class Leer {}

describe('ungespeichertGuard', () => {
  let router: Router;
  let eingaben: UngespeicherteEingaben;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'formular', component: Leer, canDeactivate: [ungespeichertGuard] },
          { path: 'anderswo', component: Leer },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    eingaben = TestBed.inject(UngespeicherteEingaben);
    await router.navigateByUrl('/formular');
  });

  afterEach(() => eingaben.melden(false));

  it('lässt ohne ungespeicherte Eingaben gehen, ohne zu fragen', async () => {
    expect(await router.navigateByUrl('/anderswo')).toBe(true);
    expect(eingaben.frageOffen()).toBe(false);
    expect(router.url).toBe('/anderswo');
  });

  it('fragt mit ungespeicherten Eingaben; „Weiter bearbeiten“ bleibt auf der Seite', async () => {
    eingaben.melden(true);
    const navigation = router.navigateByUrl('/anderswo');
    await vi.waitFor(() => expect(eingaben.frageOffen()).toBe(true));

    eingaben.antworten(false);
    expect(await navigation).toBe(false);
    expect(router.url).toBe('/formular');
    expect(eingaben.vorhanden()).toBe(true);
  });

  it('„Verwerfen“ verlässt die Seite und vergisst die Eingaben', async () => {
    eingaben.melden(true);
    const navigation = router.navigateByUrl('/anderswo');
    await vi.waitFor(() => expect(eingaben.frageOffen()).toBe(true));

    eingaben.antworten(true);
    expect(await navigation).toBe(true);
    expect(router.url).toBe('/anderswo');
    expect(eingaben.vorhanden()).toBe(false);
  });
});
