# Arena synthesis

## Base

The synthesis starts from audited `main@3325c91`, not either candidate checkout. Both candidates were based on `700c68b`, two commits behind the audited base. This keeps the repair on the reviewed source without carrying unrelated changes from a stale base.

The cross-judge recommended candidate A as the stronger candidate, but found it incomplete. The synthesis uses that recommendation as a guide, then applies the verified repairs directly to the audited base.

## Contributions

- Candidate A supplied the compact animation-reset helper and the first pass at save persistence and UI fixes. The synthesis retained the shared animation-reset path and the narrower minimap and text-clipping approach.
- Candidate B supplied focused regression coverage and broader smoke checks. The synthesis retained behavior-level tests for save state, animation transitions, minimap rendering, reset, Tab, and quiz-toast suppression where those checks matched the implementation.

## Rejected approaches

- Did not use either candidate branch as the delivery base because both started from stale `700c68b`.
- Did not infer collision blockers from sprite bounds. The audit did not establish authoritative blocker geometry.
- Did not change the tentative FL-12 BGM behavior. Existing evidence pointed to test-state leakage, not a confirmed runtime defect.
- Did not move notifications above the Chinese quiz. The quiz owns that display area, so the synthesis clears the stale toast while the quiz is active.
- Did not force canvas focus when Tab is pressed. The game prevents Tab's browser default and the browser smoke check verifies the actual canvas-focused key path.

## Verification

- `node --check` passed for the changed JavaScript source and test files.
- `node --test tests/regression.mjs` passed all 6 tests.
- `SMOKE_PORT=18812 SMOKE_ARTIFACT_DIR=/tmp/arena-qa-repair/smoke-final-verified node tests/smoke.mjs` completed with `smoke ok`. The test drained asset requests before exit.
- `git diff --check` passed.
- No collision or BGM patch was made. Those audit items remain outside this repair.
