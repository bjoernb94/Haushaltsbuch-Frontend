import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { LoginSeite } from './login-seite';

describe('LoginSeite', () => {
  let fixture: ComponentFixture<LoginSeite>;
  let element: HTMLElement;
  let anmelden: ReturnType<typeof vi.fn>;
  let navigiert: ReturnType<typeof vi.spyOn>;
  let systemstatus: BehaviorSubject<Systemstatus>;
  const melden = vi.fn();

  beforeEach(async () => {
    anmelden = vi.fn(() => of(undefined));
    melden.mockReset();
    systemstatus = new BehaviorSubject<Systemstatus>({
      backend: true,
      datenbank: true,
      anmeldeserver: true,
    });
    await TestBed.configureTestingModule({
      imports: [LoginSeite],
      providers: [
        provideRouter([
          { path: 'login', children: [] },
          { path: 'impressum', children: [] },
        ]),
        { provide: AuthService, useValue: { anmelden } },
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
      ],
    }).compileComponents();
    navigiert = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginSeite);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  async function eingeben(email: string, passwort: string) {
    for (const [id, wert] of [
      ['login-email', email],
      ['login-passwort', passwort],
    ]) {
      const input = element.querySelector<HTMLInputElement>('#' + id)!;
      input.value = wert;
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  }

  async function absenden() {
    element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
  }

  const fehlertext = () => element.querySelector('[role="alert"]')?.textContent?.trim();

  const feldfehler = (id: string) => element.querySelector(`#${id}-fehler`)?.textContent?.trim();

  const felderMarkiert = () =>
    ['login-email', 'login-passwort'].map(
      (id) => element.querySelector('#' + id)?.getAttribute('aria-invalid') === 'true',
    );

  it('verlangt E-Mail-Adresse und Passwort: Text am Feld, Fokus aufs erste', async () => {
    await eingeben('  ', '');
    await absenden();

    expect(fehlertext()).toBe('Bitte prüfe die markierten Felder.');
    expect(feldfehler('login-email')).toBe('Bitte gib deine E-Mail-Adresse ein.');
    expect(feldfehler('login-passwort')).toBe('Bitte gib dein Passwort ein.');
    expect(felderMarkiert()).toEqual([true, true]);
    expect(element.querySelector('#login-email')?.getAttribute('aria-describedby')).toBe(
      'login-email-fehler',
    );
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('login-email'));
    expect(anmelden).not.toHaveBeenCalled();
  });

  it('prüft ein geändertes Feld, wenn man es verlässt, ohne Box', async () => {
    const email = element.querySelector<HTMLInputElement>('#login-email')!;
    email.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await fixture.whenStable();
    expect(feldfehler('login-email')).toBeUndefined();

    await eingeben(' ', '');
    email.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await fixture.whenStable();

    expect(feldfehler('login-email')).toBe('Bitte gib deine E-Mail-Adresse ein.');
    expect(feldfehler('login-passwort')).toBeUndefined();
    expect(fehlertext()).toBeUndefined();
  });

  it('meldet an und geht zur Startseite', async () => {
    await eingeben(' max@beispiel.de ', 'geheim123');
    await absenden();

    expect(anmelden).toHaveBeenCalledWith('max@beispiel.de', 'geheim123');
    expect(navigiert).toHaveBeenCalledWith('/start');
  });

  it('geht nach der Anmeldung zur ursprünglichen Seite zurück', async () => {
    fixture.componentRef.setInput('returnUrl', '/vertraege');
    await eingeben('max@beispiel.de', 'geheim123');
    await absenden();

    expect(navigiert).toHaveBeenCalledWith('/vertraege');
  });

  it('weist nach Ablauf der Sitzung darauf hin, ohne Fehler; eine Fehlerbox geht vor', async () => {
    fixture.componentRef.setInput('grund', 'sitzung');
    await fixture.whenStable();
    const hinweis = () =>
      [...element.querySelectorAll('[role="status"]')]
        .map((e) => e.textContent?.trim())
        .find((text) => text?.includes('Sitzung'));
    expect(hinweis()).toBe(
      'Deine Sitzung ist abgelaufen. Melde dich erneut an, um weiterzumachen.',
    );
    expect(fehlertext()).toBeUndefined();

    await eingeben('', '');
    await absenden();
    expect(fehlertext()).toBe('Bitte prüfe die markierten Felder.');
    expect(hinweis()).toBeUndefined();
  });

  it('weist darauf hin, wenn in einem anderen Tab ein anderes Konto angemeldet ist', async () => {
    fixture.componentRef.setInput('grund', 'anderesKonto');
    await fixture.whenStable();
    const hinweise = [...element.querySelectorAll('[role="status"]')].map((e) =>
      e.textContent?.trim(),
    );
    expect(hinweise).toContain(
      'In einem anderen Tab ist ein anderes Konto angemeldet. Nicht gespeicherte Eingaben wurden verworfen.',
    );
    expect(hinweise.some((text) => text?.includes('Sitzung'))).toBe(false);
  });

  async function ablehnen(status: number, error: unknown) {
    anmelden.mockReturnValue(throwError(() => new HttpErrorResponse({ status, error })));
    await eingeben('max@beispiel.de', 'falsch');
    await absenden();
  }

  it('zeigt den Grund einer abgelehnten Anmeldung', async () => {
    anmelden.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 401, error: { code: 'ANMELDUNG_UNGUELTIG' } }),
      ),
    );
    await eingeben('max@beispiel.de', 'falsch');
    await absenden();

    expect(fehlertext()).toBe('E-Mail-Adresse oder Passwort ist falsch. Bitte versuche es erneut.');
    expect(felderMarkiert()).toEqual([true, true]);
    expect(navigiert).not.toHaveBeenCalled();
  });

  it('hat für gesperrte und nicht eingerichtete Konten eigene Texte', async () => {
    await ablehnen(403, { code: 'ANMELDUNG_GESPERRT' });
    expect(fehlertext()).toBe('Das Konto ist gesperrt. Bitte versuche es später erneut.');

    await ablehnen(403, { code: 'ANMELDUNG_NICHT_EINGERICHTET' });
    expect(fehlertext()).toBe('Das Konto ist noch nicht vollständig eingerichtet.');
  });

  it('verweist bei unvollständigem Konto auf den Support statt auf später', async () => {
    await ablehnen(403, { code: 'KONTO_UNVOLLSTAENDIG' });

    expect(fehlertext()).toBe(
      'Dein Konto ist nicht vollständig. Bitte wende dich an den Support, er kann es ' +
        'entfernen. Danach kannst du dich neu registrieren.',
    );
    expect(fehlertext()).not.toContain('Das Konto ist noch nicht vollständig eingerichtet.');
    expect(felderMarkiert()).toEqual([false, false]);

    const support = element.querySelector<HTMLAnchorElement>('[role="alert"] a')!;
    expect(support.textContent?.trim()).toBe('Support');
    expect(support.getAttribute('href')).toBe('/impressum#kontakt');
  });

  it('gibt dem Support-Link die Login-Seite als Herkunft mit', async () => {
    const router = TestBed.inject(Router);
    navigiert.mockRestore();
    await router.navigateByUrl('/login?returnUrl=%2Fvertraege');
    await ablehnen(403, { code: 'KONTO_UNVOLLSTAENDIG' });

    element.querySelector<HTMLAnchorElement>('[role="alert"] a')!.click();
    await fixture.whenStable();

    expect(router.url).toBe('/impressum#kontakt');
    expect(TestBed.inject(Location).getState()).toMatchObject({
      herkunft: '/login?returnUrl=%2Fvertraege',
    });
  });

  it('blendet den Support-Hinweis beim Tippen aus, gesperrt geht vor', async () => {
    await ablehnen(403, { code: 'KONTO_UNVOLLSTAENDIG' });
    systemstatus.next({ backend: true, datenbank: false, anmeldeserver: true });
    await fixture.whenStable();
    expect(fehlertext()).toBe('Anmelden gerade nicht möglich.');

    systemstatus.next({ backend: true, datenbank: true, anmeldeserver: true });
    await fixture.whenStable();
    expect(fehlertext()).toContain('Support');

    await eingeben('max@beispiel.de', 'x');
    expect(fehlertext()).toBeUndefined();
  });

  it('meldet nicht erreichbares Keycloak als Fehler-Toast', async () => {
    await ablehnen(503, { code: 'KEYCLOAK_NICHT_ERREICHBAR' });
    expect(fehlertext()).toBeUndefined();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.anmeldung.fehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(felderMarkiert()).toEqual([false, false]);
  });

  it('zeigt Validierungsfehler des Backends am Feld, ohne Feld als Toast', async () => {
    await ablehnen(400, {
      code: 'VALIDIERUNG',
      felder: [{ feld: 'email', code: 'NotNull', parameter: {} }],
    });
    expect(fehlertext()).toBe('Bitte prüfe die markierten Felder.');
    expect(feldfehler('login-email')).toBe('Bitte gib deine E-Mail-Adresse ein.');
    expect(felderMarkiert()).toEqual([true, false]);

    await ablehnen(400, { code: 'VALIDIERUNG', felder: [] });
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.anmeldung.fehler' },
      }),
    );
  });

  it('andere Regeln des Backends am Feld mit dem allgemeinen Text', async () => {
    await ablehnen(400, {
      code: 'VALIDIERUNG',
      felder: [{ feld: 'email', code: 'Email', parameter: {} }],
    });
    expect(feldfehler('login-email')).toBe('Bitte gib eine gültige E-Mail-Adresse ein.');
  });

  it('prüft nichts, wenn ein Knopf oder ein Symbol den Fokus verliert', async () => {
    await eingeben(' ', '');
    const knopf = element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    for (const ziel of [knopf, element.querySelector('svg')!]) {
      ziel.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    }
    await fixture.whenStable();
    expect(feldfehler('login-email')).toBeUndefined();
  });

  it.each([
    [
      500,
      { code: 'INTERNER_FEHLER', detail: 'Unexpected error.' },
      'gemeinsam.fehler.erneut.unerwartet',
    ],
    [401, { detail: 'Invalid credentials.' }, 'gemeinsam.fehler.erneut.unerwartet'],
    [502, '<html>', 'gemeinsam.fehler.erneut.nichtErreichbar'],
    [0, null, 'gemeinsam.fehler.erneut.nichtErreichbar'],
  ])('meldet %s ohne bekannten Code als Fehler-Toast, nie detail', async (status, error, text) => {
    await ablehnen(status, error);
    expect(fehlertext()).toBeUndefined();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.anmeldung.fehler' },
      text: { schluessel: text },
    });
  });

  it('markiert die Felder nur, wenn es an den Eingaben liegt', async () => {
    await ablehnen(401, { code: 'ANMELDUNG_UNGUELTIG' });
    expect(felderMarkiert()).toEqual([true, true]);

    await ablehnen(403, { code: 'ANMELDUNG_GESPERRT' });
    expect(felderMarkiert()).toEqual([false, false]);

    await ablehnen(401, { code: 'ANMELDUNG_UNGUELTIG' });
    await ablehnen(403, { code: 'ANMELDUNG_NICHT_EINGERICHTET' });
    expect(felderMarkiert()).toEqual([false, false]);

    await ablehnen(401, { code: 'ANMELDUNG_UNGUELTIG' });
    await ablehnen(500, { code: 'INTERNER_FEHLER' });
    expect(felderMarkiert()).toEqual([false, false]);

    await ablehnen(401, { code: 'ANMELDUNG_UNGUELTIG' });
    await ablehnen(0, null);
    expect(felderMarkiert()).toEqual([false, false]);
  });

  it('markiert keine Felder, wenn das Formular gesperrt ist', async () => {
    await ablehnen(401, { code: 'ANMELDUNG_UNGUELTIG' });
    expect(felderMarkiert()).toEqual([true, true]);

    systemstatus.next({ backend: true, datenbank: false, anmeldeserver: true });
    await fixture.whenStable();
    expect(felderMarkiert()).toEqual([false, false]);
  });

  it('nimmt Fehler am Feld zurück, sobald es passt; die Box bleibt, solange ein Feld falsch ist', async () => {
    await absenden();
    expect(felderMarkiert()).toEqual([true, true]);

    await eingeben('m', '');
    expect(felderMarkiert()).toEqual([false, true]);
    expect(fehlertext()).toBe('Bitte prüfe die markierten Felder.');

    await eingeben('m', 'x');
    expect(fehlertext()).toBeUndefined();
    expect(felderMarkiert()).toEqual([false, false]);
  });

  it('blendet den Grund einer abgelehnten Anmeldung beim Tippen aus', async () => {
    await ablehnen(401, { code: 'ANMELDUNG_UNGUELTIG' });
    await eingeben('max@beispiel.de', 'richtig');
    expect(fehlertext()).toBeUndefined();
    expect(felderMarkiert()).toEqual([false, false]);
  });

  it('sperrt den Knopf, solange die Anmeldung läuft', async () => {
    anmelden.mockReturnValue(new Subject<void>());
    await eingeben('max@beispiel.de', 'geheim123');
    await absenden();
    await absenden();

    expect(anmelden).toHaveBeenCalledTimes(1);
    expect(element.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('zeigt den Systemstatus', () => {
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Datenbank');
  });

  it('sperrt Login und Registrierung, wenn ein Dienst fehlt', async () => {
    systemstatus.next({ backend: true, datenbank: false, anmeldeserver: true });
    await fixture.whenStable();

    expect(fehlertext()).toBe('Anmelden gerade nicht möglich.');
    expect(element.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    expect(element.querySelector('.wechsel')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Noch kein Konto? Registrieren ist gerade nicht möglich.',
    );
    expect(element.querySelector('a[href="/registrierung"]')).toBeNull();
    expect(element.textContent).toContain('Datenbank nicht erreichbar');

    await eingeben('max@beispiel.de', 'geheim123');
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(anmelden).not.toHaveBeenCalled();
  });

  it('gibt den Login wieder frei, sobald alle Dienste erreichbar sind', async () => {
    systemstatus.next({ backend: false, datenbank: false, anmeldeserver: false });
    await fixture.whenStable();
    systemstatus.next({ backend: true, datenbank: true, anmeldeserver: true });
    await fixture.whenStable();

    expect(fehlertext()).toBeUndefined();
    expect(element.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });
});
