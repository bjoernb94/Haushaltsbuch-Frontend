import { Router, UrlTree } from '@angular/router';
import { BankkontoDetailsAntwort } from '../../../core/api/api';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { Menueaktion, Zweitaktion } from '../../../shared/seitenaktionen/seitenaktionen';
import { importierenZiel, importPfad } from '../finanzen-pfade';
import { istGelesen, OFFEN_TEXT } from '../import/import-meldungen';

/**
 * „Importieren“ auf der Seite eines Kontos (IM-1): ab 901 px zweite Aktion im Kopf, bis 900 px zuerst im Menü „…“
 * (das schon „Konto bearbeiten“ trägt). Mit offenem Import führt sie direkt zu ihm.
 */
export function importAktion(
  router: Router,
  text: TextFunktion,
  konto: BankkontoDetailsAntwort,
): { zweit: Zweitaktion; mehr: Menueaktion } {
  const ziel = importierenZiel(router, konto);
  const label = text('finanzen.konto.importieren');
  return { zweit: { ziel, text: text('aktion.importieren'), label }, mehr: { ziel, text: label } };
}

/** Hinweis auf den offenen Import, der gelesen wird oder gelesen ist; sonst {@code null} (LE-5). */
export function offenerImportHinweis(
  router: Router,
  konto: BankkontoDetailsAntwort,
): ((typeof OFFEN_TEXT)[keyof typeof OFFEN_TEXT] & { ziel: UrlTree }) | null {
  const offen = konto.offenerImport;
  return offen && istGelesen(offen.zustand)
    ? { ...OFFEN_TEXT[offen.zustand], ziel: router.createUrlTree(importPfad(offen.id)) }
    : null;
}
