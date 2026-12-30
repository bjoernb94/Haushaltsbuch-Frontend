import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { DatenexportAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { tagText, zeitpunktText } from '../../../shared/format/zeitpunkt';
import { Datenexport } from './datenexport';
import { KontoService } from './konto.service';

const STUNDE = 3_600_000;
const JETZT = new Date(2026, 11, 20, 12, 0);
const inStunden = (stunden: number) => new Date(JETZT.getTime() + stunden * STUNDE).toISOString();

const KEINER: DatenexportAntwort = {
  status: 'KEINER',
  angefordertAm: null,
  erneutMoeglichAb: null,
};
const OFFEN: DatenexportAntwort = {
  status: 'OFFEN',
  angefordertAm: inStunden(0),
  erneutMoeglichAb: null,
};
const versendet = (ab: string): DatenexportAntwort => ({
  status: 'VERSENDET',
  angefordertAm: inStunden(-30),
  erneutMoeglichAb: ab,
});

describe('Datenexport', () => {
  const datenexport = vi.fn<() => Observable<DatenexportAntwort>>();
  const datenexportAnfordern = vi.fn<() => Observable<DatenexportAntwort>>();
  const melden = vi.fn();
  let fixture: ComponentFixture<Datenexport>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: JETZT });
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: KontoService, useValue: { datenexport, datenexportAnfordern } },
        { provide: Benachrichtigungen, useValue: { melden } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  async function zeichnen() {
    for (let i = 0; i < 3; i++) {
      TestBed.tick();
      await Promise.resolve();
    }
    fixture.detectChanges();
  }

  async function oeffnen(stand: Observable<DatenexportAntwort>) {
    datenexport.mockReturnValue(stand);
    fixture = TestBed.createComponent(Datenexport);
    fixture.componentRef.setInput('email', 'max@beispiel.de');
    await zeichnen();
  }

  const element = () => fixture.nativeElement as HTMLElement;
  const knopf = () => element().querySelector<HTMLButtonElement>('.knopf-abbrechen')!;
  const hinweis = () => element().querySelector('[role="status"]')?.textContent ?? null;
  const ladefehler = () => element().querySelector('[role="alert"]')?.textContent ?? null;

  it('noch nie angefordert: nur Text mit der Adresse und der Knopf', async () => {
    await oeffnen(of(KEINER));
    expect(element().textContent).toContain('per E-Mail an max@beispiel.de');
    expect(hinweis()).toBeNull();
    expect(knopf().disabled).toBe(false);
    expect(knopf().textContent?.trim()).toBe('Export anfordern');
  });

  it('sperrt den Knopf, solange der Stand lädt', async () => {
    await oeffnen(NEVER);
    expect(knopf().disabled).toBe(true);
    expect(hinweis()).toBeNull();
  });

  it('offen: Hinweis, Knopf gesperrt', async () => {
    await oeffnen(of(OFFEN));
    expect(hinweis()).toBe('Export angefordert. Die E-Mail ist unterwegs.');
    expect(knopf().disabled).toBe(true);
    expect(knopf().getAttribute('aria-describedby')).toBe('datenexport-hinweis');
  });

  it('verschickt: gesperrt bis erneutMoeglichAb, danach von selbst frei', async () => {
    const ab = inStunden(2);
    await oeffnen(of(versendet(ab)));
    const datum = tagText(inStunden(-30), 'de-DE');
    expect(hinweis()).toBe(
      `Zuletzt verschickt am ${datum}. Ein neuer Export ist ab ${zeitpunktText(ab, 'de-DE')} möglich.`,
    );
    expect(knopf().disabled).toBe(true);

    vi.advanceTimersByTime(2 * STUNDE - 1);
    await zeichnen();
    expect(knopf().disabled).toBe(true);

    vi.advanceTimersByTime(1);
    await zeichnen();
    expect(knopf().disabled).toBe(false);
    expect(hinweis()).toBe(`Zuletzt verschickt am ${datum}.`);
  });

  it('verschickt und erneutMoeglichAb vorbei: Datum, Knopf frei', async () => {
    await oeffnen(of(versendet(inStunden(-1))));
    expect(hinweis()).toBe(`Zuletzt verschickt am ${tagText(inStunden(-30), 'de-DE')}.`);
    expect(knopf().disabled).toBe(false);
  });

  it('fehlgeschlagen: Hinweis, Knopf frei', async () => {
    await oeffnen(of({ ...OFFEN, status: 'FEHLGESCHLAGEN' }));
    expect(hinweis()).toBe(
      'Der Export konnte nicht verschickt werden. Bitte fordere ihn erneut an.',
    );
    expect(knopf().disabled).toBe(false);
  });

  it('Stand nicht geladen: Hinweis mit „Erneut versuchen“, Knopf frei', async () => {
    await oeffnen(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(ladefehler()).toContain('Der Stand deines Exports konnte nicht geladen werden.');
    expect(knopf().disabled).toBe(false);

    datenexport.mockReturnValue(of(OFFEN));
    element().querySelector<HTMLButtonElement>('.knopf-text')!.click();
    await zeichnen();
    expect(ladefehler()).toBeNull();
    expect(hinweis()).toContain('Export angefordert.');
  });

  it('fordert an: währenddessen gesperrt, danach Stand aus der Antwort und Toast mit der Adresse', async () => {
    await oeffnen(of(KEINER));
    const antwort = new Subject<DatenexportAntwort>();
    datenexportAnfordern.mockReturnValue(antwort);
    knopf().click();
    await zeichnen();
    expect(knopf().disabled).toBe(true);
    expect(knopf().getAttribute('aria-busy')).toBe('true');

    antwort.next(OFFEN);
    await zeichnen();
    expect(hinweis()).toBe('Export angefordert. Die E-Mail ist unterwegs.');
    expect(knopf().disabled).toBe(true);
    expect(datenexport).toHaveBeenCalledTimes(1);
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'erfolg',
      titel: { schluessel: 'gemeinsam.meldung.datenexport.angefordert' },
      text: {
        schluessel: 'gemeinsam.meldung.datenexport.angefordertText',
        parameter: { email: 'max@beispiel.de' },
      },
    });
  });

  it('fordert bei einem Doppelklick nur einmal an, auch bevor der Knopf gesperrt gezeichnet ist', async () => {
    await oeffnen(of(KEINER));
    datenexportAnfordern.mockReturnValue(new Subject<DatenexportAntwort>());
    knopf().click();
    knopf().click();
    expect(datenexportAnfordern).toHaveBeenCalledTimes(1);
  });

  it('429 EXPORT_ZU_FRUEH: eigener Toast, der Stand lädt neu', async () => {
    await oeffnen(of(KEINER));
    datenexport.mockReturnValue(of(versendet(inStunden(5))));
    datenexportAnfordern.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 429, error: { code: 'EXPORT_ZU_FRUEH' } })),
    );
    knopf().click();
    await zeichnen();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.datenexport.zuFrueh' },
      text: { schluessel: 'gemeinsam.meldung.datenexport.zuFruehText' },
    });
    expect(datenexport).toHaveBeenCalledTimes(2);
    expect(hinweis()).toContain('Ein neuer Export ist ab');
    expect(knopf().disabled).toBe(true);
  });

  it('anderer Fehler: Fehler-Toast, der Knopf bleibt frei', async () => {
    await oeffnen(of(KEINER));
    datenexportAnfordern.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    knopf().click();
    await zeichnen();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.datenexport.fehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(datenexport).toHaveBeenCalledTimes(1);
    expect(knopf().disabled).toBe(false);
  });
});
