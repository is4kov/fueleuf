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
  vehicles ||--o{ expenses : "costs of"
  vehicle_fuel_types ||--o{ expenses : "fuel of"
  expense_categories ||--o{ expenses : groups
  family_members ||--o{ expenses : "driver of"
  auth_users ||--o{ family_members : "signs in as"
```

`auth_users` is Supabase's `auth.users`. Audit columns (`created_by`, `updated_by`, `deleted_by`) also point to it and are left out of the diagram.

## Tables

All tables live in `public` and have RLS on. Ids are `uuid` (`gen_random_uuid()`), so the phone can create them offline.

| Table | Holds | Key columns | Notes |
| --- | --- | --- | --- |
| `families` | A family, the owner of everything else | `name` | Created by a function in #7 |
| `family_members` | People in a family | `family_id`, `user_id`, `display_name`, `role` (`admin`/`member`), `is_active` | Exactly one admin per family; the admin is always active and always has a user (deleting the admin's auth user fails until the role is handed over). Deactivated, never deleted. Added by functions in #7 and #8 |
| `vehicles` | A family's cars | `family_id`, `name`, `make`, `model`, `year`, `plate`, `initial_odometer_km`, `is_archived` | Archived when sold, never deleted |
| `fuel_types` | Fuel keys: `petrol`, `diesel`, `lpg`, `cng`, `electric` | `key`, `sort_order` | Read-only lookup; labels in the locale files |
| `vehicle_fuel_types` | Fuels a car takes (a bi-fuel car has two rows) | `vehicle_id`, `fuel_type`, `family_id` | `family_id` copied from the car for RLS |
| `expense_categories` | Category keys: `fuel`, `maintenance`, `repair`, `parts`, `wash`, `parking`, `insurance`, `tax`, `other` | `key`, `sort_order` | Read-only lookup; labels in the locale files |
| `expenses` | Every cost of a car | `family_id`, `vehicle_id`, `category_key`, `expense_date`, `amount_kop`, `currency`, `odometer_km`, `fuel_type`, `quantity`, `price_per_unit_kop`, `is_full_tank`, `description`, `driver_member_id`, `deleted_at` | See below |
| `invites` | Invite links | `family_id`, `token_hash`, `expires_at`, `revoked_at` | SHA-256 of the token only; at most 7 days; redeemed by a function in #8 |

Every table except the lookups and `vehicle_fuel_types` has `created_at`, `created_by`, `updated_at`, `updated_by`, filled by the `set_audit_columns` trigger. `vehicle_fuel_types` has `created_at` and `created_by` from column defaults.

### Expenses

- `created_by` is who typed the entry in. `driver_member_id` is the member responsible for it. There is no "paid by".
- `amount_kop` is the total paid in kopiyky and is the truth. `currency` accepts only `UAH` for now; another currency needs a migration that widens the check. `price_per_unit_kop × quantity` may differ slightly.
- `quantity` is in the unit of the fuel: liters (petrol, diesel, lpg), m³ (cng) or kWh (electric). `price_per_unit_kop` is per that unit.
- Fuel fields (`fuel_type`, `quantity`, `price_per_unit_kop`, `is_full_tank`) are set only for the `fuel` category, and `fuel_type` is required there (check `expenses_fuel_fields`).
- Composite foreign keys keep an expense inside one family:
  - `(family_id, vehicle_id)` → `vehicles (family_id, id)`
  - `(family_id, driver_member_id)` → `family_members (family_id, id)`
  - `(vehicle_id, fuel_type)` → `vehicle_fuel_types`, so the fuel is one the car takes.
- Soft delete: setting `deleted_at` stores the server's time (not the phone's) and fills `deleted_by` (trigger `set_deleted_by`); clearing it restores the entry. Deleted rows stay readable to members, and the app hides them.

## Access rules (RLS)

"Member" means an active member of the row's family. "Admin" means that family's active admin. A deactivated member has no access. A signed-out user (`anon`) has no privileges on any table.

| Table | Read | Add | Change | Delete |
| --- | --- | --- | --- | --- |
| `families` | Member | Function only (#7) | Admin: `name` | Never |
| `family_members` | Member | Function only (#7, #8) | Admin: `display_name`, `is_active`. A member: their own `display_name` only. Role only by function (#7) | Never |
| `vehicles` | Member | Admin | Admin: every field except `family_id` | Never (archive) |
| `vehicle_fuel_types` | Member | Admin | n/a | Admin, unless an expense uses the fuel |
| `fuel_types`, `expense_categories` | Any signed-in user | Migration only | Migration only | Migration only |
| `expenses` | Member | Member, for any car and driver of the family | Member: every field except `id` and `family_id` | Never (soft delete) |
| `invites` | Admin | Admin | Admin: revoke once (`revoked_at` is stamped with the server time and cannot be changed or cleared) | Never |

Every foreign key, including the audit columns to `auth.users`, has an index. Grants are per column, so the API can never set ids of another family, roles or audit columns. `service_role` has full table access for scripts and test setup. Every policy has an integration test in [`tests/integration/`](../tests/integration/).

## Functions

| Function | Kind | Used for | Executable by |
| --- | --- | --- | --- |
| `health_check()` | SQL, invoker | API and DB reachability check | `anon`, `authenticated`, `service_role` |
| `is_family_member(family_id)` | SQL, `security definer` | RLS: is the current user an active member? | `authenticated`, `service_role` |
| `is_family_admin(family_id)` | SQL, `security definer` | RLS: is the current user the family's admin? | `authenticated`, `service_role` |
| `set_audit_columns()` | Trigger | Fills `created_*` and `updated_*` | Trigger only |
| `set_deleted_by()` | Trigger | Stamps `deleted_at` and `deleted_by` on `expenses`, clears `deleted_by` on restore | Trigger only |
| `check_family_member_update()` | Trigger | Only the admin changes `is_active` on `family_members` | Trigger only |
| `set_invite_revoked_at()` | Trigger | Stamps `revoked_at` with the server time and makes revoking final | Trigger only |

The two `is_family_*` helpers are `security definer` so that policies can read `family_members` without going through its own policies. They only return true or false.
