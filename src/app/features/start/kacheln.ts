import { Type } from '@angular/core';
import { Komponente } from '../../core/api/api';
import { FinanzKachel } from './finanz-kachel/finanz-kachel';
import { PortfolioKachel } from './portfolio-kachel/portfolio-kachel';
import { VersorgungKachel } from './versorgung-kachel/versorgung-kachel';

/** Kachel einer Komponente auf der Startseite. */
export interface KachelEintrag {
  readonly komponente: Komponente;
  /** Titel des Rahmens, solange die Kachel lädt; derselbe wie in der Kachel. */
  readonly titel: string;
  /** Satz vor dem Grund, wenn der Code der Kachel nicht geladen werden kann. */
  readonly ladefehler: string;
  /** Platzhalter mit Beispielwerten: bekommt die Währung des Haushalts als Input {@code waehrung}. */
  readonly mitWaehrung?: boolean;
  readonly laden: () => Promise<Type<unknown>>;
}

/**
 * Die Kacheln der Startseite in der Reihenfolge des Designs. Jeder Fachbereich liefert seine Kachel selbst; sie wird
 * nur dynamisch importiert, damit ihr Code erst lädt, wenn sie angezeigt wird, und nicht im Chunk der Startseite liegt.
 * Dies ist die einzige Datei unter {@code features/start}, die andere Fachbereiche kennt (docs/architektur.md,
 * „Kacheln der Startseite“). Platzhalter noch nicht verfügbarer Bereiche liegen hier, bis es ihren Fachbereich gibt.
 */
export const KACHELN: readonly KachelEintrag[] = [
  {
    komponente: 'FINANZUEBERSICHT',
    titel: 'Finanzübersicht',
    ladefehler: 'Die Finanzübersicht konnte nicht geladen werden.',
    mitWaehrung: true,
    laden: () => Promise.resolve(FinanzKachel),
  },
  {
    komponente: 'VERTRAGSUEBERSICHT',
    titel: 'Vertragsübersicht',
    ladefehler: 'Die Vertragsübersicht konnte nicht geladen werden.',
    laden: () => import('../vertraege/kachel/vertrag-kachel').then((m) => m.VertragKachel),
  },
  {
    komponente: 'VERSORGUNGSVERTRAEGE',
    titel: 'Versorgungsverträge',
    ladefehler: 'Die Versorgungsverträge konnten nicht geladen werden.',
    mitWaehrung: true,
    laden: () => Promise.resolve(VersorgungKachel),
  },
  {
    komponente: 'PORTFOLIO',
    titel: 'Portfolio',
    ladefehler: 'Das Portfolio konnte nicht geladen werden.',
    mitWaehrung: true,
    laden: () => Promise.resolve(PortfolioKachel),
  },
];
