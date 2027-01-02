import { computed, inject, Signal } from '@angular/core';
import { BuchungslisteAntwort } from '../../../core/api/api';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { anzahlText } from '../../../shared/format/anzahl';
import { monatAus, monatText } from '../../../shared/format/monat';
import { Buchungsfilter } from '../buchung.service';
import { KontoAuswahl } from './konto-auswahl';
import { KontoKategorien } from './konto-kategorien';
import { KontoMonat } from './konto-monat';

/** Was {@link kontoFilterzustaende} von der Seite braucht. */
export interface KontoFilterzustaendeQuelle {
  kategorien: KontoKategorien;
  auswahl: KontoAuswahl;
  wahl: KontoMonat;
  /** Suche oder „Alle zuordnen“; {@code null}: der Monat. */
  filter: Signal<Buchungsfilter | null>;
  suchtext: Signal<string>;
  /** Was die Liste gerade zeigt. */
  liste: Signal<BuchungslisteAntwort | null>;
  /** Treffer der Suche oder von „Alle zuordnen“. */
  treffer: Signal<BuchungslisteAntwort | null>;
  /** Das Konto hat keinen Eintrag (KO-7). */
  leer: Signal<boolean>;
  bearbeitbar: Signal<boolean>;
}

/**
 * Leere Zustände und Hinweise der Kontoseite nach dem Filter nach Kategorie (AN-15): der Monat ohne Treffer („Keine
 * Buchungen in „Lebensmittel“ in diesem Monat“, bei „Ohne Kategorie“ „In diesem Monat ist alles zugeordnet“), „Alles
 * zugeordnet“, wenn im ganzen Konto nichts mehr offen ist, „Im ganzen Konto sind es 7.“ mit „Alle zuordnen“ und der
 * Hinweis auf mehr als 200 Treffer. Im Injection-Kontext aufrufen.
 */
export function kontoFilterzustaende(q: KontoFilterzustaendeQuelle) {
  const sprache = inject(SpracheZustand);
  const format = inject(FormatZustand).aktuell;

  /** Filter „Ohne Kategorie“ ohne Suche, und im ganzen Konto ist nichts mehr offen: das Ziel, kein leerer Monat. */
  const allesZugeordnet = computed(
    () =>
      q.kategorien.ohne() &&
      !q.suchtext().trim() &&
      q.liste()?.anzahlOhneKategorie === 0 &&
      !q.leer(),
  );

  return {
    allesZugeordnet,

    /**
     * Der gewählte Monat ohne Buchungen (oder ohne Treffer des Filters), ohne Suche: Karte mit Hinweis und, am eigenen
     * Konto ohne Filter, dem Weg zum Import.
     */
    leererMonat: computed(() => {
      const monat = q.wahl.monat();
      if (q.filter() || !monat || monat.buchungen.length || allesZugeordnet()) {
        return null;
      }
      const name = q.kategorien.name();
      return {
        id: `monat-${monat.monat}`,
        name: monatText(monatAus(monat.monat), sprache.aktuell()),
        text: q.kategorien.ohne()
          ? sprache.text('finanzen.kontoseite.monatZugeordnet')
          : name
            ? sprache.text('finanzen.kontoseite.monatLeerKategorie', { name })
            : sprache.text('finanzen.kontoseite.monatLeer'),
        mitImport: !q.kategorien.wert(),
      };
    }),

    /** Ohne Treffer: der Satz nach dem Filter. */
    keineTreffer: computed(() => {
      const name = q.kategorien.name();
      return q.kategorien.ohne()
        ? sprache.text('finanzen.kontoseite.keineTrefferOhne')
        : name
          ? sprache.text('finanzen.kontoseite.keineTrefferKategorie', { name })
          : sprache.text('finanzen.kontoseite.keineTreffer');
    }),

    /**
     * Nur im Filter „Ohne Kategorie“ im Monat und nur, wenn es in anderen Monaten weitere offene gibt: wie viele es im
     * ganzen Konto sind, mit „Alle zuordnen“. Ohne Filter nie: Kategorien sind freiwillig (AN-21). Ohne
     * Bearbeitungsrecht fehlt es wie die Mehrfachauswahl.
     */
    imKonto: computed(() => {
      const anzahl = q.wahl.daten()?.anzahlOhneKategorie ?? 0;
      return q.bearbeitbar() &&
        q.kategorien.ohne() &&
        !q.filter() &&
        !q.leer() &&
        anzahl > q.auswahl.anzahlWaehlbar()
        ? sprache.text('finanzen.kontoseite.imKonto', {
            anzahl,
            zahl: anzahlText(anzahl, format()),
          })
        : null;
    }),

    /** Mehr Treffer, als das Backend liefert: Statt zu blättern, bittet die Seite, genauer zu suchen bzw. zuzuordnen. */
    weitereTreffer: computed(() =>
      q.treffer()?.weitereTreffer
        ? sprache.text(
            q.auswahl.alleMonate()
              ? 'finanzen.kontoseite.weitereOhne'
              : 'finanzen.kontoseite.weitereTreffer',
          )
        : null,
    ),
  };
}
