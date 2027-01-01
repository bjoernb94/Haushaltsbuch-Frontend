import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { KategorieAntwort, Komponente } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { ungespeichertGuard } from '../../../core/ungespeichert/ungespeichert.guard';
import { KategorieDialog } from './kategorie-dialog';
import { KategorienSeite } from './kategorien-seite';
import { TEST_KATALOG } from './kategorien-testdaten';

export const warte = () => new Promise((fertig) => setTimeout(fertig));

export function problem(status: number, code: string, felder: object[] = []) {
  return new HttpErrorResponse({ status, error: { code, felder } });
}

/** Gibt es in jsdom nicht. */
export function dialogeSimulieren() {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
}

type Dienst = Record<keyof KategorieService, ReturnType<typeof vi.fn>>;

/**
 * Seite und Formular unter ihren Routen, mit simuliertem Dienst: {@code abrufen} liefert den aktuellen Katalog,
 * Ändern und Löschen antworten mit Erfolg, solange der Test nichts anderes setzt.
 */
export async function kategorienAufbauen({
  katalog = TEST_KATALOG as readonly KategorieAntwort[],
  komponenten = ['VERTRAGSUEBERSICHT', 'FINANZUEBERSICHT'] as Komponente[],
  url = '/einstellungen/kategorien',
} = {}) {
  const melden = vi.fn();
  const stand = { katalog: [...katalog] };
  const dienst: Dienst = {
    abrufen: vi.fn((): Observable<KategorieAntwort[]> => of(stand.katalog)),
    anlegen: vi.fn((anfrage: object) => of({ ...katalog[0], ...anfrage, id: 'neu' })),
    aendern: vi.fn((id: string, aenderung: object) =>
      of({ ...stand.katalog.find((k) => k.id === id), ...aenderung }),
    ),
    loeschen: vi.fn(() => of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'einstellungen', children: [] },
          {
            path: 'einstellungen/kategorien',
            component: KategorienSeite,
            children: [
              { path: '', children: [] },
              { path: 'neu', component: KategorieDialog, canDeactivate: [ungespeichertGuard] },
              {
                path: ':kategorieId',
                component: KategorieDialog,
                canDeactivate: [ungespeichertGuard],
              },
            ],
          },
        ],
        withComponentInputBinding(),
      ),
      { provide: Benachrichtigungen, useValue: { melden } },
      { provide: KategorieService, useValue: dienst },
      { provide: HaushaltZustand, useValue: { komponenten: signal(komponenten) } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await TestBed.inject(Router).navigateByUrl(url);
  await harness.fixture.whenStable();
  const element = harness.routeNativeElement!;
  const stabil = async () => {
    await harness.fixture.whenStable();
    await warte();
    await harness.fixture.whenStable();
  };
  const knopf = (text: string, wurzel: ParentNode = element) =>
    [...wurzel.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
    );
  const namen = () =>
    [...element.querySelectorAll('app-kategorie-zeile .name')].map((n) => n.textContent?.trim());
  const offeneDialoge = () =>
    [...element.querySelectorAll('dialog')].filter((d) => d.open) as HTMLDialogElement[];
  const menue = async (kategorie: string, eintrag: string) => {
    knopf(`Aktionen für ${kategorie}`)!.click();
    await stabil();
    knopf(eintrag, element.querySelector('[role=menu]')!)!.click();
    await stabil();
  };
  return {
    harness,
    element,
    stabil,
    knopf,
    namen,
    offeneDialoge,
    menue,
    melden,
    dienst,
    stand,
    router: TestBed.inject(Router),
  };
}
