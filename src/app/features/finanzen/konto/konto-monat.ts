import { computed, effect, inject, linkedSignal, signal, Signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { BuchungslisteAntwort, BuchungsmonatAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { monatAus, monatText } from '../../../shared/format/monat';
import { imZeitraum, Monat, monatPlus } from '../../../shared/monatswahl/monate';
import { geladen, Ladefehler, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BuchungService } from '../buchung.service';
import { Blaetterrichtung } from './konto-wischen';

/** Erst so lange nach dem Wechsel dimmt der alte Monat ab; schnelle Antworten flackern so nicht. */
export const DIMMEN_NACH = 300;

/** {@code ?monat=JJJJ-MM}; alles andere gilt als ohne Angabe, also der laufende Monat. */
const MONAT = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Der Monat aus der Adresse, wenn er die Form {@code JJJJ-MM} hat. */
export function monatAusAdresse(wert: string | undefined): Monat | null {
  return wert && MONAT.test(wert) ? wert : null;
}

/** Was {@link kontoMonat} von der Seite braucht. */
export interface KontoMonatQuelle {
  id: Signal<string>;
  /** Jedes Neuladen der Seite (Erneut versuchen, nach einer Änderung) zählt hoch. */
  stand: Signal<number>;
  /** {@code ?monat=} der Adresse, wie der Router ihn bindet. */
  adresse: Signal<string | undefined>;
  /** Nach einer Änderung, bis alles neu geladen ist: Die Adresse folgt erst danach (der Dialog schließt noch). */
  wartet: Signal<boolean>;
  /** Filter nach Kategorie ({@code ?kategorie=}); ändert nie den Monat, nur seine Buchungen. */
  kategorie: Signal<string | undefined>;
}

/**
 * Der Monat der Kontoseite (KO-12): welcher gewählt ist, wie er lädt und wie er in der Adresse steht. Ohne Angabe der
 * laufende Monat, welcher das ist, sagt das Backend. Die Monatswahl zeigt eine Wahl sofort ({@link gewaehlt}); Kennzahlen
 * und Liste bleiben beim alten Monat ({@link daten}), bis der neue da ist, nach {@link DIMMEN_NACH} gedimmt. Eine
 * neue Wahl verwirft die Anfrage der vorigen (rxResource), so zählt bei schnellem Blättern nur die letzte.
 *
 * Die Adresse folgt jeder Wahl und ersetzt dabei den Eintrag im Verlauf: Zurück verlässt die Seite. Nennt das Backend
 * einen anderen Monat (vor dem ersten oder nach dem letzten wählbaren), übernimmt die Adresse ihn. Scheitert ein
 * Wechsel oder das Neuladen nach einer Änderung, meldet ein Toast es, Monatswahl und Adresse gehen zum gezeigten Monat
 * zurück; ohne ihn (erstes Laden) zeigt die Seite den Ladefehler ({@link fehler}). Im Injection-Kontext aufrufen.
 */
export function kontoMonat(quelle: KontoMonatQuelle) {
  const buchungen = inject(BuchungService);
  const router = inject(Router);
  const benachrichtigungen = inject(Benachrichtigungen);
  const sprache = inject(SpracheZustand);

  /** Was die Seite zuletzt selbst in die Adresse geschrieben hat; dem folgen die Monate nicht noch einmal. */
  let geschrieben: Monat | null | undefined;
  /**
   * Die Adresse gilt, wenn sie sich von außen ändert (Link, Zurück, erstes Laden); nicht, solange nach einer Änderung
   * der Dialog schließt (dann steht dort kurz der vorige Monat).
   */
  const ausAdresse = {
    source: () => monatAusAdresse(quelle.adresse()),
    computation: (wert: Monat | null, vorher?: { value: Monat | null }) =>
      vorher && (untracked(quelle.wartet) || wert === geschrieben) ? vorher.value : wert,
  };
  /** Was die Monatswahl zeigt; {@code null}: der laufende, bis das Backend ihn nennt. */
  const gewaehlt = linkedSignal(ausAdresse);
  /** Was zuletzt angefragt wurde; nach einem gescheiterten Wechsel bleibt es stehen, ohne erneut zu laden. */
  const angefragt = linkedSignal(ausAdresse);
  /** Derselbe Monat noch einmal, nach einem Fehler: zählt hoch und lädt neu. */
  const versuch = signal(0);
  /** Nach einer Wahl im Baustein: der Monat wird angesagt, sobald er geladen ist. */
  const ansagen = signal(false);
  const ansage = signal('');
  const gedimmt = signal(false);

  const ladung = rxResource({
    params: () => ({
      id: quelle.id(),
      stand: quelle.stand(),
      versuch: versuch(),
      monat: angefragt(),
      kategorie: quelle.kategorie(),
    }),
    stream: ({ params }) =>
      buchungen.auflisten(params.id, {
        monat: params.monat ?? undefined,
        kategorie: params.kategorie,
      }),
  });
  /** Der zuletzt geladene Monat; bleibt stehen, während ein anderer lädt oder nachdem er gescheitert ist. */
  const daten: Signal<BuchungslisteAntwort | null> = geladen(ladung);
  /** Der gezeigte Monat; {@code null} ohne Eintrag im Konto (KO-7) oder vor dem ersten Laden. */
  const monat: Signal<BuchungsmonatAntwort | null> = computed(() => daten()?.monate[0] ?? null);
  const ladeFehler = ladefehler(ladung);

  function adresseSetzen(wert: Monat | null): void {
    geschrieben = wert;
    void router.navigate([], {
      queryParams: { monat: wert },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      scroll: 'manual',
    });
  }

  // Geladen: einen anderen Monat als den angefragten (Grenze) in Monatswahl und Adresse übernehmen, ansagen.
  effect(() => {
    if (ladung.status() !== 'resolved' || quelle.wartet()) {
      return;
    }
    const antwort = ladung.value();
    untracked(() => {
      const geladenerMonat = antwort?.monate[0];
      if (!geladenerMonat) {
        return;
      }
      const roh = quelle.adresse();
      if (angefragt() !== null && angefragt() !== geladenerMonat.monat) {
        gewaehlt.set(geladenerMonat.monat);
        adresseSetzen(geladenerMonat.monat);
      } else if (roh !== undefined && monatAusAdresse(roh) === null) {
        adresseSetzen(null);
      }
      if (ansagen()) {
        ansagen.set(false);
        const name = monatText(monatAus(geladenerMonat.monat), sprache.aktuell());
        ansage.set(
          geladenerMonat.buchungen.length
            ? name
            : sprache.text('finanzen.kontoseite.ansageLeer', { monat: name }),
        );
      }
    });
  });

  // Ein Wechsel ist gescheitert: Toast, Monatswahl und Adresse zurück zum gezeigten Monat, ohne ihn neu zu laden.
  effect(() => {
    if (ladung.status() !== 'error') {
      return;
    }
    untracked(() => {
      const zeigt = monat()?.monat;
      if (!zeigt) {
        return;
      }
      ansagen.set(false);
      fehlerMelden(
        benachrichtigungen,
        { schluessel: 'gemeinsam.meldung.buchungen.monatFehler' },
        ladung.error(),
      );
      gewaehlt.set(zeigt);
      adresseSetzen(zeigt);
    });
  });

  // Der alte Monat bleibt stehen und dimmt erst nach einer Weile ab.
  effect((onCleanup) => {
    if (!ladung.isLoading() || !untracked(daten)) {
      gedimmt.set(false);
      return;
    }
    const zeitgeber = setTimeout(() => gedimmt.set(true), DIMMEN_NACH);
    onCleanup(() => clearTimeout(zeitgeber));
  });

  const aktuell = computed(() => gewaehlt() ?? monat()?.monat ?? null);

  /** Wahl im Baustein oder Wischen: sofort zeigen, laden, in die Adresse. */
  function waehlen(wert: Monat): void {
    ansage.set('');
    ansagen.set(true);
    gewaehlt.set(wert);
    if (wert === untracked(angefragt)) {
      versuch.update((n) => n + 1);
    } else {
      angefragt.set(wert);
    }
    adresseSetzen(wert);
  }

  return {
    ladung,
    daten,
    monat,
    /** Für die Monatswahl: gewählt oder, ohne Angabe, der gezeigte. */
    gewaehlt: aktuell,
    gedimmt: gedimmt.asReadonly(),
    ansage: ansage.asReadonly(),
    /** Ladefehler für die Seite, solange kein Monat zu sehen ist; sonst bleibt er stehen (Toast). */
    fehler: computed<Ladefehler | null>(() => (monat() ? null : ladeFehler())),

    waehlen,

    /** Wischen (KO-2): einen Monat weiter wie mit den Pfeilen; an den Grenzen nichts. */
    blaettern(richtung: Blaetterrichtung): void {
      const von = untracked(aktuell);
      const d = untracked(daten);
      if (!von || !d?.ersterMonat || !d.letzterMonat) {
        return;
      }
      const ziel = monatPlus(von, richtung === 'vor' ? 1 : -1);
      if (imZeitraum(ziel, d.ersterMonat, d.letzterMonat)) {
        waehlen(ziel);
      }
    },

    /**
     * Vor dem Neuladen der Seite: diesen Monat anfragen ({@code null}: den gewählten), die Adresse erst mit
     * {@link adresseAbgleichen}, wenn der Dialog geschlossen ist.
     */
    vormerken(wert: Monat | null): void {
      const ziel = wert ?? gewaehlt();
      gewaehlt.set(ziel);
      angefragt.set(ziel);
    },

    /**
     * Die Adresse auf den gewählten Monat bringen, falls sie (nach dem Schließen des Dialogs) davon abweicht; ohne
     * Angabe steht dort der laufende Monat.
     */
    adresseAbgleichen(): void {
      const wert = gewaehlt();
      const steht = monatAusAdresse(quelle.adresse()) ?? daten()?.laufenderMonat ?? null;
      if (wert !== null && wert !== steht) {
        adresseSetzen(wert);
      }
    },
  };
}

export type KontoMonat = ReturnType<typeof kontoMonat>;
