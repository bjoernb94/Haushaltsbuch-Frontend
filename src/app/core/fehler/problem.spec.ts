import { HttpErrorResponse } from '@angular/common/http';
import { problemCode, problemFelder, problemTraceId } from './problem';

describe('problemCode', () => {
  it('liest den Code aus dem ProblemDetail', () => {
    const error = new HttpErrorResponse({ status: 403, error: { code: 'ANMELDUNG_GESPERRT' } });
    expect(problemCode(error)).toBe('ANMELDUNG_GESPERRT');
  });

  it('liefert null ohne Code', () => {
    expect(problemCode(new HttpErrorResponse({ status: 0 }))).toBeNull();
    expect(
      problemCode(new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') })),
    ).toBeNull();
    expect(problemCode(new HttpErrorResponse({ status: 502, error: '<html>' }))).toBeNull();
    expect(problemCode(new HttpErrorResponse({ status: 500, error: { code: 500 } }))).toBeNull();
    expect(problemCode(new Error('x'))).toBeNull();
  });
});

describe('problemFelder', () => {
  it('liest die Feldfehler aus dem ProblemDetail', () => {
    const felder = [{ feld: 'email', code: 'Email', parameter: {} }];
    const error = new HttpErrorResponse({
      status: 400,
      error: { code: 'VALIDIERUNG', felder },
    });
    expect(problemFelder(error)).toEqual(felder);
  });

  it('liefert sonst eine leere Liste', () => {
    expect(problemFelder(new HttpErrorResponse({ status: 400, error: { code: 'X' } }))).toEqual([]);
    expect(problemFelder(new HttpErrorResponse({ status: 502, error: '<html>' }))).toEqual([]);
    expect(problemFelder(new Error('x'))).toEqual([]);
  });
});

describe('problemTraceId', () => {
  const ID = '4bf92f3577b34da6a3ce929d0e0e4736';

  it('liest die Trace-ID aus dem ProblemDetail', () => {
    const error = new HttpErrorResponse({
      status: 500,
      error: { code: 'INTERNER_FEHLER', traceId: ID },
    });
    expect(problemTraceId(error)).toBe(ID);
  });

  it('liefert null ohne oder mit einer, die keine ist', () => {
    const mit = (traceId: unknown) =>
      problemTraceId(new HttpErrorResponse({ status: 500, error: { code: 'X', traceId } }));
    expect(mit(undefined)).toBeNull();
    expect(mit(42)).toBeNull();
    expect(mit('4BF92F3577B34DA6A3CE929D0E0E4736')).toBeNull();
    expect(mit(ID + '0')).toBeNull();
    expect(mit('<b>x</b>')).toBeNull();
    expect(problemTraceId(new HttpErrorResponse({ status: 502, error: '<html>' }))).toBeNull();
    expect(problemTraceId(new Error('x'))).toBeNull();
  });
});
