import { signal } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ProfilAntwort } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { UNTERSEITE_STATE } from '../unterseite';
import { KontoService } from './konto.service';
import { ProfilSeite } from './profil-seite';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Mustermann',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

describe('ProfilSeite', () => {
  let systemstatus: BehaviorSubject<Systemstatus>;

  beforeEach(() => {
    systemstatus = new BehaviorSubject<Systemstatus>({
      backend: true,
      datenbank: true,
      anmeldeserver: true,
    });
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });

  async function seite(state: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'einstellungen', children: [] },
          { path: 'einstellungen/profil', component: ProfilSeite },
        ]),
        { provide: AuthService, useValue: { nutzer: signal(MAX) } },
        {
          provide: KontoService,
          useValue: {
            datenexport: () =>
              of({ status: 'KEINER', angefordertAm: null, erneutMoeglichAb: null }),
          },
        },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/einstellungen/profil', { state });
    await harness.fixture.whenStable();
    return harness.routeNativeElement!;
  }

  it('zeigt Initialen, Name und E-Mail und die persönlichen Angaben', async () => {
    const element = await seite();
    expect(element.querySelector('h1')?.textContent).toBe('Profil');
    expect(element.querySelector('.initialen')?.textContent).toBe('MM');
    expect(element.querySelector('.name')?.textContent).toBe('Max Mustermann');
    expect(element.querySelector('.email')?.textContent).toBe('max@beispiel.de');
    expect(element.querySelector('section h2')?.textContent).toBe('Persönliche Angaben');
    const felder = [...element.querySelectorAll('.feld')].map((f) => [
      f.querySelector('dt')?.textContent,
      f.querySelector('dd')?.textContent,
    ]);
    expect(felder).toEqual([
      ['Vorname', 'Max'],
      ['Nachname', 'Mustermann'],
      ['E-Mail-Adresse', 'max@beispiel.de'],
    ]);
  });

  it('meldet Titel, Pfad und „Zurück“ vorwärts zu den Einstellungen, wenn direkt aufgerufen', async () => {
    await seite();
    const zurueck = {
      ziel: '/einstellungen',
      label: 'Zurück zu Einstellungen',
      text: 'Einstellungen',
      verlauf: false,
    };
    expect(TestBed.inject(Seitenaktionen).aktionen()).toEqual({
      titel: 'Profil',
      pfad: { ...zurueck, label: null },
      zurueck,
      schmal: true,
    });
  });

  it('geht von den Einstellungen aus geöffnet im Verlauf zurück', async () => {
    await seite(UNTERSEITE_STATE);
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen.zurueck?.verlauf).toBe(true);
    expect(aktionen.pfad?.verlauf).toBe(true);
  });

  it('„Konto löschen“ öffnet die Rückfrage', async () => {
    const element = await seite();
    const konto = element.querySelector('section[aria-labelledby="profil-konto"]')!;
    expect(konto.querySelector('h2')?.textContent).toBe('Konto');
    const knopf = konto.querySelector<HTMLButtonElement>('.knopf-entfernen')!;
    expect(knopf.textContent?.trim()).toBe('Konto löschen');
    expect(element.querySelector('app-konto-loeschen-dialog')).toBeNull();
    knopf.click();
    await TestBed.inject(Router).navigated;
    await new Promise((r) => setTimeout(r));
    expect(element.querySelector('app-konto-loeschen-dialog dialog')).not.toBeNull();
  });

  it('fehlt ein Dienst, ist nur „Konto löschen“ gesperrt, mit Hinweis', async () => {
    systemstatus.next({ backend: true, datenbank: false, anmeldeserver: true });
    const element = await seite();
    expect(element.querySelector<HTMLButtonElement>('.knopf-entfernen')!.disabled).toBe(true);
    expect(element.querySelector<HTMLButtonElement>('app-datenexport button')!.disabled).toBe(
      false,
    );
    expect(element.querySelector('.gesperrt')?.textContent).toBe(
      'Löschen ist gerade nicht möglich.',
    );
  });
});
