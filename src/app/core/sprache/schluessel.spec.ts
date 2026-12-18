import { istSchluessel } from './schluessel';

describe('istSchluessel', () => {
  it('erkennt einen Schlüssel aus de.json', () => {
    expect(istSchluessel('aktion.abmelden')).toBe(true);
  });

  it('lehnt Texte, Teilpfade und unbekannte Pfade ab', () => {
    expect(istSchluessel('Anmelden – Haushaltsbuch')).toBe(false);
    expect(istSchluessel('aktion')).toBe(false);
    expect(istSchluessel('aktion.abmelden.mehr')).toBe(false);
    expect(istSchluessel('aktion.toString')).toBe(false);
  });
});
