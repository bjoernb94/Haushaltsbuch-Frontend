import {
  BankAntwort,
  BankkontoDetailsAntwort,
  Feldfehler,
  Kontotyp,
  Waehrung,
} from '../../../core/api/api';
import { anfragePruefen, textBereinigen } from '../../../core/pruefung/pruefung';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { Zahleingabe, zahlEingabeText, zahlWert } from '../../../shared/format/zahl-eingabe';
import { lesefehlerPruefen } from '../../../shared/formular/zahl-fehler';
import { BankkontoEingabe } from '../bankkonto.service';

// Werte des Formulars „Konto anlegen“ und „Konto bearbeiten“, die Anfrage daraus, ihre Prüfung und die Texte der
// Feldfehler (KA-1 bis KA-12, KB-1).

/** Wert der Auswahl „Andere Bank …“; dann gilt das Textfeld „Name der Bank“. */
export const ANDERE_BANK = 'andere';

export interface KontoWerte {
  /** {@link bankWert} einer Bank aus der Auswahl, {@link ANDERE_BANK} oder leer („Bitte wählen“). */
  bank: string;
  bankName: string;
  name: string;
  kontotyp: Kontotyp | '';
  /** Nur ohne Girokonto (KA-11); sonst wird er nicht gesendet. */
  zinssatz: Zahleingabe;
  waehrung: Waehrung | '';
  /** Wie eingegeben, in Vierergruppen; das Backend bereinigt sie. */
  iban: string;
}

export type KontoFeld = keyof KontoWerte;

/** Wert einer Bank in der Auswahl: bekannte über den Schlüssel, andere über den Namen ({@code schluessel} null). */
export function bankWert(bank: BankAntwort): string {
  return bank.schluessel === null ? `name:${bank.name}` : `schluessel:${bank.schluessel}`;
}

/** Die Werte eines Kontos für „Konto bearbeiten“ (KB-1); seine Bank steht in der Auswahl, auch eine andere. */
export function werteAusKonto(konto: BankkontoDetailsAntwort): KontoWerte {
  return {
    bank: bankWert(konto.bank),
    bankName: '',
    name: konto.name,
    kontotyp: konto.kontotyp,
    zinssatz: konto.zinssatz,
    waehrung: konto.waehrung,
    iban: ibanGruppiert(konto.iban),
  };
}

/** Ob das Feld „Zinssatz“ zu sehen ist: erst mit Kontotyp, und nicht beim Girokonto (KA-11). */
export function mitZinssatz(kontotyp: Kontotyp | ''): boolean {
  return kontotyp !== '' && kontotyp !== 'GIROKONTO';
}

/** Die Anfrage aus den Werten; was fehlt, ist {@code null} (das zeigt die Prüfung an). */
export function anfrageAus(w: KontoWerte): BankkontoEingabe {
  const schluessel = w.bank.startsWith('schluessel:') ? w.bank.slice('schluessel:'.length) : null;
  const vorhandene = w.bank.startsWith('name:') ? w.bank.slice('name:'.length) : null;
  return {
    bankSchluessel: schluessel,
    bankName: w.bank === ANDERE_BANK ? textBereinigen(w.bankName) : vorhandene,
    name: textBereinigen(w.name),
    kontotyp: w.kontotyp || null,
    waehrung: w.waehrung || null,
    iban: textBereinigen(w.iban),
    zinssatz: mitZinssatz(w.kontotyp) ? zahlWert(w.zinssatz) : null,
  };
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: Bank und Name der Bank (eins von beiden prüft nur das Backend
 * als Regel über zwei Felder), ein Zinssatz, der sich nicht lesen ließ, dann die Feldregeln der Anfrage, darunter
 * Prüfsumme und Länge der IBAN (KA-4). Ob Bank und IBAN zusammenpassen und die IBAN frei ist, prüft nur das Backend.
 */
export function kontoPruefen(w: KontoWerte): Feldfehler[] {
  const fehlt = (feld: string, leer: boolean): Feldfehler[] =>
    leer ? [{ feld, code: 'NotNull', parameter: {} }] : [];
  return [
    ...fehlt('bankSchluessel', !w.bank),
    ...fehlt('bankName', w.bank === ANDERE_BANK && !textBereinigen(w.bankName)),
    ...(mitZinssatz(w.kontotyp) ? lesefehlerPruefen('zinssatz', w.zinssatz) : []),
    ...anfragePruefen('BankkontoAnfrage', anfrageAus(w)),
  ];
}

const FELD_ZUM_API_FELD: Readonly<Record<string, KontoFeld>> = {
  bankSchluessel: 'bank',
  bankName: 'bankName',
  name: 'name',
  kontotyp: 'kontotyp',
  zinssatz: 'zinssatz',
  waehrung: 'waehrung',
  iban: 'iban',
};

/** Das Formularfeld zum Pfad; der Name einer schon verwendeten Bank steht in der Auswahl. */
export function formularFeld(apiFeld: string, w: KontoWerte): KontoFeld | undefined {
  const feld = FELD_ZUM_API_FELD[apiFeld];
  return feld === 'bankName' && w.bank !== ANDERE_BANK ? 'bank' : feld;
}

/**
 * Eigener Text des Formulars für einen Fehler an diesem Feld; {@code undefined}, wenn der allgemeine aus
 * {@code core/fehler} passt (Länge, Währung, ungültige IBAN). {@code bank} in den Parametern ist der Anzeigename.
 */
export function kontoFehlerText(
  feld: KontoFeld,
  { code, parameter }: Feldfehler,
  format: string,
  text: TextFunktion,
): string | undefined {
  const pflicht = code === 'NotNull' || code === 'NotEmpty';
  const bank = String(parameter['bank'] ?? '');
  switch (feld) {
    case 'bank':
      // Auch GenauEineBank und Unbekannt: Die Auswahl ist leer oder passt nicht mehr.
      return code === 'Size' ? undefined : text('finanzen.formular.fehler.bank');
    case 'bankName':
      if (code === 'BankInAuswahl') {
        return text('finanzen.formular.fehler.bankInAuswahl', { bank });
      }
      return pflicht ? text('finanzen.formular.fehler.bankName') : undefined;
    case 'name':
      return pflicht ? text('finanzen.formular.fehler.name') : undefined;
    case 'kontotyp':
      return text('finanzen.formular.fehler.kontotyp');
    case 'waehrung':
      // Inzwischen gesperrt, etwa durch eine Buchung in einem anderen Tab (KB-4).
      return code === 'NichtAenderbar' ? text('finanzen.formular.fehler.waehrungFest') : undefined;
    case 'zinssatz':
      return text('finanzen.formular.fehler.zinssatz', { beispiel: zinssatzBeispiel(format) });
    case 'iban':
      return ibanFehlerText(code, bank, text);
    default:
      return undefined;
  }
}

function ibanFehlerText(code: string, bank: string, text: TextFunktion): string | undefined {
  switch (code) {
    case 'NotNull':
    case 'NotEmpty':
      return text('finanzen.formular.fehler.iban');
    case 'IbanVergeben':
      return text('finanzen.formular.fehler.ibanVergeben');
    case 'IbanAndererBank':
      return text('finanzen.formular.fehler.ibanAndererBank', { bank });
    case 'IbanNichtVonBank':
      return text('finanzen.formular.fehler.ibanNichtVonBank');
    case 'NichtAenderbar':
      return text('finanzen.formular.fehler.ibanFest');
    default:
      return undefined;
  }
}

/** „2,25“ bzw. „2.25“ im Format, für Platzhalter und Fehlertext. */
export function zinssatzBeispiel(format: string): string {
  return zahlEingabeText('2.25', format, 'prozent', 2);
}

/** Die IBAN in Vierergruppen und Großbuchstaben, wie sie auf Karten und Auszügen steht. */
export function ibanGruppiert(eingabe: string): string {
  return eingabe
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/(.{4})(?=.)/g, '$1 ');
}
