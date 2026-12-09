import { defineConfig } from 'vitest/config';

/**
 * Integration tests: Vitest against local Supabase (Docker), run with `npm run test:integration`.
 * Kept apart from the unit tests (vite.config.js), which never need a database.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.js'],
    globalSetup: ['./tests/integration/globalSetup.js'],
    // One database for all files: run them one after another so they never race.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
