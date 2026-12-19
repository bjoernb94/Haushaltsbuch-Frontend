import { VertragAntwort, VertragUnterbrechungAntwort } from '../../../core/api/api';
import { datumText } from '../../../shared/format/datum.pipe';
import { Darstellung } from '../vertrag-texte';

/**
 * Unterbrechungen lassen sich im Formular nur entfernen (ADR 0023), angelegt werden sie beim Wieder
 * aufnehmen. Das Formular merkt sich die IDs der zum Entfernen markierten; wirksam wird das erst beim
 * Sichern, bis dahin lässt es sich rückgängig machen.
 */

/** Die gespeicherten Unterbrechungen ohne die zum Entfernen markierten, sortiert wie vom Backend. */
export function verbleibendeUnterbrechungen(
  gespeichert: VertragAntwort | null,
  entfernt: readonly string[],
): VertragUnterbrechungAntwort[] {
  return (gespeichert?.unterbrechungen ?? []).filter(({ id }) => !entfernt.includes(id));
}

/**
 * Text zu einer Regel, die die Angaben an den verbleibenden Unterbrechungen misst; {@code null} bei
 * anderen Regeln. Die Daten stehen in den Unterbrechungen selbst, gerechnet wird nicht (ADR 0010).
 */
export function unterbrechungFehlerText(
  code: string,
  verbleibende: readonly VertragUnterbrechungAntwort[],
  { text, format }: Darstellung,
): string | null {
  const erste = verbleibende.at(0);
  const letzte = verbleibende.at(-1);
  switch (code) {
    case 'BeginnVorUnterbrechung':
      return erste
        ? text('vertrag.fehler.beginnVorUnterbrechungAb', { datum: datumText(erste.von, format) })
        : text('vertrag.fehler.beginnVorUnterbrechung');
    case 'KuendigungNachUnterbrechung':
      return letzte
        ? text('vertrag.fehler.kuendigungNachUnterbrechungBis', {
            datum: datumText(letzte.bis, format),
          })
        : text('vertrag.fehler.kuendigungNachUnterbrechung');
    case 'LaufzeitendeNachAktuellemBeginn':
      return letzte
        ? text('vertrag.fehler.laufzeitendeNachUnterbrechungBis', {
            datum: datumText(letzte.bis, format),
          })
        : text('vertrag.fehler.laufzeitendeNachUnterbrechung');
    case 'UnterbrechungenGetrennt':
      return text('vertrag.fehler.unterbrechungenUeberschneiden');
    default:
      return null;
  }
}
