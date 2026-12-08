# Git workflow

1. **Issue first.** Every piece of work has a GitHub issue. No issue, no PR. New issues are proposed to the owner before they are created.
2. **Branch** from `main` with a category prefix and the issue key:
   `<category>/FUE-<issue>-<short-desc>`, e.g. `feature/FUE-12-manual-expenses`, `docs/FUE-1-repo-ground-rules`.
   Categories: `feature/`, `bugfix/`, `docs/`, `chore/`, `refactor/`, `test/` (same as the issue type labels).
3. **PR** targets `main` (protected) unless told otherwise.
   - Title: `[FUE-<issue>] <issue title>`, 6-7 words max, identical to the issue title. Example: `[FUE-10] Add expenses manually with validation`.
   - Description: short, essentials only, starting with `Closes #<issue>`. Fill in the [PR template](.github/pull_request_template.md) checklist.
   - Assign the repo owner. (PRs are opened from the owner's account, so GitHub cannot request their review; the assignment is the review request.)
4. **Review.** Address comments with new commits on the same branch (no force-push during review); update the PR description if scope changed.
5. **Merge** with squash only; the commit title is the PR title. Only the owner merges, or Claude when the owner says so.
6. CI (lint, format check, tests, build) must be green before merging.
