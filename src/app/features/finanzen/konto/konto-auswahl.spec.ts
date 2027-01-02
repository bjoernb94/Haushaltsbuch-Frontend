import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import {
  BuchungsmonatAntwort,
  KategorieAntwort,
  SammelzuordnungAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen, Meldung } from '../../../core/benachrichtigungen/benachrichtigungen';
import { testKategorie } from '../../../core/kategorien/kategorie-testdaten';
import { BuchungService } from '../buchung.service';
import {
  ANFANGSBESTAND,
  AUSGABE,
  buchungsmonat,
  EINNAHME,
  NICHT_IM_AUSZUG,
} from './buchung-testdaten';
import { kontoAuswahl } from './konto-auswahl';

const LEBENSMITTEL = testKategorie({
  id: 'k-lebensmittel',
  schluessel: 'LEBENSMITTEL',
  name: null,
});
const OFFEN = { ...AUSGABE, id: 'b-offen', kategorie: null, kategorieHerkunft: null };

function problem(status: number, code: string) {
  return new HttpErrorResponse({ status, error: { code } });
}

describe('kontoAuswahl', () => {
  const melden = vi.fn<(m: Meldung) => void>();
  const neuLaden = vi.fn();
  const zuordnen = vi.fn<(...a: unknown[]) => Observable<SammelzuordnungAntwort>>();
  const zuruecknehmen = vi.fn<(...a: unknown[]) => Observable<void>>();

  function aufbauen(
    monate: BuchungsmonatAntwort[] = [
      buchungsmonat('2026-12', [ANFANGSBESTAND, NICHT_IM_AUSZUG, AUSGABE, OFFEN]),
    ],
    ohne = false,
  ) {
    melden.mockReset();
    neuLaden.mockReset();
    zuordnen.mockReset();
    zuruecknehmen.mockReset();
    zuordnen.mockReturnValue(of({ zuordnungId: 'z-1', anzahl: 2 }));
    zuruecknehmen.mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      providers: [
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: BuchungService, useValue: { zuordnen, zuruecknehmen } },
      ],
    });
    const quelle = {
      id: signal('haushalt'),
      monate: signal<readonly BuchungsmonatAntwort[]>(monate),
      ohne: signal(ohne),
      katalog: signal<readonly KategorieAntwort[] | null>([LEBENSMITTEL]),
      laedt: signal(false),
      neuLaden,
    };
    const auswahl = TestBed.runInInjectionContext(() => kontoAuswahl(quelle));
    TestBed.tick();
    return { auswahl, quelle };
  }

  /** Die Aktion des zuletzt gemeldeten Toasts. */
  const aktion = () => melden.mock.calls.at(-1)![0].aktion!;

  it('wählt nur gespeicherte Buchungen, ohne Anfangsbestand; „Alle“ und „Keine“ für die Ansicht', () => {
    const { auswahl } = aufbauen();
    expect(auswahl.zustand(AUSGABE)).toBeNull();
    auswahl.starten(AUSGABE.id!);
    expect(auswahl.aktiv()).toBe(true);
    expect(auswahl.zustand(AUSGABE)).toBe(true);
    expect(auswahl.zustand(OFFEN)).toBe(false);
    expect(auswahl.anzahlWaehlbar()).toBe(3);

    auswahl.umschalten(OFFEN.id!);
    auswahl.umschalten(AUSGABE.id!);
    expect(auswahl.anzahl()).toBe(1);
    auswahl.alle(true);
    expect(auswahl.anzahl()).toBe(3);
    auswahl.alle(false);
    expect(auswahl.anzahl()).toBe(0);
  });

  it('setzt den Fokus nach dem Rendern auf das erste Kästchen, ohne wählbare auf nichts', async () => {
    const { auswahl, quelle } = aufbauen();
    const kaestchen = document.body.appendChild(document.createElement('input'));
    kaestchen.id = `wahl-${NICHT_IM_AUSZUG.id}`;
    auswahl.starten();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(document.activeElement).toBe(kaestchen);
    kaestchen.remove();

    auswahl.beenden();
    quelle.monate.set([buchungsmonat('2026-12', [ANFANGSBESTAND])]);
    auswahl.starten();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(auswahl.aktiv()).toBe(false);
  });

  it('kennt die gemeinsame Richtung, bei beiden keine', () => {
    const { auswahl } = aufbauen([buchungsmonat('2026-12', [AUSGABE, EINNAHME])]);
    auswahl.starten(AUSGABE.id!);
    expect(auswahl.art()).toBe('AUSGABE');
    auswahl.umschalten(EINNAHME.id!);
    expect(auswahl.art()).toBeNull();
  });

  it('ordnet zu, meldet Anzahl und Kategorie mit „Rückgängig“ und beendet im Monat', () => {
    const { auswahl } = aufbauen();
    auswahl.starten(AUSGABE.id!);
    auswahl.umschalten(OFFEN.id!);
    auswahl.zuordnen(LEBENSMITTEL.id);
    expect(zuordnen).toHaveBeenCalledWith('haushalt', [AUSGABE.id, OFFEN.id], LEBENSMITTEL.id);
    expect(melden.mock.calls[0][0]).toMatchObject({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.buchungen.zugeordnet',
        parameter: { anzahl: 2, zahl: { typ: 'anzahl', wert: 2 } },
      },
      aktion: { text: { schluessel: 'gemeinsam.meldung.buchungen.rueckgaengig' } },
    });
    expect(auswahl.aktiv()).toBe(false);
    expect(neuLaden).toHaveBeenCalledOnce();
  });

  it('„Ohne Kategorie lassen“ meldet neutral', () => {
    const { auswahl } = aufbauen();
    auswahl.starten(AUSGABE.id!);
    auswahl.zuordnen(null);
    expect(melden.mock.calls[0][0].titel.schluessel).toBe(
      'gemeinsam.meldung.buchungen.ohneKategorie',
    );
  });

  it('läuft im Filter „Ohne Kategorie“ weiter, bis die neu geladene Ansicht nichts Offenes mehr zeigt', () => {
    const { auswahl, quelle } = aufbauen(
      [buchungsmonat('2026-12', [OFFEN, NICHT_IM_AUSZUG])],
      true,
    );
    auswahl.starten(OFFEN.id!);
    quelle.laedt.set(true);
    auswahl.zuordnen(LEBENSMITTEL.id);
    expect(auswahl.aktiv()).toBe(true);
    expect(auswahl.anzahl()).toBe(0);

    quelle.monate.set([buchungsmonat('2026-12', [NICHT_IM_AUSZUG])]);
    quelle.laedt.set(false);
    TestBed.tick();
    expect(auswahl.aktiv()).toBe(true);

    quelle.monate.set([buchungsmonat('2026-12', [])]);
    TestBed.tick();
    expect(auswahl.aktiv()).toBe(false);
  });

  it('„Alle zuordnen“ zeigt alle Monate, Beenden führt zurück', () => {
    const { auswahl } = aufbauen(undefined, true);
    auswahl.alleZuordnen();
    expect(auswahl.aktiv()).toBe(true);
    expect(auswahl.alleMonate()).toBe(true);
    auswahl.beenden();
    expect(auswahl.alleMonate()).toBe(false);
    expect(auswahl.aktiv()).toBe(false);
  });

  it('sendet nichts ohne Wahl und nicht doppelt', () => {
    const { auswahl } = aufbauen();
    const antwort = new Subject<SammelzuordnungAntwort>();
    zuordnen.mockReturnValue(antwort);
    auswahl.starten();
    auswahl.zuordnen(LEBENSMITTEL.id);
    expect(zuordnen).not.toHaveBeenCalled();
    auswahl.umschalten(AUSGABE.id!);
    auswahl.zuordnen(LEBENSMITTEL.id);
    auswahl.zuordnen(LEBENSMITTEL.id);
    expect(zuordnen).toHaveBeenCalledOnce();
    expect(auswahl.sendet()).toBe(true);
  });

  it('eine Buchung gibt es nicht mehr (404): Info, neu laden, die Auswahl bleibt; sonst Fehler-Toast', () => {
    const { auswahl } = aufbauen();
    zuordnen.mockReturnValue(throwError(() => problem(404, 'NICHT_GEFUNDEN')));
    auswahl.starten(AUSGABE.id!);
    auswahl.zuordnen(LEBENSMITTEL.id);
    expect(melden.mock.calls[0][0]).toEqual({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.buchungen.zuordnenVeraltet' },
    });
    expect(neuLaden).toHaveBeenCalledOnce();
    expect(auswahl.aktiv()).toBe(true);
    expect(auswahl.anzahl()).toBe(1);

    zuordnen.mockReturnValue(throwError(() => problem(500, 'INTERNER_FEHLER')));
    auswahl.zuordnen(LEBENSMITTEL.id);
    expect(melden.mock.calls[1][0]).toMatchObject({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.buchungen.zuordnenFehler' },
    });
    expect(auswahl.sendet()).toBe(false);
  });

  it('„Rückgängig“ nimmt zurück; 404 meldet Info, anderes einen Fehler', () => {
    const { auswahl } = aufbauen();
    auswahl.starten(AUSGABE.id!);
    auswahl.zuordnen(LEBENSMITTEL.id);
    const rueckgaengig = aktion();
    neuLaden.mockReset();

    rueckgaengig.ausfuehren();
    expect(zuruecknehmen).toHaveBeenCalledWith('haushalt', 'z-1');
    expect(melden.mock.calls.at(-1)![0].titel.schluessel).toBe(
      'gemeinsam.meldung.buchungen.zurueckgenommen',
    );
    expect(neuLaden).toHaveBeenCalledOnce();

    zuruecknehmen.mockReturnValue(throwError(() => problem(404, 'NICHT_GEFUNDEN')));
    rueckgaengig.ausfuehren();
    expect(melden.mock.calls.at(-1)![0]).toEqual({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.buchungen.nichtZuruecknehmbar' },
    });
    expect(neuLaden).toHaveBeenCalledTimes(2);

    zuruecknehmen.mockReturnValue(throwError(() => problem(500, 'INTERNER_FEHLER')));
    rueckgaengig.ausfuehren();
    expect(melden.mock.calls.at(-1)![0]).toMatchObject({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.buchungen.zuruecknehmenFehler' },
    });
    expect(neuLaden).toHaveBeenCalledTimes(2);
  });
});
