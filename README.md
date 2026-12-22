# FueLeuf

[![CI](https://github.com/is4kov/fueleuf/actions/workflows/ci.yml/badge.svg)](https://github.com/is4kov/fueleuf/actions/workflows/ci.yml)

FueLeuf is a shared logbook where a family records every car expense (fuel, repairs, everything else) in one place and sees what each car really costs.

- Multiple cars per family, each with one or more fuel types (petrol, diesel, LPG, CNG, electric).
- Multiple drivers: every record keeps who entered it and which family member was the driver.
- Expenses carry date, amount, category, description and odometer reading.
- Photos on any expense (receipts, purchase papers, any document): shrunk on the phone and kept privately for the family. A receipt or dashboard photo fills in the form, read **on the phone** only.
- Ukrainian and English UI (switchable, built for more languages), UAH, kilometres.
- Private: a signed-out visitor sees only the access password screen (family invite links skip it), and a new account needs that password or a working invite link.

It is a PWA for iPhone and Android, shared by link and installed with "Add to Home Screen". No app stores, and it runs on free tiers only.

> **Public repo.** Never commit secrets, real receipts, real plates or any real family data. Use made-up data in tests, issues and screenshots.

## Stack

React + Vite (plain JavaScript), pure CSS (CSS Modules + custom properties), Supabase (Postgres, auth, RLS), GitHub Pages hosting, GitHub Actions for CI/CD. The full list with reasons is in [docs/DECISIONS.md](docs/DECISIONS.md).

## Local setup

Requirements: Node 22 LTS, 22.22.2 or newer (see `.nvmrc`; some test tools need it), npm. Docker is optional: only for running the integration tests locally (CI runs them anyway). The [Supabase CLI](https://supabase.com/docs/guides/cli) is a dev dependency, so `npx supabase ...` works after `npm install` with no separate install.

```bash
git clone https://github.com/is4kov/fueleuf.git
cd fueleuf
npm install                  # also installs the Git hooks (Husky)
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm run dev
```

Local Supabase (optional, needs Docker running):

```bash
npx supabase start            # Postgres, auth, API and Storage in Docker, with every migration applied
npm run test:integration      # integration tests against it
npx supabase db reset         # rebuild the local database from the migrations
npx supabase stop             # stop the containers
```

`npx supabase start` prints the local API URL and publishable key; the integration tests read them by themselves. To run the app against local Supabase, put those two values in `.env.local`. Sign-in emails do not leave your machine: open the local mail inbox at http://127.0.0.1:54324 to read the code.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run size` | After a build: fail if the main JS chunk is over 200 KB gzipped (CI runs it) |
| `npm run licenses:check` | After a build: fail if `dist/third-party-licenses.txt` is missing or lacks a shipped library (CI runs it) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint, then the UI text check: fails on Cyrillic outside `src/locales` (`lint:ui-text` runs the check alone) |
| `npm run format` | Prettier (write); `format:check` only checks |
| `npm test` | Unit and component tests (Vitest + React Testing Library) |
| `npm run test:watch` | Tests in watch mode while you code |
| `npm run test:integration` | Integration tests against local Supabase (`tests/integration/`) |
| `npm run screenshots` | Screenshots of every scenario on both phones in both languages, into `screenshots/output/` (see [Screenshots](#screenshots)) |
| `npm run db:schema` | Dump the full schema of the local database to `supabase/schema.sql` (git-ignored, for reading) |

The dev server prints a local URL; the app lives under `/fueleuf/` with hash routes, e.g. `http://localhost:5173/fueleuf/#/`.

## Git hooks

`npm install` sets up a **pre-commit** hook (Husky + lint-staged). On every commit it runs, on staged files only:

- `*.js`, `*.jsx`: `eslint --fix`, the UI text check, `prettier --write`, and `vitest related --run` (only the tests that touch those files)
- `*.css`, `*.json`, `*.html`, `*.yml`: `prettier --write`
- `*.sql`, `*.html`, `*.yml`: the UI text check

It usually takes a few seconds. If it fails, the commit is stopped; fix the problem and commit again. There are no other hooks: the full lint, tests and build run in CI on every push.

- **Skip once:** `git commit --no-verify` (CI still checks everything).
- **Turn off for a shell session:** set `HUSKY=0`.
- **Windows:** hooks run in the Git Bash shell that comes with Git for Windows, from the terminal, VS Code or GitHub Desktop. If a GUI client says `npx: command not found` (common with nvm-windows or fnm), create `~/.config/husky/init.sh` with a line that puts Node on the `PATH`, e.g. `export PATH="/c/Program Files/nodejs:$PATH"`.

## CI

Every PR starts as a draft and becomes ready for review when the owner approves it (see [git-workflow.md](.claude/rules/git-workflow.md#draft-and-ready)). Quick checks run on every push; the slow ones only on a ready PR. Pushes to a branch without a PR run nothing.

| Check | Draft PR | Ready PR | After merge |
| --- | --- | --- | --- |
| `CI` (required) | every push | every push | on `main` |
| `Integration` (required) | every push | every push | on `main` |
| `Screenshots and accessibility` (only when app code changed) | - | yes, and on every push | - |
| `Migrate`, dry run (only when `supabase/` or its workflows changed) | - | yes, and on every push | - |
| `Deploy`; `Migrate` and `Deploy functions` when their files changed | - | - | yes |
| `Drift check` | - | - | after `Migrate`, and daily |

Dependabot's PRs are never drafts, so all their checks start at once. "Required" is set in the repo's branch rules (Settings → Rules, ruleset `protect main`): a PR cannot merge into `main` without them.

The `CI` workflow ([.github/workflows/ci.yml](.github/workflows/ci.yml)) has two jobs, on the Node version in `.nvmrc`:

- `CI`: `npm ci`, lint, format check, unit tests, build, bundle size budget and licence notices check.
- `Integration`: starts local Supabase in Docker with every migration applied, and runs `npm run test:integration`.
- On a PR, `CI` fails when `supabase/migrations/` changed but `docs/DATABASE.md` did not.
 Run the same commands locally before pushing.

The `Screenshots` workflow shows which screens a PR changes (see [Screenshots](#screenshots)).

Dependabot opens weekly update PRs for npm packages and GitHub Actions ([.github/dependabot.yml](.github/dependabot.yml)), minor and patch grouped. Secret scanning with push protection blocks pushes that contain known secret formats.

## Screenshots

When a PR that changes app code is ready for review, it gets screenshots of what it changes on screen: the `Screenshots` workflow ([.github/workflows/screenshots.yml](.github/workflows/screenshots.yml)) takes them on an iPhone 17 Pro (WebKit, Safari's engine) and a Samsung Galaxy S26 Ultra (Chromium) as installed apps, in Ukrainian and English. The pictures show right in the PR, in one comment updated on every push:

- a changed screen: OLD (the picture on `main`, with the issue and PR that last changed it) next to NEW;
- a screen `main` does not have yet: the new picture, labelled "New page";
- everything else is only counted. When nothing looks different, the comment says so in one line.

Only the phones and languages that changed are shown. They use made-up data only: a fake backend answers every Supabase call, so the real database is never touched.

The JPEGs are kept in the separate public repo [fueleuf-screenshots](https://github.com/is4kov/fueleuf-screenshots):

- `current/` on its `main` branch: the latest picture of every screen, and `index.json`, which says who last changed each one. New pictures are compared with these.
- Branch `pr-<number>` while the PR is open, replaced on every run: its `old/` and `new/` pictures.
- `pr-<number>/` on `main` once the PR is merged: the same two folders, kept for good, so the comment keeps working. The new pictures also move into `current/`. (`pr-84/` to `pr-91/` are from before and hold every picture taken.)

A PR closed without merging has its pictures deleted and changes nothing in `current/`. Dependabot's PRs are not shown in the PR (their runs get no Actions secrets); their pictures are only in the run's files for 14 days.

Each screen is also checked for accessibility on both phones (axe with colour contrast and target size, touch targets under 44 px, keyboard and focus, and the screen reader view compared with `main`), with the results at the top of the same comment; a serious problem fails the run. The screen reader views of merged PRs are kept in `aria/` on the archive's `main`. Details in [.claude/rules/a11y.md](.claude/rules/a11y.md).

Setup (once): a fine-grained personal access token with **Contents: Read and write** on `fueleuf-screenshots` only, saved in this repo as the Actions secret `SCREENSHOTS_ARCHIVE_TOKEN`. When it is missing or expired, the run fails with a message that says so; make a new token and replace the secret. It is not a required check, and should not become one as it is: it does not run on every PR, and GitHub would wait forever for a required check that never starts. **Actions → Screenshots → Run workflow** takes every scenario by hand.

When to trust the pictures, and how to renew them:

- **Merged while the pictures are still being taken:** the run finishes first, then its pictures are kept.
- **Another PR merged meanwhile:** update the branch from `main` before relying on its pictures. Pictures taken before that merge don't show it, and on merge they would replace the newer ones. Re-running an old run compares old code with today's `current/`, so push or update the branch instead.
- **A Dependabot merge that touches what the app shows** (`@playwright/test`, `react`, `leaflet`, `lucide-react`...) does not reach `current/`, because its runs get no secrets. The same goes for new fonts on GitHub's machines. After such a merge, or when a PR shows changes it did not make, run the workflow by hand on `main` with **replace the pictures in the archive** ticked: it renews `current/` and keeps who last changed each screen. Don't merge while it runs: it then stops without replacing anything.
- If a later push takes back every change to the app, the outdated pictures are removed. Only when the PR no longer touches any file the workflow watches does it not start, and the old comment stays.

- The app runs against a fake backend inside the test (`tests/screenshots/support/fakeSupabase.js`) with made-up data (`tests/screenshots/support/fixtures.js`): no Supabase project, account or secret. The clock is frozen at 15 June 2026 and map tiles are plain grey.
- The same code always gives the same picture: each one is taken only when nothing is loading any more, and again until two in a row are identical. What still differs from `main` is taken a second time before it counts as changed (`scripts/screenshotChanges.js`).
- Each scenario in [tests/screenshots/scenarios.js](tests/screenshots/scenarios.js) is a page plus a state (an error, a pop-up, the result of a tap) and lists the code it shows. A PR runs only the scenarios covering its changed files, or all of them when it changes shared code, translations or the screenshot setup (`scripts/pick-screenshots.js`).
- A new page, state, error or pop-up adds its scenario in the same PR.
- Run locally: `npx playwright install webkit chromium` once, then `npm run screenshots` (pictures in `screenshots/output/`, git-ignored). `SCREENSHOT_SCENARIOS=home,cars npm run screenshots` takes only those; `--project 'galaxy*'` only one phone. Without Playwright's browsers, `SCREENSHOTS_CHROME_CHANNEL=chrome` uses an installed Google Chrome for the Samsung.
- A browser engine on a computer is not a phone: fonts, the notch and the system bars differ. "Tested on a phone" still means a real phone.

## Deploy

Every merge to `main` deploys the app to GitHub Pages: the `Deploy` workflow ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) builds it and publishes `dist/`. It can also be started by hand from the Actions tab (**Deploy → Run workflow**). The live app is at https://is4kov.github.io/fueleuf/.

One-time repo settings:

- **Settings → Pages → Build and deployment → Source: GitHub Actions**. GitHub creates the `github-pages` environment on the first deploy.
- **Settings → Secrets and variables → Actions → Variables → New repository variable**, twice. They are public values (they ship in the app), so they are variables, not secrets. The build fails without them.

  | Variable | Value |
  | --- | --- |
  | `VITE_SUPABASE_URL` | Supabase → **Project Settings → Data API → Project URL** (`https://<ref>.supabase.co`) |
  | `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → **Project Settings → API Keys → Publishable key** (`sb_publishable_...`) |

Pages caches files for about 10 minutes, so a new version can take that long to reach phones. An installed app shows "New version available" when it next starts or comes back to the foreground.

## Database migrations

Schema changes are SQL files in `supabase/migrations/` (rules in [.claude/rules/migrations.md](.claude/rules/migrations.md)).

- **Migrate** ([.github/workflows/migrate.yml](.github/workflows/migrate.yml)): every merge to `main` that changes a migration runs `supabase db push`, which applies the new ones to the hosted project. It can also be started by hand (**Actions → Migrate → Run workflow**); only a run on `main` applies anything. On a PR that changes `supabase/`, or a manual run on another branch, it only does a dry run (`db push --dry-run`): it checks the secrets and lists the migrations the merge would apply.
- **Drift check** ([.github/workflows/drift.yml](.github/workflows/drift.yml)): daily at 04:00 UTC, by hand, and after every migrate run. It fails when the hosted schema differs from the migrations, e.g. after a change made in the dashboard. How to fix it: [migrations.md → Fixing drift](.claude/rules/migrations.md#fixing-drift).

One-time setup, **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Where to get it |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Supabase → account menu → **Access Tokens** → **Generate new token** |
| `SUPABASE_DB_PASSWORD` | The database password set when the project was created; if lost, **Project Settings → Database → Reset database password** |
| `SUPABASE_PROJECT_REF` | The id in the project URL: `https://supabase.com/dashboard/project/<ref>` |

GitHub turns off scheduled workflows in a public repo after 60 days without commits; re-enable the drift check from the Actions tab if that happens.

## Sign-in setup (hosted Supabase)

People sign in with a 6-digit code sent by email; there are no sign-in passwords and no links. Signed out, the app first asks for the access password (not from an invite link), and the server also requires it, or a working invite link, to create a new account (see [Access password](#access-password)). Emails go out through a free Gmail account. These settings live in the Supabase dashboard (the migrate workflow only changes the database); the same values for local Supabase are in `supabase/config.jsonc`. One-time setup:

1. **Gmail app password.** In the Gmail account that sends the codes: **Google Account → Security → 2-Step Verification** (turn on), then **Google Account → Security → App passwords** → create one named "FueLeuf". Copy the 16-character password.
2. **SMTP.** Supabase → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP**:
   - Sender email: the Gmail address; sender name: `FueLeuf`
   - Host `smtp.gmail.com`, port `587`, username: the Gmail address, password: the app password
3. **Email templates.** Supabase → **Authentication → Emails → Templates**. For both **Confirm sign up** and **Magic Link**:
   - Subject: `{{ .Token }} — ваш код для входу у FueLeuf`
   - Body: paste [supabase/templates/sign-in-code.html](supabase/templates/sign-in-code.html)
4. **Code settings.** Supabase → **Authentication → Sign In / Providers → Email**: keep **Enable email provider** and **Confirm email** on; **Email OTP length** `6`; **Email OTP expiration** `600` seconds (10 minutes).
5. **Rate limits.** Supabase → **Authentication → Rate Limits**: **Emails sent per hour** about `30` (Gmail allows about 500 a day).
6. **URL.** Supabase → **Authentication → URL Configuration → Site URL**: `https://is4kov.github.io/fueleuf/`.
7. **Sign-up check.** Supabase → **Authentication → Auth Hooks** → **Add hook** → **Before User Created**: hook type **Postgres**, schema `public`, function `before_user_created_hook` → **Create hook** (it must show as enabled). Then set the access password (next section). Until a password is set, only invite links let new people in. **The gate depends on this hook:** while it is off (not yet turned on, switched off, or lost after a project restore), the password screen is only a door in the app: anyone who calls the sign-in API directly can create an account, and nothing shows it. Check after setup and after any restore that **Before User Created** shows as enabled on that page.

Check: open the app, enter your email, and the code should arrive within a minute with the code in the subject line.

### Access password

FueLeuf is private. A signed-out visitor sees only the access password screen; the email and code steps come after the right password (a family invite link skips the screen). The server checks it twice: `check_access_password()` for the screen (after 10 wrong tries from one address within 15 minutes, that address waits), and the sign-up check, which creates a new account only with the right password or a working invite link. For an existing member on a new phone the screen is in the app only; signing in once keeps them signed in. The database keeps only a scrambled (bcrypt) copy; the password is never in the repo or the app's code.

- **Set or change it:** Supabase → **SQL Editor** → run `select public.set_access_password('<new password>');` (at least 12 characters, no spaces at the ends; a long random one is best, since it can be guessed only through the sign-in form). Changing it locks nobody out; only new people need the new one.
- **If the call fails** (too short, or spaces at the ends), pick a different password: the failed one is now in the database logs.
- **Clean up:** the SQL editor keeps what it ran. Run it in a new, unsaved query tab and close the tab without saving; if it was saved as a snippet, delete the snippet.
- **Give it** to the people you choose, outside the app (e.g. in a messenger).
- **Local Supabase:** no password is set after `npx supabase start`. To create a new account locally, set one with `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "select public.set_access_password('<password>');"`.

## Push notifications

When someone adds an expense, the car's other drivers get a push notification on every phone where they turned notifications on (home screen card or **Settings → Notifications**). On iPhone this works only in the app added to the Home Screen (iOS 16.4+). The `notify` Edge Function ([supabase/functions/notify](supabase/functions/notify)) sends them; the **Deploy functions** workflow ([.github/workflows/functions.yml](.github/workflows/functions.yml)) deploys it on every merge to `main` that changes it or the texts it uses, or by hand (**Actions → Deploy functions → Run workflow**). Apple's and Google's push services are free and need no account.

One-time setup:

1. **Push keys (VAPID).** A key pair that proves to the push services that messages come from FueLeuf. On your computer run `npx web-push generate-vapid-keys` and keep the window open.
2. **Public key → GitHub.** **Settings → Secrets and variables → Actions → Variables → New repository variable**: `VITE_VAPID_PUBLIC_KEY` = the **Public Key**. It ships in the app, so it is a variable. Without it the app offers no notifications.
3. **Keys → Supabase.** Supabase → **Edge Functions → Secrets** → add three secrets: `VAPID_PUBLIC_KEY` (the Public Key), `VAPID_PRIVATE_KEY` (the Private Key) and `VAPID_SUBJECT` (`mailto:` plus an email the push services may write to about problems). The private key goes nowhere else: not in the repo, not in a chat.
4. **Token permission.** The `SUPABASE_ACCESS_TOKEN` repo secret must be allowed to deploy functions. Supabase → account menu → **Access Tokens**: give the token the **Edge Functions** write permission, or generate a new one with the permissions it has now plus that one and replace the secret.
5. **Deploy.** After the merge, check that **Actions → Deploy functions** is green (re-run it after steps 3-4 if it ran earlier), and that **Actions → Deploy** ran after step 2 (re-run it otherwise, so the app gets the public key).

Check: two people who drive the same car turn notifications on; one adds an expense, the other gets "<car>: new expense" within seconds, and a tap opens that car's expenses.

Changing the keys later makes every phone's subscription stop working: people turn notifications off and on again in Settings.

**Local:** put test keys in `supabase/functions/.env` (git-ignored) with the same three names, then run `npx supabase functions serve`; push services need a real phone and the deployed app.

## Resuming a paused Supabase project

Supabase pauses free projects after about 7 days without activity. The daily backup (below) connects to it every day, which should keep it active, though Supabase does not promise it. If it gets paused:

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and sign in with the FueLeuf account.
2. Open the FueLeuf project and click **Restore project** (or **Resume**).
3. Wait a few minutes until the status is healthy, then reload the app.

Data is kept while the project is paused.

## Backups

A daily workflow in the private repo [fueleuf-backups](https://github.com/is4kov/fueleuf-backups) keeps encrypted copies of the database (90 days) and the photos (60 days after a photo is removed), and fails when a Supabase free limit is 80% full. Its README has the setup and the restore steps. Resetting the database password means updating the secrets in both repos.

## Docs

- [CLAUDE.md](CLAUDE.md): overview and index of the rules (for humans and Claude)
- [docs/DECISIONS.md](docs/DECISIONS.md): engineering decisions
- [docs/DATABASE.md](docs/DATABASE.md): database schema overview (tables, relations, access rules); `npm run db:schema` dumps the exact schema locally
- [.claude/rules/](.claude/rules/): detailed rules (git workflow, code style, styling, a11y, i18n, testing, migrations)
- [CHANGELOG.md](CHANGELOG.md): what changed
- [.env.example](.env.example): environment variables
- `.editorconfig` and `.gitattributes`: UTF-8, 2 spaces, LF line endings on every OS
- [Pull request template](.github/pull_request_template.md) and [issue templates](.github/ISSUE_TEMPLATE/)

## License

[Apache 2.0](LICENSE)
