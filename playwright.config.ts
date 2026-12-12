import { defineConfig } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
    // Programvaru-WebGL så att testet fungerar utan grafikkort.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Aldrig en server som redan körs: den kan visa ett gammalt bygge. Är porten upptagen
    // säger Playwright ifrån i stället för att testa fel kod.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
