import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { KontoimportVorschauAntwort } from '../../../../core/api/api';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { KONTO_DETAILS } from '../../konto-formular/konto-testdaten';
import { ImportVorschau } from './import-vorschau';
import { KontoimportService } from '../kontoimport.service';
import {
  DUBLETTEN,
  FRAGE,
  VERGLEICH,
  VORSCHAU,
  VORSCHAU_DUBLETTEN,
  VORSCHAU_KLEIN,
  VORSCHAU_NICHTS_NEU,
  VORSCHAU_NUR_ERGAENZEN,
  VORSCHAU_UNLESBAR,
} from './vorschau-testdaten';

const melden = vi.fn();
beforeEach(() => melden.mockClear());
afterEach(() => vi.useRealTimers());

const KONTO = { ...KONTO_DETAILS, id: 'giro', name: 'Haushaltskonto' };

const problem = (status: number, code: string, felder?: unknown[]) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, felder } }));

const UEBERNOMMEN = {
  id: 'i1',
  bankkontoId: 'giro',
  buchungen: 1210,
  ausgelassen: 2,
  nurDubletten: 0,
  vervollstaendigteBuchungen: 0,
};

async function erstellen({
  vorschauen = [VORSCHAU],
  importe = {},
  ausUebersicht = false,
}: {
  /** Antworten der Abrufe nacheinander, die letzte wiederholt. */
  vorschauen?: (KontoimportVorschauAntwort | (() => Observable<KontoimportVorschauAntwort>))[];
  importe?: Partial<Record<keyof KontoimportService, (...a: never[]) => Observable<unknown>>>;
  ausUebersicht?: boolean;
} = {}) {
  vi.useFakeTimers();
  let n = 0;
  const standard = {
    vorschau: vi.fn(() => {
      const v = vorschauen[Math.min(n++, vorschauen.length - 1)];
      return typeof v === 'function' ? v() : of(v);
    }),
    entscheidungenSpeichern: vi.fn<(id: string, e: unknown) => Observable<unknown>>(() =>
      of(VORSCHAU_KLEIN),
    ),
    uebernehmen: vi.fn<(id: string, a: unknown) => Observable<unknown>>(() => of(UEBERNOMMEN)),
    dubletten: vi.fn((id: string, dateiId: string) => of(DUBLETTEN[dateiId])),
  };
  const service = { ...standard, ...importe } as typeof standard;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: KontoimportService, useValue: service },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ImportVorschau);
  fixture.componentRef.setInput('id', 'i1');
  fixture.componentRef.setInput('konto', KONTO);
  fixture.componentRef.setInput('ausUebersicht', ausUebersicht);
  const bereit = vi.fn();
  const veraendert = vi.fn();
  fixture.componentInstance.bereit.subscribe(bereit);
  fixture.componentInstance.veraendert.subscribe(veraendert);
  const stabil = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  };
  await stabil();
  const el: HTMLElement = fixture.nativeElement;
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const alle = (selektor: string) => [...el.querySelectorAll(selektor)].map((e) => text(e));
  const knopf = (name: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('.fuss button')].find((b) => text(b) === name)!;
  const eingeben = async (wert: string) => {
    const feld = el.querySelector<HTMLInputElement>('#kontostand-betrag')!;
    feld.value = wert;
    feld.dispatchEvent(new Event('input'));
    feld.dispatchEvent(new Event('blur'));
    await stabil();
  };
  return {
    fixture,
    el,
    text,
    alle,
    knopf,
    eingeben,
    stabil,
    service,
    navigieren,
    bereit,
    veraendert,
  };
}

describe('ImportVorschau', () => {
  it('zeigt Überblick, ausgelassene Dateien, Ergänztes und die Jahre (PR-1, PR-2, PR-6)', async () => {
    const { el, text, alle, knopf, bereit } = await erstellen();
    expect(bereit).toHaveBeenLastCalledWith(true);
    expect(text(el.querySelector('.konto'))).toBe('Haushaltskonto · ING · 48 von 50 Dateien');
    expect(alle('.kennzahl > span').map((s) => s.trim())).toEqual([
      'Neue Buchungen',
      'Schon vorhanden',
      'Zeitraum',
      'Kontostand danach',
    ]);
    expect(alle('.kennzahl b')).toEqual(['1.210', '3', '11/2022 – 12/2026', '2.480,50 €']);
    expect(alle('.liste h2')).toEqual([
      '2 Dateien werden ausgelassen',
      '2 Dubletten',
      '1 Buchung steht nicht im Auszug',
      'Automatisch ergänzt',
      'Gelesene Dateien',
    ]);
    expect(el.querySelector('app-kontostand-frage')).toBeNull();
    // Zwei Jahre: zugeklappt, bis man eines öffnet.
    const jahre = [...el.querySelectorAll<HTMLButtonElement>('.jahr-knopf')];
    expect(jahre.map((j) => j.getAttribute('aria-expanded'))).toEqual(['false', 'false']);
    expect(text(jahre[0])).toBe('2026 12 Dateien 317 Buchungen');
    jahre[1].click();
    TestBed.tick();
    expect(alle('.dateien li')).toEqual(['Kontoauszug_2024-08.pdf mit Passwort']);
    expect(knopf('1.210 Buchungen importieren')).toBeTruthy();
    expect(text(el.querySelector('.leiste h1'))).toBe('Import prüfen');
  });

  it('führt mit „Zurück“ zu Schritt 1 mit den Dateien; das Konto nur, wenn es von dort kam (PR-8)', async () => {
    const { el } = await erstellen();
    const href = () => el.querySelector('.fuss a')!.getAttribute('href');
    expect(href()).toBe('/finanzen/importieren?import=i1&konto=giro');
    TestBed.resetTestingModule();
    const ausUebersicht = await erstellen({ ausUebersicht: true });
    expect(ausUebersicht.el.querySelector('.fuss a')!.getAttribute('href')).toBe(
      '/finanzen/importieren?import=i1',
    );
  });

  it('meldet „Abbrechen“ der Seite, die nachfragt (PR-9)', async () => {
    const { fixture, knopf } = await erstellen();
    const abbrechen = vi.fn();
    fixture.componentInstance.abbrechen.subscribe(abbrechen);
    knopf('Abbrechen').click();
    expect(abbrechen).toHaveBeenCalled();
  });

  it('importiert mit Buchungsstand und Entscheidungen, danach das Konto mit Toast (PR-7)', async () => {
    const { knopf, stabil, service, navigieren } = await erstellen();
    knopf('1.210 Buchungen importieren').click();
    await stabil();
    expect(service.uebernehmen).toHaveBeenCalledWith('i1', {
      buchungsstand: 4,
      kontostandAntwort: null,
      kontostandBetrag: null,
      dateien: [{ dateiId: 'd9', auswahl: 'ZUSAMMENFUEHREN', einzeln: [] }],
      nichtGefunden: [{ buchungId: 'b7', auswahl: 'BEHALTEN' }],
    });
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'finanzen.import.pruefen.meldung.importiert',
        parameter: { anzahl: 1210, zahl: { typ: 'anzahl', wert: 1210 } },
      },
      text: {
        schluessel: 'finanzen.import.pruefen.meldung.ausgelassen',
        parameter: { anzahl: 2, zahl: { typ: 'anzahl', wert: 2 } },
      },
      dauerhaft: true,
    });
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'giro'], { replaceUrl: true });
  });

  it('fragt nach dem Kontostand und schickt die Antwort verzögert (KS-3)', async () => {
    const { el, text, alle, knopf, eingeben, stabil, service } = await erstellen({
      vorschauen: [VORSCHAU_KLEIN],
    });
    expect(text(el.querySelector('app-kontostand-frage h2'))).toBe(
      'Wie viel Geld war auf dem Konto?',
    );
    expect(alle('.kennzahl b')[3]).toBe('Noch offen');
    expect(text(el.querySelector('label[for="kontostand-betrag"]'))).toBe(
      'Kontostand am 18.12.2026 *',
    );
    // Ohne Betrag kein Import: Fehler am Feld, der Fokus geht hin.
    knopf('6 Buchungen importieren').click();
    await stabil();
    expect(service.uebernehmen).not.toHaveBeenCalled();
    expect(text(el.querySelector('#kontostand-betrag-fehler'))).toBe(
      'Bitte gib den Kontostand ein, z. B. 1.250,00.',
    );
    expect(document.activeElement?.id).toBe('kontostand-betrag');

    service.entscheidungenSpeichern.mockReturnValue(
      of({ ...VORSCHAU_KLEIN, kontostandDanach: '1528.62' }),
    );
    await eingeben('1.528,62');
    expect(el.querySelector('#kontostand-betrag-fehler')).toBeNull();
    expect(service.entscheidungenSpeichern).not.toHaveBeenCalled();
    await stabil(500);
    expect(service.entscheidungenSpeichern).toHaveBeenCalledTimes(1);
    expect(service.entscheidungenSpeichern).toHaveBeenCalledWith('i1', {
      kontostandAntwort: null,
      kontostandBetrag: '1528.62',
      dateien: [],
      nichtGefunden: [],
    });
    expect(alle('.kennzahl b')[3]).toBe('1.528,62 €');
  });

  it('schickt einen Betrag, der sich nicht lesen lässt, nicht und zeigt den Fehler beim Import', async () => {
    const { el, text, knopf, eingeben, stabil, service } = await erstellen({
      vorschauen: [VORSCHAU_KLEIN],
    });
    await eingeben('abc');
    await stabil(500);
    expect(service.entscheidungenSpeichern).not.toHaveBeenCalled();
    expect(text(el.querySelector('#kontostand-betrag-fehler'))).toBe(
      'Bitte gib einen gültigen Betrag ein, z. B. 1.234,50.',
    );
    knopf('6 Buchungen importieren').click();
    await stabil();
    expect(service.uebernehmen).not.toHaveBeenCalled();
  });

  it('vergleicht den Kontostand: Pflicht ohne Vorwahl, „Nein“ verlangt den Betrag (KS-13)', async () => {
    const vorschau = { ...VORSCHAU_KLEIN, kontostand: VERGLEICH };
    const { el, text, knopf, eingeben, stabil, service } = await erstellen({
      vorschauen: [vorschau],
      importe: { entscheidungenSpeichern: vi.fn(() => of(vorschau)) },
    });
    expect(text(el.querySelector('app-kontostand-frage h2'))).toBe(
      'Waren am 18.12.2026 1.528,62 € auf dem Konto?',
    );
    expect(text(el.querySelector('app-chip'))).toBe('Daten vom 01.10.2026 bis 30.11.2026 fehlen');
    const [ja, nein] = el.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(ja.checked || nein.checked).toBe(false);
    expect(el.querySelector('#kontostand-betrag')).toBeNull();

    knopf('6 Buchungen importieren').click();
    await stabil();
    expect(text(el.querySelector('#kontostand-wahl-fehler'))).toBe('Bitte wähle eine Antwort.');
    expect(document.activeElement).toBe(ja);

    nein.click();
    await stabil();
    expect(document.activeElement?.id).toBe('kontostand-betrag');
    await eingeben('1.500,00');
    await stabil(500);
    expect(service.entscheidungenSpeichern).toHaveBeenLastCalledWith(
      'i1',
      expect.objectContaining({ kontostandAntwort: 'NEIN', kontostandBetrag: '1500' }),
    );
    ja.click();
    await stabil(500);
    expect(el.querySelector('#kontostand-betrag')).toBeNull();
    expect(service.entscheidungenSpeichern).toHaveBeenLastCalledWith(
      'i1',
      expect.objectContaining({ kontostandAntwort: 'JA', kontostandBetrag: null }),
    );
  });

  it('wählt beim Vergleich ohne Pflicht „Ja“ vor, sendet es aber nicht als Antwort', async () => {
    const { el, knopf, stabil, service } = await erstellen({
      vorschauen: [
        {
          ...VORSCHAU_KLEIN,
          kontostand: { ...VERGLEICH, antwortPflicht: false, fehltVon: null, fehltBis: null },
        },
      ],
    });
    expect(el.querySelector<HTMLInputElement>('input[value="JA"]')!.checked).toBe(true);
    expect(el.querySelector('app-chip')).toBeNull();
    knopf('6 Buchungen importieren').click();
    await stabil();
    expect(service.uebernehmen).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ kontostandAntwort: null, kontostandBetrag: null }),
    );
  });

  it('zeigt gespeicherte Antworten wieder', async () => {
    const { el } = await erstellen({
      vorschauen: [
        { ...VORSCHAU_KLEIN, kontostand: { ...FRAGE, betrag: '1528.62', beantwortet: true } },
      ],
    });
    expect(el.querySelector<HTMLInputElement>('#kontostand-betrag')!.value).toBe('1.528,62');
  });

  it('schickt eine wartende Antwort noch, wenn man die Seite verlässt', async () => {
    const { fixture, eingeben, service } = await erstellen({ vorschauen: [VORSCHAU_KLEIN] });
    await eingeben('100');
    fixture.destroy();
    expect(service.entscheidungenSpeichern).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ kontostandBetrag: '100' }),
    );
  });

  it('lädt bei veralteter Vorschau neu und sagt es in einer Box (PR-12)', async () => {
    const neu = { ...VORSCHAU, neueBuchungen: 1211, buchungsstand: 5 };
    const { el, text, knopf, stabil, service, navigieren } = await erstellen({
      vorschauen: [VORSCHAU, neu],
      importe: { uebernehmen: vi.fn(() => problem(409, 'VORSCHAU_VERALTET')) },
    });
    knopf('1.210 Buchungen importieren').click();
    await stabil();
    expect(service.vorschau).toHaveBeenCalledTimes(2);
    expect(navigieren).not.toHaveBeenCalled();
    expect(text(el.querySelector('[data-veraltet]'))).toBe(
      'Dein Konto hat sich inzwischen geändert. Wir haben die Vorschau neu berechnet, bitte prüfe sie noch ' +
        'einmal. Importiert wurde noch nichts.',
    );
    expect(document.activeElement).toBe(el.querySelector('[data-veraltet]'));
    expect(knopf('1.211 Buchungen importieren')).toBeTruthy();
  });

  it('meldet einen Serverfehler dauerhaft, die Vorschau bleibt', async () => {
    const { knopf, stabil, navigieren } = await erstellen({
      importe: { uebernehmen: vi.fn(() => problem(0, 'X')) },
    });
    knopf('1.210 Buchungen importieren').click();
    await stabil();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'finanzen.import.pruefen.meldung.fehler' },
      text: { schluessel: 'finanzen.import.pruefen.meldung.nichtErreichbar' },
      dauerhaft: true,
    });
    expect(navigieren).not.toHaveBeenCalled();
    expect(knopf('1.210 Buchungen importieren')).toBeTruthy();
  });

  it('zeigt Feldfehler des Backends am Kontostand', async () => {
    const { el, text, knopf, eingeben, stabil } = await erstellen({
      vorschauen: [VORSCHAU_KLEIN],
      importe: {
        uebernehmen: vi.fn(() =>
          problem(400, 'VALIDIERUNG', [
            { feld: 'kontostandBetrag', code: 'NotNull', parameter: {} },
          ]),
        ),
      },
    });
    await eingeben('100');
    knopf('6 Buchungen importieren').click();
    await stabil();
    expect(text(el.querySelector('#kontostand-betrag-fehler'))).toBe(
      'Bitte gib den Kontostand ein, z. B. 1.250,00.',
    );
    expect(melden).not.toHaveBeenCalled();
  });

  it('meldet „keine neuen Buchungen“ als Info und lädt neu', async () => {
    const { knopf, stabil, service } = await erstellen({
      importe: { uebernehmen: vi.fn(() => problem(409, 'KEINE_NEUEN_BUCHUNGEN')) },
    });
    knopf('1.210 Buchungen importieren').click();
    await stabil();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'finanzen.import.pruefen.meldung.keineNeuen' },
    });
    expect(service.vorschau).toHaveBeenCalledTimes(2);
  });

  it('meldet andere Fehler beim Import mit Toast; ohne Karte auch Feldfehler', async () => {
    for (const fehler of [problem(500, 'INTERNER_FEHLER'), problem(400, 'VALIDIERUNG', [])]) {
      TestBed.resetTestingModule();
      melden.mockClear();
      const { knopf, stabil } = await erstellen({ importe: { uebernehmen: vi.fn(() => fehler) } });
      knopf('1.210 Buchungen importieren').click();
      await stabil();
      expect(melden).toHaveBeenCalledWith(
        expect.objectContaining({
          art: 'fehler',
          titel: { schluessel: 'finanzen.import.pruefen.meldung.fehler' },
        }),
      );
    }
  });

  it('importiert ohne ausgelassene Dateien ohne zweiten Satz und nur einmal', async () => {
    const { knopf, stabil, service } = await erstellen({
      vorschauen: [{ ...VORSCHAU, ausgelassen: [] }],
      importe: {
        uebernehmen: vi.fn(() => of({ ...UEBERNOMMEN, ausgelassen: 0, buchungen: 1 })),
      },
    });
    const k = knopf('1.210 Buchungen importieren');
    k.click();
    k.click();
    await stabil();
    expect(service.uebernehmen).toHaveBeenCalledTimes(1);
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'finanzen.import.pruefen.meldung.importiert',
        parameter: { anzahl: 1, zahl: { typ: 'anzahl', wert: 1 } },
      },
      dauerhaft: true,
    });
  });

  it('folgt dem Import, wenn er beim Import oder Speichern nicht mehr zu prüfen ist', async () => {
    const beimImport = await erstellen({
      importe: { uebernehmen: vi.fn(() => problem(404, 'NICHT_GEFUNDEN')) },
    });
    beimImport.knopf('1.210 Buchungen importieren').click();
    await beimImport.stabil();
    expect(beimImport.veraendert).toHaveBeenCalled();

    TestBed.resetTestingModule();
    const beimSpeichern = await erstellen({
      vorschauen: [VORSCHAU_KLEIN],
      importe: { entscheidungenSpeichern: vi.fn(() => problem(409, 'IMPORT_NICHT_AENDERBAR')) },
    });
    await beimSpeichern.eingeben('100');
    await beimSpeichern.stabil(500);
    expect(beimSpeichern.veraendert).toHaveBeenCalled();
  });

  it('meldet Fehler beim Speichern der Antwort; Feldfehler am Feld', async () => {
    const speichern = vi.fn(() => problem(500, 'INTERNER_FEHLER'));
    const { el, text, eingeben, stabil } = await erstellen({
      vorschauen: [VORSCHAU_KLEIN],
      importe: { entscheidungenSpeichern: speichern },
    });
    await eingeben('100');
    await stabil(500);
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'finanzen.import.pruefen.meldung.speichernFehler' },
      }),
    );
    melden.mockClear();
    speichern.mockReturnValue(
      problem(400, 'VALIDIERUNG', [{ feld: 'kontostandBetrag', code: 'NotNull', parameter: {} }]),
    );
    await eingeben('200');
    await stabil(500);
    expect(melden).not.toHaveBeenCalled();
    expect(text(el.querySelector('#kontostand-betrag-fehler'))).toBe(
      'Bitte gib den Kontostand ein, z. B. 1.250,00.',
    );
  });

  it('zeigt „–“, wenn es keinen Kontostand danach gibt', async () => {
    const { el, alle } = await erstellen({
      vorschauen: [{ ...VORSCHAU, kontostandDanach: null }],
    });
    expect(alle('.kennzahl b')[3]).toBe('–Keine Angabe');
    expect(el.querySelector('.kennzahl b .sr-only')).not.toBeNull();
  });

  it('folgt dem Import, wenn er nicht mehr zu prüfen ist', async () => {
    const { veraendert } = await erstellen({
      vorschauen: [() => problem(409, 'IMPORT_NICHT_AENDERBAR')],
    });
    expect(veraendert).toHaveBeenCalled();
  });

  it('zeigt Dubletten je Datei, offen bis auf ausgelassene (PR-3, PR-4, PR-11)', async () => {
    const { el, text, alle, service } = await erstellen({ vorschauen: [VORSCHAU_DUBLETTEN] });
    const [nov, okt] = el.querySelectorAll('app-dubletten-datei');
    expect(text(el.querySelector('app-vorschau-dubletten h2'))).toBe('11 Dubletten');
    expect(text(nov.querySelector('.text'))).toBe(
      'Kontoauszug_2026-11.pdf 6 von 8 Buchungen schon vorhandenEinzeln gewählt',
    );
    expect(text(okt.querySelector('.text'))).toBe(
      'Kontoauszug_2026-10.pdf 5 von 5 Buchungen schon vorhandenNur Dubletten, bitte prüfen',
    );
    // Einzeln gewählt: Für alle ist nichts gewählt; nur die Datei aus lauter Dubletten lässt sich auslassen.
    const fuerAlle = (d: Element) =>
      [...d.querySelectorAll<HTMLInputElement>(':scope > .zeile input')].map((i) => i.checked);
    expect(fuerAlle(nov)).toEqual([false, false]);
    expect(fuerAlle(okt)).toEqual([true, false, false]);
    expect(text(nov.querySelector('legend'))).toBe('Alle Dubletten aus Kontoauszug_2026-11.pdf');

    // Offen ist nur, was nicht ausgelassen ist; geladen wird erst offen.
    const mehr = [...el.querySelectorAll<HTMLButtonElement>('.mehr')];
    expect(mehr.map((m) => [text(m), m.getAttribute('aria-expanded')])).toEqual([
      ['Buchungen ausblenden', 'true'],
      ['5 Buchungen anzeigen', 'false'],
    ]);
    expect(service.dubletten).toHaveBeenCalledTimes(1);
    expect(service.dubletten).toHaveBeenCalledWith('i1', 'nov');
    const zeilen = nov.querySelectorAll('.einzeln .zeile');
    expect(zeilen).toHaveLength(6);
    expect(text(zeilen[4].querySelector('.text'))).toBe(
      'Supermarkt Musterstadt Im Konto am 11.11.2026 Im Auszug: SUPERMARKT MUSTERSTADT, 11.11.2026',
    );
    expect(text(zeilen[4].querySelector('legend'))).toBe('Supermarkt Musterstadt, -71,25 €');
    const einzeln = (z: Element) =>
      [...z.querySelectorAll<HTMLInputElement>('input')].map((i) => i.checked);
    expect(einzeln(zeilen[0])).toEqual([true, false]);
    expect(einzeln(zeilen[4])).toEqual([false, true]);
    expect(alle('.liste h2')).toContain('Bei 1 Datei fehlen vielleicht Buchungen');
  });

  it('kennzeichnet unsichere Treffer und Buchungen von Hand (PR-4)', async () => {
    const { el, text } = await erstellen();
    const zeilen = el.querySelectorAll('app-dubletten-datei .einzeln .zeile');
    expect(text(zeilen[0].querySelector('.text'))).toBe(
      'Wocheneinkauf Von Hand erfasst am 12.12.2026 Im Auszug: SUPERMARKT MUSTERSTADT, 14.12.2026Unsicher',
    );
    expect(text(zeilen[0].querySelector('.betrag'))).toBe('-86,40 €');
  });

  it('schickt die Wahl für alle sofort; bis zur Antwort lässt sich nicht importieren', async () => {
    const antwort = new Subject<KontoimportVorschauAntwort>();
    const { el, knopf, stabil, service, alle } = await erstellen({
      importe: { entscheidungenSpeichern: vi.fn(() => antwort) },
    });
    const radios = el.querySelectorAll<HTMLInputElement>(
      'app-dubletten-datei > .zeile input[type="radio"]',
    );
    radios[1].click();
    await stabil();
    expect(service.entscheidungenSpeichern).toHaveBeenCalledWith('i1', {
      kontostandAntwort: null,
      kontostandBetrag: null,
      dateien: [{ dateiId: 'd9', auswahl: 'BEIDE_BEHALTEN', einzeln: [] }],
      nichtGefunden: [{ buchungId: 'b7', auswahl: 'BEHALTEN' }],
    });
    // Die Wahl gilt sofort, die Zahlen erst mit der Antwort.
    const einzeln = [...el.querySelectorAll<HTMLInputElement>('.einzeln input')];
    expect(einzeln.map((i) => i.checked)).toEqual([false, true, false, true]);
    const importieren = knopf('1.210 Buchungen importieren');
    expect(importieren.getAttribute('aria-disabled')).toBe('true');
    importieren.click();
    await stabil();
    expect(service.uebernehmen).not.toHaveBeenCalled();

    antwort.next({ ...VORSCHAU, neueBuchungen: 1212, schonVorhanden: 1 });
    await stabil();
    expect(alle('.kennzahl b').slice(0, 2)).toEqual(['1.212', '1']);
    expect(knopf('1.212 Buchungen importieren').getAttribute('aria-disabled')).toBeNull();
    // Die Liste wird dafür nicht neu geladen.
    expect(service.dubletten).toHaveBeenCalledTimes(1);
  });

  it('nimmt mit einer einzelnen Wahl eine ausgelassene Datei wieder auf', async () => {
    const { el, stabil, service } = await erstellen({ vorschauen: [VORSCHAU_NICHTS_NEU] });
    expect(el.querySelector('.fuss .knopf-primaer')).toBeNull();
    el.querySelector<HTMLButtonElement>('.mehr')!.click();
    await stabil();
    expect(service.dubletten).toHaveBeenCalledWith('i1', 'okt');
    const zeile = el.querySelectorAll('.einzeln .zeile')[2];
    const radios = zeile.querySelectorAll<HTMLInputElement>('input');
    expect([...radios].map((r) => r.checked)).toEqual([false, false]);
    radios[1].click();
    await stabil();
    expect(service.entscheidungenSpeichern).toHaveBeenLastCalledWith(
      'i1',
      expect.objectContaining({
        dateien: [
          {
            dateiId: 'okt',
            auswahl: 'ZUSAMMENFUEHREN',
            einzeln: [{ position: 2, auswahl: 'BEIDE_BEHALTEN' }],
          },
        ],
      }),
    );
  });

  it('löscht nicht gefundene Buchungen erst beim Import und erklärt den Kontostand (PR-10)', async () => {
    const { el, text, stabil, service } = await erstellen();
    const karte = el.querySelector('app-vorschau-nicht-gefunden')!;
    expect(text(karte.querySelector('.zeile .text'))).toBe('Weihnachtsbaum Erfasst am 19.12.2026');
    expect(text(karte.querySelector('.zeile .betrag'))).toBe('-39,90 €');
    expect(text(karte.querySelector('.zeile legend'))).toBe('Weihnachtsbaum, -39,90 €');
    expect(text(karte.querySelector('.kopf p'))).toContain('zählt sie im Kontostand mit');
    const info = el.querySelectorAll<HTMLButtonElement>('.kennzahl app-info-knopf button')[1];
    info.click();
    await stabil();
    expect(text(el.querySelectorAll('.kennzahl app-info-knopf')[1])).toContain(
      'Laut Auszug 2.520,40 €. Dazu kommen -39,90 € aus Buchungen von Hand, die nicht im Auszug stehen: Weihnachtsbaum.',
    );

    karte.querySelectorAll<HTMLInputElement>('input')[1].click();
    await stabil();
    expect(service.entscheidungenSpeichern).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ nichtGefunden: [{ buchungId: 'b7', auswahl: 'LOESCHEN' }] }),
    );
  });

  it('setzt die Wahl zurück, wenn sie sich nicht speichern lässt', async () => {
    const antwort = new Subject<KontoimportVorschauAntwort>();
    const { el, stabil } = await erstellen({
      importe: { entscheidungenSpeichern: vi.fn(() => antwort) },
    });
    const radios = el.querySelectorAll<HTMLInputElement>('app-vorschau-nicht-gefunden input');
    radios[1].click();
    await stabil();
    antwort.error(new HttpErrorResponse({ status: 500, error: { code: 'X' } }));
    await stabil();
    expect([...radios].map((r) => r.checked)).toEqual([true, false]);
    expect(melden).toHaveBeenCalled();
  });

  it('lässt eine Wahl nach dem Verlassen weiterlaufen, meldet ihren Fehler aber nicht mehr', async () => {
    const antwort = new Subject<KontoimportVorschauAntwort>();
    const { el, stabil, fixture, veraendert } = await erstellen({
      importe: { entscheidungenSpeichern: vi.fn(() => antwort) },
    });
    el.querySelectorAll<HTMLInputElement>('app-vorschau-nicht-gefunden input')[1].click();
    await stabil();
    // „Zurück“ zu Schritt 1, bevor das Backend antwortet: Die Anfrage bleibt bestellt.
    fixture.destroy();
    expect(antwort.observed).toBe(true);

    antwort.error(new HttpErrorResponse({ status: 500, error: { code: 'X' } }));
    expect(melden).not.toHaveBeenCalled();
    expect(veraendert).not.toHaveBeenCalled();
  });

  it('meldet nach dem Verlassen auch einen inzwischen fortgegangenen Import nicht mehr', async () => {
    const antwort = new Subject<KontoimportVorschauAntwort>();
    const { el, stabil, fixture, veraendert } = await erstellen({
      importe: { entscheidungenSpeichern: vi.fn(() => antwort) },
    });
    el.querySelectorAll<HTMLInputElement>('app-vorschau-nicht-gefunden input')[1].click();
    await stabil();
    fixture.destroy();
    // Ohne Sperre ginge veraendert an die zerstörte Komponente; Angular warnt dann mit NG0953.
    const warnen = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    antwort.error(new HttpErrorResponse({ status: 404, error: { code: 'NICHT_GEFUNDEN' } }));
    expect(warnen).not.toHaveBeenCalled();
    warnen.mockRestore();
    expect(veraendert).not.toHaveBeenCalled();
    expect(melden).not.toHaveBeenCalled();
  });

  it('sagt, wenn nichts neu ist, und bietet keinen Import an', async () => {
    const { el, text, alle } = await erstellen({
      vorschauen: [{ ...VORSCHAU, neueBuchungen: 0 }],
    });
    expect(text(el.querySelector('app-hinweis-box'))).toBe(
      'Keine neuen Buchungen. Alles aus deinen Dateien ist schon im Konto.',
    );
    expect(alle('.fuss button, .fuss a')).toEqual(['Abbrechen', 'Zurück']);
  });

  it('bietet ohne neue Buchungen an, vorhandene zu ergänzen, und meldet es danach (#411)', async () => {
    const { el, text, alle, knopf, stabil, service, navigieren } = await erstellen({
      vorschauen: [VORSCHAU_NUR_ERGAENZEN],
      importe: {
        uebernehmen: vi.fn(() =>
          of({
            ...UEBERNOMMEN,
            id: null,
            buchungen: 0,
            ausgelassen: 0,
            vervollstaendigteBuchungen: 5,
          }),
        ),
      },
    });
    expect(text(el.querySelector('app-hinweis-box'))).toBe(
      'Diese Buchungen sind schon da. Wir ergänzen Angaben wie Buchungstext und Mandat.',
    );
    expect(alle('.fuss button, .fuss a')).toEqual(['Abbrechen', 'Zurück', '5 Buchungen ergänzen']);
    expect(text(el.querySelector('.leiste .sichern'))).toBe('Ergänzen');
    knopf('5 Buchungen ergänzen').click();
    await stabil();
    expect(service.uebernehmen).toHaveBeenCalledOnce();
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'finanzen.import.pruefen.meldung.ergaenzt',
        parameter: { anzahl: 5, zahl: { typ: 'anzahl', wert: 5 } },
      },
      dauerhaft: true,
    });
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'giro'], { replaceUrl: true });
  });

  it('nennt ergänzte Buchungen neben neuen im Überblick und im Toast (#411)', async () => {
    const { el, text, knopf, stabil } = await erstellen({
      vorschauen: [{ ...VORSCHAU, vervollstaendigteBuchungen: 2 }],
      importe: { uebernehmen: vi.fn(() => of({ ...UEBERNOMMEN, vervollstaendigteBuchungen: 48 })) },
    });
    expect(el.querySelector('app-hinweis-box[art="info"]')).toBeNull();
    el.querySelectorAll<HTMLButtonElement>('.kennzahl app-info-knopf button')[0].click();
    await stabil();
    expect(text(el.querySelectorAll('.kennzahl app-info-knopf')[0])).toContain(
      '2 davon bekommen fehlende Angaben wie Buchungstext und Mandat.',
    );
    knopf('1.210 Buchungen importieren').click();
    await stabil();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        titel: {
          schluessel: 'finanzen.import.pruefen.meldung.importiertErgaenzt',
          parameter: {
            anzahl: 1210,
            zahl: { typ: 'anzahl', wert: 1210 },
            ergaenzt: { typ: 'anzahl', wert: 48 },
          },
        },
      }),
    );
  });

  it('zeigt ohne lesbare Datei die Gründe, aber keinen Import (PR-13)', async () => {
    const { el, text, alle } = await erstellen({ vorschauen: [VORSCHAU_UNLESBAR] });
    expect(text(el.querySelector('app-hinweis-box'))).toBe(
      'Keine deiner Dateien lässt sich importieren.',
    );
    expect(el.querySelector('.kennzahlen')).toBeNull();
    expect(alle('.liste h2')).toEqual(['2 Dateien werden ausgelassen']);
    expect(alle('.fuss button, .fuss a')).toEqual(['Abbrechen', 'Zurück']);
    expect(el.querySelector('.leiste .sichern')).toBeNull();
  });

  it('zeigt einen Ladefehler mit „Erneut versuchen“', async () => {
    const { el, text, stabil, service, bereit } = await erstellen({
      vorschauen: [() => problem(0, 'X'), VORSCHAU],
    });
    expect(bereit).toHaveBeenLastCalledWith(false);
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Deine Vorschau konnte nicht geladen werden.',
    );
    el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await stabil();
    expect(service.vorschau).toHaveBeenCalledTimes(2);
    expect(el.querySelector('.kennzahlen')).not.toBeNull();
    expect(bereit).toHaveBeenLastCalledWith(true);
  });
});
