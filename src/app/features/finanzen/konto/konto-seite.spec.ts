import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { BankkontoDetailsAntwort, BuchungslisteAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { BankkontoService } from '../bankkonto.service';
import { Buchungsfilter, BuchungService } from '../buchung.service';
import { KONTO_DETAILS } from '../konto-formular/konto-testdaten';
import {
  ANFANGSBESTAND,
  AUSGABE,
  ERSTE_SEITE,
  OHNE_BUCHUNGEN,
  ZWEITE_SEITE,
} from './buchung-testdaten';
import { SUCHE_VERZOEGERUNG } from './buchung-suche';
import { KontoSeite } from './konto-seite';

const melden = vi.fn();
const warte = (ms = 0) => new Promise((fertig) => setTimeout(fertig, ms));

function problem(status: number, code: string) {
  return new HttpErrorResponse({ status, error: { code } });
}

type Liste = (id: string, filter?: Buchungsfilter) => Observable<BuchungslisteAntwort>;

/** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
async function seite({
  konto = {} as Partial<BankkontoDetailsAntwort>,
  abrufen = vi.fn<(id: string) => Observable<BankkontoDetailsAntwort>>(() =>
    of({ ...KONTO_DETAILS, ...konto }),
  ),
  auflisten = vi.fn<Liste>(() => of(ERSTE_SEITE)),
  loeschen = {} as Partial<Pick<BuchungService, 'loeschvorschau' | 'loeschen'>>,
  warten = true,
} = {}) {
  melden.mockClear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BankkontoService, useValue: { abrufen } },
      { provide: BuchungService, useValue: { auflisten, ...loeschen } },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const fixture = TestBed.createComponent(KontoSeite);
  fixture.componentRef.setInput('id', KONTO_DETAILS.id);
  if (warten) {
    await fixture.whenStable();
  } else {
    fixture.detectChanges();
  }
  const el: HTMLElement = fixture.nativeElement;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const knopf = (beschriftung: string) =>
    [...el.querySelectorAll('button')].find((b) => text(b) === beschriftung);
  const suchen = async (eingabe: string) => {
    const feld = el.querySelector<HTMLInputElement>('#buchung-suche')!;
    feld.value = eingabe;
    feld.dispatchEvent(new Event('input'));
    await warte(SUCHE_VERZOEGERUNG + 50);
    await fixture.whenStable();
  };
  return { fixture, el, text, knopf, suchen, abrufen, auflisten };
}

describe('KontoSeite', () => {
  it('zeigt Bank und Kontotyp, Kontostand, Stand und die Buchungen nach Monaten (KO-1 bis KO-3)', async () => {
    const { el, text, auflisten } = await seite();
    expect(auflisten).toHaveBeenCalledWith('haushalt', {});
    expect(text(el.querySelector('h1'))).toBe('Haushaltskonto');
    expect(text(el.querySelector('.kopftext'))).toBe('ING · Girokonto');
    const kennzahlen = [...el.querySelectorAll('.kennzahl')];
    expect(
      kennzahlen.map((k) => [text(k.querySelector('span')), text(k.querySelector('b'))]),
    ).toEqual([
      ['Kontostand', '2.480,50 €'],
      ['Stand', '20.12.2026'],
      ['Einnahmen', '–noch keine Buchungen'],
      ['Ausgaben', '–noch keine Buchungen'],
    ]);
    const monate = [...el.querySelectorAll('section.karte')];
    expect(monate.map((m) => text(m.querySelector('h2')))).toEqual([
      'Dezember 2026',
      'November 2026',
    ]);
    // Summe nur, wenn das Backend eine liefert (ab zwei Buchungen).
    expect(text(monate[0].querySelector('.monat > span'))).toBe('Summe -126,30 €');
    expect(monate[1].querySelector('.monat > span')).toBeNull();
    expect(monate[0].querySelectorAll('app-buchung-zeile')).toHaveLength(2);
  });

  it('nennt den Zinssatz hinter dem Kontotyp und markiert ein privates Konto (KO-11)', async () => {
    const { el, text } = await seite({ konto: { kontotyp: 'TAGESGELD', zinssatz: '2.25' } });
    expect(text(el.querySelector('.kopftext'))).toBe('ING · Tagesgeld · 2,25 % pro Jahr');
    expect([...el.querySelectorAll('.angaben app-chip')].map((c) => text(c))).toEqual([
      'Nur für dich sichtbar',
    ]);
  });

  it('bietet „Buchung erfassen“ als Hauptaktion und „Konto bearbeiten“ neben den Angaben, bis 900 px hinter „…“ an (KO-6)', async () => {
    const { el } = await seite();
    expect(el.querySelector('a.bearbeiten')!.getAttribute('href')).toBe(
      '/finanzen/konten/haushalt/bearbeiten',
    );
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen.titel).toBe('Haushaltskonto');
    expect(aktionen.pfad).toMatchObject({ ziel: '/finanzen', text: 'Finanzübersicht' });
    expect(aktionen.zurueck).toMatchObject({
      ziel: '/finanzen',
      label: 'Zurück zu Finanzübersicht',
    });
    expect(aktionen.neu?.text).toBe('Buchung erfassen');
    expect(TestBed.inject(Router).serializeUrl(aktionen.neu!.ziel as UrlTree)).toBe(
      '/finanzen/konten/haushalt/buchung-erfassen',
    );
    expect(aktionen.neu?.ueberDerSeite).toEqual({ intern: true });
    expect(aktionen.mehr?.map((m) => m.text)).toEqual([
      'Kontoauszüge importieren',
      'Konto bearbeiten',
    ]);
    expect(TestBed.inject(Router).serializeUrl(aktionen.mehr![1].ziel as UrlTree)).toBe(
      '/finanzen/konten/haushalt/bearbeiten',
    );
    expect(aktionen.zweit).toMatchObject({
      text: 'Importieren',
      label: 'Kontoauszüge importieren',
    });
    expect(TestBed.inject(Router).serializeUrl(aktionen.zweit!.ziel as UrlTree)).toBe(
      '/finanzen/importieren?konto=haushalt',
    );
  });

  it('zeigt das Konto eines anderen Mitglieds nur zum Ansehen, mit „Konto von …“ (HR-3)', async () => {
    const { el, text } = await seite({
      konto: { bearbeitbar: false, inhaberVorname: 'Erika', sichtbarFuerHaushalt: true },
    });
    expect([...el.querySelectorAll('.angaben app-chip')].map((c) => text(c))).toEqual([
      'Konto von Erika',
    ]);
    expect(el.querySelector('a.bearbeiten')).toBeNull();
    expect(TestBed.inject(Seitenaktionen).aktionen().mehr).toEqual([]);
    expect(TestBed.inject(Seitenaktionen).aktionen().zweit).toBeUndefined();
    expect(TestBed.inject(Seitenaktionen).aktionen().neu).toBeUndefined();
  });

  it('zeigt ohne Buchungen den Leerzustand statt Kennzahlen und Suche (KO-7)', async () => {
    const { el, text } = await seite({
      konto: { kontostand: null, stand: null },
      auflisten: vi.fn<Liste>(() => of(OHNE_BUCHUNGEN)),
    });
    const leer = el.querySelector('.leer')!;
    expect(text(leer.querySelector('b'))).toBe('Noch keine Buchungen');
    expect(text(leer.querySelector('span'))).toBe(
      'Importiere deine Kontoauszüge. Daraus entstehen Buchungen und Kontostand.',
    );
    const importieren = leer.querySelector('a')!;
    expect(text(importieren)).toBe('Kontoauszüge importieren');
    expect(importieren.getAttribute('href')).toBe('/finanzen/importieren?konto=haushalt');
    expect(el.querySelector('.kennzahlen')).toBeNull();
    expect(el.querySelector('#buchung-suche')).toBeNull();
  });

  it('führt mit offenem Import zu ihm, mit Hinweis je Zustand (LE-5)', async () => {
    const { el, text } = await seite({
      konto: { offenerImport: { id: 'i1', zustand: 'PRUEFEN' } },
    });
    const hinweis = el.querySelector('app-hinweis-box')!;
    expect(text(hinweis)).toBe(
      'Dein letzter Import wartet noch auf deine Bestätigung. Weiter prüfen',
    );
    expect(hinweis.querySelector('a')!.getAttribute('href')).toBe('/finanzen/importe/i1');
    const { zweit, mehr } = TestBed.inject(Seitenaktionen).aktionen();
    expect(TestBed.inject(Router).serializeUrl(zweit!.ziel as UrlTree)).toBe(
      '/finanzen/importe/i1',
    );
    expect(TestBed.inject(Router).serializeUrl(mehr![0].ziel as UrlTree)).toBe(
      '/finanzen/importe/i1',
    );
  });

  it('zeigt keinen Hinweis, solange der offene Import auf Dateien wartet', async () => {
    const { el } = await seite({ konto: { offenerImport: { id: 'i1', zustand: 'HOCHLADEN' } } });
    expect(el.querySelector('app-hinweis-box')).toBeNull();
    expect(
      TestBed.inject(Router).serializeUrl(
        TestBed.inject(Seitenaktionen).aktionen().zweit!.ziel as UrlTree,
      ),
    ).toBe('/finanzen/importieren?konto=haushalt');
  });

  it('zeigt „–“ ohne Kontoauszug, mit Text für Screenreader', async () => {
    const { el, text } = await seite({ konto: { stand: null } });
    const stand = el.querySelectorAll('.kennzahl b')[1];
    expect(text(stand.querySelector('[aria-hidden="true"]'))).toBe('–');
    expect(text(stand.querySelector('.sr-only'))).toBe('noch kein Kontoauszug');
  });

  it('nennt am Kontostand den Betrag laut Auszug und unter dem Stand die Buchungen von Hand (KS-9)', async () => {
    const { el, text, fixture } = await seite({
      konto: {
        kontostand: { wert: '2480.50', waehrung: 'EUR' },
        buchungenVonHand: 1,
        kontostandLautAuszug: { datum: '2026-12-20', betrag: '2562.40' },
        abweichungVomAuszug: { nichtImAuszug: '-39.90', vonHandNachStand: '-42.00' },
      },
    });
    const [kontostand, stand] = el.querySelectorAll('.kennzahl');
    expect(text(stand.querySelector('.zusatz'))).toBe('+ 1 Buchung von Hand');
    const info = kontostand.querySelector<HTMLButtonElement>('app-info-knopf button')!;
    expect(info.getAttribute('aria-label')).toBe('Info zu Kontostand');
    info.click();
    await fixture.whenStable();
    expect([...kontostand.querySelectorAll('.blase li')].map((li) => text(li))).toEqual([
      'Laut Auszug vom 20.12.2026 2.562,40 €.',
      'Dazu kommen -39,90 € aus Buchungen, die noch in keinem Auszug stehen.',
      'Dazu kommt 1 Buchung von Hand mit -42,00 €.',
    ]);
  });

  it('hat ohne Abweichung vom Auszug keinen Info-Knopf am Kontostand und nichts unter dem Stand', async () => {
    const { el } = await seite();
    const [kontostand, stand] = el.querySelectorAll('.kennzahl');
    expect(kontostand.querySelector('app-info-knopf button')).toBeNull();
    expect(stand.querySelector('app-info-knopf button')).toBeNull();
    expect(el.querySelector('.kennzahl .zusatz')).toBeNull();
  });

  /** Öffnet den Info-Knopf einer Kennzahl und liest seine Sätze. */
  async function infoSaetze(kennzahl: Element, fixture: { whenStable: () => Promise<unknown> }) {
    kennzahl.querySelector<HTMLButtonElement>('app-info-knopf button')!.click();
    await fixture.whenStable();
    return [...kennzahl.querySelectorAll('.blase li')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
  }

  it('zeigt Einnahmen und Ausgaben im laufenden Monat, beide ohne Vorzeichen (KO-8)', async () => {
    const { el, text, fixture } = await seite({
      konto: {
        stand: '2026-12-20',
        aktuellerMonat: { monat: '2026-12', einnahmen: '2500', ausgaben: '1873.4' },
      },
    });
    const [, , einnahmen, ausgaben] = el.querySelectorAll('.kennzahl');
    expect(text(einnahmen)).toBe('Einnahmen 12/20262.500,00 €');
    expect(text(ausgaben)).toBe('Ausgaben 12/20261.873,40 €');
    const monat = [
      'Alle Buchungen in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      'Was nach dem letzten Auszug vom 20.12.2026 gebucht wurde, fehlt, bis du es importierst oder von Hand erfasst.',
    ];
    expect(await infoSaetze(einnahmen, fixture)).toEqual([
      ...monat,
      'Umbuchungen von deinen anderen Konten zählen mit.',
    ]);
    expect(await infoSaetze(ausgaben, fixture)).toEqual([
      ...monat,
      'Umbuchungen auf deine anderen Konten zählen mit.',
    ]);
  });

  it('nennt ohne Kontoauszug keinen Stand am laufenden Monat', async () => {
    const { el, fixture } = await seite({
      konto: { stand: null, aktuellerMonat: { monat: '2026-12', einnahmen: '0', ausgaben: '5' } },
    });
    const [, , einnahmen] = el.querySelectorAll('.kennzahl');
    expect(await infoSaetze(einnahmen, fixture)).toEqual([
      'Alle Buchungen in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      'Umbuchungen von deinen anderen Konten zählen mit.',
    ]);
  });

  it('zeigt Einnahmen und Ausgaben in der Währung des Kontos', async () => {
    const { el, text } = await seite({
      konto: {
        waehrung: 'CHF',
        kontostand: { wert: '1250', waehrung: 'CHF' },
        aktuellerMonat: { monat: '2026-12', einnahmen: '0', ausgaben: '42.5' },
      },
    });
    const [, , einnahmen, ausgaben] = el.querySelectorAll('.kennzahl');
    expect(text(einnahmen?.querySelector('b'))).toBe('0,00 CHF');
    expect(text(ausgaben?.querySelector('b'))).toBe('42,50 CHF');
  });

  it('zeigt ohne Buchungen „–“ und erklärt, wann Einnahmen und Ausgaben erscheinen (KO-9)', async () => {
    const { el, fixture } = await seite();
    const [, , einnahmen] = el.querySelectorAll('.kennzahl');
    expect(await infoSaetze(einnahmen, fixture)).toEqual([
      'Erscheinen, sobald das Konto Buchungen hat.',
    ]);
  });

  it('zeigt den Anfangsbestand mit seinem Label', async () => {
    const { el, text } = await seite({
      auflisten: vi.fn<Liste>(() =>
        of({
          ...ERSTE_SEITE,
          monate: [{ monat: '2026-11', summe: null, buchungen: [ANFANGSBESTAND] }],
          naechsterMonat: null,
        }),
      ),
    });
    expect(text(el.querySelector('app-buchung-zeile b'))).toBe('Anfangsbestand');
    expect(text(el.querySelector('app-buchung-zeile app-chip'))).toBe('automatisch berechnet');
    expect(knopfFehlt(el, 'Ältere Buchungen anzeigen')).toBe(true);
  });

  it('lädt mit „Ältere Buchungen anzeigen“ ab dem nächsten Monat und hängt ihn an', async () => {
    const auflisten = vi.fn<Liste>((_id, filter) => of(filter?.monat ? ZWEITE_SEITE : ERSTE_SEITE));
    const { el, text, knopf, fixture } = await seite({ auflisten });
    knopf('Ältere Buchungen anzeigen')!.click();
    await fixture.whenStable();
    expect(auflisten).toHaveBeenLastCalledWith('haushalt', { monat: '2026-10' });
    expect([...el.querySelectorAll('section.karte h2')].map((h) => text(h))).toEqual([
      'Dezember 2026',
      'November 2026',
      'Oktober 2026',
    ]);
    expect(knopf('Ältere Buchungen anzeigen')).toBeUndefined();
    // Der Knopf ist fort: Der Fokus steht auf dem ersten neuen Monat.
    await warte();
    expect(document.activeElement?.id).toBe('monat-2026-10');
  });

  describe('nach einer Änderung im Dialog', () => {
    const neu = {
      bankkontoId: 'haushalt',
      id: 'b-4',
      version: 0,
      herkunft: 'VON_HAND',
      richtung: 'AUSGABE',
      betrag: '42.00',
      betragMitVorzeichen: '-42.00',
      datum: '2026-10-01',
      name: 'Miete',
      nameLautBank: null,
      verwendungszweck: null,
    } as const;

    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn();
    });

    it('leert nach dem Erfassen die Suche, lädt bis zum Monat der Buchung und fokussiert ihr „…“', async () => {
      const auflisten = vi.fn<Liste>((_id, filter) =>
        of(filter?.monat ? ZWEITE_SEITE : ERSTE_SEITE),
      );
      const { fixture, suchen, abrufen } = await seite({ auflisten });
      await suchen('miete');
      abrufen.mockClear();
      auflisten.mockClear();

      fixture.componentInstance.nachAenderung({ art: 'erfasst', buchung: neu });
      expect(fixture.componentInstance.laedtNeu()).toBe(true);
      await fixture.whenStable();
      await warte();
      await fixture.whenStable();

      expect(abrufen).toHaveBeenCalledOnce();
      expect(auflisten.mock.calls.map(([, filter]) => filter)).toEqual([{}, { monat: '2026-10' }]);
      expect(fixture.nativeElement.querySelector('#buchung-suche').value).toBe('');
      expect(fixture.componentInstance.laedtNeu()).toBe(false);
      // Ab 901 px ist der Stift ausgeblendet; dann bekommt „…“ derselben Zeile den Fokus.
      const zeile = fixture.nativeElement.querySelector('#stift-b-4').closest('app-buchung-zeile');
      expect(document.activeElement).toBe(zeile.querySelector('app-zeilenmenue .mehr'));
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
      expect(fixture.componentInstance.buchung('b-4')?.name).toBe('Miete');
      expect(fixture.componentInstance.buchung('gibt-es-nicht')).toBeNull();
    });

    it('lässt die offene Info-Blase am Anfangsbestand, wenn im selben Monat eine Buchung dazukommt', async () => {
      const davor: BuchungslisteAntwort = {
        ...ERSTE_SEITE,
        monate: [{ monat: '2026-11', summe: null, buchungen: [ANFANGSBESTAND] }],
        naechsterMonat: null,
      };
      const danach: BuchungslisteAntwort = {
        ...davor,
        monate: [
          {
            monat: '2026-11',
            summe: null,
            buchungen: [{ ...AUSGABE, id: 'b-4', datum: '2026-11-30' }, ANFANGSBESTAND],
          },
        ],
      };
      const auflisten = vi.fn<Liste>(() => of(davor));
      const { fixture, el, text } = await seite({ auflisten });
      const anfangsbestand = () =>
        [...el.querySelectorAll('app-buchung-zeile')].find(
          (z) => text(z.querySelector('b')) === 'Anfangsbestand',
        )!;
      anfangsbestand().querySelector<HTMLButtonElement>('app-info-knopf button')!.click();
      await fixture.whenStable();
      expect(anfangsbestand().querySelector('.blase')).not.toBeNull();

      auflisten.mockReturnValue(of(danach));
      fixture.componentInstance.nachAenderung({
        art: 'erfasst',
        buchung: { ...neu, id: 'b-4', datum: '2026-11-30' },
      });
      await fixture.whenStable();
      await warte();
      await fixture.whenStable();

      expect(el.querySelectorAll('app-buchung-zeile')).toHaveLength(2);
      expect(anfangsbestand().querySelector('.blase')).not.toBeNull();
      expect(el.querySelectorAll('.blase')).toHaveLength(1);
    });

    it('fokussiert nach dem Löschen die Überschrift des Monats', async () => {
      const { fixture } = await seite();
      fixture.componentInstance.nachAenderung({
        art: 'geloescht',
        buchung: { datum: '2026-12-19' },
      });
      await fixture.whenStable();
      await warte();
      await fixture.whenStable();
      expect(document.activeElement?.id).toBe('monat-2026-12');
    });

    it('löscht aus dem Menü an der Zeile nach der Rückfrage direkt auf der Seite (BU-3)', async () => {
      HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
      const loeschen = vi.fn(() => of(undefined));
      const loeschvorschau = vi.fn(() =>
        of({
          kontostandVorher: { wert: '-124.80', waehrung: 'EUR' },
          kontostandNachher: { wert: '-82.80', waehrung: 'EUR' },
        } as const),
      );
      const { el, fixture, abrufen } = await seite({ loeschen: { loeschvorschau, loeschen } });
      const zeile = el.querySelector('#stift-b-3')!.closest('app-buchung-zeile')!;
      zeile.querySelector<HTMLButtonElement>('app-zeilenmenue .mehr')!.click();
      await fixture.whenStable();
      [...zeile.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
        .find((b) => b.textContent?.trim() === 'Löschen')!
        .click();
      await fixture.whenStable();
      expect(loeschvorschau).toHaveBeenCalledWith('haushalt', 'b-3');

      const frage = el.querySelector('app-buchung-loeschen dialog')!;
      expect(frage.querySelector('h2')?.textContent?.trim()).toBe('„Weihnachtsbaum“ löschen?');
      abrufen.mockClear();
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
      expect(abrufen).toHaveBeenCalledOnce();
    });

    it('öffnet den Stift einer Zeile als Dialog über der Seite (BU-1)', async () => {
      const { el, fixture } = await seite();
      const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      el.querySelector<HTMLButtonElement>('#stift-b-3')!.click();
      await fixture.whenStable();
      expect(navigieren).toHaveBeenCalledWith(
        ['/finanzen', 'konten', 'haushalt', 'buchungen', 'b-3'],
        {
          scroll: 'manual',
          state: { intern: true },
        },
      );
    });

    it('zeigt beim Konto eines anderen Mitglieds keine Stifte', async () => {
      const { el } = await seite({ konto: { bearbeitbar: false } });
      expect(el.querySelector('button.stift')).toBeNull();
    });
  });

  it('meldet einen Fehler beim Nachladen als Toast, die Liste bleibt', async () => {
    const auflisten = vi.fn<Liste>((_id, filter) =>
      filter?.monat ? throwError(() => problem(500, 'INTERNER_FEHLER')) : of(ERSTE_SEITE),
    );
    const { el, knopf, fixture } = await seite({ auflisten });
    knopf('Ältere Buchungen anzeigen')!.click();
    await fixture.whenStable();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.buchungen.aeltereFehler' },
      }),
    );
    expect(el.querySelectorAll('section.karte')).toHaveLength(2);
    expect(knopf('Ältere Buchungen anzeigen')).toBeDefined();
  });

  it('sucht verzögert nach Text, Betrag und Datum im Format des Nutzers (KO-5)', async () => {
    const auflisten = vi.fn<Liste>((_id, filter) =>
      of(filter?.suche ? { ...ZWEITE_SEITE, monate: [] } : ERSTE_SEITE),
    );
    const { el, text, suchen } = await seite({ auflisten });
    expect(el.querySelector<HTMLInputElement>('#buchung-suche')!.placeholder).toBe(
      'Suchen, z. B. Supermarkt oder 86,40',
    );
    await suchen('1.234,50');
    expect(auflisten).toHaveBeenLastCalledWith('haushalt', {
      suche: '1.234,50',
      betrag: '1234.50',
    });
    expect(text(el.querySelector('.keine'))).toBe('Keine Buchung gefunden.');
    // Kein Leerzustand und kein Nachladen bei einer Suche.
    expect(el.querySelector('.leer')).toBeNull();
    expect(el.querySelector('.kennzahlen')).not.toBeNull();
    await suchen('');
    expect(auflisten).toHaveBeenLastCalledWith('haushalt', {});
    expect(el.querySelectorAll('section.karte')).toHaveLength(2);
  });

  it('bittet bei mehr Treffern, als das Backend liefert, genauer zu suchen', async () => {
    const hinweis = 'Mehr als 200 Treffer. Bitte genauer suchen.';
    const auflisten = vi.fn<Liste>((_id, filter) =>
      of({
        ...ZWEITE_SEITE,
        // Ohne Suche liefert das Backend immer false; true hier prüft, dass die Seite es dann nicht zeigt.
        weitereTreffer: filter?.suche !== 'Miete Oktober',
      }),
    );
    const { el, suchen } = await seite({ auflisten });
    const meldungen = () =>
      [...el.querySelectorAll('[role="status"]')].map((p) => p.textContent?.trim());
    expect(meldungen()).not.toContain(hinweis);
    await suchen('Miete');
    expect(el.querySelectorAll('section.karte')).toHaveLength(1);
    expect(meldungen()).toContain(hinweis);
    await suchen('Miete Oktober');
    expect(meldungen()).not.toContain(hinweis);
  });

  it('fragt beim Tippen nicht nach jedem Zeichen', async () => {
    const { el, auflisten, fixture } = await seite();
    const feld = el.querySelector<HTMLInputElement>('#buchung-suche')!;
    for (const eingabe of ['M', 'Mi', 'Mie', 'Miete']) {
      feld.value = eingabe;
      feld.dispatchEvent(new Event('input'));
      await warte(20);
    }
    await warte(SUCHE_VERZOEGERUNG + 50);
    await fixture.whenStable();
    expect(auflisten).toHaveBeenCalledTimes(2);
    expect(auflisten).toHaveBeenLastCalledWith('haushalt', { suche: 'Miete' });
  });

  it('zeigt beim Laden „Wird geladen …“', async () => {
    const { el, text } = await seite({
      abrufen: vi.fn(() => NEVER),
      auflisten: vi.fn<Liste>(() => NEVER),
      warten: false,
    });
    expect(text(el.querySelector('.laedt'))).toBe('Wird geladen …');
    expect(TestBed.inject(Seitenaktionen).aktionen().titel).toBe('Konto');
  });

  it('zeigt einen Ladefehler mit „Erneut versuchen“ und lädt dann beides neu', async () => {
    let fehler = true;
    const auflisten = vi.fn<Liste>(() =>
      fehler ? throwError(() => problem(500, 'INTERNER_FEHLER')) : of(ERSTE_SEITE),
    );
    const { el, text, knopf, fixture, abrufen } = await seite({ auflisten });
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Dein Konto konnte nicht geladen werden.',
    );
    fehler = false;
    knopf('Erneut versuchen')!.click();
    await fixture.whenStable();
    expect(abrufen).toHaveBeenCalledTimes(2);
    expect(el.querySelectorAll('section.karte')).toHaveLength(2);
  });

  it('führt bei einem gelöschten Konto zurück zur Finanzübersicht', async () => {
    const abrufen = vi.fn(() => throwError(() => problem(404, 'NICHT_GEFUNDEN')));
    const { el, text, knopf } = await seite({ abrufen });
    const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(text(el.querySelector('app-hinweis-box'))).toContain('Dieses Konto gibt es nicht mehr.');
    knopf('Zurück zu Finanzübersicht')!.click();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
  });
});

function knopfFehlt(el: HTMLElement, text: string): boolean {
  return ![...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === text);
}
