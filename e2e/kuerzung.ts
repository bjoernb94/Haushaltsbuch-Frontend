import { Locator } from '@playwright/test';

/**
 * Höhe eines mit `kuerzen.zeilen()` gekürzten Felds, dieselbe ohne Kürzung und die Zeilenhöhe.
 * `scrollHeight` taugt dafür nicht: WebKit ab 27.2 setzt das standardisierte `line-clamp` um und
 * verwirft den abgeschnittenen Text, `scrollHeight` ist dann gleich `clientHeight`.
 */
export function hoehen(
  feld: Locator,
): Promise<{ sichtbar: number; ungekuerzt: number; zeilenhoehe: number }> {
  return feld.evaluate((e: HTMLElement) => {
    const sichtbar = e.clientHeight;
    e.style.setProperty('-webkit-line-clamp', 'none');
    e.style.setProperty('line-clamp', 'none');
    const ungekuerzt = e.clientHeight;
    e.style.removeProperty('-webkit-line-clamp');
    e.style.removeProperty('line-clamp');
    return { sichtbar, ungekuerzt, zeilenhoehe: parseFloat(getComputedStyle(e).lineHeight) };
  });
}
