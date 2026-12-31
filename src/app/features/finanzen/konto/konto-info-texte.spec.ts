import { TestBed } from '@angular/core/testing';
import { BankkontoDetailsAntwort, MonatsbuchungAntwort } from '../../../core/api/api';
import { Format } from '../../../core/sprache/formate';
import { testText } from '../../../core/sprache/sprache-testdaten';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { KONTO_DETAILS } from '../konto-formular/konto-testdaten';
import { ANFANGSBESTAND, buchungsmonat } from './buchung-testdaten';
import { berechnungInfo, bilanzKennzahlen, kontostandInfo } from './konto-info-texte';

const DE = { text: testText, format: 'de-DE' as Format, sprache: 'de', waehrung: 'EUR' };
const EN = { ...DE, format: 'en-GB' as Format, sprache: 'en' };

async function englisch() {
  await TestBed.inject(SpracheZustand).wechseln('en');
}

/** Der Ausgleich im November wie im Artboard „KontoAusgleich“, mit dem Grund des Tests. */
function ausgleich(
  angaben: Partial<NonNullable<MonatsbuchungAntwort['berechnung']>>,
): MonatsbuchungAntwort {
  return {
    ...ANFANGSBESTAND,
    herkunft: 'AUSGLEICH',
    betrag: '120.00',
    betragMitVorzeichen: '-120.00',
    berechnung: { ...ANFANGSBESTAND.berechnung!, ...angaben },
  };
}

/** Geschützte Leerzeichen (vor „€“) als normale, damit die Erwartungen lesbar bleiben. */
const leer = (t: string) => t.replace(/\s/g, ' ');
const kontostand = (...a: Parameters<typeof kontostandInfo>) => kontostandInfo(...a).map(leer);
const berechnung = (...a: Parameters<typeof berechnungInfo>) => berechnungInfo(...a).map(leer);

const LUECKE = { fehltVon: '2026-11-01', fehltBis: '2026-11-30' } as const;

// Sprache und Format merkt sich der Browser; die nächsten Tests beginnen wieder deutsch.
afterEach(() => localStorage.clear());

describe('kontostandInfo (KS-9)', () => {
  const MIT_ABWEICHUNG: BankkontoDetailsAntwort = {
    ...KONTO_DETAILS,
    buchungenVonHand: 1,
    kontostandLautAuszug: { datum: '2026-12-20', betrag: '2562.40' },
    abweichungVomAuszug: { nichtImAuszug: '-39.90', vonHandNachStand: '-42.00' },
  };

  it('nennt den Betrag laut Auszug und die Buchungen von Hand, die ihn trennen', () => {
    expect(kontostand(MIT_ABWEICHUNG, DE)).toEqual([
      'Laut Auszug vom 20.12.2026 2.562,40 €.',
      'Dazu kommen -39,90 € aus Buchungen, die noch in keinem Auszug stehen.',
      'Dazu kommt 1 Buchung von Hand mit -42,00 €.',
    ]);
  });

  it('auf Englisch, mit mehreren Buchungen von Hand', async () => {
    await englisch();
    expect(kontostand({ ...MIT_ABWEICHUNG, buchungenVonHand: 2 }, EN)).toEqual([
      'According to the statement of 20/12/2026: €2,562.40.',
      "Plus -€39.90 from transactions that aren't in any statement yet.",
      'Plus 2 manual transactions with -€42.00.',
    ]);
  });

  it('lässt fehlende Summen weg', () => {
    const nurDanach = {
      ...MIT_ABWEICHUNG,
      abweichungVomAuszug: { nichtImAuszug: null, vonHandNachStand: '-42.00' },
    };
    expect(kontostand(nurDanach, DE)).toEqual([
      'Laut Auszug vom 20.12.2026 2.562,40 €.',
      'Dazu kommt 1 Buchung von Hand mit -42,00 €.',
    ]);
  });

  it('hat ohne Abweichung keine Sätze, also keinen Knopf', () => {
    expect(kontostand({ ...MIT_ABWEICHUNG, abweichungVomAuszug: null }, DE)).toEqual([]);
    expect(kontostand(KONTO_DETAILS, DE)).toEqual([]);
  });

  it('erklärt ohne Auszug den Kontostand aus Eingabe und Buchungen von Hand', async () => {
    const ohneAuszug: BankkontoDetailsAntwort = {
      ...KONTO_DETAILS,
      stand: null,
      buchungenVonHand: 2,
      eingegebenerKontostand: { datum: '2026-11-30', betrag: '1000.00' },
    };
    expect(kontostand(ohneAuszug, DE)).toEqual([
      'Berechnet aus dem Kontostand, den du eingegeben hast, und deinen Buchungen von Hand.',
    ]);
    await englisch();
    expect(kontostand(ohneAuszug, EN)).toEqual([
      'Calculated from the balance you entered and your manual transactions.',
    ]);
    expect(kontostand({ ...ohneAuszug, buchungenVonHand: 0 }, EN)).toEqual([]);
  });
});

describe('berechnungInfo (BU-6)', () => {
  it('erklärt den Anfangsbestand aus dem eingegebenen Kontostand', () => {
    expect(berechnung(ANFANGSBESTAND, DE)).toEqual([
      'Berechnet aus dem Kontostand, den du eingegeben hast. So viel war vor der ersten Buchung auf dem Konto.',
      'Importierst du ältere Auszüge, passt sich der Betrag an. Den Kontostand korrigierst du unter „Konto bearbeiten“.',
    ]);
  });

  it('nennt beim Anfangsbestand aus dem ältesten Auszug die Datei', async () => {
    const ausAuszug = (datei: string | null) => ({
      ...ANFANGSBESTAND,
      berechnung: { ...ANFANGSBESTAND.berechnung!, grund: 'AELTESTER_AUSZUG' as const, datei },
    });
    expect(berechnung(ausAuszug('Kontoauszug_2022-11.pdf'), DE)).toEqual([
      'Übernommen aus dem Anfangssaldo von Kontoauszug_2022-11.pdf. So viel war vor der ersten Buchung auf dem Konto.',
      'Importierst du ältere Auszüge, passt sich der Betrag an.',
    ]);
    expect(berechnung(ausAuszug(null), DE)[0]).toBe(
      'Übernommen aus dem Anfangssaldo deines ältesten Auszugs. So viel war vor der ersten Buchung auf dem Konto.',
    );
    await englisch();
    expect(berechnung(ausAuszug('Kontoauszug_2022-11.pdf'), EN)).toEqual([
      'Taken from the opening balance of Kontoauszug_2022-11.pdf. This is how much was in the account before the first transaction.',
      'If you import older statements, the amount adjusts.',
    ]);
    expect(berechnung(ausAuszug(null), EN)[0]).toBe(
      'Taken from the opening balance of your oldest statement. This is how much was in the account before the first transaction.',
    );
  });

  const FEHLEND = ausgleich({
    grund: 'FEHLENDE_AUSZUEGE',
    ...LUECKE,
    saldoDavor: '770.00',
    saldoDanach: '650.00',
  });

  it('erklärt den Ausgleich für einen fehlenden Zeitraum mit den Salden davor und danach', async () => {
    expect(berechnung(FEHLEND, DE)).toEqual([
      'Daten vom 01.11.2026 bis 30.11.2026 fehlen. Davor waren es 770,00 €, danach 650,00 €. Dieser Betrag gleicht den Unterschied aus.',
      'Importierst du den fehlenden Auszug, verschwindet der Ausgleich. Als Einnahme oder Ausgabe zählt er nicht.',
    ]);
    await englisch();
    expect(berechnung(FEHLEND, EN)).toEqual([
      'Data from 01/11/2026 to 30/11/2026 is missing. Before it was €770.00, after it €650.00. This amount makes up the difference.',
      "If you import the missing statement, the adjustment disappears. It doesn't count as income or expense.",
    ]);
  });

  it('lässt beim fehlenden Zeitraum weg, was das Backend nicht nennt', () => {
    const ohneSalden = ausgleich({ grund: 'FEHLENDE_AUSZUEGE', ...LUECKE });
    expect(berechnung(ohneSalden, DE)[0]).toBe(
      'Daten vom 01.11.2026 bis 30.11.2026 fehlen. Dieser Betrag gleicht den Unterschied aus.',
    );
  });

  it('erklärt den Ausgleich zum eingegebenen Kontostand, mit Zeitraum nur, wenn einer fehlt (KS-13)', async () => {
    const mitLuecke = ausgleich({ grund: 'EINGEGEBENER_KONTOSTAND', ...LUECKE });
    expect(berechnung(mitLuecke, DE)).toEqual([
      'Daten vom 01.11.2026 bis 30.11.2026 fehlen. Dieser Betrag gleicht den Unterschied zum Kontostand aus, den du eingegeben hast.',
      'Importierst du die fehlenden Auszüge später, passt sich der Ausgleich an. Als Einnahme oder Ausgabe zählt er nicht.',
    ]);
    expect(berechnung(ausgleich({ grund: 'EINGEGEBENER_KONTOSTAND' }), DE)[0]).toBe(
      'Dieser Betrag gleicht den Unterschied zum Kontostand aus, den du eingegeben hast.',
    );
    await englisch();
    expect(berechnung(mitLuecke, EN)).toEqual([
      'Data from 01/11/2026 to 30/11/2026 is missing. This amount makes up the difference to the balance you entered.',
      "If you import the missing statements later, the adjustment changes. It doesn't count as income or expense.",
    ]);
  });

  it('erklärt den Ausgleich für eine nicht vollständig gelesene Datei (KS-16)', async () => {
    const unvollstaendig = (datei: string | null) =>
      ausgleich({ grund: 'UNVOLLSTAENDIGER_AUSZUG', datei });
    expect(berechnung(unvollstaendig('Kontoauszug_2024-08.pdf'), DE)).toEqual([
      'In Kontoauszug_2024-08.pdf konnten nicht alle Buchungen gelesen werden. Dieser Betrag gleicht den Unterschied aus. Als Einnahme oder Ausgabe zählt er nicht.',
    ]);
    expect(berechnung(unvollstaendig(null), DE)).toEqual([
      'In einem deiner Auszüge konnten nicht alle Buchungen gelesen werden. Dieser Betrag gleicht den Unterschied aus. Als Einnahme oder Ausgabe zählt er nicht.',
    ]);
    await englisch();
    expect(berechnung(unvollstaendig('Kontoauszug_2024-08.pdf'), EN)).toEqual([
      "Not all transactions in Kontoauszug_2024-08.pdf could be read. This amount makes up the difference. It doesn't count as income or expense.",
    ]);
    expect(berechnung(unvollstaendig(null), EN)).toEqual([
      "Not all transactions in one of your statements could be read. This amount makes up the difference. It doesn't count as income or expense.",
    ]);
  });

  it('hat ohne Berechnung keine Sätze', () => {
    expect(berechnung({ ...ANFANGSBESTAND, berechnung: null }, DE)).toEqual([]);
  });
});

describe('bilanzKennzahlen (KO-8, KO-9)', () => {
  const MAERZ = buchungsmonat('2024-03', [], { einnahmen: '2500', ausgaben: '1873.4' });
  const titelUndWert = (k: ReturnType<typeof bilanzKennzahlen>) =>
    [k.einnahmen, k.ausgaben].map((z) => [z.titel, z.wert && leer(z.wert)]);

  it('nennt im laufenden Monat „bis heute“ und, mit Auszug, was danach fehlt', () => {
    const k = bilanzKennzahlen(MAERZ, '2024-03', { stand: '2024-03-20' }, DE);
    expect(titelUndWert(k)).toEqual([
      ['Einnahmen 03/2024', '2.500,00 €'],
      ['Ausgaben 03/2024', '1.873,40 €'],
    ]);
    expect(k.einnahmen.info).toEqual([
      'Alle Buchungen in diesem Monat bis heute, aus Kontoauszügen und von Hand.',
      'Was nach dem letzten Auszug vom 20.03.2024 gebucht wurde, fehlt, bis du es importierst oder von Hand erfasst.',
      'Umbuchungen von deinen anderen Konten zählen mit.',
    ]);
  });

  it('nennt in einem vergangenen Monat alle Buchungen des Monats, ohne den Stand', () => {
    const k = bilanzKennzahlen(MAERZ, '2026-12', { stand: '2026-12-20' }, DE);
    expect(k.ausgaben.info).toEqual([
      'Alle Buchungen im März 2024, aus Kontoauszügen und von Hand.',
      'Umbuchungen auf deine anderen Konten zählen mit.',
    ]);
  });

  it('auf Englisch, mit dem Monatsnamen der Sprache', async () => {
    await englisch();
    const k = bilanzKennzahlen(MAERZ, '2026-12', { stand: null }, EN);
    expect(titelUndWert(k)).toEqual([
      ['Income 03/2024', '€2,500.00'],
      ['Expenses 03/2024', '€1,873.40'],
    ]);
    expect(k.einnahmen.info[0]).toBe(
      'All transactions in March 2024, from statements and entered by hand.',
    );
  });

  it('zeigt ohne Eintrag im Konto „–“ und erklärt, wann Einnahmen und Ausgaben erscheinen', () => {
    const k = bilanzKennzahlen(null, '2026-12', { stand: null }, DE);
    expect(titelUndWert(k)).toEqual([
      ['Einnahmen', null],
      ['Ausgaben', null],
    ]);
    expect(k.einnahmen.info).toEqual(['Erscheinen, sobald das Konto Buchungen hat.']);
  });
});
