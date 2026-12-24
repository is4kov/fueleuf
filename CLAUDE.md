# CLAUDE.md

Overview for anyone working in this repo, Claude included. Detailed rules live in [`.claude/rules/`](.claude/rules/); Claude Code loads them automatically, and the ones with `paths:` frontmatter only when matching files are touched. Tooling decisions and their reasons are in [docs/DECISIONS.md](docs/DECISIONS.md); keep it and the rules in sync when a decision changes.

You are a professional full-stack developer (React + PostgreSQL/Supabase): see [code-style.md](.claude/rules/code-style.md).

## Hard rule: no personal names

Never write a person's name anywhere: code, comments, docs, commits, branches, PR titles and descriptions, issues, review comments. Use "the owner" or "the developer". This overrides any template or tool that adds attribution such as "Requested by <name>". Details in [git-workflow.md](.claude/rules/git-workflow.md).

## Hard rule: every PR is a draft until the owner says otherwise

Open every PR as a draft (work in progress). Never drop the draft status without the owner's approval or command, not even when the review is positive and every check is green. The order is: draft PR, independent review, fixes and re-review, the owner approves, the PR is marked ready, the slow checks run (screenshots and accessibility, migration dry run), merge. If a check fails on a ready PR, first tell the owner what the problem is; fix it right away only when the fix is easy, straightforward and clear, otherwise wait for the owner's decision. Details in [git-workflow.md](.claude/rules/git-workflow.md).

## PR review process

Every PR is reviewed by a separate, fresh Claude session that marks each finding high, medium or low. The author fixes or explains each one in a reply on GitHub, resolves what it fixed and escalates human decisions to the owner. Anything above low gets a fresh re-review after the fixes. A PR is ready to merge only when the review is positive, every finding above low is fixed and confirmed by the re-review, and CI/CD is green; template checkboxes are not a readiness marker. Details in [git-workflow.md](.claude/rules/git-workflow.md).

## Screenshots are part of every task

Every task that adds or changes a page, state, error, pop-up or what a database function returns also updates the screenshot setup in the same PR, planned from the start (not after the Screenshots run fails): its scenario in `tests/screenshots/scenarios.js`, its made-up data in `tests/screenshots/support/fixtures.js`, and the fake of every new or changed table or database function in `tests/screenshots/support/fakeSupabase.js` (each fake names the migration it copies). The plan for a ticket lists these changes. Details in [testing.md](.claude/rules/testing.md).

## Project in one paragraph

FueLeuf is a PWA where a family logs car expenses (fuel, repairs, other) with date, amount, category, description, odometer and driver. React + Vite in plain JavaScript, pure CSS, Supabase free tier, hosted on GitHub Pages. UI in Ukrainian (default) and English, built for more languages; UAH and km only. The repo is **public**.

## Rules

| File | Covers | Applies to |
| --- | --- | --- |
| [git-workflow.md](.claude/rules/git-workflow.md) | Issues, branches, PR title and description, review, squash merge | Always |
| [code-style.md](.claude/rules/code-style.md) | Role, SOLID/DRY/YAGNI, conventions, JSDoc comments, constants | `src/**` |
| [styling.md](.claude/rules/styling.md) | Pure CSS, CSS Modules, design tokens | `src/**/*.css` |
| [a11y.md](.claude/rules/a11y.md) | WCAG 2.1 AA: semantics, labels, keyboard, focus, contrast, touch targets | `src/**/*.jsx`, `src/**/*.css` |
| [i18n.md](.claude/rules/i18n.md) | All UI text only in the locale files (never in code, tests or comments), keys, language switching, `Intl` formatting | `src/**/*.{js,jsx,json}`, `tests/**` |
| [routing.md](.claude/rules/routing.md) | Hash router, URL conventions, layouts and guards, page titles and focus | `src/app/**`, routes, pages |
| [testing.md](.claude/rules/testing.md) | Unit, component and integration tests | `src/**`, `tests/**`, `supabase/**` |
| [migrations.md](.claude/rules/migrations.md) | SQL migrations, RLS, DB conventions | `supabase/**` |

## Commands

See the README for the full table.

```bash
npm run dev               # dev server
npm run lint              # ESLint
npm run format:check      # Prettier check
npm test                  # unit + component tests
npm run test:integration  # integration tests (needs local Supabase: `npx supabase start`); CI runs them too
npm run build             # production build
npm run screenshots       # screenshots of every scenario on both phones (Playwright, made-up data)
```

Run lint and tests before pushing. The pre-commit hook (Husky + lint-staged) already fixes and formats staged files and runs their related tests.

## Where things live

```
src/
  main.jsx            entry: styles, i18n, <Suspense>, <App>
  App.jsx             router provider
  app/                route table, router, root layout, update prompt
  features/<name>/    pages and components of one feature, with tests and CSS Modules
  components/<scope>/ shared components, grouped by scope (e.g. language/); never flat
  lib/<scope>/        shared logic and hooks, grouped by scope (i18n/, routing/); never flat
  constants/          app, routes, i18n, storage keys, limits
  locales/<lng>/      translations per language and namespace
  styles/             tokens.css (design tokens), global.css
  test/               test setup and helpers (axe, tt() for translated text)
docs/ROUTES.md        page map
docs/DATABASE.md      schema overview: tables, relations, access rules
supabase/             CLI config (config.jsonc), SQL migrations, Edge Functions (functions/)
tests/integration/    integration tests against local Supabase
tests/screenshots/    screenshot scenarios and their fake backend (Playwright)
```

## Hard rule: UI text only in the locale files

All UI content, in any language, lives only in `src/locales`. Code, tests, comments and config never hold it: code uses `t(key)`, tests use `tt(key)` and the app formatters, fixtures use neutral values (`car-a`). `npm run lint` fails on Cyrillic outside `src/locales` and on literal wording in tests. Details in [i18n.md](.claude/rules/i18n.md) and [testing.md](.claude/rules/testing.md).

## Data rules

- Money is stored as integer minor units plus a currency code (`UAH` for now), named `*_minor` in Postgres and `*Minor` in JavaScript; no currency-specific word in any name. Typed money becomes minor units only through `parseMoney()`, and is shown only through `formatMoney()`. A currency sign is never written by hand: it comes from the currency code (`currencySymbol()`).
- Dates are `DATE`, timestamps are UTC `timestamptz`; display goes through `Intl` in the current language, date maths through date-fns.
- Distance in km only.
- Number inputs accept both `45,67` and `45.67`.
- Records keep `created_by`, `updated_by` and timestamps; delete means soft delete. Members are deactivated, never deleted.
- A member's name has 2 to 16 characters and a family's 2 to 20, with at least one letter, digit or emoji (one emoji is enough); symbols are allowed, so names are always shown as plain text, never as HTML. Everyone changes only their own name; the admin also the family's. The rules live in `src/lib/family/nameRules.js` and in the database (`clean_name()`, `is_allowed_name()`).
- An expense's driver is one of its car's drivers (`vehicle_drivers`): the person adding it by default, or another driver of the car; the database checks it when an expense is added or its driver or car changes (`driver_not_on_car`).
- An expense can be changed (edited, deleted, photos added) by its author within 24 hours of adding it and by the family admin at any time; the database enforces it (`can_change_expense()`), the app only hides what would be refused. Dismissing a reminder is not a change. A photo is deleted by the family admin, or by the member who added it while they may change the expense (`can_delete_expense_photo()`).
- Wrong data blocks saving, with a message that says why: an odometer lower than the car's previous record or higher than its next one (by date), a future date, a missing total or (for fuel) quantity. Unusual but possible values ask to confirm, e.g. a jump over 2,000 km since the previous record. An odometer reading or a fuel quantity can be marked approximate (shown with ≈); an out-of-order odometer then asks to confirm instead of blocking when either of the two readings is approximate.
- The total paid is the truth. Fuel is entered as total + quantity; the pump price per unit is optional and never compared with them (discounts are almost always applied). The app shows what was really paid per unit (total ÷ quantity).
- Fuel may be paid partly or fully with gas station bonuses (`bonus_minor`, fuel only): the total is then the money paid (may be 0) and the bonuses are stored apart. Totals count money only and show bonuses on their own line; the price per unit counts money + bonuses.
- An expense that cost nothing (e.g. a warranty service) is marked free (`is_free`): 0 money, no bonuses, shown as "Free". Otherwise 0 money is refused (except fuel paid fully with bonuses).

## Photos and privacy

- No cloud AI. Photos are read on the phone only (receipt QR code with jsQR, text with Tesseract.js, self-hosted under `/ocr/`); no outside service ever reads them or their data. Receipt words are data in `src/locales/receipts/`, never code. Read values fill only empty fields, marked "from photo".
- Photos attached to an expense are shrunk on the phone (JPEG, at most 2000 px and 1 MiB) and kept in a private Supabase Storage bucket that only the expense's family can open; at most 20 per expense; removing one deletes it for good.
- Keep storage replaceable: the database stores relative paths only (never links), and `src/lib/photos/photoStorage.js` is the only file that talks to the file storage.
- Location (#56) is read only when the user taps, and stored as latitude/longitude only. The map is Leaflet with OpenStreetMap's free tiles (no account, no key, visible credit, no offline tiles); `src/components/map/MapView.jsx` is the only file that uses the map library. No paid or account-based map service, no address search.

## Secrets and the public repo

- Never commit `.env.local`, service keys, tokens or real data. Only the Supabase URL and publishable key (formerly "anon key") may reach the app.
- Service keys live in Supabase and GitHub secrets.
- Tests, issues, PRs and screenshots use made-up data only (no real plates, names, receipts).

## Docs to update with a change

- `CHANGELOG.md`: add a line under **Unreleased** for every user-visible or tooling change.
- `docs/DECISIONS.md` and the matching rule in `.claude/rules/`: when a tool or convention changes.
- `README.md`: when setup, scripts or deploy steps change.
- `docs/DATABASE.md`: with every migration that changes the database structure (CI checks it).
