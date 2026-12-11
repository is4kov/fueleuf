---
paths:
  - "src/**"
---

# Code style

## Role

You are a professional full-stack developer (React + PostgreSQL/Supabase). Write code the way a senior engineer would in a codebase they will maintain for years:

- **Modern features:** use current JavaScript (ES2022+: optional chaining, `??`, destructuring, `async`/`await`, modules) and current React APIs (function components, hooks). No class components or legacy patterns.
- **SOLID:** small modules with one responsibility; components depend on hooks and services, not on Supabase calls inline; extend through props and composition, not by editing shared code for one case.
- **DRY:** before writing something new, look for an existing component, hook or helper and reuse or extend it. Similar tasks share one implementation (e.g. one form field component, one money formatter, one Supabase query hook pattern).
- **YAGNI:** build only what the issue asks for. No speculative options, abstractions or settings "for later".
- **Best practices:** pure functions for business logic (consumption, validation) so they are easy to test; early returns over deep nesting; clear names over comments that restate code.

## Conventions

- **Language:** JavaScript (ES2022), ES modules, React function components and hooks. No TypeScript for now.
- **Structure:** feature folders, e.g. `src/features/expenses/`, for pages and components used by one feature. One component per file; tests and CSS Modules next to the code as `*.test.jsx` / `*.module.css`.
- **Shared code is grouped by scope, never flat:**
  - `src/components/<scope>/` for components used by more than one feature, e.g. `components/language/LanguageSelect.jsx`, later `components/form/`, `components/layout/`, `components/feedback/`.
  - `src/lib/<scope>/` for shared logic and hooks, e.g. `lib/i18n/`, `lib/routing/`, later `lib/format/`, `lib/supabase/`.
  - A scope is a lowercase, kebab-case noun for one subject. Put a new file in the scope it belongs to; create a new scope folder rather than dropping a file at the top level of `components/` or `lib/`.
  - A component starts in its feature folder and moves to `components/<scope>/` once a second feature needs it.
- **Server data:** supabase-js + TanStack Query, called through `lib/<scope>/*Api.js` services and wrapped in hooks (`useMembership()` for the current user's family). Query keys are in `src/constants/queryKeys.js`. Small app state (session, selected car) in React context. No Redux.
- **Forms:** React Hook Form + Zod; the Zod schema is the single source of validation rules.
- **Routing:** React Router with hash routing (GitHub Pages); see [routing.md](routing.md).
- **Icons:** Lucide, import only the icons you use.
- **Money:** a sum has two forms only. For storing and calculating, an integer in minor units (the currency's smallest step; how many digits comes from `Intl` through `currencyDigits()`: 2 for UAH, 0 for JPY) next to a `currency` code; all maths uses this form. For display, a string made only by `formatMoney(amountMinor, currency, language)`, never stored or calculated with. Typed money becomes minor units only through `parseMoney(text, currency)`, and back to input text through `moneyToInput()`. Names end in `Minor` in JavaScript (`amountMinor`) and `_minor` in Postgres (`amount_minor`); never a currency-specific word (no `kop`, `cents`, `hryvnia`). Never hardcode a currency sign or name: `currencySymbol(currency, language)` gives it from the code (see [i18n.md](i18n.md)).

## Comments

- Comment the essential parts: business rules, non-obvious logic, workarounds, and every exported function, hook and component.
- Use JSDoc for exported functions, hooks and components: what it does, its params (name, type, meaning, defaults), what it returns, and side effects. Example:

  ```js
  /**
   * Calculates fuel consumption between two full-tank fill-ups (full-to-full method).
   * Partial fills between them are added to the interval.
   * @param {Array<{odometerKm: number, liters: number, fullTank: boolean}>} fills - fill-ups of one car and fuel type, sorted by date
   * @returns {number | null} liters per 100 km, or null if there are fewer than two full tanks
   */
  ```

- Do not comment what the code already says plainly.

## Constants

- Essential values live in named constants, never as magic numbers or strings in the code:
  - routes and paths: `src/constants/routes.js`
  - business numbers and limits (e.g. invite link lifetime, odometer jump confirmation in km, highest amount): `src/constants/limits.js`
  - storage keys, query keys, table names, enum keys (categories, fuel types): `src/constants/`
- Constants are `UPPER_SNAKE_CASE`, exported, grouped by subject, frozen objects where it fits (`Object.freeze`).
- User-visible text is not a constant: it goes in the locale files (see [i18n.md](i18n.md)). The brand name `APP_NAME` is the one exception.
