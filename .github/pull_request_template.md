<!-- Title: [FUE-XXX] <issue title> (6-7 words, same as the issue) -->

Closes #

## Summary

<!-- What changed and why, in a few sentences. Essentials only. -->

## Checklist

- [ ] Branch is `<category>/FUE-XXX-short-desc` and targets `main`
- [ ] Lint and format check pass
- [ ] Tests added or updated, and passing
- [ ] No UI text outside the locale files (code, tests, comments): every string is in `src/locales`, for every language; tests use `tt()` keys
- [ ] Accessibility checked (labels, keyboard, contrast)
- [ ] Migration added in `supabase/migrations/` if the schema changed (with RLS tests and `docs/DATABASE.md` updated)
- [ ] Screenshot scenarios, made-up data and fakes updated if a page, state or database function changed
- [ ] Tested on a phone (iPhone or Android), if UI changed
- [ ] Screenshots below, if UI changed (made-up data only)
- [ ] CHANGELOG updated
- [ ] No secrets or real data

## Screenshots

<!-- Delete if no UI change. -->
