import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, throwError } from 'rxjs';
import {
  BankkontoAntwort,
  BankMitBankkontenAntwort,
  FinanzuebersichtAntwort,
} from '../../../core/api/api';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { BankkontoService } from '../bankkonto.service';
import { FINANZEN_ROUTES } from '../finanzen.routes';

const ING = { schluessel: 'ING', name: 'ING', lesbareFormate: [] };
const DEUTSCHE_BANK = { schluessel: 'DEUTSCHE_BANK', name: 'Deutsche Bank', lesbareFormate: [] };

const KONTO: BankkontoAntwort = {
  id: 'haushalt',
  version: 0,
  bank: ING,
  name: 'Haushaltskonto',
  kontotyp: 'GIROKONTO',
  waehrung: 'EUR',
  iban: 'DE41500105170123456789',
  zinssatz: null,
  inhaberId: '0b7e5e8c-2a4f-4f39-9a51-6f0d2c7c1e2a',
  inhaberVorname: null,
  sichtbarFuerHaushalt: false,
  bearbeitbar: true,
  kontostand: { wert: '2480.5', waehrung: 'EUR' },
  kontostandUmgerechnet: null,
  stand: '2026-12-20',
  buchungenVonHand: 0,
  tageOhneNeuenAuszug: null,
  offenerImport: null,
};

const BANKEN: BankMitBankkontenAntwort[] = [
  {
    bank: DEUTSCHE_BANK,
    bankkonten: [
      {
        ...KONTO,
        id: 'giro',
        bank: DEUTSCHE_BANK,
        name: 'Mein Girokonto',
        kontostand: { wert: '-124.8', waehrung: 'EUR' },
        buchungenVonHand: 1,
      },
    ],
    zwischensumme: null,
  },
  {
    bank: ING,
    zwischensumme: { wert: '3279', waehrung: 'EUR' },
    bankkonten: [
      KONTO,
      {
        ...KONTO,
        id: 'ruecklagen',
        name: 'Rücklagen',
        kontotyp: 'TAGESGELD',
        zinssatz: '2.25',
        kontostand: null,
        stand: null,
      },
      {
        ...KONTO,
        id: 'urlaub',
        name: 'Urlaubskasse',
        kontotyp: 'SPARKONTO',
        kontostand: { wert: '750', waehrung: 'CHF' },
        kontostandUmgerechnet: { wert: '798.5', waehrung: 'EUR' },
        stand: null,
        buchungenVonHand: 3,
      },
    ],
  },
];

/** Kennzahlen ohne Hinweise: alle Konten in Euro, gleicher Stand, ein ganz abgedeckter Monat. */
const UEBERSICHT: FinanzuebersichtAntwort = {
  gesamtsaldo: { wert: '3154.2', waehrung: 'EUR' },
  girokonten: { wert: '2355.7', waehrung: 'EUR' },
  erspartes: { wert: '798.5', waehrung: 'EUR' },
  veraenderung: { wert: '412.3', waehrung: 'EUR' },
  veraenderungMonat: '2026-12',
  ausgelasseneKonten: [],
  aeltesterStand: null,
  kontenOhneBuchungen: false,
  umgerechnet: false,
  unvollstaendig: false,
  kursVom: null,
  startseite: [],
};

const naechsteRunde = () => new Promise((fertig) => setTimeout(fertig));

describe('FinanzenSeite', () => {
  const auflisten = vi.fn();
  const uebersicht = vi.fn();

  beforeEach(async () => {
    auflisten.mockReset();
    auflisten.mockReturnValue(of(BANKEN));
    uebersicht.mockReset();
    uebersicht.mockReturnValue(of(UEBERSICHT));
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'finanzen', children: FINANZEN_ROUTES }]),
        { provide: BankkontoService, useValue: { auflisten, uebersicht } },
        {
          provide: HaushaltService,
          useValue: { lesen: () => of({ waehrung: 'EUR', komponenten: [], version: 0 }) },
        },
      ],
    }).compileComponents();
  });

  /** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
  async function seite(warten = true) {
    const harness = await RouterTestingHarness.create('/finanzen');
    const fixture = harness.fixture;
    const stabil = async () => {
      await fixture.whenStable();
      await naechsteRunde();
      await fixture.whenStable();
    };
    if (warten) {
      await stabil();
    } else {
      fixture.detectChanges();
    }
    const element = harness.routeNativeElement as HTMLElement;
    /** Öffnet den Info-Knopf, liest die Sätze und schließt ihn wieder; ohne Knopf null. */
    const info = async (beschriftung: string) => {
      const knopf = element.querySelector<HTMLButtonElement>(
        `button[aria-label="Info zu ${beschriftung}"]`,
      );
      if (!knopf) {
        return null;
      }
      knopf.click();
      await stabil();
      const saetze = [...element.querySelectorAll('.blase li')].map((li) => li.textContent);
      knopf.click();
      await stabil();
      return saetze;
    };
    return { fixture, element, stabil, info };
  }

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();

  /** Stand und Buchungen von Hand, je eine Zeile unter dem Betrag. */
  const unterBetrag = (zeile: Element) =>
    [...zeile.querySelectorAll('.kosten-text .klein')].map((k) => text(k));

  const zeile = (element: HTMLElement, name: string) =>
    [...element.querySelectorAll('app-konto-zeile')].find(
      (z) => text(z.querySelector('.name')) === name,
    )!;

  it('zeigt je Bank eine Karte in der Reihenfolge des Backends', async () => {
    const { element } = await seite();
    const karten = [...element.querySelectorAll('section.karte')];
    expect(karten.map((k) => k.getAttribute('aria-label'))).toEqual(['Deutsche Bank', 'ING']);
    expect(karten.map((k) => text(k.querySelector('h2')))).toEqual(['Deutsche Bank', 'ING']);
    expect([...karten[1].querySelectorAll('app-konto-zeile .name')].map((n) => text(n))).toEqual([
      'Haushaltskonto',
      'Rücklagen',
      'Urlaubskasse',
    ]);
  });

  it('zeigt je Konto Name, Kontotyp, Kontostand und Stand', async () => {
    const { element } = await seite();
    const haushalt = zeile(element, 'Haushaltskonto');
    expect(text(haushalt.querySelector('.meta'))).toBe('Girokonto');
    expect(text(haushalt.querySelector('.betrag'))).toBe('2.480,50 €');
    expect(unterBetrag(haushalt)).toEqual(['Stand: 20.12.2026']);
    expect(haushalt.querySelector('.negativ')).toBeNull();
  });

  it('zeigt negative Kontostände mit Minuszeichen und Farbe, dazu Buchungen von Hand', async () => {
    const { element } = await seite();
    const giro = zeile(element, 'Mein Girokonto');
    expect(text(giro.querySelector('.betrag.negativ'))).toBe('-124,80 €');
    expect(unterBetrag(giro)).toEqual(['Stand: 20.12.2026', '+ 1 Buchung von Hand']);
  });

  it('zeigt ohne Buchungen „–“ und „Noch keine Buchungen“ statt 0,00 €', async () => {
    const { element } = await seite();
    const ruecklagen = zeile(element, 'Rücklagen');
    expect(text(ruecklagen.querySelector('.meta'))).toBe('Tagesgeld');
    expect(text(ruecklagen.querySelector('.betrag [aria-hidden="true"]'))).toBe('–');
    expect(text(ruecklagen.querySelector('.betrag .sr-only'))).toBe('kein Kontostand');
    expect(unterBetrag(ruecklagen)).toEqual(['Noch keine Buchungen']);
  });

  it('zeigt in anderer Währung den umgerechneten Betrag, ohne Stand nur Buchungen von Hand (FÜ-6)', async () => {
    const { element } = await seite();
    const urlaub = zeile(element, 'Urlaubskasse');
    expect(text(urlaub.querySelector('.betrag'))).toBe('750,00 CHF');
    expect(unterBetrag(urlaub)).toEqual(['umgerechnet 798,50 €', '+ 3 Buchungen von Hand']);
  });

  it('zeigt ohne Kurs „gerade kein Kurs“ statt des umgerechneten Betrags (FÜ-13)', async () => {
    auflisten.mockReturnValue(
      of([
        {
          bank: ING,
          zwischensumme: null,
          bankkonten: [{ ...KONTO, kontostand: { wert: '750', waehrung: 'CHF' } }],
        },
      ]),
    );
    const { element } = await seite();
    expect(unterBetrag(zeile(element, 'Haushaltskonto'))).toEqual([
      'gerade kein Kurs',
      'Stand: 20.12.2026',
    ]);
  });

  it('zeigt ohne neuen Auszug den Hinweis des Backends am Konto (FÜ-7)', async () => {
    auflisten.mockReturnValue(
      of([
        { bank: ING, zwischensumme: null, bankkonten: [{ ...KONTO, tageOhneNeuenAuszug: 104 }] },
      ]),
    );
    const { element } = await seite();
    const chip = zeile(element, 'Haushaltskonto').querySelector('app-chip')!;
    expect(chip.getAttribute('data-ton')).toBe('warnung');
    expect(text(chip)).toBe('Seit 104 Tagen kein neuer Auszug');
    expect(zeile(element, 'Haushaltskonto').querySelectorAll('app-chip')).toHaveLength(1);
  });

  it('zeigt die Zwischensumme der Bank nur, wenn das Backend sie liefert (FÜ-4)', async () => {
    const { element } = await seite();
    const [deutscheBank, ing] = element.querySelectorAll('section.karte');
    expect(deutscheBank.querySelector('.summe')).toBeNull();
    expect(text(ing.querySelector('.bank .summe'))).toBe('Summe 3.279,00 €');
    expect(text(ing.querySelector('.summe .sr-only'))).toBe('Summe');
  });

  describe('Kennzahlen', () => {
    const kennzahlen = (element: HTMLElement) =>
      [...element.querySelectorAll('.kennzahl')].map((k) => text(k));

    it('zeigt Gesamtsaldo, Girokonten, Erspartes und Veränderung des Backends (FÜ-3)', async () => {
      const { element } = await seite();
      expect(kennzahlen(element)).toEqual([
        'Gesamtsaldo3.154,20 €',
        'Girokonten2.355,70 €',
        'Erspartes798,50 €',
        'Veränderung 12/2026+412,30 €',
      ]);
      expect(element.querySelector('.kennzahl .negativ')).toBeNull();
    });

    it('zeigt negative Werte mit Minuszeichen und Farbe (FÜ-5)', async () => {
      uebersicht.mockReturnValue(
        of({
          ...UEBERSICHT,
          gesamtsaldo: { wert: '-12.5', waehrung: 'EUR' },
          veraenderung: { wert: '-80', waehrung: 'EUR' },
        }),
      );
      const { element } = await seite();
      expect([...element.querySelectorAll('.kennzahl b.negativ')].map((b) => text(b))).toEqual([
        '-12,50 €',
        '-80,00 €',
      ]);
    });

    it('erklärt nur, was zutrifft: ohne Hinweise nur Erspartes und Veränderung', async () => {
      const { info } = await seite();
      expect(await info('Gesamtsaldo')).toBeNull();
      expect(await info('Girokonten')).toBeNull();
      expect(await info('Erspartes')).toEqual(['Tagesgeld, Festgeld und Sparkonten zusammen.']);
      expect(await info('Veränderung 12/2026')).toEqual([
        'Einnahmen minus Ausgaben in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
        'Was nach dem letzten Auszug eines Kontos gebucht wurde, fehlt, bis du es importierst oder von Hand erfasst.',
        'Umbuchungen zwischen den Konten, die du siehst, heben sich auf. Umbuchungen auf andere Konten zählen mit.',
      ]);
    });

    it('nennt am Gesamtsaldo den ältesten Stand, Konten ohne Buchungen und den Kurs an jeder Kennzahl', async () => {
      uebersicht.mockReturnValue(
        of({
          ...UEBERSICHT,
          aeltesterStand: { id: 'n', name: 'Notgroschen', stand: '2026-09-10' },
          kontenOhneBuchungen: true,
          umgerechnet: true,
          kursVom: '2026-12-22',
        }),
      );
      const { info } = await seite();
      const kurs = 'Beträge in anderen Währungen sind zum Kurs vom 22.12.2026 in EUR umgerechnet.';
      expect(await info('Gesamtsaldo')).toEqual([
        'Die Konten haben unterschiedliche Stände, der älteste ist vom 10.09.2026 („Notgroschen“). Umbuchungen dazwischen können fehlen oder doppelt zählen.',
        'Konten ohne Buchungen zählen noch nicht mit.',
        kurs,
      ]);
      expect(await info('Girokonten')).toEqual([kurs]);
      expect((await info('Erspartes'))?.at(-1)).toBe(kurs);
      expect((await info('Veränderung 12/2026'))?.at(-1)).toBe(kurs);
    });

    it('meldet ohne Kurs an jeder Kennzahl, dass Werte fehlen (FÜ-13)', async () => {
      uebersicht.mockReturnValue(of({ ...UEBERSICHT, unvollstaendig: true }));
      const { info } = await seite();
      const fehlt = 'Nicht alle Werte konnten aufgrund technischer Probleme berücksichtigt werden.';
      expect(await info('Gesamtsaldo')).toEqual([fehlt]);
      expect(await info('Girokonten')).toEqual([fehlt]);
      expect((await info('Erspartes'))?.at(-1)).toBe(fehlt);
      expect((await info('Veränderung 12/2026'))?.at(-1)).toBe(fehlt);
    });

    it('nennt an der Veränderung je Grund die Konten, die nicht mitzählen', async () => {
      uebersicht.mockReturnValue(
        of({
          ...UEBERSICHT,
          ausgelasseneKonten: [
            { id: 'a', name: 'Anlage', grund: 'FESTGELD' },
            { id: 'n', name: 'Notgroschen', grund: 'ALTER_AUSZUG' },
            { id: 'r', name: 'Rücklagen', grund: 'ALTER_AUSZUG' },
            { id: 'k', name: 'Kasse', grund: 'ALTER_AUSZUG' },
          ],
        }),
      );
      const { info } = await seite();
      expect(await info('Veränderung 12/2026')).toEqual([
        'Einnahmen minus Ausgaben der übrigen Konten in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
        '„Anlage“ zählt nicht mit, weil Festgeld bis zum Ende der Laufzeit fest liegt.',
        '„Notgroschen“, „Rücklagen“ und „Kasse“ zählen nicht mit, weil ihre letzten Auszüge zu alt sind.',
        'Was nach dem letzten Auszug eines Kontos gebucht wurde, fehlt, bis du es importierst oder von Hand erfasst.',
        'Umbuchungen zwischen den Konten, die du siehst, heben sich auf. Umbuchungen auf andere Konten zählen mit.',
      ]);
    });

    it('zeigt ohne Buchungen „–“ mit dem Hinweis, wann sie erscheinen (FÜ-8)', async () => {
      uebersicht.mockReturnValue(
        of({
          ...UEBERSICHT,
          gesamtsaldo: null,
          girokonten: null,
          erspartes: null,
          veraenderung: null,
          veraenderungMonat: null,
          kontenOhneBuchungen: true,
        }),
      );
      const { element, info } = await seite();
      expect(kennzahlen(element)).toEqual([
        'Gesamtsaldo–noch keine Buchungen',
        'Girokonten–noch keine Buchungen',
        'Erspartes–noch keine Buchungen',
        'Veränderung im Monat–noch keine Buchungen',
      ]);
      expect(await info('Gesamtsaldo')).toEqual([
        'Erscheint, sobald eins deiner Konten Buchungen hat.',
      ]);
      expect(await info('Veränderung im Monat')).toEqual([
        'Erscheint, sobald eins deiner Konten Buchungen hat.',
      ]);
    });

    it('zeigt „–“, wenn kein Konto in der Veränderung mitzählt, und nennt die Gründe', async () => {
      uebersicht.mockReturnValue(
        of({
          ...UEBERSICHT,
          veraenderung: null,
          ausgelasseneKonten: [{ id: 'a', name: 'Anlage', grund: 'FESTGELD' }],
        }),
      );
      const { element, info } = await seite();
      expect(kennzahlen(element).at(-1)).toBe('Veränderung 12/2026–kein Konto zählt mit');
      expect((await info('Veränderung 12/2026'))?.slice(0, 2)).toEqual([
        'Einnahmen minus Ausgaben der übrigen Konten in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
        '„Anlage“ zählt nicht mit, weil Festgeld bis zum Ende der Laufzeit fest liegt.',
      ]);
    });
  });

  it('öffnet das Konto mit einem Klick auf die Zeile', async () => {
    const { element } = await seite();
    const link = zeile(element, 'Haushaltskonto').querySelector<HTMLAnchorElement>('a.tippen')!;
    expect(link.getAttribute('href')).toBe('/finanzen/konten/haushalt');
    expect(link.getAttribute('aria-label')).toBe('Haushaltskonto öffnen');
  });

  it('bietet am Konto „…“ mit „Kontoauszüge importieren“ und „Konto bearbeiten“ an (IM-1, FÜ-11, KB-2)', async () => {
    const { element, stabil } = await seite();
    const router = TestBed.inject(Router);
    const navigieren = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const navigierenUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const mehr = zeile(element, 'Haushaltskonto').querySelector<HTMLButtonElement>('.mehr')!;
    expect(mehr.getAttribute('aria-label')).toBe('Aktionen für Haushaltskonto');
    mehr.click();
    await stabil();

    let eintraege = [...element.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(eintraege.map((e) => text(e))).toEqual(['Kontoauszüge importieren', 'Konto bearbeiten']);
    eintraege[1].click();
    await stabil();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'haushalt', 'bearbeiten']);
    expect(element.querySelector('[role="menu"]')).toBeNull();

    mehr.click();
    await stabil();
    eintraege = [...element.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    eintraege[0].click();
    await stabil();
    expect(router.serializeUrl(navigierenUrl.mock.calls[0][0] as UrlTree)).toBe(
      '/finanzen/importieren?konto=haushalt',
    );
  });

  it('zeigt am Konto eines anderen Mitglieds kein „…“ (HR-3)', async () => {
    auflisten.mockReturnValue(
      of([{ bank: ING, bankkonten: [{ ...KONTO, bearbeitbar: false, inhaberVorname: 'Erika' }] }]),
    );
    const { element } = await seite();
    expect(zeile(element, 'Haushaltskonto').querySelector('.mehr')).toBeNull();
  });

  it('meldet Titel, „Konto anlegen“ und mit Konten „Importieren“ für die Kopfzeile', async () => {
    await seite();
    const { zweit, ...aktionen } = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen).toEqual({
      titel: 'Finanzübersicht',
      neu: { ziel: '/finanzen/konten/neu', text: 'Konto anlegen' },
    });
    expect(zweit?.text).toBe('Importieren');
    expect(zweit?.label).toBe('Kontoauszüge importieren');
    expect(TestBed.inject(Router).serializeUrl(zweit?.ziel as UrlTree)).toBe(
      '/finanzen/importieren',
    );
  });

  it('meldet ohne Konto, das man bearbeiten darf, kein „Importieren“', async () => {
    auflisten.mockReturnValue(
      of([{ bank: ING, bankkonten: [{ ...KONTO, bearbeitbar: false, inhaberVorname: 'Erika' }] }]),
    );
    await seite();
    expect(TestBed.inject(Seitenaktionen).aktionen().zweit).toBeUndefined();
  });

  it('zeigt ohne Konten den Leerzustand mit „Erstes Konto anlegen“', async () => {
    auflisten.mockReturnValue(of([]));
    const { element } = await seite();
    const leer = element.querySelector('section.leer')!;
    expect(leer.getAttribute('aria-label')).toBe('Konten');
    expect(text(leer.querySelector('b'))).toBe('Noch keine Konten');
    const link = leer.querySelector('a')!;
    expect(text(link)).toBe('Erstes Konto anlegen');
    expect(link.getAttribute('href')).toBe('/finanzen/konten/neu');
    expect(element.querySelector('app-konto-zeile')).toBeNull();
    expect(element.querySelector('.kennzahlen')).toBeNull();
  });

  it('zeigt beim Laden „Wird geladen …“', async () => {
    auflisten.mockReturnValue(NEVER);
    const { element } = await seite(false);
    expect(text(element.querySelector('[role="status"]'))).toBe('Wird geladen …');
    expect(element.querySelector('section')).toBeNull();
  });

  it('zeigt einen Ladefehler und lädt mit „Erneut versuchen“ neu', async () => {
    uebersicht.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    const { element, stabil } = await seite();
    expect(text(element.querySelector('app-hinweis-box'))).toContain(
      'Deine Konten konnten nicht geladen werden. Der Server ist gerade nicht erreichbar.',
    );
    expect(element.querySelector('section')).toBeNull();

    element.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await stabil();
    expect(auflisten).toHaveBeenCalledTimes(2);
    expect(uebersicht).toHaveBeenCalledTimes(2);
    expect(element.querySelector('app-hinweis-box')).toBeNull();
    expect(element.querySelectorAll('section.karte')).toHaveLength(2);
  });
});
