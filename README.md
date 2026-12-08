# FueLeuf

[![CI](https://github.com/is4kov/fueleuf/actions/workflows/ci.yml/badge.svg)](https://github.com/is4kov/fueleuf/actions/workflows/ci.yml)

FueLeuf is a shared logbook where a family records every car expense (fuel, repairs, everything else) in one place and sees what each car really costs.

- Multiple cars per family, each with one or more fuel types (petrol, diesel, LPG, CNG, electric).
- Multiple drivers: every record keeps who entered it and which family member was the driver.
- Expenses carry date, amount, category, description and odometer reading.
- Optional photo entry: the receipt QR code and the dashboard odometer are read **on the phone**; photos never leave the device and are never stored.
- Ukrainian and English UI (switchable, built for more languages), UAH, kilometres.

It is a PWA for iPhone and Android, shared by link and installed with "Add to Home Screen". No app stores, and it runs on free tiers only.

> **Public repo.** Never commit secrets, real receipts, real plates or any real family data. Use made-up data in tests, issues and screenshots.

## Stack

React + Vite (plain JavaScript), pure CSS (CSS Modules + custom properties), Supabase (Postgres, auth, RLS), GitHub Pages hosting, GitHub Actions for CI/CD. The full list with reasons is in [docs/DECISIONS.md](docs/DECISIONS.md).

## Local setup

> Local Supabase arrives in #5; until then the app runs without a backend and `.env.local` is not needed.

Requirements: Node 22 LTS, 22.22.2 or newer (see `.nvmrc`; some test tools need it), npm, Docker (for local Supabase), [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
git clone https://github.com/is4kov/fueleuf.git
cd fueleuf
npm install                  # also installs the Git hooks (Husky)
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm run dev
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |
| `npm run format` | Prettier (write); `format:check` only checks |
| `npm test` | Unit and component tests (Vitest + React Testing Library) |
| `npm run test:watch` | Tests in watch mode while you code |
| `npm run test:integration` | Integration tests against local Supabase (added in #5) |

The dev server prints a local URL; the app lives under `/fueleuf/` with hash routes, e.g. `http://localhost:5173/fueleuf/#/`.

## Git hooks

`npm install` sets up a **pre-commit** hook (Husky + lint-staged). On every commit it runs, on staged files only:

- `*.js`, `*.jsx`: `eslint --fix`, `prettier --write`, and `vitest related --run` (only the tests that touch those files)
- `*.css`, `*.json`, `*.html`, `*.yml`: `prettier --write`

It usually takes a few seconds. If it fails, the commit is stopped; fix the problem and commit again. There are no other hooks: the full lint, tests and build run in CI on every push.

- **Skip once:** `git commit --no-verify` (CI still checks everything).
- **Turn off for a shell session:** set `HUSKY=0`.
- **Windows:** hooks run in the Git Bash shell that comes with Git for Windows, from the terminal, VS Code or GitHub Desktop. If a GUI client says `npx: command not found` (common with nvm-windows or fnm), create `~/.config/husky/init.sh` with a line that puts Node on the `PATH`, e.g. `export PATH="/c/Program Files/nodejs:$PATH"`.

## CI

Every push and every PR to `main` runs the `CI` workflow ([.github/workflows/ci.yml](.github/workflows/ci.yml)): `npm ci`, lint, format check, unit tests and build, on the Node version in `.nvmrc`. `CI` is a required check: a PR cannot merge into `main` while it fails. Run the same commands locally before pushing.

Dependabot opens weekly update PRs for npm packages and GitHub Actions ([.github/dependabot.yml](.github/dependabot.yml)), minor and patch grouped. Secret scanning with push protection blocks pushes that contain known secret formats.

## Deploy

Every merge to `main` deploys the app to GitHub Pages: the `Deploy` workflow ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) builds it and publishes `dist/`. It can also be started by hand from the Actions tab (**Deploy → Run workflow**). The live app is at https://is4kov.github.io/fueleuf/.

One-time repo setting: **Settings → Pages → Build and deployment → Source: GitHub Actions**. GitHub creates the `github-pages` environment on the first deploy.

Pages caches files for about 10 minutes, so a new version can take that long to reach phones. An installed app shows "New version available" when it next starts or comes back to the foreground.

Database migrations in `supabase/migrations/` are applied to the hosted Supabase project by a workflow that uses a GitHub secret (#5).

## Resuming a paused Supabase project

Supabase pauses free projects after about 7 days without activity. There is no keep-alive yet; the daily backup planned after the MVP (#18) will keep the project active. If it gets paused:

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and sign in with the FueLeuf account.
2. Open the FueLeuf project and click **Restore project** (or **Resume**).
3. Wait a few minutes until the status is healthy, then reload the app.

Data is kept while the project is paused.

## Docs

- [CLAUDE.md](CLAUDE.md): overview and index of the rules (for humans and Claude)
- [docs/DECISIONS.md](docs/DECISIONS.md): engineering decisions
- [.claude/rules/](.claude/rules/): detailed rules (git workflow, code style, styling, a11y, i18n, testing, migrations)
- [CHANGELOG.md](CHANGELOG.md): what changed
- [.env.example](.env.example): environment variables
- `.editorconfig` and `.gitattributes`: UTF-8, 2 spaces, LF line endings on every OS
- [Pull request template](.github/pull_request_template.md) and [issue templates](.github/ISSUE_TEMPLATE/)

## License

[Apache 2.0](LICENSE)
