import { expect, test } from '@playwright/test';

// Nur für #250: zeigt, dass ein roter E2E-Teil „CI ok“ scheitern lässt. Wird im selben PR wieder entfernt.
test('Probe: scheitert absichtlich in Firefox', ({ browserName }) => {
  test.skip(browserName !== 'firefox', 'nur ein E2E-Teil soll scheitern');
  expect(browserName).toBe('kein-browser');
});
