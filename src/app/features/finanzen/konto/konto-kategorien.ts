import { computed, inject, signal, Signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { BuchungslisteAntwort, KategorieAntwort } from '../../../core/api/api';
import { kategorieName } from '../../../core/kategorien/kategorie-texte';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { FILTER_OHNE } from '../../../shared/kategorieauswahl/kategorieauswahl';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';

/** {@code ?kategorie=}: {@code OHNE} oder die ID einer Kategorie; alles andere gilt als ohne Filter. */
const KATEGORIE =
  /^(OHNE|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

/** Der Filter aus der Adresse, wenn er die Form der API hat; {@code ''}: alle Kategorien. */
export function kategorieAusAdresse(wert: string | undefined): string {
  return wert && KATEGORIE.test(wert) ? wert : '';
}

/** Was {@link kontoKategorien} von der Seite braucht. */
export interface KontoKategorienQuelle {
  /** {@code ?kategorie=} der Adresse, wie der Router ihn bindet. */
  adresse: Signal<string | undefined>;
  /** Jedes Neuladen der Seite (Erneut versuchen) lädt auch den Katalog neu. */
  stand: Signal<number>;
  /** Die Liste des Monats: {@code kategorienImKonto} nennt die Kategorien, die im Konto vorkommen. */
  daten: Signal<BuchungslisteAntwort | null>;
}

/**
 * Kategorien der Kontoseite (AN-15): der Katalog für Filter und Kategoriemenü ({@code GET /api/kategorien}, ADR 0018)
 * samt denen, die das Menü anlegt, und der Filter in der Adresse ({@code ?kategorie=}). Zur Wahl stehen „Alle
 * Kategorien“, „Ohne Kategorie“ und alle für Buchungen; ausgeblendete und solche nur für Verträge nur, wenn sie im
 * Konto noch vorkommen ({@code kategorienImKonto}), ausgeblendete dann mit „(ausgeblendet)“. Eine unbekannte ID
 * (altes Lesezeichen) bleibt stehen, das Backend findet nichts dazu. Der Filter ersetzt den Eintrag im Verlauf wie
 * der Monat. Im Injection-Kontext aufrufen.
 */
export function kontoKategorien(quelle: KontoKategorienQuelle) {
  const service = inject(KategorieService);
  const router = inject(Router);
  const sprache = inject(SpracheZustand);

  const ladung = rxResource({
    params: () => ({ stand: quelle.stand() }),
    stream: () => service.abrufen(),
  });
  const geladene = geladen(ladung);
  /** Im Kategoriemenü angelegt: bleiben, bis die Seite den Katalog neu lädt. */
  const neue = signal<readonly KategorieAntwort[]>([]);
  const katalog = computed<readonly KategorieAntwort[] | null>(() => {
    const alle = geladene();
    return alle ? [...alle, ...neue().filter((n) => !alle.some((k) => k.id === n.id))] : null;
  });

  const wert = computed(() => kategorieAusAdresse(quelle.adresse()));

  const optionen = computed(() => {
    const imKonto = new Set(quelle.daten()?.kategorienImKonto ?? []);
    const gewaehlt = wert();
    return (katalog() ?? []).filter(
      (k) => imKonto.has(k.id) || k.id === gewaehlt || (k.fuerBuchungen && !k.ausgeblendet),
    );
  });

  /** Die gefilterte Kategorie, für die Texte der leeren Zustände; {@code null} ohne Filter, bei „Ohne“ und unbekannt. */
  const kategorie = computed(() => {
    const gewaehlt = wert();
    return (katalog() ?? []).find((k) => k.id === gewaehlt) ?? null;
  });

  return {
    katalog,
    fehler: ladefehler(ladung),
    /** {@code ''}, {@link FILTER_OHNE} oder die ID einer Kategorie. */
    wert,
    /** Für {@code Buchungsfilter.kategorie}. */
    anfrage: computed(() => wert() || undefined),
    ohne: computed(() => wert() === FILTER_OHNE),
    optionen,
    kategorie,
    /** Name der gefilterten Kategorie in der Sprache; {@code null}, wenn es keine gibt. */
    name: computed(() => {
      const k = kategorie();
      return k ? kategorieName(k, sprache.text.bind(sprache)) : null;
    }),

    waehlen(neu: string): void {
      void router.navigate([], {
        queryParams: { kategorie: neu || null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
        scroll: 'manual',
      });
    },

    angelegt(kategorie: KategorieAntwort): void {
      neue.update((liste) => [...liste, kategorie]);
    },
  };
}

export type KontoKategorien = ReturnType<typeof kontoKategorien>;
