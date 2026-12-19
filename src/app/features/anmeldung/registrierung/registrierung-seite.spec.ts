import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { AuthService } from '../../../core/auth/auth.service';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { Passwortregel } from '../../../core/api/api';
import { RegistrierungSeite } from './registrierung-seite';

const RICHTLINIE: Passwortregel[] = [
  { code: 'Size', parameter: { min: 8 } },
  { code: 'NichtEmail', parameter: {} },
  { code: 'Ziffern', parameter: { min: 1 } },
  { code: 'Grossbuchstaben', parameter: { min: 1 } },
  { code: 'Kleinbuchstaben', parameter: { min: 1 } },
  { code: 'Sonderzeichen', parameter: { min: 1 } },
  { code: 'PasswortHistorie', parameter: { anzahl: 3 } },
];

describe('RegistrierungSeite', () => {
  const melden = vi.fn();
  let fixture: ComponentFixture<RegistrierungSeite>;
  let element: HTMLElement;
  let registrieren: ReturnType<typeof vi.fn>;
  let passwortrichtlinie: ReturnType<typeof vi.fn>;
  let router: Router;
  let systemstatus: BehaviorSubject<Systemstatus>;

  beforeEach(async () => {
    registrieren = vi.fn(() => of(true));
    passwortrichtlinie = vi.fn(() => of(RICHTLINIE));
    melden.mockClear();
    systemstatus = new BehaviorSubject<Systemstatus>({
      backend: true,
      datenbank: true,
      anmeldeserver: true,
    });
    await TestBed.configureTestingModule({
      imports: [RegistrierungSeite],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { registrieren, passwortrichtlinie } },
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(RegistrierungSeite);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const feld = (id: string) => element.querySelector<HTMLInputElement>('#' + id)!;

  async function ausfuellen(werte: Partial<Record<string, string>>) {
    for (const [id, wert] of Object.entries(werte)) {
      feld(id).value = wert!;
      feld(id).dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  }

  async function absenden() {
    element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
  }

  async function gueltigAusfuellen() {
    await ausfuellen({
      'reg-email': 'max@beispiel.de',
      'reg-passwort': 'Geheim12!',
      'reg-name': 'Muster',
      'reg-vorname': 'Max',
    });
  }

  const hinweis = () =>
    element.querySelector('[data-fehlerbox] [role="alert"]')?.textContent?.trim();
  const ungueltig = (id: string) => feld(id).getAttribute('aria-invalid') === 'true';
  const feldfehler = (id: string) => element.querySelector(`#${id}-fehler`)?.textContent?.trim();
  const knopf = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  it('zeigt nach dem Absenden die Fehler an den Feldern, Fokus aufs erste', async () => {
    await ausfuellen({ 'reg-email': 'max@beispiel.de', 'reg-passwort': 'kurz' });
    expect(ungueltig('reg-name')).toBe(false);

    await absenden();

    expect(hinweis()).toBe('Bitte prüfe die markierten Felder.');
    expect(ungueltig('reg-email')).toBe(false);
    expect(feldfehler('reg-passwort')).toBe('Das Passwort erfüllt noch nicht alle Regeln.');
    expect(feldfehler('reg-name')).toBe('Bitte gib deinen Nachnamen ein.');
    expect(feldfehler('reg-vorname')).toBe('Bitte gib deinen Vornamen ein.');
    expect(element.querySelector('.karten')).toBeNull();
    expect(feld('reg-passwort').getAttribute('aria-describedby')).toBe(
      'reg-passwort-fehler reg-passwort-regeln',
    );
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('reg-passwort'));
    expect(registrieren).not.toHaveBeenCalled();

    // Ein Fehler verschwindet, sobald das Feld passt; die Box bleibt, solange andere Fehler haben.
    await ausfuellen({ 'reg-name': 'Muster', 'reg-email': 'max@beispiel' });
    expect(ungueltig('reg-name')).toBe(false);
    expect(ungueltig('reg-email')).toBe(false);
    expect(hinweis()).toBe('Bitte prüfe die markierten Felder.');
    // Die E-Mail-Adresse prüft die Regel aus der OpenAPI.
    await absenden();
    expect(feldfehler('reg-email')).toBe('Bitte gib eine gültige E-Mail-Adresse ein.');
  });

  it('prüft ein geändertes Feld beim Verlassen', async () => {
    await ausfuellen({ 'reg-passwort': 'geheim' });
    feld('reg-passwort').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await fixture.whenStable();
    expect(feldfehler('reg-passwort')).toBe('Das Passwort erfüllt noch nicht alle Regeln.');
    expect(feldfehler('reg-name')).toBeUndefined();
    expect(hinweis()).toBeUndefined();
  });

  it('hakt die Passwortregeln der Richtlinie beim Tippen ab, in der Reihenfolge des Designs', async () => {
    const regeln = () =>
      [...element.querySelectorAll('#reg-passwort-regeln li')].map((li) => [
        li.querySelector('span')?.textContent,
        li.className,
      ]);
    expect(regeln().every(([, zustand]) => zustand === 'offen')).toBe(true);

    await ausfuellen({ 'reg-passwort': 'Geheim1' });

    expect(regeln()).toEqual([
      ['Mindestens 8 Zeichen', 'verletzt'],
      ['Ein Großbuchstabe', 'erfuellt'],
      ['Ein Kleinbuchstabe', 'erfuellt'],
      ['Eine Zahl', 'erfuellt'],
      ['Ein Sonderzeichen', 'verletzt'],
      ['Nicht deine E-Mail-Adresse', 'erfuellt'],
      ['Keines deiner letzten 3 Passwörter', 'offen'],
    ]);
  });

  describe('Passwortrichtlinie', () => {
    /** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
    async function neuOeffnen(warten = true) {
      fixture.destroy();
      fixture = TestBed.createComponent(RegistrierungSeite);
      element = fixture.nativeElement as HTMLElement;
      if (warten) {
        await fixture.whenStable();
      } else {
        fixture.detectChanges();
      }
    }

    it('sperrt das Absenden, solange sie lädt', async () => {
      const laden = new Subject<Passwortregel[]>();
      passwortrichtlinie.mockReturnValue(laden);
      await neuOeffnen(false);

      expect(element.querySelector('#reg-passwort-regeln')?.textContent?.trim()).toBe(
        'Anforderungen werden geladen …',
      );
      expect(knopf().disabled).toBe(true);

      laden.next(RICHTLINIE);
      await fixture.whenStable();
      expect(element.querySelectorAll('#reg-passwort-regeln li')).toHaveLength(7);
      expect(knopf().disabled).toBe(false);
    });

    it('zeigt einen Ladefehler mit „Erneut versuchen“ und sperrt das Absenden', async () => {
      passwortrichtlinie.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      await neuOeffnen();

      expect(element.querySelector('#reg-passwort-regeln')?.textContent).toContain(
        'Die Anforderungen an das Passwort konnten nicht geladen werden. Der Server ist gerade nicht erreichbar.',
      );
      expect(knopf().disabled).toBe(true);

      passwortrichtlinie.mockReturnValue(of(RICHTLINIE));
      [...element.querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === 'Erneut versuchen')!
        .click();
      await fixture.whenStable();

      expect(element.querySelectorAll('#reg-passwort-regeln li')).toHaveLength(7);
      expect(knopf().disabled).toBe(false);
    });

    it('lädt neu, sobald ein fehlender Dienst wieder da ist', async () => {
      passwortrichtlinie.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({ status: 503, error: { code: 'KEYCLOAK_NICHT_ERREICHBAR' } }),
        ),
      );
      systemstatus.next({ backend: true, datenbank: true, anmeldeserver: false });
      await neuOeffnen();
      expect(passwortrichtlinie).toHaveBeenCalledTimes(2);

      passwortrichtlinie.mockReturnValue(of(RICHTLINIE));
      systemstatus.next({ backend: true, datenbank: true, anmeldeserver: true });
      await fixture.whenStable();

      expect(passwortrichtlinie).toHaveBeenCalledTimes(3);
      expect(knopf().disabled).toBe(false);
    });
  });

  it('registriert und geht zu Schritt 2, Haushalt einrichten', async () => {
    await gueltigAusfuellen();
    await absenden();

    expect(registrieren).toHaveBeenCalledWith({
      email: 'max@beispiel.de',
      passwort: 'Geheim12!',
      name: 'Muster',
      vorname: 'Max',
      sprache: 'de',
      format: 'de-DE',
    });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/haushalt-einrichten');
  });

  it('schickt zum Login, wenn die automatische Anmeldung scheitert', async () => {
    registrieren.mockReturnValue(of(false));
    await gueltigAusfuellen();
    await absenden();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
    await vi.waitFor(() =>
      expect(melden).toHaveBeenCalledWith({
        art: 'erfolg',
        titel: { schluessel: 'gemeinsam.meldung.konto.angelegt' },
        text: { schluessel: 'gemeinsam.meldung.konto.angelegtText' },
      }),
    );
  });

  it('zeigt eine vergebene E-Mail-Adresse am Feld', async () => {
    registrieren.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'EMAIL_BEREITS_VERGEBEN' } }),
      ),
    );
    await gueltigAusfuellen();
    await absenden();

    expect(hinweis()).toBe('Bitte prüfe die markierten Felder.');
    expect(feldfehler('reg-email')).toBe('Für diese E-Mail-Adresse gibt es bereits ein Konto.');
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('reg-email'));

    await ausfuellen({ 'reg-email': 'moritz@beispiel.de' });
    expect(feldfehler('reg-email')).toBeUndefined();
    expect(hinweis()).toBeUndefined();
  });

  it('zeigt einen Verstoß gegen die Passwortrichtlinie von Keycloak am Feld', async () => {
    registrieren.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              code: 'VALIDIERUNG',
              felder: [{ feld: 'passwort', code: 'NichtGesperrt', parameter: {} }],
            },
          }),
      ),
    );
    await gueltigAusfuellen();
    await absenden();

    expect(feldfehler('reg-passwort')).toBe(
      'Das Passwort ist zu leicht zu erraten. Bitte wähle ein anderes.',
    );
  });

  it('zeigt bei einer Ablehnung den eigenen Text statt detail', async () => {
    registrieren.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { code: 'REGISTRIERUNG_ABGELEHNT', detail: 'Invalid password.' },
          }),
      ),
    );
    await gueltigAusfuellen();
    await absenden();

    expect(hinweis()).toBe(
      'Das Konto konnte mit diesen Daten nicht angelegt werden. Bitte prüfe deine Eingaben, vor allem das Passwort.',
    );
    expect(ungueltig('reg-passwort')).toBe(false);
  });

  it('markiert die Felder eines Validierungsfehlers', async () => {
    registrieren.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              code: 'VALIDIERUNG',
              felder: [
                { feld: 'email', code: 'Email', parameter: {} },
                { feld: 'name', code: 'Size', parameter: { max: 255 } },
                { feld: 'unbekannt', code: 'NotNull', parameter: {} },
              ],
            },
          }),
      ),
    );
    await gueltigAusfuellen();
    await absenden();

    expect(hinweis()).toBe('Bitte prüfe die markierten Felder.');
    expect(feldfehler('reg-email')).toBe('Bitte gib eine gültige E-Mail-Adresse ein.');
    expect(feldfehler('reg-name')).toBe('Höchstens 255 Zeichen.');
    expect(ungueltig('reg-vorname')).toBe(false);

    await ausfuellen({ 'reg-name': 'Muster' });
    expect(ungueltig('reg-name')).toBe(false);
    expect(ungueltig('reg-email')).toBe(true);
    await ausfuellen({ 'reg-email': 'max@beispiel.de' });
    expect(hinweis()).toBeUndefined();
  });

  it('meldet einen Fehler ohne Code als Fehler-Toast, auch bei Status 409', async () => {
    registrieren.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'x' } })),
    );
    await gueltigAusfuellen();
    await absenden();

    expect(hinweis()).toBeUndefined();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.konto.anlegenFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.unerwartet' },
    });
    expect(ungueltig('reg-email')).toBe(false);
  });

  it('meldet nicht erreichbares Keycloak als Fehler-Toast', async () => {
    registrieren.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 503, error: { code: 'KEYCLOAK_NICHT_ERREICHBAR' } }),
      ),
    );
    await gueltigAusfuellen();
    await absenden();

    expect(hinweis()).toBeUndefined();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.konto.anlegenFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(ungueltig('reg-email')).toBe(false);
  });

  it('sperrt das Formular, wenn ein Dienst fehlt', async () => {
    systemstatus.next({ backend: true, datenbank: true, anmeldeserver: false });
    await fixture.whenStable();

    expect(hinweis()).toBe('Registrierung gerade nicht möglich.');
    expect(element.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    expect(element.textContent).toContain('Anmeldeserver nicht erreichbar');

    await gueltigAusfuellen();
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(registrieren).not.toHaveBeenCalled();
  });

  it('sendet nur einmal, solange die Registrierung läuft', async () => {
    registrieren.mockReturnValue(new Subject<boolean>());
    await gueltigAusfuellen();
    await absenden();
    // Der Knopf ist gesperrt, Enter im Feld sendet das Formular trotzdem ab.
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(registrieren).toHaveBeenCalledTimes(1);
  });

  it('prüft nichts, wenn ein Knopf oder ein Symbol den Fokus verliert', async () => {
    await ausfuellen({ 'reg-passwort': 'geheim' });
    for (const ziel of [knopf(), element.querySelector('form svg')!]) {
      ziel.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    }
    await fixture.whenStable();
    expect(feldfehler('reg-passwort')).toBeUndefined();
  });
});
