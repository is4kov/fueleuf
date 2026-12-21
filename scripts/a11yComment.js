/**
 * The "Accessibility" part of the screenshots PR comment (#88): what the checks of each scenario
 * found (tests/screenshots/support/a11y.js and keyboard.js), grouped so one problem seen on both
 * phones and in both languages is one line, and how the screen reader view of each screen differs
 * from the one kept from `main`. Folded so a long list stays short to scroll; cut at `limit`
 * characters, with a pointer to the workflow run for the rest.
 */
import { PHONES } from './screenshotComment.js';

/** Most characters of the whole part: the pictures need the rest of the comment. */
export const A11Y_LIMIT = 20_000;

/**
 * @typedef {object} ScenarioResult
 * @property {string} scenario - scenario name
 * @property {string} phone - phone id
 * @property {string} language - UI language
 * @property {import('../tests/screenshots/support/a11y.js').A11yFinding[]} findings - what the checks found
 */

/**
 * @typedef {object} ViewChange
 * @property {string} scenario - scenario name
 * @property {string} language - UI language
 * @property {string} diff - lines gone (`-`) and new (`+`), from scripts/ariaDiff.js; empty for a new screen
 * @property {boolean} isNew - true when `main` has no view of this screen yet (only listed)
 */

/**
 * @param {object} options
 * @param {string[]} options.scenarios - scenario names in list order
 * @param {ScenarioResult[]} options.results - one per scenario, phone and language that ran
 * @param {ViewChange[]} options.viewChanges - the screen reader views that differ from `main`
 * @param {boolean} options.hasMainViews - false when no view was kept from `main` yet
 * @param {string} options.runUrl - link to the workflow run
 * @param {number} [options.limit] - most characters
 * @returns {string} the Markdown part, or an empty string when no check ran
 */
export function buildA11ySection({
  scenarios,
  results,
  viewChanges,
  hasMainViews,
  runUrl,
  limit = A11Y_LIMIT,
}) {
  if (results.length === 0) return '';
  const groups = groupFindings(results, scenarios);
  const blocking = groups.filter(({ finding }) => finding.blocking);
  const warnings = groups.filter(({ finding }) => !finding.blocking);
  const screens = new Set(results.map(({ scenario }) => scenario)).size;
  const blockingScreens = new Set(blocking.map(({ scenario }) => scenario)).size;

  const summary = blocking.length
    ? `❌ **${blocking.length} blocking ${plural(blocking.length, 'problem')}** on ${blockingScreens} of ${screens} screens: the Screenshots check fails until they are fixed.`
    : `✅ No blocking problems on ${screens} screens.`;
  const head = [
    '## Accessibility',
    '',
    summary,
    '',
    '<sub>Checks: axe (WCAG 2.1 A and AA, colour contrast, targets of at least 24 px) on both ' +
      'phones; touch targets under 44 px (warning); keyboard, focus and dialogs, and the screen ' +
      'reader view, on the Galaxy. What they cannot judge (do labels make sense, does a ' +
      'VoiceOver or TalkBack pass work) is still checked by hand.</sub>',
  ].join('\n');

  const parts = [];
  if (blocking.length) {
    parts.push(fold(`Blocking (${blocking.length})`, findingLines(blocking), true));
  }
  if (warnings.length) parts.push(fold(`Warnings (${warnings.length})`, findingLines(warnings)));
  if (!hasMainViews) {
    parts.push(
      "Screen reader views: none kept from `main` yet; this PR's views are kept when it merges.",
    );
  } else {
    const changed = viewChanges.filter(({ isNew }) => !isNew);
    const added = [
      ...new Set(viewChanges.filter(({ isNew }) => isNew).map(({ scenario }) => scenario)),
    ];
    const changedScreens = new Set(changed.map(({ scenario }) => scenario)).size;
    parts.push(
      changed.length
        ? fold(
            `Screen reader view changes (${changedScreens} ${plural(changedScreens, 'screen')})`,
            viewLines(changed),
          )
        : 'Screen reader views: no change from `main`.',
    );
    if (added.length) {
      parts.push(
        `Screen reader views new to \`main\` (kept when this PR merges): ${added.join(', ')}.`,
      );
    }
  }

  return cut([head, ...parts].join('\n\n'), limit, runUrl);
}

/**
 * Same scenario, check, rule, element and detail: one line, with where it was seen. In scenario
 * list order, like the pictures.
 */
function groupFindings(results, scenarios) {
  const groups = new Map();
  for (const { scenario, phone, language, findings } of results) {
    for (const finding of findings) {
      const key = [scenario, finding.kind, finding.id, finding.target, finding.detail].join(
        '\u0000',
      );
      if (!groups.has(key)) groups.set(key, { scenario, finding, seen: [] });
      groups.get(key).seen.push(`${phoneLabel(phone)} ${language}`);
    }
  }
  const order = (name) => scenarios.indexOf(name);
  return [...groups.values()].sort((a, b) => order(a.scenario) - order(b.scenario));
}

/** One bold scenario name, then a line per finding. */
function findingLines(groups) {
  const lines = [];
  let scenario = null;
  for (const { scenario: name, finding, seen } of groups) {
    if (name !== scenario) {
      if (scenario !== null) lines.push('');
      lines.push(`**${name}**`);
      scenario = name;
    }
    const rule = finding.helpUrl ? `[${finding.id}](${finding.helpUrl})` : `\`${finding.id}\``;
    const impact = finding.impact ? ` (${finding.impact})` : '';
    const detail = finding.detail ? `: ${escape(finding.detail)}` : '';
    lines.push(
      `- ${rule}${impact} \`${finding.target}\`${detail}. ${escape(finding.help)}. <sub>${seen.join(', ')}</sub>`,
    );
  }
  return lines.join('\n');
}

/** One diff block per screen and language. */
function viewLines(changes) {
  return changes
    .map(
      ({ scenario, language, diff }) =>
        `**${scenario}** · ${language}\n\n\`\`\`diff\n${diff}\n\`\`\``,
    )
    .join('\n\n');
}

const fold = (summary, body, open = false) =>
  `<details${open ? ' open' : ''}><summary><b>${summary}</b></summary>\n\n${body}\n\n</details>`;

const phoneLabel = (id) => PHONES.find((phone) => phone.id === id)?.label ?? id;

const plural = (count, word) => (count === 1 ? word : `${word}s`);

/** Keeps tool text from being read as HTML or Markdown tables. */
const escape = (text) => text.replace(/[<>|]/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * Cuts the part at a line break under `limit`, closing an open fold and code block, and points to
 * the run for the rest.
 */
function cut(text, limit, runUrl) {
  if (text.length <= limit) return text;
  const note = `\n\n_Cut to fit the comment: the full list is in the [workflow run](${runUrl}) (Upload screenshots, folders a11y and aria)._`;
  let kept = text.slice(0, limit - note.length - 40);
  kept = kept.slice(0, kept.lastIndexOf('\n'));
  if ((kept.match(/```/g) ?? []).length % 2) kept += '\n```';
  const opened = (kept.match(/<details/g) ?? []).length;
  const closed = (kept.match(/<\/details>/g) ?? []).length;
  kept += '\n\n</details>'.repeat(opened - closed);
  return kept + note;
}
