# Database

The structure of the FueLeuf database: tables, relations, access rules and helper functions. Data itself is out of scope.

- **Source of truth:** the migrations in [`supabase/migrations/`](../supabase/migrations/).
- **This file:** the overview for people. Every PR that changes the migrations updates it; CI fails otherwise (see [migrations.md](../.claude/rules/migrations.md)).
- **Exact schema:** run `npm run db:schema` with local Supabase running. It writes `supabase/schema.sql`, which is git-ignored and only for reading.

## Relations

```mermaid
erDiagram
  families ||--o{ family_members : has
  families ||--o{ vehicles : owns
  families ||--o{ invites : issues
  families ||--o{ expenses : records
  vehicles ||--o{ vehicle_fuel_types : takes
  fuel_types ||--o{ vehicle_fuel_types : "is one of"
  vehicles ||--o{ vehicle_drivers : "driven by"
  family_members ||--o{ vehicle_drivers : drives
  vehicles ||--o{ expenses : "costs of"
  vehicle_fuel_types ||--o{ expenses : "fuel of"
  expense_categories ||--o{ expenses : groups
  family_members ||--o{ expenses : "driver of"
  expenses ||--o{ expense_photos : "has photos"
  auth_users ||--o{ family_members : "signs in as"
  invites |o--o{ family_members : "joined with"
  auth_users ||--o{ push_subscriptions : "gets pushes on"
```

`auth_users` is Supabase's `auth.users`. `sent_notifications` points to records of several tables by id only (no foreign key) and is left out of the diagram. Audit columns (`created_by`, `updated_by`, `deleted_by`) also point to it and are left out of the diagram.

## Tables

All tables live in `public` and have RLS on. Ids are `uuid` (`gen_random_uuid()`), so the phone can create them offline.

| Table | Holds | Key columns | Notes |
| --- | --- | --- | --- |
| `families` | A family, the owner of everything else | `name`, `reminder_lead_days`, `reminder_lead_km` | `name` follows the [name rules](#names). Created only by `create_family()`, which makes the caller its admin. One active family per person for now. The two `reminder_lead_*` columns say how early reminders show (see [Reminders](#reminders)) |
| `family_members` | People in a family | `family_id`, `user_id`, `display_name`, `role` (`admin`/`member`), `is_active`, `invite_id` | Exactly one admin per family; at most one active membership per person (index `family_members_one_active_family_idx`, for every writer); the admin is always active and always has a user (deleting the admin's auth user fails until the role is handed over). Deactivated, never deleted. Added by `create_family()` (the admin) and `accept_invite()` (members; a former member comes back on their old row). `invite_id` is the link the member (last) joined with. The role changes only through `transfer_family_admin()`. `display_name` follows the [name rules](#names) |
| `vehicles` | A family's cars | `family_id`, `name`, `make`, `model`, `year`, `plate`, `initial_odometer_km`, `is_archived` | Always has at least one fuel: checked at commit by the constraint triggers `vehicles_need_fuel` and `vehicle_fuel_types_keep_one`, however the rows are written. The app saves a car with its fuels through `create_vehicle()` / `update_vehicle()`. Archived when sold, never deleted |
| `fuel_types` | Fuel keys: `petrol`, `diesel`, `lpg`, `cng`, `electric` | `key`, `unit`, `sort_order` | Read-only lookup; `unit` is what the fuel is bought in (`l`, `m3`, `kwh`); labels of keys and units in the locale files. A new fuel is one row in a migration plus its labels |
| `vehicle_fuel_types` | Fuels a car takes (a bi-fuel car has two rows) | `vehicle_id`, `fuel_type`, `family_id` | `family_id` copied from the car for RLS |
| `vehicle_drivers` | Members who drive a car (#65) | `vehicle_id`, `member_id`, `family_id` | See [Car drivers](#car-drivers). Deleted for good when unticked |
| `expense_categories` | Category keys: `fuel`, `maintenance`, `tires_wheels`, `repair`, `parts`, `wash`, `parking`, `insurance`, `tax`, `other` | `key`, `sort_order` | Read-only lookup; labels in the locale files |
| `expenses` | Every cost of a car | `family_id`, `vehicle_id`, `category_key`, `expense_date`, `amount_minor`, `bonus_minor`, `is_free`, `currency`, `odometer_km`, `odometer_is_approx`, `fuel_type`, `quantity`, `quantity_is_approx`, `price_per_unit_minor`, `is_full_tank`, `description`, `driver_member_id`, `remind_after_months`, `remind_after_km`, `reminder_dismissed_at`, `latitude`, `longitude`, `deleted_at` | See below |
| `expense_photos` | Photos attached to an expense (receipts, purchase papers, any paper document) | `family_id`, `expense_id`, `storage_path`, `size_bytes`, `width`, `height` | See [Expense photos](#expense-photos). Deleted for good, never soft-deleted |
| `invites` | Invite links | `family_id`, `token_hash`, `expires_at`, `revoked_at`, `max_uses`, `use_count`, `is_used_up` | SHA-256 of the token only; created only by `create_invite()`; at most 1 day; works for `max_uses` people (default 1: one link per person), `accept_invite()` counts uses; `is_used_up` is generated |
| `push_subscriptions` | Phones that get push notifications (#55) | `user_id`, `endpoint`, `p256dh`, `auth_secret`, `language` | See [Push notifications](#push-notifications). One row per push address; deleted for good |
| `sent_notifications` | Notifications already sent (#55) | `kind`, `subject_id`, `sent_at` | See [Push notifications](#push-notifications). Service role only |
| `access_password` | The access password new accounts need (#29) | `password_hash` (bcrypt), `updated_at` | One row at most; set or changed only by `set_access_password()`. No grants to any API role, `service_role` included: nobody reads it through the API |
| `access_password_attempts` | Wrong tries at the password screen of the last 15 minutes (#63) | `ip`, `attempted_at` | Written and pruned only by `check_access_password()`. No API grants; `service_role` may read and delete (test setup, lifting a limit by hand) |

Every table except the lookups, `vehicle_fuel_types`, `vehicle_drivers`, `push_subscriptions` and `sent_notifications` has `created_at`, `created_by`, `updated_at`, `updated_by`, filled by the `set_audit_columns` trigger. `vehicle_fuel_types` and `vehicle_drivers` have `created_at` and `created_by` from column defaults.

### Names

- Rules for `families.name` and `family_members.display_name` (#106), for every writer. The app checks the same ones first (`src/lib/family/nameRules.js`); change both together.
- Before saving, the trigger `clean_name` on both tables runs `clean_name()`: invisible characters are removed (except the ones inside an emoji), repeated spaces become one, the ends are trimmed.
- Then the checks: a family name has at most 20 characters (`families_name_length`), a member's name at most 16 (`family_members_display_name_length`); both have an emoji, or a letter or digit and at least 2 characters (`families_name_allowed`, `family_members_display_name_allowed`, through `is_allowed_name()`). A bad name fails with `23514`.
- Length: for the longest length the app counts a simple emoji as 2 characters and a combined one (a flag, a family) as more; Postgres counts a simple one as 1, so it never refuses as too long what the app let through. The shortest length is counted the same way on both sides.
- Symbols and emoji are allowed, so a name can look like code: whoever shows it treats it as plain text.

### Car drivers

- A row says that a member drives a car: the expense form (#57) offers them as the driver, and notifications (#55) go to them. It is a setting, not history: unticking deletes the row for good, and past expenses keep their `driver_member_id` whatever the links say.
- `(family_id, vehicle_id)` → `vehicles (family_id, id)` and `(family_id, member_id)` → `family_members (family_id, id)` keep car and member in one family.
- Kept up to date by triggers, whoever writes:
  - A new active car, or an archived car brought back with no active driver, gets every active member (trigger `vehicles_add_drivers`). `create_vehicle()` with a driver list then narrows it.
  - A member who joins, or comes back through a new invite, drives every active car; a removed (deactivated) member loses all their links, and an active car left without a driver then gets every active member (trigger `family_members_sync_vehicle_drivers`). #66 will let the admin pick the cars on the invite.
  - No driver can be linked to an archived car through the API (insert policy).
  - An active car keeps at least one active driver when the admin unticks people: checked at commit, `22023` with hint `vehicle_without_driver` (constraint trigger `vehicle_drivers_keep_one`). Archived cars may have none.
- The first migration made every active member a driver of every active car; archived cars got none.

### Expenses

- `created_by` is who typed the entry in. `driver_member_id` is the member responsible for it. There is no "paid by".
- `amount_minor` is the money paid in minor units of `currency` and is the truth (0 only for a free entry or a fill-up paid fully with bonuses). `currency` accepts only `UAH` for now; another currency needs a migration that widens the check. `price_per_unit_minor × quantity` may differ slightly.
- `is_free` (default false) marks an expense that cost nothing, such as a free warranty service: any category, `amount_minor` 0 and no bonuses (check `expenses_free_has_no_payment`). Otherwise something is paid: money above 0 or bonuses above 0 (check `expenses_paid_positive`). Free entries count in the number of entries and add nothing to the totals.
- `bonus_minor` is the value of gas station bonuses spent on a fill-up, in minor units of `currency`; null when none. Fuel entries only (check `expenses_bonus_fuel_only`), above 0 when set (`expenses_bonus_minor_positive`). It is not part of `amount_minor`: money paid + bonuses = value of the fuel. Money paid may be 0 only when bonuses paid for it all or the entry is free (checks `expenses_amount_minor_non_negative`, `expenses_paid_positive`). Bonuses earned are not tracked.
- `odometer_is_approx` and `quantity_is_approx` (default false) mark a rough odometer reading or fuel amount, shown with "≈". Only a value that is there can be rough (checks `expenses_odometer_approx_needs_value`, `expenses_quantity_approx_needs_value`). The app's odometer order check asks to confirm instead of blocking when the reading or the neighbouring one is rough.
- `quantity` is in the unit of the fuel: liters (petrol, diesel, lpg), m³ (cng) or kWh (electric). `price_per_unit_minor` is per that unit.
- Fuel fields (`fuel_type`, `quantity`, `price_per_unit_minor`, `is_full_tank`) are set only for the `fuel` category, and `fuel_type` is required there (check `expenses_fuel_fields`).
- Composite foreign keys keep an expense inside one family:
  - `(family_id, vehicle_id)` → `vehicles (family_id, id)`
  - `(family_id, driver_member_id)` → `family_members (family_id, id)`
  - `(vehicle_id, fuel_type)` → `vehicle_fuel_types`, so the fuel is one the car takes.
- A fuel expense needs the odometer (check `expenses_fuel_needs_odometer`). No expense is dated after today in Kyiv: insert or a date change fails with `22023`, hint `expense_date_in_future` (trigger `expenses_date_not_future`).
- An archived car takes no new expenses: adding one, or moving an expense onto it, fails with `22023`, hint `vehicle_archived` (trigger `expenses_need_active_vehicle`). Its existing expenses can still be edited, deleted and restored.
- An expense's driver (`driver_member_id`) drives its car (#57): adding an expense, or changing its driver or its car, fails with `22023`, hint `driver_not_on_car`, when the driver is not in the car's `vehicle_drivers` (trigger `expenses_driver_on_car`; scripts too). An older entry whose driver no longer drives the car, or left the family, can still be edited, deleted and restored while neither changes.
- `latitude` and `longitude` (#56) are where the expense happened, in degrees (WGS 84), rounded to 5 decimals (about 1 m) by the column types `numeric(7,5)` and `numeric(8,5)`. Optional; a member sets them from the phone's location or by picking a point on the map. Both or neither (check `expenses_location_both_or_none`), within -90..90 and -180..180 (`expenses_latitude_range`, `expenses_longitude_range`). Only the family sees them, like the rest of the expense.
- Soft delete: setting `deleted_at` stores the server's time (not the phone's) and fills `deleted_by` (trigger `set_deleted_by`); clearing it restores the entry. Deleted rows stay readable to members, and the app hides them.
- Who may change an entry (#39): the member who added it (`created_by`), within 24 hours of `created_at` (server time; editing does not restart it), and the family admin at any time (`can_change_expense()`). Changing covers editing, deleting and restoring. Anyone else's change fails with `42501`, hint `expense_change_closed` (trigger `expenses_change_allowed`, which runs before the other update triggers). Dismissing a reminder is not a change and stays open to every member. Entries added by scripts have no member as their author, so only the admin can change them.

### Reminders

- A reminder is part of the expense it was set on (#34): `remind_after_months` (1 to 120, counted from `expense_date`) and/or `remind_after_km` (1 to 500,000, counted from `odometer_km`, so the odometer is needed: check `expenses_remind_after_km_needs_odometer`). Not on fuel entries (check `expenses_reminder_not_fuel`): the next fill-up would clear it.
- It counts only while its expense is the newest non-deleted one of the same car and category. So the next entry clears it, and deleting or moving that entry brings it back; nothing has to be updated. Archived cars have no reminders. `open_reminders()` applies these rules.
- Any active member dismisses it for the whole family through `dismiss_reminder()`, which stores the server's time in `reminder_dismissed_at`. The app cannot write that column directly, so dismissing does not depend on who may edit the expense (#39), and it is not an edit: `updated_at` and `updated_by` stay. Changing the months, km, date or odometer of the entry turns it on again (trigger `set_reminder_dismissed_at`, which runs after `set_audit_columns`).
- It shows `families.reminder_lead_days` (2, 7, 14 or 30; default 7) before the date or `families.reminder_lead_km` (50, 100, 250 or 500; default 500) before the mileage, whichever comes first (checks `families_reminder_lead_days_allowed`, `families_reminder_lead_km_allowed`). The app works this out: "today" is the phone's day.

### Expense photos

- The file itself is in Storage (bucket `expense-photos`, see [Storage](#storage)); the row lists it. `storage_path` is generated by the database as `<family_id>/<expense_id>/<id>.jpg`, relative to the bucket, so the app cannot point a row at another family's file. Only relative paths are stored, never links, so the files can move to another storage without a schema change.
- Photos are shrunk on the phone to a JPEG of at most 2000 px on the long side and 1 MiB (`size_bytes`, check `expense_photos_size_bytes_range`); `width` and `height` are in pixels.
- At most 20 photos per expense: the 21st fails with `22023`, hint `expense_photo_limit` (trigger `expense_photos_limit`). Adds to one expense take turns, so two phones cannot both add the 20th.
- `(family_id, expense_id)` → `expenses (family_id, id)` keeps a photo in its expense's family (unique constraint `expenses_family_id_id_key`). A soft-deleted expense keeps its photos, so restoring it brings them back, and takes no new ones (insert policy).
- **Scripts that hard-delete** an expense or a family must remove the files first (`<family_id>/` folder of the bucket): the rows cascade, the files do not, and without the rows no policy reaches the files any more. The daily backup deletes files with no row once they are older than 7 days and copied (#18). It fails and deletes nothing when a script leaves too many files without a row (over 20, or over 5 that are more than 20% of all files) or removes too many photos at once (over 50, or over 5 that are more than 20% of all photos): after such a script, run the backup by hand with **Allow many removals**.
- Removing a photo deletes it for good. The family admin may remove any photo; a member only one they added (`created_by`), while they may still change its expense (#60). The app deletes the file first, then the row (the file's access rule needs the row); it adds the row first, then uploads the file. The phone makes the photo's `id` once and reuses it on every retry, so a retry finishes an earlier attempt (row already there, file already there) instead of adding a row. When the user gives up on failed uploads, the app removes their rows and any file that got through; what it cannot remove shows as "not available" on the edit page. A member may clear their own row that has no file at any time, so a delete or a discarded upload still finishes when the 24 hours run out halfway. If the connection drops between deleting the file and its row, the photo shows as "not available" until someone removes it on the edit page (after the 24 hours only the admin can open it); until then the daily backup, if it had copied the file, reports it as lost and cleans up nothing.
- Audit columns `created_*` and `updated_*` as on the other tables; no `deleted_*`.

### Push notifications

- A row of `push_subscriptions` is one phone (browser) that turned notifications on: its push address (`endpoint`, given by the browser's push service; only Google's `fcm.googleapis.com`, Apple's `*.push.apple.com`, Mozilla's `updates.push.services.mozilla.com` and Microsoft's `*.notify.windows.com` are accepted (check `push_subscriptions_endpoint_known`), so the server never sends requests to other hosts), the phone's public encryption keys (`p256dh`, `auth_secret`, made by the browser; they let the server encrypt a message only that phone can read) and the app language on that phone (`language`, e.g. `uk-UA`), in which its notifications are written.
- A push address belongs to one person at a time (unique `endpoint`): when someone else signs in on the phone and turns notifications on, `save_push_subscription()` moves the row to them. Signing out removes the row (`delete_push_subscription()`); if that fails, the browser unsubscribes anyway and `notify` removes the row when the push service answers that the phone is gone. A person keeps at most 10 phones: saving an 11th drops the one saved longest ago (every app start saves the current phone again). A deleted account takes its rows with it (cascade).
- `sent_notifications` makes every notification go out once: `kind` names the type (`new_expense` for now; a new type widens the check), `subject_id` the record it is about. Only the `notify` Edge Function writes it, through the claim function of the type (`claim_new_expense_notification()`).
- Who gets `new_expense`: active members who drive the expense's car (`vehicle_drivers`), except its author, on every phone they turned on. The function sends nothing unless the caller added the expense within the last hour and it is not deleted.

## Storage

One private bucket, `expense-photos`: JPEG only (`image/jpeg`), at most 1 MiB per file. Created by a migration, like the rest of the schema. Policies on `storage.objects` let a user open (select) and upload (insert) a file of the bucket only when a row of `expense_photos` with the same `storage_path` is visible to them, and delete it only when they may also delete that row (`can_delete_expense_photo()`). So the files follow the table's access rules (active members of the expense's family) and its 20-photo limit, and nobody can upload a file that no row lists. No update: a photo is never replaced in place. The app shows a file through a signed link that works for 1 hour. The free plan holds 1 GB (about 5,000 photos).

## Access rules (RLS)

"Member" means an active member of the row's family. "Admin" means that family's active admin. A deactivated member has no access. A signed-out user (`anon`) has no privileges on any table.

| Table | Read | Add | Change | Delete |
| --- | --- | --- | --- | --- |
| `families` | Member | `create_family()` only | Admin: `name`, `reminder_lead_days`, `reminder_lead_km` | Never |
| `family_members` | Member | `create_family()`, `accept_invite()` | Admin: `is_active`. Everyone: their own `display_name` only, the admin too (trigger `check_family_member_update`). Role only by `transfer_family_admin()` | Never |
| `vehicles` | Member | Admin, together with at least one fuel in the same transaction (the app uses `create_vehicle()`) | Admin: every field except `family_id` (the app uses `update_vehicle()`; archiving is a plain update of `is_archived`) | Never (archive) |
| `vehicle_drivers` | Member | Admin, for an active member of the family and an active (not archived) car (the app uses `create_vehicle()` / `update_vehicle()`); triggers add links for new cars and members | n/a | Admin, but an active car keeps one active driver; a trigger removes a removed member's links |
| `vehicle_fuel_types` | Member | Admin (the app uses `create_vehicle()` / `update_vehicle()`) | n/a | Admin, unless an expense uses the fuel or it is the car's last fuel |
| `fuel_types`, `expense_categories` | Any signed-in user | Migration only | Migration only | Migration only |
| `expenses` | Member | Member, for any active (not archived) car and a driver of that car | Its author within 24 hours of adding it, the admin always (trigger `expenses_change_allowed`): every field except `id`, `family_id` and `reminder_dismissed_at` (only through `dismiss_reminder()`, any member); never onto an archived car | Never (soft delete, a change) |
| `expense_photos` | Member | Whoever may change the expense (its author within 24 hours, the admin always), for an expense that is not deleted, up to 20 per expense; the path is generated | Never | The admin always; a member their own photo, while they may change the expense, or any time when it has no file (trigger `expense_photos_delete_allowed`). For good |
| `storage.objects` in `expense-photos` | Member, when the photo row is visible | Member, when the photo row is visible | Never | Whoever may delete the photo row |
| `push_subscriptions` | Own rows only | `save_push_subscription()` only | `save_push_subscription()` only | Own rows (`delete_push_subscription()`); `service_role` (phones that stopped accepting pushes) |
| `sent_notifications` | `service_role` | `claim_new_expense_notification()` (`service_role`) | Never | Never |
| `access_password` | Nobody (no grants) | `set_access_password()` only | `set_access_password()` only | Never |
| `access_password_attempts` | `service_role` | `check_access_password()` only | Never | `check_access_password()` (older than 15 minutes), `service_role` |
| `invites` | Admin | `create_invite()` only (admin) | Admin: revoke once (`revoked_at` is stamped with the server time and cannot be changed or cleared) | Never |

Every foreign key, including the audit columns to `auth.users`, has an index. Grants are per column, so the API can never set ids of another family, roles or audit columns. `service_role` has full table access for scripts and test setup. Every policy has an integration test in [`tests/integration/`](../tests/integration/).

## Functions

| Function | Kind | Used for | Executable by |
| --- | --- | --- | --- |
| `health_check()` | SQL, invoker | API and DB reachability check | `anon`, `authenticated`, `service_role` |
| `is_family_member(family_id)` | SQL, `security definer` | RLS: is the current user an active member? | `authenticated`, `service_role` |
| `is_family_admin(family_id)` | SQL, `security definer` | RLS: is the current user the family's admin? | `authenticated`, `service_role` |
| `can_change_expense(family_id, created_by, created_at)` | SQL, invoker | May the current user change an expense of the family added by `created_by` at `created_at`? The family admin always; its author, still an active member, within 24 hours. Used by `expenses_change_allowed`, the photo insert policy and `can_delete_expense_photo()` | `authenticated`, `service_role` |
| `can_delete_expense_photo(family_id, expense_id, created_by)` | SQL, invoker | May the current user delete a photo of the expense added by `created_by`? The family admin always; a member only their own photo, while `can_change_expense()` allows them to change the expense. Used by `expense_photos_delete_allowed` and the file delete policy | `authenticated`, `service_role` |
| `clean_name(name)` | SQL helper, invoker | A typed name without invisible characters (kept inside an emoji), repeated spaces and spaces at the ends; used by the trigger `clean_name` | `authenticated`, `service_role` (harmless: it only looks at its argument) |
| `is_allowed_name(name)` | SQL helper, invoker | Does a name have an emoji, or a letter or digit and at least 2 characters? Used by the name checks | `authenticated`, `service_role` (harmless: it only looks at its argument) |
| `create_family(family_name, display_name)` | PL/pgSQL, `security definer` | Creates a family and makes the caller its admin; returns the family id. Refused (`23505`) if the caller is already an active member of a family; names that break the [name rules](#names) fail the table checks (`23514`) | `authenticated`, `service_role` |
| `transfer_family_admin(member_id)` | PL/pgSQL, `security definer` | The admin hands the role to another active member with an account; locks the caller's admin row first, so two handovers at once cannot both go through; both rows change in one transaction. Not the admin (or another family's member): `42501`; target inactive, without an account or the admin: `22023` | `authenticated`, `service_role` |
| `create_invite(family_id)` | PL/pgSQL, `security definer` | The admin creates a link that works for 1 day and for `max_uses` people (default 1); returns the invite `id`, the token (43 URL-safe characters, from `pgcrypto`) and `expires_at`. The token is returned once and only its SHA-256 is stored. Not the admin: `42501` | `authenticated`, `service_role` |
| `get_invite(token)` | SQL, `security definer` | Status (`valid`, `used`, `revoked`, `expired`) of a link and, for a valid link only, the family name, shown before joining; no row for an unknown token | `authenticated`, `service_role` |
| `accept_invite(token, display_name)` | PL/pgSQL, `security definer` | Joins the caller to the link's family as a member, sets their `invite_id` and adds one to `use_count`; locks the invite row, so two people cannot take the last use. Link unknown, used, revoked or expired: `22023`; caller already in a family: `23505`; a name that breaks the [name rules](#names): `23514` | `authenticated`, `service_role` |
| `create_vehicle(family_id, name, make, model, year, plate, initial_odometer_km, fuel_types, driver_member_ids = null)` | PL/pgSQL, invoker | The admin adds a car, its fuels and its drivers in one transaction; returns the car id. Without a driver list, every active member drives it. Text is trimmed, blank optional fields become null, the odometer defaults to 0. No fuel: `22023` with hint `vehicle_without_fuel`; unknown fuel: `22023` with hint `unknown_fuel_type`; no driver: `22023` with hint `vehicle_without_driver`; a driver who is not an active member of the family: `22023` with hint `unknown_driver`; not the admin (RLS): `42501`; blank or too long values: `23514` | `authenticated`, `service_role` |
| `update_vehicle(vehicle_id, name, make, model, year, plate, initial_odometer_km, fuel_types, driver_member_ids = null)` | PL/pgSQL, invoker | The admin edits a car and sets its fuels and, unless the list is null, its drivers (adds new ones, removes the rest) in one transaction. No or unknown fuel, no driver or not an active member: `22023` (hints as above); not the admin or another family's car: `42501`; a removed fuel is used by an expense: `23503`, nothing changes | `authenticated`, `service_role` |
| `check_vehicle_fuel_types(fuel_types)` | PL/pgSQL helper, invoker | Refuses an empty fuel list or an unknown key (`22023`, hint `vehicle_without_fuel` or `unknown_fuel_type`); used by the two functions above | `authenticated`, `service_role` (harmless: it only checks) |
| `check_vehicle_drivers(family_id, member_ids)` | PL/pgSQL helper, invoker | Refuses an empty driver list (`22023`, hint `vehicle_without_driver`) or anyone who is not an active member of the family (hint `unknown_driver`) | `authenticated`, `service_role` (harmless: it only checks) |
| `set_vehicle_drivers(vehicle_id, family_id, member_ids)` | PL/pgSQL helper, invoker | Replaces a car's drivers with the list after `check_vehicle_drivers()`; RLS decides (admin only); used by the two car functions | `authenticated`, `service_role` |
| `latest_expenses_by_category(vehicle_id)` | SQL, invoker | The newest non-deleted expense of each category of a car (`id`, `category_key`, `expense_date`, `odometer_km`, `odometer_is_approx`, `amount_minor`, `bonus_minor`, `is_free`, `currency`), for the car page; RLS shows only the caller's family | `authenticated`, `service_role` |
| `expense_totals(vehicle_id, from, to)` | SQL, invoker | The sum of money paid (`amount_minor`), the sum of bonuses spent (`bonus_minor`, 0 when none) and the number (`entry_count`) of non-deleted expenses per car, year, category and currency, for the Expenses tab; every argument is optional (`null` = all cars, open range), both dates are included; RLS shows only the caller's family | `authenticated`, `service_role` |
| `open_reminders()` | SQL, invoker | Reminders that still count, due or not, of every active car: the expense (`expense_id`, `category_key`, `category_sort_order`, `expense_date`, `odometer_km`), the car (`vehicle_id`, `vehicle_name`), `remind_after_months`, `remind_after_km` and `current_odometer_km` (the car's highest reading in a non-deleted expense); RLS shows only the caller's family | `authenticated`, `service_role` |
| `dismiss_reminder(expense_id)` | PL/pgSQL, `security definer` | Dismisses the reminder of a non-deleted expense for the whole family; any active member of the expense's family. Only `reminder_dismissed_at` changes. No such reminder for the caller (another family, deleted, no reminder): `P0002` | `authenticated`, `service_role` |
| `save_push_subscription(endpoint, p256dh, auth_secret, language)` | PL/pgSQL, `security definer` | Saves this phone's push subscription for the caller, or updates its keys and language; a push address saved by someone else before moves to the caller; keeps the caller's 10 most recently saved phones. Not signed in: `42501`; an address of an unknown push service or values too long: `23514` | `authenticated` |
| `delete_push_subscription(endpoint)` | SQL, invoker | Removes the caller's subscription with this push address (sign-out, switching off); someone else's is left alone (RLS) | `authenticated` |
| `claim_new_expense_notification(expense_id, caller_id)` | PL/pgSQL, invoker | For the `notify` Edge Function: marks the new-expense notification as sent and returns one row per phone to notify (`endpoint`, `p256dh`, `auth_secret`, `language`) with the text values (`vehicle_id`, `vehicle_name`, `author_name`, `category_key`, `amount_minor`, `bonus_minor`, `is_free`, `currency`). Returns nothing, and marks nothing, unless `caller_id` added the expense within the last hour and it is not deleted; a second call returns nothing | `service_role` |
| `set_access_password(password)` | PL/pgSQL, `security definer` | Sets or changes the access password, stored as a bcrypt hash. Fewer than 12 characters or spaces at either end: `22023` with hint `access_password_too_short` or `access_password_edge_spaces`. Existing accounts are not affected | `service_role` (and the owner in the SQL editor) |
| `check_access_password(password)` | PL/pgSQL, `security definer` | The password screen before sign-in (#63): true when the access password is right, false otherwise (also when none is set). Always runs one bcrypt check (against a throwaway hash when none is set), so timing does not tell whether a password exists. A wrong try is recorded per IP address (`cf-connecting-ip`, else the last `x-forwarded-for` entry; verified on the hosted project: `cf-connecting-ip` holds the caller's real public address); after 10 wrong tries from one address within 15 minutes, that address is refused with `22023`, hint `access_password_too_many_tries`, even with the right password. No total limit, so nobody can lock everyone out. One caller per address at a time (advisory lock). Only guards the screen: `before_user_created_hook()` is not counted here (Auth's own rate limits apply) | `anon`, `authenticated`, `service_role` |
| `before_user_created_hook(event)` | PL/pgSQL, `security definer`, Auth hook | Supabase Auth calls it before it creates an account from the app. Allows it when the user metadata holds a working invite token (`invite_token`: not used up, revoked or expired) or the right access password (`access_password`); otherwise refuses with HTTP 403 and the message `access_password_required` (none typed) or `access_password_wrong`. A working invite link lets any number of new emails in until it is used up, revoked or expires (at most 1 day), like a forwarded password. With no password set, only invite links get in. Accounts made with the secret key (admin API) skip it. Turned on in `supabase/config.jsonc` locally and in the dashboard on the hosted project (see the README) | `supabase_auth_admin` only |
| `invite_token_hash(token)` | SQL helper | SHA-256 of a token, used by the invite functions | Nobody (internal) |
| `strip_access_metadata()` | Trigger (`strip_access_metadata`, before insert or update of the metadata on `auth.users` and of `identity_data` on `auth.identities`), invoker | Removes `access_password` and `invite_token` from an account's metadata and its identity data, so neither is stored | Trigger only |
| `set_audit_columns()` | Trigger | Fills `created_*` and `updated_*`; scripts (no signed-in user) keep the `created_at` and `created_by` they send, so tests can add entries in the past | Trigger only |
| `set_deleted_by()` | Trigger | Stamps `deleted_at` and `deleted_by` on `expenses`, clears `deleted_by` on restore | Trigger only |
| `set_reminder_dismissed_at()` | Trigger (`set_reminder_dismissed_at`, before update, runs after `set_audit_columns`), invoker | Stamps `reminder_dismissed_at` with the server time; clears it when the months, km, date or odometer of the entry change; keeps `updated_at`/`updated_by` when only the dismissal changed | Trigger only |
| `check_expense_change_allowed()` | Trigger (`expenses_change_allowed`, before update), invoker | Refuses a change of an expense unless `can_change_expense()` allows it (`42501`, hint `expense_change_closed`); a change of `reminder_dismissed_at` alone (`dismiss_reminder()`) and scripts are not checked | Trigger only |
| `check_expense_vehicle_active()` | Trigger (`expenses_need_active_vehicle`), invoker | Refuses a new expense, or one moved, onto an archived car (`22023`, hint `vehicle_archived`) | Trigger only |
| `check_expense_driver_on_car()` | Trigger (`expenses_driver_on_car`), invoker | Refuses a new expense, or a changed driver or car, when the driver does not drive the car (`22023`, hint `driver_not_on_car`) | Trigger only |
| `check_expense_date_not_future()` | Trigger (`expenses_date_not_future`), invoker | Refuses an expense dated after today in Kyiv, on insert or when the date changes (`22023`, hint `expense_date_in_future`) | Trigger only |
| `check_expense_photo_limit()` | Trigger (`expense_photos_limit`, after insert), invoker | Refuses a photo beyond the 20th of an expense (`22023`, hint `expense_photo_limit`); takes a per-expense lock first | Trigger only |
| `check_expense_photo_delete_allowed()` | Trigger (`expense_photos_delete_allowed`, before delete), invoker | Refuses deleting a photo unless `can_delete_expense_photo()` allows it, or it is the user's own and has no file (`42501`, hint `expense_change_closed`); scripts are not checked | Trigger only |
| `check_family_member_update()` | Trigger | Through the API (`authenticated`) only the admin changes `is_active` on `family_members`, and everyone changes only their own `display_name`, the admin too (`42501`); `accept_invite()` re-activates a returning member under the name they type | Trigger only |
| `clean_name_column()` | Trigger | Runs `clean_name()` on `families.name` and `family_members.display_name` before they are checked and saved (trigger `clean_name`) | Trigger only |
| `set_invite_revoked_at()` | Trigger | Stamps `revoked_at` with the server time and makes revoking final | Trigger only |
| `add_vehicle_drivers_for_car()` | Trigger (`vehicles_add_drivers`, after insert or update of `is_archived`), `security definer` | A new active car, or an archived car brought back without an active driver, gets every active member as a driver | Trigger only |
| `sync_vehicle_drivers_for_member()` | Trigger (`family_members_sync_vehicle_drivers`, after insert or update of `is_active`), `security definer` | A member who joins or comes back drives every active car; a removed member loses their car links, and an active car left without a driver gets every active member | Trigger only |
| `check_vehicle_has_driver()` | Constraint trigger (`vehicle_drivers_keep_one`, after delete), `security definer`, deferred | At commit, an active car must still have an active driver after one was unticked (`22023`, hint `vehicle_without_driver`). Skipped when the car is gone or archived, or the link went because its member was removed | Trigger only |
| `check_vehicle_has_fuel()` | Constraint trigger, `security definer`, deferred | At commit, a car that still exists must have at least one fuel (`22023`, hint `vehicle_without_fuel`); fires after a car is inserted and after a fuel is deleted. Definer, so it sees every fuel row of the car | Trigger only |

The two `is_family_*` helpers are `security definer` so that policies can read `family_members` without going through its own policies. They only return true or false.

`create_family()`, `transfer_family_admin()` and the invite functions are `security definer` because the API has no INSERT on `families`, `family_members` and `invites` and cannot write `role`. They check the caller themselves (`auth.uid()`, `is_family_admin()`), and their errors are the codes above so the app can show a matching message.

`save_push_subscription()` is `security definer` because the API has no INSERT or UPDATE on `push_subscriptions`: a push address moves to whoever signed in on the phone last, which their own RLS could not do. It writes only the caller's id (`auth.uid()`).

`create_vehicle()` and `update_vehicle()` are `security invoker`: the API may write cars itself, so the functions only bundle the car, its fuels and its drivers into one transaction and leave the access check to RLS.
