import { KategorieAntwort, KategorienutzungAntwort } from '../../../core/api/api';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { anzahlText } from '../../../shared/format/anzahl';
import { Gebucht } from './kategorie-werte';

/** Was die Texte brauchen: Übersetzung, Format für Zahlen und Sprache für Aufzählungen. */
export interface Umgebung {
  text: TextFunktion;
  format: string;
  sprache: string;
}

/**
 * Die Anzahlen der Nutzung, nur die gebuchter Komponenten (Regeln gehören zur Finanzübersicht) und nur, was vorkommt:
 * „36 Buchungen“, „3 Verträge“, „2 Regeln“. {@code dativ} für „Verwendet von 3 Verträgen.“
 */
export function nutzungTexte(
  nutzung: Pick<KategorienutzungAntwort, 'buchungen' | 'vertraege' | 'regeln'>,
  gebucht: Gebucht,
  u: Umgebung,
  dativ = false,
): string[] {
  const zahl = (anzahl: number) => ({ anzahl, zahl: anzahlText(anzahl, u.format) });
  const texte: string[] = [];
  if (gebucht !== 'vertraege' && nutzung.buchungen) {
    texte.push(u.text('einstellungen.kategorien.nutzung.buchungen', zahl(nutzung.buchungen)));
  }
  if (gebucht !== 'finanzen' && nutzung.vertraege) {
    texte.push(
      u.text(
        dativ
          ? 'einstellungen.kategorien.nutzung.vertraegeDativ'
          : 'einstellungen.kategorien.nutzung.vertraege',
        zahl(nutzung.vertraege),
      ),
    );
  }
  if (gebucht !== 'vertraege' && nutzung.regeln) {
    texte.push(u.text('einstellungen.kategorien.nutzung.regeln', zahl(nutzung.regeln)));
  }
  return texte;
}

/** „36 Buchungen und 2 Regeln“ in der Sprache. */
export function aufzaehlung(texte: readonly string[], sprache: string): string {
  return new Intl.ListFormat(sprache, { type: 'conjunction' }).format(texte);
}

/** Unterzeile in der Liste: mit beiden Komponenten die Verwendung, sonst ob es eine Standardkategorie ist. */
export function unterzeile(
  kategorie: KategorieAntwort,
  gebucht: Gebucht,
  text: TextFunktion,
): string {
  if (gebucht !== 'beide') {
    return text(
      kategorie.schluessel
        ? 'einstellungen.kategorien.zeile.standard'
        : 'einstellungen.kategorien.zeile.eigene',
    );
  }
  return text(
    kategorie.fuerBuchungen && kategorie.fuerVertraege
      ? 'einstellungen.kategorien.zeile.fuerBeide'
      : kategorie.fuerBuchungen
        ? 'einstellungen.kategorien.zeile.fuerBuchungen'
        : 'einstellungen.kategorien.zeile.fuerVertraege',
  );
}
