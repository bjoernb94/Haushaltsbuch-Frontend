import { BankkontoDetailsAntwort, Waehrung } from '../../../core/api/api';

/** Was das Formular gerade von der Seite bekommt. */
export interface KontoQuelle {
  readonly konto: BankkontoDetailsAntwort | null;
  /** Der Zähler der Seite für verworfene Eingaben (409). */
  readonly stand: number;
  readonly waehrung: Waehrung | null;
}

/**
 * Was das Formular mit einer neuen {@link KontoQuelle} tut. {@code konto} und {@code stand} sind der Stand, den es
 * zuletzt übernommen hat; beim Warten bleibt der vorige.
 * - {@code beginnen}: alle Eingaben aus {@code konto} oder der Vorgabe {@code waehrung}.
 * - {@code auffrischen}: ein neuer Stand desselben Kontos (nach dem Löschen eines Imports), nur die Sperren und
 *   „Kontostand am …“ kommen von {@code konto}, die Eingaben bleiben; {@code alt} ist der vorige Stand.
 * - {@code warten}: Die Seite hat nach 409 hochgezählt, das neue Konto kommt erst noch.
 */
export type KontoAbgleich =
  | {
      readonly schritt: 'beginnen';
      readonly konto: BankkontoDetailsAntwort | null;
      readonly stand: number;
      readonly waehrung: Waehrung | null;
    }
  | {
      readonly schritt: 'auffrischen';
      readonly konto: BankkontoDetailsAntwort;
      readonly stand: number;
      readonly alt: BankkontoDetailsAntwort;
    }
  | {
      readonly schritt: 'warten';
      readonly konto: BankkontoDetailsAntwort | null;
      readonly stand: number;
    };

/** Vor der ersten Quelle: kein Konto, Zähler 0. */
const ANFANG: KontoAbgleich = { schritt: 'warten', konto: null, stand: 0 };

/** Vergleicht die neue Quelle mit dem, was das Formular zuletzt übernommen hat ({@code vorher}). */
export function kontoAbgleichen(
  quelle: KontoQuelle,
  vorher: KontoAbgleich = ANFANG,
): KontoAbgleich {
  const { konto, stand } = quelle;
  if (konto === vorher.konto && stand !== vorher.stand) {
    return { schritt: 'warten', konto: vorher.konto, stand: vorher.stand };
  }
  if (
    konto &&
    vorher.konto &&
    konto !== vorher.konto &&
    konto.id === vorher.konto.id &&
    stand === vorher.stand
  ) {
    return { schritt: 'auffrischen', konto, stand, alt: vorher.konto };
  }
  return { schritt: 'beginnen', konto, stand, waehrung: quelle.waehrung };
}
