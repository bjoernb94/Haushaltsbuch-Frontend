import { trenner } from '../../../shared/format/zahl-eingabe';
import { Buchungsfilter } from '../buchung.service';

/** Wie lange die Suche nach dem letzten Tastendruck wartet, bevor sie fragt (jede Anfrage verlängert die Sitzung). */
export const SUCHE_VERZOEGERUNG = 300;

function maskiert(zeichen: string): string {
  return zeichen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Der Anfang eines Betrags in der Form der API (KO-5): Ziffern, höchstens ein Punkt mit bis zu zwei Ziffern, ohne
 * Vorzeichen. Gelesen nach dem Format: „1.234,50“ bei {@code de-DE}, „1,234.50“ bei {@code en-GB}; Tausendertrenner
 * nur richtig gesetzt, ein Trenner am Ende gilt („42,“ wird {@code 42.}). Sonst {@code null}.
 */
export function betragAnfang(text: string, format: string): string | null {
  const { gruppe, dezimal } = trenner(format);
  const ganz = gruppe ? `\\d+|\\d{1,3}(?:${maskiert(gruppe)}\\d{3})+` : '\\d+';
  const treffer = new RegExp(`^[-−+]?\\s*(${ganz})(?:${maskiert(dezimal)}(\\d{0,2}))?$`).exec(text);
  if (!treffer) {
    return null;
  }
  const vorKomma = gruppe ? treffer[1].split(gruppe).join('') : treffer[1];
  return treffer[2] === undefined ? vorKomma : `${vorKomma}.${treffer[2]}`;
}

/** Reihenfolge von Tag, Monat und Jahr im Format und das Zeichen dazwischen, z. B. „.“ bei {@code de-DE}. */
function datumsform(format: string): { folge: string[]; zeichen: string } {
  const teile = new Intl.DateTimeFormat(format, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(new Date(Date.UTC(2026, 11, 18)));
  return {
    folge: teile.filter(({ type }) => type !== 'literal').map(({ type }) => type),
    zeichen: teile.find(({ type }) => type === 'literal')?.value ?? '.',
  };
}

const zweistellig = (zahl: number) => String(zahl).padStart(2, '0');

/**
 * Der Anfang eines Datums in der Form der API: {@code 2026-12-18}, {@code 2026-12} oder {@code 2026}. Gelesen nach dem
 * Format („18.12.2026“, „12/18/2026“), dazu Monat mit Jahr („12.2026“) und das Jahr allein. Ohne Jahr („18.12.“)
 * kann das Backend nicht suchen: {@code null}.
 */
export function datumAnfang(text: string, format: string): string | null {
  if (/^\d{4}$/.test(text)) {
    return text;
  }
  const { folge, zeichen } = datumsform(format);
  const z = maskiert(zeichen);
  const ganz = new RegExp(`^(\\d{1,2})${z}(\\d{1,2})${z}(\\d{4})$`).exec(text);
  if (ganz) {
    const wert = Object.fromEntries(folge.map((teil, i) => [teil, Number(ganz[i + 1])]));
    return wert['month'] >= 1 && wert['month'] <= 12 && wert['day'] >= 1 && wert['day'] <= 31
      ? `${wert['year']}-${zweistellig(wert['month'])}-${zweistellig(wert['day'])}`
      : null;
  }
  // Monat und Jahr: In allen Formaten steht der Monat vor dem Jahr.
  const monat = new RegExp(`^(\\d{1,2})${z}(\\d{4})$`).exec(text);
  const m = Number(monat?.[1]);
  return monat && m >= 1 && m <= 12 ? `${monat[2]}-${zweistellig(m)}` : null;
}

/**
 * Die Eingabe im Suchfeld als Anfrage (KO-5): immer als Text, dazu als Betrag und Datum, wenn sie sich so lesen lässt.
 * Das Backend wertet das Format des Nutzers nicht aus (ADR 0036). Leer: {@code null}, dann wird geblättert.
 */
export function buchungssuche(eingabe: string, format: string): Buchungsfilter | null {
  const suche = eingabe.trim();
  if (!suche) {
    return null;
  }
  const filter: Buchungsfilter = { suche };
  const betrag = betragAnfang(suche, format);
  const datum = datumAnfang(suche, format);
  if (betrag) {
    filter.betrag = betrag;
  }
  if (datum) {
    filter.datum = datum;
  }
  return filter;
}
