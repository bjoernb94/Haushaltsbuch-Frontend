import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import {
  BankkontoDetailsAntwort,
  BuchungAntwort,
  KategorieAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { testKategorie } from '../../../core/kategorien/kategorie-testdaten';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { BuchungService } from '../buchung.service';
import { AUSGABE, NICHT_IM_AUSZUG } from '../konto/buchung-testdaten';
import { KontoNavigation } from '../konto/konto-navigation';
import { KontoSeite } from '../konto/konto-seite';
import { KONTO_DETAILS } from '../konto-formular/konto-testdaten';
import { BuchungDialog } from './buchung-dialog';

const melden = vi.fn();
const schliessen = vi.fn();
const nachAenderung = vi.fn();
const warte = () => new Promise((fertig) => setTimeout(fertig));

function problem(status: number, code: string, felder: object[] = []) {
  return new HttpErrorResponse({ status, error: { code, felder } });
}

const ANTWORT: BuchungAntwort = {
  bankkontoId: 'haushalt',
  id: 'b-9',
  version: 0,
  herkunft: 'VON_HAND',
  richtung: 'AUSGABE',
  betrag: '42.00',
  betragMitVorzeichen: '-42.00',
  datum: '2026-12-18',
  name: 'Konzertkarten',
  nameLautBank: null,
  verwendungszweck: null,
  buchungstext: null,
  mandat: null,
  referenz: null,
  gegenIban: null,
  kategorie: null,
  kategorieHerkunft: null,
};

/** Der Katalog: Lebensmittel (Standard) und eine eigene Einnahme für Buchungen, eine nur für Verträge. */
const KATALOG: KategorieAntwort[] = [
  testKategorie({ id: 'k-lebensmittel', schluessel: 'LEBENSMITTEL', name: null, farbe: 'GRUEN' }),
  testKategorie({ id: 'k-zinsen', name: 'Zinsen', art: 'EINNAHME' }),
  testKategorie({
    id: 'k-vertrag',
    name: 'Nur Verträge',
    fuerBuchungen: false,
    fuerVertraege: true,
  }),
];

beforeEach(() => {
  melden.mockClear();
  schliessen.mockClear();
  nachAenderung.mockClear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

/** Der Dialog über einer simulierten Kontoseite; {@code buchungId} öffnet eine Buchung der Liste. */
async function dialog({
  konto = {} as Partial<BankkontoDetailsAntwort>,
  buchungen = [NICHT_IM_AUSZUG, AUSGABE] as MonatsbuchungAntwort[],
  buchungId = undefined as string | undefined,
  service = {} as Partial<Record<keyof BuchungService, unknown>>,
  kategorien = (() => of(KATALOG)) as () => Observable<KategorieAntwort[]>,
} = {}) {
  const laedtNeu = signal(false);
  const liste = signal(buchungen);
  TestBed.configureTestingModule({
    providers: [
      { provide: Benachrichtigungen, useValue: { melden } },
      { provide: BuchungService, useValue: service },
      { provide: KategorieService, useValue: { abrufen: kategorien } },
      { provide: KontoNavigation, useValue: { schliessen } },
      {
        provide: KontoSeite,
        useValue: {
          id: () => 'haushalt',
          konto: signal({ ...KONTO_DETAILS, ...konto }),
          waehrung: () => 'EUR',
          listeGeladen: () => true,
          laedtNeu,
          buchung: (id: string) => liste().find((b) => b.id === id) ?? null,
          nachAenderung,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(BuchungDialog);
  fixture.componentRef.setInput('buchungId', buchungId);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const feld = (name: string) => el.querySelector<HTMLInputElement>(`#buchung-${name}`);
  const setzen = async (name: string, wert: string) => {
    const input = feld(name)!;
    input.value = wert;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const absenden = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  const fehler = (name: string) => el.querySelector(`#buchung-${name}-fehler`)?.textContent?.trim();
  const knopf = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  const text = (selektor: string) => el.querySelector(selektor)?.textContent?.trim();
  return { fixture, el, feld, setzen, absenden, fehler, knopf, text, laedtNeu, liste };
}

describe('BuchungDialog: erfassen', () => {
  it('belegt Ausgabe und heute vor und setzt den Cursor in den Betrag (BE-3)', async () => {
    const { el, feld, text } = await dialog();
    expect(el.querySelector('dialog')!.open).toBe(true);
    expect(text('h2')).toBe('Buchung erfassen');
    expect(text('.konto')).toBe('Haushaltskonto · ING');
    expect(el.querySelector<HTMLInputElement>('input[value="AUSGABE"]')!.checked).toBe(true);
    expect(feld('datum')!.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(feld('betrag')!.placeholder).toBe('z. B. 42,00');
    expect(text('.mit-einheit .einheit')).toBe('€');
    expect(document.activeElement).toBe(feld('betrag'));
    expect(feld('kontostandDavor')).toBeNull();
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
  });

  it('prüft vor dem Absenden und schickt dann die Anfrage, meldet und schließt', async () => {
    const erfassen = vi.fn(() => of(ANTWORT));
    const { setzen, absenden, fehler, el } = await dialog({ service: { erfassen } });
    await absenden();
    expect(erfassen).not.toHaveBeenCalled();
    expect(fehler('betrag')).toBe('Bitte gib einen gültigen Betrag ein, z. B. 42,00.');
    expect(fehler('name')).toBe('Bitte gib einen Namen ein, z. B. Wocheneinkauf.');
    expect(el.querySelector('[data-fehlerbox]')).not.toBeNull();

    await setzen('betrag', '42');
    await setzen('name', 'Konzertkarten');
    await setzen('datum', '2026-12-18');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
    await absenden();
    expect(erfassen).toHaveBeenCalledWith('haushalt', {
      richtung: 'AUSGABE',
      betrag: '42',
      datum: '2026-12-18',
      name: 'Konzertkarten',
      verwendungszweck: null,
      kontostandDavor: null,
      kategorieId: null,
    });
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.buchung.erfasst',
        parameter: { name: 'Konzertkarten' },
      },
    });
    expect(nachAenderung).toHaveBeenCalledWith({ art: 'erfasst', buchung: ANTWORT });
    expect(schliessen).toHaveBeenCalledWith('haushalt');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
  });

  it('fragt bei der ersten Buchung nach dem Kontostand davor (BE-6)', async () => {
    const erfassen = vi.fn(() => of(ANTWORT));
    const { feld, setzen, absenden, fehler, el } = await dialog({
      konto: { ersterBuchungstag: null },
      service: { erfassen },
    });
    expect(feld('kontostandDavor')!.placeholder).toBe('z. B. 1.250,00');
    expect(el.querySelector('#buchung-kontostandDavor-hinweis')).not.toBeNull();
    await setzen('betrag', '42');
    await setzen('name', 'Konzertkarten');
    await absenden();
    expect(fehler('kontostandDavor')).toBe('Bitte gib den Kontostand ein, z. B. 1.250,00.');
    await setzen('kontostandDavor', '-80,50');
    await absenden();
    expect(erfassen).toHaveBeenCalledWith(
      'haushalt',
      expect.objectContaining({ kontostandDavor: '-80.5' }),
    );
  });

  it('weist auf schon importierte Auszüge hin, ohne das Speichern zu sperren (BE-5)', async () => {
    const { setzen, el } = await dialog({
      konto: { abgedeckteZeitraeume: [{ von: '2022-11-01', bis: '2026-12-20' }] },
    });
    await setzen('datum', '2026-12-19');
    expect(el.querySelector('app-hinweis-box')?.textContent).toContain(
      'Bis 20.12.2026 sind deine Auszüge schon importiert. Steht die Buchung dort schon, brauchst du sie nicht zu erfassen.',
    );
    await setzen('datum', '2026-12-21');
    expect(el.querySelector('app-hinweis-box')).toBeNull();
  });

  it('zeigt Feldfehler des Backends, nach einem anderen Fehler einen Toast; der Dialog bleibt', async () => {
    const erfassen = vi
      .fn<() => Observable<BuchungAntwort>>()
      .mockReturnValueOnce(
        throwError(() =>
          problem(400, 'VALIDIERUNG', [
            { feld: 'datum', code: 'VorErstemBuchungstag', parameter: { ab: '2022-11-01' } },
          ]),
        ),
      )
      .mockReturnValueOnce(throwError(() => problem(500, 'INTERNER_FEHLER')));
    const { setzen, absenden, fehler, feld } = await dialog({ service: { erfassen } });
    await setzen('betrag', '42');
    await setzen('name', 'Konzertkarten');
    await absenden();
    expect(fehler('datum')).toBe(
      'Bitte wähle ein Datum ab dem 01.11.2022. Alles davor steckt schon im Anfangsbestand.',
    );
    await absenden();
    expect(melden).toHaveBeenLastCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: {
          schluessel: 'gemeinsam.meldung.buchung.speichernFehler',
          parameter: { name: 'Konzertkarten' },
        },
      }),
    );
    expect(schliessen).not.toHaveBeenCalled();
    expect(feld('betrag')!.value).toBe('42,00');
  });

  it('lädt neu, wenn inzwischen jemand die erste Buchung erfasst hat', async () => {
    const erfassen = () =>
      throwError(() =>
        problem(400, 'VALIDIERUNG', [
          { feld: 'kontostandDavor', code: 'NichtAenderbar', parameter: {} },
        ]),
      );
    const { setzen, absenden } = await dialog({
      konto: { ersterBuchungstag: null },
      service: { erfassen },
    });
    await setzen('betrag', '42');
    await setzen('name', 'Konzertkarten');
    await setzen('kontostandDavor', '100');
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.buchung.kontostandInzwischen' },
    });
    expect(nachAenderung).toHaveBeenCalledWith({ art: 'veraltet' });
  });

  it('schließt mit Abbrechen, Esc und einem Klick neben den Dialog über die Route', async () => {
    const { el, knopf, fixture } = await dialog();
    knopf('Abbrechen').click();
    const box = el.querySelector('dialog')!;
    box.dispatchEvent(new Event('cancel', { cancelable: true }));
    box.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(schliessen).toHaveBeenCalledTimes(3);
    // Schließt der Browser selbst (wiederholtes Esc), bleibt er offen, bis die Route geht.
    box.open = false;
    box.dispatchEvent(new Event('close'));
    expect(box.open).toBe(true);
    expect(schliessen).toHaveBeenCalledTimes(4);
    fixture.destroy();
  });
});

describe('BuchungDialog: bearbeiten', () => {
  it('schließt still, wenn die Buchung nicht in der Liste steht (geteilter Link)', async () => {
    await dialog({ buchungId: 'gibt-es-nicht' });
    expect(schliessen).toHaveBeenCalledWith('haushalt');
  });

  it('füllt mit der Buchung von Hand und speichert mit ihrer Version (BU-2)', async () => {
    const aendern = vi.fn(() => of({ ...ANTWORT, name: 'Tannenbaum' }));
    const { feld, text, setzen, absenden, el } = await dialog({
      buchungId: 'b-3',
      service: { aendern },
    });
    expect(text('h2')).toBe('Buchung bearbeiten');
    expect(feld('betrag')!.value).toBe('39,90');
    expect(feld('name')!.value).toBe('Weihnachtsbaum');
    expect(el.querySelector('.loeschen')).not.toBeNull();
    await setzen('name', 'Tannenbaum');
    await absenden();
    expect(aendern).toHaveBeenCalledWith('haushalt', 'b-3', {
      version: 0,
      richtung: 'AUSGABE',
      betrag: '39.90',
      datum: '2026-12-19',
      name: 'Tannenbaum',
      verwendungszweck: null,
      kategorieId: 'k-lebensmittel',
    });
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.buchung.gespeichert',
        parameter: { name: 'Tannenbaum' },
      },
    });
    expect(nachAenderung).toHaveBeenCalledWith({
      art: 'geaendert',
      buchung: { ...ANTWORT, name: 'Tannenbaum' },
    });
  });

  it('nennt im Toast den Namen laut Bank, wenn die Buchung keinen eigenen hat', async () => {
    for (const [antwort, name] of [
      [{ ...ANTWORT, name: null, nameLautBank: 'ZINSEN' }, 'ZINSEN'],
      [{ ...ANTWORT, name: null, nameLautBank: null }, ''],
    ] as const) {
      TestBed.resetTestingModule();
      melden.mockClear();
      const { absenden } = await dialog({
        buchungId: 'b-3',
        service: { aendern: vi.fn(() => of(antwort)) },
      });
      await absenden();
      expect(melden).toHaveBeenCalledWith({
        art: 'erfolg',
        titel: { schluessel: 'gemeinsam.meldung.buchung.gespeichert', parameter: { name } },
      });
    }
  });

  it('ändert bei einer Buchung aus dem Auszug nur den Namen und zeigt die übrigen Angaben (BU-4, BU-5)', async () => {
    const { feld, text, el } = await dialog({ buchungId: 'b-1' });
    expect(text('h2')).toBe('Buchung bearbeiten');
    expect(document.activeElement).toBe(feld('name'));
    expect(feld('name')!.placeholder).toBe('SUPERMARKT MUSTERSTADT');
    expect(feld('betrag')).toBeNull();
    expect([...el.querySelectorAll('dt')].map((dt) => dt.textContent?.trim())).toEqual([
      'Betrag',
      'Datum',
      'Name laut Bank',
      'Verwendungszweck',
    ]);
    expect(el.querySelector('.loeschen')).toBeNull();
    expect(el.querySelector('form .aktionen .knopf-primaer')?.textContent?.trim()).toBe(
      'Buchung speichern',
    );
  });

  it('füllt bei 409 mit dem neuen Stand, sobald er geladen ist', async () => {
    const aendern = () => throwError(() => problem(409, 'KONFLIKT'));
    const { setzen, absenden, feld, laedtNeu, liste, fixture } = await dialog({
      buchungId: 'b-3',
      service: { aendern },
    });
    await setzen('name', 'Tannenbaum');
    laedtNeu.set(true);
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.buchung.konfliktBearbeiten' },
    });
    expect(nachAenderung).toHaveBeenCalledWith({ art: 'veraltet' });
    liste.set([{ ...NICHT_IM_AUSZUG, name: 'Christbaum', version: 1 }, AUSGABE]);
    laedtNeu.set(false);
    await fixture.whenStable();
    expect(feld('name')!.value).toBe('Christbaum');
    expect(schliessen).not.toHaveBeenCalled();

    // Eine neue Eingabe zählt wieder als ungespeichert.
    const ungespeichert = TestBed.inject(UngespeicherteEingaben);
    expect(ungespeichert.vorhanden()).toBe(false);
    await setzen('name', 'Nordmanntanne');
    expect(ungespeichert.vorhanden()).toBe(true);
  });

  it('schließt bei 404 mit Hinweis', async () => {
    const aendern = () => throwError(() => problem(404, 'NICHT_GEFUNDEN'));
    const { absenden } = await dialog({ buchungId: 'b-3', service: { aendern } });
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.buchung.nichtGefunden' },
    });
    expect(schliessen).toHaveBeenCalledWith('haushalt');
  });
});

describe('BuchungDialog: löschen', () => {
  const VORSCHAU = {
    kontostandVorher: { wert: '-124.80', waehrung: 'EUR' },
    kontostandNachher: { wert: '-82.80', waehrung: 'EUR' },
  } as const;

  it('fragt mit dem Kontostand vom Backend nach und löscht mit der Version (BU-3)', async () => {
    const loeschen = vi.fn(() => of(undefined));
    const { knopf, el, fixture } = await dialog({
      buchungId: 'b-3',
      service: { loeschvorschau: () => of(VORSCHAU), loeschen },
    });
    knopf('Buchung löschen').click();
    await fixture.whenStable();
    const frage = el.querySelector('app-bestaetigen-dialog dialog')!;
    expect(frage.querySelector('h2')?.textContent?.trim()).toBe('„Weihnachtsbaum“ löschen?');
    expect(frage.querySelector('p')?.textContent?.trim()).toBe(
      'Dein Kontostand ändert sich dadurch von -124,80\u00a0€ auf -82,80\u00a0€. Das lässt sich nicht rückgängig machen.',
    );
    [...frage.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Buchung löschen')!
      .click();
    await fixture.whenStable();
    expect(loeschen).toHaveBeenCalledWith('haushalt', 'b-3', 0);
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.buchung.geloescht',
        parameter: { name: 'Weihnachtsbaum' },
      },
    });
    expect(nachAenderung).toHaveBeenCalledWith({ art: 'geloescht', buchung: NICHT_IM_AUSZUG });
    expect(schliessen).toHaveBeenCalled();
  });

  it('schließt die Rückfrage mit „Abbrechen“ ohne Anfrage', async () => {
    const loeschen = vi.fn();
    const { knopf, el, fixture } = await dialog({
      buchungId: 'b-3',
      service: { loeschvorschau: () => of(VORSCHAU), loeschen },
    });
    knopf('Buchung löschen').click();
    await fixture.whenStable();
    const frage = el.querySelector('app-bestaetigen-dialog dialog')!;
    [...frage.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Abbrechen')!
      .click();
    await fixture.whenStable();
    await warte();
    expect(loeschen).not.toHaveBeenCalled();
    expect(frage.hasAttribute('open') && (frage as HTMLDialogElement).open).toBe(false);
  });

  it('meldet Fehler der Vorschau und beim Löschen, bei 409 lädt er neu', async () => {
    const loeschen = new Subject<void>();
    const { knopf, fixture, el } = await dialog({
      buchungId: 'b-3',
      service: {
        loeschvorschau: vi
          .fn()
          .mockReturnValueOnce(throwError(() => problem(500, 'INTERNER_FEHLER')))
          .mockReturnValue(of(VORSCHAU)),
        loeschen: () => loeschen,
      },
    });
    knopf('Buchung löschen').click();
    await fixture.whenStable();
    expect(melden).toHaveBeenLastCalledWith(
      expect.objectContaining({
        titel: {
          schluessel: 'gemeinsam.meldung.buchung.loeschenFehler',
          parameter: { name: 'Weihnachtsbaum' },
        },
      }),
    );
    knopf('Buchung löschen').click();
    await fixture.whenStable();
    const frage = el.querySelector('app-bestaetigen-dialog dialog')!;
    [...frage.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Buchung löschen')!
      .click();
    loeschen.error(problem(409, 'AUS_KONTOAUSZUG'));
    await fixture.whenStable();
    expect(melden).toHaveBeenLastCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.buchung.konfliktLoeschen' },
    });
    expect(nachAenderung).toHaveBeenCalledWith({ art: 'veraltet' });
  });
});

describe('BuchungDialog: Kategorie', () => {
  const gruppen = (el: HTMLElement) =>
    [...el.querySelectorAll<HTMLOptGroupElement>('#buchung-kategorieId optgroup')].map((g) => ({
      titel: g.label,
      namen: [...g.querySelectorAll('option')].map((o) => o.textContent?.trim()),
    }));
  const waehlen = async (el: HTMLElement, wert: string, stabil: () => Promise<unknown>) => {
    const select = el.querySelector<HTMLSelectElement>('#buchung-kategorieId')!;
    select.value = wert;
    select.dispatchEvent(new Event('change'));
    await stabil();
  };

  it('ist freiwillig, zeigt die für Buchungen mit der Richtung zuerst und schickt die Wahl (AN-10, AN-21)', async () => {
    const erfassen = vi.fn(() => of(ANTWORT));
    const { el, fixture, setzen, absenden } = await dialog({ service: { erfassen } });
    const select = el.querySelector<HTMLSelectElement>('#buchung-kategorieId')!;
    expect(el.querySelector('label[for="buchung-kategorieId"]')?.textContent).toContain(
      '(optional)',
    );
    expect(select.value).toBe('');
    expect(select.options[0].textContent?.trim()).toBe('Ohne Kategorie');
    expect(gruppen(el)).toEqual([
      { titel: 'Ausgaben', namen: ['Lebensmittel'] },
      { titel: 'Einnahmen', namen: ['Zinsen'] },
    ]);

    el.querySelector<HTMLInputElement>('input[value="EINNAHME"]')!.click();
    await fixture.whenStable();
    expect(gruppen(el).map((g) => g.titel)).toEqual(['Einnahmen', 'Ausgaben']);

    await waehlen(el, 'k-zinsen', () => fixture.whenStable());
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
    await setzen('betrag', '3');
    await setzen('name', 'Zinsen');
    await absenden();
    expect(erfassen).toHaveBeenCalledWith(
      'haushalt',
      expect.objectContaining({ richtung: 'EINNAHME', kategorieId: 'k-zinsen' }),
    );
  });

  it('legt eine neue Kategorie mit der Art der Richtung für Buchungen an', async () => {
    const { el, fixture } = await dialog();
    await waehlen(el, '__neu', () => fixture.whenStable());
    expect(el.querySelector('app-kategorie-neu')?.textContent).toContain(
      'Als Ausgabe für Buchungen.',
    );
  });

  it('belegt die Kategorie der Buchung vor; „Ohne Kategorie“ macht sie offen', async () => {
    const aendern = vi.fn(() => of(ANTWORT));
    const { el, fixture, absenden } = await dialog({ buchungId: 'b-1', service: { aendern } });
    // Aus einem Auszug: Name und Kategorie, die übrigen Angaben nur zum Lesen.
    expect(el.querySelector<HTMLSelectElement>('#buchung-kategorieId')!.value).toBe(
      'k-lebensmittel',
    );
    expect(el.querySelector('.im-feld')).not.toBeNull();
    await waehlen(el, '', () => fixture.whenStable());
    await absenden();
    expect(aendern).toHaveBeenCalledWith(
      'haushalt',
      'b-1',
      expect.objectContaining({ name: 'Wocheneinkauf', kategorieId: null }),
    );
  });

  it('zeigt einen Ladefehler des Katalogs mit „Erneut versuchen“', async () => {
    let versuch = 0;
    const kategorien = vi.fn(() =>
      versuch++ ? of(KATALOG) : throwError(() => problem(500, 'INTERNER_FEHLER')),
    );
    const { el, fixture, knopf, feld } = await dialog({ kategorien });
    expect(el.querySelector('app-hinweis-box')?.textContent).toContain(
      'Die Kategorien konnten nicht geladen werden.',
    );
    expect(feld('betrag')).toBeNull();
    knopf('Erneut versuchen').click();
    await fixture.whenStable();
    expect(kategorien).toHaveBeenCalledTimes(2);
    expect(feld('betrag')).not.toBeNull();
  });
});
