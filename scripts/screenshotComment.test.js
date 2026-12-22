import { describe, expect, it } from 'vitest';

import { buildComments, COMMENT_MARKER, parseName, pictureName } from './screenshotComment.js';

const LANGUAGES = ['uk-UA', 'en-US'];
const PHONE_IDS = ['iphone-17-pro', 'galaxy-s26-ultra'];

/** Every picture of the given scenarios, on both phones in both languages. */
const allFiles = (names) =>
  names.flatMap((name) =>
    PHONE_IDS.flatMap((phone) => LANGUAGES.map((language) => pictureName(phone, language, name))),
  );

const NOTHING = { added: [], changed: [], same: [], removed: [] };

const creditFor = (files, credit) => Object.fromEntries(files.map((file) => [file, credit]));

const build = ({ changes, ...options } = {}) =>
  buildComments({
    scenarios: ['scenario-a', 'scenario-b', 'scenario-c'],
    languages: LANGUAGES,
    changes: changes === null ? null : { ...NOTHING, ...changes },
    credits: {},
    baseUrl: 'https://example.test/pictures',
    version: 'v1',
    headSha: '0123456789abcdef',
    failed: false,
    runUrl: 'https://example.test/run',
    ...options,
  });

describe('buildComments', () => {
  it('shows a changed screen as OLD next to NEW, with who last changed OLD', () => {
    const changed = allFiles(['scenario-a']);
    const [comment] = build({
      changes: { changed, same: allFiles(['scenario-b']) },
      credits: creditFor(changed, { issue: 83, pr: 84, title: 'title-a' }),
    });
    expect(comment.startsWith(`${COMMENT_MARKER} 1/1 -->`)).toBe(true);
    expect(comment).toContain('### scenario-a · 🟡 Changed');
    expect(comment.match(/OLD: last changed in #83 title-a \(PR #84\)/g)).toHaveLength(1);
    expect(comment.match(/<img /g)).toHaveLength(8);
    const old = comment.indexOf('/old/iphone-17-pro-uk-UA-scenario-a.jpg?v=v1"');
    const next = comment.indexOf('/new/iphone-17-pro-uk-UA-scenario-a.jpg?v=v1"');
    expect(old).toBeGreaterThan(0);
    expect(next).toBeGreaterThan(old);
    expect(comment).toContain('**1 changed screen, 0 new pages.** 1 screen looks the same');
    expect(comment).not.toContain('scenario-b');
    expect(comment).toContain('`0123456`');
  });

  it('labels a new screen and shows only its new pictures', () => {
    const [comment] = build({ changes: { added: allFiles(['scenario-b']) } });
    expect(comment).toContain('### scenario-b · 🟢 New page');
    expect(comment.match(/\/new\//g)).toHaveLength(4);
    expect(comment).not.toContain('OLD');
    expect(comment).toContain('**0 changed screens, 1 new page.**');
  });

  it('shows only the phones and languages that changed', () => {
    const [file, ...rest] = allFiles(['scenario-a']);
    const [comment] = build({ changes: { changed: [file], same: rest } });
    expect(comment.match(/<img /g)).toHaveLength(2);
    expect(comment).not.toContain('Galaxy S26 Ultra ·');
    expect(comment).toContain('0 screens look the same');
  });

  it('calls a screen changed, not new, when only one of its pictures is new', () => {
    const [file, ...rest] = allFiles(['scenario-a']);
    const [comment] = build({ changes: { added: [file], same: rest } });
    expect(comment).toContain('scenario-a · 🟡 Changed');
  });

  it('says so in one line when nothing looks different', () => {
    const [comment] = build({ changes: { same: allFiles(['scenario-a', 'scenario-b']) } });
    expect(comment).toContain('**Nothing looks different.** 2 screens look the same');
    expect(comment).not.toContain('<img ');
  });

  it('lists each credit when the pictures of a screen were last changed by different work', () => {
    const changed = allFiles(['scenario-a']);
    const [comment] = build({
      changes: { changed },
      credits: {
        ...creditFor(changed, { issue: 83, pr: 84, title: 'title-a' }),
        [changed[0]]: { issue: null, pr: 91, title: 'title <b> @someone' },
      },
    });
    expect(comment).toContain('last changed in #83 title-a (PR #84)');
    expect(comment).toContain('last changed in PR #91 title &#60;b&#62; &#64;someone');
  });

  it('names screens no longer in the app', () => {
    const [comment] = build({ changes: { removed: allFiles(['scenario-old']) } });
    expect(comment).toContain('No longer in the app: scenario-old.');
  });

  it('does not claim anything about the pictures when they were not compared', () => {
    const [comment] = build({ changes: null, failed: true });
    expect(comment).toContain('The pictures were not compared');
    expect(comment).not.toContain('Nothing looks different');
  });

  it('warns when scenarios failed', () => {
    const [comment] = build({ failed: true });
    expect(comment).toContain('[!WARNING]');
    expect(comment).toContain('https://example.test/run');
  });

  it('splits a long set into numbered comments under the limit', () => {
    const names = Array.from({ length: 20 }, (_, index) => `scenario-${index}`);
    const comments = build({ scenarios: names, changes: { added: allFiles(names) }, limit: 4000 });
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
    const [comment] = build({
      a11y: '## Accessibility\n\npart-a',
      changes: { added: allFiles(['scenario-a']) },
    });
    expect(comment.indexOf('part-a')).toBeLessThan(comment.indexOf('<img '));
    expect(comment).toContain('## Pictures');
  });

  it('has no pictures heading without pictures', () => {
    const [comment] = build({ a11y: '## Accessibility\n\npart-a' });
    expect(comment).toContain('part-a');
    expect(comment).not.toContain('## Pictures');
  });
});

describe('parseName', () => {
  it('gives the parts of a picture or view name', () => {
    expect(parseName('galaxy-s26-ultra-en-US-scenario-a.jpg', LANGUAGES)).toEqual({
      phone: 'galaxy-s26-ultra',
      language: 'en-US',
      scenario: 'scenario-a',
    });
    expect(parseName('index.json', LANGUAGES)).toBeNull();
  });
});
