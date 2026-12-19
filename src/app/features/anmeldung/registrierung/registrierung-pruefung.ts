import { Feldfehler, Passwortregel, RegistrierungAnfrage } from '../../../core/api/api';
import { anfragePruefen } from '../../../core/pruefung/pruefung';
import { FORMAT_ZUR_SPRACHE } from '../../../core/sprache/formate';
import { Schluessel, TextFunktion } from '../../../core/sprache/schluessel';
import { Sprache } from '../../../core/sprache/sprachen';
import { passwortFehlerText, passwortPruefen } from './passwort-regeln';

export const FELDER = ['email', 'passwort', 'vorname', 'name'] as const;

export type Feld = (typeof FELDER)[number];

export interface RegistrierungWerte {
  email: string;
  passwort: string;
  name: string;
  vorname: string;
}

/** Code für {@code EMAIL_BEREITS_VERGEBEN}, das ohne {@code felder} kommt, am Feld der E-Mail-Adresse. */
export const EMAIL_VERGEBEN = 'EMAIL_BEREITS_VERGEBEN';

/**
 * Die Anfrage aus den Eingaben; Texte ohne Leerraum am Rand, das Passwort unverändert. Dazu die Sprache der Oberfläche
 * als erste Wahl des Kontos und das Format zu ihr, nie ein gemerktes Format (es kann von einem anderen Konto stammen).
 */
export function registrierungAnfrage(
  w: RegistrierungWerte,
  sprache: Sprache,
): RegistrierungAnfrage {
  return {
    email: w.email.trim(),
    passwort: w.passwort,
    name: w.name.trim(),
    vorname: w.vorname.trim(),
    sprache,
    format: FORMAT_ZUR_SPRACHE[sprache],
  };
}

/**
 * Feldfehler vor dem Absenden: die Feldregeln der Anfrage (ADR 0025 im Backend) und die Passwortrichtlinie, soweit
 * sie sich vorab prüfen lässt.
 */
export function registrierungPruefen(
  w: RegistrierungWerte,
  passwortregeln: readonly Passwortregel[],
  sprache: Sprache,
): Feldfehler[] {
  return [
    ...anfragePruefen('RegistrierungAnfrage', registrierungAnfrage(w, sprache)),
    ...passwortPruefen(passwortregeln, w.passwort, w.email),
  ];
}

/** Das Formularfeld zum Pfad eines Feldfehlers. */
export function registrierungFeld(pfad: string): Feld | undefined {
  return FELDER.find((feld) => feld === pfad);
}

const PFLICHT_TEXT: Readonly<Record<Feld, Schluessel>> = {
  email: 'gemeinsam.fehler.feld.emailEingeben',
  passwort: 'anmeldung.registrierung.passwortFehlt',
  name: 'anmeldung.registrierung.nachnameFehlt',
  vorname: 'anmeldung.registrierung.vornameFehlt',
};

/**
 * Eigener Text der Registrierung; {@code undefined}, wenn der allgemeine aus {@code core/fehler} passt. Markiert die
 * Abhakliste die verletzte Passwortregel ({@code inListe}), steht am Feld nur der allgemeine Hinweis.
 */
export function registrierungFehlerText(
  feld: Feld,
  { code, parameter }: Feldfehler,
  text: TextFunktion,
  inListe = false,
): string | undefined {
  if (code === 'NotNull' || code === 'NotEmpty') {
    return text(PFLICHT_TEXT[feld]);
  }
  if (feld === 'email' && code === EMAIL_VERGEBEN) {
    return text('anmeldung.registrierung.emailVergeben');
  }
  if (feld === 'passwort' && inListe) {
    // Einzelheiten stehen nur in der Abhakliste, der Fehler erscheint nicht doppelt.
    return text('anmeldung.passwort.offen');
  }
  // Size ist hier die Länge aus der Richtlinie oder die Höchstlänge des Felds, beides mit dem Text der Richtlinie.
  return feld === 'passwort' ? passwortFehlerText({ code, parameter }, text) : undefined;
}
