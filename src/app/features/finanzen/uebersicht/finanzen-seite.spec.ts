import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, throwError } from 'rxjs';
import { BankkontoAntwort, BankMitBankkontenAntwort } from '../../../core/api/api';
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
  stand: '2026-12-20',
  buchungenVonHand: 0,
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
  },
  {
    bank: ING,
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
        stand: null,
        buchungenVonHand: 3,
      },
    ],
  },
];

const naechsteRunde = () => new Promise((fertig) => setTimeout(fertig));

describe('FinanzenSeite', () => {
  const auflisten = vi.fn();

  beforeEach(async () => {
    auflisten.mockReset();
    auflisten.mockReturnValue(of(BANKEN));
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'finanzen', children: FINANZEN_ROUTES }]),
        { provide: BankkontoService, useValue: { auflisten } },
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
    return { fixture, element: harness.routeNativeElement as HTMLElement, stabil };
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

  it('zeigt nur Buchungen von Hand ohne Stand, in der Währung des Kontos', async () => {
    const { element } = await seite();
    const urlaub = zeile(element, 'Urlaubskasse');
    expect(text(urlaub.querySelector('.betrag'))).toBe('750,00 CHF');
    expect(unterBetrag(urlaub)).toEqual(['+ 3 Buchungen von Hand']);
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
  });

  it('zeigt beim Laden „Wird geladen …“', async () => {
    auflisten.mockReturnValue(NEVER);
    const { element } = await seite(false);
    expect(text(element.querySelector('[role="status"]'))).toBe('Wird geladen …');
    expect(element.querySelector('section')).toBeNull();
  });

  it('zeigt einen Ladefehler und lädt mit „Erneut versuchen“ neu', async () => {
    auflisten.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    const { element, stabil } = await seite();
    expect(text(element.querySelector('app-hinweis-box'))).toContain(
      'Deine Konten konnten nicht geladen werden. Der Server ist gerade nicht erreichbar.',
    );
    expect(element.querySelector('section')).toBeNull();

    element.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await stabil();
    expect(auflisten).toHaveBeenCalledTimes(2);
    expect(element.querySelector('app-hinweis-box')).toBeNull();
    expect(element.querySelectorAll('section.karte')).toHaveLength(2);
  });
});
