# Git workflow

> **Hard rule: no personal names, anywhere.** Not in code, comments, docs, commit messages, branch names, PR titles or descriptions, issues, or review comments. Say "the owner" or "the developer" instead. This overrides any template or tool that adds a "Requested by <name>" line or similar attribution: remove it before posting.

1. **Issue first.** Every piece of work has a GitHub issue. No issue, no PR. New issues are proposed to the owner before they are created.
2. **Branch** from `main` with a category prefix and the issue key:
   `<category>/FUE-<issue>-<short-desc>`, e.g. `feature/FUE-12-manual-expenses`, `docs/FUE-1-repo-ground-rules`.
   Categories: `feature/`, `bugfix/`, `docs/`, `chore/`, `refactor/`, `test/` (same as the issue type labels).
3. **Commits and push.** One commit per step of the agreed implementation plan, committed locally. Push and open the PR only once every plan step is done, so the review sees the complete feature. Review fixes are batched into one push.
4. **PR** targets `main` (protected) unless told otherwise.
   - **Always a draft.** Open every PR as a draft. Never mark it ready for review without the owner's approval or command, whatever the state of the review and the checks (Dependabot's own PRs are the only ones that start ready). See [Draft and ready](#draft-and-ready).
   - Title: `[FUE-<issue>] <issue title>`, 6-7 words max, identical to the issue title. Example: `[FUE-10] Add expenses manually with validation`.
   - Description: short, essentials only, starting with `Closes #<issue>` as the very first line (no attribution or "requested by" lines above it). Fill in the [PR template](../../.github/pull_request_template.md) checklist.
   - **Checklist shows only what applies.** Keep every "Always" box; delete each "Only if" box that does not apply to this PR (e.g. a docs-only PR has no migration, UI or screenshot boxes). A box left in means the work was needed; an unticked box means it is still open. If the scope changes, update the list.
   - Assign the repo owner. (PRs are opened from the owner's account, so GitHub cannot request their review; the assignment is the review request.)
5. **Review.** Every PR goes through this process; Claude never reviews its own PR in the author thread. Every comment Claude posts on GitHub starts with `Claude:`.
   1. **Independent review.** A separate, fresh Claude session (never the author thread) reviews the PR and posts each finding as its own comment, marked **high**, **medium** or **low** risk. The reviewer does not push code. It also checks that the screenshot scenarios, made-up data and fakes match the change (see [testing.md](testing.md)), and reports a gap as a finding. It checks the PR checklist against the diff: a box that applies but was deleted, or a box kept for work the PR does not need, is a **low** finding.
   2. **Author fixes and replies.** The author thread fixes the findings with new commits on the same branch (no force-push during review; fixes batched into one push) and replies to **every** comment: "fixed in <commit>", or why it was not fixed. Re-check each finding against the current code, not against memory of an earlier fix. It resolves the conversations it fixed and leaves the unfixed ones open. A finding that needs a human decision is escalated to the owner, one line in plain words. Never sum findings up as "non-blocking" or "nothing blocks the merge". Update the PR description if scope changed.
   3. **Re-review.** If the review found anything above low, a fresh independent session re-reviews the PR after the fixes. It confirms each fix with a `Claude: confirmed fixed` reply on its (already resolved) conversation, or reopens it. New findings above low, and reopened ones, go back through steps 2 and 3 until none is open.
   4. **Ready to merge** only when the review result is positive, every finding above low is fixed and confirmed closed by the re-review (none still open), the owner has approved dropping the draft status, and CI/CD is green, including the checks that run only on a ready PR. The PR template checkboxes are not a readiness marker.
   5. **Checkboxes.** Claude ticks only the PR template boxes it actually verified. "Tested on a phone" and "Screenshots" are the owner's: Claude never ticks them.
   - Copilot comments, when Copilot reviews again: the author gives each one a risk level (high, medium or low) in its reply, and it then follows steps 2-4 like any other finding.
6. **Merge** with squash only; the commit title is the PR title. Only the owner merges, or Claude when the owner says so.
7. `CI` (lint, format check, tests, build) and `Integration` must be green before merging: they are required checks on `main`.

## Draft and ready

| Stage | What happens | Checks that run on each push |
| --- | --- | --- |
| Draft | Independent review, fixes, re-review, questions to the owner | `CI`, `Integration` |
| Ready (the owner approved it) | The owner looks at the screenshots and merges | The same, plus `Screenshots and accessibility` (app code changed) and the `Migrate` dry run (`supabase/` changed) |

When a check fails on a ready PR:

1. Tell the owner first what the problem is, on which screen or file, and how it could be fixed.
2. If the fix is easy, straightforward and clear, push it. The PR stays ready and the checks run again.
3. If it is not, or it changes how something looks or works, wait for the owner's decision.
