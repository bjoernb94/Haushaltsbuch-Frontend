import { Type } from '@angular/core';
import { Komponente } from '../../core/api/api';
import { Schluessel } from '../../core/sprache/schluessel';
import { FinanzKachel } from './finanz-kachel/finanz-kachel';
import { PortfolioKachel } from './portfolio-kachel/portfolio-kachel';
import { VersorgungKachel } from './versorgung-kachel/versorgung-kachel';

/** Kachel einer Komponente auf der Startseite. */
export interface KachelEintrag {
  readonly komponente: Komponente;
  /** Satz vor dem Grund, wenn der Code der Kachel nicht geladen werden kann. */
  readonly ladefehler: Schluessel;
  /** Platzhalter mit Beispielwerten: bekommt die Währung des Haushalts als Input {@code waehrung}. */
  readonly mitWaehrung?: boolean;
  readonly laden: () => Promise<Type<unknown>>;
}

/**
 * Die Kacheln der Startseite in der Reihenfolge des Designs. Jedes Fachmodul liefert seine Kachel selbst; sie wird
 * nur dynamisch importiert, damit ihr Code erst lädt, wenn sie angezeigt wird, und nicht im Chunk der Startseite liegt.
 * Dies ist die einzige Datei unter {@code features/start}, die Fachmodule kennt (docs/architektur.md,
 * „Kacheln der Startseite“). Platzhalter noch nicht verfügbarer Komponenten liegen hier, bis es ihr Fachmodul gibt.
 */
export const KACHELN: readonly KachelEintrag[] = [
  {
    komponente: 'FINANZUEBERSICHT',
    ladefehler: 'start.ladefehler.FINANZUEBERSICHT',
    mitWaehrung: true,
    laden: () => Promise.resolve(FinanzKachel),
  },
  {
    komponente: 'VERTRAGSUEBERSICHT',
    ladefehler: 'vertrag.ladefehler.liste',
    laden: () => import('../vertraege/kachel/vertrag-kachel').then((m) => m.VertragKachel),
  },
  {
    komponente: 'VERSORGUNGSVERTRAEGE',
    ladefehler: 'start.ladefehler.VERSORGUNGSVERTRAEGE',
    mitWaehrung: true,
    laden: () => Promise.resolve(VersorgungKachel),
  },
  {
    komponente: 'PORTFOLIO',
    ladefehler: 'start.ladefehler.PORTFOLIO',
    mitWaehrung: true,
    laden: () => Promise.resolve(PortfolioKachel),
  },
];
