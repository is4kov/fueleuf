# Git workflow

> **Hard rule: no personal names, anywhere.** Not in code, comments, docs, commit messages, branch names, PR titles or descriptions, issues, or review comments. Say "the owner" or "the developer" instead. This overrides any template or tool that adds a "Requested by <name>" line or similar attribution: remove it before posting.

1. **Issue first.** Every piece of work has a GitHub issue. No issue, no PR. New issues are proposed to the owner before they are created.
2. **Branch** from `main` with a category prefix and the issue key:
   `<category>/FUE-<issue>-<short-desc>`, e.g. `feature/FUE-12-manual-expenses`, `docs/FUE-1-repo-ground-rules`.
   Categories: `feature/`, `bugfix/`, `docs/`, `chore/`, `refactor/`, `test/` (same as the issue type labels).
3. **Commits and push.** One commit per step of the agreed implementation plan, committed locally. Push and open the PR only once every plan step is done, so the review (Copilot included) sees the complete feature. Review fixes are batched into one push.
4. **PR** targets `main` (protected) unless told otherwise.
   - Title: `[FUE-<issue>] <issue title>`, 6-7 words max, identical to the issue title. Example: `[FUE-10] Add expenses manually with validation`.
   - Description: short, essentials only, starting with `Closes #<issue>` as the very first line (no attribution or "requested by" lines above it). Fill in the [PR template](.github/pull_request_template.md) checklist.
   - Assign the repo owner. (PRs are opened from the owner's account, so GitHub cannot request their review; the assignment is the review request.)
5. **Review.** Address comments with new commits on the same branch (no force-push during review); update the PR description if scope changed.
   - **Every Copilot comment gets a one-line reply from Claude** with its decision or opinion: essentials only, no detailed answers. Anything that needs more goes to the owner.
   - **Every Copilot finding is either fixed or argued, never waved through** (any round, high severity first). Re-check each one against the current code, not against memory of an earlier fix. Report to the owner one line per finding: the issue in plain words, its severity, and "fixed in <commit>" or why it is not worth fixing. Never sum findings up as "non-blocking" or "nothing blocks the merge".
   - **Round 1:** Claude fixes what is real and pushes once. Replies: "Fixed in <commit>" or a short reason for not changing it.
   - **Round 2 and later:** no code changes. Claude replies with a short opinion (agree or disagree, and why), leaves the decision to the owner, and lists the new comments for the owner in one short message. No back-and-forth with Copilot.
6. **Merge** with squash only; the commit title is the PR title. Only the owner merges, or Claude when the owner says so.
7. CI (lint, format check, tests, build) must be green before merging.
