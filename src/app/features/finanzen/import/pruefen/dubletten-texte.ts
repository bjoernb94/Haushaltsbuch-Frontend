import {
  DubletteAntwort,
  DublettendateiAntwort,
  KontoimportVorschauAntwort,
  NichtGefundeneBuchungAntwort,
} from '../../../../core/api/api';
import { anzahlText } from '../../../../shared/format/anzahl';
import { geldMitVorzeichenText, geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Umgebung } from './vorschau-texte';

// Texte zu Dubletten, nicht gefundenen Buchungen und dem Info-Knopf an „Kontostand danach“ (PR-3, PR-4, PR-10,
// PR-11). Nur formatiert und ausgewählt; Zahlen und Unterschiede kommen fertig vom Backend (ADR 0010).

function anzahl(n: number, u: Umgebung): { anzahl: number; zahl: string } {
  return { anzahl: n, zahl: anzahlText(n, u.format) };
}

/** „45 Dubletten“: alle Dubletten der Dateien zusammen. */
export function dublettenTitel(v: KontoimportVorschauAntwort, u: Umgebung): string {
  const summe = v.dubletten.reduce((n, d) => n + d.dubletten, 0);
  return u.text('finanzen.import.pruefen.dubletten.titel', anzahl(summe, u));
}

/** „45 von 48 Buchungen schon vorhanden“. */
export function umfangText(d: DublettendateiAntwort, u: Umgebung): string {
  return u.text('finanzen.import.pruefen.dubletten.umfang', {
    anzahl: d.buchungen,
    dubletten: anzahlText(d.dubletten, u.format),
    buchungen: anzahlText(d.buchungen, u.format),
  });
}

/** „6 Buchungen anzeigen“ oder „Buchungen ausblenden“. */
export function mehrText(d: DublettendateiAntwort, offen: boolean, u: Umgebung): string {
  return offen
    ? u.text('finanzen.import.pruefen.dubletten.ausblenden')
    : u.text('finanzen.import.pruefen.dubletten.anzeigen', anzahl(d.dubletten, u));
}

export interface DublettenZeile {
  position: number;
  titel: string;
  /** Wo die Buchung schon steht: im Konto, von Hand erfasst oder in einer anderen Datei. */
  herkunft: string;
  auszug: string;
  betrag: string;
  unsicher: boolean;
}

/**
 * Eine Dublette: Titel ist die eigene Bezeichnung der Buchung im Konto, bei einer Buchung aus einer anderen Datei
 * ihr Name laut Bank.
 */
export function dublettenZeile(d: DubletteAntwort, u: Umgebung): DublettenZeile {
  const g = d.gegenstueck;
  const datum = datumText(g.datum, u.format);
  const herkunft = g.dateiname
    ? u.text('finanzen.import.pruefen.dubletten.inDatei', { datei: g.dateiname, datum })
    : g.herkunft === 'VON_HAND'
      ? u.text('finanzen.import.pruefen.dubletten.vonHand', { datum })
      : u.text('finanzen.import.pruefen.dubletten.imKonto', { datum });
  const auszugText = d.nameLautBank ?? d.verwendungszweck ?? '';
  return {
    position: d.position,
    titel: (g.dateiname ? g.nameLautBank : g.name) ?? g.nameLautBank ?? auszugText,
    herkunft,
    auszug: u.text('finanzen.import.pruefen.dubletten.imAuszug', {
      text: auszugText,
      datum: datumText(d.datum, u.format),
    }),
    betrag: geldText(d.betrag, u.waehrung, u.format),
    unsicher: d.treffer !== 'EINDEUTIG',
  };
}

function bezeichnung(n: NichtGefundeneBuchungAntwort): string {
  return n.name ?? n.verwendungszweck ?? '';
}

export interface NichtGefundenZeile {
  id: string;
  titel: string;
  text: string;
  betrag: string;
}

export function nichtGefundenTitel(v: KontoimportVorschauAntwort, u: Umgebung): string {
  return u.text('finanzen.import.pruefen.nichtGefunden.titel', anzahl(v.nichtGefunden.length, u));
}

export function nichtGefundenSatz(v: KontoimportVorschauAntwort, u: Umgebung): string {
  return u.text('finanzen.import.pruefen.nichtGefunden.satz', { anzahl: v.nichtGefunden.length });
}

export function nichtGefundenZeilen(
  v: KontoimportVorschauAntwort,
  u: Umgebung,
): NichtGefundenZeile[] {
  return v.nichtGefunden.map((n) => ({
    id: n.id,
    titel: bezeichnung(n),
    text: u.text('finanzen.import.pruefen.nichtGefunden.erfasst', {
      datum: datumText(n.datum, u.format),
    }),
    betrag: geldText(n.betrag, u.waehrung, u.format),
  }));
}

/**
 * Die Sätze am Info-Knopf von „Kontostand danach“: Weicht er vom Auszug ab (PR-10), der Stand laut Auszug, der
 * Unterschied und die Buchungen von Hand, die ihn machen; bleibt der heutige Kontostand, auch das.
 */
export function danachInfo(v: KontoimportVorschauAntwort, u: Umgebung): string[] {
  const saetze: string[] = [];
  const a = v.abweichungVomAuszug;
  if (a && v.kontostandLautAuszug) {
    const werte = {
      auszug: geldText(v.kontostandLautAuszug, u.waehrung, u.format),
      betrag: geldMitVorzeichenText(a.betrag, u.waehrung, u.format),
    };
    const namen = v.nichtGefunden.filter((n) => n.auswahl === 'BEHALTEN').map(bezeichnung);
    if (namen.length) {
      if (a.weitereVonHand) {
        namen.push(
          u.text('finanzen.import.pruefen.kennzahl.danachWeitere', anzahl(a.weitereVonHand, u)),
        );
      }
      const liste = new Intl.ListFormat(u.sprache, { type: 'conjunction' }).format(namen);
      saetze.push(
        u.text('finanzen.import.pruefen.kennzahl.danachNamen', { ...werte, namen: liste }),
      );
    } else {
      saetze.push(
        u.text('finanzen.import.pruefen.kennzahl.danachAbweichung', {
          ...werte,
          ...anzahl(a.weitereVonHand, u),
        }),
      );
    }
  }
  if (v.kontostandBleibt) {
    saetze.push(u.text('finanzen.import.pruefen.kennzahl.danachBleibt'));
  }
  return saetze;
}
