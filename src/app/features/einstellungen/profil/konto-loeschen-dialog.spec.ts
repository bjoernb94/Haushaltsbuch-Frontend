import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { KontoLoeschungAntwort } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { KontoLoeschenDialog } from './konto-loeschen-dialog';
import { KontoService } from './konto.service';

function fehler(status: number, body: object) {
  return throwError(() => new HttpErrorResponse({ status, error: body }));
}

describe('KontoLoeschenDialog', () => {
  let fixture: ComponentFixture<KontoLoeschenDialog>;
  let element: HTMLElement;
  let systemstatus: BehaviorSubject<Systemstatus>;
  let navigiert: ReturnType<typeof vi.spyOn>;
  const loeschen = vi.fn();
  const melden = vi.fn();
  const leeren = vi.fn();
  const zuruecksetzen = vi.fn();
  const vergessen = vi.fn();
  const geschlossen = vi.fn();

  beforeEach(async () => {
    // Gibt es in jsdom nicht; wie im Browser meldet das Schließen `close`.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
    for (const mock of [loeschen, melden, leeren, zuruecksetzen, vergessen, geschlossen]) {
      mock.mockReset();
    }
    systemstatus = new BehaviorSubject<Systemstatus>({
      backend: true,
      datenbank: true,
      anmeldeserver: true,
    });
    await TestBed.configureTestingModule({
      imports: [KontoLoeschenDialog],
      providers: [
        provideRouter([{ path: 'login', children: [] }]),
        { provide: KontoService, useValue: { loeschen } },
        { provide: AuthService, useValue: { zuruecksetzen } },
        { provide: Benachrichtigungen, useValue: { melden, leeren } },
        { provide: UngespeicherteEingaben, useValue: { vergessen } },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
      ],
    }).compileComponents();
    navigiert = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(KontoLoeschenDialog);
    fixture.componentInstance.geschlossen.subscribe(geschlossen);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const dialog = () => element.querySelector('dialog')!;
  const passwort = () => element.querySelector<HTMLInputElement>('#konto-loeschen-passwort')!;
  const feldfehler = () => element.querySelector('.feldfehler')?.textContent ?? null;
  const loeschenKnopf = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const abbrechenKnopf = () => element.querySelector<HTMLButtonElement>('.knopf-abbrechen')!;

  async function eingeben(wert: string) {
    passwort().value = wert;
    passwort().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function absenden() {
    loeschenKnopf().click();
    await fixture.whenStable();
  }

  it('öffnet sich modal mit dem Fokus im Passwortfeld', () => {
    expect(dialog().open).toBe(true);
    expect(document.activeElement).toBe(passwort());
    expect(dialog().getAttribute('aria-labelledby')).toBe('konto-loeschen-titel');
    expect(element.querySelector('h2')?.textContent).toBe('Konto endgültig löschen?');
  });

  it('ohne Passwort: Fehler am Feld ohne Fehlerbox, nichts gesendet', async () => {
    await absenden();
    expect(feldfehler()).toBe('Gib dein Passwort ein.');
    expect(passwort().getAttribute('aria-invalid')).toBe('true');
    expect(element.textContent).not.toContain('Bitte prüfe die markierten Felder.');
    expect(loeschen).not.toHaveBeenCalled();
  });

  it('falsches Passwort: Fehler am Feld, der Dialog bleibt offen, Tippen nimmt ihn weg', async () => {
    loeschen.mockReturnValue(
      fehler(400, {
        code: 'VALIDIERUNG',
        felder: [{ feld: 'passwort', code: 'PasswortFalsch', parameter: {} }],
      }),
    );
    await eingeben('falsch');
    await absenden();
    expect(loeschen).toHaveBeenCalledWith({ passwort: 'falsch' });
    expect(feldfehler()).toBe('Das Passwort stimmt nicht. Versuch es noch einmal.');
    expect(dialog().open).toBe(true);
    expect(melden).not.toHaveBeenCalled();

    await eingeben('falsch2');
    expect(feldfehler()).toBeNull();
  });

  it('gesperrtes Konto: Fehler-Toast, der Dialog bleibt offen', async () => {
    loeschen.mockReturnValue(fehler(403, { code: 'ANMELDUNG_GESPERRT' }));
    await eingeben('geheim');
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.konto.loeschenFehler' },
      text: { schluessel: 'gemeinsam.meldung.anmeldung.gesperrt' },
    });
    expect(dialog().open).toBe(true);
    expect(loeschenKnopf().disabled).toBe(false);
  });

  it('Keycloak nicht erreichbar: Fehler-Toast mit dem allgemeinen Grund', async () => {
    loeschen.mockReturnValue(fehler(503, { code: 'KEYCLOAK_NICHT_ERREICHBAR' }));
    await eingeben('geheim');
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.konto.loeschenFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(navigiert).not.toHaveBeenCalled();
  });

  it('während das Backend löscht, sind beide Knöpfe gesperrt und Esc schließt nicht', async () => {
    const antwort = new Subject<KontoLoeschungAntwort>();
    loeschen.mockReturnValue(antwort);
    await eingeben('geheim');
    await absenden();
    expect(loeschenKnopf().disabled).toBe(true);
    expect(loeschenKnopf().textContent?.trim()).toBe('Konto wird gelöscht …');
    expect(abbrechenKnopf().disabled).toBe(true);
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);

    // Auch nicht über das Formular selbst (Enter) oder einen trotzdem ausgelösten Klick.
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    abbrechenKnopf().disabled = false;
    abbrechenKnopf().click();
    expect(loeschen).toHaveBeenCalledOnce();
    expect(dialog().open).toBe(true);
  });

  it('Esc schließt, solange nichts gesendet wird', () => {
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(false);
  });

  it('gelöscht: vergisst alles, geht zum Login und meldet den Erfolg', async () => {
    loeschen.mockReturnValue(of({ kontoGeloescht: true }));
    await eingeben('geheim');
    await absenden();
    expect(leeren).toHaveBeenCalled();
    expect(zuruecksetzen).toHaveBeenCalled();
    expect(vergessen).toHaveBeenCalled();
    expect(navigiert).toHaveBeenCalledWith('/login');
    await fixture.whenStable();
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: { schluessel: 'gemeinsam.meldung.konto.geloescht' },
    });
  });

  it('nur die Daten gelöscht: dauerhafte Warnung mit Link zum Kontakt', async () => {
    loeschen.mockReturnValue(of({ kontoGeloescht: false }));
    await eingeben('geheim');
    await absenden();
    await fixture.whenStable();
    expect(melden).toHaveBeenCalledWith({
      art: 'warnung',
      titel: { schluessel: 'gemeinsam.meldung.konto.datenGeloescht' },
      text: { schluessel: 'gemeinsam.meldung.konto.datenGeloeschtText' },
      link: {
        ziel: '/impressum',
        abschnitt: 'kontakt',
        text: { schluessel: 'gemeinsam.meldung.konto.zumKontakt' },
      },
      dauerhaft: true,
    });
  });

  it('„Abbrechen“ schließt und meldet es der Seite', async () => {
    abbrechenKnopf().click();
    await fixture.whenStable();
    expect(dialog().open).toBe(false);
    expect(geschlossen).toHaveBeenCalled();
    expect(loeschen).not.toHaveBeenCalled();
  });

  it('fehlt ein Dienst, lässt sich nicht absenden, auch nicht per Enter', async () => {
    systemstatus.next({ backend: true, datenbank: true, anmeldeserver: false });
    await eingeben('geheim');
    await fixture.whenStable();
    expect(loeschenKnopf().disabled).toBe(true);
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(loeschen).not.toHaveBeenCalled();
  });

  it('ein anderer Feldfehler des Backends am Passwort: mit dem allgemeinen Text', async () => {
    loeschen.mockReturnValue(
      fehler(400, {
        code: 'VALIDIERUNG',
        felder: [{ feld: 'passwort', code: 'Size', parameter: { min: 1, max: 255 } }],
      }),
    );
    await eingeben('geheim');
    await absenden();
    expect(feldfehler()).toBe('Bitte 1 bis 255 Zeichen.');
    expect(melden).not.toHaveBeenCalled();
  });

  it('ein Feldfehler des Backends ohne Feld im Dialog: Fehler-Toast', async () => {
    loeschen.mockReturnValue(
      fehler(400, {
        code: 'VALIDIERUNG',
        felder: [{ feld: 'bestaetigung', code: 'NotNull', parameter: {} }],
      }),
    );
    await eingeben('geheim');
    await absenden();
    expect(melden).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.konto.loeschenFehler' },
      }),
    );
    expect(feldfehler()).toBeNull();
  });
});
