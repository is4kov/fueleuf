import { describe, expect, it } from 'vitest';

import { EXTRA_PACKAGES, extraLicenseSection, findMissingLicenses } from './thirdPartyLicenses.js';

const LIST = ['# Licenses', '## pkg-a - 1.0.0 (MIT)', 'text-a', '## @scope/pkg-b - 2.1.0', ''].join(
  '\n',
);

describe('findMissingLicenses', () => {
  it('returns nothing when every package has a section', () => {
    expect(findMissingLicenses(LIST, ['pkg-a', '@scope/pkg-b'])).toEqual([]);
  });

  it('returns the packages without a section', () => {
    expect(findMissingLicenses(LIST, ['pkg-a', 'pkg-c'])).toEqual(['pkg-c']);
  });

  it('does not count a name that only appears in licence text', () => {
    expect(findMissingLicenses(LIST, ['text-a'])).toEqual(['text-a']);
  });
});

describe('extraLicenseSection', () => {
  it.each(EXTRA_PACKAGES)('writes a section with licence text for $name', (entry) => {
    const section = extraLicenseSection(entry);
    expect(findMissingLicenses(section, [entry.name])).toEqual([]);
    expect(section.split('\n').length).toBeGreaterThan(3);
  });

  it('uses the shipped licence over the package field', () => {
    const entry = EXTRA_PACKAGES.find(({ identifier }) => identifier);
    expect(extraLicenseSection(entry).split('\n')[0]).toMatch(`(${entry.identifier})`);
  });
});
