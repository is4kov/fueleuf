import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** GitHub Pages serves the app from https://<owner>.github.io/fueleuf/ */
const BASE_PATH = '/fueleuf/';

export default defineConfig({
  base: BASE_PATH,
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    restoreMocks: true,
  },
});
