# v046-b68 验收测试对照表

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: queue PASS, exit 0, one verdict.push_failed with "timed out", reviewer→run.finished < 60s` |
| S2 | 新 | new.test.ts | `S2: one verdict.push_failed whose error has no "timed out"` |
| S3 | 新 | new.test.ts | `S3: rejects with GitError mentioning "timed out" and 200 within 10s, no hanging child left` |
| S4 | 新 | new.test.ts | `S4: follow --once pushes the local report commit with a 7000 ms limit` |
| K1 | 保持 | keep.test.ts | `K1: verdict.pushed recorded, no verdict.push_failed, remote has the verdict commit` |
| K2（缺省 120） | 标的是保持，但现在还不存在 | **new.test.ts** | `K2: parseConfig of the template config gives limits.push_timeout_secs = 120` |
| K2（0、负数、小数报错） | 保持 | keep.test.ts | `K2: push_timeout_secs = 0 / -5 / 1.5 → parseConfig throws ConfigError naming the field`（3 条） |
| K3 | 保持 | keep.test.ts | `K3: verdict and exit code are unaffected by the push failure`、`K3: next run pushes the failed sha when it is still HEAD (verdict.pushed)`、`K3: next run does not push when HEAD moved since the failure (push_skipped)` |

## 假定的名字和写法

- **push 的时限参数**：`push(cwd, remote, branch, timeoutMs)`，第 4 个位置参数，单位毫秒（S3 传 200，S4 断言替身收到的第 4 个参数是 7000）。
- **配置键**：`[limits] push_timeout_secs`，加在 `api_retry_wait_secs = …` 那一行后面。
- **超时的错误**：`GitError`，`message` 里有 `timed out` 和时限的毫秒数（`200`）。

## 远端怎么搭

- **挂住的远端**（S1、S3）：`ext::sh <box.dir>/hang-push-helper.sh %S <box.remote>`，并在沙箱仓库里设 `protocol.ext.allow=always`。助手拿到的 `%S` 是 `git-upload-pack` 时转给 `git upload-pack <裸仓库>`，所以 fetch 和 ls-remote 照常；是 `git-receive-pack` 时就一直循环（最多 600 秒）。
  试验过：只对 git 发 SIGTERM 或 SIGKILL 时，`git remote-ext` 和助手进程会变成孤儿留下来，而且它们一直占着输出管道，node 的 `close` 事件就永远不来。所以 S3 断言「没有留下」的办法是：调用返回后（给最多 2 秒让系统回收），/proc 里没有任何命令行带沙箱目录的进程。afterEach 会把这样的进程全部杀掉，防止泄漏。
- **立刻失败的远端**（S2）：最初照 follow.test.ts 用不存在的路径。但这样 R2 的 fetch 也失败，批次按规则 5 降级为 FIX，又重跑了两轮，journal 里有 3 条 `verdict.push_failed`，跟情形要的「1 条」对不上。所以改成同一种 `ext::` 助手，`git-receive-pack` 时立刻 `exit 1`，fetch 照常转发；这样只有推送失败，批次照常 PASS，和 S1 只差在推送是挂住还是立刻失败。
- 两种情形里，worker 都先往裸仓库推完自己的提交，再在场景里换掉 origin 的地址，所以 `remote_has_head` 成立。

## 其他说明

- S1 里「从 `reviewer.finished` 到 `run.finished` 不到 60 秒」量的是真实时间：从 reviewer 场景执行完，到 `collie run --continue` 返回。这个区间包含了那两个事件之间的时间，所以条件只会更严。journal 的 `ts` 来自沙箱注入的假时钟（每读一次加 1 秒），拿来量这个没有意义。
- S4：用文件内的 `vi.mock` 替换 `src/git.js`。用 `vi.hoisted` 放一个开关：S4 打开开关时用记参数的替身；S1、S2 不开，原样转给真的 `push`；S3 用 `vi.importActual` 拿到真的 `push`。本地领先的提交是 `ops: report queue …`，没有 next.md，所以 `follow --once` 只做一轮同步就返回。
- 写不成测试的情形：无。
