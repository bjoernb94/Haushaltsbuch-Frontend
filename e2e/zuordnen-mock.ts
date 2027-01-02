import type { Page, Route } from '@playwright/test';
import type {
  BuchungKategorieAntwort,
  Kategorieherkunft,
  SammelzuordnungAnfrage,
  SammelzuordnungAntwort,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import type { Katalog, KontoMitBuchungen } from './buchung-aendern-mock';
import { buchungKategorie } from './buchungen-mock';

/** Die letzte Zuordnung eines Kontos und je Buchung, wie sie davor war (ADR 0059). */
interface Zuordnung {
  id: string;
  vorher: Map<
    string,
    { kategorie: BuchungKategorieAntwort | null; herkunft: Kategorieherkunft | null }
  >;
  /** Was sie gesetzt hat: Eine inzwischen anders zugeordnete Buchung bleibt beim Zurücknehmen, wie sie ist. */
  nachher: string | null;
}

/**
 * {@code PUT …/buchungen/kategorien} und {@code POST …/buchungen/kategorien/{zuordnungId}/zuruecknehmen}
 * (docs/api/finanzen.md im Backend, „Buchungen gemeinsam zuordnen“): Alles oder nichts, mit Kategorie immer
 * {@code VON_HAND}, {@code null} macht offen. Gemerkt wird nur die letzte Zuordnung je Konto; verbraucht oder ersetzt
 * ergibt sie 404. Ein Konto, das man nur ansieht, 403 {@code NUR_FUER_INHABER}.
 */
export async function zuordnungSimulieren(
  page: Page,
  konten: readonly (KontoMitBuchungen & { bearbeitbar: boolean })[],
  gesperrt: (route: Route) => Promise<void> | null,
  katalog: Katalog,
) {
  const letzte = new Map<string, Zuordnung>();
  let naechste = 1;
  await page.route(
    /\/api\/finanzen\/bankkonten\/[^/?]+\/buchungen\/kategorien(\/[^/?]+\/zuruecknehmen)?(\?.*)?$/,
    (route) => {
      const fehler = gesperrt(route);
      if (fehler) {
        return fehler;
      }
      const teile = new URL(route.request().url()).pathname.split('/').map(decodeURIComponent);
      const konto = konten.find((k) => k.id === teile[4]);
      if (!konto) {
        return problem(route, 404, 'NICHT_GEFUNDEN', 'Bank account not found.');
      }
      if (!konto.bearbeitbar) {
        return problem(route, 403, 'NUR_FUER_INHABER', 'Only the owner may change this account.');
      }
      const methode = route.request().method();
      if (teile.at(-1) === 'zuruecknehmen') {
        return methode === 'POST' ? zuruecknehmen(route, konto, teile.at(-2)!) : route.fallback();
      }
      return methode === 'PUT' ? zuordnen(route, konto) : route.fallback();
    },
  );

  function zuordnen(route: Route, konto: KontoMitBuchungen) {
    const anfrage = route.request().postDataJSON() as SammelzuordnungAnfrage;
    const ids = [...new Set(anfrage.buchungIds)];
    if (ids.length < 1 || ids.length > 500) {
      return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', [
        { feld: 'buchungIds', code: 'Size', parameter: { min: 1, max: 500 } },
      ]);
    }
    const kategorie = anfrage.kategorieId
      ? katalog().find((k) => k.id === anfrage.kategorieId)
      : null;
    if (
      kategorie === undefined ||
      (kategorie && (!kategorie.fuerBuchungen || kategorie.ausgeblendet))
    ) {
      return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', [
        { feld: 'kategorieId', code: 'Unbekannt', parameter: {} },
      ]);
    }
    const buchungen = konto.buchungen ?? [];
    const indizes = ids.map((id) => buchungen.findIndex((b) => b.id === id));
    if (indizes.some((i) => i < 0)) {
      return problem(route, 404, 'NICHT_GEFUNDEN', 'Booking not found.');
    }
    const zuordnung: Zuordnung = {
      id: `zuordnung-${naechste++}`,
      vorher: new Map(),
      nachher: kategorie?.id ?? null,
    };
    for (const i of indizes) {
      const b = buchungen[i];
      zuordnung.vorher.set(b.id!, { kategorie: b.kategorie, herkunft: b.kategorieHerkunft });
      buchungen[i] = {
        ...b,
        version: (b.version ?? 0) + 1,
        kategorie: kategorie ? buchungKategorie(kategorie) : null,
        kategorieHerkunft: kategorie ? 'VON_HAND' : null,
      };
    }
    letzte.set(konto.id, zuordnung);
    return antwort<SammelzuordnungAntwort>(route, {
      zuordnungId: zuordnung.id,
      anzahl: ids.length,
    });
  }

  function zuruecknehmen(route: Route, konto: KontoMitBuchungen, id: string) {
    const zuordnung = letzte.get(konto.id);
    if (zuordnung?.id !== id) {
      return problem(route, 404, 'NICHT_GEFUNDEN', 'Assignment not found.');
    }
    letzte.delete(konto.id);
    const buchungen = konto.buchungen ?? [];
    buchungen.forEach((b, i) => {
      const vorher = b.id ? zuordnung.vorher.get(b.id) : undefined;
      if (vorher && (b.kategorie?.id ?? null) === zuordnung.nachher) {
        buchungen[i] = {
          ...b,
          version: (b.version ?? 0) + 1,
          kategorie: vorher.kategorie,
          kategorieHerkunft: vorher.herkunft,
        };
      }
    });
    return route.fulfill({ status: 204 });
  }
}
