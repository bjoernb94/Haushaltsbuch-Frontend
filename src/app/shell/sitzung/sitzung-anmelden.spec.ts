import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, throwError } from 'rxjs';
import { ProfilAntwort } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { NeuAnmeldenGrund, Sitzung, SitzungZustand } from '../../core/sitzung/sitzung';
import { SitzungAnmelden } from './sitzung-anmelden';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

function fehler(status: number, body: object) {
  return throwError(() => new HttpErrorResponse({ status, error: body }));
}

describe('SitzungAnmelden', () => {
  let fixture: ComponentFixture<SitzungAnmelden>;
  let element: HTMLElement;
  const zustand = signal<SitzungZustand>('aktiv');
  const nutzer = signal<ProfilAntwort | null>(MAX);
  const neuAnmeldenGrund = signal<NeuAnmeldenGrund>('abgelaufen');
  const sitzung = {
    zustand,
    neuAnmeldenGrund,
    abmeldenNachAblauf: vi.fn(),
    wiederAngemeldet: vi.fn(),
  };
  const anmelden = vi.fn<(email: string, passwort: string) => Observable<unknown>>();
  const melden = vi.fn();

  beforeEach(async () => {
    // Gibt es in jsdom nicht.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    zustand.set('aktiv');
    neuAnmeldenGrund.set('abgelaufen');
    nutzer.set(MAX);
    for (const mock of [sitzung.abmeldenNachAblauf, sitzung.wiederAngemeldet, anmelden, melden]) {
      mock.mockReset();
    }
    await TestBed.configureTestingModule({
      imports: [SitzungAnmelden],
      providers: [
        { provide: Sitzung, useValue: sitzung },
        { provide: AuthService, useValue: { nutzer, anmelden } },
        { provide: Benachrichtigungen, useValue: { melden } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SitzungAnmelden);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const dialog = () => element.querySelector('dialog')!;
  const passwort = () => element.querySelector<HTMLInputElement>('#sitzung-passwort')!;
  const feldfehler = () => element.querySelector('.feldfehler')?.textContent ?? null;
  const anmeldenKnopf = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const abmeldenKnopf = () => element.querySelector<HTMLButtonElement>('.knopf-abbrechen')!;

  async function oeffnen() {
    zustand.set('neu-anmelden');
    await fixture.whenStable();
  }

  async function eingeben(wert: string) {
    passwort().value = wert;
    passwort().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function absenden() {
    anmeldenKnopf().click();
    await fixture.whenStable();
  }

  it('ist ohne Ablauf geschlossen und leer', () => {
    expect(dialog().open).toBe(false);
    expect(element.querySelector('form')).toBeNull();
  });

  it('öffnet sich nach dem Ablauf mit fester E-Mail-Adresse und dem Fokus im Passwortfeld', async () => {
    await oeffnen();

    expect(dialog().open).toBe(true);
    expect(element.querySelector('h2')?.textContent).toBe('Deine Sitzung ist abgelaufen');
    const email = element.querySelector<HTMLInputElement>('#sitzung-email')!;
    expect(email.value).toBe('max@beispiel.de');
    expect(email.readOnly).toBe(true);
    expect(document.activeElement).toBe(passwort());
  });

  it('nennt im Titel, wenn ein anderer Tab abgemeldet hat', async () => {
    neuAnmeldenGrund.set('abgemeldet');
    await oeffnen();
    expect(element.querySelector('h2')?.textContent).toBe(
      'Du wurdest in einem anderen Tab abgemeldet',
    );
  });

  it('ohne Nutzer bleibt die E-Mail-Adresse leer', async () => {
    nutzer.set(null);
    await oeffnen();
    expect(element.querySelector<HTMLInputElement>('#sitzung-email')!.value).toBe('');
  });

  it('beginnt beim erneuten Öffnen mit leerem Passwort und schließt nach der Anmeldung', async () => {
    await oeffnen();
    await eingeben('alt');
    zustand.set('aktiv');
    await fixture.whenStable();
    expect(dialog().open).toBe(false);

    await oeffnen();
    expect(passwort().value).toBe('');
  });

  it('meldet erneut an und gibt den Ablauf frei', async () => {
    const antwort = new Subject<void>();
    anmelden.mockReturnValue(antwort);
    await oeffnen();
    await eingeben('geheim');
    await absenden();

    expect(anmelden).toHaveBeenCalledWith('max@beispiel.de', 'geheim');
    expect(anmeldenKnopf().textContent?.trim()).toBe('Anmeldung läuft …');
    expect(anmeldenKnopf().disabled).toBe(true);
    expect(abmeldenKnopf().disabled).toBe(true);

    antwort.next();
    antwort.complete();
    await fixture.whenStable();
    expect(sitzung.wiederAngemeldet).toHaveBeenCalledOnce();
    expect(anmeldenKnopf().textContent?.trim()).toBe('Anmelden');
  });

  it('sendet nicht doppelt und meldet nicht ab, solange die Anmeldung läuft', async () => {
    anmelden.mockReturnValue(new Subject<void>());
    await oeffnen();
    await eingeben('geheim');
    await absenden();
    // Wie ein zweites Enter im Feld: Der Knopf ist gesperrt, das Formular nicht.
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    abmeldenKnopf().disabled = false;
    abmeldenKnopf().click();

    expect(anmelden).toHaveBeenCalledOnce();
    expect(sitzung.abmeldenNachAblauf).not.toHaveBeenCalled();
  });

  it('ohne Passwort: Fehler am Feld, der Fokus geht hin, nichts gesendet', async () => {
    await oeffnen();
    anmeldenKnopf().focus();
    await absenden();

    expect(feldfehler()).toBe('Bitte gib dein Passwort ein.');
    expect(passwort().getAttribute('aria-invalid')).toBe('true');
    expect(passwort().getAttribute('aria-describedby')).toBe('sitzung-passwort-fehler');
    expect(document.activeElement).toBe(passwort());
    expect(anmelden).not.toHaveBeenCalled();
  });

  it('prüft das Passwort, wenn es das Feld verlässt', async () => {
    await oeffnen();
    await eingeben('x');
    await eingeben('');
    expect(feldfehler()).toBeNull();

    passwort().dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(feldfehler()).toBe('Bitte gib dein Passwort ein.');
  });

  it('falsches Passwort: Fehler am Feld, bis es sich ändert; der Dialog bleibt offen', async () => {
    anmelden.mockReturnValue(fehler(401, { code: 'ANMELDUNG_UNGUELTIG' }));
    await oeffnen();
    await eingeben('falsch');
    await absenden();

    expect(feldfehler()).toBe('Das Passwort ist falsch. Bitte versuche es erneut.');
    expect(document.activeElement).toBe(passwort());
    expect(dialog().open).toBe(true);
    expect(melden).not.toHaveBeenCalled();

    await eingeben('falsch2');
    expect(feldfehler()).toBeNull();
  });

  it('gesperrtes Konto: Fehler-Toast, der Dialog bleibt offen', async () => {
    anmelden.mockReturnValue(fehler(403, { code: 'ANMELDUNG_GESPERRT' }));
    await oeffnen();
    await eingeben('geheim');
    await absenden();

    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.anmeldung.fehler' },
      text: { schluessel: 'gemeinsam.meldung.anmeldung.gesperrt' },
    });
    expect(feldfehler()).toBeNull();
    expect(dialog().open).toBe(true);
  });

  it('Feldfehler des Backends am Passwort: mit dem Text zum Code', async () => {
    anmelden.mockReturnValue(
      fehler(400, {
        code: 'VALIDIERUNG',
        felder: [{ feld: 'passwort', code: 'Size', parameter: { min: 1, max: 255 } }],
      }),
    );
    await oeffnen();
    await eingeben('geheim');
    await absenden();

    expect(feldfehler()).toBe('Bitte 1 bis 255 Zeichen.');
    expect(document.activeElement).toBe(passwort());
    expect(melden).not.toHaveBeenCalled();
  });

  it('Feldfehler an einem anderen Feld und andere Fehler: allgemeiner Fehler-Toast', async () => {
    await oeffnen();
    await eingeben('geheim');
    for (const antwort of [
      fehler(400, {
        code: 'VALIDIERUNG',
        felder: [{ feld: 'email', code: 'NotNull', parameter: {} }],
      }),
      fehler(503, {}),
    ]) {
      melden.mockReset();
      anmelden.mockReturnValue(antwort);
      await absenden();
      expect(melden).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          art: 'fehler',
          titel: { schluessel: 'gemeinsam.meldung.anmeldung.fehler' },
        }),
      );
      expect(feldfehler()).toBeNull();
    }
  });

  it('Abmelden verwirft die Eingaben über den Ablauf der Sitzung', async () => {
    await oeffnen();
    abmeldenKnopf().click();
    expect(sitzung.abmeldenNachAblauf).toHaveBeenCalledOnce();
  });

  it('Esc schließt nicht', async () => {
    await oeffnen();
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);

    expect(esc.defaultPrevented).toBe(true);
    expect(sitzung.abmeldenNachAblauf).not.toHaveBeenCalled();
  });
});
