import { defineConfig, devices } from '@playwright/test';

// Screenshots für PRs und zum Ansehen von Layout-Änderungen (scripts/screenshots.sh), nicht Teil der CI.
// Immer gegen einen frischen Dev-Server auf :4301: Ein schon laufender auf :4200 kann ein veraltetes
// Bundle liefern (CLAUDE.md).
const PORT = 4301;

export default defineConfig({
  testDir: './e2e-screenshots',
  outputDir: './test-results/screenshots-lauf',
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Ohne Angabe meldet Playwright en-US, und die App startet ab #323 auf Englisch (Startsprache aus dem Browser).
    locale: 'de-DE',
    trace: 'off',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      // Breite eines iPhone 16; Chromium, damit kein WebKit nötig ist.
      name: 'mobil',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npx ng serve --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
