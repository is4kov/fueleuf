import { describe, expect, it } from 'vitest';

import { buildA11ySection } from './a11yComment.js';

const finding = (options) => ({
  kind: 'axe',
  id: 'rule-a',
  impact: 'serious',
  blocking: true,
  help: 'help-a',
  helpUrl: 'https://example.test/rule-a',
  target: 'button.a',
  detail: 'detail-a',
  ...options,
});

const result = (scenario, findings, phone = 'galaxy-s26-ultra', language = 'en-US') => ({
  scenario,
  phone,
  language,
  findings,
});

const build = (options) =>
  buildA11ySection({
    scenarios: ['scenario-a', 'scenario-b'],
    results: [result('scenario-a', []), result('scenario-b', [])],
    viewChanges: [],
    hasMainViews: true,
    runUrl: 'https://example.test/run',
    ...options,
  });

describe('buildA11ySection', () => {
  it('is empty when no check ran', () => {
    expect(build({ results: [] })).toBe('');
  });

  it('says so when nothing blocks and no view changed', () => {
    const part = build();
    expect(part).toContain('✅ No blocking problems on 2 screens.');
    expect(part).toContain('no change from `main`');
    expect(part).not.toContain('<details');
  });

  it('lists blocking problems open, once per problem with where it was seen', () => {
    const part = build({
      results: [
        result('scenario-a', [finding()]),
        result('scenario-a', [finding()], 'iphone-17-pro', 'uk-UA'),
        result('scenario-b', []),
      ],
    });
    expect(part).toContain('**1 blocking problem** on 1 of 2 screens');
    expect(part).toContain('<details open><summary><b>Blocking (1)</b>');
    expect(part).toContain(
      '- [rule-a](https://example.test/rule-a) (serious) `button.a`: detail-a. help-a. ' +
        '<sub>Galaxy S26 Ultra en-US, iPhone 17 Pro uk-UA</sub>',
    );
  });

  it('folds warnings and keeps them apart from blocking problems', () => {
    const part = build({
      results: [result('scenario-a', [finding({ blocking: false, impact: 'minor' })])],
    });
    expect(part).toContain('✅');
    expect(part).toContain('<details><summary><b>Warnings (1)</b>');
    expect(part).not.toContain('Blocking (');
  });

  it('lists problems in scenario order', () => {
    const part = build({
      results: [
        result('scenario-b', [finding({ target: 'button.b' })]),
        result('scenario-a', [finding()]),
      ],
    });
    expect(part.indexOf('**scenario-a**')).toBeLessThan(part.indexOf('**scenario-b**'));
  });

  it('escapes tool text that GitHub would read as HTML or a table', () => {
    const part = build({ results: [result('scenario-a', [finding({ detail: '<b>|' })])] });
    expect(part).toContain('&#60;b&#62;&#124;');
  });

  it('shows changed screen reader views as diffs and lists new screens', () => {
    const part = build({
      viewChanges: [
        { scenario: 'scenario-a', language: 'en-US', isNew: false, diff: '@@\n-a\n+b' },
        { scenario: 'scenario-b', language: 'en-US', isNew: true, diff: '' },
      ],
    });
    expect(part).toContain('Screen reader view changes (1 screen)');
    expect(part).toContain('**scenario-a** · en-US\n\n```diff\n@@\n-a\n+b\n```');
    expect(part).toContain('new to `main` (kept when this PR merges): scenario-b.');
  });

  it('says when no view was kept from main yet', () => {
    expect(build({ hasMainViews: false })).toContain('none kept from `main` yet');
  });

  it('cuts a long part under the limit, closing folds and code blocks', () => {
    const diff = Array.from({ length: 400 }, (_, index) => `+line-${index}`).join('\n');
    const part = build({
      viewChanges: [{ scenario: 'scenario-a', language: 'en-US', isNew: false, diff }],
      limit: 2000,
    });
    expect(part.length).toBeLessThanOrEqual(2000);
    expect((part.match(/```/g) ?? []).length % 2).toBe(0);
    expect(part).toContain('</details>');
    expect(part).toContain('https://example.test/run');
  });
});
