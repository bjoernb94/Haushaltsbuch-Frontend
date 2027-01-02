import { BankkontoDetailsAntwort, Feldfehler } from '../../../core/api/api';
import { Platzhalter } from '../../../core/sprache/schluessel';
import { AUSGABE, EINNAHME, NICHT_IM_AUSZUG } from '../konto/buchung-testdaten';
import { KONTO_DETAILS } from '../konto-formular/konto-testdaten';
import {
  aendernAnfrage,
  beispielBetrag,
  buchungFehlerText,
  BuchungFeld,
  buchungFeld,
  buchungPruefen,
  BuchungWerte,
  erfassenAnfrage,
  heuteIso,
  leereWerte,
  mitKontostandDavor,
  modusVon,
  werteAusBuchung,
  zeitraumMitAuszug,
} from './buchung-werte';

const text = (schluessel: string, platzhalter?: Platzhalter) =>
  platzhalter ? `${schluessel} ${JSON.stringify(platzhalter)}` : schluessel;

const GUELTIG: BuchungWerte = {
  richtung: 'AUSGABE',
  betrag: '42',
  datum: '2026-12-18',
  name: 'Konzertkarten',
  verwendungszweck: '',
  kontostandDavor: null,
  kategorieId: '',
};
const werte = (aenderung: Partial<BuchungWerte>): BuchungWerte => ({ ...GUELTIG, ...aenderung });
const ERSTE: BankkontoDetailsAntwort = { ...KONTO_DETAILS, ersterBuchungstag: null };

const felder = (fehler: Feldfehler[]) => fehler.map((f) => `${f.feld}:${f.code}`);
const fehlerText = (feld: BuchungFeld, fehler: Partial<Feldfehler>, waehrung = 'EUR') =>
  buchungFehlerText(feld, { feld, code: '', parameter: {}, ...fehler }, 'de-DE', waehrung, text);

describe('Buchung: Werte und Anfragen', () => {
  it('öffnet von Hand ganz, aus einem Auszug nur den Namen, berechnete Zeilen gar nicht', () => {
    expect(modusVon(NICHT_IM_AUSZUG)).toBe('hand');
    expect(modusVon(AUSGABE)).toBe('auszug');
    expect(modusVon({ ...AUSGABE, nameAenderbar: false })).toBeNull();
    expect(modusVon({ ...AUSGABE, id: null })).toBeNull();
  });

  it('belegt beim Erfassen Ausgabe und heute vor (BE-3)', () => {
    expect(leereWerte('2026-12-22')).toMatchObject({ richtung: 'AUSGABE', datum: '2026-12-22' });
    expect(heuteIso(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });

  it('zeigt bei einer Buchung aus dem Auszug nur einen eigenen Namen im Feld (BU-5)', () => {
    expect(werteAusBuchung(AUSGABE).name).toBe('Wocheneinkauf');
    expect(werteAusBuchung({ ...AUSGABE, name: AUSGABE.nameLautBank }).name).toBe('');
    expect(werteAusBuchung(NICHT_IM_AUSZUG)).toEqual({
      richtung: 'AUSGABE',
      betrag: '39.90',
      datum: '2026-12-19',
      name: 'Weihnachtsbaum',
      verwendungszweck: '',
      kontostandDavor: null,
      kategorieId: 'k-lebensmittel',
    });
    expect(werteAusBuchung(EINNAHME).kategorieId).toBe('');
  });

  it('fragt nur bei der ersten Buchung nach dem Kontostand davor (BE-6)', () => {
    expect(mitKontostandDavor('neu', ERSTE)).toBe(true);
    expect(mitKontostandDavor('neu', KONTO_DETAILS)).toBe(false);
    expect(mitKontostandDavor('hand', ERSTE)).toBe(false);
  });

  it('findet den Zeitraum mit Auszug, beide Tage eingeschlossen (BE-5)', () => {
    const zeitraeume = [{ von: '2026-11-01', bis: '2026-12-20' }];
    expect(zeitraumMitAuszug('2026-12-20', zeitraeume)).toEqual(zeitraeume[0]);
    expect(zeitraumMitAuszug('2026-11-01', zeitraeume)).toEqual(zeitraeume[0]);
    expect(zeitraumMitAuszug('2026-12-21', zeitraeume)).toBeNull();
    expect(zeitraumMitAuszug('', zeitraeume)).toBeNull();
  });

  it('erfasst mit bereinigten Texten, den Kontostand davor nur bei der ersten Buchung', () => {
    const w = werte({ name: '  Konzertkarten ', verwendungszweck: ' ', kontostandDavor: '-80' });
    expect(erfassenAnfrage(w, true)).toEqual({
      richtung: 'AUSGABE',
      betrag: '42',
      datum: '2026-12-18',
      name: 'Konzertkarten',
      verwendungszweck: null,
      kontostandDavor: '-80',
      kategorieId: null,
    });
    expect(erfassenAnfrage(werte({ kategorieId: 'k1' }), false).kategorieId).toBe('k1');
    expect(erfassenAnfrage(w, false).kontostandDavor).toBeNull();
    expect(erfassenAnfrage(werte({ datum: '', betrag: null }), false)).toMatchObject({
      datum: null,
      betrag: null,
    });
  });

  it('ändert aus einem Auszug nur den Namen, die übrigen Angaben wie geliefert (BU-4)', () => {
    const w = werte({ betrag: '1', datum: '2026-01-01', name: '' });
    expect(aendernAnfrage(w, 'auszug', AUSGABE)).toEqual({
      version: 0,
      richtung: 'AUSGABE',
      betrag: '86.40',
      datum: '2026-12-14',
      name: null,
      verwendungszweck: 'Supermarkt Musterstadt',
      kategorieId: null,
    });
    expect(aendernAnfrage(w, 'hand', { ...NICHT_IM_AUSZUG, version: 4 })).toMatchObject({
      version: 4,
      betrag: '1',
      datum: '2026-01-01',
    });
  });

  it('schickt die Kategorie unverändert wie geliefert, damit ihre Herkunft bleibt (AN-11)', () => {
    const geliefert = werteAusBuchung(AUSGABE);
    expect(aendernAnfrage(geliefert, 'auszug', AUSGABE).kategorieId).toBe('k-lebensmittel');
    expect(aendernAnfrage({ ...geliefert, kategorieId: 'k2' }, 'auszug', AUSGABE).kategorieId).toBe(
      'k2',
    );
    expect(aendernAnfrage({ ...geliefert, kategorieId: '' }, 'hand', AUSGABE).kategorieId).toBe(
      null,
    );
  });
});

describe('Buchung: Prüfung', () => {
  it('ist mit gültigen Werten leer', () => {
    expect(buchungPruefen(GUELTIG, 'neu', KONTO_DETAILS, null)).toEqual([]);
  });

  it('meldet fehlende Pflichtfelder, bei der ersten Buchung auch den Kontostand', () => {
    const leer = werte({ betrag: null, datum: '', name: ' ' });
    expect(felder(buchungPruefen(leer, 'neu', ERSTE, null))).toEqual([
      'betrag:NotNull',
      'datum:NotNull',
      'name:NotNull',
      'kontostandDavor:NotNull',
    ]);
  });

  it('liest „+42“ als Vorzeichen, „-42“ wie das Backend als OhneVorzeichen (BE-4)', () => {
    const plus = werte({ betrag: { lesefehler: 'unlesbar', text: '+42' } });
    // Der erste Fehler am Feld zählt; NotNull kommt danach aus den Feldregeln.
    expect(felder(buchungPruefen(plus, 'neu', KONTO_DETAILS, null))[0]).toBe(
      'betrag:OhneVorzeichen',
    );
    const minus = felder(buchungPruefen(werte({ betrag: '-42' }), 'neu', KONTO_DETAILS, null));
    expect(minus).toContain('betrag:OhneVorzeichen');
  });

  it('prüft die Nachkommastellen der Währung nur ohne anderen Fehler', () => {
    const isk = { ...ERSTE, waehrung: 'ISK' as const };
    expect(
      felder(buchungPruefen(werte({ betrag: '42.5', kontostandDavor: '1.5' }), 'neu', isk, null)),
    ).toEqual(['betrag:Nachkommastellen', 'kontostandDavor:Nachkommastellen']);
    const unlesbar = werte({ kontostandDavor: { lesefehler: 'unlesbar', text: 'x' } });
    expect(felder(buchungPruefen(unlesbar, 'neu', ERSTE, null))).toEqual([
      'kontostandDavor:Unlesbar',
    ]);
  });

  it('verlangt beim Ändern von Hand den Namen, aus einem Auszug nicht', () => {
    const ohneName = werte({ name: '' });
    expect(felder(buchungPruefen(ohneName, 'hand', KONTO_DETAILS, NICHT_IM_AUSZUG))).toEqual([
      'name:NotNull',
    ]);
    expect(buchungPruefen(ohneName, 'auszug', KONTO_DETAILS, AUSGABE)).toEqual([]);
  });

  it('ordnet Pfade den Feldern zu, version hat keines', () => {
    expect(buchungFeld('kontostandDavor')).toBe('kontostandDavor');
    expect(buchungFeld('version')).toBeUndefined();
  });
});

describe('Buchung: Fehlertexte', () => {
  it('Betrag und Kontostand mit Beispiel in Format und Währung', () => {
    expect(beispielBetrag('betrag', 'de-DE', 'EUR')).toBe('42,00');
    expect(beispielBetrag('kontostand', 'en-GB', 'ISK')).toBe('1,250');
    for (const code of ['NotNull', 'Unlesbar', 'Digits', 'Positive']) {
      expect(fehlerText('betrag', { code })).toBe(
        'gemeinsam.zahl.betragUngueltig {"beispiel":"42,00"}',
      );
    }
    expect(fehlerText('kontostandDavor', { code: 'NotNull' })).toBe(
      'finanzen.buchung.fehler.kontostand {"beispiel":"1.250,00"}',
    );
    // Vorzeichen und zwei Nachkommastellen: der allgemeine Text aus core/fehler; ISK ohne Nachkommastellen.
    expect(fehlerText('betrag', { code: 'OhneVorzeichen' })).toBeUndefined();
    expect(
      fehlerText('kontostandDavor', { code: 'Nachkommastellen', parameter: { stellen: 2 } }),
    ).toBeUndefined();
    expect(
      fehlerText('kontostandDavor', { code: 'Nachkommastellen', parameter: { stellen: 0 } }, 'ISK'),
    ).toBe('gemeinsam.zahl.ohneNachkommastellen {"beispiel":"1.234"}');
  });

  it('Datum: leer, Zukunft und vor dem ersten Buchungstag im Format', () => {
    expect(fehlerText('datum', { code: 'NotNull' })).toBe('finanzen.buchung.fehler.datum');
    expect(fehlerText('datum', { code: 'DatumInZukunft' })).toBe('finanzen.buchung.fehler.zukunft');
    expect(
      fehlerText('datum', { code: 'VorErstemBuchungstag', parameter: { ab: '2022-11-01' } }),
    ).toBe('finanzen.buchung.fehler.vorErstemTag {"datum":"01.11.2022"}');
    expect(fehlerText('datum', { code: 'Datum' })).toBeUndefined();
  });

  it('Name nur als Pflicht, sonst der allgemeine Text', () => {
    expect(fehlerText('name', { code: 'NotNull' })).toBe('finanzen.buchung.fehler.name');
    expect(fehlerText('name', { code: 'Size' })).toBeUndefined();
    expect(fehlerText('verwendungszweck', { code: 'Size' })).toBeUndefined();
  });

  it('Kategorie: eine, die es nicht mehr gibt', () => {
    expect(fehlerText('kategorieId', { code: 'Unbekannt' })).toBe(
      'finanzen.buchung.fehler.kategorie',
    );
  });
});
