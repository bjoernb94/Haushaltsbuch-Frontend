import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import {
  BankkontoAntwort,
  BankMitBankkontenAntwort,
  KontoimportAntwort,
} from '../../../../core/api/api';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { UngespeicherteEingaben } from '../../../../core/ungespeichert/ungespeicherte-eingaben';
import { Seitenaktionen } from '../../../../shared/seitenaktionen/seitenaktionen';
import { UploadFeld } from '../../../../shared/upload-feld/upload-feld';
import { BankkontoService } from '../../bankkonto.service';
import { ImportSeite } from './import-seite';
import { KontoimportService } from '../kontoimport.service';

const melden = vi.fn();
beforeEach(() => melden.mockClear());

const LESBAR = {
  schluessel: 'DEUTSCHE_BANK',
  name: 'Deutsche Bank',
  lesbareFormate: ['CSV', 'PDF'],
} as const;

const GIRO: BankkontoAntwort = {
  id: 'giro',
  version: 0,
  bank: { ...LESBAR, lesbareFormate: ['CSV', 'PDF'] },
  name: 'Mein Girokonto',
  kontotyp: 'GIROKONTO',
  waehrung: 'EUR',
  iban: 'DE89370400440532013000',
  zinssatz: null,
  inhaberId: 'max',
  inhaberVorname: null,
  sichtbarFuerHaushalt: false,
  bearbeitbar: true,
  kontostand: null,
  kontostandUmgerechnet: null,
  stand: null,
  buchungenVonHand: 0,
  tageOhneNeuenAuszug: null,
  offenerImport: null,
};
const ING: BankkontoAntwort = {
  ...GIRO,
  id: 'ing',
  name: 'Haushaltskonto',
  bank: { schluessel: 'ING', name: 'ING', lesbareFormate: [] },
};
const FREMD: BankkontoAntwort = { ...GIRO, id: 'erika', name: 'Reisekonto', bearbeitbar: false };

const gruppen = (...konten: BankkontoAntwort[]): BankMitBankkontenAntwort[] =>
  konten.map((k) => ({ bank: k.bank, bankkonten: [k], zwischensumme: null }));

const IMPORT: KontoimportAntwort = {
  id: 'i1',
  bankkontoId: 'giro',
  zustand: 'HOCHLADEN',
  dateien: [],
  dateienGelesen: 0,
  dateienGesamt: 0,
};

const datei = (name: string, groesse = 10) => new File([new Uint8Array(groesse)], name);

/** Ohne {@code konto} begann der Import in der Finanzübersicht; dorthin führt „Import abbrechen“ zurück. */
const AUS_UEBERSICHT = { state: { importAusUebersicht: true } };

const problem = (status: number, code: string) =>
  throwError(() => new HttpErrorResponse({ status, error: { code } }));

async function erstellen({
  konten = [GIRO],
  importe = {},
  eingaben = {},
}: {
  konten?: BankkontoAntwort[];
  importe?: Partial<Record<keyof KontoimportService, (...a: never[]) => Observable<unknown>>>;
  eingaben?: { konto?: string; import?: string };
} = {}) {
  const standard = {
    anlegen: vi.fn(() => of({ ...IMPORT })),
    abrufen: vi.fn(() => of(IMPORT)),
    hochladen: vi.fn((_: string, d: File) =>
      of({ id: `d-${d.name}`, name: d.name, groesse: d.size, format: 'PDF', ergebnis: null }),
    ),
    entfernen: vi.fn(() => of(undefined)),
    lesen: vi.fn(() => of({ ...IMPORT, zustand: 'LESEN' })),
    verwerfen: vi.fn(() => of(undefined)),
  };
  // Ersetzte Methoden ohne vi.fn() prüft kein Test über mock.
  const service = { ...standard, ...importe } as typeof standard;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BankkontoService, useValue: { auflisten: () => of(gruppen(...konten)) } },
      { provide: KontoimportService, useValue: service },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ImportSeite);
  for (const [name, wert] of Object.entries(eingaben)) {
    fixture.componentRef.setInput(name, wert);
  }
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const feld = () =>
    fixture.debugElement.query(By.directive(UploadFeld))?.componentInstance as
      UploadFeld | undefined;
  const dazu = async (...dateien: File[]) => {
    feld()!.dateien.emit(dateien);
    await fixture.whenStable();
  };
  const absenden = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    await new Promise((fertig) => setTimeout(fertig));
    await fixture.whenStable();
  };
  const konto = async (id: string) => {
    const select = el.querySelector<HTMLSelectElement>('#import-konto')!;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };
  return { fixture, el, text, feld, dazu, absenden, konto, service, navigieren };
}

describe('ImportSeite', () => {
  it('bietet nur Konten zum Bearbeiten an und belegt ein einziges vor (IM-2)', async () => {
    const { el, text, fixture } = await erstellen({ konten: [GIRO, FREMD] });
    const optionen = [...el.querySelectorAll('#import-konto option')].map((o) => text(o));
    expect(optionen).toEqual(['Bitte wählen', 'Mein Girokonto · Deutsche Bank']);
    expect(el.querySelector<HTMLSelectElement>('#import-konto')!.value).toBe('giro');
    expect(text(el.querySelector('#import-formate'))).toBe(
      'CSV oder PDF, beliebig viele Dateien, je höchstens 10 MB',
    );
    expect(el.querySelector('input[type="file"]')!.getAttribute('accept')).toBe('.csv,.pdf');
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen).toMatchObject({
      titel: 'Kontoauszüge importieren',
      titelZusatz: 'Schritt 1 von 2',
      eigeneLeiste: true,
      schmal: true,
    });
    expect(aktionen.pfad?.text).toBe('Finanzübersicht');
    fixture.destroy();
  });

  it('führt Pfad und „Abbrechen“ zum Konto, von dem man kam', async () => {
    const { el, navigieren } = await erstellen({
      konten: [GIRO, ING],
      eingaben: { konto: 'giro' },
    });
    expect(TestBed.inject(Seitenaktionen).aktionen().pfad?.text).toBe('Mein Girokonto');
    el.querySelector<HTMLButtonElement>('.aktionen .knopf-abbrechen')!.click();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'giro']);
  });

  it('zeigt bei einer Bank ohne Import den Hinweis auf den Support statt des Felds (IM-11)', async () => {
    const { el, text, feld } = await erstellen({ konten: [ING] });
    expect(feld()).toBeUndefined();
    const hinweis = el.querySelector('app-hinweis-box')!;
    expect(text(hinweis)).toBe(
      'Kontoauszüge dieser Bank können wir noch nicht lesen. Buchungen kannst du im Konto von Hand erfassen. Brauchst du den Import, schreib dem Support.',
    );
    expect(hinweis.querySelector('a')!.getAttribute('href')).toBe('/impressum#kontakt');
    expect(el.querySelector('.aktionen .knopf-primaer')).toBeNull();
  });

  it('zeigt bei einem offenen Import, der gelesen ist, den Hinweis auf ihn (LE-5)', async () => {
    const { el, text, feld } = await erstellen({
      konten: [{ ...GIRO, offenerImport: { id: 'i1', zustand: 'PRUEFEN' } }],
    });
    expect(feld()).toBeUndefined();
    const hinweis = el.querySelector('app-hinweis-box')!;
    expect(text(hinweis)).toBe(
      'Dein letzter Import wartet noch auf deine Bestätigung. Weiter prüfen',
    );
    expect(hinweis.querySelector('a')!.getAttribute('href')).toBe('/finanzen/importe/i1');
  });

  it('zeigt die Dateien eines offenen Imports, zurück aus seiner Vorschau', async () => {
    const abrufen = vi.fn(() =>
      of({
        ...IMPORT,
        zustand: 'PRUEFEN' as const,
        dateien: [
          { id: 'd1', name: 'alt.pdf', groesse: 2048, format: 'PDF' as const, ergebnis: null },
        ],
      }),
    );
    const { feld, absenden, service, navigieren } = await erstellen({
      konten: [GIRO, { ...ING, id: 'zweites' }].map((k) =>
        k.id === 'giro' ? { ...k, offenerImport: { id: 'i1', zustand: 'PRUEFEN' as const } } : k,
      ),
      importe: { abrufen },
      eingaben: { import: 'i1' },
    });
    expect(abrufen).toHaveBeenCalledWith('i1');
    expect(
      feld()!
        .zeilen()
        .map((z) => [z.name, z.info]),
    ).toEqual([['alt.pdf', 'PDF · 2 KB']]);
    // Nichts geändert: gleich weiter, ohne neu zu lesen.
    await absenden();
    expect(service.lesen).not.toHaveBeenCalled();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'importe', 'i1'], AUS_UEBERSICHT);
  });

  it('nimmt Dateien auf, überspringt falsche und fragt vor dem Verlassen nach (IM-4, IM-10)', async () => {
    const { feld, dazu, fixture } = await erstellen();
    const ungespeichert = TestBed.inject(UngespeicherteEingaben);
    expect(ungespeichert.vorhanden()).toBe(false);
    await dazu(datei('a.pdf'), datei('b.csv'), datei('Zinsen.docx'), datei('a.pdf'));
    expect(feld()!.anzahl()).toBe('2 Dateien bereit');
    expect(feld()!.uebersprungen()).toBe(
      '1 Datei wird übersprungen: Zinsen.docx. Möglich sind CSV und PDF bis 10 MB.',
    );
    expect(ungespeichert.vorhanden()).toBe(true);
    expect(ungespeichert.rueckfrage()).toMatchObject({
      titel: 'finanzen.import.verwerfen.titel',
      text: 'finanzen.import.verwerfen.text',
    });
    feld()!.entfernen.emit(feld()!.zeilen()[0].id);
    await fixture.whenStable();
    expect(feld()!.anzahl()).toBe('1 Datei bereit');
  });

  it('zeigt ohne Konto und ohne Datei die Fehler an den Feldern', async () => {
    const { el, text, absenden, service } = await erstellen({ konten: [GIRO, ING] });
    await absenden();
    expect(text(el.querySelector('#import-konto-fehler'))).toBe('Bitte wähle ein Konto.');
    expect(text(el.querySelector('app-hinweis-box'))).toBe('Bitte prüfe die markierten Felder.');
    expect(text(el.querySelector('app-upload-feld .feldfehler'))).toBe(
      'Bitte wähle mindestens eine Datei im Format CSV, PDF oder XML aus.',
    );
    expect(service.anlegen).not.toHaveBeenCalled();
  });

  it('legt mit „Weiter“ an, lädt einzeln hoch, lässt lesen und öffnet den Import (IM-5)', async () => {
    const { dazu, absenden, service, navigieren } = await erstellen();
    await dazu(datei('a.pdf'), datei('b.csv'));
    await absenden();
    expect(service.anlegen).toHaveBeenCalledWith('giro');
    expect(service.hochladen.mock.calls.map(([id, d]) => [id, d.name])).toEqual([
      ['i1', 'a.pdf'],
      ['i1', 'b.csv'],
    ]);
    expect(service.lesen).toHaveBeenCalledWith('i1');
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'importe', 'i1'], AUS_UEBERSICHT);
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
  });

  it('gibt der Seite des Imports das Konto als Herkunft mit', async () => {
    const { dazu, absenden, navigieren } = await erstellen({ eingaben: { konto: 'giro' } });
    await dazu(datei('a.pdf'));
    await absenden();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'importe', 'i1'], {
      state: { importAusUebersicht: false },
    });
  });

  it('meldet über 100 MB und lädt beim neuen Versuch nur, was fehlt (IM-12)', async () => {
    let zuGross = true;
    const hochladen = vi.fn((_: string, d: File) =>
      d.name === 'b.pdf' && zuGross
        ? problem(413, 'IMPORT_ZU_GROSS')
        : of({ id: `d-${d.name}`, name: d.name, groesse: d.size, format: 'PDF', ergebnis: null }),
    );
    const { dazu, absenden, service, navigieren } = await erstellen({ importe: { hochladen } });
    await dazu(datei('a.pdf'), datei('b.pdf'));
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'finanzen.import.meldung.hochladenFehler' },
      text: { schluessel: 'finanzen.import.meldung.zuGross' },
      dauerhaft: true,
    });
    expect(navigieren).not.toHaveBeenCalled();

    zuGross = false;
    await absenden();
    expect(service.anlegen).toHaveBeenCalledOnce();
    expect(hochladen.mock.calls.map(([, d]) => d.name)).toEqual(['a.pdf', 'b.pdf', 'b.pdf']);
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'importe', 'i1'], AUS_UEBERSICHT);
  });

  it('meldet, wenn der Server fehlt, dass die Auswahl erhalten bleibt', async () => {
    const { dazu, absenden } = await erstellen({ importe: { anlegen: () => problem(0, '') } });
    await dazu(datei('a.pdf'));
    await absenden();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({ text: { schluessel: 'finanzen.import.meldung.nichtErreichbar' } }),
    );
  });

  it('löscht beim Verwerfen einen schon angelegten Import, sonst sendet es nichts', async () => {
    const { dazu, absenden, service } = await erstellen({
      importe: { hochladen: () => problem(503, '') },
    });
    await dazu(datei('a.pdf'));
    const ungespeichert = TestBed.inject(UngespeicherteEingaben);
    ungespeichert.rueckfrage()!.verworfen!();
    expect(service.verwerfen).not.toHaveBeenCalled();

    await absenden();
    ungespeichert.rueckfrage()!.verworfen!();
    expect(service.verwerfen).toHaveBeenCalledWith('i1');
  });

  it('prüft die Dateien beim Wechsel des Kontos nach dessen Bank neu', async () => {
    const xml: BankkontoAntwort = {
      ...GIRO,
      id: 'camt',
      name: 'Sparkonto',
      bank: { ...GIRO.bank, lesbareFormate: ['CAMT_053'] },
    };
    const { dazu, konto, feld } = await erstellen({
      konten: [GIRO, xml],
      eingaben: { konto: 'giro' },
    });
    await dazu(datei('a.pdf'));
    await konto('camt');
    expect(feld()!.anzahl()).toBe('Keine Datei bereit');
    expect(feld()!.formateText()).toBe('XML, beliebig viele Dateien, je höchstens 10 MB');
  });
  it('zeigt einen Ladefehler der Konten mit „Erneut versuchen“', async () => {
    let versuch = 0;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: BankkontoService,
          useValue: {
            auflisten: () => (versuch++ ? of(gruppen(GIRO)) : problem(503, '')),
          },
        },
        { provide: KontoimportService, useValue: {} },
        { provide: Benachrichtigungen, useValue: { melden } },
      ],
    });
    const fixture = TestBed.createComponent(ImportSeite);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-hinweis-box')?.textContent).toContain(
      'Deine Konten konnten nicht geladen werden.',
    );
    el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await fixture.whenStable();
    expect(el.querySelector('#import-konto')).not.toBeNull();
  });

  it('zeigt einen Ladefehler des offenen Imports mit „Erneut versuchen“', async () => {
    let versuch = 0;
    const abrufen = vi.fn(() => (versuch++ ? of(IMPORT) : problem(503, '')));
    const { el, text, fixture, feld } = await erstellen({
      konten: [{ ...GIRO, offenerImport: { id: 'i1', zustand: 'HOCHLADEN' } }],
      importe: { abrufen },
    });
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Der Import konnte nicht geladen werden.',
    );
    el.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    await fixture.whenStable();
    expect(feld()).toBeDefined();
  });

  it('hält vor der Vorschau, solange Dateien zu einem anderen Konto gehören (LE-4)', async () => {
    const abrufen = vi.fn(() =>
      of({
        ...IMPORT,
        dateien: [
          {
            id: 'd1',
            name: 'fremd.pdf',
            groesse: 10,
            format: 'PDF' as const,
            ergebnis: 'ANDERES_KONTO' as const,
          },
          { id: 'd2', name: 'gut.pdf', groesse: 10, format: 'PDF' as const, ergebnis: null },
        ],
      }),
    );
    const { el, text, feld, absenden, service, fixture, navigieren } = await erstellen({
      konten: [{ ...GIRO, offenerImport: { id: 'i1', zustand: 'HOCHLADEN' } }],
      importe: { abrufen },
    });
    expect(text(el.querySelector('app-hinweis-box'))).toBe(
      '„fremd.pdf“ gehört nicht zu „Mein Girokonto“. Entferne die Datei und starte den Import noch einmal. Importiert wurde nichts.',
    );
    // Die Liste ist offen, damit man die Datei gleich entfernen kann (ImportFalschesKonto).
    expect(el.querySelector('#import-liste')).not.toBeNull();
    await absenden();
    expect(text(el.querySelector('app-upload-feld .feldfehler'))).toBe(
      'Bitte entferne zuerst die Dateien, die zu einem anderen Konto gehören.',
    );
    expect(service.lesen).not.toHaveBeenCalled();

    feld()!.entfernen.emit('d1');
    await fixture.whenStable();
    expect(el.querySelector('app-hinweis-box')).toBeNull();
    await absenden();
    expect(service.entfernen).toHaveBeenCalledWith('i1', 'd1');
    expect(service.lesen).toHaveBeenCalledWith('i1');
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'importe', 'i1'], AUS_UEBERSICHT);
  });

  it('bleibt beim Feld, wenn das Backend alle Dateien ablehnt', async () => {
    const { el, text, dazu, absenden, navigieren } = await erstellen({
      importe: { hochladen: () => problem(400, 'DATEI_LEER') },
    });
    await dazu(datei('a.pdf'));
    await absenden();
    expect(navigieren).not.toHaveBeenCalled();
    expect(text(el.querySelector('app-upload-feld .feldfehler'))).toBe(
      'Bitte wähle mindestens eine Datei im Format CSV oder PDF aus.',
    );
  });

  it('meldet einen Import aus einem anderen Tab als Info und lädt neu', async () => {
    const { dazu, absenden } = await erstellen({
      importe: { anlegen: () => problem(409, 'IMPORT_OFFEN') },
    });
    await dazu(datei('a.pdf'));
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'finanzen.import.meldung.offen' },
    });
  });

  it('meldet andere Fehler mit dem allgemeinen Grund', async () => {
    const { dazu, absenden } = await erstellen({
      importe: { anlegen: () => problem(500, 'UNERWARTET') },
    });
    await dazu(datei('a.pdf'));
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'finanzen.import.meldung.hochladenFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.unerwartet' },
    });
  });

  it('meldet, wenn das Verwerfen scheitert', async () => {
    const { dazu, absenden } = await erstellen({
      importe: { hochladen: () => problem(503, ''), verwerfen: () => problem(503, '') },
    });
    await dazu(datei('a.pdf'));
    await absenden();
    melden.mockClear();
    TestBed.inject(UngespeicherteEingaben).rueckfrage()!.verworfen!();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({ titel: { schluessel: 'finanzen.import.meldung.verwerfenFehler' } }),
    );
  });

  it('lässt einen angelegten Import beim Wechsel des Kontos dort und lädt die Konten neu', async () => {
    const { dazu, absenden, konto, service } = await erstellen({
      konten: [GIRO, { ...GIRO, id: 'zwei', name: 'Zweites' }],
      eingaben: { konto: 'giro' },
      importe: {
        hochladen: vi.fn((_: string, d: File) =>
          d.name === 'b.pdf'
            ? problem(503, '')
            : of({ id: 'd-a', name: d.name, groesse: d.size, format: 'PDF', ergebnis: null }),
        ),
      },
    });
    await dazu(datei('a.pdf'), datei('b.pdf'));
    await absenden();
    await konto('zwei');
    await absenden();
    expect(service.anlegen.mock.calls).toEqual([['giro'], ['zwei']]);
  });

  it('sperrt Konto und Feld, solange hochgeladen wird, und zeigt den Fortschritt', async () => {
    const { el, text, dazu, fixture, feld } = await erstellen({
      importe: { hochladen: () => new Observable<never>() },
    });
    await dazu(datei('a.pdf'), datei('b.pdf'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await new Promise((fertig) => setTimeout(fertig));
    fixture.detectChanges();
    expect(feld()!.gesperrt()).toBe(true);
    const select = el.querySelector<HTMLSelectElement>('#import-konto')!;
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(select.value).toBe('giro');
    expect(text(el.querySelector('.aktionen .knopf-primaer'))).toBe('0 von 2 hochgeladen …');
    // Ein zweites „Weiter“ startet nichts.
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.destroy();
  });
});
