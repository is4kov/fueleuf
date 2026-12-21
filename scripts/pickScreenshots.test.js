import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SCENARIOS } from '../tests/screenshots/scenarios.js';
import { pickScenarios } from './pickScreenshots.js';

const SCENARIO_A = { name: 'scenario-a', covers: ['src/features/cars/'] };
const SCENARIO_B = { name: 'scenario-b', covers: ['src/features/family/'] };
const SCENARIOS_AB = [SCENARIO_A, SCENARIO_B];

describe('pickScenarios', () => {
  it('takes the scenarios that cover a changed file', () => {
    expect(pickScenarios(['src/features/cars/CarPage.jsx'], SCENARIOS_AB)).toEqual({
      all: false,
      names: ['scenario-a'],
    });
  });

  it('takes each covering scenario once', () => {
    const changed = ['src/features/cars/CarForm.jsx', 'src/features/cars/CarPage.jsx'];
    expect(pickScenarios(changed, SCENARIOS_AB).names).toEqual(['scenario-a']);
  });

  it('takes every scenario for a feature file no scenario covers', () => {
    expect(pickScenarios(['src/features/home/HomePage.jsx'], SCENARIOS_AB).all).toBe(true);
  });

  it.each([
    'src/components/layout/AppLayout.jsx',
    'src/lib/vehicles/vehicleApi.js',
    'src/locales/en-US/cars.json',
    'tests/screenshots/scenarios.js',
    'scripts/pickScreenshots.js',
    'scripts/screenshotComment.js',
    'scripts/a11yComment.js',
    'scripts/ariaDiff.js',
    'package.json',
  ])('takes every scenario for %s', (file) => {
    expect(pickScenarios([file], SCENARIOS_AB).all).toBe(true);
  });

  it('takes none for tests, docs and migrations', () => {
    const changed = [
      'src/features/cars/CarForm.test.jsx',
      'src/test/i18n.js',
      'docs/ROUTES.md',
      'supabase/migrations/20260101000000_a.sql',
    ];
    expect(pickScenarios(changed, SCENARIOS_AB)).toEqual({ all: false, names: [] });
  });
});

describe('SCENARIOS', () => {
  it('have unique names that fit in a file name', () => {
    const names = SCENARIOS.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    names.forEach((name) => expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
  });

  it('cover only page code that exists', () => {
    for (const { covers } of SCENARIOS) {
      for (const prefix of covers) {
        expect(prefix.startsWith('src/features/'), prefix).toBe(true);
        const dir = prefix.endsWith('/') ? prefix : dirname(prefix);
        const files = existsSync(dir) ? readdirSync(dir).map((file) => join(dir, file)) : [];
        expect(
          files.some((file) => file.startsWith(prefix.replace(/\/$/, ''))),
          prefix,
        ).toBe(true);
      }
    }
  });
});
