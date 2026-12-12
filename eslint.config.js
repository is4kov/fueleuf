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
 * capitalized word, two words in a row, or any Cyrillic letter.
 */
const UI_TEXT = String.raw`/[A-Z][a-z]|[a-z]{2,}\s+[a-z]{2,}|[\u0400-\u052f]/`;
/** Testing Library queries that match visible or accessible text. */
const TEXT_QUERY = String.raw`/^(get|getAll|query|queryAll|find|findAll)By(Text|LabelText|PlaceholderText|DisplayValue|Title|AltText)$/`;
const ROLE_QUERY = String.raw`/^(get|getAll|query|queryAll|find|findAll)ByRole$/`;
/** jest-dom matchers that compare text. */
const TEXT_MATCHER = String.raw`/^(toHaveTextContent|toHaveAccessibleName|toHaveAccessibleDescription|toHaveAccessibleErrorMessage|toHaveDisplayValue|toHaveValue)$/`;
const KEYS_MESSAGE =
  'Tests never hold UI text: use tt(key) and the app formatters (.claude/rules/testing.md).';

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'coverage']),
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
        ...[TEXT_QUERY, ROLE_QUERY].flatMap((query) =>
          ['property.name', 'name'].map((callee) => ({
            selector: `CallExpression[callee.${callee}=${query}] Literal[value=${UI_TEXT}]:not(CallExpression[callee.name=/^tt/] > Literal)`,
            message: KEYS_MESSAGE,
          })),
        ),
        {
          selector: `CallExpression[callee.property.name=${TEXT_MATCHER}] > Literal[value=${UI_TEXT}]`,
          message: KEYS_MESSAGE,
        },
        {
          selector: `CallExpression[callee.property.name=${TEXT_QUERY}] TemplateElement[value.raw=${UI_TEXT}]`,
          message: KEYS_MESSAGE,
        },
        { selector: `JSXText[value=${UI_TEXT}]`, message: KEYS_MESSAGE },
        { selector: `JSXAttribute > Literal[value=${UI_TEXT}]`, message: KEYS_MESSAGE },
      ],
    },
  },
  {
    files: ['*.config.js', 'tests/**/*.js', 'scripts/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier,
]);
