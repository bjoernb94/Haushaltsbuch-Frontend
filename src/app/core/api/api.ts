import { components } from './api.generated';

type Schemas = components['schemas'];

export type AnstehendeKuendigung = Schemas['AnstehendeKuendigung'];
export type Betrag = Schemas['Betrag'];
export type Erhoehungsrhythmus = Schemas['Erhoehungsrhythmus'];
export type Feldfehler = Schemas['Feldfehler'];
export type HaushaltAnfrage = Schemas['HaushaltAnfrage'];
export type HaushaltAntwort = Schemas['HaushaltAntwort'];
export type HaushaltWaehrungAenderung = Schemas['HaushaltWaehrungAenderung'];
export type Komponente = Schemas['Komponente'];
export type KomponentenAenderung = Schemas['KomponentenAenderung'];
export type KomponentenAntwort = Schemas['KomponentenAntwort'];
export type KontoLoeschungAnfrage = Schemas['KontoLoeschungAnfrage'];
export type KontoLoeschungAntwort = Schemas['KontoLoeschungAntwort'];
export type Kuendigung = Schemas['Kuendigung'];
export type Kuendigungsart = Schemas['Kuendigungsart'];
export type Passwortregel = Schemas['Passwortregel'];
export type PasswortrichtlinieAntwort = Schemas['PasswortrichtlinieAntwort'];
export type Preisaenderung = Schemas['Preisaenderung'];
export type Preispunkt = Schemas['Preispunkt'];
export type Preiszeilenart = Schemas['Preiszeilenart'];
export type Prognosepreis = Schemas['Prognosepreis'];
export type ProfilAntwort = Schemas['ProfilAntwort'];
export type RegistrierungAnfrage = Schemas['RegistrierungAnfrage'];
export type Steigerungsart = Schemas['Steigerungsart'];
export type Unterbrechungsart = Schemas['Unterbrechungsart'];
export type Verlaengerung = Schemas['Verlaengerung'];
export type VertragAenderung = Schemas['VertragAenderung'];
export type VertragAnfrage = Schemas['VertragAnfrage'];
export type VertragAntwort = Schemas['VertragAntwort'];
export type VertragEinmalkostenAnfrage = Schemas['VertragEinmalkostenAnfrage'];
export type VertragPreisAnfrage = Schemas['VertragPreisAnfrage'];
export type VertragPreissteigerungAnfrage = Schemas['VertragPreissteigerungAnfrage'];
export type VertragPreissteigerungAntwort = Schemas['VertragPreissteigerungAntwort'];
export type VertragPreisAntwort = Schemas['VertragPreisAntwort'];
export type VertragKategorieAntwort = Schemas['VertragKategorieAntwort'];
export type VertragKategorieSchluessel = Schemas['VertragKategorieSchluessel'];
export type VertragUnterbrechungAntwort = Schemas['VertragUnterbrechungAntwort'];
export type Vertragsstatus = Schemas['Vertragsstatus'];
export type VertragsuebersichtAntwort = Schemas['VertragsuebersichtAntwort'];
export type VertragVorschauAnfrage = Schemas['VertragVorschauAnfrage'];
export type VertragVorschauAntwort = Schemas['VertragVorschauAntwort'];
export type VertragVorschauPreisAntwort = Schemas['VertragVorschauPreisAntwort'];
export type VertragWiederaufnahme = Schemas['VertragWiederaufnahme'];
export type Zahlungsweg = Schemas['Zahlungsweg'];
export type Waehrung = Schemas['Waehrung'];
export type Zahlweise = Schemas['Zahlweise'];

/**
 * Fehlerantwort des Backends (ProblemDetail, siehe docs/api.md und ADR 0007 im Backend). Das
 * Feld {@code detail} fehlt hier bewusst: Es ist englisch und nur für Entwickler gedacht.
 */
export type Problem = Omit<Schemas['Problem'], 'detail'>;
