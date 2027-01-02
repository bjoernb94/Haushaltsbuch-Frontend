import { computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Buchungsrichtung, KategorieAntwort } from '../../../core/api/api';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { NeueKategorie } from '../../../shared/kategorieauswahl/kategorie-neu';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';

/**
 * Eine neue Kategorie im Dialog einer Buchung hat die Art ihrer Richtung und gilt für Buchungen (AN-20); Umbuchungen
 * legt man unter Einstellungen an.
 */
export function neueBuchungskategorie(richtung: Buchungsrichtung): NeueKategorie {
  return richtung === 'EINNAHME'
    ? {
        art: 'EINNAHME',
        fuerBuchungen: true,
        fuerVertraege: false,
        hilfe: 'gemeinsam.kategorieauswahl.hilfeEinnahme',
      }
    : {
        art: 'AUSGABE',
        fuerBuchungen: true,
        fuerVertraege: false,
        hilfe: 'gemeinsam.kategorieauswahl.hilfeAusgabe',
      };
}

/**
 * Der Katalog für den Dialog einer Buchung: lädt beim Öffnen ({@code GET /api/kategorien}, ADR 0018), dazu die im
 * Dialog angelegten. Die Auswahl zeigt die für Buchungen, jeder Art (eine Erstattung steht in einer
 * Ausgabenkategorie), und die gespeicherte der Buchung, auch wenn sie nicht mehr passt. Im Injektionskontext aufrufen.
 */
export function buchungKategorien() {
  const service = inject(KategorieService);
  const ladung = rxResource({ stream: () => service.abrufen() });
  const geladene = geladen(ladung);
  /** Hier angelegte Kategorien: Sie bleiben, auch wenn die Buchung nicht gespeichert wird. */
  const neue = signal<readonly KategorieAntwort[]>([]);
  const katalog = computed(() => {
    const alle = geladene();
    return alle ? [...alle, ...neue()] : null;
  });
  return {
    /** Der ganze Katalog; {@code null}, solange er lädt. */
    katalog,
    fehler: ladefehler(ladung),
    laden: () => ladung.reload(),
    angelegt: (kategorie: KategorieAntwort) => neue.update((liste) => [...liste, kategorie]),
    /** Was die Auswahl zeigt, mit der gespeicherten Kategorie der Buchung. */
    auswahl: (gespeichert: string | null) =>
      (katalog() ?? []).filter((k) => k.fuerBuchungen || k.id === gespeichert),
  };
}

export type BuchungKategorien = ReturnType<typeof buchungKategorien>;
