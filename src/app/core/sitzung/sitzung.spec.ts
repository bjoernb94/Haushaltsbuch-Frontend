import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ProfilAntwort } from '../api/api';
import { AuthService } from '../auth/auth.service';
import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { UngespeicherteEingaben } from '../ungespeichert/ungespeicherte-eingaben';
import { DROSSEL_MS, Sitzung, WARNUNG_MS } from './sitzung';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};
const MINUTE = 60_000;

/** Kanal zu den anderen Tabs, ohne echtes BroadcastChannel: zeigt, was gesendet wurde, und liefert Nachrichten. */
class TestKanal extends EventTarget {
  static letzter: TestKanal;
  readonly gesendet: unknown[] = [];
  readonly name: string;
  constructor(name: string) {
    super();
    this.name = name;
    TestKanal.letzter = this;
  }
  postMessage(nachricht: unknown): void {
    this.gesendet.push(nachricht);
  }
  close(): void {
    // Nichts zu schließen.
  }
  /** Nachricht aus einem anderen Tab. */
  empfangen(data: unknown): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

describe('Sitzung', () => {
  const nutzer = signal<ProfilAntwort | null>(MAX);
  const auth = {
    nutzer,
    angemeldet: () => !!nutzer(),
    sitzungVerlaengern: vi.fn(() => of<void>(undefined)),
    sitzungBeenden: vi.fn(() => of<void>(undefined)),
    abmelden: vi.fn(() => of<void>(undefined)),
    zuruecksetzen: vi.fn(),
  };
  const benachrichtigungen = { melden: vi.fn(), leeren: vi.fn() };
  let sitzung: Sitzung;
  let navigiert: ReturnType<typeof vi.spyOn>;
  let beenden: () => void;

  /** Antwort mit Restzeit in Sekunden, wie der Interceptor sie weitergibt. */
  const antwort = (rest: number, maxRest = 36_000) =>
    sitzung.kopf(
      new HttpHeaders({ 'Sitzung-Rest': String(rest), 'Sitzung-Max-Rest': String(maxRest) }),
    );

  const kanal = () => TestKanal.letzter;

  beforeEach(() => {
    vi.stubGlobal('BroadcastChannel', TestKanal);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T18:00:00'));
    nutzer.set(MAX);
    Object.values(auth).forEach((f) => 'mockClear' in f && f.mockClear());
    benachrichtigungen.melden.mockClear();
    benachrichtigungen.leeren.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: Benachrichtigungen, useValue: benachrichtigungen },
      ],
    });
    sitzung = TestBed.inject(Sitzung);
    navigiert = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const callbacks: (() => void)[] = [];
    sitzung.ueberwachen({
      onDestroy: (f: () => void) => callbacks.push(f),
    } as unknown as DestroyRef);
    beenden = () => callbacks.forEach((f) => f());
    TestBed.tick();
    // Angemeldet: Die anderen Tabs erfahren es, ihre Uhr läuft wieder.
    expect(kanal().gesendet).toEqual([{ typ: 'angemeldet', email: MAX.email }]);
    kanal().gesendet.length = 0;
  });

  afterEach(() => {
    beenden();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('warnt zwei Minuten vor dem Ablauf und zählt die Sekunden herunter', () => {
    antwort(10 * 60);
    vi.advanceTimersByTime(10 * MINUTE - WARNUNG_MS - 1000);
    expect(sitzung.zustand()).toBe('aktiv');

    vi.advanceTimersByTime(1000);
    expect(sitzung.zustand()).toBe('warnung');
    expect(sitzung.restSekunden()).toBe(120);
    vi.advanceTimersByTime(31_000);
    expect(sitzung.restSekunden()).toBe(89);
  });

  it('schließt die Warnung, sobald eine Antwort die Sitzung verlängert hat', () => {
    antwort(100);
    expect(sitzung.zustand()).toBe('warnung');

    sitzung.bleiben();
    expect(auth.sitzungVerlaengern).toHaveBeenCalledOnce();
    antwort(1800);
    expect(sitzung.zustand()).toBe('aktiv');
  });

  it('meldet, wenn sich die Sitzung nicht verlängern ließ; die Warnung bleibt', () => {
    auth.sitzungVerlaengern.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    antwort(100);

    sitzung.bleiben();
    expect(benachrichtigungen.melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.sitzung.verlaengernFehler' },
      }),
    );
    expect(sitzung.zustand()).toBe('warnung');
    expect(sitzung.verlaengert()).toBe(false);
  });

  it('meldet bei 0 ohne ungespeicherte Eingaben ab und geht zum Login mit Hinweis', () => {
    antwort(60);
    vi.advanceTimersByTime(60_000);

    expect(auth.abmelden).toHaveBeenCalledOnce();
    expect(sitzung.zustand()).toBe('beendet');
    expect(navigiert).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/', grund: 'sitzung' },
    });
    // Das Center bleibt für dieselbe Person, nur ausgeblendet (über das Zurücksetzen im AuthService).
    expect(benachrichtigungen.leeren).not.toHaveBeenCalled();
  });

  it('meldet bei 0 mit ungespeicherten Eingaben ab, bleibt aber auf der Seite', () => {
    TestBed.inject(UngespeicherteEingaben).melden(true);
    antwort(60);
    vi.advanceTimersByTime(60_000);

    expect(auth.sitzungBeenden).toHaveBeenCalledOnce();
    expect(auth.abmelden).not.toHaveBeenCalled();
    expect(auth.zuruecksetzen).not.toHaveBeenCalled();
    expect(navigiert).not.toHaveBeenCalled();
    expect(sitzung.zustand()).toBe('neu-anmelden');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
  });

  it('prüft beim Zurückkehren in den Tab erst in einem eigenen Task, nicht schon in einer Microtask', async () => {
    antwort(10 * 60);
    vi.setSystemTime(Date.now() + 9 * MINUTE);

    document.dispatchEvent(new Event('visibilitychange'));
    expect(sitzung.zustand()).toBe('aktiv');
    await Promise.resolve();
    expect(sitzung.zustand()).toBe('aktiv');
    vi.advanceTimersByTime(0);
    expect(sitzung.zustand()).toBe('warnung');
  });

  it('läuft nach dem Standby sofort ab, ohne Warnung dazwischen', () => {
    antwort(30 * 60);
    vi.setSystemTime(Date.now() + 2 * 60 * MINUTE);
    vi.advanceTimersByTime(1000);

    expect(sitzung.zustand()).toBe('beendet');
    expect(auth.abmelden).toHaveBeenCalledOnce();
  });

  it('geht nach dem neu Anmelden im Dialog weiter', () => {
    TestBed.inject(UngespeicherteEingaben).melden(true);
    antwort(1);
    vi.advanceTimersByTime(1000);
    expect(sitzung.zustand()).toBe('neu-anmelden');

    antwort(1800);
    sitzung.wiederAngemeldet();
    expect(sitzung.zustand()).toBe('aktiv');
    vi.advanceTimersByTime(MINUTE);
    expect(sitzung.zustand()).toBe('aktiv');
  });

  it('kündigt das feste Ende 10 und 2 Minuten vorher an, je einmal, ohne Warnung', () => {
    // Inaktivität und festes Ende fallen zusammen: Verlängern hilft nicht.
    antwort(11 * 60, 11 * 60);
    vi.advanceTimersByTime(MINUTE);
    expect(sitzung.zustand()).toBe('aktiv');
    expect(benachrichtigungen.melden).toHaveBeenCalledExactlyOnceWith({
      art: 'warnung',
      titel: {
        schluessel: 'gemeinsam.meldung.sitzung.ende',
        parameter: {
          uhrzeit: { typ: 'uhrzeit', wert: new Date('2026-12-06T18:11:00').toISOString() },
        },
      },
      text: { schluessel: 'gemeinsam.meldung.sitzung.endeText' },
      dauerhaft: false,
    });

    vi.advanceTimersByTime(8 * MINUTE);
    expect(benachrichtigungen.melden).toHaveBeenCalledTimes(2);
    expect(benachrichtigungen.melden).toHaveBeenLastCalledWith(
      expect.objectContaining({ dauerhaft: true }),
    );
    expect(sitzung.zustand()).toBe('aktiv');

    vi.advanceTimersByTime(2 * MINUTE);
    expect(benachrichtigungen.melden).toHaveBeenCalledTimes(2);
    expect(sitzung.zustand()).toBe('beendet');
  });

  it('verlängert bei Aktivität höchstens alle fünf Minuten', () => {
    antwort(30 * 60);
    sitzung.aktivitaet();
    expect(auth.sitzungVerlaengern).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DROSSEL_MS + 1000);
    sitzung.aktivitaet();
    sitzung.aktivitaet();
    expect(auth.sitzungVerlaengern).toHaveBeenCalledOnce();
  });

  it('zählt Klicken und Tippen als Aktivität, nicht während der Warnung', () => {
    antwort(30 * 60);
    vi.advanceTimersByTime(DROSSEL_MS + 1000);
    document.dispatchEvent(new KeyboardEvent('keydown'));
    expect(auth.sitzungVerlaengern).toHaveBeenCalledOnce();

    auth.sitzungVerlaengern.mockClear();
    antwort(100);
    vi.advanceTimersByTime(DROSSEL_MS + 1000);
    document.dispatchEvent(new Event('pointerdown'));
    // Loslassen: Sonst bliebe der Zeiger für nachDemKlick() in späteren Tests gedrückt.
    document.dispatchEvent(new Event('pointerup'));
    vi.runOnlyPendingTimers();
    expect(auth.sitzungVerlaengern).not.toHaveBeenCalled();
  });

  it('verlängert nicht, wenn nur noch das feste Ende zählt', () => {
    antwort(20 * 60, 20 * 60);
    vi.advanceTimersByTime(DROSSEL_MS + 1000);
    sitzung.aktivitaet();
    expect(auth.sitzungVerlaengern).not.toHaveBeenCalled();
  });

  it('nimmt 401 auf dem Login nur zum Anlass, den Nutzer zu vergessen', async () => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/login?returnUrl=%2Fstart');
    sitzung.verloren();

    expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
    expect(navigiert).not.toHaveBeenCalled();
  });

  it('ignoriert Antworten ohne Header', () => {
    sitzung.kopf(new HttpHeaders());
    vi.advanceTimersByTime(60 * MINUTE);
    expect(sitzung.zustand()).toBe('aktiv');
    expect(auth.abmelden).not.toHaveBeenCalled();
  });

  it('fragt beim Abmelden nach ungespeicherten Eingaben und leert das Center', async () => {
    const eingaben = TestBed.inject(UngespeicherteEingaben);
    eingaben.melden(true);
    const abmelden = sitzung.abmelden();
    expect(eingaben.frageOffen()).toBe(true);
    eingaben.antworten(true);
    await abmelden;

    expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
    expect(auth.abmelden).toHaveBeenCalledOnce();
    expect(sitzung.zustand()).toBe('beendet');
    // Nicht „beendet“ wie beim Ablauf: Die anderen Tabs leeren ihr Center auch.
    expect(kanal().gesendet).toEqual([{ typ: 'abgemeldet', geloescht: false }]);
  });

  it('Konto gelöscht: vergisst alles ohne Rückfrage und ohne Abmelden, die anderen Tabs gehen mit', () => {
    const eingaben = TestBed.inject(UngespeicherteEingaben);
    eingaben.melden(true);

    sitzung.kontoGeloescht();

    expect(eingaben.vorhanden()).toBe(false);
    expect(eingaben.frageOffen()).toBe(false);
    expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
    expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
    expect(auth.abmelden).not.toHaveBeenCalled();
    expect(auth.sitzungBeenden).not.toHaveBeenCalled();
    expect(sitzung.zustand()).toBe('beendet');
    expect(kanal().gesendet).toEqual([{ typ: 'abgemeldet', geloescht: true }]);
  });
  it('verlängert nur einmal, solange „Angemeldet bleiben“ läuft', () => {
    const antwortKommt = new Subject<void>();
    auth.sitzungVerlaengern.mockReturnValueOnce(antwortKommt);
    antwort(100);

    sitzung.bleiben();
    sitzung.bleiben();
    expect(auth.sitzungVerlaengern).toHaveBeenCalledOnce();
    expect(sitzung.verlaengert()).toBe(true);

    antwortKommt.complete();
    expect(sitzung.verlaengert()).toBe(false);
  });

  it('bleibt auf der Seite, auch wenn das Beenden der Session nach dem Ablauf scheitert', () => {
    auth.sitzungBeenden.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    TestBed.inject(UngespeicherteEingaben).melden(true);
    antwort(1);
    vi.advanceTimersByTime(1000);

    expect(sitzung.zustand()).toBe('neu-anmelden');
    expect(benachrichtigungen.melden).not.toHaveBeenCalled();
  });

  it('läuft nach 401 nur einmal ab: Ein zweites 401 ändert nichts', () => {
    sitzung.verloren();
    sitzung.verloren();

    expect(sitzung.zustand()).toBe('beendet');
    expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
    expect(navigiert).toHaveBeenCalledOnce();
    expect(kanal().gesendet).toEqual([{ typ: 'beendet' }]);
  });

  it('„Abmelden“ nach dem Ablauf verwirft die Eingaben und geht zum Login', async () => {
    const eingaben = TestBed.inject(UngespeicherteEingaben);
    eingaben.melden(true);
    sitzung.verloren();
    expect(sitzung.zustand()).toBe('neu-anmelden');

    sitzung.abmeldenNachAblauf();
    await Promise.resolve();

    expect(eingaben.vorhanden()).toBe(false);
    expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
    expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
    expect(sitzung.zustand()).toBe('beendet');
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
    expect(benachrichtigungen.melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: { schluessel: 'gemeinsam.meldung.anmeldung.abgemeldet' },
    });
  });

  describe('mit anderen Tabs', () => {
    it('meldet jede neue Restzeit an die anderen Tabs', () => {
      antwort(600, 3600);
      expect(kanal().gesendet).toEqual([
        {
          typ: 'stand',
          ablauf: Date.now() + 600_000,
          ende: Date.now() + 3_600_000,
          zeit: Date.now(),
        },
      ]);
    });

    it('übernimmt die Restzeit eines anderen Tabs', () => {
      kanal().empfangen({
        typ: 'stand',
        ablauf: Date.now() + 100_000,
        ende: Date.now() + 3_600_000,
        zeit: Date.now(),
      });
      expect(sitzung.zustand()).toBe('warnung');
    });

    it('geht mit, wenn ein anderer Tab abläuft, ohne selbst abzumelden oder es weiterzusagen', () => {
      kanal().empfangen({ typ: 'beendet' });

      expect(sitzung.zustand()).toBe('beendet');
      expect(auth.abmelden).not.toHaveBeenCalled();
      expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
      expect(kanal().gesendet).toEqual([]);
    });

    it('geht nach dem neu Anmelden desselben Nutzers in einem anderen Tab weiter', () => {
      kanal().empfangen({ typ: 'angemeldet', email: MAX.email });
      expect(sitzung.zustand()).toBe('aktiv');

      TestBed.inject(UngespeicherteEingaben).melden(true);
      sitzung.verloren();
      expect(sitzung.zustand()).toBe('neu-anmelden');
      expect(sitzung.neuAnmeldenGrund()).toBe('abgelaufen');
      kanal().empfangen({ typ: 'angemeldet', email: MAX.email });
      expect(sitzung.zustand()).toBe('aktiv');
      expect(navigiert).not.toHaveBeenCalled();
    });

    it('meldet sich ein anderer Nutzer an, verwirft der Tab alles ohne Rückfrage und geht zum Login', () => {
      const eingaben = TestBed.inject(UngespeicherteEingaben);
      eingaben.melden(true);
      sitzung.verloren();
      expect(sitzung.zustand()).toBe('neu-anmelden');

      kanal().empfangen({ typ: 'angemeldet', email: 'erika@beispiel.de' });

      expect(sitzung.zustand()).toBe('beendet');
      expect(eingaben.vorhanden()).toBe(false);
      expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
      expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
      // Ohne returnUrl: Die Seite von vorher gehört zum vorigen Nutzer.
      expect(navigiert).toHaveBeenCalledExactlyOnceWith(['/login'], {
        queryParams: { grund: 'anderesKonto' },
      });
      expect(benachrichtigungen.melden).not.toHaveBeenCalled();
    });

    it('behandelt eine Anmeldung ohne Adresse (ältere Version) wie einen anderen Nutzer', () => {
      kanal().empfangen({ typ: 'angemeldet' });

      expect(sitzung.zustand()).toBe('beendet');
      expect(navigiert).toHaveBeenCalledWith(['/login'], {
        queryParams: { grund: 'anderesKonto' },
      });
    });

    it('geht mit, wenn ein anderer Tab abmeldet: Center leer, Login ohne Hinweis auf den Ablauf', async () => {
      kanal().empfangen({ typ: 'abgemeldet', geloescht: false });
      await Promise.resolve();

      expect(sitzung.zustand()).toBe('beendet');
      expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
      expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
      expect(auth.abmelden).not.toHaveBeenCalled();
      expect(navigiert).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
      expect(benachrichtigungen.melden).toHaveBeenCalledWith({
        art: 'erfolg',
        titel: { schluessel: 'gemeinsam.meldung.anmeldung.abgemeldet' },
      });
      expect(kanal().gesendet).toEqual([]);
    });

    it('bleibt mit ungespeicherten Eingaben stehen, wenn ein anderer Tab abmeldet', () => {
      const eingaben = TestBed.inject(UngespeicherteEingaben);
      eingaben.melden(true);

      kanal().empfangen({ typ: 'abgemeldet', geloescht: false });

      expect(sitzung.zustand()).toBe('neu-anmelden');
      expect(sitzung.neuAnmeldenGrund()).toBe('abgemeldet');
      expect(eingaben.vorhanden()).toBe(true);
      expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
      // Die Session ist schon fort.
      expect(auth.sitzungBeenden).not.toHaveBeenCalled();
      expect(auth.zuruecksetzen).not.toHaveBeenCalled();
    });

    it('ändert nichts, wenn ein anderer Tab abmeldet und dieser schon auf dem Weg zum Login ist', () => {
      sitzung.verloren();
      expect(sitzung.zustand()).toBe('beendet');
      auth.zuruecksetzen.mockClear();

      kanal().empfangen({ typ: 'abgemeldet', geloescht: false });

      expect(benachrichtigungen.leeren).not.toHaveBeenCalled();
      expect(auth.zuruecksetzen).not.toHaveBeenCalled();
    });

    it('meldet das neu Anmelden im Dialog nur mit bekannter Adresse an die anderen Tabs', () => {
      TestBed.inject(UngespeicherteEingaben).melden(true);
      sitzung.verloren();
      kanal().gesendet.length = 0;

      sitzung.wiederAngemeldet();
      expect(kanal().gesendet).toEqual([{ typ: 'angemeldet', email: MAX.email }]);

      kanal().gesendet.length = 0;
      nutzer.set(null);
      sitzung.wiederAngemeldet();
      expect(kanal().gesendet).toEqual([]);
    });

    it('geht ohne Rückfrage zum Login, wenn ein anderer Tab das Konto gelöscht hat', () => {
      const eingaben = TestBed.inject(UngespeicherteEingaben);
      eingaben.melden(true);

      kanal().empfangen({ typ: 'abgemeldet', geloescht: true });

      expect(sitzung.zustand()).toBe('beendet');
      expect(eingaben.vorhanden()).toBe(false);
      expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
      expect(auth.zuruecksetzen).toHaveBeenCalledOnce();
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
    });

    it('geht aus dem Dialog nach dem Ablauf ohne Toast zum Login, wenn ein anderer Tab abmeldet', async () => {
      TestBed.inject(UngespeicherteEingaben).melden(true);
      sitzung.verloren();
      expect(sitzung.zustand()).toBe('neu-anmelden');

      kanal().empfangen({ typ: 'abgemeldet', geloescht: false });
      await Promise.resolve();

      expect(sitzung.zustand()).toBe('beendet');
      expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
      expect(benachrichtigungen.melden).not.toHaveBeenCalled();
    });

    it('kündigt das feste Ende nicht noch einmal an, wenn ein anderer Tab es schon tat', () => {
      const ende = Date.now() + 9 * MINUTE;
      kanal().empfangen({ typ: 'angekuendigt', ende, stufe: 1 });
      // Eine ältere Stufe zum selben Ende ändert nichts.
      kanal().empfangen({ typ: 'angekuendigt', ende, stufe: 0 });
      antwort(9 * 60, 9 * 60);
      expect(benachrichtigungen.melden).not.toHaveBeenCalled();

      vi.advanceTimersByTime(7 * MINUTE);
      expect(benachrichtigungen.melden).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ dauerhaft: true }),
      );
    });

    it('kündigt ein neues festes Ende wieder an', () => {
      kanal().empfangen({ typ: 'angekuendigt', ende: Date.now() + 5 * MINUTE, stufe: 2 });
      antwort(9 * 60, 9 * 60);
      expect(benachrichtigungen.melden).toHaveBeenCalledOnce();
    });
  });
});

describe('Sitzung ohne BroadcastChannel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('läuft auch ohne Abstimmung zwischen den Tabs', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { nutzer: signal(MAX), sitzungVerlaengern: () => of<void>(undefined) },
        },
        { provide: Benachrichtigungen, useValue: { melden: vi.fn() } },
      ],
    });
    const sitzung = TestBed.inject(Sitzung);
    sitzung.kopf(new HttpHeaders({ 'Sitzung-Rest': '100', 'Sitzung-Max-Rest': '3600' }));
    expect(sitzung.zustand()).toBe('warnung');
  });
});
