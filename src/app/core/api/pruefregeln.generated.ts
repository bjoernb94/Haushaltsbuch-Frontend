// Erzeugt von scripts/pruefregeln-erzeugen.mjs aus der OpenAPI des Backends (npm run api:typen).
// Nicht von Hand ändern. Prüfen: core/pruefung.

/** Code einer Feldregel, wie im Feldfehler des Backends. */
export type RegelCode =
  | 'DecimalMax'
  | 'DecimalMin'
  | 'Digits'
  | 'Email'
  | 'ErlaubteWaehrung'
  | 'Max'
  | 'Min'
  | 'NotEmpty'
  | 'NotNull'
  | 'PlausiblesDatum'
  | 'PositiverBetrag'
  | 'Size';

/** Anfrage (Schema eines Request-Bodys) mit Feldregeln. */
export type Anfrage =
  | 'AnmeldungAnfrage'
  | 'KomponentenAenderung'
  | 'KontoLoeschungAnfrage'
  | 'RegistrierungAnfrage'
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
  KomponentenAenderung: {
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
  KontoLoeschungAnfrage: {
    'passwort': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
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
    'komponenten': {
      regeln: [
        { code: 'NotEmpty', parameter: {} },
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
    'vorname': { bereinigt: true,
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'Size', parameter: {"max":255} },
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
        { code: 'Digits', parameter: {"fraction":1,"integer":3} },
      ],
    },
    'beginn': {
      regeln: [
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
        { code: 'NotNull', parameter: {} },
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'einmalkosten[].betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'einmalkosten[].betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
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
        { code: 'NotNull', parameter: {} },
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'preise[].betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].gueltigAb': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preisgarantieBis': {
      regeln: [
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
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'preissteigerung.betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.naechsteAm': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.prozent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"inclusive":false,"value":"0"} },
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
        { code: 'Digits', parameter: {"fraction":1,"integer":3} },
      ],
    },
    'beginn': {
      regeln: [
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
        { code: 'NotNull', parameter: {} },
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'einmalkosten[].betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'einmalkosten[].betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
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
        { code: 'NotNull', parameter: {} },
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'preise[].betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].gueltigAb': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preisgarantieBis': {
      regeln: [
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
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'preissteigerung.betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.naechsteAm': {
      regeln: [
        { code: 'NotNull', parameter: {} },
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.prozent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"inclusive":false,"value":"0"} },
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
        { code: 'Digits', parameter: {"fraction":1,"integer":3} },
      ],
    },
    'beginn': {
      regeln: [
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
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'einmalkosten[].betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'einmalkosten[].betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'einmalkosten[].bezeichnung': { bereinigt: true,
      regeln: [
        { code: 'Size', parameter: {"max":200} },
      ],
    },
    'einmalkosten[].faelligAm': {
      regeln: [
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'gekuendigtZum': {
      regeln: [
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
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'preise[].betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preise[].gueltigAb': {
      regeln: [
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preisgarantieBis': {
      regeln: [
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.betrag': {
      regeln: [
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'preissteigerung.betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'preissteigerung.naechsteAm': {
      regeln: [
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'preissteigerung.prozent': {
      regeln: [
        { code: 'DecimalMax', parameter: {"value":"100"} },
        { code: 'DecimalMin', parameter: {"inclusive":false,"value":"0"} },
        { code: 'Digits', parameter: {"fraction":2,"integer":3} },
      ],
    },
    'preissteigerungBetrachtetBis': {
      regeln: [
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
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
    'unterbrechungen[].von': {
      regeln: [
        { code: 'PlausiblesDatum', parameter: {"bis":"2199-12-31","von":"1900-01-01"} },
      ],
    },
  },
  VertragWiederaufnahme: {
    'betrag': {
      regeln: [
        { code: 'PositiverBetrag', parameter: {} },
      ],
    },
    'betrag.waehrung': {
      regeln: [
        { code: 'ErlaubteWaehrung', parameter: {"waehrungen":["EUR"]} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'betrag.wert': {
      regeln: [
        { code: 'Digits', parameter: {"fraction":2,"integer":17} },
        { code: 'NotNull', parameter: {} },
      ],
    },
    'datum': {
      regeln: [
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
