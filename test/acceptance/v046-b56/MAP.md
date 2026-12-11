# v046-b56 Map

| Scenario | Kind | File | Tests |
| --- | --- | --- | --- |
| S1 | new | new.test.ts | `S1: action lines carry at=<ISO time of the cycle>` |
| K1 | keep | keep.test.ts | `K1: dryRun prints exactly one \`action: run\` line without at=` |
| K2 | keep | keep.test.ts | `K2: S1 call prints timeout line and unchanged run result line` |
| K3 | keep | keep.test.ts | `K3: handled base → 3 wait lines with timeout 150, spawn never called` |
| K4 | keep | keep.test.ts | `K4: 等所有者裁定 → notify_wait line; notify, follow.json, commits, push unchanged` |

## Assumptions

- `at=` is the injected `now()` read in the same cycle, written as `new Date(ms).toISOString()`. The S1 timestamps follow from cycle 1 at start and cycle 2 after one 60 s sleep; the 100 s timeout then hits at +120 s.
- K3 keeps the same fake clock after the S1 call. The second call starts at a new `startTime`, so the 150 s timeout gives cycles at +0/+60/+120.
- K4 checks the current behaviour for "通知、follow.json、提交与推送都与现在相同": exactly one notification containing the matter, `notified` gets one key, `handledBase` stays `null`, `pendingReport` stays absent, local HEAD and remote `main` do not change, and spawn is not called. The action line must match `^follow: action=notify_wait( |$)`.
- The helpers are copied from `test/follow.test.ts`; the fake clock starts at `Date.UTC(2026, 11, 11, 8, 5, 14)`.

## Unwritable

None.
