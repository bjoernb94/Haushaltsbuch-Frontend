import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { VertragsuebersichtAntwort } from '../../../core/api/api';
import { INFO_RUNDUNG } from '../vertrag-texte';
import { VertragService } from '../vertrag.service';
import { VertragKachel } from './vertrag-kachel';
import { testText } from '../../../core/sprache/sprache-testdaten';

const UEBERSICHT: VertragsuebersichtAntwort = {
  laufendeVertraege: 9,
  kostenProMonat: { wert: '202.08', waehrung: 'EUR' },
  kostenImJahr: { wert: '2424.96', waehrung: 'EUR' },
  kostenImJahrMitPrognose: false,
  einmalkostenImJahr: { wert: '0', waehrung: 'EUR' },
  umgerechnet: false,
  unvollstaendig: false,
  kursVom: null,
  hatAnteile: false,
  hatNichtBegonnene: false,
  jahr: 2026,
  naechsteKuendigungsfristen: [
    {
      id: 'kfz',
      anbieter: 'Musterversicherung AG',
      bezeichnung: 'Kfz-Versicherung',
      betrag: { wert: '586.8', waehrung: 'EUR' },
      zahlweise: 'JAEHRLICH',
      kuendigenBis: '2026-11-30',
      zum: '2026-12-31',
      dringend: true,
    },
    {
      id: 'handy',
      anbieter: 'Mobilfunk GmbH',
      bezeichnung: null,
      betrag: { wert: '19.99', waehrung: 'EUR' },
      zahlweise: 'MONATLICH',
      kuendigenBis: '2027-02-14',
      zum: '2027-03-14',
      dringend: false,
    },
  ],
};

function problem(status: number, code: string) {
  return throwError(() => new HttpErrorResponse({ status, error: { status, code } }));
}

describe('VertragKachel', () => {
  const uebersicht = vi.fn();

  beforeEach(async () => {
    uebersicht.mockReset();
    await TestBed.configureTestingModule({
      imports: [VertragKachel],
      providers: [provideRouter([]), { provide: VertragService, useValue: { uebersicht } }],
    }).compileComponents();
  });

  /** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
  async function kachel(warten = true) {
    const fixture = TestBed.createComponent(VertragKachel);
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

  it('zeigt die Kennzahlen aus dem Backend', async () => {
    uebersicht.mockReturnValue(of(UEBERSICHT));
    const { element } = await kachel();
    const kennzahlen = element.querySelectorAll('.kennzahl');
    expect(text(kennzahlen[0])).toBe('Laufende Verträge9');
    expect(text(kennzahlen[1])).toBe('Kosten pro Monat202,08 €');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/vertraege');
    expect(element.querySelector('small')).toBeNull();
  });

  /** Öffnet den Info-Knopf an „Kosten pro Monat“ und liefert seine Sätze. */
  async function infoSaetze(daten: Partial<VertragsuebersichtAntwort>) {
    uebersicht.mockReturnValue(of({ ...UEBERSICHT, ...daten }));
    const { fixture, element } = await kachel();
    const knopf = element.querySelector<HTMLButtonElement>('app-info-knopf button')!;
    expect(knopf.getAttribute('aria-label')).toBe('Info zu Kosten pro Monat');
    knopf.click();
    await fixture.whenStable();
    return [...element.querySelectorAll('app-info-knopf li')].map((li) => li.textContent);
  }

  it('erklärt „Kosten pro Monat“ im Info-Knopf, ohne Besonderheiten nur die Rundung', async () => {
    expect(await infoSaetze({})).toEqual([testText(INFO_RUNDUNG)]);
  });

  it('nennt im Info-Knopf bei geteilten Verträgen „nur dein Anteil“', async () => {
    expect(await infoSaetze({ hatAnteile: true })).toEqual([
      'Bei geteilten Verträgen zählt nur dein Anteil.',
      testText(INFO_RUNDUNG),
    ]);
  });

  it('nennt im Info-Knopf, dass Verträge mit späterem Beginn fehlen', async () => {
    expect(await infoSaetze({ hatNichtBegonnene: true })).toEqual([
      'Verträge, die erst später beginnen, sind noch nicht enthalten.',
      testText(INFO_RUNDUNG),
    ]);
  });

  it('nennt im Info-Knopf beides zusammen', async () => {
    expect(await infoSaetze({ hatAnteile: true, hatNichtBegonnene: true })).toEqual([
      'Bei geteilten Verträgen zählt nur dein Anteil.',
      'Verträge, die erst später beginnen, sind noch nicht enthalten.',
      testText(INFO_RUNDUNG),
    ]);
  });

  it('nennt im Info-Knopf die Umrechnung mit dem Kurs vom Backend', async () => {
    expect(await infoSaetze({ umgerechnet: true, kursVom: '2026-11-27' })).toEqual([
      'Beträge in anderen Währungen sind zum Kurs vom 27.11.2026 in EUR umgerechnet.',
      testText(INFO_RUNDUNG),
    ]);
  });

  it('sagt im Info-Knopf, wenn Werte ohne Kurs fehlen', async () => {
    expect(await infoSaetze({ unvollstaendig: true })).toEqual([
      'Nicht alle Werte konnten aufgrund technischer Probleme berücksichtigt werden.',
      testText(INFO_RUNDUNG),
    ]);
  });

  it('zeigt die Summe in der Währung des Haushalts', async () => {
    uebersicht.mockReturnValue(
      of({ ...UEBERSICHT, kostenProMonat: { wert: '12500', waehrung: 'ISK' } }),
    );
    expect(text((await kachel()).element.querySelectorAll('.kennzahl')[1])).toBe(
      'Kosten pro Monat12.500 ISK',
    );
  });

  it('zeigt die Fristen in der Reihenfolge des Backends', async () => {
    uebersicht.mockReturnValue(of(UEBERSICHT));
    const { element } = await kachel();
    const fristen = element.querySelectorAll('.frist');
    expect(text(fristen[0])).toBe('Kfz-Versicherung586,80 €/JahrJetzt kündigen: bis 30.11.2026');
    expect(text(fristen[1])).toBe('Mobilfunk GmbH19,99 €/Monatbis 14.02.2027');
    expect(fristen[0].querySelector('.termin')?.getAttribute('data-ton')).toBe('warnung');
    expect(fristen[1].querySelector('.termin')?.getAttribute('data-ton')).toBe('neutral');
    // Dringend auch ohne Farbe: Wort und Symbol (DS-01).
    expect(fristen[0].querySelector('.termin svg')).not.toBeNull();
    expect(fristen[1].querySelector('.termin svg')).toBeNull();
  });

  it('zeigt den Leerzustand ohne Fristen', async () => {
    uebersicht.mockReturnValue(of({ ...UEBERSICHT, naechsteKuendigungsfristen: [] }));
    expect(text((await kachel()).element.querySelector('.keine'))).toBe(
      'Gerade steht keine Kündigungsfrist an.',
    );
  });

  it('zeigt den Ladezustand', async () => {
    uebersicht.mockReturnValue(NEVER);
    expect(text((await kachel(false)).element.querySelector('[role="status"]'))).toBe(
      'Wird geladen …',
    );
  });

  it('bietet nach einem Fehler einen neuen Versuch an', async () => {
    uebersicht.mockReturnValue(problem(500, 'INTERN'));
    const { fixture, element } = await kachel();
    expect(text(element.querySelector('[role="alert"]'))).toBe(
      'Die Verträge konnten nicht geladen werden. Es ist ein unerwarteter Fehler aufgetreten.',
    );

    uebersicht.mockReturnValue(of(UEBERSICHT));
    element.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelectorAll('.frist').length).toBe(2);
  });

  it('blendet die Kachel bei KEIN_ZUGRIFF aus statt einen Fehler zu zeigen', async () => {
    uebersicht.mockReturnValue(problem(403, 'KEIN_ZUGRIFF'));
    const { element } = await kachel();
    expect(element.querySelector('section')).toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });
});
