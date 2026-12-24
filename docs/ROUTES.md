# Routes

The page map of FueLeuf, agreed on 8 Dec 2026 (#2). Rules for adding routes are in [.claude/rules/routing.md](../.claude/rules/routing.md). Paths are shown without the hash: `/cars` is `https://<owner>.github.io/fueleuf/#/cars` in the browser.

Access: **public** = anyone; **signed in** = any signed-in user; **no family** = signed in, not in a family yet; **member** = any family member; **admin** = the family admin only.

## Public

| Path | Page | Access | Issue |
| --- | --- | --- | --- |
| `/sign-in` | Email, then 6-digit code | public | #7 |
| `/invite/:token` | Accept a family invite (signs in first if needed; explains used, revoked, expired links and an existing family) | signed in | #8 |
| `/install` | How to add the app to the home screen (iPhone, Android) | public | #4 |

## Onboarding

| Path | Page | Access | Issue |
| --- | --- | --- | --- |
| `/onboarding` | Create a family; the creator becomes admin, then goes on to the first car (`/cars/new`, skippable) and `/family/invite` | no family | #7, #8, #9 |

## App

| Path | Page | Access | Issue |
| --- | --- | --- | --- |
| `/` | Home: add an expense, due reminders (#34), what each active car cost in the last 30 days (opens `/expenses?car=`), the three newest entries, opening in place (#37) | member | #34, #37 |
| `/expenses` | Expenses tab: car (`?car=`, all by default) and period (`?period=`: `last30` (default), `month`, `year`, `all`, `custom` with `?from=` and `?to=`); totals car by car (per year when the period spans years, per category on request) and the entries, 10 at a time, each opening in place with who added and edited it; CSV export action later | member | #11, #15 |
| `/expenses/new` | Add an expense; `?car=<id>` preselects the car; `state.returnTo` is where saving goes (home by default); `state.draft` pre-fills known values; picked photos are read and fill empty fields (#13) | member | #10 |
| `/expenses/:expenseId/edit` | Edit or delete (soft delete); goes back to `state.returnTo` or the expense's car | member | #10 |
| `/insights` | Cost per car (`?car=`) | member | #14 |
| `/cars` | Cars list (archived ones in a collapsed "Archived (N)" section) | member | #9 |
| `/cars/new` | Add a car; also the skippable first-car step of onboarding (`state.fromOnboarding`) | admin | #9 |
| `/cars/:carId` | Due reminders of the car; car details and fuel types; the newest expense of each category (display only) and "Add expense"; fuel consumption (average and last tank per fuel) | member | #9, #10, #11, #34, #102 |
| `/cars/:carId/edit` | Edit or archive a car | admin | #9 |
| `/family` | Members; the admin hands over the admin role (#7) and deactivates members (#8) | member | #7, #8 |
| `/family/invite` | Create, share (share sheet or copy) and revoke single-use invite links | admin | #8 |
| `/settings` | Account (everyone changes their own name), the family's name (the admin changes it) with a link to the family, how early reminders show (the admin changes it), language, sign out | member | #7, #34, #106 |

## Always

| Path | Page | Issue |
| --- | --- | --- |
| `*` | Not found | #2 |
| (error) | Friendly error page for any route that throws or fails to load | #2 |

## Navigation

After saving or deleting, a page can leave a short confirmation for the next one in the navigation state (`state.notice`, one of `NOTICES` in `src/constants/notices.js`); the app layout shows it in a status region.

Bottom tabs on phones: **Home** (`/`) · **Expenses** (`/expenses`) · **Add** (`/expenses/new`) · **Cars** (`/cars`) · **Settings** (`/settings`). Family, insights and invites are reached from those pages.

## Built so far

`/` (#37), `*` and the error page (#2); `/install` (#4); `/sign-in`, `/onboarding`, `/settings` and `/family` (#7); `/invite/:token` and `/family/invite` (#8); `/cars`, `/cars/new`, `/cars/:carId` and `/cars/:carId/edit` (#9); `/expenses/new` and `/expenses/:expenseId/edit` (#10); `/expenses` (#11). Everything else is a plan; the issue that builds a route also updates this file if the route changes.

Tabs built so far: **Home**, **Expenses**, **Add**, **Cars** and **Settings**; each issue adds the tab of the page it builds.
