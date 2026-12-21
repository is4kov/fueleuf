import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import i18next from 'eslint-plugin-i18next';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

/** JSX attributes that users see or hear, so they must come from translations. */
const TRANSLATED_ATTRIBUTES = [
  'alt',
  'title',
  'placeholder',
  'label',
  'aria-label',
  'aria-description',
];

/**
 * Text that reads like UI wording rather than a neutral made-up value (`car-a`, `member-1`): a
 * capitalized word, two words in a row, a currency sign or code, or any Cyrillic letter.
 */
const UI_TEXT = String.raw`/[A-Z][a-z]|[a-z]{2,}\s+[a-z]{2,}|\b[A-Z]{3}\b|[$\u00a3\u00a5\u20a0-\u20cf]|[\u0400-\u052f]/`;
/** A single lowercase word, refused where only UI text can stand (an accessible name, a text query). */
const UI_WORD = String.raw`/^[a-z]{3,}$/`;
/** Testing Library queries that match visible or accessible text. */
const TEXT_QUERY = String.raw`/^(get|getAll|query|queryAll|find|findAll)By(Text|LabelText|PlaceholderText|DisplayValue|Title|AltText)$/`;
const ROLE_QUERY = String.raw`/^(get|getAll|query|queryAll|find|findAll)ByRole$/`;
/** jest-dom matchers that compare text. */
const TEXT_MATCHER = String.raw`/^(toHaveTextContent|toHaveAccessibleName|toHaveAccessibleDescription|toHaveAccessibleErrorMessage|toHaveDisplayValue)$/`;
/** Plain matchers, when what they check is page text (`el.textContent`, `shown(...)`). */
const PLAIN_MATCHER = String.raw`/^(toBe|toEqual|toContain|toMatch)$/`;
/** Calls whose arguments are compared with page text. */
const TEXT_CALLS = [
  `CallExpression[callee.property.name=${TEXT_QUERY}]`,
  `CallExpression[callee.name=${TEXT_QUERY}]`,
  `CallExpression[callee.property.name=${ROLE_QUERY}]`,
  `CallExpression[callee.name=${ROLE_QUERY}]`,
  `CallExpression[callee.property.name=${TEXT_MATCHER}]`,
  `CallExpression[callee.property.name=${PLAIN_MATCHER}][callee.object.arguments.0.property.name='textContent']`,
  `CallExpression[callee.property.name=${PLAIN_MATCHER}][callee.object.arguments.0.callee.name='shown']`,
];
/** Translation keys inside `tt()` / `ttPattern()` are not UI text. */
const NOT_A_KEY = ':not(CallExpression[callee.name=/^tt/] Literal)';
const KEYS_MESSAGE =
  'Tests never hold UI text: use tt(key) and the app formatters (.claude/rules/testing.md).';
/** Every way UI text can be written into a text comparison. */
const TEST_TEXT_SELECTORS = [
  ...TEXT_CALLS.flatMap((call) => [
    `${call} Literal[value=${UI_TEXT}]${NOT_A_KEY}`,
    `${call} Literal[regex.pattern=${UI_TEXT}]`,
    `${call} TemplateElement[value.raw=${UI_TEXT}]`,
    `${call} Property[key.name='name'] > Literal[value=${UI_WORD}]`,
    `${call} Property[key.name='name'] > Literal[regex.pattern=/^\\^?[a-z]{3,}\\$?$/]`,
  ]),
  ...TEXT_CALLS.filter((call) => !call.includes('ByRole')).map(
    (call) => `${call} > Literal[value=${UI_WORD}]`,
  ),
  `JSXText[value=${UI_TEXT}]`,
  `JSXAttribute > Literal[value=${UI_TEXT}]`,
];

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'coverage', 'dist-screenshots', 'screenshots']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      react.configs.flat.recommended,
      react.configs.flat['jsx-runtime'],
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      'react/prop-types': 'off',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    // No hardcoded user-visible text in app code: it must come from src/locales.
    files: ['src/**/*.jsx'],
    ignores: ['src/**/*.test.jsx'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': ['error', { mode: 'jsx-text-only' }],
      'no-restricted-syntax': [
        'error',
        {
          selector: `JSXAttribute[name.name=/^(${TRANSLATED_ATTRIBUTES.join('|')})$/] > Literal`,
          message: 'User-visible attribute text must come from translations: use t().',
        },
      ],
    },
  },
  {
    // Tests find and check UI text through translation keys only, so literal wording is refused.
    files: ['src/**/*.test.{js,jsx}', 'src/test/**/*.{js,jsx}', 'tests/**/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...TEST_TEXT_SELECTORS.map((selector) => ({ selector, message: KEYS_MESSAGE })),
      ],
    },
  },
  {
    // Playwright fixtures declare what they need by destructuring, so `{}` means "nothing".
    files: ['tests/screenshots/**/*.js'],
    rules: { 'no-empty-pattern': 'off' },
  },
  {
    // Supabase Edge Functions run on Deno.
    files: ['supabase/functions/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', globals: { Deno: 'readonly' } },
  },
  {
    // Loaded by the generated service worker (`importScripts`).
    files: ['public/push-sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ['*.config.js', 'tests/**/*.js', 'scripts/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier,
]);
