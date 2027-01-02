import {
  KontoimportLoeschvorschauAntwort,
  UebernommenerImportAntwort,
} from '../../../core/api/api';
import { dezimalVergleichen } from '../../../core/dezimal/dezimal';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { anzahlText } from '../../../shared/format/anzahl';
import { betragText } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { monatZiffernText } from '../../../shared/format/monat';
import { tagIso } from '../../../shared/format/zeitpunkt';

/** Der Tag der Übernahme in der Zeitzone des Browsers, als ISO-Tag für Text und Meldung („Import vom 20.12.2026“). */
export function importTag(eintrag: UebernommenerImportAntwort): string {
  return tagIso(eintrag.uebernommenAm);
}

/** Nur der Tag, z. B. „20.12.2026“, für Zeile, Rückfrage und Beschriftung des Knopfs. */
export function importDatum(eintrag: UebernommenerImportAntwort, format: string): string {
  return datumText(importTag(eintrag), format);
}

/** „Import vom 20.12.2026“, Titel der Zeile (IL-1). */
export function importTitel(
  eintrag: UebernommenerImportAntwort,
  format: string,
  text: TextFunktion,
): string {
  return text('finanzen.importe.eintrag', { datum: importDatum(eintrag, format) });
}

/** Der Name der einen Datei, sonst „42 Dateien“ (IL-1). */
export function importDateien(
  { dateiname, dateien }: UebernommenerImportAntwort,
  format: string,
  text: TextFunktion,
): string {
  return (
    dateiname ??
    text('finanzen.importe.dateien', { anzahl: dateien, zahl: anzahlText(dateien, format) })
  );
}

/** „7 Buchungen · 12/2026“ bzw. „1.065 Buchungen · 11/2022 – 04/2026“ über mehrere Monate (IL-1). */
export function importUmfang(
  { buchungen, von, bis }: UebernommenerImportAntwort,
  format: string,
  text: TextFunktion,
): string {
  const vonText = monatZiffernText(von, format);
  const bisText = monatZiffernText(bis, format);
  return text('finanzen.importe.umfang', {
    anzahl: buchungen,
    zahl: anzahlText(buchungen, format),
    zeitraum:
      vonText === bisText
        ? vonText
        : text('finanzen.importe.zeitraum', { von: vonText, bis: bisText }),
  });
}

/**
 * Text der Rückfrage (IL-3) mit den Werten vom Backend: was gelöscht wird und was von Hand bleibt, dann beim
 * einzigen Import, dass kein Auszug bleibt, sonst der Kontostand vorher und nachher (er ändert sich nur beim neuesten,
 * IL-6), zuletzt der Hinweis, dass sich die Auszüge neu importieren lassen, mit der Anzahl der Buchungen, deren von Hand
 * gesetzte Kategorie dabei verloren geht. „für alle in deinem Haushalt“ nur bei einem gemeinsamen Konto.
 */
export function importLoeschText(
  vorschau: KontoimportLoeschvorschauAntwort,
  gemeinsam: boolean,
  format: string,
  text: TextFunktion,
): string {
  const { geloeschteBuchungen, wiederhergestellteBuchungen, kontostandVorher, kontostandNachher } =
    vorschau;
  const geloescht = text('finanzen.importe.geloescht', {
    anzahl: geloeschteBuchungen,
    zahl: anzahlText(geloeschteBuchungen, format),
    gemeinsam: gemeinsam ? 'ja' : 'nein',
  });
  const buchungen = wiederhergestellteBuchungen
    ? text('finanzen.importe.satzMitHand', {
        geloescht,
        hand: wiederhergestellteBuchungen,
        handZahl: anzahlText(wiederhergestellteBuchungen, format),
      })
    : text('finanzen.importe.satz', { geloescht });
  let kontostand: string;
  if (vorschau.einzigerImport) {
    kontostand = text('finanzen.importe.einziger');
  } else if (!kontostandNachher) {
    kontostand = text('finanzen.importe.keinKontostand');
  } else if (dezimalVergleichen(kontostandVorher.wert, kontostandNachher.wert) === 0) {
    kontostand = text('finanzen.importe.kontostandGleich');
  } else {
    kontostand = text('finanzen.importe.kontostand', {
      vorher: betragText(kontostandVorher, format),
      nachher: betragText(kontostandNachher, format),
    });
  }
  // Von Hand gesetzte Kategorien kommen mit einem neuen Import nicht zurück (AN-18); ohne sie fehlt der Satz.
  const { kategorienVonHand } = vorschau;
  const neu = kategorienVonHand
    ? text('finanzen.importe.neuImportierenKategorien', {
        anzahl: kategorienVonHand,
        zahl: anzahlText(kategorienVonHand, format),
      })
    : text('finanzen.importe.neuImportieren');
  return [buchungen, kontostand, neu].join(' ');
}
