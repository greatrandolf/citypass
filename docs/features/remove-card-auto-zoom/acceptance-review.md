# Acceptance review: remove-card-auto-zoom (2026-12-13)

**Verdict:** PASS, from the read-only acceptance-reviewer agent. Its report is recorded here by the orchestrator because the reviewer cannot write files.

| AC | Status | Evidence |
|---|---|---|
| AC1 No zoom on `CameraView` | MET | `Viewfinder.tsx` passes no `zoom` prop. The test "no card zoom" checks the zoom is 0 before, during and after the card step. |
| AC2 First photo at once, retries pause | MET | `ScannerScreen.tsx` waits `AUTO_READ_RETRY_MS` only when `attempt > 0`. The test checks the first photo is taken within 200 ms. |
| AC3 No zoom code left | MET | A grep finds none. `card-zoom.ts` and its test are deleted. |
| AC4 Rest of the card step unchanged | MET | Existing scanner, CardCapture and Viewfinder tests pass. Retry, stale and report-photo handling are intact. |
| AC5 Gates | MET | `tsc` exit 0, `expo lint` exit 0, `jest --runInBand` 926/926 passed (70 suites). |
| AC6 Real-phone check | PENDING | Needs the user's device test. |

## Minor findings, fixed after the review
1. The test did not check the retry pause, the second half of AC2. Added: no second photo before `AUTO_READ_RETRY_MS`, and a second photo after it.
2. The test fired layout events at views that no longer have layout handlers, which logged warnings. Removed.
