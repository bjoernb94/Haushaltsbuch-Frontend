import { KontoAbgleich, kontoAbgleichen, KontoQuelle } from './konto-abgleich';
import { KONTO_DETAILS } from './konto-testdaten';

const quelle = (teil: Partial<KontoQuelle>): KontoQuelle => ({
  konto: null,
  stand: 0,
  waehrung: null,
  ...teil,
});

describe('kontoAbgleichen', () => {
  it('beginnt beim ersten Mal mit dem Konto oder der Vorgabe', () => {
    expect(kontoAbgleichen(quelle({ konto: KONTO_DETAILS }))).toEqual({
      schritt: 'beginnen',
      konto: KONTO_DETAILS,
      stand: 0,
      waehrung: null,
    });
    expect(kontoAbgleichen(quelle({ waehrung: 'CHF' }))).toEqual({
      schritt: 'beginnen',
      konto: null,
      stand: 0,
      waehrung: 'CHF',
    });
  });

  it('frischt einen neuen Stand desselben Kontos nur auf', () => {
    const vorher = kontoAbgleichen(quelle({ konto: KONTO_DETAILS }));
    const neu = { ...KONTO_DETAILS, version: 4 };
    expect(kontoAbgleichen(quelle({ konto: neu }), vorher)).toEqual({
      schritt: 'auffrischen',
      konto: neu,
      stand: 0,
      alt: KONTO_DETAILS,
    });
  });

  it('beginnt neu mit einem anderen Konto', () => {
    const vorher = kontoAbgleichen(quelle({ konto: KONTO_DETAILS }));
    const anderes = { ...KONTO_DETAILS, id: 'anderes' };
    expect(kontoAbgleichen(quelle({ konto: anderes }), vorher).schritt).toBe('beginnen');
  });

  it('wartet nach 409 auf das nächste Konto und beginnt dann neu', () => {
    const vorher = kontoAbgleichen(quelle({ konto: KONTO_DETAILS }));
    const wartet = kontoAbgleichen(quelle({ konto: KONTO_DETAILS, stand: 1 }), vorher);
    expect(wartet).toEqual({ schritt: 'warten', konto: KONTO_DETAILS, stand: 0 });
    // Auch eine andere Vorgabe ändert am Warten nichts.
    const nochImmer = kontoAbgleichen(
      quelle({ konto: KONTO_DETAILS, stand: 1, waehrung: 'CHF' }),
      wartet,
    );
    expect(nochImmer).toEqual(wartet);
    const neu = { ...KONTO_DETAILS, version: 5 };
    expect(kontoAbgleichen(quelle({ konto: neu, stand: 1 }), nochImmer)).toEqual({
      schritt: 'beginnen',
      konto: neu,
      stand: 1,
      waehrung: null,
    });
  });

  it('beginnt neu, wenn sich nur die Vorgabe ändert', () => {
    const vorher: KontoAbgleich = kontoAbgleichen(quelle({ waehrung: 'EUR' }));
    expect(kontoAbgleichen(quelle({ waehrung: 'CHF' }), vorher)).toMatchObject({
      schritt: 'beginnen',
      waehrung: 'CHF',
    });
  });
});
