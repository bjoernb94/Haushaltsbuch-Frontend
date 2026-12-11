import { Feldfehler, Komponente, Passwortregel, RegistrierungAnfrage } from '../../../core/api/api';
import { anfragePruefen } from '../../../core/pruefung/pruefung';
import { passwortFehlerText, passwortPruefen } from './passwort-regeln';

export const FELDER = ['email', 'passwort', 'vorname', 'name', 'komponenten'] as const;

export type Feld = (typeof FELDER)[number];

export interface RegistrierungWerte {
  email: string;
  passwort: string;
  name: string;
  vorname: string;
  komponenten: Komponente[];
}

/** Code für {@code EMAIL_BEREITS_VERGEBEN}, das ohne {@code felder} kommt, am Feld der E-Mail-Adresse. */
export const EMAIL_VERGEBEN = 'EMAIL_BEREITS_VERGEBEN';

/**
 * Die Anfrage aus den Eingaben; Texte ohne Leerraum am Rand, das Passwort unverändert. Die Komponenten gehören
 * seit Backend #223 zum Haushalt (Schritt 2, #218) und gehen hier nicht mehr mit.
 */
export function registrierungAnfrage(w: RegistrierungWerte): RegistrierungAnfrage {
  return {
    email: w.email.trim(),
    passwort: w.passwort,
    name: w.name.trim(),
    vorname: w.vorname.trim(),
  };
}

/**
 * Feldfehler vor dem Absenden: die Feldregeln der Anfrage (ADR 0025 im Backend) und die Passwortrichtlinie, soweit
 * sie sich vorab prüfen lässt.
 */
export function registrierungPruefen(
  w: RegistrierungWerte,
  passwortregeln: readonly Passwortregel[],
): Feldfehler[] {
  return [
    ...anfragePruefen('RegistrierungAnfrage', registrierungAnfrage(w)),
    // Bis #218 die Auswahl in Schritt 2 verlegt, prüft die Seite sie selbst.
    ...(w.komponenten.length ? [] : [{ feld: 'komponenten', code: 'NotEmpty', parameter: {} }]),
    ...passwortPruefen(passwortregeln, w.passwort, w.email),
  ];
}

/** Das Formularfeld zum Pfad eines Feldfehlers; {@code komponenten[1]} gehört zur ganzen Auswahl. */
export function registrierungFeld(pfad: string): Feld | undefined {
  const name = pfad.replace(/\[\d+\]$/, '');
  return FELDER.find((feld) => feld === name);
}

const PFLICHT_TEXT: Readonly<Record<Feld, string>> = {
  email: 'Bitte gib deine E-Mail-Adresse ein.',
  passwort: 'Bitte gib ein Passwort ein.',
  name: 'Bitte gib deinen Namen ein.',
  vorname: 'Bitte gib deinen Vornamen ein.',
  komponenten: 'Bitte wähle mindestens eine Komponente aus.',
};

/** Eigener Text der Registrierung; {@code undefined}, wenn der allgemeine aus {@code core/fehler} passt. */
export function registrierungFehlerText(
  feld: Feld,
  { code, parameter }: Feldfehler,
): string | undefined {
  if (code === 'NotNull' || code === 'NotEmpty') {
    return PFLICHT_TEXT[feld];
  }
  if (feld === 'email' && code === EMAIL_VERGEBEN) {
    return 'Für diese E-Mail-Adresse gibt es bereits ein Konto.';
  }
  // Size ist hier die Länge aus der Richtlinie oder die Höchstlänge des Felds, beides mit dem Text der Richtlinie.
  return feld === 'passwort' ? passwortFehlerText({ code, parameter }) : undefined;
}
