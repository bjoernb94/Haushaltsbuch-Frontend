import { anfrageAus } from './vertrag-anfrage';
import { deBetrag, deProzent, LEER, PFLICHT } from './vertrag-testdaten';

describe('anfrageAus', () => {
  it('schickt leere Felder als null, nie als ""', () => {
    expect(anfrageAus(PFLICHT)).toEqual({
      anbieter: 'Anbieter',
      bezeichnung: null,
      kategorieId: 'k1',
      vertragsnummer: null,
      waehrung: 'EUR',
      preise: [{ gueltigAb: '2027-01-01', betrag: '19.99' }],
      zahlweise: 'MONATLICH',
      beginn: '2027-01-01',
      zahlungsweg: null,
      kuendbar: true,
      laufzeitende: null,
      verlaengerung: null,
      kuendigungsfristMonate: null,
      gekuendigtZum: null,
      notiz: null,
      anteilProzent: null,
      einmalkosten: [],
      preissteigerung: null,
      preisgarantieBis: null,
      erinnerungSonderkuendigung: true,
    });
    expect(Object.values(anfrageAus(LEER))).not.toContain('');
  });

  it('kürzt Texte und liest nur aus Leerzeichen bestehende als null', () => {
    const anfrage = anfrageAus({ ...PFLICHT, anbieter: ' A ', bezeichnung: '  ', notiz: ' N ' });
    expect(anfrage).toMatchObject({ anbieter: 'A', bezeichnung: null, notiz: 'N' });
  });

  it.each(['', 'abc', '12.50'])('schickt den Betrag „%s“ als null', (b) => {
    expect(anfrageAus({ ...PFLICHT, betrag: deBetrag(b) }).preise[0].betrag).toBeNull();
  });

  it('der Betrag ist der erste Preis ab Vertragsbeginn, die Liste folgt in ihrer Reihenfolge', () => {
    const anfrage = anfrageAus({
      ...PFLICHT,
      beginn: '2026-01-01',
      preise: [
        { gueltigAb: '2027-01-01', betrag: deBetrag('24,99'), automatisch: false },
        { gueltigAb: '2025-01-01', betrag: deBetrag(''), automatisch: false },
      ],
    });
    expect(anfrage.preise).toEqual([
      { gueltigAb: '2026-01-01', betrag: '19.99' },
      { gueltigAb: '2027-01-01', betrag: '24.99' },
      { gueltigAb: '2025-01-01', betrag: null },
    ]);
  });

  it('schickt die Einmalkosten als Zahlen, Leeres als null', () => {
    const anfrage = anfrageAus({
      ...PFLICHT,
      einmalkosten: [
        { bezeichnung: ' Router ', betrag: deBetrag('1.049,50'), faelligAm: '2026-03-01' },
        { bezeichnung: '', betrag: deBetrag('abc'), faelligAm: '' },
      ],
    });
    expect(anfrage.einmalkosten).toEqual([
      { bezeichnung: 'Router', betrag: '1049.5', faelligAm: '2026-03-01' },
      { bezeichnung: null, betrag: null, faelligAm: null },
    ]);
    expect(anfrageAus(PFLICHT).einmalkosten).toEqual([]);
  });

  it('schickt die Regel nur mit eingeschaltetem Schalter, zur Art nur den passenden Wert', () => {
    const regel = {
      ...PFLICHT,
      steigerungswert: deBetrag('2,75'),
      rhythmus: 'VIERTELJAEHRLICH' as const,
      naechsteErhoehungAm: '2027-01-01',
      preisgarantieBis: '2026-12-31',
      erinnerungSonderkuendigung: false,
    };
    expect(anfrageAus(regel)).toMatchObject({
      preissteigerung: null,
      preisgarantieBis: '2026-12-31',
      erinnerungSonderkuendigung: false,
    });
    expect(anfrageAus({ ...regel, steigt: true }).preissteigerung).toEqual({
      art: 'PROZENT',
      prozent: '2.75',
      betrag: null,
      rhythmus: 'VIERTELJAEHRLICH',
      naechsteAm: '2027-01-01',
    });
    expect(
      anfrageAus({
        ...regel,
        steigt: true,
        steigerungsart: 'BETRAG',
        steigerungswert: deBetrag('1,50'),
      }).preissteigerung,
    ).toMatchObject({ prozent: null, betrag: '1.5' });
    expect(
      anfrageAus({
        ...regel,
        steigt: true,
        steigerungswert: deBetrag('x'),
        naechsteErhoehungAm: '',
      }).preissteigerung,
    ).toMatchObject({ prozent: null, naechsteAm: null });
  });

  it('schickt den Anteil als Zahl, leer als null', () => {
    expect(anfrageAus({ ...PFLICHT, anteilProzent: deProzent('33,3') }).anteilProzent).toBe('33.3');
    expect(anfrageAus({ ...PFLICHT, anteilProzent: deProzent(' ') }).anteilProzent).toBeNull();
  });

  it('schickt die Frist als Zahl, auch 0', () => {
    expect(anfrageAus({ ...PFLICHT, kuendigungsfristMonate: '0' }).kuendigungsfristMonate).toBe(0);
    expect(anfrageAus({ ...PFLICHT, kuendigungsfristMonate: '3' }).kuendigungsfristMonate).toBe(3);
  });

  it('nicht kündbar: invertiert, ohne Verlängerung und Frist, aber mit Beginn und Laufzeitende', () => {
    const anfrage = anfrageAus({
      ...PFLICHT,
      nichtKuendbar: true,
      beginn: '2013-01-01',
      laufzeitende: '2030-12-31',
      verlaengerung: 'MONATLICH',
      kuendigungsfristMonate: '3',
    });
    expect(anfrage).toMatchObject({
      kuendbar: false,
      beginn: '2013-01-01',
      laufzeitende: '2030-12-31',
      verlaengerung: null,
      kuendigungsfristMonate: null,
    });
  });

  it('schickt „Gekündigt zum“ nur mit Haken', () => {
    const werte = { ...PFLICHT, gekuendigtZum: '2027-06-30' };
    expect(anfrageAus(werte).gekuendigtZum).toBeNull();
    expect(anfrageAus({ ...werte, gekuendigt: true }).gekuendigtZum).toBe('2027-06-30');
  });
});
