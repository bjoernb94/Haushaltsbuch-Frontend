import { Router, UrlTree } from '@angular/router';
import { BankkontoAntwort } from '../../core/api/api';

// Pfade im Bereich Finanzübersicht, wie im Glossar des Backends.

/** Ziel von „Konto anlegen“ und „Erstes Konto anlegen“. */
export const KONTO_NEU = '/finanzen/konten/neu';

/** Seite eines Kontos, Ziel eines Klicks auf seine Zeile. */
export function kontoPfad(id: string): string[] {
  return ['/finanzen', 'konten', id];
}

/** „Konto bearbeiten“ (KB-2). */
export function kontoBearbeitenPfad(id: string): string[] {
  return [...kontoPfad(id), 'bearbeiten'];
}

/** „Buchung erfassen“ (BE-1): Dialog über der Seite des Kontos. */
export function buchungErfassenPfad(id: string): string[] {
  return [...kontoPfad(id), 'buchung-erfassen'];
}

/** Stift an einer Buchung (BU-1): derselbe Dialog zum Bearbeiten. */
export function buchungPfad(id: string, buchungId: string): string[] {
  return [...kontoPfad(id), 'buchungen', buchungId];
}

/** Ein Import (Fortschritt, danach die Vorschau); Ziel nach „Weiter zur Vorschau“ und der Hinweise auf ihn. */
export function importPfad(id: string): string[] {
  return ['/finanzen', 'importe', id];
}

/**
 * Router-State für {@link importPfad} nach „Weiter zur Vorschau“: Begann der Import in der Finanzübersicht, führen
 * Pfad und „Import abbrechen“ dorthin zurück. Ohne (Hinweis im Konto, neu geladen) zum Konto des Imports.
 */
export interface ImportHerkunft {
  importAusUebersicht?: boolean;
}

/** Schritt 1 von „Kontoauszüge importieren“; {@code ?konto=} belegt das Konto vor. */
export const IMPORTIEREN = '/finanzen/importieren';

/**
 * Ziel von „Importieren“ (IM-1): Schritt 1 mit dem Konto vorbelegt. Hat das Konto einen offenen Import, der schon
 * gelesen wird oder gelesen ist, direkt zu ihm (LE-5); wartet er noch aufs Hochladen, zeigt Schritt 1 seine Dateien.
 */
export function importierenZiel(
  router: Router,
  konto?: Pick<BankkontoAntwort, 'id' | 'offenerImport'>,
): UrlTree {
  const offen = konto?.offenerImport;
  return offen && offen.zustand !== 'HOCHLADEN'
    ? router.createUrlTree(importPfad(offen.id))
    : router.createUrlTree([IMPORTIEREN], {
        queryParams: konto ? { konto: konto.id } : {},
      });
}
