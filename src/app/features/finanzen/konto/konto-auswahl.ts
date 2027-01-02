import {
  afterNextRender,
  computed,
  effect,
  inject,
  Injector,
  signal,
  Signal,
  untracked,
} from '@angular/core';
import {
  BuchungsmonatAntwort,
  KategorieAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { NachrichtParameter } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { kategorieNameParameter } from '../../../core/kategorien/kategorie-texte';
import { BuchungService } from '../buchung.service';

/** Was {@link kontoAuswahl} von der Seite braucht. */
export interface KontoAuswahlQuelle {
  id: Signal<string>;
  /** Die Monate der Liste, wie sie gerade zu sehen sind. */
  monate: Signal<readonly BuchungsmonatAntwort[]>;
  /** Filter „Ohne Kategorie“: Nach dem Zuordnen läuft die Auswahl weiter. */
  ohne: Signal<boolean>;
  katalog: Signal<readonly KategorieAntwort[] | null>;
  /** Konto und Liste laden gerade (neu). */
  laedt: Signal<boolean>;
  /** Konto und Liste neu laden. */
  neuLaden: () => void;
}

/** Fokusziel: das Kästchen der ersten wählbaren Buchung, sobald sie zu sehen ist. */
const ERSTE = 'auswahl-erste';
/** ID von „Auswahl beenden“ in der Auswahlleiste. */
export const AUSWAHL_BEENDEN = 'auswahl-beenden';

/** Wählbar sind gespeicherte Buchungen; Anfangsbestand und Ausgleich nicht (AN-10). */
function waehlbar(buchung: MonatsbuchungAntwort): buchung is MonatsbuchungAntwort & { id: string } {
  return !!buchung.id && buchung.herkunft !== 'ANFANGSBESTAND' && buchung.herkunft !== 'AUSGLEICH';
}

/**
 * Mehrfachauswahl der Kontoseite (AN-16): welche Buchungen gewählt sind und das gemeinsame Zuordnen. „Alle
 * zuordnen“ ({@link alleZuordnen}) zeigt im Filter „Ohne Kategorie“ die offenen aller Monate ({@link alleMonate}).
 * Ein Klick im Kategoriemenü ordnet sofort zu; der Toast nennt Anzahl und Kategorie und bietet „Rückgängig“, das
 * das Backend mit der {@code zuordnungId} erledigt (ADR 0059), auch nachdem man die Seite verlassen hat. Im Filter
 * „Ohne Kategorie“ läuft die Auswahl danach weiter, solange die neu geladene Liste noch offene zeigt, sonst endet sie.
 * Beenden und Fertigwerden nach „Alle zuordnen“ führen zurück zum Monat, der Filter bleibt. Zuordnen scheitert an
 * einer inzwischen gelöschten Buchung (404): Info-Toast, die Liste lädt neu, die Auswahl bleibt. Im
 * Injection-Kontext aufrufen.
 */
export function kontoAuswahl(quelle: KontoAuswahlQuelle) {
  const buchungen = inject(BuchungService);
  const benachrichtigungen = inject(Benachrichtigungen);
  const injector = inject(Injector);

  const aktiv = signal(false);
  const alleMonate = signal(false);
  const gewaehlt = signal<ReadonlySet<string>>(new Set());
  const sendet = signal(false);
  /**
   * Wohin der Fokus geht, sobald die Liste neu geladen ist: die IDs der Reihe nach, das erste vorhandene gilt;
   * {@link ERSTE} ist das Kästchen der ersten wählbaren Buchung.
   */
  const fokusZiel = signal<readonly string[] | null>(null);

  /** Die wählbaren Buchungen der Ansicht, in ihrer Reihenfolge. */
  const sichtbar = computed(() =>
    quelle
      .monate()
      .flatMap((m) => m.buchungen)
      .filter(waehlbar),
  );
  const gewaehlte = computed(() => sichtbar().filter((b) => gewaehlt().has(b.id)));

  function fokus(ziele: readonly string[]): void {
    afterNextRender(
      () => {
        const erste = untracked(sichtbar)[0];
        for (const ziel of ziele) {
          const id = ziel === ERSTE ? (erste ? `wahl-${erste.id}` : '') : ziel;
          const element = id ? document.getElementById(id) : null;
          if (element) {
            element.focus();
            return;
          }
        }
      },
      { injector },
    );
  }

  function beenden(): void {
    const ausAllen = untracked(alleMonate);
    aktiv.set(false);
    alleMonate.set(false);
    gewaehlt.set(new Set());
    fokus(
      ausAllen
        ? ['konto-zuordnen', 'konto-auswaehlen', 'konto-kategoriefilter']
        : ['konto-auswaehlen', 'konto-kategoriefilter'],
    );
  }

  // Neu geladen: Fokus setzen; ist nichts mehr zu wählen, endet die Auswahl.
  effect(() => {
    if (quelle.laedt()) {
      return;
    }
    const leer = sichtbar().length === 0;
    untracked(() => {
      const ziel = fokusZiel();
      if (aktiv() && leer) {
        fokusZiel.set(null);
        beenden();
      } else if (ziel) {
        fokusZiel.set(null);
        fokus(ziel);
      }
    });
  });

  function rueckgaengig(kontoId: string, zuordnungId: string): void {
    // Ohne Bindung an die Seite: Auch nach einem Seitenwechsel wird die Zuordnung zurückgenommen.
    buchungen.zuruecknehmen(kontoId, zuordnungId).subscribe({
      next: () => {
        benachrichtigungen.melden({
          art: 'info',
          titel: { schluessel: 'gemeinsam.meldung.buchungen.zurueckgenommen' },
        });
        quelle.neuLaden();
      },
      error: (error: unknown) => {
        if (problemCode(error) === 'NICHT_GEFUNDEN') {
          benachrichtigungen.melden({
            art: 'info',
            titel: { schluessel: 'gemeinsam.meldung.buchungen.nichtZuruecknehmbar' },
          });
          quelle.neuLaden();
          return;
        }
        fehlerMelden(
          benachrichtigungen,
          { schluessel: 'gemeinsam.meldung.buchungen.zuruecknehmenFehler' },
          error,
        );
      },
    });
  }

  function gemeldet(
    kontoId: string,
    kategorieId: string | null,
    antwort: { zuordnungId: string; anzahl: number },
  ): void {
    const kategorie = (untracked(quelle.katalog) ?? []).find((k) => k.id === kategorieId);
    const menge: Record<string, NachrichtParameter> = {
      anzahl: antwort.anzahl,
      zahl: { typ: 'anzahl', wert: antwort.anzahl },
    };
    benachrichtigungen.melden({
      art: 'erfolg',
      titel: kategorie
        ? {
            schluessel: 'gemeinsam.meldung.buchungen.zugeordnet',
            parameter: { ...menge, name: kategorieNameParameter(kategorie) },
          }
        : { schluessel: 'gemeinsam.meldung.buchungen.ohneKategorie', parameter: menge },
      aktion: {
        text: { schluessel: 'gemeinsam.meldung.buchungen.rueckgaengig' },
        ausfuehren: () => rueckgaengig(kontoId, antwort.zuordnungId),
      },
    });
  }

  return {
    aktiv: aktiv.asReadonly(),
    alleMonate: alleMonate.asReadonly(),
    sendet: sendet.asReadonly(),
    /** Wie viele sich in der Ansicht wählen lassen, für „Alle auswählen“. */
    anzahlWaehlbar: computed(() => sichtbar().length),
    anzahl: computed(() => gewaehlte().length),
    /** Alle gewählten haben diese Richtung; {@code null} bei beiden oder ohne Wahl. */
    art: computed(() => {
      const richtungen = new Set(gewaehlte().map((b) => b.richtung));
      const [richtung] = richtungen;
      return richtungen.size === 1 && richtung ? richtung : null;
    }),

    /** Während der Auswahl: ob diese Buchung gewählt ist; sonst {@code null}. */
    zustand(buchung: MonatsbuchungAntwort): boolean | null {
      return aktiv() ? !!buchung.id && gewaehlt().has(buchung.id) : null;
    },

    /** „Auswählen“ oder langes Drücken (dann mit dieser Buchung). */
    starten(buchungId?: string): void {
      alleMonate.set(false);
      gewaehlt.set(new Set(buchungId ? [buchungId] : []));
      aktiv.set(true);
      fokus(buchungId ? [`wahl-${buchungId}`] : [ERSTE]);
    },

    /** „Alle zuordnen“: die offenen aller Monate, der Fokus auf „Auswahl beenden“. */
    alleZuordnen(): void {
      gewaehlt.set(new Set());
      alleMonate.set(true);
      aktiv.set(true);
      fokusZiel.set([AUSWAHL_BEENDEN]);
    },

    beenden,

    umschalten(buchungId: string): void {
      gewaehlt.update((alt) => {
        const neu = new Set(alt);
        if (!neu.delete(buchungId)) {
          neu.add(buchungId);
        }
        return neu;
      });
    },

    /** „Alle auswählen“ für die gezeigten Buchungen, „Keine auswählen“ mit {@code false}. */
    alle(an: boolean): void {
      gewaehlt.set(new Set(an ? sichtbar().map((b) => b.id) : []));
    },

    /** Die gewählten Buchungen dieser Kategorie zuordnen, {@code null}: ohne Kategorie. */
    zuordnen(kategorieId: string | null): void {
      const ids = gewaehlte().map((b) => b.id);
      if (!ids.length || sendet()) {
        return;
      }
      const kontoId = quelle.id();
      const weiter = quelle.ohne();
      sendet.set(true);
      buchungen.zuordnen(kontoId, ids, kategorieId).subscribe({
        next: (antwort) => {
          sendet.set(false);
          gemeldet(kontoId, kategorieId, antwort);
          if (weiter) {
            gewaehlt.set(new Set());
            fokusZiel.set([ERSTE, AUSWAHL_BEENDEN]);
          } else {
            beenden();
          }
          quelle.neuLaden();
        },
        error: (error: unknown) => {
          sendet.set(false);
          if (problemCode(error) === 'NICHT_GEFUNDEN') {
            benachrichtigungen.melden({
              art: 'info',
              titel: { schluessel: 'gemeinsam.meldung.buchungen.zuordnenVeraltet' },
            });
            quelle.neuLaden();
            return;
          }
          fehlerMelden(
            benachrichtigungen,
            { schluessel: 'gemeinsam.meldung.buchungen.zuordnenFehler' },
            error,
          );
        },
      });
    },
  };
}

export type KontoAuswahl = ReturnType<typeof kontoAuswahl>;
