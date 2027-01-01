import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { NEVER, of, throwError } from 'rxjs';
import { UngespeicherteEingaben } from '../../../../core/ungespeichert/ungespeicherte-eingaben';
import { Seitenaktionen } from '../../../../shared/seitenaktionen/seitenaktionen';
import { HaushaltAntwort } from '../../../../core/api/api';
import { HaushaltService } from '../../../../core/haushalt/haushalt.service';
import { KategorieService } from '../../../../core/kategorien/kategorie.service';
import { testKategorie } from '../../../../core/kategorien/kategorie-testdaten';
import { VertragService } from '../../vertrag.service';
import { NeuerVertragSeite } from './neuer-vertrag-seite';

const melden = vi.fn();
beforeEach(() => melden.mockClear());

const KATEGORIEN = [
  testKategorie({ id: 'k1', schluessel: 'VERSICHERUNG', name: null, fuerVertraege: true }),
];

const HAUSHALT: HaushaltAntwort = {
  version: 0,
  waehrung: 'USD',
  komponenten: ['VERTRAGSUEBERSICHT'],
};

/** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
async function erstellen(
  {
    kategorien,
    ...service
  }: Partial<VertragService> & { kategorien?: KategorieService['abrufen'] },
  haushalt: Partial<HaushaltService> = { lesen: () => of(HAUSHALT) },
  warten = true,
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: VertragService, useValue: { vorschau: () => NEVER, ...service } },
      { provide: HaushaltService, useValue: haushalt },
      { provide: KategorieService, useValue: { abrufen: kategorien } },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(NeuerVertragSeite);
  if (warten) {
    await fixture.whenStable();
  } else {
    fixture.detectChanges();
  }
  const el: HTMLElement = fixture.nativeElement;
  const setzen = (name: string, wert: string) => {
    const control = el.querySelector<HTMLInputElement>(
      `[formcontrolname="${name}"], [data-feld$="-${name}"]`,
    )!;
    control.value = wert;
    control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
  };
  const ausfuellen = () => {
    setzen('anbieter', 'Anbieter');
    setzen('kategorieId', 'k1');
    setzen('betrag', '19,99');
    setzen('zahlweise', 'MONATLICH');
    setzen('beginn', '2027-01-01');
  };
  const absenden = async () => {
    ausfuellen();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  return { fixture, el, navigieren, absenden, ausfuellen };
}

describe('NeuerVertragSeite', () => {
  it('zeigt den Ladezustand, bis Kategorien und Währung des Haushalts da sind', async () => {
    const { el } = await erstellen({ kategorien: () => NEVER }, undefined, false);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Wird geladen');
    expect(el.querySelector('form')).toBeNull();
  });

  it('wartet auch auf die Währung des Haushalts', async () => {
    const { el } = await erstellen(
      { kategorien: () => of([...KATEGORIEN]) },
      { lesen: () => NEVER },
      false,
    );
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Wird geladen');
    expect(el.querySelector('form')).toBeNull();
  });

  it('zeigt statt des Formulars einen Hinweis, wenn die Kategorien fehlen, und lädt erneut', async () => {
    const kategorien = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValue(of(KATEGORIEN));
    const { fixture, el } = await erstellen({ kategorien });
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('Das Formular konnte nicht geladen werden.');

    el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await fixture.whenStable();
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('zeigt den Hinweis auch, wenn die Währung des Haushalts fehlt, und lädt beides erneut', async () => {
    const lesen = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
      .mockReturnValue(of(HAUSHALT));
    const { fixture, el } = await erstellen({ kategorien: () => of([...KATEGORIEN]) }, { lesen });
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('Das Formular konnte nicht geladen werden.');

    el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await fixture.whenStable();
    expect(lesen).toHaveBeenCalledTimes(2);
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('belegt die Währung mit der des Haushalts vor, ohne dass es als Änderung zählt', async () => {
    const anlegen = vi.fn().mockReturnValue(NEVER);
    const { el, absenden } = await erstellen({ kategorien: () => of([...KATEGORIEN]), anlegen });
    const waehrung = el.querySelector<HTMLSelectElement>('[formcontrolname="waehrung"]')!;
    expect(waehrung.value).toBe('USD');
    expect(waehrung.selectedOptions[0].text).toBe('USD – US-Dollar');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    await absenden();
    expect(anlegen.mock.calls[0][0]).toMatchObject({ waehrung: 'USD' });
  });

  it('meldet das Anlegen und kehrt zur Liste zurück', async () => {
    const anlegen = vi
      .fn()
      .mockReturnValue(of({ id: 'v1', anbieter: 'Anbieter', bezeichnung: null }));
    const { navigieren, absenden } = await erstellen({
      kategorien: () => of([...KATEGORIEN]),
      anlegen,
    });
    await absenden();
    expect(anlegen).toHaveBeenCalledOnce();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.vertrag.gespeichert',
        parameter: { name: 'Anbieter' },
      },
    });
    expect(navigieren).toHaveBeenCalledWith(['/vertraege']);
  });

  it('legt bei doppeltem Absenden nur einmal an, auch bevor die Sperre gezeichnet ist', async () => {
    const anlegen = vi.fn(() => NEVER);
    const { el, ausfuellen } = await erstellen({ kategorien: () => of([...KATEGORIEN]), anlegen });
    ausfuellen();
    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    form.dispatchEvent(new Event('submit'));
    expect(anlegen).toHaveBeenCalledTimes(1);
  });

  it('nennt in der Meldung die Bezeichnung, wenn es eine gibt', async () => {
    const anlegen = vi
      .fn()
      .mockReturnValue(of({ id: 'v1', anbieter: 'Anbieter', bezeichnung: 'Kfz' }));
    const { absenden } = await erstellen({
      kategorien: () => of([...KATEGORIEN]),
      anlegen,
    });
    await absenden();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'erfolg',
      titel: { schluessel: 'gemeinsam.meldung.vertrag.gespeichert', parameter: { name: 'Kfz' } },
    });
  });

  it('bleibt bei einem Fehler auf der Seite und zeigt ihn am Feld', async () => {
    const fehler = new HttpErrorResponse({
      status: 400,
      error: {
        code: 'VALIDIERUNG',
        felder: [{ feld: 'preise[0].betrag.wert', code: 'Digits', parameter: { fraction: 2 } }],
      },
    });
    const anlegen = vi.fn().mockReturnValue(throwError(() => fehler));
    const { el, navigieren, absenden } = await erstellen({
      kategorien: () => of([...KATEGORIEN]),
      anlegen,
    });
    await absenden();
    expect(navigieren).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Höchstens 2 Nachkommastellen.');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('meldet jeden Fehlversuch, auch zweimal dieselbe Antwort', async () => {
    const fehler = new HttpErrorResponse({ status: 500 });
    const anlegen = vi.fn().mockReturnValue(throwError(() => fehler));
    const { absenden } = await erstellen({ kategorien: () => of([...KATEGORIEN]), anlegen });
    await absenden();
    await absenden();
    expect(anlegen).toHaveBeenCalledTimes(2);
    expect(melden).toHaveBeenCalledTimes(2);
    for (const [nachricht] of melden.mock.calls) {
      expect(nachricht).toMatchObject({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.vertrag.speichernFehler' },
      });
    }
  });

  it('bricht ohne Anfrage ab', async () => {
    const anlegen = vi.fn();
    const { el, navigieren } = await erstellen({ kategorien: () => of([...KATEGORIEN]), anlegen });
    el.querySelector<HTMLButtonElement>('form .aktionen button[type="button"]')!.click();
    expect(anlegen).not.toHaveBeenCalled();
    expect(navigieren).toHaveBeenCalledWith(['/vertraege']);
  });

  describe('Leiste bis 900 px', () => {
    const leiste = (el: HTMLElement) => el.querySelector<HTMLElement>('.leiste')!;
    const sichern = (el: HTMLElement) =>
      [...leiste(el).querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Sichern')!;

    it('meldet der Shell eine eigene Leiste, bis die Seite geht', async () => {
      const { fixture } = await erstellen({ kategorien: () => NEVER }, undefined, false);
      const aktionen = TestBed.inject(Seitenaktionen).aktionen;
      expect(aktionen()).toEqual({
        titel: 'Neuer Vertrag',
        pfad: { ziel: '/vertraege', label: null, text: 'Verträge' },
        eigeneLeiste: true,
      });
      fixture.destroy();
      expect(aktionen()).toEqual({});
    });

    it('„Sichern“ sendet das Formular ab', async () => {
      const anlegen = vi.fn().mockReturnValue(NEVER);
      const { fixture, el } = await erstellen({ kategorien: () => of([...KATEGORIEN]), anlegen });
      const formular = el.querySelector('form')!;
      expect(sichern(el).getAttribute('form')).toBe(formular.id);
      expect(formular.id).not.toBe('');

      const absenden = vi.fn((e: Event) => e.preventDefault());
      formular.addEventListener('submit', absenden);
      sichern(el).click();
      await fixture.whenStable();
      expect(absenden).toHaveBeenCalledOnce();
    });

    it('„Sichern“ ist gesperrt, solange die Kategorien fehlen oder gesendet wird', async () => {
      const { el } = await erstellen({ kategorien: () => NEVER }, undefined, false);
      expect(sichern(el).disabled).toBe(true);
    });

    it('„Abbrechen“ führt zur Liste', async () => {
      const { el, navigieren } = await erstellen({ kategorien: () => of([...KATEGORIEN]) });
      leiste(el).querySelector<HTMLButtonElement>('button[type="button"]')!.click();
      expect(navigieren).toHaveBeenCalledWith(['/vertraege']);
    });
  });
});
