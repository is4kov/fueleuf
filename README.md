# FueLeuf

FueLeuf is a shared logbook where a family records every car expense (fuel, repairs, everything else) in one place and sees what each car really costs.

- Multiple cars per family, each with one or more fuel types (petrol, diesel, LPG, CNG, electric).
- Multiple drivers: every record keeps who entered it and which family member was the driver.
- Expenses carry date, amount, category, description and odometer reading.
- Optional photo entry: the receipt QR code and the dashboard odometer are read **on the phone**; photos never leave the device and are never stored.
- Ukrainian UI, UAH, kilometres.

It is a PWA for iPhone and Android, shared by link and installed with "Add to Home Screen". No app stores, and it runs on free tiers only.

> **Public repo.** Never commit secrets, real receipts, real plates or any real family data. Use made-up data in tests, issues and screenshots.

## Stack

React + Vite (plain JavaScript), pure CSS (CSS Modules + custom properties), Supabase (Postgres, auth, RLS), GitHub Pages hosting, GitHub Actions for CI/CD. The full list with reasons is in [docs/DECISIONS.md](docs/DECISIONS.md).

## Local setup

> The app skeleton lands in #2 and local Supabase in #5. Until then this section describes the target setup.

Requirements: Node 22 LTS (see `.nvmrc`), npm, Docker (for local Supabase), [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
git clone https://github.com/is4kov/fueleuf.git
cd fueleuf
npm install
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
| `npm run test:integration` | Integration tests against local Supabase |

Scripts are added in #2 (tooling) and #5 (Supabase); this table is updated as they land.

## Deploy

Merging to `main` deploys the app to GitHub Pages through a GitHub Action (#4). Database migrations in `supabase/migrations/` are applied to the hosted Supabase project by a workflow that uses a GitHub secret. There are no manual deploys.

## Resuming a paused Supabase project

Supabase pauses free projects after about 7 days without activity. A scheduled GitHub Action pings the project every 3 days to prevent that (#3). If it still gets paused:

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and sign in with the FueLeuf account.
2. Open the FueLeuf project and click **Restore project** (or **Resume**).
3. Wait a few minutes until the status is healthy, then reload the app.
4. Check the keep-alive workflow in the repo's **Actions** tab and re-enable it if GitHub disabled it.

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
