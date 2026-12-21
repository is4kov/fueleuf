import { describe, expect, it } from 'vitest';

import { buildComments, COMMENT_MARKER } from './screenshotComment.js';

const LANGUAGES = ['uk-UA', 'en-US'];
const PHONE_IDS = ['iphone-17-pro', 'galaxy-s26-ultra'];

/** Every picture of the given scenarios, on both phones in both languages. */
const allFiles = (names) =>
  new Set(
    names.flatMap((name) =>
      PHONE_IDS.flatMap((phone) => LANGUAGES.map((language) => `${phone}-${language}-${name}.jpg`)),
    ),
  );

const build = (options) =>
  buildComments({
    scenarios: ['scenario-a', 'scenario-b'],
    languages: LANGUAGES,
    files: allFiles(['scenario-a', 'scenario-b']),
    baseUrl: 'https://example.test/pictures',
    version: 'v1',
    headSha: '0123456789abcdef',
    picked: false,
    failed: false,
    runUrl: 'https://example.test/run',
    ...options,
  });

describe('buildComments', () => {
  it('shows each scenario as one row of the two phones in every language', () => {
    const [comment] = build();
    expect(comment.startsWith(`${COMMENT_MARKER} 1/1 -->`)).toBe(true);
    expect(comment.match(/<img /g)).toHaveLength(8);
    expect(comment).toContain(
      '<img src="https://example.test/pictures/iphone-17-pro-uk-UA-scenario-a.jpg?v=v1" width="180">',
    );
    expect(comment.indexOf('scenario-a')).toBeLessThan(comment.indexOf('scenario-b'));
    expect(comment).toContain('`0123456`');
  });

  it('leaves out scenarios without pictures and marks a missing picture', () => {
    const files = allFiles(['scenario-a']);
    files.delete('galaxy-s26-ultra-en-US-scenario-a.jpg');
    const [comment] = build({ files });
    expect(comment).not.toContain('scenario-b');
    expect(comment.match(/<img /g)).toHaveLength(3);
    expect(comment).toMatch(/\| - \|$/m);
  });

  it('warns when scenarios failed', () => {
    const [comment] = build({ failed: true });
    expect(comment).toContain('[!WARNING]');
    expect(comment).toContain('https://example.test/run');
  });

  it('splits a long set into numbered comments under the limit', () => {
    const names = Array.from({ length: 20 }, (_, index) => `scenario-${index}`);
    const comments = build({ scenarios: names, files: allFiles(names), limit: 4000 });
    expect(comments.length).toBeGreaterThan(1);
    comments.forEach((comment, index) => {
      expect(comment.length).toBeLessThanOrEqual(4000);
      expect(comment.startsWith(`${COMMENT_MARKER} ${index + 1}/${comments.length} -->`)).toBe(
        true,
      );
    });
    expect(comments.join('').match(/<details>/g)).toHaveLength(20);
  });

  it('shows the accessibility part first, before the pictures', () => {
    const [comment] = build({ a11y: '## Accessibility\n\npart-a' });
    expect(comment.indexOf('part-a')).toBeLessThan(comment.indexOf('<img '));
    expect(comment).toContain('## Pictures');
  });

  it('has no accessibility part or pictures heading without results', () => {
    const [comment] = build();
    expect(comment).not.toContain('## Pictures');
  });
});
