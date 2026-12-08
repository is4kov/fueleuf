---
paths:
  - "src/**/*.test.*"
  - "tests/**"
  - "supabase/**"
---

# Testing

- Unit and component tests: Vitest + React Testing Library.
- Integration tests: Vitest against local Supabase (Docker) for DB, RLS and auth.
- Business logic (consumption, validation) aims for 80% coverage.
- Bug fixes come with a test that fails before the fix.
- Tests use made-up data only (public repo).
- Component tests query by role and label (`getByRole`, `getByLabelText`), the way a user and a screen reader find things.
