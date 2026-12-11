# v046-b57 Map

| Scenario | Kind | File | Tests |
| --- | --- | --- | --- |
| S1 | new | new.test.ts | `S1: deleted tracked file is restored from the pinned commit, queue still starts` |
| S2 | new | new.test.ts | `S2: changed tracked file is restored to the pinned content` |
| S3 | new | new.test.ts | `S3: removed .git file → dir is a worktree at the pinned commit again` |
| K1 | keep | keep.test.ts | `K1: intact pinned dir is reused as is — untracked marker stays, no npm ci` |
| K2 | keep | keep.test.ts | `K2: missing pinned dir is created at the pinned commit and npm ci runs once` |
| K3 | keep | keep.test.ts | `K3: npm ci failure → dir removed, one notification, backoff; after backoff builds and starts queue` |
| K4 | keep | keep.test.ts | `K4: pinned dir only inside the injected parent, none new in system tmpdir` |
| K5 | keep | keep.test.ts | `K5: unrelated dir in the same parent survives the S1 round; no tracked file in main repo changed` |

## Assumptions

- The sandbox does not contain `templates/collie.toml` or `src/git.ts`. Each test commits both files with known content first. That commit is the pinned version. Then `docs/ops/next.md` (`开跑`, base = pinned commit, max 4) is committed and pushed.
- The first round is `follow({ once: true, pinnedParentDir: <box.dir>/pinned })`, with a fake spawn modelled on `test/follow.test.ts`. That fake answers preflight OK, creates a fresh `q-…` dir on `--continue`, and answers report calls.
- "换一个新的基准提交": `next.md` is rewritten with base = the current HEAD (pinned version unchanged). Only `docs/ops/next.md` is committed and pushed. Using `git add -A` would also commit `.collie/follow.json`, which would make K5's tracked-file check meaningless.
- Pinned dir path: `<parent>/collie-r2-sandbox-<pinnedSha[0:12]>`. "cli 的路径还是同一个目录" is checked as: exactly one `--continue` call in the second round, and its argv contains `<pinned dir>/src/cli.ts`.
- S3: `git -C <dir> rev-parse HEAD` is run as `git(pinnedPath, ['rev-parse','HEAD'])`. It must match `/^[0-9a-f]{40}$/` and equal the pinned sha.
- K3 "通知一次": exactly one notification containing `固定版本` across all three calls. "进入退避": a second call at the same clock spawns nothing and leaves the dir absent. After advancing 6 min, npm ci runs once, the dir exists and `--continue` starts from it.
- K5 "没有被跟踪的文件被改动": every `git status --porcelain` line of the main repo starts with `??`.

## Unwritable

None.
