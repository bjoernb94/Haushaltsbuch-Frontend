import { TestBed } from '@angular/core/testing';
import { MonatsbuchungAntwort } from '../../../core/api/api';
import { ANFANGSBESTAND, AUSGABE, EINNAHME, NICHT_IM_AUSZUG } from './buchung-testdaten';
import { BuchungZeile } from './buchung-zeile';

async function zeile(buchung: MonatsbuchungAntwort, waehrung = 'EUR') {
  const fixture = TestBed.createComponent(BuchungZeile);
  fixture.componentRef.setInput('buchung', buchung);
  fixture.componentRef.setInput('waehrung', waehrung);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const text = (selektor: string) =>
    el.querySelector(selektor)?.textContent?.replace(/\s+/g, ' ').trim();
  return { el, text, fixture };
}

describe('BuchungZeile', () => {
  it('zeigt Name, Datum mit Verwendungszweck und die Ausgabe rot mit Vorzeichen (KO-3)', async () => {
    const { el, text } = await zeile(AUSGABE);
    expect(text('b')).toBe('Wocheneinkauf');
    expect(text('.text > span')).toBe('14.12.2026 · Supermarkt Musterstadt');
    expect(text('.betrag')).toBe('-86,40 €');
    expect(el.querySelector('.betrag.ausgabe')).not.toBeNull();
    expect(el.querySelector('app-chip')).toBeNull();
  });

  it('zeigt Einnahmen grün mit „+“, in der Währung des Kontos', async () => {
    const { el, text } = await zeile(EINNAHME, 'CHF');
    expect(text('.betrag')).toBe('+3.450,00 CHF');
    expect(el.querySelector('.betrag.einnahme')).not.toBeNull();
  });

  it('zeigt ohne Verwendungszweck nur das Datum', async () => {
    const { text } = await zeile({ ...AUSGABE, verwendungszweck: null });
    expect(text('.text > span')).toBe('14.12.2026');
  });

  it.each([
    [NICHT_IM_AUSZUG, 'noch nicht im Auszug', 'warnung'],
    [
      { ...NICHT_IM_AUSZUG, kennzeichen: 'VON_HAND_ERFASST' as const },
      'von Hand erfasst',
      'neutral',
    ],
  ])('zeigt das Label je Kennzeichen (KO-4): %#', async (buchung, label, ton) => {
    const { el, text } = await zeile(buchung);
    expect(text('app-chip')).toBe(label);
    expect(el.querySelector('app-chip')!.getAttribute('data-ton')).toBe(ton);
    // Info-Knöpfe gibt es nur an automatisch berechneten.
    expect(el.querySelector('app-info-knopf button')).toBeNull();
  });

  it('benennt den Anfangsbestand, ohne Farbe und „+“, mit Info zum eingegebenen Kontostand', async () => {
    const { el, text, fixture } = await zeile(ANFANGSBESTAND);
    expect(text('b')).toBe('Anfangsbestand');
    expect(text('.betrag')).toBe('1.000,00 €');
    expect(el.querySelector('.betrag.einnahme, .betrag.ausgabe')).toBeNull();
    expect(text('app-chip')).toBe('automatisch berechnet');
    expect(el.querySelector('app-chip')!.getAttribute('data-ton')).toBe('info');
    const info = el.querySelector<HTMLButtonElement>('app-info-knopf button')!;
    expect(info.getAttribute('aria-label')).toBe('Info zu Anfangsbestand');
    info.click();
    await fixture.whenStable();
    expect([...el.querySelectorAll('.blase li')].map((li) => li.textContent)).toEqual([
      'Berechnet aus dem Kontostand, den du eingegeben hast. So viel war vor der ersten Buchung auf dem Konto.',
      'Importierst du ältere Auszüge, passt sich der Betrag an. Den Kontostand korrigierst du unter „Konto bearbeiten“.',
    ]);
  });

  it('benennt einen Ausgleich nach seinem Monat, ohne Info bis zum Import (#356)', async () => {
    const { el, text } = await zeile({
      ...ANFANGSBESTAND,
      herkunft: 'AUSGLEICH',
      betragMitVorzeichen: '-120.00',
      datum: '2026-11-30',
      berechnung: { ...ANFANGSBESTAND.berechnung!, grund: 'FEHLENDE_AUSZUEGE' },
    });
    expect(text('b')).toBe('Ausgleich November 2026');
    expect(text('.betrag')).toBe('-120,00 €');
    expect(el.querySelector('app-info-knopf button')).toBeNull();
  });
});
