<!-- Title: [FUE-XXX] <issue title> (6-7 words, same as the issue) -->

Closes #

## Summary

<!-- What changed and why, in a few sentences. Essentials only. -->

## Checklist

<!--
Keep every "Always" box. Under "Only if", delete each box that does not apply to this PR, so the
list shows only real work. Claude ticks only what it verified, and never "Tested on a phone" or
"Screenshots" (the owner's). The boxes are not a readiness marker: see git-workflow.md.
-->

Always:

- [ ] Branch is `<category>/FUE-XXX-short-desc` and targets `main`
- [ ] Lint, format check and tests pass
- [ ] No UI text outside the locale files (code, tests, comments): every string is in `src/locales`, for every language; tests use `tt()` keys
- [ ] CHANGELOG updated
- [ ] No secrets or real data

Only if (delete the ones that don't apply):

- [ ] Code changed: tests added or updated
- [ ] UI changed: automated accessibility checks pass (Screenshots run), and what they can't see is checked by hand (labels and messages make sense, reading order, screen reader on a key flow)
- [ ] Schema changed: migration in `supabase/migrations/`, with RLS tests and `docs/DATABASE.md` updated
- [ ] A page, state, pop-up or database function changed: screenshot scenarios, made-up data and fakes updated
- [ ] UI changed: tested on a phone (iPhone or Android)
- [ ] UI changed: screenshots checked in the PR comment (made-up data only)

## Screenshots

<!-- Delete if no UI change. The Screenshots workflow posts what changed in a comment, once the PR is ready for review. -->
