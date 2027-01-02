import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProfilAntwort } from '../api/api';
import { AuthService } from '../auth/auth.service';
import { Benachrichtigungen } from './benachrichtigungen';
import { Nachricht } from './nachricht';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};
const ERIKA: ProfilAntwort = {
  vorname: 'Erika',
  name: 'Beispiel',
  email: 'erika@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};
const SPEICHER = 'haushaltsbuch.benachrichtigungen';

/** Meldung mit einem Namen als Parameter, um sie im Test zu unterscheiden. */
const n = (name: string): Nachricht => ({
  schluessel: 'gemeinsam.meldung.vertrag.geloescht',
  parameter: { name },
});

describe('Benachrichtigungen', () => {
  const nutzer = signal<ProfilAntwort | null>(MAX);

  function dienst(): Benachrichtigungen {
    const b = TestBed.inject(Benachrichtigungen);
    TestBed.tick();
    return b;
  }

  function anmelden(profil: ProfilAntwort | null): void {
    nutzer.set(profil);
    TestBed.tick();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    nutzer.set(MAX);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { nutzer, angemeldet: computed(() => !!nutzer()) } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('blendet einen Toast ein und legt ihn nach Ablauf ungelesen ins Center', () => {
    const b = dienst();
    b.melden({ art: 'erfolg', titel: n('„Kfz“ wurde gespeichert.') });
    expect(b.toasts()).toHaveLength(1);
    expect(b.toasts()[0].dauer).toBe(5000);

    vi.advanceTimersByTime(4999);
    expect(b.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(b.toasts()).toEqual([]);
    expect(b.eintraege()).toMatchObject([{ titel: n('„Kfz“ wurde gespeichert.'), gelesen: false }]);
    expect(b.ungelesen()).toBe(1);
  });

  it.each([
    ['info', 6000],
    ['warnung', 8000],
    ['fehler', 0],
  ] as const)('zeigt %s %i ms', (art, dauer) => {
    const b = dienst();
    b.melden({ art, titel: n('x') });
    expect(b.toasts()[0].dauer).toBe(dauer);
  });

  it('lässt dauerhafte Meldungen und Fehler stehen, bis man sie schließt; Schließen legt gelesen ab', () => {
    const b = dienst();
    b.melden({ art: 'info', titel: n('Bleibt'), dauerhaft: true });
    b.melden({ art: 'fehler', titel: n('Fehler') });
    vi.advanceTimersByTime(60_000);
    expect(b.toasts().map((t) => t.titel.parameter?.['name'])).toEqual(['Bleibt', 'Fehler']);

    b.schliessen(b.toasts()[1].id);
    expect(b.toasts().map((t) => t.titel.parameter?.['name'])).toEqual(['Bleibt']);
    expect(b.eintraege()).toMatchObject([{ titel: n('Fehler'), gelesen: true }]);
    expect(b.ungelesen()).toBe(0);
  });

  it('mit Aktion steht ein Toast 8 s; die Aktion läuft einmal, der Toast geht ohne Center, abgelaufen ohne Aktion', () => {
    const b = dienst();
    const ausfuehren = vi.fn();
    const aktion = { text: n('Rückgängig'), ausfuehren };
    b.melden({ art: 'erfolg', titel: n('Zugeordnet'), aktion });
    expect(b.toasts()[0].dauer).toBe(8000);

    b.ausfuehren(b.toasts()[0].id);
    b.ausfuehren('unbekannt');
    expect(ausfuehren).toHaveBeenCalledTimes(1);
    expect(b.toasts()).toEqual([]);
    expect(b.eintraege()).toEqual([]);

    b.melden({ art: 'erfolg', titel: n('Abgelaufen'), aktion });
    vi.advanceTimersByTime(8000);
    expect(b.eintraege()).toHaveLength(1);
    expect(b.eintraege()[0]).not.toHaveProperty('aktion');
  });

  it('hält die Zeit an, solange Maus oder Fokus auf dem Toast liegen', () => {
    const b = dienst();
    b.melden({ art: 'erfolg', titel: n('x') });
    const id = b.toasts()[0].id;
    vi.advanceTimersByTime(3000);
    b.anhalten(id);
    vi.advanceTimersByTime(10_000);
    expect(b.toasts()).toHaveLength(1);

    b.fortsetzen(id);
    vi.advanceTimersByTime(1999);
    expect(b.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(b.toasts()).toEqual([]);
  });

  it('zeigt höchstens drei Toasts; ein vierter schiebt den ältesten zeitgesteuerten ins Center', () => {
    const b = dienst();
    b.melden({ art: 'fehler', titel: n('Fehler') });
    b.melden({ art: 'erfolg', titel: n('Eins') });
    b.melden({ art: 'erfolg', titel: n('Zwei') });
    b.melden({ art: 'erfolg', titel: n('Drei') });
    expect(b.toasts().map((t) => t.titel.parameter?.['name'])).toEqual(['Fehler', 'Zwei', 'Drei']);
    expect(b.eintraege()).toMatchObject([{ titel: n('Eins'), gelesen: false }]);

    // Die Zeit des verdrängten läuft ab, ohne ihn ein zweites Mal abzulegen.
    vi.advanceTimersByTime(5000);
    expect(b.eintraege().map((e) => e.titel.parameter?.['name'])).toEqual(['Drei', 'Zwei', 'Eins']);
  });

  it('übergeht Schließen, Anhalten und Fortsetzen unbekannter Toasts; Fortsetzen startet nur einmal', () => {
    const b = dienst();
    b.schliessen('weg');
    b.anhalten('weg');
    b.fortsetzen('weg');
    expect(b.eintraege()).toEqual([]);

    b.melden({ art: 'erfolg', titel: n('x') });
    const id = b.toasts()[0].id;
    vi.advanceTimersByTime(3000);
    b.fortsetzen(id);
    vi.advanceTimersByTime(2000);
    expect(b.toasts()).toEqual([]);
  });

  it('ohne zeitgesteuerten Toast weicht der älteste', () => {
    const b = dienst();
    for (const titel of ['A', 'B', 'C', 'D']) {
      b.melden({ art: 'fehler', titel: n(titel) });
    }
    expect(b.toasts().map((t) => t.titel.parameter?.['name'])).toEqual(['B', 'C', 'D']);
    expect(b.eintraege().map((e) => e.titel.parameter?.['name'])).toEqual(['A']);
  });

  it('hält höchstens 50 Einträge, neueste zuerst', () => {
    const b = dienst();
    for (let i = 0; i < 55; i++) {
      b.melden({ art: 'fehler', titel: n(`M${i}`) });
      b.schliessen(b.toasts()[0].id);
    }
    expect(b.eintraege()).toHaveLength(50);
    expect(b.eintraege()[0].titel).toEqual(n('M54'));
  });

  it('markiert gelesen und entfernt, einzeln und alle', () => {
    const b = dienst();
    for (const titel of ['A', 'B', 'C']) {
      b.melden({ art: 'fehler', titel: n(titel) });
      b.schliessen(b.toasts()[0].id);
    }
    b.alleEntfernen();
    b.melden({ art: 'erfolg', titel: n('A') });
    b.melden({ art: 'erfolg', titel: n('B') });
    vi.advanceTimersByTime(5000);
    expect(b.ungelesen()).toBe(2);

    b.gelesen(b.eintraege()[0].id);
    expect(b.ungelesen()).toBe(1);
    b.alleGelesen();
    expect(b.ungelesen()).toBe(0);
    b.entfernen(b.eintraege()[0].id);
    expect(b.eintraege()).toHaveLength(1);
    b.alleEntfernen();
    expect(b.eintraege()).toEqual([]);
  });

  it('behält Text und Link im Center', () => {
    const b = dienst();
    b.melden({
      art: 'warnung',
      titel: n('Frist'),
      text: n('Bald'),
      link: { ziel: '/vertraege/kfz', text: n('Vertrag ansehen') },
    });
    vi.advanceTimersByTime(8000);
    expect(b.eintraege()[0]).toMatchObject({
      text: n('Bald'),
      link: { ziel: '/vertraege/kfz', text: n('Vertrag ansehen') },
    });
  });

  it('behält die Fehler-ID im Center', () => {
    const b = dienst();
    b.melden({ art: 'fehler', titel: n('Kaputt'), fehlerId: '4bf92f3577b34da6a3ce929d0e0e4736' });
    b.schliessen(b.toasts()[0].id);
    expect(b.eintraege()[0].fehlerId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
  });

  describe('sessionStorage', () => {
    function gespeichert() {
      return JSON.parse(sessionStorage.getItem(SPEICHER) ?? 'null') as {
        nutzer: string;
        eintraege: { titel: Nachricht }[];
      } | null;
    }

    it('speichert das Center mit dem Nutzer und lädt es nach dem Neuladen', () => {
      const b = dienst();
      b.melden({ art: 'erfolg', titel: n('A') });
      vi.advanceTimersByTime(5000);
      expect(gespeichert()).toMatchObject({ nutzer: MAX.email, eintraege: [{ titel: n('A') }] });

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: AuthService, useValue: { nutzer, angemeldet: computed(() => !!nutzer()) } },
        ],
      });
      expect(
        dienst()
          .eintraege()
          .map((e) => e.titel.parameter?.['name']),
      ).toEqual(['A']);
    });

    it('verwirft das Center eines anderen Nutzers', () => {
      sessionStorage.setItem(
        SPEICHER,
        JSON.stringify({ nutzer: ERIKA.email, eintraege: [{ id: 'x', titel: n('Fremd') }] }),
      );
      const b = dienst();
      expect(b.eintraege()).toEqual([]);
      expect(gespeichert()).toBeNull();
    });

    it('speichert Schlüssel und Rohwerte, keinen fertigen Text', () => {
      const b = dienst();
      const titel: Nachricht = {
        schluessel: 'gemeinsam.meldung.vertrag.wiederAufgenommen',
        parameter: { name: 'Kfz', datum: { typ: 'datum', wert: '2026-12-17' } },
      };
      b.melden({ art: 'erfolg', titel });
      vi.advanceTimersByTime(5000);
      expect(gespeichert()?.eintraege[0].titel).toEqual(titel);
      expect(sessionStorage.getItem(SPEICHER)).not.toContain('aufgenommen');
    });

    it('verwirft beim Lesen, was sich nicht anzeigen lässt, auch im Speicher', () => {
      const eintrag = { id: 'x', art: 'erfolg', zeit: 1, gelesen: false, titel: n('Gut') };
      const mitParameter = (parameter: unknown) => ({
        ...eintrag,
        titel: { schluessel: 'gemeinsam.meldung.vertrag.geloescht', parameter },
      });
      const gut = [
        eintrag,
        { ...eintrag, text: { schluessel: 'gemeinsam.meldung.konto.angelegtText' } },
        { ...eintrag, link: { ziel: '/start', text: n('Link') } },
        { ...eintrag, fehlerId: '4bf92f3577b34da6a3ce929d0e0e4736' },
        mitParameter({ name: 3 }),
        mitParameter({ name: { typ: 'datum', wert: '2026-12-17' } }),
        mitParameter({ name: { typ: 'uhrzeit', wert: '2026-12-17T10:00:00.000Z' } }),
        mitParameter({ name: { typ: 'betrag', wert: '-1234.50', waehrung: 'EUR' } }),
        mitParameter({ name: { typ: 'anzahl', wert: 1210 } }),
        mitParameter({ name: { typ: 'text', schluessel: 'gemeinsam.komponente.PORTFOLIO' } }),
      ];
      const schlecht = [
        null,
        'Text',
        // Fertiger Text von früher.
        { ...eintrag, titel: '„Kfz“ wurde gelöscht.' },
        { ...eintrag, text: 'Fertig' },
        { ...eintrag, link: { ziel: '/start', text: 'Ansehen' } },
        { ...eintrag, link: null },
        { ...eintrag, fehlerId: '<b>x</b>' },
        { ...eintrag, fehlerId: 42 },
        { ...eintrag, art: 'neu' },
        { ...eintrag, zeit: 'gestern' },
        { ...eintrag, titel: { schluessel: 'gibt.es.nicht' } },
        // Platzhalter, den der Text verlangt, fehlt.
        mitParameter(undefined),
        mitParameter({ titel: 'Kfz' }),
        mitParameter(null),
        mitParameter({ name: null }),
        mitParameter({ name: { typ: 'neu', wert: 'x' } }),
        mitParameter({ name: { typ: 'datum', wert: '17.12.2026' } }),
        mitParameter({ name: { typ: 'datum', wert: '2026-13-45' } }),
        mitParameter({ name: { typ: 'uhrzeit', wert: 5 } }),
        mitParameter({ name: { typ: 'betrag', wert: '1,5', waehrung: 'EUR' } }),
        mitParameter({ name: { typ: 'betrag', wert: '1.5' } }),
        mitParameter({ name: { typ: 'anzahl', wert: '1210' } }),
        mitParameter({ name: { typ: 'anzahl', wert: 1.5 } }),
        mitParameter({ name: { typ: 'text', schluessel: 'gibt.es.nicht' } }),
      ];
      sessionStorage.setItem(
        SPEICHER,
        JSON.stringify({ nutzer: MAX.email, eintraege: [...schlecht, ...gut] }),
      );
      expect(dienst().eintraege()).toEqual(gut);
      expect(gespeichert()?.eintraege).toEqual(gut);
    });

    it('vergisst bei abgelaufener Sitzung alles Sichtbare, behält es aber für denselben Nutzer', () => {
      const b = dienst();
      b.melden({ art: 'erfolg', titel: n('A') });
      vi.advanceTimersByTime(5000);
      b.melden({ art: 'erfolg', titel: n('B') });

      anmelden(null);
      expect(b.toasts()).toEqual([]);
      expect(b.eintraege()).toEqual([]);

      anmelden(MAX);
      expect(b.eintraege().map((e) => e.titel.parameter?.['name'])).toEqual(['A']);
    });

    it('leert beim Abmelden auch den Speicher', () => {
      const b = dienst();
      b.melden({ art: 'fehler', titel: n('A') });
      b.schliessen(b.toasts()[0].id);
      b.leeren();
      expect(b.eintraege()).toEqual([]);
      expect(gespeichert()).toBeNull();
    });
  });

  describe('vor dem Login', () => {
    beforeEach(() => nutzer.set(null));

    it('ändert das Center ohne Nutzer nur im Speicher des Dienstes, nicht im sessionStorage', () => {
      const b = dienst();
      b.alleEntfernen();
      expect(sessionStorage.getItem(SPEICHER)).toBeNull();
    });

    it('zeigt nur Toasts, 8 s lang, ohne Center', () => {
      const b = dienst();
      b.melden({ art: 'erfolg', titel: n('Du wurdest abgemeldet.') });
      expect(b.toasts()[0]).toMatchObject({ dauer: 8000, vorLogin: true });
      vi.advanceTimersByTime(8000);
      expect(b.toasts()).toEqual([]);
      expect(b.eintraege()).toEqual([]);
    });

    it('lässt einen dauerhaften Toast stehen, bis die Anmeldung gelingt', () => {
      const b = dienst();
      b.melden({ art: 'info', titel: n('Deine Sitzung ist abgelaufen.'), dauerhaft: true });
      vi.advanceTimersByTime(60_000);
      expect(b.toasts()).toHaveLength(1);

      anmelden(MAX);
      expect(b.toasts()).toEqual([]);
      expect(b.eintraege()).toEqual([]);
    });
  });
});
