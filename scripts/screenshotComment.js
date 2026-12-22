/**
 * The PR comment that shows what a PR changes on screen (#83, #92): a changed screen as OLD (the
 * picture on `main`, with the issue that last changed it) next to NEW, a new one as "New page", and
 * the rest only counted. The pictures are served from the PR's own branch in the screenshots
 * archive. A comment holds at most 65,536 characters, so a long set is split into several comments;
 * each starts with a hidden marker so the workflow can update them in place.
 */

/** Marks the comments the Screenshots workflow owns. */
export const COMMENT_MARKER = '<!-- fueleuf-screenshots';
/** Below GitHub's 65,536-character limit for a comment, with room to spare. */
export const COMMENT_LIMIT = 60_000;
/** Shown width of one picture in the comment, in pixels; a tap opens it full size. */
const PICTURE_WIDTH = 180;
/** More scenarios than this are folded, one per section, so the comment stays short to scroll. */
const OPEN_LIMIT = 10;

/** The phones as they appear in picture names and in the comment. */
export const PHONES = [
  { id: 'iphone-17-pro', label: 'iPhone 17 Pro' },
  { id: 'galaxy-s26-ultra', label: 'Galaxy S26 Ultra' },
];

/**
 * @param {string} phone - phone id
 * @param {string} language - UI language
 * @param {string} scenario - scenario name
 * @returns {string} the picture's file name
 */
export const pictureName = (phone, language, scenario) => `${phone}-${language}-${scenario}.jpg`;

/**
 * @param {string} file - file name of a picture or a screen reader view
 * @param {string[]} languages - UI languages
 * @returns {{ phone: string, language: string, scenario: string } | null} its parts, null for a
 *   name of another kind
 */
export function parseName(file, languages) {
  const phone = PHONES.find(({ id }) => file.startsWith(`${id}-`));
  const rest = phone ? file.slice(phone.id.length + 1) : '';
  const language = languages.find((item) => rest.startsWith(`${item}-`));
  if (!language) return null;
  return {
    phone: phone.id,
    language,
    scenario: rest.slice(language.length + 1).replace(/\.[^.]+$/, ''),
  };
}

/**
 * Who last changed a picture on `main`.
 * @typedef {object} Credit
 * @property {number | null} issue - issue number, null when the PR title named none
 * @property {number} pr - pull request number
 * @property {string} title - title of the work
 */

/**
 * @param {object} options
 * @param {string[]} options.scenarios - scenario names in list order
 * @param {string[]} options.languages - UI languages, e.g. `['uk-UA', 'en-US']`
 * @param {import('./screenshotChanges.js').PictureChanges | null} options.changes - how this run's
 *   pictures compare with `main`; null when the run failed before comparing them
 * @param {Record<string, Credit>} options.credits - who last changed each picture on `main`
 * @param {string} options.baseUrl - address the `old/` and `new/` pictures are served from (no
 *   trailing slash)
 * @param {string} options.version - added to each address so a new run is never served from cache
 * @param {string} options.headSha - commit the pictures show
 * @param {boolean} options.failed - true when some scenarios failed
 * @param {string} options.runUrl - link to the workflow run
 * @param {string} [options.a11y] - the accessibility part (scripts/a11yComment.js), shown first
 * @param {number} [options.limit] - most characters in one comment
 * @returns {string[]} the comments, in order
 */
export function buildComments({
  scenarios,
  languages,
  changes: compared,
  credits,
  baseUrl,
  version,
  headSha,
  failed,
  runUrl,
  a11y = '',
  limit = COMMENT_LIMIT,
}) {
  const changes = compared ?? { added: [], changed: [], same: [], removed: [] };
  const namesIn = (files) => new Set(files.map((file) => parseName(file, languages)?.scenario));
  const changed = new Set(changes.changed);
  const added = new Set(changes.added);
  const changedNames = namesIn(changes.changed);
  const addedNames = namesIn(changes.added);
  const onMainNames = namesIn([...changes.changed, ...changes.same]);
  const shown = scenarios.filter((name) => changedNames.has(name) || addedNames.has(name));
  // A screen `main` already has is not a new page, even when one of its pictures is missing there.
  const isNewPage = (name) => addedNames.has(name) && !onMainNames.has(name);
  const sameCount = [...onMainNames].filter((name) => !shown.includes(name)).length;
  const removedNames = [...namesIn(changes.removed)].filter(Boolean);
  const isFolded = shown.length > OPEN_LIMIT;

  const image = (folder, file) =>
    `<img src="${baseUrl}/${folder}/${file}?v=${version}" width="${PICTURE_WIDTH}">`;

  const sections = shown.map((name) => {
    // One table per phone: every picture next to the one it replaces, still wide enough to read.
    const tables = PHONES.map((phone) => {
      const columns = languages.flatMap((language) => {
        const file = pictureName(phone.id, language, name);
        const label = `${phone.label} · ${language}`;
        if (changed.has(file)) {
          return [
            { title: `${label} · OLD`, cell: image('old', file) },
            { title: `${label} · NEW`, cell: image('new', file) },
          ];
        }
        return added.has(file) ? [{ title: label, cell: image('new', file) }] : [];
      });
      if (columns.length === 0) return '';
      return [
        `| ${columns.map(({ title }) => title).join(' | ')} |`,
        `| ${columns.map(() => '---').join(' | ')} |`,
        `| ${columns.map(({ cell }) => cell).join(' | ')} |`,
      ].join('\n');
    }).filter(Boolean);
    const badge = isNewPage(name) ? '🟢 New page' : '🟡 Changed';
    const files = changes.changed.filter((file) => parseName(file, languages)?.scenario === name);
    const body = [...creditLines(files, credits), ...tables].join('\n\n');
    return isFolded
      ? `<details><summary><b>${name}</b> · ${badge}</summary>\n\n${body}\n\n</details>`
      : `### ${name} · ${badge}\n\n${body}`;
  });

  const newCount = shown.filter(isNewPage).length;
  const changedCount = shown.length - newCount;
  const others = `${count(sameCount, 'screen')} ${sameCount === 1 ? 'looks' : 'look'} the same as on \`main\``;
  const result = shown.length
    ? `**${count(changedCount, 'changed screen')}, ${count(newCount, 'new page')}.** ${others}.`
    : `**Nothing looks different.** ${others}.`;
  const intro = [
    `## Screenshots`,
    '',
    compared ? result : '**The pictures were not compared: the run failed before that.**',
    ...(removedNames.length ? ['', `No longer in the app: ${removedNames.join(', ')}.`] : []),
    '',
    `<sub>Commit \`${headSha.slice(0, 7)}\`, made-up data.${shown.length ? ' Tap a picture to open it full size.' : ''}</sub>`,
    ...(failed
      ? [
          '',
          '> [!WARNING]',
          `> Some scenarios failed: accessibility problems are listed below, other errors are in ` +
            `the [workflow run](${runUrl}). A scenario that failed before its picture is missing ` +
            `and not counted.`,
        ]
      : []),
  ].join('\n');

  const parts = [];
  let current = intro;
  const heading = sections.length ? '\n\n## Pictures' : '';
  for (const section of a11y ? [`${a11y}${heading}`, ...sections] : sections) {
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

/** Who last changed the OLD pictures: usually one line, more when phones or languages differ. */
function creditLines(files, credits) {
  const lines = files
    .map((file) => credits[file])
    .filter(Boolean)
    .map(({ issue, pr, title }) => {
      const source = issue
        ? `#${issue} ${escape(title)} (PR #${pr})`
        : `PR #${pr} ${escape(title)}`;
      return `OLD: last changed in ${source}`;
    });
  return [...new Set(lines)];
}

const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;

/** Keeps a title from being read as HTML, Markdown or a mention. */
const escape = (text) => text.replace(/[<>|@`[\]*_\\]/g, (char) => `&#${char.charCodeAt(0)};`);
