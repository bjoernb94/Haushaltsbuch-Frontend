import { Page, Route } from '@playwright/test';
import type {
  BankkontoAntwort,
  BankkontoDetailsAntwort,
  KontoimportAntwort,
  KontoimportDateiAntwort,
  KontoimportLoeschvorschauAntwort,
  UebernommenerImportAntwort,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import { vorschauSimulieren, VorschauVomKonto } from './import-vorschau-mock';

const MB = 1024 * 1024;

/**
 * Ein übernommener Import der Simulation mit der Rückfrage zum Löschen; ohne Angabe löscht er alle seine Buchungen,
 * und der Kontostand bleibt.
 */
export type UebernommenerImport = UebernommenerImportAntwort & {
  loeschvorschau?: Partial<KontoimportLoeschvorschauAntwort>;
};

/**
 * Ein Konto mit seinem offenen Import, wie ihn die Simulation hält; die Dateien stehen nur hier, nicht in der Liste.
 * {@code importFortschritt}: so viele Dateien liest jeder Abruf in {@code LESEN} (Standard 1, 0 bleibt stehen).
 * {@code uebernommeneImporte}: neuester zuerst, für „Importe“ in „Konto bearbeiten“.
 */
export type KontoMitImport = BankkontoAntwort &
  VorschauVomKonto &
  Partial<Pick<BankkontoDetailsAntwort, 'ibanAenderbar' | 'anzahlBuchungen'>> & {
    importDateien?: KontoimportDateiAntwort[];
    importFortschritt?: number;
    uebernommeneImporte?: UebernommenerImport[];
  };

/** Die Rückfrage zum Löschen eines übernommenen Imports, wie das Backend sie rechnet, so weit die Simulation es kann. */
function loeschvorschau(
  konto: KontoMitImport,
  eintrag: UebernommenerImport,
): KontoimportLoeschvorschauAntwort {
  const kontostand = konto.kontostand ?? { wert: '0.00', waehrung: konto.waehrung };
  return {
    geloeschteBuchungen: eintrag.buchungen,
    wiederhergestellteBuchungen: 0,
    kontostandVorher: kontostand,
    kontostandNachher: kontostand,
    einzigerImport: konto.uebernommeneImporte?.length === 1,
    kategorienVonHand: 0,
    ...eintrag.loeschvorschau,
  };
}

/** Ohne die Rückfrage, die nur die Simulation am Eintrag hält. */
function alsAntwort(eintrag: UebernommenerImport): UebernommenerImportAntwort {
  const antwort = { ...eintrag };
  delete antwort.loeschvorschau;
  return antwort;
}

/**
 * Name und Größe der Datei aus einem multipart-Body mit dem Teil {@code datei}. WebKit gibt Playwright den Inhalt der
 * Datei nicht heraus (der Body fehlt oder hat nur die Kopfzeilen): dann 1 Byte, die Größenregeln entfallen dort.
 * Leere Dateien lädt die SPA nie hoch, sie überspringt sie vorher.
 */
function dateiAus(route: Route, nummer: number): { name: string; groesse: number } {
  const text = route.request().postDataBuffer()?.toString('latin1') ?? '';
  const name = /filename="([^"]*)"/.exec(text)?.[1];
  const beginn = text.indexOf('\r\n\r\n') + 4;
  const ende = text.lastIndexOf('\r\n--');
  const groesse = beginn > 3 && ende > beginn ? ende - beginn : 0;
  return {
    name: name ? Buffer.from(name, 'latin1').toString('utf-8') : `datei-${nummer}.pdf`,
    groesse: groesse || 1,
  };
}

function format(name: string): KontoimportDateiAntwort['format'] {
  const endung = name.split('.').pop()?.toLowerCase();
  return endung === 'pdf' ? 'PDF' : endung === 'csv' ? 'CSV' : endung === 'xml' ? 'CAMT_053' : null;
}

/**
 * Simuliert den Kontoimport (docs/api/finanzen.md im Backend, Abschnitt Kontoimport): Anlegen am Konto, Abruf,
 * Dateien hochladen (über 10 MB {@code DATEI_ZU_GROSS}, zusammen über 100 MB
 * {@code IMPORT_ZU_GROSS}) und entfernen, Lesen und Verwerfen. Ein Konto mit {@code offenerImport} bringt seinen Import
 * mit ({@code importDateien}). Lesen antwortet mit {@code LESEN}; wie der Job im Hintergrund liest danach jeder Abruf
 * die nächste Datei ({@code importFortschritt}), dann {@code PRUEFEN}. Eine Datei mit „fremd“ im Namen gehört laut IBAN
 * zu einem anderen Konto ({@code ANDERES_KONTO}), danach steht der Import wieder in {@code HOCHLADEN}; an einer mit
 * „stoerung“ scheitert das Lesen einmal ({@code FEHLGESCHLAGEN}), ein neues Lesen geht dort weiter. Vorschau und
 * Übernahme: {@link vorschauSimulieren}. Übernommene Importe ({@code uebernommeneImporte}) lassen sich auflisten und
 * löschen, mit Rückfrage ({@code loeschvorschau}); danach sinken Anzahl der Buchungen und Kontostand wie in der Rückfrage,
 * ohne Importe ist die IBAN wieder änderbar.
 */
export async function importeSimulieren(
  page: Page,
  konten: KontoMitImport[],
  gesperrt: (route: Route) => Promise<void> | null,
) {
  const importe = new Map<string, KontoimportAntwort>();
  for (const konto of konten) {
    if (konto.offenerImport) {
      const dateien = konto.importDateien ?? [];
      importe.set(konto.offenerImport.id, {
        id: konto.offenerImport.id,
        bankkontoId: konto.id,
        zustand: konto.offenerImport.zustand,
        dateien,
        dateienGelesen: dateien.filter((d) => d.ergebnis).length,
        dateienGesamt: dateien.length,
      });
    }
  }
  let nummer = 0;
  const gestoert = new Set<string>();
  /** Liest wie der Job im Hintergrund weiter, wenn der Import abgerufen wird. */
  const weiterLesen = (eintrag: KontoimportAntwort) => {
    const konto = konten.find((k) => k.id === eintrag.bankkontoId);
    for (let n = konto?.importFortschritt ?? 1; n > 0; n--) {
      const d = eintrag.dateien.find((x) => !x.ergebnis);
      if (!d) {
        break;
      }
      if (d.name.includes('stoerung') && !gestoert.has(d.id)) {
        gestoert.add(d.id);
        zustand(eintrag, 'FEHLGESCHLAGEN');
        return;
      }
      d.ergebnis = d.name.includes('fremd') ? 'ANDERES_KONTO' : 'GELESEN';
      d.format ??= 'PDF';
    }
    const fertig = eintrag.dateien.every((d) => d.ergebnis);
    const fremd = eintrag.dateien.some((d) => d.ergebnis === 'ANDERES_KONTO');
    zustand(eintrag, !fertig ? 'LESEN' : fremd ? 'HOCHLADEN' : 'PRUEFEN');
  };
  /** Rückfrage und Löschen eines übernommenen Imports; {@code null}, wenn {@code id} keiner ist. */
  const uebernommenSimulieren = (route: Route, id: string, teil: string | undefined) => {
    const konto = konten.find((k) => k.uebernommeneImporte?.some((i) => i.id === id));
    const eintrag = konto?.uebernommeneImporte?.find((i) => i.id === id);
    if (!konto || !eintrag) {
      return null;
    }
    const vorschau = loeschvorschau(konto, eintrag);
    if (teil === 'loeschvorschau') {
      return antwort<KontoimportLoeschvorschauAntwort>(route, vorschau);
    }
    if (teil || route.request().method() !== 'DELETE') {
      return problem(route, 409, 'IMPORT_NICHT_AENDERBAR', 'Import cannot be changed.');
    }
    konto.uebernommeneImporte = konto.uebernommeneImporte!.filter((i) => i.id !== id);
    if (konto.anzahlBuchungen !== undefined) {
      konto.anzahlBuchungen -= vorschau.geloeschteBuchungen;
    }
    konto.kontostand = vorschau.kontostandNachher;
    if (!konto.uebernommeneImporte.length) {
      konto.ibanAenderbar = true;
    }
    return route.fulfill({ status: 204 });
  };
  const zustand = (eintrag: KontoimportAntwort, neu: KontoimportAntwort['zustand']) => {
    eintrag.zustand = neu;
    eintrag.dateienGesamt = eintrag.dateien.length;
    eintrag.dateienGelesen = eintrag.dateien.filter((d) => d.ergebnis).length;
    const konto = konten.find((k) => k.id === eintrag.bankkontoId);
    if (konto) {
      konto.offenerImport = { id: eintrag.id, zustand: neu };
    }
  };

  await page.route(/\/api\/finanzen\/bankkonten\/[^/?]+\/importe$/, (route) => {
    const fehler = gesperrt(route);
    if (fehler) {
      return fehler;
    }
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-2)!);
    const konto = konten.find((k) => k.id === id);
    if (!konto) {
      return problem(route, 404, 'NICHT_GEFUNDEN', 'Bank account not found.');
    }
    if (route.request().method() === 'GET') {
      return antwort<UebernommenerImportAntwort[]>(
        route,
        (konto.uebernommeneImporte ?? []).map(alsAntwort),
      );
    }
    if (konto.offenerImport) {
      return problem(route, 409, 'IMPORT_OFFEN', 'Account has an open import.');
    }
    if (!konto.bank.lesbareFormate.length) {
      return problem(route, 409, 'BANK_NICHT_LESBAR', 'Statements of this bank cannot be read.');
    }
    const neu: KontoimportAntwort = {
      id: `import-${++nummer}`,
      bankkontoId: konto.id,
      zustand: 'HOCHLADEN',
      dateien: [],
      dateienGelesen: 0,
      dateienGesamt: 0,
    };
    importe.set(neu.id, neu);
    zustand(neu, 'HOCHLADEN');
    return antwort<KontoimportAntwort>(route, neu, { status: 201 });
  });

  const pfad =
    /\/api\/finanzen\/importe\/[^/?]+(\/(dateien(\/[^/?]+)?|lesen|vorschau(\/dateien\/[^/?]+\/dubletten)?|entscheidungen|uebernahme|loeschvorschau))?$/;
  await page.route(pfad, (route) => {
    const fehler = gesperrt(route);
    if (fehler) {
      return fehler;
    }
    const teile = new URL(route.request().url()).pathname
      .split('/')
      .slice(1)
      .map(decodeURIComponent);
    const [, , , id, , dateiId] = teile;
    // …/vorschau/dateien/{dateiId}/dubletten
    const teil = teile[7] === 'dubletten' ? 'dubletten' : teile[4];
    const uebernommen = uebernommenSimulieren(route, id, teil);
    if (uebernommen) {
      return uebernommen;
    }
    const eintrag = importe.get(id);
    if (!eintrag) {
      return problem(route, 404, 'NICHT_GEFUNDEN', 'Import not found.');
    }
    if (
      teil === 'vorschau' ||
      teil === 'dubletten' ||
      teil === 'entscheidungen' ||
      teil === 'uebernahme'
    ) {
      const konto = konten.find((k) => k.id === eintrag.bankkontoId);
      return vorschauSimulieren(route, teil, eintrag, konto, (neu) => zustand(eintrag, neu));
    }
    const methode = route.request().method();
    const aenderbar = eintrag.zustand !== 'LESEN' && eintrag.zustand !== 'UEBERNOMMEN';
    if (!teil) {
      if (methode === 'DELETE') {
        importe.delete(id);
        const konto = konten.find((k) => k.id === eintrag.bankkontoId);
        if (konto) {
          konto.offenerImport = null;
        }
        return route.fulfill({ status: 204 });
      }
      if (eintrag.zustand === 'LESEN') {
        weiterLesen(eintrag);
      }
      return antwort<KontoimportAntwort>(route, eintrag);
    }
    if (teil === 'lesen') {
      if (!eintrag.dateien.length) {
        return problem(route, 409, 'IMPORT_OHNE_DATEIEN', 'Import has no files.');
      }
      if (!aenderbar || eintrag.zustand === 'PRUEFEN') {
        return problem(route, 409, 'IMPORT_NICHT_AENDERBAR', 'Import cannot be changed.');
      }
      zustand(eintrag, 'LESEN');
      return antwort<KontoimportAntwort>(route, eintrag);
    }
    if (!aenderbar) {
      return problem(route, 409, 'IMPORT_NICHT_AENDERBAR', 'Import cannot be changed.');
    }
    if (methode === 'DELETE' && dateiId) {
      eintrag.dateien = eintrag.dateien.filter((d) => d.id !== dateiId);
      zustand(eintrag, 'HOCHLADEN');
      return route.fulfill({ status: 204 });
    }
    const { name, groesse } = dateiAus(route, eintrag.dateien.length + 1);
    if (groesse > 10 * MB) {
      return problem(route, 413, 'DATEI_ZU_GROSS', 'File is too large.');
    }
    if (eintrag.dateien.reduce((s, d) => s + d.groesse, groesse) > 100 * MB) {
      return problem(route, 413, 'IMPORT_ZU_GROSS', 'Import is too large.');
    }
    const datei: KontoimportDateiAntwort = {
      id: `${id}-datei-${eintrag.dateien.length + 1}`,
      name,
      groesse,
      format: format(name),
      ergebnis: null,
    };
    eintrag.dateien.push(datei);
    zustand(eintrag, 'HOCHLADEN');
    return antwort<KontoimportDateiAntwort>(route, datei, { status: 201 });
  });
}

/** Übernommen mittags UTC: in jeder Zeitzone derselbe Tag. */
function uebernommen(
  nummer: number,
  tag: string,
  angaben: Partial<UebernommenerImport>,
): UebernommenerImport {
  return {
    id: `uebernommen-${nummer}`,
    uebernommenAm: `${tag}T12:00:00Z`,
    dateiname: null,
    dateien: 1,
    buchungen: 0,
    von: tag,
    bis: tag,
    ...angaben,
  };
}

/**
 * Die Importe des Haushaltskontos wie im Artboard KontoBearbeitenImporte, neuester zuerst; der neueste mit der
 * Rückfrage aus KontoBearbeitenImport.
 */
export const UEBERNOMMENE_IMPORTE: UebernommenerImport[] = [
  uebernommen(1, '2026-12-20', {
    dateiname: 'umsaetze_dezember.csv',
    buchungen: 7,
    von: '2026-12-01',
    bis: '2026-12-18',
    loeschvorschau: {
      geloeschteBuchungen: 5,
      wiederhergestellteBuchungen: 2,
      kontostandVorher: { wert: '2480.50', waehrung: 'EUR' },
      kontostandNachher: { wert: '3780.65', waehrung: 'EUR' },
    },
  }),
  uebernommen(2, '2026-12-02', {
    dateiname: 'Kontoauszug_2026-11.pdf',
    buchungen: 6,
    von: '2026-11-01',
    bis: '2026-11-30',
  }),
  uebernommen(3, '2026-11-03', {
    dateiname: 'Kontoauszug_2026-10.pdf',
    buchungen: 5,
    von: '2026-10-01',
    bis: '2026-10-31',
  }),
  uebernommen(4, '2026-10-02', {
    dateiname: 'Kontoauszug_2026-09.pdf',
    buchungen: 28,
    von: '2026-09-01',
    bis: '2026-09-30',
  }),
  uebernommen(5, '2026-09-03', { dateien: 2, buchungen: 51, von: '2026-07-01', bis: '2026-08-31' }),
  uebernommen(6, '2026-07-02', {
    dateiname: 'Kontoauszug_2026-06.pdf',
    buchungen: 24,
    von: '2026-06-01',
    bis: '2026-06-30',
  }),
  uebernommen(7, '2026-06-03', {
    dateiname: 'Kontoauszug_2026-05.pdf',
    buchungen: 27,
    von: '2026-05-01',
    bis: '2026-05-31',
  }),
  uebernommen(8, '2026-05-04', {
    dateien: 42,
    buchungen: 1065,
    von: '2022-11-01',
    bis: '2026-04-30',
  }),
];
