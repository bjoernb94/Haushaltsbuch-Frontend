import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';

/** Regeln von WCAG 2.2 AA (mit 2.0 und 2.1, Stufe A und AA); ohne axe-eigene „best-practice“. */
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

/** Ein Bereich, den axe nicht prüft: nur mit Begründung, nie eine ganze Regel. */
export interface Ausnahme {
  selektor: string;
  begruendung: string;
}

/**
 * Für jede Seite: Ausnahmen, die überall gelten. Neue nur mit Rückfrage; erst die Farbe im Design System
 * prüfen (ADR 0020).
 */
const IMMER: Ausnahme[] = [
  {
    // Erfundene Beispielzahlen in den Kacheln „Demnächst verfügbar“ und „Ausgeschaltet“: abgeblendet,
    // aria-hidden und mit Chip „Beispiel“. Reine Dekoration, WCAG 1.4.3 nimmt sie aus.
    selektor: '.demnaechst .inhalt',
    begruendung: 'Beispielinhalt der Platzhalter-Kachel, rein dekorativ',
  },
];

/**
 * Prüft die Seite im jetzigen Zustand mit axe gegen WCAG 2.2 AA (#114). Nur im Projekt `chromium`
 * (Tag `@a11y`), axe liefert in allen Browsern dasselbe.
 */
export async function barrierefrei(page: Page, ausnahmen: Ausnahme[] = []) {
  // Ein- und Ausblendungen abwarten, sonst misst axe Zwischenfarben. Wiederholt, bis zwei Frames lang keine
  // mehr läuft: Eine Einblendung kann erst nach dem Schließen eines Dialogs beginnen (der Toast zieht um).
  await page.evaluate(async () => {
    await document.fonts.ready;
    const frame = () => new Promise((fertig) => requestAnimationFrame(() => fertig(undefined)));
    for (let runde = 0; runde < 20; runde++) {
      await frame();
      await frame();
      const kurze = document.getAnimations().filter((animation) => {
        const timing = animation.effect?.getComputedTiming();
        return (
          animation.playState === 'running' &&
          timing &&
          timing.iterations !== Infinity &&
          Number(timing.endTime) <= 2000
        );
      });
      if (kurze.length === 0) {
        return;
      }
      await Promise.all(kurze.map((animation) => animation.finished.catch(() => undefined)));
    }
  });
  let pruefung = new AxeBuilder({ page }).withTags(WCAG_22_AA);
  for (const { selektor } of [...IMMER, ...ausnahmen]) {
    pruefung = pruefung.exclude(selektor);
  }
  const { violations } = await pruefung.analyze();
  const verstoesse = violations.flatMap(({ id, help, helpUrl, nodes }) =>
    nodes.map(({ target, failureSummary }) => ({
      regel: id,
      hilfe: `${help} (${helpUrl})`,
      element: target.join(' '),
      grund: failureSummary?.replace(/\s+/g, ' ').trim(),
    })),
  );
  expect(verstoesse, 'Verstöße gegen WCAG 2.2 AA').toEqual([]);
}
