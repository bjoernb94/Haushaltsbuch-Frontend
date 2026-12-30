import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, Subject } from 'rxjs';
import { geladen, ladefehler } from './ladezustand';

describe('Ladezustand', () => {
  /** Jede Anfrage ein eigener Subject, den der Test beantwortet. */
  function ladung() {
    const anfragen: Subject<string>[] = [];
    const stand = signal(0);
    const resource = TestBed.runInInjectionContext(() =>
      rxResource({
        params: () => stand(),
        stream: (): Observable<string> => {
          const anfrage = new Subject<string>();
          anfragen.push(anfrage);
          return anfrage;
        },
      }),
    );
    const weiter = async () => {
      TestBed.inject(ApplicationRef).tick();
      await Promise.resolve();
      TestBed.inject(ApplicationRef).tick();
    };
    return {
      resource,
      anfragen,
      daten: geladen(resource),
      fehler: TestBed.runInInjectionContext(() => ladefehler(resource)),
      neu: () => stand.update((n) => n + 1),
      weiter,
    };
  }

  it('ist vor der ersten Antwort ohne Daten und ohne Fehler', async () => {
    const l = ladung();
    await l.weiter();
    expect(l.daten()).toBeNull();
    expect(l.fehler()).toBeNull();
  });

  it('lässt den bisherigen Stand stehen, während mit neuen params geladen wird', async () => {
    const l = ladung();
    await l.weiter();
    l.anfragen[0].next('alt');
    await l.weiter();
    expect(l.daten()).toBe('alt');

    l.neu();
    await l.weiter();
    expect(l.resource.value()).toBeUndefined();
    expect(l.daten()).toBe('alt');

    l.anfragen[1].next('neu');
    await l.weiter();
    expect(l.daten()).toBe('neu');
  });

  it('nennt den Grund eines Fehlers, behält die Daten und ist beim neuen Versuch ohne Fehler', async () => {
    const l = ladung();
    await l.weiter();
    l.anfragen[0].next('alt');
    await l.weiter();
    // Wie das Template beim Zeichnen: Nur ein gelesener Stand bleibt stehen.
    expect(l.daten()).toBe('alt');

    l.neu();
    await l.weiter();
    l.anfragen[1].error(new HttpErrorResponse({ status: 0 }));
    await l.weiter();
    expect(l.fehler()).toEqual({
      grund: 'Der Server ist gerade nicht erreichbar.',
      fehlerId: null,
    });
    expect(l.daten()).toBe('alt');

    l.resource.reload();
    await l.weiter();
    expect(l.fehler()).toBeNull();
  });

  it('nennt bei einem unerwarteten Fehler die Fehler-ID', async () => {
    const l = ladung();
    await l.weiter();
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    l.anfragen[0].error(
      new HttpErrorResponse({ status: 500, error: { code: 'INTERNER_FEHLER', traceId } }),
    );
    await l.weiter();
    expect(l.fehler()).toEqual({
      grund: 'Es ist ein unerwarteter Fehler aufgetreten.',
      fehlerId: traceId,
    });
  });
});
