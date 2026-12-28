import { BankkontoDetailsAntwort, MonatsbuchungAntwort } from '../../../core/api/api';
import { Format } from '../../../core/sprache/formate';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { anzahlText } from '../../../shared/format/anzahl';
import { geldMitVorzeichenText, geldText } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';

// Sätze der Info-Knöpfe auf der Kontoseite: am Kontostand (KS-9) und am Label „automatisch berechnet“ (BU-6). Nur
// ausgewählt und formatiert; Beträge, Zeiträume und Gründe kommen fertig vom Backend (ADR 0010).

/** Was die Texte zum Formatieren brauchen. */
export interface InfoUmgebung {
  text: TextFunktion;
  format: Format;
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
