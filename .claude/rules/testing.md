---
paths:
  - "src/**"
  - "tests/**"
  - "supabase/**"
---

# Testing

- Unit and component tests: Vitest + React Testing Library.
- Integration tests: Vitest against local Supabase (Docker) for DB, RLS and auth.
- Business logic (consumption, validation) aims for 80% coverage.
- Bug fixes come with a test that fails before the fix.
- Tests use made-up data only (public repo).
- Component tests include an axe check: `expect(await getA11yViolations(container)).toEqual([])` from `src/test/axe.js`.
- Tests run in Ukrainian with every namespace loaded (`src/test/setup.js`), so assert on the Ukrainian text.
- Component tests query by role and label (`getByRole`, `getByLabelText`), the way a user and a screen reader find things.
