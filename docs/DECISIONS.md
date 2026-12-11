# Engineering decisions

Decisions for FueLeuf, agreed with the owner on 7-8 Dec 2026. Picks the owner made are marked ★. When a decision changes, update this file and the matching rule in [.claude/rules/](../.claude/rules/) in the same PR and add a dated note under **Change log** below.

## Product and platform

| Topic | Decision | Why |
| --- | --- | --- |
| Platform | PWA for iPhone and Android, shared as a link, installed via "Add to Home Screen"; no app stores | iOS cannot sideload an app from a link |
| Budget | Free tiers only (hosting, database, auth, recognition) | Family project, zero spend |
| Hosting | GitHub Pages from this repo, deployed by a GitHub Action; `/fueleuf/` base path | No extra account; free because the repo is public |
| Database and auth | Supabase free plan, dedicated account; no Storage | Postgres + auth + RLS in one free service |
| Sign-in | 6-digit email code, sent through a free Gmail SMTP account; no magic links, no passwords. Sign-in and registration are the same screen. The code is in the email subject (readable from the notification), expires after 10 minutes, and can be re-sent once a minute; the code field takes pasted text with spaces and signs in at the sixth digit. The session is kept in localStorage and survives app restarts | An installed iOS PWA has storage separate from Safari, so links from Mail sign in the wrong place |
| Families | One family per person for now, enforced by a unique index on active memberships; the creator is the admin and can hand the role to another member | Keeps the app without a family switcher; several families per person is a backlog item |
| Sign-in abuse | Known risk, no CAPTCHA yet: anyone can ask for codes to any address, which can use up the shared hourly email limit and get the Gmail sender flagged. Limits today: one email per address per minute, the project's hourly email cap, the per-IP request limits. The owner accepted the risk for now; Supabase Auth CAPTCHA with hCaptcha (free; Turnstile is out with Cloudflare) is backlog #29. Per-email lockout after wrong codes is #25 | Sign-in ships first; the CAPTCHA follows as its own change |
| Keep-alive | None for now; the daily DB backup (#18, after the MVP) will keep Supabase active. Until then a paused project is restored by hand | Free projects pause after about 7 days idle; a separate ping workflow is not worth it |
| Photo recognition | On the phone only: fiscal receipt QR → tax service check lookup, Tesseract.js OCR as fallback; odometer via Tesseract or typed; no cloud AI | Privacy: photos never leave the device and are never stored |
| Language | Ukrainian `uk-UA` (default) and English `en-US`, always full language-REGION tags; every string in the locale files; switchable in the app | The architecture supports any number of languages |
| Currency and units | UAH and km only; amounts stored as integer minor units + currency code (`*_minor` / `*Minor` names) | More currencies need no data migration |
| Backups | CSV export in the app for now; after the MVP, a daily encrypted `pg_dump` in a separate private repo (#18), never in this repo | Free plan has no automatic backups; artifacts of a public repo can be downloaded by anyone signed in to GitHub |
| No Cloudflare | Not used | Fewest accounts |
| Expense checks ★ | Wrong data blocks saving (odometer out of order with the car's other records, future date, missing total or fuel quantity, odometer missing on fuel); a jump over 2,000 km asks to confirm. Fuel = total paid + quantity; the pump price is optional and never compared, no mismatch hint; the app shows total ÷ quantity. All 9 categories in a drop-down. Full-tank tick box, off by default | A "save anyway" lets wrong data in; Ukrainian fuel receipts almost always carry a discount, so liters × price never matches the total |
| Expense form pre-fill | The new expense page takes a `draft` of known values in the navigation state; the photo screen (#13) will fill the same form | One form for typed and recognized entries, no feature flag |

## Tooling

| Area | Decision | Why |
| --- | --- | --- |
| Language and runtime | JavaScript (ES2022), Node 22 LTS pinned in `.nvmrc`, npm | TypeScript can come later, file by file |
| Build | Vite | Fast, simple, first-class React and PWA support |
| UI | React (function components, hooks) | Owner's pick |
| Styling ★ | Pure CSS: CSS Modules + design tokens as CSS custom properties; no frameworks | Scoped classes without a library; one place for colours, spacing, dark mode |
| Accessibility ★ | WCAG 2.1 AA: semantic HTML, labelled inputs, keyboard use, 4.5:1 contrast, 44 px touch targets; eslint-plugin-jsx-a11y and axe in tests; manual VoiceOver/TalkBack pass on key flows | Most issues caught automatically, the manual pass covers the rest |
| Routing | React Router 8 with a hash router; resource-style URLs (`/cars/:carId/edit`), no `/my` prefix; layout routes as access guards; lazy-loaded pages; page map in [ROUTES.md](ROUTES.md) | GitHub Pages cannot serve client-side routes otherwise |
| Server data and state | supabase-js + TanStack Query; React context for small app state; no Redux | Caching and retries for free |
| Forms and validation | React Hook Form + Zod | One schema drives form checks and quick validation |
| Dates and money | Display through `Intl` (`NumberFormat`, `DateTimeFormat`) in the current language; date maths with date-fns; `DATE` for dates, UTC for timestamps; money as integer minor units + currency code; the currency sign always comes from the code through `Intl` (`narrowSymbol`, so e.g. `$` in every language) | No rounding errors, no locale bundles, ready for more currencies and languages |
| Translations | i18next + react-i18next; `src/locales/<lng>/<namespace>.json`, lazy-loaded per language and namespace; detection: saved choice, phone language (mapped to a supported locale), then `uk-UA`; ESLint flags hardcoded text in JSX; a test checks every language has the same keys | Quick language switching, small downloads, no missing translations |
| Unit and component tests ★ | Vitest + React Testing Library | Same config as Vite |
| Integration tests ★ | Vitest against local Supabase (Docker, Supabase CLI) for DB, RLS, auth: `npm run test:integration`, config `vitest.integration.config.js`, tests in `tests/integration/`; the `Integration` CI job runs them on every push with only Postgres, auth and the API started; local Docker optional | Tests the real database rules |
| End-to-end tests | Playwright for 2-3 key flows, after the MVP | Optional at first |
| Coverage | 80% on business logic (consumption, validation); no global gate at first | Protects the maths without slowing UI work |
| Lint and format | ESLint 9 (react, hooks, jsx-a11y, i18n) + Prettier (code only; Markdown is left as written); Husky pre-commit runs lint-staged: ESLint fix, Prettier and related tests on staged files | Problems caught before a PR; ESLint 10 once the react and jsx-a11y plugins support it |
| CI ★ | GitHub Actions (`.github/workflows/ci.yml`) on every push and on PRs to `main`: lint, format check, unit tests, build (integration tests join in #5); one job named `CI`, the required check on `main`; Node from `.nvmrc` | Mandatory gate, free for public repos |
| CD | Merge to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`: build, `upload-pages-artifact`, `deploy-pages`; Pages source "GitHub Actions"; deploys queue, never cancel; manual run allowed); a merge that changes `supabase/migrations/` runs `supabase db push` to the hosted project (`.github/workflows/migrate.yml`, secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`; manual run allowed) | No manual deploys |
| Database changes | SQL migrations in `supabase/migrations/`, idempotent where possible, RLS on every table; Supabase CLI pinned as a dev dependency (`npx supabase`, config in `supabase/config.jsonc`); workflows that hold DB secrets install only the CLI binary at the same version (`supabase/setup-cli`), never `npm ci`; see [migrations.md](../.claude/rules/migrations.md) | Reviewable, repeatable schema; same CLI version for everyone and CI |
| Schema drift ★ | `supabase db diff --remote` daily, by hand and after every migrate run (`.github/workflows/drift.yml`); fails when the hosted schema differs from the migrations. A manual dashboard change stays possible but must be saved as a migration and marked applied | Catches hand-made changes before the next migration trips on them |
| Schema in the repo ★ | Migrations are the single source of truth. [DATABASE.md](DATABASE.md) is the overview (ER diagram, access rules, functions), updated in every PR that changes migrations; the `CI` job fails on a PR that changes `supabase/migrations/` without it. The full schema is dumped on demand with `npm run db:schema` into a git-ignored `supabase/schema.sql`; it is not committed | One source of truth, no generated file to keep in sync; the doc keeps the structure readable. Old migrations are squashed after the MVP (#26) |
| Data model | Family is the root; one admin per family; access through `is_family_member`/`is_family_admin` RLS helpers; per-column grants; composite foreign keys keep cars, drivers and fuels inside the family; lookups (`fuel_types`, `expense_categories`) as tables of keys | Members of one family can never read or change another family's data |
| Branches and commits | `feature/`, `bugfix/`, `docs/`, `chore/`, `refactor/`, `test/` + issue key, e.g. `feature/FUE-12-manual-expenses`; squash merge; commit title = PR title | One clean commit per issue on `main` |
| Issues and PRs | Every PR has an issue; PR title `[FUE-XXX] <issue title>`; short description starting with `Closes #XXX` | Traceable work |
| Errors and logging | Error boundary + friendly Ukrainian messages; console logs in development only; no paid monitoring | Sentry free tier can come later |
| Offline and PWA | vite-plugin-pwa (Workbox); offline entry queue in IndexedDB later; "New version available" prompt | Works with weak signal |
| Icons | Lucide, only used icons bundled | Free, consistent, accessible |
| Browser support | iOS Safari 16.4+, Chrome for Android last 2 versions | The two install targets |
| Performance budget | Initial JS under 200 KB gzipped, checked in the `CI` job (`npm run size`); Lighthouse 90+ on performance and accessibility. supabase-js is most of the main chunk; its unused clients (realtime, storage, functions) are the lever if it gets tight | Fast start on older phones |
| Secrets | `.env.local` never committed, `.env.example` in repo; only Supabase URL and publishable key in the app; service keys in Supabase and GitHub secrets; GitHub secret scanning with push protection is on | Public repo stays safe |
| Dependency updates | Dependabot weekly for npm and GitHub Actions, minor and patch grouped, majors one PR each; ESLint majors ignored while it is pinned to 9 | Current packages, little noise |
| Code standards | SOLID, DRY, YAGNI; reuse components and helpers; JSDoc on exported functions, hooks and components; essential values as named constants in `src/constants/`, styling values as CSS custom properties in `src/styles/tokens.css` | Readable, consistent code that is easy to maintain |
| Invite links ★ | Server-made 256-bit token, only its SHA-256 stored; 1-day expiry; one link per person for now. The use limit is data (`invites.max_uses`, default 1; `use_count`; generated `is_used_up`), and joins record `family_members.invite_id`. Links for several people need only a new default or a `create_invite()` parameter plus UI text, no change to the join logic | Owner's choice: one link per person, easy to change later without a feature switch |
| Cars and fuels ★ | Only the admin adds, edits and archives cars; every member reads them. Only the name and at least one fuel are required. A car and its fuels are saved together by `create_vehicle()` / `update_vehicle()` (security invoker, so RLS still decides); a deferred constraint trigger keeps at least one fuel per car even for direct table writes. Fuels are data: `fuel_types` rows with a `unit` (`l`, `m3`, `kwh`), labels in the locale files; a hybrid is petrol + electric. Sold cars are archived, never deleted, and listed in a collapsed "Archived (N)" section | A new fuel (EV, hybrid, hydrogen) needs a migration row and two labels, no code change; a car is never saved without a fuel |
| Folder structure | Feature folders (`src/features/expenses`); shared code grouped by scope: `src/components/<scope>/` (e.g. `language/`) and `src/lib/<scope>/` (e.g. `i18n/`, `routing/`), never flat | Each issue touches one area; shared folders stay navigable as they grow |

## Change log

- 2026-12-08: Initial version (#1).
- 2026-12-08: English added next to Ukrainian with lazy-loaded locales; `Intl` for date display instead of date-fns locales; routing conventions and page map; ESLint pinned to 9; Prettier skips Markdown; locales are full tags `uk-UA` and `en-US` so Ukrainian is never read as "UK"; shared components and lib grouped into scope folders (#2).
- 2026-12-08: CI workflow, Dependabot for npm and GitHub Actions, secret scanning with push protection, Copilot review instructions; keep-alive dropped, DB backups move to a private repo after the MVP (#18) (#3).
- 2026-12-09: Supabase CLI as a pinned dev dependency, `Integration` CI job, migrate workflow on merge to `main`, daily schema drift check; migrations idempotent where possible; local Storage off (#5).
- 2026-12-09: No default privileges in `public` for API roles; every migration grants explicitly (#22).
- 2026-12-10: Core schema (families, members, cars, fuel types, expenses, invites) with RLS; DATABASE.md as the schema overview, required by CI with every migration change; `npm run db:schema` dumps the schema on demand, not committed (#6).
- 2026-12-10: Sign-in details (code in the subject, 10-minute expiry, paste-friendly field), one family per person, route guards; TanStack Query, React Hook Form + Zod and Lucide installed with their first use; Supabase URL and publishable key come from repository variables in the deploy workflow; bundle size budget checked in CI; sign-in abuse risk noted (#7).
- 2026-12-11: Invite links: 1 day, one person per link via a `max_uses` limit kept as data; Android "Open in Chrome" carries the `#` route as `?route=` (#8).
- 2026-12-11: Cars and fuels: admin-only car management, car + fuels saved in one call, fuel units as data, archived cars in a collapsed section, skippable first-car step in onboarding (#9).
- 2026-12-11: Expenses: wrong data blocks (no "save anyway"), 2,000 km jump confirmation, total + quantity for fuel without a mismatch hint, archived cars take no new expenses, form pre-fill through a `draft` (#10).
- 2026-12-11: Expenses tab kept simple: car and period only (last 30 days by default), totals car by car with no total across cars, per category on request, entries open in place (no details page), 10 per page; totals added up in the database (`expense_totals()`); date-fns installed with its first use; deeper stats go to a separate page later (#38) (#11).
