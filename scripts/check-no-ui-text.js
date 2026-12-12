// Fails when Cyrillic text appears outside the locale files (.claude/rules/i18n.md). UI text in
// any language lives only in src/locales; code, tests, comments and migrations never hold it.
// This catches Ukrainian (and any Cyrillic) anywhere, comments included; ESLint's test rules
// catch literal English UI text in test queries and assertions.
// `npm run lint` runs it on every checked file; the pre-commit hook passes staged files.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Folders and root files that must hold no UI text. */
const CHECKED = [
  /^src\//,
  /^tests\//,
  /^scripts\//,
  /^supabase\/(migrations|functions)\//,
  /^supabase\/seed\.sql$/,
  /^public\//,
  /^\.github\//,
  /^[^/]+\.(js|mjs|cjs|html)$/,
];
/** Where UI text belongs: the locale files. */
const ALLOWED = [/^src\/locales\//];
/** Cyrillic letters (U+0400 to U+052F). */
const CYRILLIC = /[\u0400-\u052f]+/g;

const isChecked = (path) =>
  CHECKED.some((pattern) => pattern.test(path)) && !ALLOWED.some((pattern) => pattern.test(path));

const given = process.argv.slice(2).map((path) => path.replaceAll('\\', '/'));
const tracked = () => execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n');
// lint-staged passes absolute paths: compare them from the repository root.
const root = `${process.cwd().replaceAll('\\', '/')}/`;
const files = (given.length > 0 ? given : tracked())
  .map((path) => (path.startsWith(root) ? path.slice(root.length) : path))
  .filter((path) => path && isChecked(path));

const problems = files.flatMap((path) =>
  readFileSync(path, 'utf8')
    .split('\n')
    .flatMap((line, index) =>
      [...line.matchAll(CYRILLIC)].map(
        (match) => `${path}:${index + 1}:${match.index + 1}  "${match[0]}"`,
      ),
    ),
);

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(
    `\n${problems.length} piece(s) of UI text outside src/locales. Move the text to the locale ` +
      'files and use its translation key: t() in code, tt() in tests (.claude/rules/i18n.md).',
  );
  process.exit(1);
}
console.log(`No UI text outside the locale files (${files.length} files checked).`);
