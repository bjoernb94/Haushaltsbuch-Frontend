import {
  AusgelasseneDateiAntwort,
  Dateiergebnis,
  ErgaenzteBuchungAntwort,
  KontoimportVorschauAntwort,
} from '../../../../core/api/api';
import { Schluessel, TextFunktion } from '../../../../core/sprache/schluessel';
import { anzahlText } from '../../../../shared/format/anzahl';
import { geldMitVorzeichenText, geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { monatAus, monatText } from '../../../../shared/format/monat';

// Texte der Vorschau („Import prüfen“) aus der Antwort des Backends. Hier wird nur formatiert und ausgewählt, nichts
// gerechnet (ADR 0010): Beträge, Zeiträume und Zahlen kommen fertig aus der Vorschau.

/** Was die Texte brauchen: Übersetzung, Format der Ziffern, Sprache der Namen, Währung und Bank des Kontos. */
export interface Umgebung {
  text: TextFunktion;
  format: string;
  sprache: string;
  waehrung: string;
  bank: string;
}

export interface Zeile {
  /** Stabil für {@code track}: die Datei oder bei ergänzten Buchungen Herkunft und Tag (je Import eindeutig). */
  id: string;
  titel: string;
  text: string;
}

/** Karte mit Warnzeichen je Zeile: ausgelassene Dateien, Dateien mit abweichendem Endsaldo. */
export interface Gruppe {
  titel: string;
  zeilen: Zeile[];
}

export interface ErgaenztZeile extends Zeile {
  betrag: string;
}

export interface Jahr {
  /** Schlüssel fürs Aufklappen; {@code ohne} für Dateien ohne Tag. */
  id: string;
  jahr: string;
  dateien: string;
  buchungen: string;
  liste: { id: string; name: string; info: string }[];
}

/** Ein Ausgleich, weil nicht alle Buchungen einer Datei gelesen wurden (KS-16). */
function unvollstaendig(e: ErgaenzteBuchungAntwort): boolean {
  return e.herkunft === 'AUSGLEICH' && e.berechnung.grund === 'UNVOLLSTAENDIGER_AUSZUG';
}

function anzahl(n: number, u: Umgebung): { anzahl: number; zahl: string } {
  return { anzahl: n, zahl: anzahlText(n, u.format) };
}

/** „48 von 50 Dateien“, alle gelesen nur „50 Dateien“. */
export function dateienText(v: KontoimportVorschauAntwort, u: Umgebung): string {
  return v.dateienGelesen === v.dateienGesamt
    ? u.text('finanzen.import.pruefen.dateien', anzahl(v.dateienGesamt, u))
    : u.text('finanzen.import.pruefen.dateienVon', {
        anzahl: v.dateienGesamt,
        gelesen: anzahlText(v.dateienGelesen, u.format),
        gesamt: anzahlText(v.dateienGesamt, u.format),
      });
}

/** Monat und Jahr in Ziffern, „11/2022“, wie im Canvas für jedes Format. */
function monatZiffern(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** „11/2022 – 12/2026“, in einem Monat nur „12/2026“; ohne gelesene Buchung {@code null}. */
export function zeitraumText(v: KontoimportVorschauAntwort, u: Umgebung): string | null {
  if (!v.von || !v.bis) {
    return null;
  }
  const von = monatZiffern(v.von);
  const bis = monatZiffern(v.bis);
  return von === bis
    ? von
    : u.text('finanzen.import.pruefen.kennzahl.zeitraumVonBis', { von, bis });
}

function zeitraum(von: string, bis: string, u: Umgebung): { von: string; bis: string } {
  return { von: datumText(von, u.format), bis: datumText(bis, u.format) };
}

function ausgelassenZeile(d: AusgelasseneDateiAntwort, nurEine: boolean, u: Umgebung): Zeile {
  const grund = d.grund as Exclude<Dateiergebnis, 'GELESEN'>;
  const tipp = u.text(`finanzen.import.pruefen.ausgelassen.tipp.${grund}`, { bank: u.bank });
  // Den Zeitraum gibt es nur bei genau einer ausgelassenen Datei; sonst ließe er sich keiner zuordnen.
  const fehlt =
    nurEine && d.fehltVon && d.fehltBis
      ? u.text(
          'finanzen.import.pruefen.ausgelassen.fehltDeshalb',
          zeitraum(d.fehltVon, d.fehltBis, u),
        ) + ' '
      : '';
  return {
    id: d.id,
    titel: u.text(`finanzen.import.pruefen.ausgelassen.${grund}`, { datei: d.name, bank: u.bank }),
    text: fehlt + tipp,
  };
}

/** Auffällige Dateien (PR-2, KS-16): erst die ausgelassenen, dann die mit abweichendem Endsaldo. */
export function auffaellig(v: KontoimportVorschauAntwort, u: Umgebung): Gruppe[] {
  const gruppen: Gruppe[] = [];
  if (v.ausgelassen.length) {
    gruppen.push({
      titel: u.text('finanzen.import.pruefen.ausgelassen.titel', anzahl(v.ausgelassen.length, u)),
      zeilen: v.ausgelassen.map((d) => ausgelassenZeile(d, v.ausgelassen.length === 1, u)),
    });
  }
  const ausgleiche = v.ergaenzt.filter(unvollstaendig);
  if (ausgleiche.length) {
    const ids = ergaenztIds(v);
    gruppen.push({
      titel: u.text('finanzen.import.pruefen.unvollstaendig.titel', anzahl(ausgleiche.length, u)),
      zeilen: ausgleiche.map((e) => ({
        id: ids.get(e)!,
        titel: u.text('finanzen.import.pruefen.unvollstaendig.zeile', {
          datei: e.berechnung.datei ?? '',
        }),
        text: e.betrag
          ? u.text('finanzen.import.pruefen.unvollstaendig.ausgleich', {
              betrag: geldMitVorzeichenText(e.betrag, u.waehrung, u.format),
            })
          : u.text('finanzen.import.pruefen.unvollstaendig.ausgleichOffen'),
      })),
    });
  }
  return gruppen;
}

/**
 * Ergänzte Buchungen haben keine ID: Herkunft und Tag, gezählt, falls an einem Tag zwei Ausgleiche stehen (Endsaldo
 * einer Datei und Anfangssaldo der nächsten). Was davor oder dazwischen dazukommt, ändert die Schlüssel nicht.
 */
function ergaenztIds(v: KontoimportVorschauAntwort): Map<ErgaenzteBuchungAntwort, string> {
  const gezaehlt = new Map<string, number>();
  return new Map(
    v.ergaenzt.map((e) => {
      const basis = `${e.herkunft}-${e.datum}`;
      const n = gezaehlt.get(basis) ?? 0;
      gezaehlt.set(basis, n + 1);
      return [e, n ? `${basis}-${n}` : basis];
    }),
  );
}

function ergaenztText(e: ErgaenzteBuchungAntwort, u: Umgebung): string {
  const datum = datumText(e.datum, u.format);
  const b = e.berechnung;
  const geld = (wert: string) => geldText(wert, u.waehrung, u.format);
  if (e.herkunft === 'ANFANGSBESTAND') {
    if (e.bisherBetrag && e.bisherDatum) {
      return u.text('finanzen.import.pruefen.ergaenzt.bisher', {
        datum,
        betrag: geld(e.bisherBetrag),
        bisherDatum: datumText(e.bisherDatum, u.format),
      });
    }
    if (b.grund === 'AELTESTER_AUSZUG') {
      return u.text('finanzen.import.pruefen.ergaenzt.aeltesterAuszug', { datum });
    }
    return b.saldoDanach
      ? u.text('finanzen.import.pruefen.ergaenzt.eingegeben', {
          datum,
          betrag: geld(b.saldoDanach),
        })
      : u.text('finanzen.import.pruefen.ergaenzt.eingegebenOffen', { datum });
  }
  if (b.grund === 'UNVOLLSTAENDIGER_AUSZUG') {
    return u.text('finanzen.import.pruefen.ergaenzt.unvollstaendig', { datei: b.datei ?? '' });
  }
  const luecke = b.fehltVon && b.fehltBis ? zeitraum(b.fehltVon, b.fehltBis, u) : null;
  if (b.grund === 'FEHLENDE_AUSZUEGE' && luecke && b.saldoDavor && b.saldoDanach) {
    return u.text('finanzen.import.pruefen.ergaenzt.fehlend', {
      ...luecke,
      davor: geld(b.saldoDavor),
      danach: geld(b.saldoDanach),
    });
  }
  return luecke
    ? u.text('finanzen.import.pruefen.ergaenzt.luecke', luecke)
    : u.text('finanzen.import.pruefen.ergaenzt.vergleich');
}

/** „Automatisch ergänzt“: Anfangsbestand und Ausgleiche, benannt wie auf der Kontoseite. */
export function ergaenztZeilen(v: KontoimportVorschauAntwort, u: Umgebung): ErgaenztZeile[] {
  const ids = ergaenztIds(v);
  return v.ergaenzt.map((e) => ({
    id: ids.get(e)!,
    titel:
      e.herkunft === 'ANFANGSBESTAND'
        ? u.text('finanzen.import.pruefen.ergaenzt.anfangsbestand')
        : u.text('finanzen.import.pruefen.ergaenzt.ausgleich', {
            monat: monatText(monatAus(e.datum), u.sprache),
          }),
    text: ergaenztText(e, u),
    betrag: !e.betrag
      ? u.text('finanzen.import.pruefen.ergaenzt.offen')
      : e.herkunft === 'ANFANGSBESTAND'
        ? geldText(e.betrag, u.waehrung, u.format)
        : geldMitVorzeichenText(e.betrag, u.waehrung, u.format),
  }));
}

/**
 * Der Satz unter „Automatisch ergänzt“: nur ein Anfangsbestand (mit bisherigem Wert: ältere Auszüge), nur Ausgleiche
 * zum Vergleich mit der Banking-App, nur Ausgleiche unvollständig gelesener Dateien, sonst der allgemeine.
 */
export function ergaenztSatz(v: KontoimportVorschauAntwort): Schluessel {
  const e = v.ergaenzt;
  if (e.length === 1 && e[0].herkunft === 'ANFANGSBESTAND') {
    return e[0].bisherDatum
      ? 'finanzen.import.pruefen.ergaenzt.satz.aelter'
      : 'finanzen.import.pruefen.ergaenzt.satz.erste';
  }
  const alle = (grund: string) =>
    e.length > 0 && e.every((a) => a.herkunft === 'AUSGLEICH' && a.berechnung.grund === grund);
  if (alle('EINGEGEBENER_KONTOSTAND')) {
    return 'finanzen.import.pruefen.ergaenzt.satz.vergleich';
  }
  if (alle('UNVOLLSTAENDIGER_AUSZUG')) {
    return 'finanzen.import.pruefen.ergaenzt.satz.unvollstaendig';
  }
  return 'finanzen.import.pruefen.ergaenzt.satz.allgemein';
}

/** „Gelesene Dateien“ nach Jahren, neuestes zuerst; je Datei ihre Buchungen oder kurz, warum sie fehlt. */
export function jahre(v: KontoimportVorschauAntwort, u: Umgebung): Jahr[] {
  const buchungen = (n: number) => u.text('finanzen.import.pruefen.jahre.buchungen', anzahl(n, u));
  return v.jahre.map((j) => ({
    id: j.jahr === null ? 'ohne' : String(j.jahr),
    jahr: j.jahr === null ? u.text('finanzen.import.pruefen.jahre.ohneJahr') : String(j.jahr),
    dateien: u.text('finanzen.import.pruefen.dateien', anzahl(j.dateien, u)),
    buchungen: buchungen(j.buchungen),
    liste: j.eintraege.map((d) => ({
      id: d.id,
      name: d.name,
      info:
        d.ergebnis === 'GELESEN'
          ? buchungen(d.buchungen)
          : u.text(`finanzen.import.pruefen.ausgelassen.kurz.${d.ergebnis}`),
    })),
  }));
}
