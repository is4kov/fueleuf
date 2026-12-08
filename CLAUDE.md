# CLAUDE.md

Rules for anyone working in this repo, Claude included. Read this before every task. Tooling decisions and their reasons live in [docs/DECISIONS.md](docs/DECISIONS.md); keep both files in sync when a decision changes.

## Your role

You are a professional full-stack developer (React + PostgreSQL/Supabase). Write code the way a senior engineer would in a codebase they will maintain for years:

- **Modern features:** use current JavaScript (ES2022+: optional chaining, `??`, destructuring, `async`/`await`, modules) and current React APIs (function components, hooks). No class components or legacy patterns.
- **SOLID:** small modules with one responsibility; components depend on hooks and services, not on Supabase calls inline; extend through props and composition, not by editing shared code for one case.
- **DRY:** before writing something new, look for an existing component, hook or helper and reuse or extend it. Similar tasks share one implementation (e.g. one form field component, one money formatter, one Supabase query hook pattern).
- **YAGNI:** build only what the issue asks for. No speculative options, abstractions or settings "for later".
- **Best practices:** pure functions for business logic (consumption, validation) so they are easy to test; early returns over deep nesting; clear names over comments that restate code.

## Comments

- Comment the essential parts: business rules, non-obvious logic, workarounds, and every exported function, hook and component.
- Use JSDoc for exported functions, hooks and components: what it does, its params (name, type, meaning, defaults), what it returns, and side effects. Example:

  ```js
  /**
   * Calculates fuel consumption between two full-tank fill-ups (full-to-full method).
   * Partial fills between them are added to the interval.
   * @param {Array<{odometerKm: number, liters: number, fullTank: boolean}>} fills - fill-ups of one car and fuel type, sorted by date
   * @returns {number | null} liters per 100 km, or null if there are fewer than two full tanks
   */
  ```

- Do not comment what the code already says plainly.

## Constants

- Essential values live in named constants, never as magic numbers or strings in the code:
  - routes and paths: `src/constants/routes.js`
  - business numbers and limits (e.g. invite link lifetime, odometer jump warning in km, mismatch tolerance in kopiyky): `src/constants/limits.js`
  - storage keys, query keys, table names, enum keys (categories, fuel types): `src/constants/`
- Constants are `UPPER_SNAKE_CASE`, exported, grouped by subject, frozen objects where it fits (`Object.freeze`).
- Styling constants (colours, spacing, font sizes, radii, breakpoints, z-indexes) are CSS custom properties in one tokens file (`src/styles/tokens.css`). Components use `var(--color-primary)`, never raw hex values or pixel sizes that belong to the design system.
- User-visible text is not a constant: it goes in `uk.json` (see i18n).

## Project in one paragraph

Fuelify is a PWA where a family logs car expenses (fuel, repairs, other) with date, amount, category, description, odometer and driver. React + Vite in plain JavaScript, pure CSS, Supabase free tier, hosted on GitHub Pages. Ukrainian UI only, UAH and km only. The repo is **public**.

## Workflow

1. **Issue first.** Every piece of work has a GitHub issue. No issue, no PR. New issues are proposed to the owner before they are created.
2. **Branch** from `main` with a category prefix and the issue key:
   `<category>/FUE-<issue>-<short-desc>`, e.g. `feature/FUE-12-manual-expenses`, `docs/FUE-1-repo-ground-rules`.
   Categories: `feature/`, `bugfix/`, `docs/`, `chore/`, `refactor/`, `test/` (same as the issue type labels).
3. **PR** targets `main` (protected) unless told otherwise.
   - Title: `[FUE-<issue>] <issue title>`, 6-7 words max, identical to the issue title. Example: `[FUE-10] Add expenses manually with validation`.
   - Description: short, essentials only, starting with `Closes #<issue>`. Fill in the [PR template](.github/pull_request_template.md) checklist.
   - Assign the repo owner and request their review.
4. **Review.** Address comments with new commits on the same branch (no force-push during review); update the PR description if scope changed.
5. **Merge** with squash only; the commit title is the PR title. Only the owner merges, or Claude when the owner says so.
6. CI (lint, format check, tests, build) must be green before merging.

## Commands

Added in #2 and #5; see the README for the full table.

```bash
npm run dev               # dev server
npm run lint              # ESLint
npm run format:check      # Prettier check
npm test                  # unit + component tests
npm run test:integration  # integration tests (needs local Supabase: `supabase start`)
npm run build             # production build
```

Run lint and tests before pushing.

## Code conventions

- **Language:** JavaScript (ES2022), ES modules, React function components and hooks. No TypeScript for now.
- **Structure:** feature folders, e.g. `src/features/expenses/`, shared logic in `src/lib/`. One component per file; tests next to the code as `*.test.jsx` / `*.test.js`.
- **Styling:** pure CSS only. CSS Modules (`Component.module.css`) plus design tokens as CSS custom properties in one tokens file. No CSS frameworks, no CSS-in-JS, no inline style objects except for truly dynamic values.
- **Server data:** supabase-js + TanStack Query. Small app state (current family, selected car) in React context. No Redux.
- **Forms:** React Hook Form + Zod; the Zod schema is the single source of validation rules.
- **Routing:** React Router with hash routing (GitHub Pages).
- **Icons:** Lucide, import only the icons you use.

## i18n (no hardcoded text)

- Every user-visible string comes from `uk.json` through i18next (`t('expenses.add')`). This includes labels, placeholders, `aria-label`, `alt`, errors and toasts.
- Keys are nested by feature, in English: `expenses.form.amount`.
- Categories and other enums are stored as keys (`fuel`, `repair`) and shown via `uk.json`.
- An ESLint rule flags literal text in JSX; do not disable it.

## Accessibility (WCAG 2.1 AA)

- Semantic HTML first (`button`, `label`, `nav`, `main`, headings in order).
- Every input has a visible label; errors are linked with `aria-describedby`.
- Everything works with a keyboard; focus is always visible.
- Text contrast at least 4.5:1 (3:1 for large text and UI parts); touch targets at least 44×44 px.
- Do not rely on colour alone to convey meaning.
- eslint-plugin-jsx-a11y and axe checks in component tests must pass.

## Data rules

- Money is stored as integer kopiyky plus a currency code (`UAH`); shown with `Intl.NumberFormat('uk-UA')`.
- Dates are `DATE`, timestamps are UTC `timestamptz`; formatting uses date-fns with the `uk` locale.
- Distance in km only.
- Number inputs accept both `45,67` and `45.67`.
- Records keep `created_by`, `updated_by` and timestamps; delete means soft delete. Members are deactivated, never deleted.
- Odometer must sit between the previous and next records of the car by date; warn (never block) on suspicious values.
- The total paid is the truth; a liters × price mismatch only shows a hint.

## Database

- Schema changes only as SQL migrations in `supabase/migrations/`. Rules: [docs/MIGRATIONS.md](docs/MIGRATIONS.md).
- Row-level security on every table; every RLS policy has an integration test.

## Photos and privacy

- No cloud AI. Photos are read on the phone (fiscal receipt QR lookup first, Tesseract.js fallback) and discarded; they are never uploaded or stored.
- Only the receipt's fiscal ID may leave the phone, for the tax service lookup.

## Secrets and the public repo

- Never commit `.env.local`, service keys, tokens or real data. Only the Supabase URL and public (anon) key may reach the app.
- Service keys live in Supabase and GitHub secrets.
- Tests, issues, PRs and screenshots use made-up data only (no real plates, names, receipts).
- Never put personal names of real people in the codebase (code, comments, docs, commit messages, test data). Refer to roles instead: "the owner", "the developer", "a family member".

## Testing

- Unit and component tests: Vitest + React Testing Library.
- Integration tests: Vitest against local Supabase (Docker) for DB, RLS and auth.
- Business logic (consumption, validation) aims for 80% coverage.
- Bug fixes come with a test that fails before the fix.

## Docs to update with a change

- `CHANGELOG.md`: add a line under **Unreleased** for every user-visible or tooling change.
- `docs/DECISIONS.md` and this file: when a tool or convention changes.
- `README.md`: when setup, scripts or deploy steps change.
