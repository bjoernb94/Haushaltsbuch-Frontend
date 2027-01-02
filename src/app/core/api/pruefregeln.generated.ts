// Erzeugt von scripts/pruefregeln-erzeugen.mjs aus der OpenAPI des Backends (npm run api:typen).
// Nicht von Hand ändern. Prüfen: core/pruefung.

/** Code einer Feldregel, wie im Feldfehler des Backends. */
export type RegelCode =
  | 'Datum'
  | 'DecimalMax'
  | 'DecimalMin'
  | 'Dezimalzahl'
  | 'Digits'
  | 'Email'
  | 'ErlaubteSprache'
  | 'ErlaubteWaehrung'
  | 'ErlaubtesFormat'
  | 'Iban'
  | 'Max'
  | 'Min'
  | 'NotEmpty'
  | 'NotNull'
  | 'OhneVorzeichen'
  | 'PlausiblesDatum'
  | 'Positive'
  | 'PositiveOrZero'
  | 'Size';

/** Anfrage (Schema eines Request-Bodys) mit Feldregeln. */
export type Anfrage =
  | 'AnmeldungAnfrage'
  | 'BankkontoAenderung'
  | 'BankkontoAnfrage'
  | 'BuchungAenderung'
  | 'BuchungAnfrage'
  | 'HaushaltAnfrage'
  | 'HaushaltKomponentenAenderung'
  | 'HaushaltWaehrungAenderung'
  | 'KategorieAenderung'
  | 'KategorieAnfrage'
  | 'KontoLoeschungAnfrage'
  | 'KontoimportEntscheidungen'
  | 'KontoimportUebernahme'
  | 'NutzerFormatAenderung'
  | 'NutzerSpracheAenderung'
  | 'RegistrierungAnfrage'
  | 'SammelzuordnungAnfrage'
  | 'VertragAenderung'
  | 'VertragAnfrage'
  | 'VertragVorschauAnfrage'
  | 'VertragWiederaufnahme';

/** Eine Regel aus x-regeln: Code und Parameter, genau wie im Feldfehler. */
export interface Regel {
  readonly code: RegelCode;
  readonly parameter: Readonly<Record<string, unknown>>;
}

/** Regeln eines Felds; {@code bereinigt}: Text, den das Backend vor der Prüfung bereinigt (x-bereinigt). */
export interface Feldregeln {
  readonly regeln: readonly Regel[];
  readonly bereinigt?: true;
}

/** Feldregeln je Anfrage, Schlüssel ist der Feldpfad mit [] für Listeneinträge (z. B. preise[].gueltigAb). */
export const PRUEFREGELN: Readonly<Record<Anfrage, Readonly<Record<string, Feldregeln>>>> = {
  AnmeldungAnfrage: {
    'email': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'passwort': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
      ],
    },
  },
  BankkontoAenderung: {
    'bankName': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'iban': { bereinigt: true,
      regeln: [
        { code: 'Iban', parameter: {} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kontostand': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
      ],
    },
    'kontotyp': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'zinssatz': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"value":"0"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":3} },
      ],
    },
  },
  BankkontoAnfrage: {
    'bankName': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'iban': { bereinigt: true,
      regeln: [
        { code: 'Iban', parameter: {} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kontotyp': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'zinssatz': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"value":"0"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":3} },
      ],
    },
  },
  BuchungAenderung: {
    'betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
        { code: 'OhneVorzeichen', parameter: {} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'datum': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'richtung': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'verwendungszweck': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":500} },
      ],
    },
  },
  BuchungAnfrage: {
    'betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
        { code: 'OhneVorzeichen', parameter: {} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'datum': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'kontostandDavor': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'richtung': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'verwendungszweck': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":500} },
      ],
    },
  },
  HaushaltAnfrage: {
    'komponenten': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  HaushaltKomponentenAenderung: {
    'komponenten': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  HaushaltWaehrungAenderung: {
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  KategorieAenderung: {
    'art': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'ausgeblendet': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'farbe': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'fuerBuchungen': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'fuerVertraege': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  KategorieAnfrage: {
    'art': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'farbe': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'fuerBuchungen': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'fuerVertraege': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":100} },
      ],
    },
  },
  KontoLoeschungAnfrage: {
    'passwort': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
      ],
    },
  },
  KontoimportEntscheidungen: {
    'dateien[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].dateiId': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].einzeln[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].einzeln[].auswahl': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].einzeln[].position': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'PositiveOrZero', parameter: {} },
      ],
    },
    'kontostandBetrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
      ],
    },
    'nichtGefunden[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'nichtGefunden[].auswahl': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'nichtGefunden[].buchungId': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  KontoimportUebernahme: {
    'buchungsstand': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].dateiId': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].einzeln[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].einzeln[].auswahl': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'dateien[].einzeln[].position': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'PositiveOrZero', parameter: {} },
      ],
    },
    'kontostandBetrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
      ],
    },
    'nichtGefunden[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'nichtGefunden[].auswahl': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'nichtGefunden[].buchungId': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  NutzerFormatAenderung: {
    'format': { bereinigt: true,
      regeln: [
        { code: 'ErlaubtesFormat', parameter: {"formate":["de-DE","en-GB","en-US"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  NutzerSpracheAenderung: {
    'sprache': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteSprache', parameter: {"sprachen":["de","en"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  RegistrierungAnfrage: {
    'email': { bereinigt: true,
      regeln: [
        { code: 'Email', parameter: {"regexp":"^(?=[^@]{1,64}@)[A-Za-z0-9_%+\\-]+(?:\\.[A-Za-z0-9_%+\\-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9\\-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":255} },
      ],
    },
    'format': { bereinigt: true,
      regeln: [
        { code: 'ErlaubtesFormat', parameter: {"formate":["de-DE","en-GB","en-US"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'name': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":255} },
      ],
    },
    'passwort': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
        { code: 'Size', parameter: {"max":255} },
      ],
    },
    'sprache': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteSprache', parameter: {"sprachen":["de","en"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'vorname': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":255} },
      ],
    },
  },
  SammelzuordnungAnfrage: {
    'buchungIds': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":500,"min":1} },
      ],
    },
    'buchungIds[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  VertragAenderung: {
    'anbieter': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'anteilProzent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"value":"1"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":1,"integer":3} },
      ],
    },
    'beginn': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'bezeichnung': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'einmalkosten': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'einmalkosten[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'einmalkosten[].betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'einmalkosten[].bezeichnung': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'einmalkosten[].faelligAm': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'erinnerungSonderkuendigung': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'gekuendigtZum': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'kategorieId': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kuendbar': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kuendigungsfristMonate': {
      regeln: [
        { code: 'Max', parameter: {"value":24} },
        { code: 'Min', parameter: {"value":0} },
      ],
    },
    'laufzeitende': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'notiz': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":1000} },
      ],
    },
    'preise': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
        { code: 'Size', parameter: {"max":1200} },
      ],
    },
    'preise[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'preise[].gueltigAb': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preisgarantieBis': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.art': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'preissteigerung.naechsteAm': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.prozent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"inclusive":false,"value":"0"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":3} },
      ],
    },
    'preissteigerung.rhythmus': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'unterbrechungIds': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'unterbrechungIds[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'vertragsnummer': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'zahlweise': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  VertragAnfrage: {
    'anbieter': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'anteilProzent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"value":"1"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":1,"integer":3} },
      ],
    },
    'beginn': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'bezeichnung': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'einmalkosten': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'einmalkosten[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'einmalkosten[].betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'einmalkosten[].bezeichnung': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'einmalkosten[].faelligAm': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'erinnerungSonderkuendigung': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'gekuendigtZum': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'kategorieId': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kuendbar': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kuendigungsfristMonate': {
      regeln: [
        { code: 'Max', parameter: {"value":24} },
        { code: 'Min', parameter: {"value":0} },
      ],
    },
    'laufzeitende': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'notiz': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":1000} },
      ],
    },
    'preise': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
        { code: 'Size', parameter: {"max":1200} },
      ],
    },
    'preise[]': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'preise[].gueltigAb': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preisgarantieBis': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.art': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'preissteigerung.naechsteAm': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.prozent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"inclusive":false,"value":"0"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":3} },
      ],
    },
    'preissteigerung.rhythmus': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'vertragsnummer': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'zahlweise': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
  VertragVorschauAnfrage: {
    'anteilProzent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"value":"1"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":1,"integer":3} },
      ],
    },
    'beginn': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'einmalkosten': {
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'einmalkosten[].betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'einmalkosten[].bezeichnung': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'einmalkosten[].faelligAm': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'gekuendigtZum': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'kuendbar': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
    'kuendigungsfristMonate': {
      regeln: [
        { code: 'Max', parameter: {"value":24} },
        { code: 'Min', parameter: {"value":0} },
      ],
    },
    'laufzeitende': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preise': {
      regeln: [
        { code: 'Size', parameter: {"max":1200} },
      ],
    },
    'preise[].betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'preise[].gueltigAb': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preisgarantieBis': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'preissteigerung.naechsteAm': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.prozent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"inclusive":false,"value":"0"} },
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":3} },
      ],
    },
    'preissteigerungBetrachtetBis': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'unterbrechungen': {
      regeln: [
        { code: 'Size', parameter: {"max":100} },
      ],
    },
    'unterbrechungen[].bis': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'unterbrechungen[].von': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'waehrung': { bereinigt: true,
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR","USD","GBP","CHF","DKK","SEK","NOK","PLN","CZK","HUF","RON","ISK","TRY"]} },
      ],
    },
  },
  VertragWiederaufnahme: {
    'betrag': {
      regeln: [
        { code: 'Dezimalzahl', parameter: {"muster":"^-?[0-9]+(\\.[0-9]+)?$"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'Positive', parameter: {} },
      ],
    },
    'datum': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'kuendigungsfristMonate': {
      regeln: [
        { code: 'Max', parameter: {"value":24} },
        { code: 'Min', parameter: {"value":0} },
      ],
    },
    'laufzeitende': {
      regeln: [
        { code: 'Datum', parameter: {"muster":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'version': {
      regeln: [
        { code: 'NotNull', parameter: {} },
      ],
    },
  },
};
