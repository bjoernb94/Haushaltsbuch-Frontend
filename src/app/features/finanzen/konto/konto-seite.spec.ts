import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router, UrlTree, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import {
  BankkontoDetailsAntwort,
  BuchungslisteAntwort,
  KategorieAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { testKategorie } from '../../../core/kategorien/kategorie-testdaten';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { Monatswahl } from '../../../shared/monatswahl/monatswahl';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { BankkontoService } from '../bankkonto.service';
import { Buchungsfilter, BuchungService } from '../buchung.service';
import { KONTO_DETAILS } from '../konto-formular/konto-testdaten';
import {
  ANFANGSBESTAND,
  AUSGABE,
  buchungsmonat,
  DEZEMBER,
  monatsliste,
  OHNE_BUCHUNGEN,
  TREFFER,
} from './buchung-testdaten';
import { SUCHE_VERZOEGERUNG } from './buchung-suche';
import { DIMMEN_NACH } from './konto-monat';
import { KontoWischen } from './konto-wischen';
import { KontoSeite } from './konto-seite';

const melden = vi.fn();

/** Die Kategorie der Testbuchungen ({@code AUSGABE}). */
const KATEGORIE_LEBENSMITTEL = testKategorie({
  id: 'k-lebensmittel',
  schluessel: 'LEBENSMITTEL',
  name: null,
  farbe: 'GRUEN',
});
const warte = (ms = 0) => new Promise((fertig) => setTimeout(fertig, ms));

function problem(status: number, code: string) {
  return new HttpErrorResponse({ status, error: { code } });
}

type Liste = (id: string, filter?: Buchungsfilter) => Observable<BuchungslisteAntwort>;

/** Ohne Suche der angefragte Monat, mit Suche {@link TREFFER}. */
const nachFilter = vi.fn<Liste>((_id, filter) =>
  of(filter?.suche ? TREFFER : monatsliste(filter?.monat)),
);

@Component({ template: '' })
class Dialog {}

/**
 * Die Seite unter ihrer Route, mit {@code ?monat=} als Eingabe wie in der App. {@code warten}: Ohne Antwort hält die
 * Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück.
 */
async function seite({
  url = '/finanzen/konten/haushalt',
  konto = {} as Partial<BankkontoDetailsAntwort>,
  abrufen = vi.fn<(id: string) => Observable<BankkontoDetailsAntwort>>(() =>
    of({ ...KONTO_DETAILS, ...konto }),
  ),
  auflisten = vi.fn<Liste>(nachFilter),
  loeschen = {} as Partial<Pick<BuchungService, 'loeschvorschau' | 'loeschen'>>,
  zuordnen = {} as Partial<Pick<BuchungService, 'zuordnen' | 'zuruecknehmen'>>,
  kategorien = [KATEGORIE_LEBENSMITTEL] as KategorieAntwort[],
  warten = true,
} = {}) {
  melden.mockClear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          {
            path: 'finanzen/konten/:id',
            component: KontoSeite,
            children: [{ path: 'buchungen/:buchungId', component: Dialog }],
          },
        ],
        withComponentInputBinding(),
      ),
      { provide: BankkontoService, useValue: { abrufen } },
      { provide: BuchungService, useValue: { auflisten, ...loeschen, ...zuordnen } },
      { provide: KategorieService, useValue: { abrufen: () => of(kategorien) } },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const instanz = (await harness.navigateByUrl(url, KontoSeite)) as KontoSeite;
  const fixture = harness.fixture;
  const stabil = async () => {
    await fixture.whenStable();
    await warte();
    await fixture.whenStable();
  };
  if (warten) {
    await stabil();
  }
  const el = harness.routeNativeElement as HTMLElement;
  const router = TestBed.inject(Router);
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const knopf = (beschriftung: string) =>
    [...el.querySelectorAll('button')].find((b) => text(b) === beschriftung);
  const suchen = async (eingabe: string) => {
    const feld = el.querySelector<HTMLInputElement>('#buchung-suche')!;
    feld.value = eingabe;
    feld.dispatchEvent(new Event('input'));
    await warte(SUCHE_VERZOEGERUNG + 50);
    await stabil();
  };
  const monatswahl = () => fixture.debugElement.query(By.directive(Monatswahl));
  const waehlen = (monat: string) => monatswahl().triggerEventHandler('gewaehlt', monat);
  const gewaehlt = () => (monatswahl().componentInstance as Monatswahl).monat();
  const karten = () => [...el.querySelectorAll('section.karte h2')].map((h) => text(h));
  const ansage = () => text(el.querySelector('.buchungen > [role="status"]'));
  const liste = () => fixture.debugElement.query(By.css('section.buchungen'));
  const wischen = (richtung: 'vor' | 'zurueck') =>
    liste().injector.get(KontoWischen).gewischt.emit(richtung);
  return {
    fixture,
    instanz,
    el,
    router,
    text,
    knopf,
    suchen,
    stabil,
    monatswahl,
    waehlen,
    gewaehlt,
    karten,
    ansage,
    wischen,
    abrufen,
    auflisten,
  };
}

describe('KontoSeite', () => {
  it('zeigt Bank und Kontotyp, Kontostand, Stand und die Buchungen des laufenden Monats (KO-1 bis KO-3)', async () => {
    const { el, text, auflisten, karten, gewaehlt, router } = await seite();
    expect(auflisten.mock.calls).toEqual([['haushalt', {}]]);
    expect(text(el.querySelector('h1'))).toBe('Haushaltskonto');
    expect(text(el.querySelector('.kopftext'))).toBe('ING · Girokonto');
    const kennzahlen = [...el.querySelectorAll('.kennzahl')];
    expect(
      kennzahlen.map((k) => [text(k.querySelector('span')), text(k.querySelector('b'))]),
    ).toEqual([
      ['Kontostand', '2.480,50 €'],
      ['Stand', '20.12.2026'],
      ['Einnahmen 12/2026', '0,00 €'],
      ['Ausgaben 12/2026', '126,30 €'],
    ]);
    expect(karten()).toEqual(['Dezember 2026']);
    const monat = el.querySelector('section.karte')!;
    // Summe nur, wenn das Backend eine liefert (ab zwei Buchungen).
    expect(text(monat.querySelector('.monat > span'))).toBe('Summe -126,30 €');
    expect(monat.querySelectorAll('app-buchung-zeile')).toHaveLength(2);
    // Ohne Angabe der laufende Monat, ohne ihn in die Adresse zu schreiben.
    expect(gewaehlt()).toBe('2026-12');
    expect(router.url).toBe('/finanzen/konten/haushalt');
  });

  it('nennt den Zinssatz hinter dem Kontotyp und markiert ein privates Konto (KO-11)', async () => {
    const { el, text } = await seite({ konto: { kontotyp: 'TAGESGELD', zinssatz: '2.25' } });
    expect(text(el.querySelector('.kopftext'))).toBe('ING · Tagesgeld · 2,25 % pro Jahr');
    expect([...el.querySelectorAll('.angaben app-chip')].map((c) => text(c))).toEqual([
      'Nur für dich sichtbar',
    ]);
  });

  it('bietet „Buchung erfassen“ als Hauptaktion und „Konto bearbeiten“ neben den Angaben, bis 900 px hinter „…“ an (KO-6)', async () => {
    const { el, router } = await seite();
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
    expect(router.serializeUrl(aktionen.neu!.ziel as UrlTree)).toBe(
      '/finanzen/konten/haushalt/buchung-erfassen',
    );
    expect(aktionen.neu?.ueberDerSeite).toEqual({ intern: true });
    expect(aktionen.mehr?.map((m) => m.text)).toEqual([
      'Kontoauszüge importieren',
      'Konto bearbeiten',
    ]);
    expect(router.serializeUrl(aktionen.mehr![1].ziel as UrlTree)).toBe(
      '/finanzen/konten/haushalt/bearbeiten',
    );
    expect(aktionen.zweit).toMatchObject({
      text: 'Importieren',
      label: 'Kontoauszüge importieren',
    });
    expect(router.serializeUrl(aktionen.zweit!.ziel as UrlTree)).toBe(
      '/finanzen/importieren?konto=haushalt',
    );
  });

  it('nimmt den Monat in „Buchung erfassen“ mit, damit Schließen zu ihm zurückkehrt', async () => {
    const { router } = await seite({ url: '/finanzen/konten/haushalt?monat=2026-11' });
    const neu = TestBed.inject(Seitenaktionen).aktionen().neu!;
    expect(router.serializeUrl(neu.ziel as UrlTree)).toBe(
      '/finanzen/konten/haushalt/buchung-erfassen?monat=2026-11',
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

  it('zeigt ohne Buchungen den Leerzustand statt Kennzahlen, Suche und Monatswahl (KO-7)', async () => {
    const { el, text, monatswahl } = await seite({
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
    expect(monatswahl()).toBeNull();
  });

  it('führt mit offenem Import zu ihm, mit Hinweis je Zustand (LE-5)', async () => {
    const { el, text, router } = await seite({
      konto: { offenerImport: { id: 'i1', zustand: 'PRUEFEN' } },
    });
    const hinweis = el.querySelector('app-hinweis-box')!;
    expect(text(hinweis)).toBe(
      'Dein letzter Import wartet noch auf deine Bestätigung. Weiter prüfen',
    );
    expect(hinweis.querySelector('a')!.getAttribute('href')).toBe('/finanzen/importe/i1');
    const { zweit, mehr } = TestBed.inject(Seitenaktionen).aktionen();
    expect(router.serializeUrl(zweit!.ziel as UrlTree)).toBe('/finanzen/importe/i1');
    expect(router.serializeUrl(mehr![0].ziel as UrlTree)).toBe('/finanzen/importe/i1');
  });

  it('zeigt keinen Hinweis, solange der offene Import auf Dateien wartet', async () => {
    const { el, router } = await seite({
      konto: { offenerImport: { id: 'i1', zustand: 'HOCHLADEN' } },
    });
    expect(el.querySelector('app-hinweis-box')).toBeNull();
    expect(
      router.serializeUrl(TestBed.inject(Seitenaktionen).aktionen().zweit!.ziel as UrlTree),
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

  /** Dezember mit diesen Einnahmen und Ausgaben, wie das Backend sie liefert. */
  const bilanz = (einnahmen: string, ausgaben: string) =>
    vi.fn<Liste>(() =>
      of(
        monatsliste(undefined, {
          '2026-12': buchungsmonat('2026-12', [AUSGABE], { einnahmen, ausgaben }),
        }),
      ),
    );

  it('zeigt Einnahmen und Ausgaben im laufenden Monat bis heute, beide ohne Vorzeichen (KO-8)', async () => {
    const { el, text, fixture } = await seite({
      konto: { stand: '2026-12-20' },
      auflisten: bilanz('2500', '1873.4'),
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
    const { el, fixture } = await seite({ konto: { stand: null }, auflisten: bilanz('0', '5') });
    const [, , einnahmen] = el.querySelectorAll('.kennzahl');
    expect(await infoSaetze(einnahmen, fixture)).toEqual([
      'Alle Buchungen in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      'Umbuchungen von deinen anderen Konten zählen mit.',
    ]);
  });

  it('zeigt Einnahmen und Ausgaben in der Währung des Kontos', async () => {
    const { el, text } = await seite({
      konto: { waehrung: 'CHF', kontostand: { wert: '1250', waehrung: 'CHF' } },
      auflisten: bilanz('0', '42.5'),
    });
    const [, , einnahmen, ausgaben] = el.querySelectorAll('.kennzahl');
    expect(text(einnahmen?.querySelector('b'))).toBe('0,00 CHF');
    expect(text(ausgaben?.querySelector('b'))).toBe('42,50 CHF');
  });

  it('öffnet mit ?monat= diesen Monat, mit Kennzahlen und Info-Texten eines vergangenen Monats (KO-12)', async () => {
    const { el, text, fixture, auflisten, karten, gewaehlt } = await seite({
      url: '/finanzen/konten/haushalt?monat=2026-11',
    });
    expect(auflisten.mock.calls).toEqual([['haushalt', { monat: '2026-11' }]]);
    expect(karten()).toEqual(['November 2026']);
    expect(gewaehlt()).toBe('2026-11');
    const [, , einnahmen, ausgaben] = el.querySelectorAll('.kennzahl');
    expect(text(einnahmen)).toBe('Einnahmen 11/20263.450,00 €');
    expect(text(ausgaben)).toBe('Ausgaben 11/20260,00 €');
    expect(await infoSaetze(einnahmen, fixture)).toEqual([
      'Alle Buchungen im November 2026, aus Kontoauszügen und von Hand.',
      'Umbuchungen von deinen anderen Konten zählen mit.',
    ]);
  });

  it('gibt der Monatswahl erste, letzte und laufende Monate und die Monate mit Buchungen', async () => {
    const { monatswahl } = await seite();
    const wahl = monatswahl().componentInstance as Monatswahl;
    expect([wahl.ersterMonat(), wahl.letzterMonat(), wahl.laufenderMonat()]).toEqual([
      '2026-10',
      '2026-12',
      '2026-12',
    ]);
    expect(wahl.monateMitBuchungen()).toEqual(['2026-12', '2026-11', '2026-10']);
  });

  it('übernimmt einen Monat außerhalb der Grenzen, wie das Backend ihn nennt, in Monatswahl und Adresse', async () => {
    const { karten, gewaehlt, router } = await seite({
      url: '/finanzen/konten/haushalt?monat=2019-01',
    });
    expect(karten()).toEqual(['Oktober 2026']);
    expect(gewaehlt()).toBe('2026-10');
    expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-10');
  });

  it('nimmt einen unlesbaren Monat aus der Adresse und zeigt den laufenden', async () => {
    const { karten, auflisten, router } = await seite({
      url: '/finanzen/konten/haushalt?monat=maerz',
    });
    expect(auflisten.mock.calls).toEqual([['haushalt', {}]]);
    expect(karten()).toEqual(['Dezember 2026']);
    expect(router.url).toBe('/finanzen/konten/haushalt');
  });

  describe('Monatswechsel', () => {
    it('lädt den gewählten Monat, schreibt ihn in die Adresse (ersetzt) und sagt ihn an', async () => {
      const { waehlen, stabil, karten, router, ansage } = await seite();
      const navigieren = vi.spyOn(router, 'navigate');
      waehlen('2026-11');
      await stabil();
      expect(karten()).toEqual(['November 2026']);
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-11');
      expect(navigieren).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: { monat: '2026-11' }, replaceUrl: true }),
      );
      expect(ansage()).toBe('November 2026');
    });

    it('übernimmt beim Blättern über die Grenze den Monat, den das Backend nennt', async () => {
      const { waehlen, stabil, karten, gewaehlt, router } = await seite();
      waehlen('2026-08');
      await stabil();
      expect(karten()).toEqual(['Oktober 2026']);
      expect(gewaehlt()).toBe('2026-10');
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-10');
    });

    it('blättert per Wischen einen Monat wie mit den Pfeilen, an den Grenzen nicht (KO-2)', async () => {
      const { wischen, stabil, karten, router, ansage, auflisten } = await seite();
      wischen('vor');
      await stabil();
      expect(karten()).toEqual(['Dezember 2026']);
      expect(auflisten).toHaveBeenCalledTimes(1);
      wischen('zurueck');
      await stabil();
      expect(karten()).toEqual(['November 2026']);
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-11');
      expect(ansage()).toBe('November 2026');
      wischen('zurueck');
      await stabil();
      wischen('zurueck');
      await stabil();
      expect(karten()).toEqual(['Oktober 2026']);
      expect(auflisten).toHaveBeenCalledTimes(3);
    });

    it('zeigt einen leeren Monat als Karte mit Hinweis und Importlink', async () => {
      const auflisten = vi.fn<Liste>((_id, filter) =>
        of(monatsliste(filter?.monat, { '2026-12': buchungsmonat('2026-12', [AUSGABE]) })),
      );
      const { el, text, waehlen, stabil, karten, ansage } = await seite({ auflisten });
      waehlen('2026-11');
      await stabil();
      expect(karten()).toEqual(['November 2026']);
      const leer = el.querySelector('.monat-leer')!;
      expect(text(leer.querySelector('b'))).toBe('Keine Buchungen in diesem Monat');
      expect(text(leer.querySelector('span'))).toBe(
        'Fehlt ein Kontoauszug? Kontoauszüge importieren',
      );
      expect(leer.querySelector('a')!.getAttribute('href')).toBe(
        '/finanzen/importieren?konto=haushalt',
      );
      expect([...el.querySelectorAll('.kennzahl b')].slice(2).map((b) => text(b))).toEqual([
        '0,00 €',
        '0,00 €',
      ]);
      expect(ansage()).toBe('November 2026, keine Buchungen');
      expect(el.querySelector('.keine')).toBeNull();
    });

    it('zeigt am Konto eines anderen Mitglieds im leeren Monat keinen Importlink', async () => {
      const auflisten = vi.fn<Liste>((_id, filter) => of(monatsliste(filter?.monat, {})));
      const { el, text } = await seite({ konto: { bearbeitbar: false }, auflisten });
      expect(text(el.querySelector('.monat-leer'))).toBe('Keine Buchungen in diesem Monat');
    });

    it('lässt den alten Monat stehen, dimmt ihn nach 300 ms und zeigt dann den neuen', async () => {
      const november = new Subject<BuchungslisteAntwort>();
      const auflisten = vi.fn<Liste>((_id, filter) => (filter?.monat ? november : of(DEZEMBER)));
      const { el, fixture, waehlen, karten, gewaehlt, stabil } = await seite({ auflisten });
      const gedimmt = () =>
        [el.querySelector('.kennzahlen')!, el.querySelector('.buchungen')!].map((e) => [
          e.classList.contains('gedimmt'),
          e.getAttribute('aria-busy'),
        ]);
      waehlen('2026-11');
      fixture.detectChanges();
      expect(gewaehlt()).toBe('2026-11');
      expect(karten()).toEqual(['Dezember 2026']);
      expect(gedimmt()).toEqual([
        [false, null],
        [false, null],
      ]);
      await warte(DIMMEN_NACH + 20);
      fixture.detectChanges();
      expect(karten()).toEqual(['Dezember 2026']);
      expect(gedimmt()).toEqual([
        [true, 'true'],
        [true, 'true'],
      ]);
      november.next(monatsliste('2026-11'));
      november.complete();
      await stabil();
      expect(karten()).toEqual(['November 2026']);
      expect(gedimmt()).toEqual([
        [false, null],
        [false, null],
      ]);
    });

    it('zeigt bei schnellem Blättern nur den zuletzt gewählten Monat', async () => {
      const november = new Subject<BuchungslisteAntwort>();
      const oktober = new Subject<BuchungslisteAntwort>();
      const auflisten = vi.fn<Liste>((_id, filter) =>
        filter?.monat === '2026-11' ? november : filter?.monat ? oktober : of(DEZEMBER),
      );
      const { fixture, waehlen, karten, stabil, router } = await seite({ auflisten });
      waehlen('2026-11');
      fixture.detectChanges();
      waehlen('2026-10');
      fixture.detectChanges();
      oktober.next(monatsliste('2026-10'));
      oktober.complete();
      november.next(monatsliste('2026-11'));
      november.complete();
      await stabil();
      expect(karten()).toEqual(['Oktober 2026']);
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-10');
    });

    it('meldet einen Fehler beim Wechsel als Toast und bleibt beim vorigen Monat', async () => {
      const auflisten = vi.fn<Liste>((_id, filter) =>
        filter?.monat === '2026-11'
          ? throwError(() => problem(500, 'INTERNER_FEHLER'))
          : of(monatsliste(filter?.monat)),
      );
      const { el, waehlen, stabil, karten, gewaehlt, router } = await seite({
        url: '/finanzen/konten/haushalt?monat=2026-12',
        auflisten,
      });
      waehlen('2026-11');
      await stabil();
      expect(melden).toHaveBeenCalledWith(
        expect.objectContaining({
          art: 'fehler',
          titel: { schluessel: 'gemeinsam.meldung.buchungen.monatFehler' },
        }),
      );
      expect(karten()).toEqual(['Dezember 2026']);
      expect(gewaehlt()).toBe('2026-12');
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-12');
      expect(el.querySelector('app-hinweis-box')).toBeNull();
      // Derselbe Monat noch einmal fragt wieder.
      auflisten.mockClear();
      waehlen('2026-11');
      await stabil();
      expect(auflisten).toHaveBeenCalledWith('haushalt', { monat: '2026-11' });
    });

    it('folgt der Adresse, wenn sie sich von außen ändert', async () => {
      const { router, stabil, karten, gewaehlt } = await seite();
      await router.navigateByUrl('/finanzen/konten/haushalt?monat=2026-10');
      await stabil();
      expect(karten()).toEqual(['Oktober 2026']);
      expect(gewaehlt()).toBe('2026-10');
    });
  });

  it('zeigt den Anfangsbestand mit seinem Label', async () => {
    const { el, text } = await seite({
      auflisten: vi.fn<Liste>(() =>
        of(monatsliste(undefined, { '2026-12': buchungsmonat('2026-12', [ANFANGSBESTAND]) })),
      ),
    });
    expect(text(el.querySelector('app-buchung-zeile b'))).toBe('Anfangsbestand');
    expect(text(el.querySelector('app-buchung-zeile app-chip'))).toBe('automatisch berechnet');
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
      buchungstext: null,
      mandat: null,
      referenz: null,
      gegenIban: null,
      kategorie: null,
      kategorieHerkunft: null,
    } as const;

    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn();
    });

    it('leert nach dem Erfassen die Suche, wechselt in den Monat der Buchung und fokussiert ihr „…“', async () => {
      const { instanz, el, suchen, stabil, abrufen, auflisten, karten, router } = await seite();
      await suchen('miete');
      abrufen.mockClear();
      auflisten.mockClear();

      instanz.nachAenderung({ art: 'erfasst', buchung: neu });
      expect(instanz.laedtNeu()).toBe(true);
      await stabil();

      expect(abrufen).toHaveBeenCalledOnce();
      expect(auflisten.mock.calls).toEqual([['haushalt', { monat: '2026-10' }]]);
      expect(el.querySelector<HTMLInputElement>('#buchung-suche')!.value).toBe('');
      expect(instanz.laedtNeu()).toBe(false);
      expect(karten()).toEqual(['Oktober 2026']);
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-10');
      // Ab 901 px ist der Stift ausgeblendet; dann bekommt „…“ derselben Zeile den Fokus.
      const zeile = el.querySelector('#stift-b-4')!.closest('app-buchung-zeile')!;
      expect(document.activeElement).toBe(zeile.querySelector('app-zeilenmenue .mehr'));
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
      expect(instanz.buchung('b-4')?.name).toBe('Miete');
      expect(instanz.buchung('gibt-es-nicht')).toBeNull();
    });

    it('bleibt nach dem Ändern in der Suche; der Monat der Buchung gilt, sobald man sie leert', async () => {
      const { instanz, el, suchen, stabil, auflisten, karten, router } = await seite();
      await suchen('miete');
      auflisten.mockClear();

      instanz.nachAenderung({ art: 'geaendert', buchung: { ...neu, version: 1 } });
      await stabil();

      expect(auflisten.mock.calls).toEqual(
        expect.arrayContaining([
          ['haushalt', { monat: '2026-10' }],
          ['haushalt', { suche: 'miete' }],
        ]),
      );
      expect(el.querySelector<HTMLInputElement>('#buchung-suche')!.value).toBe('miete');
      expect(karten()).toEqual(['Dezember 2026', 'Oktober 2026']);
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-10');
      await suchen('');
      expect(karten()).toEqual(['Oktober 2026']);
    });

    it('lässt die offene Info-Blase am Anfangsbestand, wenn im selben Monat eine Buchung dazukommt', async () => {
      const davor = monatsliste(undefined, {
        '2026-12': buchungsmonat('2026-12', [ANFANGSBESTAND]),
      });
      const danach = monatsliste(undefined, {
        '2026-12': buchungsmonat('2026-12', [
          { ...AUSGABE, id: 'b-4', datum: '2026-12-30' },
          ANFANGSBESTAND,
        ]),
      });
      const auflisten = vi.fn<Liste>(() => of(davor));
      const { instanz, el, text, fixture, stabil } = await seite({ auflisten });
      const anfangsbestand = () =>
        [...el.querySelectorAll('app-buchung-zeile')].find(
          (z) => text(z.querySelector('b')) === 'Anfangsbestand',
        )!;
      anfangsbestand().querySelector<HTMLButtonElement>('app-info-knopf button')!.click();
      await fixture.whenStable();
      expect(anfangsbestand().querySelector('.blase')).not.toBeNull();

      auflisten.mockReturnValue(of(danach));
      instanz.nachAenderung({ art: 'erfasst', buchung: { ...neu, datum: '2026-12-30' } });
      await stabil();

      expect(el.querySelectorAll('app-buchung-zeile')).toHaveLength(2);
      expect(anfangsbestand().querySelector('.blase')).not.toBeNull();
      expect(el.querySelectorAll('.blase')).toHaveLength(1);
    });

    it('bleibt nach dem Löschen im Monat und fokussiert seine Überschrift', async () => {
      const { instanz, stabil, auflisten, router } = await seite({
        url: '/finanzen/konten/haushalt?monat=2026-11',
      });
      auflisten.mockClear();
      instanz.nachAenderung({ art: 'geloescht', buchung: { datum: '2026-11-30' } });
      await stabil();
      expect(auflisten.mock.calls).toEqual([['haushalt', { monat: '2026-11' }]]);
      expect(router.url).toBe('/finanzen/konten/haushalt?monat=2026-11');
      expect(document.activeElement?.id).toBe('monat-2026-11');
    });

    it('lädt bei einem Konflikt den gezeigten Monat neu', async () => {
      const { instanz, stabil, auflisten } = await seite({
        url: '/finanzen/konten/haushalt?monat=2026-11',
      });
      auflisten.mockClear();
      instanz.nachAenderung({ art: 'veraltet' });
      await stabil();
      expect(auflisten.mock.calls).toEqual([['haushalt', { monat: '2026-11' }]]);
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

    it('öffnet den Stift einer Zeile als Dialog über der Seite, mit dem Monat der Adresse (BU-1)', async () => {
      const { el, fixture, router } = await seite({
        url: '/finanzen/konten/haushalt?monat=2026-12',
      });
      el.querySelector<HTMLButtonElement>('#stift-b-3')!.click();
      await fixture.whenStable();
      expect(router.url).toBe('/finanzen/konten/haushalt/buchungen/b-3?monat=2026-12');
    });

    it('zeigt beim Konto eines anderen Mitglieds keine Stifte', async () => {
      const { el } = await seite({ konto: { bearbeitbar: false } });
      expect(el.querySelector('button.stift')).toBeNull();
    });
  });

  it('sucht verzögert über alle Monate nach Text, Betrag und Datum im Format des Nutzers (KO-5)', async () => {
    const auflisten = vi.fn<Liste>((_id, filter) =>
      of(filter?.suche ? { ...TREFFER, monate: [] } : DEZEMBER),
    );
    const { el, text, suchen, monatswahl, karten } = await seite({ auflisten });
    expect(el.querySelector<HTMLInputElement>('#buchung-suche')!.placeholder).toBe(
      'Suchen, z. B. Supermarkt oder 86,40',
    );
    await suchen('1.234,50');
    expect(auflisten).toHaveBeenLastCalledWith('haushalt', {
      suche: '1.234,50',
      betrag: '1234.50',
    });
    expect(text(el.querySelector('.keine'))).toBe('Keine Buchung gefunden.');
    // Kein Leerzustand und keine Monatswahl bei einer Suche; die Kennzahlen bleiben beim Monat.
    expect(el.querySelector('.leer')).toBeNull();
    expect(monatswahl()).toBeNull();
    expect(text(el.querySelectorAll('.kennzahl')[2].querySelector('span'))).toBe(
      'Einnahmen 12/2026',
    );
    auflisten.mockClear();
    await suchen('');
    // Der Monat ist noch geladen: Leeren zeigt ihn wieder, ohne zu fragen.
    expect(auflisten).not.toHaveBeenCalled();
    expect(karten()).toEqual(['Dezember 2026']);
    expect(monatswahl()).not.toBeNull();
  });

  it('zeigt die Treffer einer Suche je Monat', async () => {
    const { suchen, karten } = await seite();
    await suchen('Miete');
    expect(karten()).toEqual(['Dezember 2026', 'Oktober 2026']);
  });

  it('bittet bei mehr Treffern, als das Backend liefert, genauer zu suchen', async () => {
    const hinweis = 'Mehr als 200 Treffer. Bitte genauer suchen.';
    const auflisten = vi.fn<Liste>((_id, filter) =>
      of(
        filter?.suche
          ? { ...TREFFER, weitereTreffer: filter.suche !== 'Miete Oktober' }
          : // Ohne Suche liefert das Backend immer false; true hier prüft, dass die Seite es dann nicht zeigt.
            { ...DEZEMBER, weitereTreffer: true },
      ),
    );
    const { el, suchen } = await seite({ auflisten });
    const meldungen = () =>
      [...el.querySelectorAll('[role="status"]')].map((p) => p.textContent?.trim());
    expect(meldungen()).not.toContain(hinweis);
    await suchen('Miete');
    expect(meldungen()).toContain(hinweis);
    await suchen('Miete Oktober');
    expect(meldungen()).not.toContain(hinweis);
  });

  it('fragt beim Tippen nicht nach jedem Zeichen', async () => {
    const { el, auflisten, stabil } = await seite();
    const feld = el.querySelector<HTMLInputElement>('#buchung-suche')!;
    for (const eingabe of ['M', 'Mi', 'Mie', 'Miete']) {
      feld.value = eingabe;
      feld.dispatchEvent(new Event('input'));
      await warte(20);
    }
    await warte(SUCHE_VERZOEGERUNG + 50);
    await stabil();
    expect(auflisten).toHaveBeenCalledTimes(2);
    expect(auflisten).toHaveBeenLastCalledWith('haushalt', { suche: 'Miete' });
  });

  it('zeigt beim Laden „Wird geladen …“', async () => {
    const { el, text, fixture } = await seite({
      abrufen: vi.fn(() => NEVER),
      auflisten: vi.fn<Liste>(() => NEVER),
      warten: false,
    });
    fixture.detectChanges();
    expect(text(el.querySelector('.laedt'))).toBe('Wird geladen …');
    expect(TestBed.inject(Seitenaktionen).aktionen().titel).toBe('Konto');
  });

  it('zeigt einen Ladefehler mit „Erneut versuchen“ und lädt dann beides neu', async () => {
    let fehler = true;
    const auflisten = vi.fn<Liste>(() =>
      fehler ? throwError(() => problem(500, 'INTERNER_FEHLER')) : of(DEZEMBER),
    );
    const { el, text, knopf, stabil, abrufen, karten } = await seite({ auflisten });
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Dein Konto konnte nicht geladen werden.',
    );
    expect(melden).not.toHaveBeenCalled();
    fehler = false;
    knopf('Erneut versuchen')!.click();
    await stabil();
    expect(abrufen).toHaveBeenCalledTimes(2);
    expect(karten()).toEqual(['Dezember 2026']);
  });

  it('führt bei einem gelöschten Konto zurück zur Finanzübersicht', async () => {
    const abrufen = vi.fn(() => throwError(() => problem(404, 'NICHT_GEFUNDEN')));
    const { el, text, knopf, router } = await seite({ abrufen });
    const navigieren = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    expect(text(el.querySelector('app-hinweis-box'))).toContain('Dieses Konto gibt es nicht mehr.');
    knopf('Zurück zu Finanzübersicht')!.click();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
  });

  describe('Filter nach Kategorie und Mehrfachauswahl (AN-15, AN-16)', () => {
    const WOHNEN = testKategorie({
      id: '2b1f5c1e-8a4d-4f0e-9a51-3c6d7e8f9a0b',
      schluessel: 'WOHNEN',
      name: null,
      farbe: 'BRAUN',
    });
    const OFFEN = { ...AUSGABE, id: 'b-offen', kategorie: null, kategorieHerkunft: null };
    /** Im Filter „Ohne Kategorie“ eine offene im Dezember, fünf im ganzen Konto. */
    const ohneListe = (anzahl = 5) =>
      vi.fn<Liste>((_id, filter) =>
        of({
          ...monatsliste(filter?.monat, {
            '2026-12': buchungsmonat('2026-12', filter?.kategorie ? [OFFEN] : [OFFEN, AUSGABE]),
          }),
          anzahlOhneKategorie: anzahl,
        }),
      );
    const filterFeld = (el: HTMLElement) =>
      el.querySelector<HTMLSelectElement>('#konto-kategoriefilter')!;

    it('fragt mit dem Filter aus der Adresse und schreibt eine neue Wahl dorthin', async () => {
      const { el, auflisten, router, fixture } = await seite({
        url: `/finanzen/konten/haushalt?kategorie=${WOHNEN.id}`,
        kategorien: [KATEGORIE_LEBENSMITTEL, WOHNEN],
      });
      expect(auflisten.mock.calls[0]).toEqual(['haushalt', { kategorie: WOHNEN.id }]);
      expect(filterFeld(el).value).toBe(WOHNEN.id);
      const navigieren = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      filterFeld(el).value = '';
      filterFeld(el).dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(navigieren).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: { kategorie: null }, replaceUrl: true }),
      );
    });

    it('übergeht einen Filter in anderer Form', async () => {
      const { auflisten } = await seite({ url: '/finanzen/konten/haushalt?kategorie=ohne' });
      expect(auflisten.mock.calls[0]).toEqual(['haushalt', {}]);
    });

    it('nennt einen leeren Monat nach der Kategorie', async () => {
      const { el, text } = await seite({
        url: `/finanzen/konten/haushalt?kategorie=${WOHNEN.id}`,
        kategorien: [WOHNEN],
        auflisten: vi.fn<Liste>((_id, filter) =>
          of(monatsliste(filter?.monat, { '2026-12': buchungsmonat('2026-12', []) })),
        ),
      });
      expect(text(el.querySelector('.buchungen'))).toContain(
        'Keine Buchungen in „Wohnen“ in diesem Monat',
      );
    });

    it('„Ohne Kategorie“: die Zahl im ganzen Konto und „Alle zuordnen“ über alle Monate', async () => {
      const auflisten = ohneListe();
      const { el, text, knopf, stabil } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten,
      });
      expect(text(el.querySelector('.im-konto'))).toBe('Im ganzen Konto sind es 5. Alle zuordnen');
      knopf('Alle zuordnen')!.click();
      await stabil();
      expect(auflisten.mock.calls.at(-1)).toEqual([
        'haushalt',
        { kategorie: 'OHNE', alleMonate: true },
      ]);
      expect(el.querySelector('app-auswahlleiste')).not.toBeNull();
      expect(el.querySelector('.werkzeuge')?.classList).toContain('gesperrt');
    });

    it('„Alles zugeordnet“, wenn im ganzen Konto nichts mehr offen ist', async () => {
      const { el, text } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten: vi.fn<Liste>((_id, filter) =>
          of({
            ...monatsliste(filter?.monat, { '2026-12': buchungsmonat('2026-12', []) }),
            anzahlOhneKategorie: 0,
          }),
        ),
      });
      expect(text(el.querySelector('.karte.leer'))).toContain('Alles zugeordnet');
      expect(el.querySelector('.im-konto')).toBeNull();
    });

    it('startet mit „Auswählen“ und beendet mit Esc', async () => {
      const { el, knopf, fixture } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten: ohneListe(1),
      });
      knopf('Auswählen')!.click();
      await fixture.whenStable();
      expect(el.querySelector('app-auswahlleiste')).not.toBeNull();
      expect(el.querySelectorAll('app-buchung-zeile input[type="checkbox"]')).toHaveLength(1);
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();
      expect(el.querySelector('app-auswahlleiste')).toBeNull();
    });

    it('bietet an einem fremden Konto weder „Auswählen“ noch „Alle zuordnen“', async () => {
      const { el, knopf } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        konto: { bearbeitbar: false },
        auflisten: ohneListe(),
      });
      expect(filterFeld(el)).not.toBeNull();
      expect(knopf('Auswählen')).toBeUndefined();
      expect(el.querySelector('.im-konto')).toBeNull();
    });

    it('„Ohne Kategorie“ in einem Monat ohne offene: „In diesem Monat ist alles zugeordnet“', async () => {
      const { el, text } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten: vi.fn<Liste>((_id, filter) =>
          of({
            ...monatsliste(filter?.monat, { '2026-12': buchungsmonat('2026-12', []) }),
            anzahlOhneKategorie: 3,
          }),
        ),
      });
      expect(text(el.querySelector('.buchungen'))).toContain(
        'In diesem Monat ist alles zugeordnet',
      );
    });

    it.each([
      ['OHNE', 'Keine Buchung ohne Kategorie gefunden.'],
      ['2b1f5c1e-8a4d-4f0e-9a51-3c6d7e8f9a0b', 'Keine Buchung in „Wohnen“ gefunden.'],
    ])('sagt bei einer Suche ohne Treffer, in welchem Filter: %s', async (kategorie, satz) => {
      const { el, text, suchen } = await seite({
        url: `/finanzen/konten/haushalt?kategorie=${kategorie}`,
        kategorien: [WOHNEN],
        auflisten: vi.fn<Liste>((_id, filter) =>
          of(filter?.suche ? { ...TREFFER, monate: [] } : monatsliste(filter?.monat)),
        ),
      });
      await suchen('Kino');
      expect(text(el.querySelector('.buchungen'))).toContain(satz);
    });

    it('bittet nach „Alle zuordnen“ mit mehr als 200 offenen, erst diese zuzuordnen', async () => {
      const { el, text, knopf, stabil } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten: vi.fn<Liste>((_id, filter) =>
          of({
            ...monatsliste(filter?.monat, {
              '2026-12': buchungsmonat('2026-12', [OFFEN]),
            }),
            anzahlOhneKategorie: 250,
            weitereTreffer: !!filter?.alleMonate,
          }),
        ),
      });
      knopf('Alle zuordnen')!.click();
      await stabil();
      expect(text(el.querySelector('.buchungen'))).toContain(
        'Mehr als 200 Buchungen ohne Kategorie.',
      );
    });

    it('startet mit langem Drücken samt dieser Buchung; Esc ohne Auswahl tut nichts', async () => {
      const { el, fixture } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten: ohneListe(1),
      });
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.debugElement
        .query(By.css('app-buchung-zeile'))
        .triggerEventHandler('langGedrueckt', undefined);
      await fixture.whenStable();
      expect(el.querySelector('app-auswahlleiste [role="status"]')?.textContent?.trim()).toBe(
        '1 ausgewählt',
      );
    });

    it('ordnet eine im Menü angelegte Kategorie zu und nennt sie im Toast', async () => {
      const zuordnen = vi.fn(() => of({ zuordnungId: 'z-1', anzahl: 1 }));
      const { el, fixture, knopf } = await seite({
        url: '/finanzen/konten/haushalt?kategorie=OHNE',
        auflisten: ohneListe(1),
        zuordnen: { zuordnen, zuruecknehmen: vi.fn() },
      });
      knopf('Auswählen')!.click();
      await fixture.whenStable();
      el.querySelector<HTMLInputElement>('app-buchung-zeile input[type="checkbox"]')!.click();
      await fixture.whenStable();
      const menue = fixture.debugElement.query(By.css('app-kategoriemenue'));
      const neu = testKategorie({ id: 'k-neu', name: 'Weihnachten' });
      menue.triggerEventHandler('angelegt', neu);
      menue.triggerEventHandler('gewaehlt', neu.id);
      expect(zuordnen).toHaveBeenCalledWith('haushalt', ['b-offen'], 'k-neu');
      expect(melden.mock.calls.at(-1)![0].titel.parameter.name).toBe('Weihnachten');
    });
  });
});
