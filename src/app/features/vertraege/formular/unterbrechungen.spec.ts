import { unterbrechungFehlerText } from './unterbrechungen';
import { testText } from '../../../core/sprache/sprache-testdaten';

const DE = { format: 'de-DE', text: testText };

describe('unterbrechungFehlerText', () => {
  const unterbrechung = {
    id: 'u',
    von: '2025-06-01',
    bis: '2025-08-31',
    art: 'KUENDIGUNG',
  } as const;

  it('Fehlertexte mit dem Tag der ersten bzw. letzten Unterbrechung', () => {
    expect(unterbrechungFehlerText('BeginnVorUnterbrechung', [unterbrechung], DE)).toBe(
      'Der Vertragsbeginn muss vor der ersten Unterbrechung (ab 01.06.2025) liegen.',
    );
    expect(unterbrechungFehlerText('KuendigungNachUnterbrechung', [unterbrechung], DE)).toBe(
      'Die Kündigung muss nach der letzten Unterbrechung (bis 31.08.2025) liegen.',
    );
    expect(unterbrechungFehlerText('LaufzeitendeNachAktuellemBeginn', [unterbrechung], DE)).toBe(
      'Das Laufzeitende muss nach der letzten Unterbrechung (bis 31.08.2025) liegen.',
    );
  });

  it('Fehlertexte ohne verbleibende Unterbrechung ohne Tag', () => {
    expect(unterbrechungFehlerText('BeginnVorUnterbrechung', [], DE)).toBe(
      'Der Vertragsbeginn muss vor der ersten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('KuendigungNachUnterbrechung', [], DE)).toBe(
      'Die Kündigung muss nach der letzten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('LaufzeitendeNachAktuellemBeginn', [], DE)).toBe(
      'Das Laufzeitende muss nach der letzten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('UnterbrechungenGetrennt', [], DE)).toBe(
      'Die Unterbrechungen überschneiden sich.',
    );
    expect(unterbrechungFehlerText('NotNull', [], DE)).toBeNull();
  });
});
