import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { BankkontoDetailsAntwort, UebernommenerImportAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { BankkontoService } from '../bankkonto.service';
import { KontoimportService } from '../import/kontoimport.service';
import { BANKEN, KONTO_DETAILS } from '../konto-formular/konto-testdaten';
import { IMPORTE, LOESCHVORSCHAU } from './import-testdaten';
import { KontoBearbeitenSeite } from './konto-bearbeiten-seite';

const melden = vi.fn();

function problem(status: number, code: string, felder: object[] = []) {
  return new HttpErrorResponse({ status, error: { code, felder } });
}

beforeEach(() => {
  melden.mockClear();
  // Gibt es in jsdom nicht; wie im Browser meldet das Schließen `close` erst in einer eigenen Task.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    if (this.open) {
      this.open = false;
      setTimeout(() => this.dispatchEvent(new Event('close')));
    }
  };
});

/** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
async function erstellen(
  service: Partial<BankkontoService> = {},
  konto: Partial<BankkontoDetailsAntwort> = {},
  warten = true,
  kontoimporte: Partial<KontoimportService> = {},
) {
  const abrufen = vi.fn<(id: string) => Observable<BankkontoDetailsAntwort>>(() =>
    of({ ...KONTO_DETAILS, ...konto }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: BankkontoService,
        useValue: { banken: () => of(BANKEN), abrufen, ...service },
      },
      {
        provide: KontoimportService,
        useValue: { uebernommene: () => of<UebernommenerImportAntwort[]>([]), ...kontoimporte },
      },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(KontoBearbeitenSeite);
  fixture.componentRef.setInput('id', KONTO_DETAILS.id);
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
  const absenden = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  const knopf = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  // Die Rückfrage „Konto löschen“; die der Importe steht in app-konto-importe.
  const dialog = () =>
    el.querySelector<HTMLDialogElement>(':scope > app-bestaetigen-dialog dialog')!;
  const imDialog = (text: string) =>
    [...dialog().querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  const loeschenFragen = async () => {
    knopf('Konto löschen').click();
    await fixture.whenStable();
  };
  return {
    fixture,
    el,
    feld,
    setzen,
    absenden,
    knopf,
    dialog,
    imDialog,
    loeschenFragen,
    navigieren,
    abrufen,
  };
}

describe('KontoBearbeitenSeite', () => {
  describe('Laden', () => {
    it('zeigt den Ladezustand, bis Banken und Konto da sind', async () => {
      const { el } = await erstellen({ abrufen: () => NEVER }, {}, false);
      expect(el.querySelector('[role="status"]')?.textContent).toContain('Wird geladen');
      expect(el.querySelector('form')).toBeNull();
    });

    it('lädt das Konto aus der Route und zeigt bei einem Fehler „Erneut versuchen“', async () => {
      const abrufen = vi
        .fn()
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
        .mockReturnValue(of(KONTO_DETAILS));
      const { fixture, el } = await erstellen({ abrufen });
      expect(abrufen).toHaveBeenCalledWith('haushalt');
      expect(el.querySelector('form')).toBeNull();
      expect(el.textContent).toContain(
        'Das Konto konnte nicht geladen werden. Der Server ist gerade nicht erreichbar.',
      );

      el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
      await fixture.whenStable();
      expect(el.querySelector('form')).not.toBeNull();
    });

    it('führt bei einem gelöschten Konto zurück zur Finanzübersicht statt erneut zu laden', async () => {
      const { fixture, el, navigieren } = await erstellen({
        abrufen: () => throwError(() => problem(404, 'NICHT_GEFUNDEN')),
      });
      expect(el.textContent).toContain('Dieses Konto gibt es nicht mehr.');
      el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
      await fixture.whenStable();
      expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
    });
  });

  describe('Felder', () => {
    it('füllt das Formular mit dem Konto, ohne dass es als Änderung zählt (KB-1)', async () => {
      const { feld } = await erstellen({}, { kontotyp: 'TAGESGELD', zinssatz: '2.25' });
      expect(feld<HTMLSelectElement>('bank')!.value).toBe('schluessel:ING');
      expect(feld('name')!.value).toBe('Haushaltskonto');
      expect(feld<HTMLSelectElement>('kontotyp')!.value).toBe('TAGESGELD');
      expect(feld('zinssatz')!.value).toBe('2,25');
      expect(feld<HTMLSelectElement>('waehrung')!.value).toBe('EUR');
      expect(feld('iban')!.value).toBe('DE23 5001 0517 0000 1234 56');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('zeigt eine andere, schon verwendete Bank in der Auswahl', async () => {
      const { feld } = await erstellen({}, { bank: BANKEN[3] });
      expect(feld<HTMLSelectElement>('bank')!.value).toBe('name:Sparkasse Köln');
    });

    it('zeigt Währung und IBAN nur zum Lesen, wenn das Backend sie sperrt (KB-4, KB-8)', async () => {
      const { el, feld } = await erstellen({}, { waehrungAenderbar: false, ibanAenderbar: false });
      expect(feld('waehrung')).toBeNull();
      expect(feld('iban')).toBeNull();
      const lesen = [...el.querySelectorAll<HTMLInputElement>('input[readonly]')];
      expect(lesen.map((i) => i.value)).toEqual(['EUR – Euro', 'DE23 5001 0517 0000 1234 56']);
      expect(
        lesen.map((i) => document.getElementById(i.getAttribute('aria-describedby')!)?.textContent),
      ).toEqual([
        'Lässt sich nicht mehr ändern, weil das Konto schon Buchungen hat.',
        'Lässt sich nicht mehr ändern, weil es schon Importe gibt.',
      ]);
    });
  });

  describe('Speichern', () => {
    it('sendet die Angaben mit der Version, meldet das Speichern und öffnet das Konto (KB-3)', async () => {
      const aendern = vi.fn(() => of({ ...KONTO_DETAILS, name: 'Gemeinsames Konto', version: 4 }));
      const { setzen, absenden, navigieren } = await erstellen({ aendern });
      await setzen('name', 'Gemeinsames Konto');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
      await absenden();

      expect(aendern).toHaveBeenCalledWith('haushalt', {
        version: 3,
        bankSchluessel: 'ING',
        bankName: null,
        name: 'Gemeinsames Konto',
        kontotyp: 'GIROKONTO',
        waehrung: 'EUR',
        iban: 'DE23 5001 0517 0000 1234 56',
        zinssatz: null,
        kontostand: null,
      });
      expect(melden).toHaveBeenCalledWith({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.bankkonto.gespeichert',
          parameter: { name: 'Gemeinsames Konto' },
        },
      });
      expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'haushalt']);
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('speichert bei doppeltem Absenden nur einmal, auch bevor die Sperre gezeichnet ist', async () => {
      const aendern = vi.fn(() => NEVER);
      const { el, setzen } = await erstellen({ aendern });
      await setzen('name', 'Gemeinsames Konto');
      const form = el.querySelector('form')!;
      form.dispatchEvent(new Event('submit'));
      form.dispatchEvent(new Event('submit'));
      expect(aendern).toHaveBeenCalledTimes(1);
    });

    it('sendet gesperrte Angaben unverändert mit', async () => {
      const aendern = vi.fn(() => of(KONTO_DETAILS));
      const { absenden } = await erstellen(
        { aendern },
        { waehrungAenderbar: false, ibanAenderbar: false },
      );
      await absenden();
      expect(aendern).toHaveBeenCalledWith(
        'haushalt',
        expect.objectContaining({ waehrung: 'EUR', iban: 'DE23 5001 0517 0000 1234 56' }),
      );
    });

    it('zeigt ohne eingegebenen Kontostand kein Feld dafür (KB-7)', async () => {
      const { feld } = await erstellen();
      expect(feld('kontostand')).toBeNull();
    });

    it('korrigiert einen eingegebenen Kontostand am festen Tag (KB-7)', async () => {
      const aendern = vi.fn(() => of(KONTO_DETAILS));
      const { el, feld, setzen, absenden } = await erstellen(
        { aendern },
        { eingegebenerKontostand: { datum: '2026-12-17', betrag: '1250.00' } },
      );
      const kontostand = feld('kontostand')!;
      expect(el.querySelector(`label[for="${kontostand.id}"]`)?.textContent?.trim()).toBe(
        'Kontostand am 17.12.2026 *',
      );
      expect(kontostand.value).toBe('1.250,00');
      await setzen('kontostand', '-80,5');
      await absenden();
      expect(aendern).toHaveBeenCalledWith(
        'haushalt',
        expect.objectContaining({ kontostand: '-80.5', version: 3 }),
      );
    });

    it('verlangt den eingegebenen Kontostand mit Beispiel im Format (KB-7)', async () => {
      const aendern = vi.fn(() => of(KONTO_DETAILS));
      const { el, feld, setzen, absenden } = await erstellen(
        { aendern },
        { eingegebenerKontostand: { datum: '2026-12-17', betrag: '1250.00' } },
      );
      await setzen('kontostand', '');
      await absenden();
      expect(aendern).not.toHaveBeenCalled();
      expect(el.querySelector(`#${feld('kontostand')!.id}-fehler`)?.textContent?.trim()).toBe(
        'Bitte gib den Kontostand ein, z. B. 1.250,00.',
      );
    });

    it('zeigt eine inzwischen gesperrte Angabe als Feldfehler', async () => {
      const aendern = () =>
        throwError(() =>
          problem(400, 'VALIDIERUNG', [
            { feld: 'waehrung', code: 'NichtAenderbar', parameter: {} },
            { feld: 'iban', code: 'NichtAenderbar', parameter: {} },
          ]),
        );
      const { el, feld, absenden } = await erstellen({ aendern });
      await absenden();
      const fehlerAm = (name: string) =>
        el.querySelector(`#${feld(name)!.id}-fehler`)?.textContent?.trim();
      expect(fehlerAm('waehrung')).toBe(
        'Die Währung lässt sich nicht mehr ändern, weil das Konto inzwischen Buchungen hat.',
      );
      expect(fehlerAm('iban')).toBe(
        'Die IBAN lässt sich nicht mehr ändern, weil es inzwischen Importe gibt.',
      );
    });

    it('verwirft bei 409 die Eingaben, lädt den aktuellen Stand und meldet es', async () => {
      const abrufen = vi
        .fn()
        .mockReturnValueOnce(of(KONTO_DETAILS))
        .mockReturnValue(of({ ...KONTO_DETAILS, name: 'Von anderswo', version: 4 }));
      const aendern = vi.fn(() => throwError(() => problem(409, 'KONFLIKT')));
      const { feld, setzen, absenden, navigieren } = await erstellen({ abrufen, aendern });
      await setzen('name', 'Meine Eingabe');
      await absenden();

      expect(melden).toHaveBeenCalledWith({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.bankkonto.konfliktBearbeiten' },
      });
      expect(abrufen).toHaveBeenCalledTimes(2);
      expect(feld('name')!.value).toBe('Von anderswo');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
      expect(navigieren).not.toHaveBeenCalled();
    });

    it('meldet nach 409 eine neue Eingabe wieder als ungespeichert', async () => {
      const abrufen = vi
        .fn()
        .mockReturnValueOnce(of(KONTO_DETAILS))
        .mockReturnValue(of({ ...KONTO_DETAILS, name: 'Von anderswo', version: 4 }));
      const aendern = vi.fn(() => throwError(() => problem(409, 'KONFLIKT')));
      const { setzen, absenden } = await erstellen({ abrufen, aendern });
      await setzen('name', 'Meine Eingabe');
      await absenden();
      const ungespeichert = TestBed.inject(UngespeicherteEingaben);
      expect(ungespeichert.vorhanden()).toBe(false);

      await setzen('name', 'Zweiter Versuch');
      expect(ungespeichert.vorhanden()).toBe(true);
    });

    it('führt bei einem inzwischen gelöschten Konto zurück zur Finanzübersicht', async () => {
      const aendern = () => throwError(() => problem(404, 'NICHT_GEFUNDEN'));
      const { absenden, navigieren } = await erstellen({ aendern });
      await absenden();
      expect(melden).toHaveBeenCalledWith({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.bankkonto.nichtGefunden' },
      });
      expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
    });

    it('nennt beim Konto eines anderen Mitglieds den Grund im Fehler-Toast', async () => {
      const aendern = () => throwError(() => problem(403, 'NUR_FUER_INHABER'));
      const { feld, setzen, absenden, navigieren } = await erstellen({ aendern });
      await setzen('name', 'Meine Eingabe');
      await absenden();
      expect(melden).toHaveBeenCalledWith({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.bankkonto.speichernFehler' },
        text: { schluessel: 'gemeinsam.fehler.nurFuerInhaber' },
      });
      expect(feld('name')!.value).toBe('Meine Eingabe');
      expect(navigieren).not.toHaveBeenCalled();
    });

    it('nennt im Pfad der Kopfzeile das Konto und führt dorthin (KB-3)', async () => {
      await erstellen();
      const pfad = TestBed.inject(Seitenaktionen).aktionen().pfad!;
      expect(pfad.text).toBe('Haushaltskonto');
      expect(TestBed.inject(Router).serializeUrl(pfad.ziel as UrlTree)).toBe(
        '/finanzen/konten/haushalt',
      );
    });

    it('„Abbrechen“ führt ohne Anfrage zurück zum Konto', async () => {
      const aendern = vi.fn();
      const { el, fixture, navigieren } = await erstellen({ aendern });
      el.querySelector<HTMLButtonElement>('form .knopf-abbrechen')!.click();
      await fixture.whenStable();
      expect(aendern).not.toHaveBeenCalled();
      expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'haushalt']);
    });
  });

  describe('Löschen', () => {
    it('fragt mit Name und Anzahl der Buchungen nach (KB-5, KB-6)', async () => {
      const { dialog, loeschenFragen } = await erstellen();
      expect(dialog().open).toBe(false);
      await loeschenFragen();
      expect(dialog().open).toBe(true);
      expect(dialog().querySelector('h2')?.textContent).toBe('„Haushaltskonto“ löschen?');
      expect(dialog().querySelector('p')?.textContent).toBe(
        'Das Konto und 1.213 Buchungen werden endgültig gelöscht.',
      );
    });

    it('nennt bei einem gemeinsamen Konto alle im Haushalt (KB-6)', async () => {
      const { dialog, loeschenFragen } = await erstellen({}, { inhaberId: null });
      await loeschenFragen();
      expect(dialog().querySelector('p')?.textContent).toBe(
        'Das Konto und 1.213 Buchungen werden für alle in deinem Haushalt endgültig gelöscht.',
      );
    });

    it('sagt ohne Buchungen nur, dass das Konto gelöscht wird', async () => {
      const { dialog, loeschenFragen } = await erstellen({}, { anzahlBuchungen: 0 });
      await loeschenFragen();
      expect(dialog().querySelector('p')?.textContent).toBe('Das Konto wird endgültig gelöscht.');
    });

    it('löscht mit der Version, meldet es und öffnet die Finanzübersicht', async () => {
      const loeschen = vi.fn(() => of(undefined));
      const { fixture, imDialog, loeschenFragen, navigieren } = await erstellen({ loeschen });
      await loeschenFragen();
      imDialog('Konto löschen').click();
      await fixture.whenStable();

      expect(loeschen).toHaveBeenCalledWith('haushalt', 3);
      expect(melden).toHaveBeenCalledWith({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.bankkonto.geloescht',
          parameter: { name: 'Haushaltskonto' },
        },
      });
      expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
    });

    it('löscht bei einem Doppelklick in der Rückfrage nur einmal', async () => {
      const loeschen = vi.fn(() => NEVER);
      const { imDialog, loeschenFragen } = await erstellen({ loeschen });
      await loeschenFragen();
      imDialog('Konto löschen').click();
      imDialog('Konto löschen').click();
      expect(loeschen).toHaveBeenCalledTimes(1);
    });

    it('lässt die Rückfrage offen, solange gelöscht wird, und nach einem Fehler', async () => {
      const antwort = new Subject<void>();
      const { fixture, dialog, imDialog, loeschenFragen, navigieren } = await erstellen({
        loeschen: () => antwort,
      });
      await loeschenFragen();
      imDialog('Konto löschen').click();
      fixture.detectChanges();

      expect(dialog().open).toBe(true);
      const ja = imDialog('Wird gelöscht …');
      expect(ja.getAttribute('aria-busy')).toBe('true');
      expect(ja.getAttribute('aria-disabled')).toBe('true');
      expect(imDialog('Abbrechen').disabled).toBe(true);

      antwort.error(new HttpErrorResponse({ status: 0 }));
      await fixture.whenStable();
      expect(dialog().open).toBe(true);
      expect(imDialog('Konto löschen').getAttribute('aria-busy')).toBeNull();
      expect(melden).toHaveBeenCalledWith({
        art: 'fehler',
        titel: {
          schluessel: 'gemeinsam.meldung.bankkonto.loeschenFehler',
          parameter: { name: 'Haushaltskonto' },
        },
        text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
      });
      expect(navigieren).not.toHaveBeenCalled();
    });

    it('„Abbrechen“ schließt die Rückfrage ohne Anfrage', async () => {
      const loeschen = vi.fn();
      const { fixture, dialog, imDialog, loeschenFragen } = await erstellen({ loeschen });
      await loeschenFragen();
      imDialog('Abbrechen').click();
      await new Promise((fertig) => setTimeout(fertig));
      await fixture.whenStable();
      expect(dialog().open).toBe(false);
      expect(loeschen).not.toHaveBeenCalled();
    });

    it('schließt bei 409 die Rückfrage, lädt neu und meldet es', async () => {
      const abrufen = vi
        .fn()
        .mockReturnValueOnce(of(KONTO_DETAILS))
        .mockReturnValue(of({ ...KONTO_DETAILS, anzahlBuchungen: 1214, version: 4 }));
      const loeschen = () => throwError(() => problem(409, 'KONFLIKT'));
      const { fixture, dialog, imDialog, loeschenFragen, navigieren } = await erstellen({
        abrufen,
        loeschen,
      });
      await loeschenFragen();
      imDialog('Konto löschen').click();
      await new Promise((fertig) => setTimeout(fertig));
      await fixture.whenStable();

      expect(dialog().open).toBe(false);
      expect(melden).toHaveBeenCalledWith({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.bankkonto.konfliktLoeschen' },
      });
      expect(abrufen).toHaveBeenCalledTimes(2);
      expect(navigieren).not.toHaveBeenCalled();
    });
  });

  describe('Importe', () => {
    const EINGEGEBEN = { datum: '2026-12-18', betrag: '3780.65' };

    /** Konto mit zwei Importen; nach dem Löschen des neuesten kommt {@code danach} und ein Import weniger. */
    async function mitImporten(danach: Partial<BankkontoDetailsAntwort>) {
      const vorher = { ...KONTO_DETAILS, ibanAenderbar: false, eingegebenerKontostand: EINGEGEBEN };
      const abrufen = vi
        .fn()
        .mockReturnValueOnce(of(vorher))
        .mockReturnValue(of({ ...vorher, ...danach }));
      const uebernommene = vi
        .fn()
        .mockReturnValueOnce(of(IMPORTE.slice(0, 2)))
        .mockReturnValue(of(IMPORTE.slice(1, 2)));
      const aendern = vi.fn(() => of(KONTO_DETAILS));
      const seite = await erstellen({ abrufen, aendern }, {}, true, {
        uebernommene,
        loeschvorschau: () => of(LOESCHVORSCHAU),
        verwerfen: () => of(undefined),
      });
      const importLoeschen = async () => {
        seite.el
          .querySelector<HTMLButtonElement>(
            '[aria-label="Import vom 20.12.2026 (umsaetze_dezember.csv) löschen"]',
          )!
          .click();
        await seite.fixture.whenStable();
        const frage = seite.el.querySelector('app-konto-importe dialog')!;
        [...frage.querySelectorAll('button')]
          .find((b) => b.textContent?.trim() === 'Import löschen')!
          .click();
        await seite.fixture.whenStable();
      };
      return { ...seite, abrufen, uebernommene, aendern, importLoeschen };
    }

    it('setzt nach dem letzten Import den Fokus ins Formular, nicht an „Konto löschen“', async () => {
      const uebernommene = vi
        .fn()
        .mockReturnValueOnce(of(IMPORTE.slice(0, 1)))
        .mockReturnValue(of([]));
      const { el, fixture } = await erstellen({}, {}, true, {
        uebernommene,
        loeschvorschau: () => of({ ...LOESCHVORSCHAU, einzigerImport: true }),
        verwerfen: () => of(undefined),
      });
      // jsdom scrollt nicht, nur am Element gestubbt; im Browser prüft das der E2E-Test „unter der Leiste“.
      const scrollen = vi.fn();
      el.querySelector<HTMLElement>('fieldset.konto-gruppe')!.scrollIntoView = scrollen;
      el.querySelector<HTMLButtonElement>('app-konto-importe .knopf-entfernen')!.click();
      await fixture.whenStable();
      [...el.querySelectorAll('app-konto-importe dialog button')]
        .find((b) => b.textContent?.trim() === 'Import löschen')!
        .dispatchEvent(new Event('click'));
      await fixture.whenStable();

      expect(el.querySelector('app-konto-importe section')).toBeNull();
      const fokus = document.activeElement;
      expect(fokus?.tagName).toBe('FIELDSET');
      expect(fokus?.querySelector('legend')?.textContent?.trim()).toBe('Konto');
      expect(scrollen).toHaveBeenCalled();
    });

    it('zeigt die Karte „Importe“ zwischen Formular und „Konto löschen“ (IL-1)', async () => {
      const { el } = await mitImporten({});
      const titel = [...el.querySelectorAll('section h2')].map((h) => h.textContent?.trim());
      expect(titel).toEqual(['Importe', 'Konto löschen']);
      expect(el.querySelectorAll('app-konto-importe .zeile')).toHaveLength(2);
    });

    it('lädt nach dem Löschen Konto und Importe neu, die Eingaben bleiben (IL-3)', async () => {
      const { el, feld, setzen, absenden, abrufen, uebernommene, aendern, importLoeschen } =
        await mitImporten({ ibanAenderbar: true });
      expect(feld('iban')).toBeNull();
      await setzen('name', 'Girokonto');
      await setzen('kontostand', '100,00');
      await importLoeschen();

      expect(abrufen).toHaveBeenCalledTimes(2);
      expect(uebernommene).toHaveBeenCalledTimes(2);
      expect(el.querySelectorAll('app-konto-importe .zeile')).toHaveLength(1);
      expect(feld('name')!.value).toBe('Girokonto');
      expect(feld('kontostand')!.value).toBe('100,00');
      // Die IBAN ist wieder änderbar, mit demselben Wert.
      expect(feld('iban')!.value).toBe('DE23 5001 0517 0000 1234 56');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);

      await absenden();
      expect(aendern).toHaveBeenCalledWith(
        'haushalt',
        expect.objectContaining({ name: 'Girokonto', kontostand: '100', version: 3 }),
      );
    });

    it('nimmt einen anderen eingegebenen Kontostand vom Backend, weil er zu einem anderen Tag gehört', async () => {
      const { el, feld, importLoeschen } = await mitImporten({
        eingegebenerKontostand: { datum: '2026-11-30', betrag: '2480.50' },
      });
      await importLoeschen();
      const kontostand = feld('kontostand')!;
      expect(kontostand.value).toBe('2.480,50');
      expect(el.querySelector(`label[for="${kontostand.id}"]`)?.textContent?.trim()).toBe(
        'Kontostand am 30.11.2026 *',
      );
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('lässt das Feld „Kontostand“ fort, wenn danach ein Auszug gilt', async () => {
      const { feld, importLoeschen } = await mitImporten({ eingegebenerKontostand: null });
      await importLoeschen();
      expect(feld('kontostand')).toBeNull();
    });

    it('behält den alten Stand des Kontos, wenn es inzwischen geändert wurde (409 erst beim Speichern)', async () => {
      const { el, feld, setzen, importLoeschen } = await mitImporten({
        ibanAenderbar: true,
        version: 4,
      });
      await setzen('name', 'Girokonto');
      await importLoeschen();
      expect(feld('name')!.value).toBe('Girokonto');
      expect(feld('iban')).toBeNull();
      expect(el.querySelectorAll('app-konto-importe .zeile')).toHaveLength(1);
    });
  });
});
