import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, NEVER, of, Subject, throwError } from 'rxjs';
import { ProfilAntwort } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Sitzung } from '../../../core/sitzung/sitzung';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { HaushaltEinrichtenSeite } from './haushalt-einrichten-seite';

const problem = (status: number, code: string, felder?: unknown) =>
  new HttpErrorResponse({
    status,
    headers: undefined,
    error: { code, ...(felder ? { felder } : {}) },
  });

describe('HaushaltEinrichtenSeite', () => {
  const melden = vi.fn();
  const abmelden = vi.fn();
  let fixture: ComponentFixture<HaushaltEinrichtenSeite>;
  let element: HTMLElement;
  let haushaltEinrichten: ReturnType<typeof vi.fn>;
  let router: Router;
  let systemstatus: BehaviorSubject<Systemstatus>;

  const nutzer = signal<ProfilAntwort | null>(null);

  beforeEach(async () => {
    nutzer.set({
      vorname: 'Max',
      name: 'Muster',
      email: 'max@beispiel.de',
      sprache: 'de',
      format: 'de-DE',
      version: 0,
    });
    haushaltEinrichten = vi.fn(() => of(undefined));
    melden.mockClear();
    abmelden.mockClear();
    systemstatus = new BehaviorSubject<Systemstatus>({
      backend: true,
      datenbank: true,
      anmeldeserver: true,
    });
    await TestBed.configureTestingModule({
      imports: [HaushaltEinrichtenSeite],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            nutzer,
          },
        },
        { provide: HaushaltZustand, useValue: { einrichten: haushaltEinrichten } },
        { provide: Sitzung, useValue: { abmelden } },
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(HaushaltEinrichtenSeite);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const waehrung = () => element.querySelector<HTMLSelectElement>('#haushalt-waehrung')!;
  const karten = () => [...element.querySelectorAll<HTMLInputElement>('.karte input')];
  const knopf = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const hinweis = () =>
    element.querySelector('[data-fehlerbox] [role="alert"]')?.textContent?.trim();
  const komponentenFehler = () =>
    element.querySelector('#haushalt-komponenten-fehler')?.textContent?.trim();

  const titel = () =>
    [...element.querySelectorAll('.karte-titel')].map((t) => t.textContent?.trim());

  /** Schaltet die Karte mit diesem Titel um (wählt sie oder wählt sie ab). */
  async function komponenteWaehlen(name: string) {
    const karte = [...element.querySelectorAll('label.karte')].find(
      (l) => l.querySelector('.karte-titel')?.textContent?.trim() === name,
    );
    karte!.querySelector('input')!.click();
    await fixture.whenStable();
  }

  async function absenden() {
    knopf().click();
    await fixture.whenStable();
  }

  it('zeigt Schritt 2 mit EUR vorbelegt, allen Währungen und der E-Mail-Adresse', () => {
    expect(element.querySelector('.schritt')?.textContent).toBe('Schritt 2 von 2');
    expect(waehrung().value).toBe('EUR');
    expect(waehrung().options).toHaveLength(13);
    expect(waehrung().options[1].textContent).toBe('USD – US-Dollar');
    expect(waehrung().getAttribute('aria-describedby')).toBe('haushalt-waehrung-hilfe');
    expect(karten()).toHaveLength(4);
    expect(element.querySelector('.wechsel')?.textContent).toContain(
      'Angemeldet als max@beispiel.de.',
    );
  });

  it('nennt die Komponenten wie im Menü, wählt die verfügbaren vor und kennzeichnet die übrigen', () => {
    expect(titel()).toEqual(['Finanzübersicht', 'Verträge', 'Versorgungsverträge', 'Portfolio']);
    expect(karten().map((k) => k.checked)).toEqual([true, true, false, false]);
    const chips = [...element.querySelectorAll('label.karte')].map(
      (l) => l.querySelector('app-chip')?.textContent?.trim() ?? null,
    );
    expect(chips).toEqual([null, null, 'Demnächst verfügbar', 'Demnächst verfügbar']);
    expect(element.textContent).toContain(
      'Wähle die Währung und die Komponenten, die du nutzen möchtest.',
    );
  });

  it('verlangt mindestens eine Komponente, Fokus auf die Auswahl', async () => {
    await komponenteWaehlen('Finanzübersicht');
    await komponenteWaehlen('Verträge');
    await absenden();

    expect(hinweis()).toBe('Bitte prüfe die markierten Felder.');
    expect(komponentenFehler()).toBe('Bitte wähle mindestens eine Komponente aus.');
    expect(element.querySelector('.karten')?.classList).toContain('ungueltig');
    expect(karten()[0].getAttribute('aria-describedby')).toBe('haushalt-komponenten-fehler');
    await vi.waitFor(() => expect(document.activeElement).toBe(karten()[0]));
    expect(haushaltEinrichten).not.toHaveBeenCalled();

    // Mit Fehler prüft jede Änderung sofort neu.
    await komponenteWaehlen('Portfolio');
    expect(komponentenFehler()).toBeUndefined();
  });

  it('prüft die Auswahl erst, wenn man sie verlässt, nicht zwischen den Karten', async () => {
    const [erste, zweite] = karten();
    // „Finanzübersicht“ und „Verträge“ abwählen: nichts mehr gewählt
    erste.click();
    zweite.click();
    zweite.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: erste }));
    await fixture.whenStable();
    expect(komponentenFehler()).toBeUndefined();

    erste.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: knopf() }));
    await fixture.whenStable();
    expect(komponentenFehler()).toBe('Bitte wähle mindestens eine Komponente aus.');
    expect(hinweis()).toBeUndefined();
  });

  it('richtet den Haushalt ein und geht danach zur Startseite', async () => {
    const antwort = new Subject<void>();
    haushaltEinrichten.mockReturnValue(antwort);
    waehrung().value = 'CHF';
    waehrung().dispatchEvent(new Event('change'));
    await komponenteWaehlen('Portfolio');
    await absenden();

    expect(haushaltEinrichten).toHaveBeenCalledWith({
      waehrung: 'CHF',
      komponenten: ['FINANZUEBERSICHT', 'VERTRAGSUEBERSICHT', 'PORTFOLIO'],
    });
    expect(knopf().disabled).toBe(true);
    expect(knopf().textContent?.trim()).toBe('Haushalt wird eingerichtet …');

    antwort.next();
    antwort.complete();
    await fixture.whenStable();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/start');
  });

  it('meldet andere Fehler als Toast, die Auswahl bleibt', async () => {
    haushaltEinrichten.mockReturnValue(throwError(() => problem(502, 'UNBEKANNT')));
    await komponenteWaehlen('Portfolio');
    await absenden();

    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.haushalt.einrichtenFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(hinweis()).toBeUndefined();
    expect(karten()[3].checked).toBe(true);
    expect(knopf().disabled).toBe(false);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('zeigt Feldfehler des Backends an der Auswahl', async () => {
    haushaltEinrichten.mockReturnValue(
      throwError(() =>
        problem(400, 'VALIDIERUNG', [{ feld: 'komponenten', code: 'NotEmpty', parameter: {} }]),
      ),
    );
    await komponenteWaehlen('Portfolio');
    await absenden();

    expect(komponentenFehler()).toBe('Bitte wähle mindestens eine Komponente aus.');
    expect(melden).not.toHaveBeenCalled();
  });

  it('zeigt Feldfehler des Backends an der Währung', async () => {
    haushaltEinrichten.mockReturnValue(
      throwError(() =>
        problem(400, 'VALIDIERUNG', [
          { feld: 'waehrung', code: 'ErlaubteWaehrung', parameter: { waehrungen: ['EUR'] } },
        ]),
      ),
    );
    await komponenteWaehlen('Portfolio');
    await absenden();

    expect(element.querySelector('#haushalt-waehrung-fehler')?.textContent?.trim()).toBeTruthy();
    expect(waehrung().getAttribute('aria-invalid')).toBe('true');
    expect(melden).not.toHaveBeenCalled();
  });

  it('ohne Nutzer und vor dem ersten Systemstatus: weder E-Mail-Adresse noch Statusleiste', async () => {
    nutzer.set(null);
    TestBed.inject(SystemstatusService).beobachten = () => NEVER;
    const neu = TestBed.createComponent(HaushaltEinrichtenSeite);
    await neu.whenStable();
    const el = neu.nativeElement as HTMLElement;
    expect(el.querySelector('.wechsel')).toBeNull();
    expect(el.querySelector('app-systemstatus-leiste')).toBeNull();
  });

  it('sperrt das Einrichten, solange ein Dienst fehlt', async () => {
    systemstatus.next({ backend: true, datenbank: false, anmeldeserver: true });
    await fixture.whenStable();

    expect(hinweis()).toBe('Einrichten gerade nicht möglich.');
    expect(knopf().disabled).toBe(true);
  });

  it('meldet über die Sitzung ab', async () => {
    element.querySelector<HTMLButtonElement>('.wechsel button')!.click();
    expect(abmelden).toHaveBeenCalled();
  });
});
