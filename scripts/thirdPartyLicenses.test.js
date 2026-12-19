import { describe, expect, it } from 'vitest';

import {
  EXTRA_PACKAGES,
  extraLicenseSection,
  findMissingLicenses,
  workboxModules,
} from './thirdPartyLicenses.js';

const LIST = [
  '# Licenses',
  '## pkg-a - 1.0.0 (MIT)',
  '',
  'text-a',
  '## @scope/pkg-b - 2.1.0',
  'text-b',
  '## pkg-c - 3.0.0 (MIT)',
  '',
].join('\n');

describe('findMissingLicenses', () => {
  it('returns nothing when every package has a section with text', () => {
    expect(findMissingLicenses(LIST, ['pkg-a', '@scope/pkg-b'])).toEqual([]);
  });

  it('returns the packages without a section', () => {
    expect(findMissingLicenses(LIST, ['pkg-a', 'pkg-d'])).toEqual(['pkg-d']);
  });

  it('returns a package whose section has no licence text', () => {
    expect(findMissingLicenses(LIST, ['pkg-c'])).toEqual(['pkg-c']);
  });

  it('does not count a name that only appears in licence text', () => {
    expect(findMissingLicenses(LIST, ['text-a'])).toEqual(['text-a']);
  });
});

describe('workboxModules', () => {
  it('lists each Workbox module marker once', () => {
    const code = '"workbox:core:7.4.0";x("workbox:routing:7.4.0");"workbox:core:7.4.0"';
    expect(workboxModules(code)).toEqual(['workbox-core', 'workbox-routing']);
  });
});

describe('extraLicenseSection', () => {
  it.each(EXTRA_PACKAGES)('writes a section with licence text for $name', (entry) => {
    const section = extraLicenseSection(entry);
    expect(findMissingLicenses(section, [entry.name])).toEqual([]);
    expect(section.split('\n').length).toBeGreaterThan(3);
  });

  it('uses the shipped licence over the package field', () => {
    const entry = EXTRA_PACKAGES.find(({ identifier, textFile }) => identifier && !textFile);
    expect(extraLicenseSection(entry).split('\n')[0]).toContain(`(${entry.identifier})`);
  });

  it('stops when a prebuilt package is not the checked version', () => {
    const entry = { ...EXTRA_PACKAGES.find(({ shippedIn }) => shippedIn), shippedIn: 'vite' };
    expect(() => extraLicenseSection(entry)).toThrow(/not the checked version/);
  });
});
