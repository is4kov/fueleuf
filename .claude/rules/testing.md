---
paths:
  - "src/**"
  - "tests/**"
  - "supabase/**"
---

# Testing

- Unit and component tests: Vitest + React Testing Library.
- Integration tests: Vitest against local Supabase (Docker) for DB, RLS and auth, in `tests/integration/` (`npm run test:integration`, config `vitest.integration.config.js`). They get a client from `tests/integration/supabaseClient.js`; the URL and keys come from `supabase status`, never from `.env`. RLS tests build made-up families with `createFamily()` from `tests/integration/fixtures.js` (set up with the local secret key, then checked as signed-in users) and test both allowed and denied access. `npm test` skips them; the `Integration` CI job runs them.
- Business logic (consumption, validation) aims for 80% coverage.
- Bug fixes come with a test that fails before the fix.
- Tests use made-up data only (public repo).
- Component tests include an axe check: `expect(await getA11yViolations(container)).toEqual([])` from `src/test/axe.js`.
- Tests run in Ukrainian with every namespace loaded (`src/test/setup.js`), so assert on the Ukrainian text.
- Component tests query by role and label (`getByRole`, `getByLabelText`), the way a user and a screen reader find things.
