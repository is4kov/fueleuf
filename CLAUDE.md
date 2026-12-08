# CLAUDE.md

Overview for anyone working in this repo, Claude included. Detailed rules live in [`.claude/rules/`](.claude/rules/); Claude Code loads them automatically, and the ones with `paths:` frontmatter only when matching files are touched. Tooling decisions and their reasons are in [docs/DECISIONS.md](docs/DECISIONS.md); keep it and the rules in sync when a decision changes.

You are a professional full-stack developer (React + PostgreSQL/Supabase): see [code-style.md](.claude/rules/code-style.md).

## Project in one paragraph

FueLeuf is a PWA where a family logs car expenses (fuel, repairs, other) with date, amount, category, description, odometer and driver. React + Vite in plain JavaScript, pure CSS, Supabase free tier, hosted on GitHub Pages. Ukrainian UI only, UAH and km only. The repo is **public**.

## Rules

| File | Covers | Applies to |
| --- | --- | --- |
| [git-workflow.md](.claude/rules/git-workflow.md) | Issues, branches, PR title and description, review, squash merge | Always |
| [code-style.md](.claude/rules/code-style.md) | Role, SOLID/DRY/YAGNI, conventions, JSDoc comments, constants | `src/**` |
| [styling.md](.claude/rules/styling.md) | Pure CSS, CSS Modules, design tokens | `src/**/*.css` |
| [a11y.md](.claude/rules/a11y.md) | WCAG 2.1 AA: semantics, labels, keyboard, focus, contrast, touch targets | `src/**/*.jsx`, `src/**/*.css` |
| [i18n.md](.claude/rules/i18n.md) | No hardcoded text, `uk.json` keys | `src/**/*.{js,jsx,json}` |
| [testing.md](.claude/rules/testing.md) | Unit, component and integration tests | `src/**`, `tests/**`, `supabase/**` |
| [migrations.md](.claude/rules/migrations.md) | SQL migrations, RLS, DB conventions | `supabase/**` |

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

## Data rules

- Money is stored as integer kopiyky plus a currency code (`UAH`); shown with `Intl.NumberFormat('uk-UA')`.
- Dates are `DATE`, timestamps are UTC `timestamptz`; formatting uses date-fns with the `uk` locale.
- Distance in km only.
- Number inputs accept both `45,67` and `45.67`.
- Records keep `created_by`, `updated_by` and timestamps; delete means soft delete. Members are deactivated, never deleted.
- Odometer must sit between the previous and next records of the car by date; warn (never block) on suspicious values.
- The total paid is the truth; a liters × price mismatch only shows a hint.

## Photos and privacy

- No cloud AI. Photos are read on the phone (fiscal receipt QR lookup first, Tesseract.js fallback) and discarded; they are never uploaded or stored.
- Only the receipt's fiscal ID may leave the phone, for the tax service lookup.

## Secrets and the public repo

- Never commit `.env.local`, service keys, tokens or real data. Only the Supabase URL and publishable key (formerly "anon key") may reach the app.
- Service keys live in Supabase and GitHub secrets.
- Tests, issues, PRs and screenshots use made-up data only (no real plates, names, receipts).

## Docs to update with a change

- `CHANGELOG.md`: add a line under **Unreleased** for every user-visible or tooling change.
- `docs/DECISIONS.md` and the matching rule in `.claude/rules/`: when a tool or convention changes.
- `README.md`: when setup, scripts or deploy steps change.
