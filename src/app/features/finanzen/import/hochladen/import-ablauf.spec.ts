import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { Ablauf, ablaufen } from './import-ablauf';
import { KontoimportService } from '../kontoimport.service';

const problem = (status: number, code: string) =>
  throwError(() => new HttpErrorResponse({ status, error: { code } }));

function ablauf(
  service: Partial<Record<keyof KontoimportService, unknown>>,
  mehr: Partial<Ablauf> = {},
) {
  const gemeldet: string[] = [];
  const a: Ablauf = {
    service: service as unknown as KontoimportService,
    bankkontoId: 'giro',
    importId: null,
    zustand: null,
    entfernen: [],
    hochladen: [
      { schluessel: 'a', datei: new File(['1'], 'a.pdf') },
      { schluessel: 'b', datei: new File(['2'], 'b.pdf') },
    ],
    vorhanden: 0,
    laeuft: () => true,
    angelegt: (id) => gemeldet.push(`angelegt ${id}`),
    entfernt: (id) => gemeldet.push(`entfernt ${id}`),
    hochgeladen: (s, d) => gemeldet.push(`hochgeladen ${s} ${d.id}`),
    uebersprungen: (s, g) => gemeldet.push(`übersprungen ${s} ${g}`),
    ...mehr,
  };
  return { a, gemeldet };
}

describe('ablaufen', () => {
  it('legt an, lädt der Reihe nach hoch und lässt lesen', async () => {
    const lesen = vi.fn(() => of({}));
    const { a, gemeldet } = ablauf({
      anlegen: () => of({ id: 'i1' }),
      hochladen: (_: string, d: File) => of({ id: `d-${d.name}` }),
      lesen,
    });
    await expect(ablaufen(a)).resolves.toEqual({ art: 'weiter', importId: 'i1' });
    expect(gemeldet).toEqual(['angelegt i1', 'hochgeladen a d-a.pdf', 'hochgeladen b d-b.pdf']);
    expect(lesen).toHaveBeenCalledWith('i1');
  });

  it('überspringt Dateien, die das Backend ablehnt, und bricht bei anderen Fehlern ab', async () => {
    const { a, gemeldet } = ablauf(
      {
        hochladen: (_: string, d: File) =>
          d.name === 'a.pdf' ? problem(413, 'DATEI_ZU_GROSS') : problem(413, 'IMPORT_ZU_GROSS'),
      },
      { importId: 'i1' },
    );
    await expect(ablaufen(a)).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(gemeldet).toEqual(['übersprungen a zuGross']);
  });

  it('meldet „keine Datei“, wenn am Ende nichts im Import liegt', async () => {
    const { a } = ablauf({ hochladen: () => problem(400, 'DATEI_LEER') }, { importId: 'i1' });
    await expect(ablaufen(a)).resolves.toEqual({ art: 'keineDatei' });
  });

  it('liest einen gelesenen Import ohne Änderung nicht neu, nach dem Entfernen schon', async () => {
    const lesen = vi.fn(() => of({}));
    const service = { entfernen: () => of(undefined), lesen };
    const ohne = ablauf(service, {
      importId: 'i1',
      zustand: 'PRUEFEN',
      hochladen: [],
      vorhanden: 2,
    });
    await expect(ablaufen(ohne.a)).resolves.toEqual({ art: 'weiter', importId: 'i1' });
    expect(lesen).not.toHaveBeenCalled();

    const mit = ablauf(service, {
      importId: 'i1',
      zustand: 'PRUEFEN',
      entfernen: ['d1'],
      hochladen: [],
      vorhanden: 1,
    });
    await ablaufen(mit.a);
    expect(mit.gemeldet).toEqual(['entfernt d1']);
    expect(lesen).toHaveBeenCalledOnce();
  });

  it('sendet nichts mehr, wenn die Seite fort ist', async () => {
    const hochladen = vi.fn(() => of({ id: 'd' }));
    const { a } = ablauf({ hochladen }, { importId: 'i1', laeuft: () => false });
    await ablaufen(a);
    expect(hochladen).not.toHaveBeenCalled();
  });
  it('hört auch beim Entfernen auf, wenn die Seite fort ist, und lässt dann nicht lesen', async () => {
    const entfernen = vi.fn(() => of(undefined));
    const lesen = vi.fn(() => of({}));
    let laeuft = true;
    const { a } = ablauf(
      { entfernen: (...x: unknown[]) => ((laeuft = false), entfernen(...(x as []))), lesen },
      {
        importId: 'i1',
        entfernen: ['d1', 'd2'],
        hochladen: [],
        vorhanden: 1,
        laeuft: () => laeuft,
      },
    );
    await ablaufen(a);
    expect(entfernen).toHaveBeenCalledOnce();
    expect(lesen).not.toHaveBeenCalled();
  });
});
