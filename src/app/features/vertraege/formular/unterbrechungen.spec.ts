import { unterbrechungFehlerText } from './unterbrechungen';

describe('unterbrechungFehlerText', () => {
  const unterbrechung = {
    id: 'u',
    von: '2025-06-01',
    bis: '2025-08-31',
    art: 'KUENDIGUNG',
  } as const;

  it('Fehlertexte mit dem Tag der ersten bzw. letzten Unterbrechung', () => {
    expect(unterbrechungFehlerText('BeginnVorUnterbrechung', [unterbrechung], 'de-DE')).toBe(
      'Der Vertragsbeginn muss vor der ersten Unterbrechung (ab 01.06.2025) liegen.',
    );
    expect(unterbrechungFehlerText('KuendigungNachUnterbrechung', [unterbrechung], 'de-DE')).toBe(
      'Die Kündigung muss nach der letzten Unterbrechung (bis 31.08.2025) liegen.',
    );
    expect(
      unterbrechungFehlerText('LaufzeitendeNachAktuellemBeginn', [unterbrechung], 'de-DE'),
    ).toBe('Das Laufzeitende muss nach der letzten Unterbrechung (bis 31.08.2025) liegen.');
  });

  it('Fehlertexte ohne verbleibende Unterbrechung ohne Tag', () => {
    expect(unterbrechungFehlerText('BeginnVorUnterbrechung', [], 'de-DE')).toBe(
      'Der Vertragsbeginn muss vor der ersten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('KuendigungNachUnterbrechung', [], 'de-DE')).toBe(
      'Die Kündigung muss nach der letzten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('LaufzeitendeNachAktuellemBeginn', [], 'de-DE')).toBe(
      'Das Laufzeitende muss nach der letzten Unterbrechung liegen.',
    );
    expect(unterbrechungFehlerText('UnterbrechungenGetrennt', [], 'de-DE')).toBe(
      'Die Unterbrechungen überschneiden sich.',
    );
    expect(unterbrechungFehlerText('NotNull', [], 'de-DE')).toBeNull();
  });
});
