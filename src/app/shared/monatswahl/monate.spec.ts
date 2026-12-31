import { imZeitraum, jahrVon, monatAusTeilen, monateDesJahres, monatPlus } from './monate';

describe('Monate', () => {
  it('rechnet Monate weiter und zurück, auch über den Jahreswechsel', () => {
    expect(monatPlus('2024-03', 1)).toBe('2024-04');
    expect(monatPlus('2024-03', -1)).toBe('2024-02');
    expect(monatPlus('2024-12', 1)).toBe('2025-01');
    expect(monatPlus('2025-01', -1)).toBe('2024-12');
    expect(monatPlus('2024-11', 14)).toBe('2026-01');
    expect(monatPlus('2024-02', -26)).toBe('2021-12');
  });

  it('setzt Monate aus Jahr und Nummer zusammen, mit führenden Nullen', () => {
    expect(monatAusTeilen(2024, 3)).toBe('2024-03');
    expect(monatAusTeilen(2024, 12)).toBe('2024-12');
    expect(jahrVon('2024-03')).toBe(2024);
  });

  it('nennt die zwölf Monate eines Jahres, Januar zuerst', () => {
    const monate = monateDesJahres(2024);
    expect(monate).toHaveLength(12);
    expect(monate[0]).toBe('2024-01');
    expect(monate[11]).toBe('2024-12');
  });

  it('vergleicht Monate als Text über den Jahreswechsel richtig, Grenzen eingeschlossen', () => {
    expect('2023-12' < '2024-01').toBe(true);
    expect(imZeitraum('2022-11', '2022-11', '2026-12')).toBe(true);
    expect(imZeitraum('2026-12', '2022-11', '2026-12')).toBe(true);
    expect(imZeitraum('2022-10', '2022-11', '2026-12')).toBe(false);
    expect(imZeitraum('2027-01', '2022-11', '2026-12')).toBe(false);
  });
});
