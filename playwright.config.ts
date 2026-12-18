import { defineConfig, devices } from '@playwright/test';

// E2E-Tests gegen den Dev-Server. Ohne E2E_PORT auf :4200; läuft dort bereits einer (Run Frontend), wird er
// wiederverwendet. Mit E2E_PORT (npm run pruefen) immer ein frischer auf diesem Port: Ein schon laufender kann ein
// veraltetes Bundle liefern oder mitten im Lauf wegfallen.
const port = Number(process.env['E2E_PORT'] ?? 4200);
const frisch = !!process.env['E2E_PORT'];

// WebKit läuft nur im Playwright-Image (Ubuntu): in der CI und lokal über npm run e2e:webkit, das
// E2E_WEBKIT setzt. Ohne fehlen die Projekte, damit npm run e2e ohne installiertes WebKit läuft.
const mitWebkit = !!process.env['CI'] || !!process.env['E2E_WEBKIT'];

// Auf dem Handy nur die Tests mit Tag @mobil; die übrigen gehen von der Desktop-Ansicht aus.
const mobil = { grep: /@mobil/ };
// Barrierefreiheit (axe, Tag @a11y) nur in chromium: axe liefert in allen Browsern dasselbe; die Breite von
// 390 px setzt der Test selbst.
const ohneAxe = { grepInvert: /@a11y/ };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  // JUnit für die Testergebnisse im PR (build.yml).
  reporter: [['html'], ['junit', { outputFile: 'junit/e2e.xml' }]],
  use: {
    baseURL: `http://localhost:${port}`,
    // Ohne Angabe meldet Playwright en-US, und die App startet ab #323 auf Englisch (Startsprache aus dem Browser).
    locale: 'de-DE',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, ...ohneAxe },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] }, ...mobil },
    ...(mitWebkit
      ? [
          { name: 'webkit', use: { ...devices['Desktop Safari'] }, ...ohneAxe },
          { name: 'mobile-safari', use: { ...devices['iPhone 15'] }, ...mobil },
        ]
      : []),
  ],
  webServer: {
    command: frisch ? `npx ng serve --port ${port}` : 'npm start',
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env['CI'] && !frisch,
  },
});
