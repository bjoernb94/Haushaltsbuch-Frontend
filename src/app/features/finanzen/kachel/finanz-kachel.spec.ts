import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { FinanzuebersichtAntwort, StartseitenkontoAntwort } from '../../../core/api/api';
import { BankkontoService } from '../bankkonto.service';
import { FinanzKachel } from './finanz-kachel';

const ING = { schluessel: 'ING', name: 'ING', lesbareFormate: [] };

function konto(teil: Partial<StartseitenkontoAntwort>): StartseitenkontoAntwort {
  return {
    id: 'haushalt',
    name: 'Haushaltskonto',
    bank: ING,
    kontotyp: 'GIROKONTO',
    kontostand: { wert: '2480.5', waehrung: 'EUR' },
    kontostandUmgerechnet: null,
    stand: '2026-12-20',
    tageOhneNeuenAuszug: null,
    ...teil,
  };
}

/** Wie im Artboard „Startseite“: alter Auszug zuerst, dann im Minus, dann die höchsten (ST-2, sortiert das Backend). */
const UEBERSICHT: FinanzuebersichtAntwort = {
  gesamtsaldo: { wert: '12355.7', waehrung: 'EUR' },
  girokonten: { wert: '2355.7', waehrung: 'EUR' },
  erspartes: { wert: '10000', waehrung: 'EUR' },
  veraenderung: { wert: '612.4', waehrung: 'EUR' },
  veraenderungMonat: '2026-12',
  ausgelasseneKonten: [{ id: 'notgroschen', name: 'Notgroschen', grund: 'ALTER_AUSZUG' }],
  aeltesterStand: null,
  kontenOhneBuchungen: false,
  umgerechnet: false,
  unvollstaendig: false,
  kursVom: null,
  startseite: [
    konto({
      id: 'notgroschen',
      name: 'Notgroschen',
      kontotyp: 'TAGESGELD',
      kontostand: { wert: '9250', waehrung: 'EUR' },
      tageOhneNeuenAuszug: 104,
    }),
    konto({ id: 'giro', name: 'Mein Girokonto', kontostand: { wert: '-124.8', waehrung: 'EUR' } }),
    konto({
      id: 'reise',
      name: 'Reisekonto',
      kontostand: { wert: '1250', waehrung: 'CHF' },
      kontostandUmgerechnet: { wert: '1328.5', waehrung: 'EUR' },
    }),
    konto({ id: 'ruecklagen', name: 'Rücklagen', kontostand: null, stand: null }),
  ],
};

const LEER: FinanzuebersichtAntwort = {
  ...UEBERSICHT,
  gesamtsaldo: null,
  girokonten: null,
  erspartes: null,
  veraenderung: null,
  veraenderungMonat: null,
  ausgelasseneKonten: [],
  startseite: [],
};

function problem(status: number, code: string) {
  return throwError(() => new HttpErrorResponse({ status, error: { status, code } }));
}

describe('FinanzKachel', () => {
  const uebersicht = vi.fn();

  beforeEach(async () => {
    uebersicht.mockReset();
    await TestBed.configureTestingModule({
      imports: [FinanzKachel],
      providers: [provideRouter([]), { provide: BankkontoService, useValue: { uebersicht } }],
    }).compileComponents();
  });

  /** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
  async function kachel(daten: FinanzuebersichtAntwort | null = UEBERSICHT, warten = true) {
    if (daten) {
      uebersicht.mockReturnValue(of(daten));
    }
    const fixture = TestBed.createComponent(FinanzKachel);
    if (warten) {
      await fixture.whenStable();
    } else {
      fixture.detectChanges();
    }
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  /** Geschützte und mehrfache Leerzeichen vereinheitlichen. */
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();

  it('zeigt Gesamtsaldo und Veränderung im Monat mit Vorzeichen', async () => {
    const { element } = await kachel();
    const kennzahlen = element.querySelectorAll('.kennzahl');
    expect(kennzahlen.length).toBe(2);
    expect(text(kennzahlen[0])).toBe('Gesamtsaldo12.355,70 €');
    expect(text(kennzahlen[1])).toBe('Veränderung 12/2026+612,40 €');
    expect(element.querySelector('a[kachelLink]')?.getAttribute('href')).toBe('/finanzen');
    expect(text(element.querySelector('a[kachelLink]'))).toBe('Alle Konten');
  });

  it('färbt eine negative Kennzahl und behält das Minuszeichen', async () => {
    const { element } = await kachel({
      ...UEBERSICHT,
      veraenderung: { wert: '-80.25', waehrung: 'EUR' },
    });
    const wert = element.querySelectorAll('.kennzahl b')[1];
    expect(text(wert)).toBe('-80,25 €');
    expect(wert.classList).toContain('negativ');
  });

  it('zeigt „–“, wenn kein Konto Buchungen hat oder keins in der Veränderung zählt', async () => {
    const ohne = await kachel({ ...UEBERSICHT, gesamtsaldo: null, veraenderung: null });
    const [saldo, veraenderung] = ohne.element.querySelectorAll('.kennzahl b');
    expect(text(saldo)).toBe('–noch keine Buchungen');
    expect(text(veraenderung)).toBe('–kein Konto zählt mit');
  });

  it('nennt im Info-Knopf dieselben Sätze wie die Finanzübersicht', async () => {
    const { fixture, element } = await kachel();
    const knopf = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Info zu Veränderung 12/2026"]',
    )!;
    knopf.click();
    await fixture.whenStable();
    expect([...element.querySelectorAll('app-info-knopf li')].map((li) => li.textContent)).toEqual([
      'Einnahmen minus Ausgaben der übrigen Konten in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      '„Notgroschen“ zählt nicht mit, weil der letzte Auszug zu alt ist.',
      'Was nach dem letzten Auszug eines Kontos gebucht wurde, fehlt, bis du es importierst oder von Hand erfasst.',
      'Umbuchungen zwischen den Konten, die du siehst, heben sich auf. Umbuchungen auf andere Konten zählen mit.',
    ]);
  });

  it('nennt im Info-Knopf die Währung des Haushalts aus der Summe', async () => {
    const { fixture, element } = await kachel({
      ...UEBERSICHT,
      gesamtsaldo: { wert: '12355.7', waehrung: 'CHF' },
      umgerechnet: true,
      kursVom: '2026-12-22',
    });
    element.querySelector<HTMLButtonElement>('button[aria-label="Info zu Gesamtsaldo"]')!.click();
    await fixture.whenStable();
    expect(text(element.querySelector('app-info-knopf ul'))).toContain(
      'Beträge in anderen Währungen sind zum Kurs vom 22.12.2026 in CHF umgerechnet.',
    );
  });

  it('zeigt die Konten in der Reihenfolge des Backends, mit Kontostand in ihrer Währung', async () => {
    const { element } = await kachel();
    const konten = [...element.querySelectorAll('.konto')];
    expect(konten.map((k) => k.querySelector('.name')?.textContent)).toEqual([
      'Notgroschen',
      'Mein Girokonto',
      'Reisekonto',
      'Rücklagen',
    ]);
    // Nicht klickbar wie die Fristen der Verträge (ST-3).
    expect(element.querySelector('.konten a')).toBeNull();
    expect(text(konten[0])).toBe('Notgroschen9.250,00 €Seit 104 Tagen kein neuer Auszug');
    expect(konten[0].querySelector('app-chip')?.getAttribute('data-ton')).toBe('warnung');
    expect(text(konten[1])).toBe('Mein Girokonto-124,80 €');
    expect(konten[1].querySelector('.betrag')?.classList).toContain('negativ');
    // Nie umgerechnet, ohne Hinweis auf den Kurs.
    expect(text(konten[2])).toBe('Reisekonto1.250,00 CHF');
    expect(konten[2].querySelector('.betrag')?.classList).not.toContain('negativ');
    expect(text(konten[3])).toBe('Rücklagen–kein Kontostand');
    expect(konten[3].querySelector('[aria-hidden="true"]')?.textContent).toBe('–');
  });

  it('zeigt ohne Konten den Leerzustand mit „Erstes Konto anlegen“, ohne Kennzahlen und „Alle Konten“', async () => {
    const { element } = await kachel(LEER);
    expect(text(element.querySelector('.leer b'))).toBe('Noch keine Konten');
    expect(element.querySelector('.leer a')?.getAttribute('href')).toBe('/finanzen/konten/neu');
    expect(text(element.querySelector('.leer a'))).toBe('Erstes Konto anlegen');
    expect(element.querySelector('.kennzahl')).toBeNull();
    expect(element.querySelector('a[kachelLink]')).toBeNull();
  });

  it('zeigt den Ladezustand', async () => {
    uebersicht.mockReturnValue(NEVER);
    const { element } = await kachel(null, false);
    expect(text(element.querySelector('[role="status"]'))).toBe('Wird geladen …');
    expect(element.querySelector('a[kachelLink]')).toBeNull();
  });

  it('bietet nach einem Fehler einen neuen Versuch an', async () => {
    uebersicht.mockReturnValue(problem(500, 'INTERN'));
    const { fixture, element } = await kachel(null);
    expect(text(element.querySelector('[role="alert"]'))).toBe(
      'Deine Konten konnten nicht geladen werden. Es ist ein unerwarteter Fehler aufgetreten.',
    );

    uebersicht.mockReturnValue(of(UEBERSICHT));
    element.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelectorAll('.konto').length).toBe(4);
  });

  it('blendet die Kachel bei KEIN_ZUGRIFF aus statt einen Fehler zu zeigen', async () => {
    uebersicht.mockReturnValue(problem(403, 'KEIN_ZUGRIFF'));
    const { element } = await kachel(null);
    expect(element.querySelector('section')).toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });
});
