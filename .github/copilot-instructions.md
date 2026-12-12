# Copilot instructions

FueLeuf is a React + Vite PWA in plain JavaScript with pure CSS and Supabase. The repo is public.

When reviewing or writing code, follow the project rules:

- [CLAUDE.md](../CLAUDE.md): project overview, data rules, secrets and privacy.
- [.claude/rules/](../.claude/rules/): detailed rules. Each file's `paths:` frontmatter says which files it covers.
  - `git-workflow.md`: issues, branches, PR title and description
  - `code-style.md`: conventions, JSDoc, constants
  - `styling.md`: pure CSS, CSS Modules, design tokens
  - `a11y.md`: WCAG 2.1 AA
  - `i18n.md`: no UI text outside the locale files, in code, tests or comments (tests use `tt()` keys)
  - `routing.md`: hash router, URL conventions
  - `testing.md`: unit, component and integration tests
  - `migrations.md`: SQL migrations and RLS
- [docs/DECISIONS.md](../docs/DECISIONS.md): tooling decisions and why.

Review priorities: bugs, security and secrets (public repo), accessibility, UI text outside the locale files (tests included), missing tests. Skip pure style nits that ESLint or Prettier already enforce.

Never suggest adding a person's name anywhere; use "the owner" or "the developer".
