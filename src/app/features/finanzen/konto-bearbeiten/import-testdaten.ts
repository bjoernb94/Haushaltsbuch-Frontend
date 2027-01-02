import {
  KontoimportLoeschvorschauAntwort,
  UebernommenerImportAntwort,
} from '../../../core/api/api';

/** Übernommen mittags UTC: in jeder Zeitzone des Rechners derselbe Tag. */
function eintrag(
  nummer: number,
  tag: string,
  angaben: Partial<UebernommenerImportAntwort>,
): UebernommenerImportAntwort {
  return {
    id: `import-${nummer}`,
    uebernommenAm: `${tag}T12:00:00Z`,
    dateiname: null,
    dateien: 1,
    buchungen: 0,
    von: tag,
    bis: tag,
    ...angaben,
  };
}

/** Wie im Artboard KontoBearbeitenImporte: acht Importe, der neueste zuerst. */
export const IMPORTE: UebernommenerImportAntwort[] = [
  eintrag(1, '2026-12-20', {
    dateiname: 'umsaetze_dezember.csv',
    buchungen: 7,
    von: '2026-12-01',
    bis: '2026-12-18',
  }),
  eintrag(2, '2026-12-02', {
    dateiname: 'Kontoauszug_2026-11.pdf',
    buchungen: 6,
    von: '2026-11-01',
    bis: '2026-11-30',
  }),
  eintrag(3, '2026-11-03', {
    dateiname: 'Kontoauszug_2026-10.pdf',
    buchungen: 5,
    von: '2026-10-01',
    bis: '2026-10-31',
  }),
  eintrag(4, '2026-10-02', {
    dateiname: 'Kontoauszug_2026-09.pdf',
    buchungen: 28,
    von: '2026-09-01',
    bis: '2026-09-30',
  }),
  eintrag(5, '2026-09-03', { dateien: 2, buchungen: 51, von: '2026-07-01', bis: '2026-08-31' }),
  eintrag(6, '2026-07-02', {
    dateiname: 'Kontoauszug_2026-06.pdf',
    buchungen: 24,
    von: '2026-06-01',
    bis: '2026-06-30',
  }),
  eintrag(7, '2026-06-03', {
    dateiname: 'Kontoauszug_2026-05.pdf',
    buchungen: 27,
    von: '2026-05-01',
    bis: '2026-05-31',
  }),
  eintrag(8, '2026-05-04', { dateien: 42, buchungen: 1065, von: '2022-11-01', bis: '2026-04-30' }),
];

/** Rückfrage zum neuesten Import wie im Artboard KontoBearbeitenImport. */
export const LOESCHVORSCHAU: KontoimportLoeschvorschauAntwort = {
  geloeschteBuchungen: 5,
  wiederhergestellteBuchungen: 2,
  kontostandVorher: { wert: '2480.50', waehrung: 'EUR' },
  kontostandNachher: { wert: '3780.65', waehrung: 'EUR' },
  einzigerImport: false,
  kategorienVonHand: 0,
};
