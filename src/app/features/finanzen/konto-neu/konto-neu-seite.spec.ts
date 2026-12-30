import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { HaushaltAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { BankkontoService } from '../bankkonto.service';
import { BANKEN } from '../konto-formular/konto-testdaten';
import { KontoNeuSeite } from './konto-neu-seite';

const melden = vi.fn();
beforeEach(() => melden.mockClear());

const HAUSHALT: HaushaltAntwort = {
  version: 0,
  waehrung: 'CHF',
  komponenten: ['FINANZUEBERSICHT'],
};

const GUELTIGE_IBAN = 'DE89370400440532013000';

function validierung(...felder: { feld: string; code: string; parameter?: object }[]) {
  return new HttpErrorResponse({
    status: 400,
    error: {
      code: 'VALIDIERUNG',
      felder: felder.map((f) => ({ parameter: {}, ...f })),
    },
  });
}

/** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
async function erstellen(
  service: Partial<BankkontoService>,
  haushalt: Partial<HaushaltService> = { lesen: () => of(HAUSHALT) },
  warten = true,
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BankkontoService, useValue: { banken: () => of(BANKEN), ...service } },
      { provide: HaushaltService, useValue: haushalt },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(KontoNeuSeite);
  if (warten) {
    await fixture.whenStable();
  } else {
    fixture.detectChanges();
  }
  const el: HTMLElement = fixture.nativeElement;
  const feld = <T extends HTMLElement = HTMLInputElement>(name: string) =>
    el.querySelector<T>(`[formcontrolname="${name}"]`);
  const setzen = async (name: string, wert: string) => {
    const control = feld(name)!;
    control.value = wert;
    control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
    await fixture.whenStable();
  };
  const verlassen = async (name: string) => {
    feld(name)!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    // Formularfehler prüft nach dem Klick (nachDemKlick): ein Takt später.
    await new Promise((fertig) => setTimeout(fertig));
    await fixture.whenStable();
  };
  const absenden = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  const ausfuellen = async () => {
    await setzen('bank', 'schluessel:DEUTSCHE_BANK');
    await setzen('name', 'Rücklagen');
    await setzen('kontotyp', 'TAGESGELD');
    await setzen('zinssatz', '2,25');
    await setzen('iban', GUELTIGE_IBAN);
  };
  const fehlerAm = (name: string) =>
    el.querySelector(`#${feld(name)!.id}-fehler`)?.textContent?.trim() ?? null;
  return { fixture, el, feld, setzen, verlassen, absenden, ausfuellen, fehlerAm, navigieren };
}

describe('KontoNeuSeite', () => {
  describe('Laden', () => {
    it('zeigt den Ladezustand, bis Banken und Währung des Haushalts da sind', async () => {
      const { el } = await erstellen({ banken: () => NEVER }, undefined, false);
      expect(el.querySelector('[role="status"]')?.textContent).toContain('Wird geladen');
      expect(el.querySelector('form')).toBeNull();
    });

    it('zeigt statt des Formulars einen Hinweis und lädt erneut', async () => {
      const banken = vi
        .fn()
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
        .mockReturnValue(of(BANKEN));
      const { fixture, el } = await erstellen({ banken });
      expect(el.querySelector('form')).toBeNull();
      expect(el.textContent).toContain(
        'Das Formular konnte nicht geladen werden. Der Server ist gerade nicht erreichbar.',
      );

      el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
      await fixture.whenStable();
      expect(el.querySelector('form')).not.toBeNull();
    });
  });

  describe('Felder', () => {
    it('bietet die Banken des Backends an, darunter „Andere Bank …“ (KA-3)', async () => {
      const { feld } = await erstellen({});
      const optionen = [...feld<HTMLSelectElement>('bank')!.options].map((o) => o.text.trim());
      expect(optionen).toEqual([
        'Bitte wählen',
        'ING',
        'Deutsche Bank',
        'FNZ Bank',
        'Sparkasse Köln',
        'Andere Bank …',
      ]);
    });

    it('belegt die Währung mit der des Haushalts vor, ohne dass es als Änderung zählt', async () => {
      const { feld } = await erstellen({});
      expect(feld<HTMLSelectElement>('waehrung')!.value).toBe('CHF');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('nennt bei Banken ohne lesbare Formate den Hinweis, bei „Andere Bank …“ unter dem Namen', async () => {
      const hinweis = 'Kontoauszüge dieser Bank können wir noch nicht lesen.';
      const { el, feld, setzen } = await erstellen({});
      expect(el.textContent).not.toContain(hinweis);

      await setzen('bank', 'schluessel:ING');
      const bank = feld<HTMLSelectElement>('bank')!;
      expect(
        document.getElementById(bank.getAttribute('aria-describedby')!)?.textContent,
      ).toContain(hinweis);

      await setzen('bank', 'schluessel:FNZ');
      expect(el.textContent).not.toContain(hinweis);
      expect(bank.getAttribute('aria-describedby')).toBeNull();

      await setzen('bank', 'andere');
      expect(feld('bankName')).not.toBeNull();
      expect(el.textContent).toContain(hinweis);
    });

    it('zeigt den Zinssatz erst mit Kontotyp und nicht beim Girokonto (KA-11)', async () => {
      const { feld, setzen } = await erstellen({});
      expect(feld('zinssatz')).toBeNull();
      await setzen('kontotyp', 'TAGESGELD');
      expect(feld('zinssatz')).not.toBeNull();
      await setzen('kontotyp', 'GIROKONTO');
      expect(feld('zinssatz')).toBeNull();
    });

    it('schreibt die IBAN beim Tippen in Vierergruppen', async () => {
      const { feld, setzen } = await erstellen({});
      await setzen('iban', 'de8937040044');
      expect(feld('iban')!.value).toBe('DE89 3704 0044');
    });

    it('meldet geänderte Eingaben, damit das Verlassen nachfragt', async () => {
      const { setzen } = await erstellen({});
      await setzen('name', 'Rücklagen');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
    });
  });

  describe('Prüfen', () => {
    it('legt bei doppeltem Absenden nur einmal an, auch bevor die Sperre gezeichnet ist', async () => {
      const anlegen = vi.fn(() => NEVER);
      const { el, ausfuellen } = await erstellen({ anlegen });
      await ausfuellen();
      const form = el.querySelector('form')!;
      form.dispatchEvent(new Event('submit'));
      form.dispatchEvent(new Event('submit'));
      expect(anlegen).toHaveBeenCalledTimes(1);
    });

    it('zeigt beim Absenden alle Pflichtfehler und die Box, ohne zu senden', async () => {
      const anlegen = vi.fn();
      const { el, absenden, fehlerAm } = await erstellen({ anlegen });
      await absenden();
      expect(anlegen).not.toHaveBeenCalled();
      expect(el.textContent).toContain('Bitte prüfe die markierten Felder.');
      expect(fehlerAm('bank')).toBe('Bitte wähle eine Bank.');
      expect(fehlerAm('name')).toBe('Bitte gib einen Kontonamen ein.');
      expect(fehlerAm('kontotyp')).toBe('Bitte wähle einen Kontotyp.');
      expect(fehlerAm('iban')).toBe('Bitte gib die IBAN ein.');
      expect(document.activeElement?.getAttribute('formcontrolname')).toBe('bank');
    });

    it('verlangt bei „Andere Bank …“ den Namen', async () => {
      const { setzen, absenden, fehlerAm } = await erstellen({});
      await setzen('bank', 'andere');
      await absenden();
      expect(fehlerAm('bankName')).toBe('Bitte gib den Namen der Bank ein.');
    });

    it('prüft die IBAN beim Verlassen (KA-4)', async () => {
      const { setzen, verlassen, fehlerAm } = await erstellen({});
      await setzen('iban', 'DE98 3704 0044 0532 0130 00');
      await verlassen('iban');
      expect(fehlerAm('iban')).toBe('Diese IBAN ist ungültig. Bitte prüfe deine Eingabe.');
      await setzen('iban', GUELTIGE_IBAN);
      expect(fehlerAm('iban')).toBeNull();
    });

    it('prüft den Zinssatz wie das Backend', async () => {
      const { setzen, verlassen, fehlerAm } = await erstellen({});
      await setzen('kontotyp', 'FESTGELD');
      await setzen('zinssatz', '2,255');
      await verlassen('zinssatz');
      expect(fehlerAm('zinssatz')).toBe('Bitte gib einen gültigen Zinssatz ein, z. B. 2,25.');
    });
  });

  describe('Speichern', () => {
    it('sendet die Anfrage, meldet das Anlegen und öffnet die Finanzübersicht', async () => {
      const anlegen = vi
        .fn()
        .mockReturnValue(of({ id: 'k1', name: 'Rücklagen', bank: { lesbareFormate: [] } }));
      const { ausfuellen, absenden, navigieren } = await erstellen({ anlegen });
      await ausfuellen();
      await absenden();
      expect(anlegen).toHaveBeenCalledExactlyOnceWith({
        bankSchluessel: 'DEUTSCHE_BANK',
        bankName: null,
        name: 'Rücklagen',
        kontotyp: 'TAGESGELD',
        waehrung: 'CHF',
        iban: 'DE89 3704 0044 0532 0130 00',
        zinssatz: '2.25',
      });
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.bankkonto.angelegt',
          parameter: { name: 'Rücklagen' },
        },
      });
      expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('führt im Toast zum Import, wenn sich die Auszüge der Bank lesen lassen', async () => {
      const anlegen = vi
        .fn()
        .mockReturnValue(
          of({ id: 'k1', name: 'Rücklagen', bank: { lesbareFormate: ['CSV', 'PDF'] } }),
        );
      const { ausfuellen, absenden } = await erstellen({ anlegen });
      await ausfuellen();
      await absenden();
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.bankkonto.angelegt',
          parameter: { name: 'Rücklagen' },
        },
        link: {
          ziel: '/finanzen/importieren',
          abfrage: { konto: 'k1' },
          text: { schluessel: 'finanzen.konto.importieren' },
        },
        dauerhaft: true,
      });
    });

    it('zeigt Feldfehler des Backends am richtigen Feld (KA-10, KA-12)', async () => {
      const anlegen = vi
        .fn()
        .mockReturnValue(
          throwError(() =>
            validierung({ feld: 'iban', code: 'IbanAndererBank', parameter: { bank: 'ING' } }),
          ),
        );
      const { el, ausfuellen, absenden, fehlerAm, navigieren } = await erstellen({ anlegen });
      await ausfuellen();
      await absenden();
      expect(navigieren).not.toHaveBeenCalled();
      expect(fehlerAm('iban')).toBe(
        'Diese IBAN gehört zu einer anderen Bank: ING. Bitte wähle sie oben aus.',
      );
      expect(el.textContent).toContain('Bitte prüfe die markierten Felder.');
      expect(melden).not.toHaveBeenCalled();
    });

    it('nimmt den Fehler zur IBAN weg, sobald man die Bank wechselt', async () => {
      const anlegen = vi
        .fn()
        .mockReturnValue(
          throwError(() =>
            validierung({ feld: 'iban', code: 'IbanNichtVonBank', parameter: { bank: 'ING' } }),
          ),
        );
      const { setzen, ausfuellen, absenden, fehlerAm } = await erstellen({ anlegen });
      await ausfuellen();
      await absenden();
      expect(fehlerAm('iban')).toBe('Diese IBAN gehört nicht zu dieser Bank.');
      await setzen('bank', 'schluessel:FNZ');
      expect(fehlerAm('iban')).toBeNull();
    });

    it('zeigt „Diese Bank kennen wir schon“ am Namen einer anderen Bank', async () => {
      const anlegen = vi
        .fn()
        .mockReturnValue(
          throwError(() =>
            validierung({ feld: 'bankName', code: 'BankInAuswahl', parameter: { bank: 'ING' } }),
          ),
        );
      const { setzen, ausfuellen, absenden, fehlerAm } = await erstellen({ anlegen });
      await ausfuellen();
      await setzen('bank', 'andere');
      await setzen('bankName', 'ing');
      await absenden();
      expect(fehlerAm('bankName')).toBe('Diese Bank kennen wir schon. Bitte wähle oben die ING.');
    });

    it('zeigt eine vergebene IBAN am Feld, auch bei 409 KONFLIKT', async () => {
      for (const fehler of [
        validierung({ feld: 'iban', code: 'IbanVergeben' }),
        new HttpErrorResponse({ status: 409, error: { code: 'KONFLIKT' } }),
      ]) {
        TestBed.resetTestingModule();
        const anlegen = vi.fn().mockReturnValue(throwError(() => fehler));
        const { ausfuellen, absenden, fehlerAm } = await erstellen({ anlegen });
        await ausfuellen();
        await absenden();
        expect(fehlerAm('iban')).toBe('Diese IBAN hast du schon angelegt.');
      }
      expect(melden).not.toHaveBeenCalled();
    });

    it('meldet andere Fehler als Toast und lässt die Eingaben stehen', async () => {
      const anlegen = vi
        .fn()
        .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      const { el, feld, ausfuellen, absenden, navigieren } = await erstellen({ anlegen });
      await ausfuellen();
      await absenden();
      expect(navigieren).not.toHaveBeenCalled();
      expect(melden).toHaveBeenCalledOnce();
      expect(melden.mock.calls[0][0]).toMatchObject({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.bankkonto.speichernFehler' },
      });
      expect(feld('name')!.value).toBe('Rücklagen');
      expect(el.querySelector<HTMLButtonElement>('form button[type="submit"]')!.disabled).toBe(
        false,
      );
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
    });

    it('meldet jeden Fehlversuch, auch zweimal dieselbe Antwort', async () => {
      const fehler = new HttpErrorResponse({ status: 0 });
      const anlegen = vi.fn().mockReturnValue(throwError(() => fehler));
      const { ausfuellen, absenden } = await erstellen({ anlegen });
      await ausfuellen();
      await absenden();
      await absenden();
      expect(anlegen).toHaveBeenCalledTimes(2);
      expect(melden).toHaveBeenCalledTimes(2);
      for (const [nachricht] of melden.mock.calls) {
        expect(nachricht).toMatchObject({
          art: 'fehler',
          titel: { schluessel: 'gemeinsam.meldung.bankkonto.speichernFehler' },
        });
      }
    });

    it('bricht ohne Anfrage ab', async () => {
      const anlegen = vi.fn();
      const { el, navigieren } = await erstellen({ anlegen });
      el.querySelector<HTMLButtonElement>('form .aktionen button[type="button"]')!.click();
      expect(anlegen).not.toHaveBeenCalled();
      expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
    });
  });

  describe('Leiste bis 900 px', () => {
    const sichern = (el: HTMLElement) =>
      [...el.querySelectorAll<HTMLButtonElement>('.leiste button')].find(
        (b) => b.textContent?.trim() === 'Sichern',
      )!;

    it('meldet der Shell eine eigene Leiste in der schmalen Spalte', async () => {
      const { fixture } = await erstellen({ banken: () => NEVER }, undefined, false);
      const aktionen = TestBed.inject(Seitenaktionen).aktionen;
      expect(aktionen()).toEqual({
        titel: 'Konto anlegen',
        pfad: { ziel: '/finanzen', label: null, text: 'Finanzübersicht' },
        eigeneLeiste: true,
        schmal: true,
      });
      fixture.destroy();
      expect(aktionen()).toEqual({});
    });

    it('„Sichern“ sendet das Formular ab und ist gesperrt, solange es lädt', async () => {
      const { el } = await erstellen({});
      const formular = el.querySelector('form')!;
      expect(sichern(el).getAttribute('form')).toBe(formular.id);
      TestBed.resetTestingModule();
      const laedt = await erstellen({ banken: () => NEVER }, undefined, false);
      expect(sichern(laedt.el).disabled).toBe(true);
    });
  });
});
