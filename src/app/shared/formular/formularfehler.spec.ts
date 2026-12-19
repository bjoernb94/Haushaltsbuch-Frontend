import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Feldfehler } from '../../core/api/api';
import { feldfehlerText } from '../../core/fehler/feldfehler-texte';
import { anfragePruefen } from '../../core/pruefung/pruefung';
import { testText } from '../../core/sprache/sprache-testdaten';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { fehlerFokussieren, Formularfehler, klicksVerfolgen, nachDemKlick } from './formularfehler';

const FEHLER_FELDER = 'Bitte prüfe die markierten Felder.';

type Feld = 'datum' | 'betrag' | 'zeile.0' | 'zeile.1';

/** Formular mit Datum und Betrag der Wiederaufnahme, Pfade wie im Backend. */
function formular(text?: (feld: Feld, fehler: Feldfehler) => string | undefined) {
  // Vor dem computed der Texte: Der Zustand legt beim ersten Holen Signale an.
  TestBed.inject(SpracheZustand);
  const werte = { datum: '', betrag: '' };
  const zusatz: Feldfehler[] = [];
  const fehler = new Formularfehler<Feld>({
    pruefen: () => [
      ...anfragePruefen('VertragWiederaufnahme', {
        version: 1,
        datum: werte.datum || null,
        betrag: werte.betrag || null,
      }),
      ...zusatz,
    ],
    feld: (pfad) => {
      if (pfad === 'datum' || pfad.startsWith('betrag')) {
        return pfad.startsWith('betrag') ? 'betrag' : 'datum';
      }
      const zeile = /^zeilen\[(\d)\]$/.exec(pfad);
      return zeile ? (`zeile.${zeile[1]}` as Feld) : undefined;
    },
    text,
    uebersetzen: testText,
  });
  return { werte, zusatz, fehler };
}

function antwort(...felder: Partial<Feldfehler>[]): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    error: { code: 'VALIDIERUNG', felder: felder.map((f) => ({ parameter: {}, ...f })) },
  });
}

describe('Formularfehler', () => {
  afterEach(() => localStorage.clear());

  it('schreibt Fehler und Hinweis nach einem Sprachwechsel neu', async () => {
    const { fehler } = formular();
    fehler.absenden();
    expect(fehler.hinweis()).toBe(FEHLER_FELDER);

    await TestBed.inject(SpracheZustand).wechseln('en');
    expect(fehler.hinweis()).toBe('Please check the highlighted fields.');
    expect(fehler.text('datum')).toBe('Please fill in this field.');
  });

  it('prüft ein Feld beim Verlassen nur, wenn es geändert wurde', () => {
    const { fehler } = formular();
    fehler.verlassen('datum');
    expect(fehler.texte().size).toBe(0);

    fehler.geaendert('datum');
    fehler.verlassen('datum');
    expect(fehler.text('datum')).toBe('Bitte fülle dieses Feld aus.');
    expect(fehler.text('betrag')).toBeNull();
  });

  it('prüft ein Feld mit Fehler bei jeder Änderung neu, eins ohne erst beim Verlassen', () => {
    const { werte, fehler } = formular();
    werte.betrag = '0';
    fehler.geaendert('betrag');
    expect(fehler.text('betrag')).toBeNull();
    fehler.verlassen('betrag');
    expect(fehler.text('betrag')).toBe('Der Wert muss größer als 0 sein.');

    werte.betrag = '1.234';
    fehler.geaendert('betrag');
    expect(fehler.text('betrag')).toBe('Höchstens 2 Nachkommastellen.');

    werte.betrag = '12';
    fehler.geaendert('betrag');
    expect(fehler.text('betrag')).toBeNull();

    werte.betrag = '0';
    fehler.geaendert('betrag');
    expect(fehler.text('betrag')).toBeNull();
  });

  it('prüft beim Absenden alle Felder; erst dann erscheint die Fehlerbox', () => {
    const { werte, fehler } = formular();
    werte.betrag = '0';
    fehler.geaendert('betrag');
    fehler.verlassen('betrag');
    expect(fehler.hinweis()).toBeNull();

    expect(fehler.absenden()).toBe(false);
    expect(Object.fromEntries(fehler.texte())).toEqual({
      datum: 'Bitte fülle dieses Feld aus.',
      betrag: 'Der Wert muss größer als 0 sein.',
    });
    expect(fehler.hinweis()).toBe(FEHLER_FELDER);

    werte.datum = '2026-05-01';
    fehler.geaendert('datum');
    werte.betrag = '';
    fehler.geaendert('betrag');
    expect(fehler.texte().size).toBe(0);
    expect(fehler.hinweis()).toBeNull();
    expect(fehler.absenden()).toBe(true);
  });

  it('nimmt eigene Texte des Formulars, sonst die allgemeinen', () => {
    const { fehler } = formular((feld, { code }) =>
      feld === 'datum' && code === 'NotNull' ? 'Bitte gib das Datum ein.' : undefined,
    );
    fehler.antwort(
      antwort({ feld: 'datum', code: 'NotNull' }, { feld: 'betrag', code: 'NotNull' }),
    );
    expect(fehler.text('datum')).toBe('Bitte gib das Datum ein.');
    expect(fehler.text('betrag')).toBe('Bitte fülle dieses Feld aus.');
  });

  it('ordnet Fehler des Backends über den Pfad zu, auch mit Index; je Feld gilt der erste', () => {
    const { fehler } = formular();
    fehler.antwort(
      antwort(
        { feld: 'zeilen[1]', code: 'GueltigAbEindeutig' },
        { feld: 'betrag', code: 'Digits', parameter: { fraction: 2 } },
        { feld: 'betrag', code: 'Positive' },
        { feld: 'unbekannt', code: 'NotNull' },
      ),
    );
    expect(Object.fromEntries(fehler.texte())).toEqual({
      'zeile.1': 'Bitte prüfe diese Eingabe.',
      betrag: 'Höchstens 2 Nachkommastellen.',
    });
    expect(fehler.hinweis()).toBe(FEHLER_FELDER);
  });

  it('nimmt Fehler des Backends ohne felder an, die die Seite einem Feld zuordnet', () => {
    const { fehler } = formular((feld, { code }) =>
      code === 'SCHON_DA' ? 'Für dieses Datum gibt es das schon.' : undefined,
    );
    const error = new HttpErrorResponse({ status: 409, error: { code: 'SCHON_DA' } });
    expect(fehler.antwort(error)).toBe(false);
    expect(fehler.antwort(error, [{ feld: 'datum', code: 'SCHON_DA', parameter: {} }])).toBe(true);
    expect(fehler.text('datum')).toBe('Für dieses Datum gibt es das schon.');
    expect(fehler.hinweis()).toBe(FEHLER_FELDER);
  });

  it('Fehler des Backends geht dem eigenen vor, bis man das Feld ändert', () => {
    const { werte, fehler } = formular();
    fehler.antwort(antwort({ feld: 'datum', code: 'NachVertragsende' }));
    fehler.geaendert('betrag');
    expect(fehler.text('datum')).toBe('Bitte prüfe diese Eingabe.');

    fehler.geaendert('datum');
    expect(fehler.text('datum')).toBeNull();

    werte.datum = '2026-05-01';
    fehler.antwort(antwort({ feld: 'datum', code: 'NachVertragsende' }));
    werte.datum = '';
    expect(fehler.absenden()).toBe(false);
    expect(fehler.text('datum')).toBe('Bitte prüfe diese Eingabe.');
    fehler.geaendert('datum');
    expect(fehler.text('datum')).toBe('Bitte fülle dieses Feld aus.');
  });

  it('lässt einen Fehler ohne passendes Feld der Seite (Toast) und zeigt keine Box', () => {
    const { fehler } = formular();
    expect(fehler.antwort(new HttpErrorResponse({ status: 500 }))).toBe(false);
    expect(fehler.antwort(antwort({ feld: 'unbekannt', code: 'NotNull' }))).toBe(false);
    expect(fehler.texte().size).toBe(0);
    expect(fehler.hinweis()).toBeNull();
    expect(fehler.antwort(antwort({ feld: 'datum', code: 'NotNull' }))).toBe(true);
  });

  it('entfernt Fehler ausgeblendeter Felder und benennt Zeilen um', () => {
    const { fehler } = formular();
    fehler.antwort(
      antwort(
        { feld: 'zeilen[0]', code: 'A' },
        { feld: 'zeilen[1]', code: 'B' },
        { feld: 'datum', code: 'C' },
      ),
    );
    fehler.umbenennen((feld) =>
      feld === 'zeile.0' ? null : feld === 'zeile.1' ? 'zeile.0' : feld,
    );
    expect([...fehler.texte().keys()]).toEqual(['zeile.0', 'datum']);
    fehler.entfernen(['datum']);
    expect([...fehler.texte().keys()]).toEqual(['zeile.0']);
  });

  describe('Fehler der Vorschau', () => {
    const fehlerAn = (feld: string, code = 'LaufzeitendeNachBeginn'): Feldfehler => ({
      feld,
      code,
      parameter: {},
    });

    it('zeigt sie an den Feldern ohne Fehlerbox; die nächste Vorschau ersetzt sie', () => {
      const { fehler } = formular();
      fehler.vorschau([fehlerAn('datum'), fehlerAn('zeilen[1]')]);
      expect([...fehler.texte().keys()]).toEqual(['datum', 'zeile.1']);
      expect(fehler.hinweis()).toBeNull();

      fehler.vorschau([fehlerAn('zeilen[1]')]);
      expect([...fehler.texte().keys()]).toEqual(['zeile.1']);
      fehler.vorschau([]);
      expect(fehler.texte().size).toBe(0);
    });

    it('verschwinden, wenn man das Feld ändert', () => {
      const { fehler } = formular();
      fehler.vorschau([fehlerAn('datum')]);
      fehler.geaendert('datum');
      expect(fehler.text('datum')).toBeNull();
    });

    it('warten, solange man im geänderten Feld tippt; weggefallene verschwinden sofort', () => {
      const { werte, fehler } = formular();
      werte.datum = '2026-05-01';
      fehler.vorschau([fehlerAn('zeilen[0]')]);
      fehler.geaendert('datum');

      fehler.vorschau([fehlerAn('betrag')], 'datum');
      expect(fehler.texte().size).toBe(0);

      fehler.verlassen('datum');
      expect([...fehler.texte().keys()]).toEqual(['betrag']);
    });

    it('kommen sofort, wenn das Feld mit dem Fokus seit dem Verlassen nicht geändert wurde', () => {
      const { fehler } = formular();
      fehler.geaendert('datum');
      fehler.verlassen('datum');
      fehler.vorschau([fehlerAn('betrag')], 'datum');
      expect(fehler.text('betrag')).not.toBeNull();
    });

    it('ein wartender Fehler am geänderten Feld verfällt; die nächste Vorschau meldet ihn neu', () => {
      const { werte, fehler } = formular();
      werte.datum = '2026-05-01';
      fehler.geaendert('datum');
      fehler.vorschau([fehlerAn('datum'), fehlerAn('betrag')], 'datum');
      fehler.geaendert('datum');
      fehler.verlassen('datum');
      expect([...fehler.texte().keys()]).toEqual(['betrag']);
    });

    it('Fehler beim Speichern gehen vor, eigene kommen danach', () => {
      const { werte, fehler } = formular();
      fehler.antwort(antwort({ feld: 'datum', code: 'NachVertragsende' }));
      fehler.vorschau([fehlerAn('datum', 'Unbekannt'), fehlerAn('betrag', 'Unbekannt')]);
      expect(fehler.text('datum')).toBe('Bitte prüfe diese Eingabe.');

      werte.betrag = '0';
      fehler.absenden();
      expect(fehler.text('betrag')).toBe(feldfehlerText(fehlerAn('betrag', 'Unbekannt'), testText));
    });

    it('folgen umbenannten und ausgeblendeten Feldern, auch wartende', () => {
      const { werte, fehler } = formular();
      werte.datum = '2026-05-01';
      fehler.vorschau([fehlerAn('zeilen[1]')]);
      fehler.geaendert('datum');
      fehler.vorschau([fehlerAn('zeilen[1]'), fehlerAn('betrag')], 'datum');
      fehler.umbenennen((feld) => (feld === 'zeile.1' ? 'zeile.0' : feld));
      fehler.entfernen(['betrag']);
      expect([...fehler.texte().keys()]).toEqual(['zeile.0']);
      fehler.verlassen('datum');
      expect([...fehler.texte().keys()]).toEqual(['zeile.0']);
    });
  });
});

describe('fehlerFokussieren', () => {
  it('fokussiert das erste Feld mit Fehler, sonst die Fehlerbox', () => {
    const wurzel = document.createElement('form');
    wurzel.innerHTML = `
      <div data-fehlerbox tabindex="-1"></div>
      <input id="a" />
      <input id="b" aria-invalid="true" />
      <input id="c" aria-invalid="true" />`;
    document.body.append(wurzel);
    fehlerFokussieren(wurzel);
    expect(document.activeElement?.id).toBe('b');

    wurzel
      .querySelectorAll('[aria-invalid]')
      .forEach((feld) => feld.removeAttribute('aria-invalid'));
    fehlerFokussieren(wurzel);
    expect(document.activeElement?.hasAttribute('data-fehlerbox')).toBe(true);
    wurzel.remove();
  });
});

describe('nachDemKlick', () => {
  it('ruft sofort auf, bei gedrückter Taste erst nach dem Klick', async () => {
    const aufrufe: string[] = [];
    nachDemKlick(() => aufrufe.push('sofort'));
    expect(aufrufe).toEqual(['sofort']);

    document.dispatchEvent(new Event('pointerdown'));
    nachDemKlick(() => aufrufe.push('verlassen'));
    expect(aufrufe).toEqual(['sofort']);
    document.dispatchEvent(new Event('pointerup'));
    aufrufe.push('klick');
    await new Promise((fertig) => setTimeout(fertig));
    expect(aufrufe).toEqual(['sofort', 'klick', 'verlassen']);
  });

  it('kennt die gedrückte Taste schon beim ersten Verlassen eines Felds', async () => {
    // Das Modul verfolgt document seit dem Laden; ein anderes Dokument erst ab klicksVerfolgen().
    const dokument = document.implementation.createHTMLDocument();
    klicksVerfolgen(dokument);
    const aufrufe: string[] = [];
    dokument.dispatchEvent(new Event('pointerdown'));
    nachDemKlick(() => aufrufe.push('verlassen'), dokument);
    expect(aufrufe).toEqual([]);
    dokument.dispatchEvent(new Event('pointerup'));
    await new Promise((fertig) => setTimeout(fertig));
    expect(aufrufe).toEqual(['verlassen']);
  });
});
