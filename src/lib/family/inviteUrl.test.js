import { describe, expect, it } from 'vitest';

import { buildInviteUrl } from './inviteUrl.js';

describe('buildInviteUrl', () => {
  it('builds the hash-route link under the app path', () => {
    expect(
      buildInviteUrl('abc_DEF-123', { origin: 'https://example.github.io', pathname: '/fueleuf/' }),
    ).toBe('https://example.github.io/fueleuf/#/invite/abc_DEF-123');
  });
});
