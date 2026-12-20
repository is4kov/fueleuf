# Changelog

All notable changes to FueLeuf are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Add a line under **Unreleased** in every PR that changes something user-visible or in tooling.

## [Unreleased]

### Fixed

- Android: "Open in Chrome" from a messenger's in-app browser keeps the page (e.g. an invite link or `/install`) instead of opening home (#8).
- Default database privileges in `public` are the same on the hosted project and in the migrations, so the drift check passes; API roles no longer get TRUNCATE on new tables (#22).

### Changed

- PR review process: an independent fresh Claude session reviews each PR with high/medium/low findings, the author fixes or explains each and replies on GitHub, and anything above low gets a re-review before the PR is ready to merge (#71).
- No UI text outside the locale files, tests included: tests find and check text through translation keys (`tt()`) and the app formatters, fixtures use neutral values, and the install description of the app comes from the locale files. `npm run lint` (so CI) fails on Cyrillic outside `src/locales` and on literal wording in tests (#50).
- Money is named in minor units of any currency (`amount_minor`, `bonus_minor`, `price_per_unit_minor`; `*Minor` in code), and the currency sign in field labels comes from the currency code. English amounts now show the currency symbol instead of its code (#45).

### Added

- Screenshots on PRs: a PR that changes app code gets full-page pictures of the screens it touches, on an iPhone 17 Pro (Safari's engine) and a Samsung Galaxy S26 Ultra (Chrome's engine), in Ukrainian and English, with their errors and pop-ups. The new `Screenshots` workflow runs them against made-up data (no account or secret) and attaches them as a zip for 14 days; `npm run screenshots` takes them locally (#83).
- Third-party licence notices: the published app carries `third-party-licenses.txt` with the licence of every library it ships (React, Leaflet, Supabase, Tesseract.js and the rest); CI fails if it is missing or incomplete (#81).
- Location of an expense (optional): "Use my location" takes the phone's location (only on tap; the phone asks permission the first time), or "Pick on map" opens an OpenStreetMap map with a fixed pin to move under. The details of an entry offer "Show on map" and "Open in Maps" (the phone's own maps app). Stored as latitude and longitude, visible to the family only. The map (Leaflet) loads only when it opens (#56).
- Push notifications: when someone adds an expense, the car's other drivers get a notification ("<car>: new expense", who added it, the category and the amount, in each phone's app language); a tap opens that car's expenses. Each phone is asked once on the home screen (Turn on / Not now); **Settings → Notifications** turns them on or off for this device and explains when they cannot work (iPhone outside the Home Screen app, notifications blocked in the phone settings, browser without support). Signing out turns them off on that phone. Sent by a Supabase Edge Function, deployed by the new **Deploy functions** workflow (#55).
- Assign an expense to a driver: an expense is yours unless you tick "Someone else's expense", which offers the car's other drivers. Someone who does not drive the car picks one of its drivers. The database refuses a driver who does not drive the car when an expense is added or its driver or car changes; older entries keep their driver (#57).
- Who can change an expense: the person who added an entry can edit or delete it for 24 hours after adding it; the family admin can change any entry at any time. The database refuses anything else, the Expenses list shows Edit only when it is allowed, and a refused change says to ask the family admin. Adding a photo follows the same rule; dismissing a service reminder stays open to every member (#39).
- Service reminders: any expense except fuel can carry "Remind me" after a number of months, km or both. Due reminders show on the home screen and the car page, and are marked "Overdue" once past; the next entry of the same car and category clears them (the new expense form says so), and any member can dismiss one for the family. The admin picks in Settings how early they show: 2 days, 7 days, 2 weeks or 1 month before the date, and 50, 100, 250 or 500 km before the mileage (#34).
- Car drivers: the admin ticks which family members drive each car on the new and edit car pages (everyone by default, at least one). Every current member drives every current active car; a member who joins drives every active car; a removed member stops being a driver, and their expenses stay as they are (#65).
- Password screen first: a signed-out visitor sees only the access password; the email and code steps come after the right one. Family invite links skip it. After 10 wrong tries from one address within 15 minutes, that address has to wait (#63).
- Private app: a new account needs the access password from the owner. When an email has no account yet, the sign-in page asks for it once; people coming from a family invite link and existing members are never asked. The password is checked on the server and never kept in the app's code; the owner sets or changes it in the Supabase SQL editor. This replaces the planned CAPTCHA (#29).
- Reading photos on the new expense page: a fuel receipt photo fills in the date, total, quantity, price per unit and fuel, and a dashboard photo fills in the odometer when exactly one reading fits the car's history. Each filled field is marked "from photo" until it is changed; values the user typed are never replaced, and saving is the confirmation. Photos are read on the phone only (receipt QR code for the date and total, then text reading); the text reader (about 6 MB) is downloaded from the app's own site the first time a photo is read (#13).
- Photos on expenses: an "Add photos" button on the new and edit expense pages takes photos with the camera or picks them from the gallery or files, several at once, up to 20 per expense. The phone shrinks each one (about 200 KB) before upload; if an upload fails, the expense stays saved and the photos can be tried again. The Expenses list marks entries with photos and shows them when an entry is opened; a tap opens a photo full size. Removing a stored photo asks first and deletes it for good. Only the family can see the photos (#58).
- Supabase Storage with one private bucket for expense photos and the `expense_photos` table; local Supabase and the `Integration` CI job run Storage (#58).
- New expense category "Tires & wheels" (tires, wheels, seasonal changes and storage), right after maintenance (#48).
- Free expenses: a "Free" tick box on any expense (e.g. a warranty service) saves it with 0 money; the history and the car page show "Free", and totals count the entry without adding to the sum. 0 money without it asks to tick "Free" (or bonuses, on fuel) (#47).
- Approximate values: "Approximately" tick boxes under the odometer and the liters mark rough numbers, shown with ≈ in the history and on the car page (the price per liter too, when the liters are rough). An odometer out of order with another entry asks to confirm instead of blocking when either reading is approximate (#43).
- Fuel paid with gas station bonuses: a "paid with bonuses" tick box on fuel entries records how much the bonuses covered, and the money paid may then be 0. History shows the bonuses under the amount and in the details; the price per liter counts money plus bonuses; each car's total is money paid, with bonuses on a separate line (#36).
- Expenses tab: pick a car (or all cars) and a period (last 30 days by default, this month, this year, all time or your own dates, kept in the page link); see what each car cost, with no total across cars, per year when the period spans years and per category on request; archived cars count and are marked. The entries come newest first, 10 at a time; tapping one opens every detail, who added it and who last edited it, and Edit. The car page's latest entries are now display only (#11).
- `expense_totals()` database function for the sums per car, year and category; date-fns added for date maths (#11).
- Expenses: any member adds, edits and deletes an expense (fuel, maintenance, repair, parts, wash, parking, insurance, taxes, other) for any active car, with date, total, odometer, driver and a note; fuel entries take the fuel of the car, quantity, an optional pump price and a full-tank tick, and show the price really paid per liter. Numbers take a comma or a dot. An odometer out of order with the car's other entries is refused, a jump over 2,000 km asks to confirm, and archived cars take no new entries. New Add tab; each car page shows the newest entry of each category (#10).
- Cars: the admin adds and edits the family's cars (name, make, model, year, plate, starting odometer) with one or more fuels (petrol, diesel, LPG, CNG, electric), so a bi-fuel petrol + LPG car is one car; sold cars are archived with their history and kept in a collapsed "Archived" section; every member sees the cars in the new Cars tab. Onboarding gets a skippable "first car" step before the invite step (#9).
- Invite by link: the admin creates a single-use link that works for 1 day, sends it through the phone's share sheet (or copies it) and can revoke it; the invited person signs in, enters their name and joins the family. Onboarding goes on to the invite step after the family is created (#8).
- The admin removes (deactivates) members on the Family page; their records stay, and a new invite brings them back on their old member row (#8).
- Sign-in and registration with a 6-digit code sent by email; the session survives app restarts; sign out in Settings (#7).
- Onboarding: the first person creates the family and becomes its admin; the admin can hand the role to another member on the Family page (#7).
- CI fails when the main JS chunk is over the 200 KB gzipped budget (#7).
- Signed-in app layout with bottom tabs, Settings page (account, family, language) and access guards on every route (#7).
- Database schema for families, members, cars and their fuels, expenses and invites, with access rules so a family only sees its own data; overview in docs/DATABASE.md (#6).
- CI fails when a PR changes migrations without updating docs/DATABASE.md; `npm run db:schema` dumps the full local schema to a git-ignored `supabase/schema.sql` (#6).
- Repo ground rules and docs: README, CLAUDE.md, rules in .claude/rules/, docs/DECISIONS.md, CHANGELOG, .env.example, .editorconfig, .gitattributes, PR and issue templates (#1).
- App skeleton: Vite + React, ESLint + Prettier, Husky pre-commit with lint-staged, Vitest + React Testing Library + axe (#2).
- Ukrainian (`uk-UA`) and English (`en-US`) UI with lazy-loaded translations and a language picker (#2).
- Default light and dark theme from design tokens (#2).
- Hash routing with 404 and error pages; routing rules and the page map in docs/ROUTES.md (#2).
- Installable PWA: manifest, icons and a "new version available" prompt (#2).
- CI on every push and PR (lint, format check, tests, build) as a required check on `main`; weekly Dependabot updates; Copilot review instructions (#3).
- Every merge to `main` deploys the app to GitHub Pages (#4).
- iPhone: content stays clear of the notch and home bar; the app looks for a new version each time it comes back to the foreground (#4).
- Install guide at `/install` with Add to Home Screen steps for iPhone and Android, linked from the home page (#4).
- Banner in messenger in-app browsers (Telegram, Viber, Instagram...) asking to open the app in Safari or Chrome, with a copy-link fallback (#4).
- Supabase CLI and `supabase/` project config; first migration (`health_check()`); integration tests against local Supabase in CI; migrations applied to the hosted project on merge to `main`; daily schema drift check (#5).
