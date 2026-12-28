import {
  Dateiauswahl,
  Dublettenauswahl,
  DublettendateiAntwort,
  KontoimportDateiEntscheidung,
  KontoimportNichtGefundenEntscheidung,
  KontoimportVorschauAntwort,
  NichtGefundenAuswahl,
} from '../../../../core/api/api';

// Die Auswahl bei Dubletten und nicht gefundenen Buchungen (PR-3, PR-10, PR-11), wie sie ans Backend geht. Sie gilt
// sofort in der Seite; Zahlen und Hauptknopf kommen erst mit der Antwort des Backends (ADR 0010).

/** Je Datei „für alle“ und die einzelnen Dubletten, die davon abweichen. */
export interface DateiWahl {
  auswahl: Dateiauswahl;
  /** Nur Abweichungen von {@link auswahl}, nach Stelle; bei {@code AUSLASSEN} leer. */
  einzeln: ReadonlyMap<number, Dublettenauswahl>;
}

export interface Auswahl {
  dateien: ReadonlyMap<string, DateiWahl>;
  nichtGefunden: ReadonlyMap<string, NichtGefundenAuswahl>;
}

/** Die Auswahl, wie das Backend sie gespeichert hat. */
export function auswahlAus(v: KontoimportVorschauAntwort): Auswahl {
  return {
    dateien: new Map(
      v.dubletten.map((d) => [
        d.id,
        {
          auswahl: d.auswahl,
          einzeln: new Map(
            d.auswahl === 'AUSLASSEN' ? [] : d.einzeln.map((e) => [e.position, e.auswahl]),
          ),
        },
      ]),
    ),
    nichtGefunden: new Map(v.nichtGefunden.map((n) => [n.id, n.auswahl])),
  };
}

/** Für die Anfrage: je Datei mit Dubletten ihre Auswahl, „für alle“ ohne einzelne. */
export function entscheidungenAus(a: Auswahl): {
  dateien: KontoimportDateiEntscheidung[];
  nichtGefunden: KontoimportNichtGefundenEntscheidung[];
} {
  return {
    dateien: [...a.dateien].map(([dateiId, w]) => ({
      dateiId,
      auswahl: w.auswahl,
      einzeln: [...w.einzeln].map(([position, auswahl]) => ({ position, auswahl })),
    })),
    nichtGefunden: [...a.nichtGefunden].map(([buchungId, auswahl]) => ({ buchungId, auswahl })),
  };
}

function mitDatei(a: Auswahl, dateiId: string, w: DateiWahl): Auswahl {
  return { ...a, dateien: new Map(a.dateien).set(dateiId, w) };
}

/** „Datei auslassen“, „Alle zusammenführen“ oder „Alle doppelt behalten“: Die einzelnen entfallen. */
export function fuerAlle(a: Auswahl, dateiId: string, auswahl: Dateiauswahl): Auswahl {
  return mitDatei(a, dateiId, { auswahl, einzeln: new Map() });
}

/**
 * Eine einzelne Dublette: Ist die Datei ausgelassen, nimmt die Wahl sie wieder auf (wie im Canvas). Stimmt die Wahl
 * mit „für alle“ überein, ist sie keine Abweichung; weichen alle Dubletten gleich ab, gilt sie für alle.
 */
export function einzeln(
  a: Auswahl,
  datei: Pick<DublettendateiAntwort, 'id' | 'dubletten'>,
  position: number,
  auswahl: Dublettenauswahl,
): Auswahl {
  const alt = a.dateien.get(datei.id);
  const basis: Dublettenauswahl =
    !alt || alt.auswahl === 'AUSLASSEN' ? 'ZUSAMMENFUEHREN' : alt.auswahl;
  const abweichend = new Map(alt && alt.auswahl !== 'AUSLASSEN' ? alt.einzeln : []);
  if (auswahl === basis) {
    abweichend.delete(position);
  } else {
    abweichend.set(position, auswahl);
  }
  if (abweichend.size === datei.dubletten) {
    return fuerAlle(a, datei.id, auswahl);
  }
  return mitDatei(a, datei.id, { auswahl: basis, einzeln: abweichend });
}

export function nichtGefunden(
  a: Auswahl,
  buchungId: string,
  auswahl: NichtGefundenAuswahl,
): Auswahl {
  return { ...a, nichtGefunden: new Map(a.nichtGefunden).set(buchungId, auswahl) };
}

/** Welcher Radio „für alle“ gewählt ist: keiner, wenn einzelne abweichen („Einzeln gewählt“). */
export function fuerAlleGewaehlt(w: DateiWahl): Dateiauswahl | null {
  return w.einzeln.size ? null : w.auswahl;
}

/** Was für eine einzelne Dublette gilt; bei ausgelassener Datei keins. */
export function einzelnGewaehlt(w: DateiWahl, position: number): Dublettenauswahl | null {
  return w.auswahl === 'AUSLASSEN' ? null : (w.einzeln.get(position) ?? w.auswahl);
}
