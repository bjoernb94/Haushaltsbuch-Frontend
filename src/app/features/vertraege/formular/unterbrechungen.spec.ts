import { unterbrechungFehlerText } from './unterbrechungen';

describe('unterbrechungFehlerText', () => {
  const unterbrechung = {
    id: 'u',
    von: '2025-06-01',
    bis: '2025-08-31',
    art: 'KUENDIGUNG',
  } as const;

  it('Fehlertexte mit dem Tag der ersten bzw. letzten Unterbrechung', () => {
    expect(unterbrechungFehlerText('BeginnVorUnterbrechung', [unterbrechung])).toBe(
      'Der Vertragsbeginn muss vor der ersten Unterbrechung (ab 01.06.2025) liegen.',
    );
    expect(unterbrechungFehlerText('KuendigungNachUnterbrechung', [unterbrechung])).toBe(
      'Die Kündigung muss nach der letzten Unterbrechung (bis 31.08.2025) liegen.',
    );
    expect(unterbrechungFehlerText('LaufzeitendeNachAktuellemBeginn', [unterbrechung])).toBe(
      'Das Laufzeitende muss nach der letzten Unterbrechung (bis 31.08.2025) liegen.',
    );
  });

  it('Fehlertexte ohne verbleibende Unterbrechung ohne Tag', () => {
    expect(unterbrechungFehlerText('BeginnVorUnterbrechung', [])).toBe(
      'Der Vertragsbeginn muss vor der ersten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('KuendigungNachUnterbrechung', [])).toBe(
      'Die Kündigung muss nach der letzten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('LaufzeitendeNachAktuellemBeginn', [])).toBe(
      'Das Laufzeitende muss nach der letzten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('UnterbrechungenGetrennt', [])).toBe(
      'Die Unterbrechungen überschneiden sich.',
    );
    expect(unterbrechungFehlerText('NotNull', [])).toBeNull();
  });
});
