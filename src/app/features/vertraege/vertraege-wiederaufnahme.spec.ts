import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, throwError } from 'rxjs';
import { VertragAntwort, VertragsuebersichtAntwort } from '../../core/api/api';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { UngespeicherteEingaben } from '../../core/ungespeichert/ungespeicherte-eingaben';
import { VERTRAEGE_ROUTES } from './vertraege.routes';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { VertragService } from './vertrag.service';

// Wieder aufnehmen (Dialog als Kind-Route der Details) und die Anzeige von Unterbrechungen in
// Liste und Details. Alles Berechnete kommt aus den Antworten (ADR 0010).

const KEINE_KUENDIGUNG = {
  art: 'BEENDET',
  dringend: false,
  fristMonate: null,
  kuendigenBis: null,
  zum: null,
} as const;

/** Ein vollständiger Vertrag; jeder Test ändert nur, worauf es ankommt. */
function vertrag(
  mehr: Partial<Omit<VertragAntwort, 'berechnet'>> & {
    berechnet?: Partial<VertragAntwort['berechnet']>;
  },
): VertragAntwort {
  const { berechnet, ...rest } = mehr;
  const beginn = rest.beginn ?? '2024-09-10';
  return {
    id: 'v',
    version: 2,
    anbieter: 'Anbieter',
    waehrung: 'EUR',
    bezeichnung: null,
    kategorie: { id: 'k', schluessel: 'STREAMING_ABOS', name: null, farbe: 'GRAU' },
    vertragsnummer: null,
    betrag: '13.99',
    betragErrechnet: false,
    preise: [{ gueltigAb: beginn, betrag: '13.99', art: 'AKTUELL', automatisch: false }],
    anteilProzent: null,
    einmalkosten: [],
    preissteigerung: null,
    preissteigerungBetrachtetBis: null,
    preisgarantieBis: null,
    erinnerungSonderkuendigung: false,
    zahlweise: 'MONATLICH',
    zahlungsweg: null,
    kuendbar: true,
    beginn,
    laufzeitende: null,
    verlaengerung: 'ZAHLUNGSINTERVALL',
    kuendigungsfristMonate: 0,
    gekuendigtZum: null,
    notiz: null,
    unterbrechungen: [],
    ...rest,
    berechnet: {
      status: 'AKTIV',
      aktuellerBeginn: beginn,
      kostenProMonat: '13.99',
      kostenImJahr: '167.88',
      kostenImJahrMitPrognose: false,
      jahr: 2026,
      eigenerAnteil: null,
      einmalkosten: '0',
      naechstePreisaenderung: null,
      preisverlauf: [],
      preiszeilen: [],
      prognose: [],
      vertragsende: null,
      wiederaufnahme: null,
      kuendigung: { ...KEINE_KUENDIGUNG, art: 'MONATLICH_KUENDBAR', zum: '2026-12-09' },
      ...berechnet,
    },
  };
}

/** Beendet, lässt sich wieder aufnehmen. */
const STREAMING = vertrag({
  id: 'stream',
  anbieter: 'Streamingdienst',
  gekuendigtZum: '2026-05-31',
  berechnet: {
    status: 'BEENDET',
    vertragsende: '2026-05-31',
    kuendigung: KEINE_KUENDIGUNG,
    wiederaufnahme: { fruehestens: '2026-06-01', vorschlag: '2026-11-24' },
  },
});

/** Gekündigt zu einem künftigen Tag. */
const GEKUENDIGT = vertrag({
  id: 'gek',
  anbieter: 'Zeitung',
  gekuendigtZum: '2027-01-31',
  berechnet: {
    status: 'GEKUENDIGT',
    vertragsende: '2027-01-31',
    kuendigung: { ...KEINE_KUENDIGUNG, art: 'GEKUENDIGT', zum: '2027-01-31' },
    wiederaufnahme: { fruehestens: '2027-02-01', vorschlag: '2027-02-01' },
  },
});

/** Nicht kündbar und beendet: ohne „Laufzeit ab dann“. */
const RUNDFUNK = vertrag({
  id: 'rundfunk',
  anbieter: 'Beitragsservice',
  bezeichnung: 'Rundfunkbeitrag eigene Wohnung',
  kuendbar: false,
  verlaengerung: null,
  kuendigungsfristMonate: null,
  laufzeitende: '2026-03-31',
  gekuendigtZum: '2026-03-31',
  berechnet: {
    status: 'BEENDET',
    vertragsende: '2026-03-31',
    kuendigung: KEINE_KUENDIGUNG,
    wiederaufnahme: { fruehestens: '2026-04-01', vorschlag: '2026-11-24' },
  },
});

/** Nach einer Unterbrechung im Sommer wieder aktiv. */
const MUSIK = vertrag({
  id: 'musik',
  anbieter: 'Musikdienst',
  beginn: '2023-04-01',
  betrag: '10.99',
  preise: [
    { gueltigAb: '2023-04-01', betrag: '9.99', art: 'FRUEHER', automatisch: false },
    { gueltigAb: '2025-02-01', betrag: '10.99', art: 'AKTUELL', automatisch: false },
  ],
  unterbrechungen: [{ id: 'u1', von: '2025-06-01', bis: '2025-08-31', art: 'KUENDIGUNG' }],
  berechnet: {
    aktuellerBeginn: '2025-09-01',
    preisverlauf: [
      { ab: '2023-04-01', betrag: '9.99', art: 'GEZAHLT' },
      { ab: '2025-02-01', betrag: '10.99', art: 'GEZAHLT' },
    ],
    preiszeilen: [
      { ab: '2023-04-01', betrag: '9.99', art: 'FRUEHER', automatisch: false, errechnet: false },
      { ab: '2025-02-01', betrag: '10.99', art: 'AKTUELL', automatisch: false, errechnet: false },
    ],
  },
});

/** Wieder aufgenommen zu einem künftigen Tag: bis dahin unterbrochen. */
const UNTERBROCHEN = vertrag({
  id: 'pause',
  anbieter: 'Fitnessstudio',
  unterbrechungen: [{ id: 'u2', von: '2026-06-01', bis: '2026-12-31', art: 'KUENDIGUNG' }],
  berechnet: {
    status: 'UNTERBROCHEN',
    aktuellerBeginn: '2027-01-01',
    kuendigung: { ...KEINE_KUENDIGUNG, art: 'WIEDER_AB', zum: '2027-01-01' },
  },
});

const UEBERSICHT: VertragsuebersichtAntwort = {
  laufendeVertraege: 1,
  kostenProMonat: { wert: '10.99', waehrung: 'EUR' },
  kostenImJahr: { wert: '100', waehrung: 'EUR' },
  kostenImJahrMitPrognose: false,
  einmalkostenImJahr: { wert: '0', waehrung: 'EUR' },
  umgerechnet: false,
  unvollstaendig: false,
  kursVom: null,
  hatAnteile: false,
  hatNichtBegonnene: false,
  jahr: 2026,
  naechsteKuendigungsfristen: [],
};

const naechsteRunde = () => new Promise((fertig) => setTimeout(fertig));

const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

const schaltflaeche = (element: ParentNode, beschriftung: string) =>
  [...element.querySelectorAll('button')].find((b) => text(b) === beschriftung);

function fehler(status: number, code: string, felder: unknown[] = []) {
  return throwError(() => new HttpErrorResponse({ status, error: { code, felder } }));
}

describe('Vertrag wieder aufnehmen', () => {
  const melden = vi.fn();
  beforeEach(() => melden.mockClear());
  const auflisten = vi.fn();
  const uebersicht = vi.fn();
  const wiederaufnehmen = vi.fn();

  beforeEach(async () => {
    Element.prototype.scrollIntoView = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    auflisten.mockReset();
    auflisten.mockReturnValue(of([STREAMING, GEKUENDIGT, RUNDFUNK, MUSIK, UNTERBROCHEN]));
    uebersicht.mockReset();
    uebersicht.mockReturnValue(of(UEBERSICHT));
    wiederaufnehmen.mockReset();
    await TestBed.configureTestingModule({
      providers: [
        {
          provide: HaushaltService,
          useValue: { lesen: () => of({ version: 0, waehrung: 'EUR' }) },
        },
        provideRouter(
          [{ path: 'vertraege', children: VERTRAEGE_ROUTES }],
          withComponentInputBinding(),
        ),
        provideLocationMocks(),
        {
          provide: VertragService,
          useValue: { auflisten, uebersicht, wiederaufnehmen, vorschau: () => NEVER },
        },
        { provide: Benachrichtigungen, useValue: { melden } },
      ],
    }).compileComponents();
    TestBed.inject(Router).setUpLocationChangeListener();
  });

  afterEach(() => TestBed.inject(UngespeicherteEingaben).melden(false));

  /** {@code warten}: Ohne Antwort hält die Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
  async function seite(url: string, warten = true) {
    const harness = await RouterTestingHarness.create(url);
    const fixture = harness.fixture;
    const element = harness.routeNativeElement as HTMLElement;
    const stabil = async () => {
      await fixture.whenStable();
      await naechsteRunde();
      await fixture.whenStable();
    };
    if (warten) {
      await stabil();
    } else {
      fixture.detectChanges();
      await naechsteRunde();
      fixture.detectChanges();
    }
    const dialog = () =>
      element.querySelector<HTMLDialogElement>('app-vertrag-wiederaufnehmen dialog');
    const feld = <T extends HTMLElement = HTMLInputElement>(name: string) =>
      dialog()?.querySelector<T>(`[formcontrolname="${name}"], [data-feld$="-${name}"]`) ?? null;
    const setzen = async (name: string, wert: string) => {
      const control = feld(name)!;
      control.value = wert;
      control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
      await stabil();
    };
    const absenden = async () => {
      dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await stabil();
    };
    const fehlerText = (name: string) => {
      const ids = feld(name)!.getAttribute('aria-describedby')?.split(' ') ?? [];
      const id = ids.find((i) => i.endsWith('-fehler'));
      return id ? text(document.getElementById(id)) : undefined;
    };
    const panel = () => element.querySelector<HTMLElement>('.panel');
    const zeile = (id: string) =>
      element.querySelector<HTMLElement>(`[data-vertrag="${id}"] .zeile`)!;
    return {
      element,
      stabil,
      dialog,
      feld,
      setzen,
      absenden,
      fehlerText,
      panel,
      zeile,
      url: () => TestBed.inject(Router).url,
    };
  }

  describe('Liste', () => {
    it('zeigt „Wieder seit“ nach einer Wiederaufnahme, sonst „Seit“', async () => {
      const { zeile } = await seite('/vertraege');
      expect(text(zeile('musik').querySelector('.kosten'))).toContain('Wieder seit 01.09.2025');
      expect(text(zeile('gek').querySelector('.kosten'))).toContain('Seit 10.09.2024');
    });

    it('unterbrochen: Zeile, Badge neutral und gedämpft wie beendete', async () => {
      const { zeile } = await seite('/vertraege');
      const z = zeile('pause');
      expect(text(z.querySelector('.kosten'))).toContain('Gekündigt, wieder ab 01.01.2027');
      expect(text(z.querySelector('.kuendigung app-chip'))).toBe('Wieder ab 01.01.2027');
      expect(z.querySelector('.kuendigung app-chip')!.getAttribute('data-ton')).toBe('neutral');
      expect(text(z.querySelector('.zusatz'))).toBe('Gekündigt, wird wieder aufgenommen');
      expect(z.classList).toContain('beendet');
      expect(zeile('musik').classList).not.toContain('beendet');
    });

    it('„Wieder aufnehmen“ im Kontextmenü nur, wenn das Backend es anbietet', async () => {
      const { zeile, stabil, url, dialog } = await seite('/vertraege');
      const menue = async (id: string) => {
        zeile(id).querySelector<HTMLButtonElement>('.mehr')!.click();
        await stabil();
        return zeile(id).querySelector('[role="menu"]')!;
      };
      expect(schaltflaeche(await menue('musik'), 'Wieder aufnehmen')).toBeUndefined();
      zeile('musik').querySelector<HTMLButtonElement>('.mehr')!.click();
      await stabil();

      schaltflaeche(await menue('stream'), 'Wieder aufnehmen')!.click();
      await stabil();
      expect(url()).toBe('/vertraege/stream/wiederaufnehmen');
      expect(dialog()?.open).toBe(true);
    });
  });

  describe('Details', () => {
    it('Leiste „Beendet am …“ bzw. „Gekündigt zum …“ mit „Wieder aufnehmen“', async () => {
      const { panel, stabil, url } = await seite('/vertraege/stream');
      expect(text(panel()!.querySelector('app-wiederaufnahme-leiste'))).toBe(
        'Beendet am 31.05.2026. Wieder aufnehmen',
      );
      schaltflaeche(panel()!, 'Wieder aufnehmen')!.click();
      await stabil();
      expect(url()).toBe('/vertraege/stream/wiederaufnehmen');

      await TestBed.inject(Router).navigateByUrl('/vertraege/gek');
      await stabil();
      expect(text(panel()!.querySelector('app-wiederaufnahme-leiste span'))).toBe(
        'Gekündigt zum 31.01.2027.',
      );
    });

    it('ohne Angebot des Backends keine Leiste', async () => {
      const { panel } = await seite('/vertraege/musik');
      expect(panel()!.querySelector('app-wiederaufnahme-leiste')).toBeNull();
    });

    it('Kachel „Laufzeit“: „Wieder seit“ nach einer Wiederaufnahme, „Ab“ solange unterbrochen', async () => {
      const { panel, stabil } = await seite('/vertraege/musik');
      const laufzeit = () =>
        text(
          [...panel()!.querySelectorAll('.kachel')]
            .find((k) => text(k.querySelector('.kachel-titel')) === 'Laufzeit')!
            .querySelector('.kachel-wert'),
        );
      expect(laufzeit()).toBe('Wieder seit 01.09.2025');
      await TestBed.inject(Router).navigateByUrl('/vertraege/pause');
      await stabil();
      expect(laufzeit()).toBe('Ab 01.01.2027');
    });

    it('Tab Laufzeit: Unterbrechungen mit Zeitraum, Art und Info, ohne Entfernen', async () => {
      const { panel, stabil } = await seite('/vertraege/musik?tab=laufzeit');
      const abschnitt = panel()!.querySelector('app-vertrag-unterbrechungen')!;
      expect(text(abschnitt.querySelector('h3'))).toBe('Unterbrechungen');
      expect(text(abschnitt.querySelector('.zeitraum'))).toBe('01.06.2025 – 31.08.2025');
      expect(text(abschnitt.querySelector('.art'))).toBe('Gekündigt, danach wieder aufgenommen');
      expect(abschnitt.querySelector('.entfernen')).toBeNull();
      abschnitt.querySelector<HTMLButtonElement>('[aria-label="Info zu Unterbrechungen"]')!.click();
      await stabil();
      expect([...abschnitt.querySelectorAll('.blase li')].map((li) => li.textContent)).toEqual([
        'In einer Unterbrechung wird nichts abgebucht.',
        'Preise und Erhöhungen gelten nach Kalender weiter.',
      ]);
    });

    it('Status „Unterbrochen“', async () => {
      const { panel } = await seite('/vertraege/pause?tab=laufzeit');
      const status = [...panel()!.querySelectorAll('dl > div')].find(
        (d) => text(d.querySelector('dt')) === 'Status',
      );
      expect(text(status?.querySelector('dd'))).toBe('Unterbrochen');
    });

    it('Diagramm: Unterbrechung als Fläche, Legende „Unterbrochen, nichts gezahlt“', async () => {
      const { panel } = await seite('/vertraege/musik?tab=preise');
      const diagramm = panel()!.querySelector('app-vertrag-preisverlauf')!;
      expect(diagramm.querySelectorAll('.pause')).toHaveLength(1);
      expect(text(diagramm.querySelector('figcaption'))).toContain('Unterbrochen, nichts gezahlt');
    });
  });

  describe('Dialog', () => {
    it('belegt vor: Vorschlag, bisherige Verlängerung und Frist, Betrag als Platzhalter', async () => {
      const { dialog, feld } = await seite('/vertraege/stream/wiederaufnehmen');
      expect(dialog()?.open).toBe(true);
      expect(text(dialog()!.querySelector('h2'))).toBe('„Streamingdienst“ wieder aufnehmen');
      expect(text(dialog()!.querySelector('#wieder-text'))).toBe(
        'Beendet am 31.05.2026. Bis zur Wiederaufnahme gilt er als unterbrochen, ohne Abbuchungen.',
      );
      expect(feld('datum')!.value).toBe('2026-11-24');
      expect(text(dialog()!.querySelector('#wieder-datum-hinweis'))).toBe(
        'Frühestens am 01.06.2026.',
      );
      expect(feld<HTMLSelectElement>('verlaengerung')!.value).toBe('ZAHLUNGSINTERVALL');
      expect(feld<HTMLSelectElement>('kuendigungsfristMonate')!.value).toBe('0');
      expect(feld('laufzeitende')!.value).toBe('');
      expect(feld('betrag')!.value).toBe('');
      expect(feld('betrag')!.placeholder).toBe('13,99');
      expect(text(dialog()!.querySelector('label[for="wieder-betrag"]'))).toBe(
        'Neuer Betrag (optional)',
      );
      expect(text(feld('betrag')!.parentElement!.querySelector('.einheit'))).toBe('€');
      expect(document.activeElement).toBe(feld('datum'));
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('ohne Verlängerung („KEINE“) bleibt sie leer', async () => {
      auflisten.mockReturnValue(
        of([{ ...STREAMING, verlaengerung: 'KEINE', laufzeitende: '2026-05-31' }]),
      );
      const { feld } = await seite('/vertraege/stream/wiederaufnehmen');
      expect(feld<HTMLSelectElement>('verlaengerung')!.value).toBe('');
    });

    it('nicht kündbar: ohne „Laufzeit ab dann“, schickt keine Laufzeit', async () => {
      wiederaufnehmen.mockReturnValue(of(RUNDFUNK));
      const { dialog, absenden } = await seite('/vertraege/rundfunk/wiederaufnehmen');
      const legenden = [...dialog()!.querySelectorAll('legend')].map(text);
      expect(legenden).toEqual(['Preis']);
      await absenden();
      expect(wiederaufnehmen).toHaveBeenCalledWith('rundfunk', {
        version: 2,
        datum: '2026-11-24',
        laufzeitende: null,
        verlaengerung: null,
        kuendigungsfristMonate: null,
        betrag: null,
      });
    });

    it('Feldregeln: Fehler am Feld, Box, Fokus aufs erste, keine Anfrage', async () => {
      const { setzen, absenden, fehlerText, feld, dialog } = await seite(
        '/vertraege/stream/wiederaufnehmen',
      );
      await setzen('datum', '');
      await setzen('verlaengerung', '');
      await setzen('betrag', '12.99');
      await absenden();
      expect(wiederaufnehmen).not.toHaveBeenCalled();
      expect(fehlerText('datum')).toBe('Bitte gib das Datum der Wiederaufnahme ein.');
      // Pflicht nur bei kündbaren Verträgen: eine Regel über mehrere Felder, die nur das Backend prüft.
      expect(fehlerText('verlaengerung')).toBeUndefined();
      expect(fehlerText('betrag')).toBe('Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.');
      const box = () => dialog()?.querySelector('[data-fehlerbox]')?.textContent?.trim();
      expect(box()).toBe('Bitte prüfe die markierten Felder.');
      expect(document.activeElement).toBe(feld('datum'));

      await setzen('datum', '2026-12-01');
      expect(fehlerText('datum')).toBeUndefined();
      expect(fehlerText('betrag')).toBeDefined();
      await setzen('betrag', '12,99');
      expect(box()).toBeUndefined();
    });

    it('prüft ein geändertes Feld beim Verlassen, ohne Box', async () => {
      const { setzen, fehlerText, feld, dialog, stabil } = await seite(
        '/vertraege/stream/wiederaufnehmen',
      );
      await setzen('kuendigungsfristMonate', '');
      await setzen('betrag', 'abc');
      feld('betrag')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await stabil();

      expect(fehlerText('betrag')).toBe('Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.');
      expect(fehlerText('kuendigungsfristMonate')).toBeUndefined();
      expect(dialog()?.querySelector('[data-fehlerbox]')).toBeNull();
    });

    it('meldet jede Änderung neu, auch nach den Ausgangswerten und einem „keine Eingaben“ von außen', async () => {
      const { setzen } = await seite('/vertraege/stream/wiederaufnehmen');
      const eingaben = TestBed.inject(UngespeicherteEingaben);
      await setzen('betrag', '15,99');
      expect(eingaben.vorhanden()).toBe(true);
      await setzen('betrag', '');
      expect(eingaben.vorhanden()).toBe(false);
      await setzen('betrag', '15,99');
      expect(eingaben.vorhanden()).toBe(true);
      eingaben.melden(false);
      await setzen('betrag', '16,99');
      expect(eingaben.vorhanden()).toBe(true);
    });

    it('200: schickt die Werte, schließt, lädt neu und meldet es', async () => {
      wiederaufnehmen.mockReturnValue(of(STREAMING));
      const { setzen, absenden, url, dialog } = await seite('/vertraege/stream/wiederaufnehmen');
      await setzen('laufzeitende', '2027-11-30');
      await setzen('kuendigungsfristMonate', '1');
      await setzen('betrag', '15,99');
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
      await absenden();

      expect(wiederaufnehmen).toHaveBeenCalledWith('stream', {
        version: 2,
        datum: '2026-11-24',
        laufzeitende: '2027-11-30',
        verlaengerung: 'ZAHLUNGSINTERVALL',
        kuendigungsfristMonate: 1,
        betrag: '15.99',
      });
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
      expect(url()).toBe('/vertraege/stream');
      expect(dialog()).toBeNull();
      expect(auflisten).toHaveBeenCalledTimes(2);
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.vertrag.wiederAufgenommen',
          parameter: { name: 'Streamingdienst', datum: { typ: 'datum', wert: '2026-11-24' } },
        },
      });
    });

    it('400: Fehler nach Regel am Feld, Fokus aufs erste', async () => {
      wiederaufnehmen.mockReturnValue(
        fehler(400, 'VALIDIERUNG', [
          { feld: 'datum', code: 'NachVertragsende', parameter: { vertragsende: '2026-05-31' } },
          { feld: 'verlaengerung', code: 'LaufzeitendeBeiEnde', parameter: {} },
          { feld: 'betrag', code: 'GueltigAbEindeutig', parameter: {} },
        ]),
      );
      const { absenden, fehlerText, feld, url } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      expect(url()).toBe('/vertraege/stream/wiederaufnehmen');
      expect(fehlerText('datum')).toBe('Das Datum muss nach dem Vertragsende (31.05.2026) liegen.');
      expect(fehlerText('verlaengerung')).toBe(
        'Ohne Laufzeitende kann der Vertrag nicht zum Laufzeitende enden.',
      );
      expect(fehlerText('betrag')).toBe(
        'Für dieses Datum gibt es schon einen Preis. Trag die Änderung im Tab Preisverlauf ein.',
      );
      expect(document.activeElement).toBe(feld('datum'));
    });

    it('500: Fehler-Toast, der Dialog bleibt offen', async () => {
      wiederaufnehmen.mockReturnValue(fehler(500, 'INTERNER_FEHLER'));
      const { absenden, dialog, url } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      expect(url()).toBe('/vertraege/stream/wiederaufnehmen');
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.vertrag.wiederAufnehmenFehler' },
        text: { schluessel: 'gemeinsam.fehler.erneut.unerwartet' },
      });
      expect(dialog()!.querySelector('app-hinweis-box')).toBeNull();
    });

    it('409 KONFLIKT: schließt, lädt neu, Info wie beim Bearbeiten', async () => {
      wiederaufnehmen.mockReturnValue(fehler(409, 'KONFLIKT'));
      const { absenden, url } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      expect(url()).toBe('/vertraege/stream');
      expect(auflisten).toHaveBeenCalledTimes(2);
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.vertrag.konfliktBearbeiten' },
      });
    });

    it('409 WIEDERAUFNAHME_NICHT_MOEGLICH: schließt, lädt neu, Fehler-Toast', async () => {
      wiederaufnehmen.mockReturnValue(fehler(409, 'WIEDERAUFNAHME_NICHT_MOEGLICH'));
      const { absenden, url } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      expect(url()).toBe('/vertraege/stream');
      expect(auflisten).toHaveBeenCalledTimes(2);
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.vertrag.nichtWiederAufnehmbar' },
      });
    });

    it('ein Link auf einen laufenden Vertrag schließt mit demselben Fehler-Toast', async () => {
      const { url } = await seite('/vertraege/musik/wiederaufnehmen');
      expect(url()).toBe('/vertraege/musik');
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.vertrag.nichtWiederAufnehmbar' },
      });
    });

    it('Esc und ein Klick daneben schließen über die Route', async () => {
      const { dialog, stabil, url } = await seite('/vertraege/stream/wiederaufnehmen');
      const esc = new Event('cancel', { cancelable: true });
      dialog()!.dispatchEvent(esc);
      expect(esc.defaultPrevented).toBe(true);
      await stabil();
      expect(url()).toBe('/vertraege/stream');

      await TestBed.inject(Router).navigateByUrl('/vertraege/stream/wiederaufnehmen');
      await stabil();
      dialog()!.click();
      await stabil();
      expect(url()).toBe('/vertraege/stream');
    });

    it('mit Eingaben fragt Esc nach, „Weiter bearbeiten“ behält sie', async () => {
      const { dialog, setzen, stabil, url, feld } = await seite(
        '/vertraege/stream/wiederaufnehmen',
      );
      const fragen = TestBed.inject(UngespeicherteEingaben);
      await setzen('betrag', '15,99');
      dialog()!.dispatchEvent(new Event('cancel', { cancelable: true }));
      await naechsteRunde();
      expect(fragen.frageOffen()).toBe(true);
      fragen.antworten(false);
      await stabil();
      expect(url()).toBe('/vertraege/stream/wiederaufnehmen');
      expect(feld('betrag')!.value).toBe('15,99');
    });

    it('mit Eingaben fragt die Zurück-Taste nach, „Verwerfen“ schließt', async () => {
      const { setzen, stabil, url } = await seite('/vertraege/stream');
      await TestBed.inject(Router).navigateByUrl('/vertraege/stream/wiederaufnehmen');
      await stabil();
      const fragen = TestBed.inject(UngespeicherteEingaben);
      await setzen('betrag', '15,99');
      TestBed.inject(Location).back();
      await naechsteRunde();
      expect(fragen.frageOffen()).toBe(true);
      fragen.antworten(true);
      await stabil();
      expect(url()).toBe('/vertraege/stream');
    });

    it('solange der Vertrag lädt: „Wird geladen …“, „Sichern“ gesperrt', async () => {
      auflisten.mockReturnValue(NEVER);
      const { dialog } = await seite('/vertraege/stream/wiederaufnehmen', false);
      expect(dialog()?.open).toBe(true);
      expect(text(dialog()!.querySelector('[role="status"]'))).toBe('Wird geladen …');
      expect(dialog()!.getAttribute('aria-describedby')).toBeNull();
      expect(text(dialog()!.querySelector('h2'))).toBe('„“ wieder aufnehmen');
      expect(schaltflaeche(dialog()!, 'Sichern')!.disabled).toBe(true);
    });

    it('Ladefehler: Hinweis mit „Erneut versuchen“, das lädt neu', async () => {
      auflisten.mockReturnValueOnce(fehler(500, 'INTERNER_FEHLER'));
      const { dialog, stabil, feld } = await seite('/vertraege/stream/wiederaufnehmen');
      const box = dialog()!.querySelector('app-hinweis-box')!;
      expect(text(box)).toContain('Der Vertrag konnte nicht geladen werden.');

      schaltflaeche(box, 'Erneut versuchen')!.click();
      await stabil();
      expect(auflisten).toHaveBeenCalledTimes(2);
      expect(feld('datum')!.value).toBe('2026-11-24');
    });

    it('„Abbrechen“ in der Leiste und unter dem Formular schließen über die Route', async () => {
      const { dialog, stabil, url } = await seite('/vertraege/stream/wiederaufnehmen');
      schaltflaeche(dialog()!.querySelector('.leiste')!, 'Abbrechen')!.click();
      await stabil();
      expect(url()).toBe('/vertraege/stream');

      await TestBed.inject(Router).navigateByUrl('/vertraege/stream/wiederaufnehmen');
      await stabil();
      schaltflaeche(dialog()!.querySelector('.aktionen')!, 'Abbrechen')!.click();
      await stabil();
      expect(url()).toBe('/vertraege/stream');
    });

    it('schließt der Browser den Dialog selbst, öffnet er wieder und schließt über die Route', async () => {
      const { dialog, stabil, url } = await seite('/vertraege/stream/wiederaufnehmen');
      const element = dialog()!;
      element.open = false;
      element.dispatchEvent(new Event('close'));
      expect(element.open).toBe(true);
      await stabil();
      expect(url()).toBe('/vertraege/stream');
    });

    it('sendet nicht doppelt, solange gespeichert wird', async () => {
      wiederaufnehmen.mockReturnValue(NEVER);
      const { absenden, dialog } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      await absenden();
      expect(wiederaufnehmen).toHaveBeenCalledOnce();
      expect(text(dialog()!.querySelector('.aktionen button[type="submit"]'))).toBe(
        'Wird gespeichert …',
      );
    });

    it('Verlassen eines Knopfs prüft kein Feld', async () => {
      const { dialog, stabil, setzen, fehlerText } = await seite(
        '/vertraege/stream/wiederaufnehmen',
      );
      await setzen('betrag', 'abc');
      schaltflaeche(dialog()!.querySelector('.aktionen')!, 'Abbrechen')!.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true }),
      );
      await stabil();
      expect(fehlerText('betrag')).toBeUndefined();
    });

    it('400 an Laufzeitende und Frist: Fehler an den Feldern', async () => {
      wiederaufnehmen.mockReturnValue(
        fehler(400, 'VALIDIERUNG', [
          { feld: 'laufzeitende', code: 'LaufzeitendeNachBeginn', parameter: {} },
          { feld: 'kuendigungsfristMonate', code: 'Max', parameter: { value: 24 } },
        ]),
      );
      const { absenden, fehlerText, feld } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      expect(fehlerText('laufzeitende')).toBe('Das Laufzeitende liegt vor der Wiederaufnahme.');
      expect(fehlerText('kuendigungsfristMonate')).toBe('Höchstens 24 Monate.');
      expect(document.activeElement).toBe(feld('laufzeitende'));
    });

    it('404: schließt zur Liste, lädt neu und meldet es als Info', async () => {
      wiederaufnehmen.mockReturnValue(fehler(404, 'NICHT_GEFUNDEN'));
      const { absenden, url } = await seite('/vertraege/stream/wiederaufnehmen');
      await absenden();
      expect(url()).toBe('/vertraege');
      expect(auflisten).toHaveBeenCalledTimes(2);
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.vertrag.nichtGefunden' },
      });
      expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
    });

    it('gibt den Fokus beim Schließen zurück, nicht an ein inzwischen entferntes Element', async () => {
      const { stabil, url } = await seite('/vertraege/stream');
      const router = TestBed.inject(Router);
      const vorher = document.createElement('button');
      document.body.appendChild(vorher);
      vorher.focus();
      await router.navigateByUrl('/vertraege/stream/wiederaufnehmen');
      await stabil();
      await router.navigateByUrl('/vertraege/stream');
      await stabil();
      expect(document.activeElement).toBe(vorher);

      vorher.focus();
      await router.navigateByUrl('/vertraege/stream/wiederaufnehmen');
      await stabil();
      vorher.remove();
      await router.navigateByUrl('/vertraege/stream');
      await stabil();
      expect(url()).toBe('/vertraege/stream');
      expect(document.activeElement).not.toBe(vorher);
    });

    it('verliert ein Symbol den Fokus, prüft das kein Feld', async () => {
      const { dialog, stabil, setzen, fehlerText } = await seite(
        '/vertraege/stream/wiederaufnehmen',
      );
      await setzen('betrag', 'abc');
      dialog()!
        .querySelector('app-wiederaufnahme-felder svg')!
        .dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await stabil();
      expect(fehlerText('betrag')).toBeUndefined();
    });

    it('„Sichern“ in der Leiste gehört zum Formular', async () => {
      const { dialog } = await seite('/vertraege/stream/wiederaufnehmen');
      expect(schaltflaeche(dialog()!, 'Sichern')!.getAttribute('form')).toBe(
        dialog()!.querySelector('form')!.id,
      );
    });
  });
});
