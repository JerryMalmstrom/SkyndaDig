import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relativa sökvägar så att spelet fungerar i en undermapp, t.ex. på GitHub Pages.
  base: './',
  build: {
    // Three.js är stort. Höj gränsen så att bygget inte varnar i onödan.
    chunkSizeWarningLimit: 800,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
