import {
  BankkontoDetailsAntwort,
  BuchungsmonatAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { Format } from '../../../core/sprache/formate';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { anzahlText } from '../../../shared/format/anzahl';
import { geldMitVorzeichenText, geldText } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { monatAus, monatText, monatZiffernText } from '../../../shared/format/monat';

// Sätze der Info-Knöpfe auf der Kontoseite: am Kontostand (KS-9), an Einnahmen und Ausgaben (KO-8) und am Label
// „automatisch berechnet“ (BU-6). Nur ausgewählt und formatiert; Beträge, Zeiträume und Gründe kommen fertig vom
// Backend (ADR 0010).

/** Was die Texte zum Formatieren brauchen. */
export interface InfoUmgebung {
  text: TextFunktion;
  format: Format;
  /** Für Monatsnamen („März 2024“): sie folgen der Sprache, nicht dem Format. */
  sprache: string;
  waehrung: string;
}

/**
 * Am Kontostand: der Betrag laut Auszug und die Buchungen von Hand, um die er abweicht; ohne Auszug, woraus er
 * berechnet ist. Ohne Abweichung keine Sätze, dann gibt es keinen Knopf.
 */
export function kontostandInfo(konto: BankkontoDetailsAntwort, u: InfoUmgebung): string[] {
  const lautAuszug = konto.kontostandLautAuszug;
  const abweichung = konto.abweichungVomAuszug;
  if (!lautAuszug) {
    return konto.eingegebenerKontostand && konto.buchungenVonHand
      ? [u.text('finanzen.kontoseite.kontostandInfo.ohneAuszug')]
      : [];
  }
  if (!abweichung) {
    return [];
  }
  const saetze = [
    u.text('finanzen.kontoseite.kontostandInfo.lautAuszug', {
      datum: datumText(lautAuszug.datum, u.format),
      betrag: geldText(lautAuszug.betrag, u.waehrung, u.format),
    }),
  ];
  if (abweichung.nichtImAuszug) {
    saetze.push(
      u.text('finanzen.kontoseite.kontostandInfo.nichtImAuszug', {
        betrag: geldMitVorzeichenText(abweichung.nichtImAuszug, u.waehrung, u.format),
      }),
    );
  }
  if (abweichung.vonHandNachStand) {
    saetze.push(
      u.text('finanzen.kontoseite.kontostandInfo.vonHandNachStand', {
        anzahl: konto.buchungenVonHand,
        zahl: anzahlText(konto.buchungenVonHand, u.format),
        betrag: geldMitVorzeichenText(abweichung.vonHandNachStand, u.waehrung, u.format),
      }),
    );
  }
  return saetze;
}

/** Eine Kennzahl mit Beschriftung, Wert ({@code null}: „–“) und den Sätzen ihres Info-Knopfs. */
export interface Kennzahl {
  titel: string;
  wert: string | null;
  info: string[];
}

/**
 * Einnahmen und Ausgaben des gezeigten Monats, z. B. „Ausgaben 03/2024“ (KO-8); Monat und Beträge, beide positiv, vom
 * Backend. Im laufenden Monat (ob er es ist, sagt {@code laufenderMonat} vom Backend) gilt „bis heute“, mit Auszug
 * dazu der Hinweis, dass danach Gebuchtes fehlt; in einem vergangenen alle Buchungen des Monats. Ohne Eintrag im Konto
 * ({@code monat} {@code null}) „–“ (KO-9).
 */
export function bilanzKennzahlen(
  monat: BuchungsmonatAntwort | null,
  laufenderMonat: string,
  konto: Pick<BankkontoDetailsAntwort, 'stand'>,
  u: InfoUmgebung,
): { einnahmen: Kennzahl; ausgaben: Kennzahl } {
  if (!monat) {
    const info = [u.text('finanzen.kontoseite.bilanz.info.ohneBuchungen')];
    return {
      einnahmen: { titel: u.text('finanzen.kontoseite.bilanz.einnahmen'), wert: null, info },
      ausgaben: { titel: u.text('finanzen.kontoseite.bilanz.ausgaben'), wert: null, info },
    };
  }
  const ziffern = monatZiffernText(monat.monat, u.format);
  const zeitraum =
    monat.monat === laufenderMonat
      ? [
          u.text('finanzen.kontoseite.bilanz.info.monat'),
          ...(konto.stand
            ? [
                u.text('finanzen.kontoseite.bilanz.info.nachStand', {
                  datum: datumText(konto.stand, u.format),
                }),
              ]
            : []),
        ]
      : [
          u.text('finanzen.kontoseite.bilanz.info.vergangen', {
            monat: monatText(monatAus(monat.monat), u.sprache),
          }),
        ];
  return {
    einnahmen: {
      titel: u.text('finanzen.kontoseite.bilanz.einnahmenMonat', { monat: ziffern }),
      wert: geldText(monat.einnahmen, u.waehrung, u.format),
      info: [...zeitraum, u.text('finanzen.kontoseite.bilanz.info.umbuchungenVon')],
    },
    ausgaben: {
      titel: u.text('finanzen.kontoseite.bilanz.ausgabenMonat', { monat: ziffern }),
      wert: geldText(monat.ausgaben, u.waehrung, u.format),
      info: [...zeitraum, u.text('finanzen.kontoseite.bilanz.info.umbuchungenAuf')],
    },
  };
}

/**
 * Am Label „automatisch berechnet“ je Grund (BU-6): woher der Anfangsbestand kommt bzw. welchen Unterschied der
 * Ausgleich ausgleicht. Ohne Berechnung keine Sätze.
 */
export function berechnungInfo(b: MonatsbuchungAntwort, u: InfoUmgebung): string[] {
  const r = b.berechnung;
  if (!r) {
    return [];
  }
  const geld = (wert: string) => geldText(wert, u.waehrung, u.format);
  const luecke =
    r.fehltVon && r.fehltBis
      ? [
          u.text('finanzen.kontoseite.info.luecke', {
            von: datumText(r.fehltVon, u.format),
            bis: datumText(r.fehltBis, u.format),
          }),
        ]
      : [];
  if (b.herkunft === 'ANFANGSBESTAND') {
    return r.grund === 'EINGEGEBENER_KONTOSTAND'
      ? [
          u.text('finanzen.kontoseite.info.eingegebenerKontostand'),
          u.text('finanzen.kontoseite.info.aeltereAuszuege'),
        ]
      : [
          r.datei
            ? u.text('finanzen.kontoseite.info.aeltesterAuszug', { datei: r.datei })
            : u.text('finanzen.kontoseite.info.aeltesterAuszugOhneDatei'),
          u.text('finanzen.kontoseite.info.aeltereAuszuegeAnpassen'),
        ];
  }
  switch (r.grund) {
    case 'FEHLENDE_AUSZUEGE': {
      const salden =
        r.saldoDavor && r.saldoDanach
          ? [
              u.text('finanzen.kontoseite.info.salden', {
                davor: geld(r.saldoDavor),
                danach: geld(r.saldoDanach),
              }),
            ]
          : [];
      return [
        [...luecke, ...salden, u.text('finanzen.kontoseite.info.gleichtAus')].join(' '),
        u.text('finanzen.kontoseite.info.fehlendImportieren'),
      ];
    }
    case 'EINGEGEBENER_KONTOSTAND':
      return [
        [...luecke, u.text('finanzen.kontoseite.info.eingegebenGleichtAus')].join(' '),
        u.text('finanzen.kontoseite.info.eingegebenImportieren'),
      ];
    case 'UNVOLLSTAENDIGER_AUSZUG':
      return [
        r.datei
          ? u.text('finanzen.kontoseite.info.unvollstaendig', { datei: r.datei })
          : u.text('finanzen.kontoseite.info.unvollstaendigOhneDatei'),
      ];
    default:
      return [];
  }
}
