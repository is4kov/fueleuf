/**
 * The PR comment that shows the screenshots (#83): for each scenario, a row with the iPhone and the
 * Samsung picture in every language, side by side. The pictures are served from the PR's own
 * screenshots branch on GitHub. A comment holds at most 65,536 characters, so a long set is split
 * into several comments; each starts with a hidden marker so the workflow can update them in place.
 */

/** Marks the comments the Screenshots workflow owns. */
export const COMMENT_MARKER = '<!-- fueleuf-screenshots';
/** Below GitHub's 65,536-character limit for a comment, with room to spare. */
export const COMMENT_LIMIT = 60_000;
/** Shown width of one picture in the comment, in pixels; a tap opens it full size. */
const PICTURE_WIDTH = 180;
/** More scenarios than this are folded, one per section, so the comment stays short to scroll. */
const OPEN_LIMIT = 6;

/** The phones as they appear in picture names and in the comment. */
export const PHONES = [
  { id: 'iphone-17-pro', label: 'iPhone 17 Pro' },
  { id: 'galaxy-s26-ultra', label: 'Galaxy S26 Ultra' },
];

/**
 * @param {object} options
 * @param {string[]} options.scenarios - scenario names in list order
 * @param {string[]} options.languages - UI languages, e.g. `['uk-UA', 'en-US']`
 * @param {Set<string>} options.files - picture file names that were taken
 * @param {string} options.baseUrl - address the pictures are served from (no trailing slash)
 * @param {string} options.version - added to each address so a new run is never served from cache
 * @param {string} options.headSha - commit the pictures show
 * @param {boolean} options.picked - true when only the scenarios of the changed files were taken
 * @param {boolean} options.failed - true when some scenarios failed
 * @param {string} options.runUrl - link to the workflow run
 * @param {string} [options.a11y] - the accessibility part (scripts/a11yComment.js), shown first
 * @param {number} [options.limit] - most characters in one comment
 * @returns {string[]} the comments, in order
 */
export function buildComments({
  scenarios,
  languages,
  files,
  baseUrl,
  version,
  headSha,
  picked,
  failed,
  runUrl,
  a11y = '',
  limit = COMMENT_LIMIT,
}) {
  const shown = scenarios.filter((name) =>
    PHONES.some(({ id }) =>
      languages.some((language) => files.has(`${id}-${language}-${name}.jpg`)),
    ),
  );
  const columns = PHONES.flatMap((phone) => languages.map((language) => ({ phone, language })));
  const header = `| ${columns.map(({ phone, language }) => `${phone.label} · ${language}`).join(' | ')} |`;
  const rule = `| ${columns.map(() => '---').join(' | ')} |`;
  const isFolded = shown.length > OPEN_LIMIT;

  const sections = shown.map((name) => {
    const cells = columns.map(({ phone, language }) => {
      const file = `${phone.id}-${language}-${name}.jpg`;
      return files.has(file)
        ? `<img src="${baseUrl}/${file}?v=${version}" width="${PICTURE_WIDTH}">`
        : '-';
    });
    const table = [header, rule, `| ${cells.join(' | ')} |`].join('\n');
    return isFolded
      ? `<details><summary><b>${name}</b></summary>\n\n${table}\n\n</details>`
      : `### ${name}\n\n${table}`;
  });

  const scope = picked ? 'the screens this PR changes' : 'every screen';
  const intro = [
    `## Screenshots`,
    '',
    `${shown.length} scenarios (${scope}) at commit \`${headSha.slice(0, 7)}\`, with made-up data. ` +
      'Tap a picture to open it full size.',
    ...(failed
      ? [
          '',
          '> [!WARNING]',
          `> Some scenarios failed: accessibility problems are listed below, other errors are in ` +
            `the [workflow run](${runUrl}). A scenario that failed before its picture is missing.`,
        ]
      : []),
  ].join('\n');

  const parts = [];
  let current = intro;
  for (const section of a11y ? [`${a11y}\n\n## Pictures`, ...sections] : sections) {
    if (current.length + section.length + 2 > limit - 100) {
      parts.push(current);
      current = section;
    } else {
      current = `${current}\n\n${section}`;
    }
  }
  parts.push(current);
  return parts.map(
    (body, index) =>
      `${COMMENT_MARKER} ${index + 1}/${parts.length} -->\n` +
      (index > 0 ? `## Screenshots (${index + 1} of ${parts.length})\n\n` : '') +
      body,
  );
}
