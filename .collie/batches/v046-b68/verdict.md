# 批次 v046-b68 审核

## 读了什么

- diff `cb5848a..c458246`（`git log` / `git diff --stat`，排除 `.collie/batches`）：9 个文件，`src/follow.ts` / `src/git.ts` / `src/run.ts` / `src/schema/index.ts` / 本批次验收测试 3 个 / `test/config.test.ts` / `test/schema.test.ts`。
- `src/git.ts:1-60`（GitError、`git()`）、`src/git.ts:250-350`（`PUSH_KILL_GRACE_MS`、`signalGroup`、新的 `push`）。
- `src/run.ts:1240-1300`（补推）、`2570-2660`（PASS 裁定推送）、`2899-3020`（`batchCleanup` 与其推送）、`3530-3670`（队列三条推送、`batchCleanup` 三处调用）。
- `src/follow.ts:640-840`（`pushTimeoutMs`、`syncWithRemote` 的两处推送、`doSyncCycle` 的调用）。
- `src/schema/index.ts:55-190`；`src/config.ts:68-78`。
- `test/config.test.ts:115-150`、`test/schema.test.ts:30-90`。
- `test/acceptance/v046-b68/` 三个文件全文；`SPEC.md` 的 12.1 与 16.44。
- 单独跑过：`test/acceptance/v046-b68/new.test.ts -t S3`、`-t S4`、`test/acceptance/v046-b68`（12 passed）、`test/acceptance/v046-b68/keep.test.ts`、`test/follow.test.ts`（38 passed）、`npm run typecheck`。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| `LimitsSchema` 加可选 `push_timeout_secs`，正整数、缺省 120 | 条目 1 | `src/schema/index.ts:186` `push_timeout_secs: z.number().int().positive().optional().default(DEFAULT_PUSH_TIMEOUT_SECS)`；`:71` `export const DEFAULT_PUSH_TIMEOUT_SECS = 120;` | ✓ |
| 该字段注明 SPEC 小节号 | 条目 1 | `src/schema/index.ts:66-70` JSDoc 第二行「SPEC 16.44 (v046-b68)…」，`:171` 注释行亦写 SPEC 16.44 | ✓ |
| `push` 多一个可选的时限参数（毫秒） | 条目 1 | `src/git.ts:283-288` `export async function push(cwd, remote, branch, timeoutMs?: number)` | ✓ |
| 超过时限先 SIGTERM、宽限后 SIGKILL | 条目 1 | `src/git.ts:313-321`：`:316` `signalGroup(child.pid,'SIGTERM')`，`:318-320` 隔 `PUSH_KILL_GRACE_MS`（`:259` = 2000）再 `SIGKILL`；`detached: true` 于 `:309` | ✓ |
| 掐的是子进程（含其后代） | 条目 1 / 额外禁止 | `src/git.ts:268-275` `process.kill(-pid, signal)`（进程组），`spawn(..., detached: true)`；实验 1 把 `-pid` 改成 `pid` 后 S3 报 `expected [1713360,1713361] to deeply equal []` | ✓ |
| 按失败处理，错误信息写明超时与时限 | 条目 1 | `src/git.ts:322-328` reject `new GitError(args, null, \`timed out after ${timeoutMs} ms: …\`)`；实测消息 `git push … failed (exit null): timed out after 200 ms:` | ✓ |
| 没给时限时行为不变 | 条目 1 | `src/git.ts:290-293` `if (timeoutMs === undefined) { await git(cwd, args); return; }` | ✓ |
| `run.ts` 7 处推送都带配置时限 | 条目 2 | `src/run.ts:1267`（补推）、`:1500`、`:2095`、`:2620`、`:3009`（`batchCleanup` 内，参数见 `:2906`，三处调用传值于 `:3540`、`:3609`、`:3665`）、`:3584`、`:3639` —— 共 7 处，`grep -n "await push("` 只有这 7 条 | ✓ |
| `follow.ts` 2 处推送都带配置时限 | 条目 2 | `src/follow.ts:744`、`:783` 传 `pushLimitMs`；值由 `:675-681` 的 `pushTimeoutMs` 从 `loadConfig(root).limits.push_timeout_secs * MS_PER_SEC` 得出（`:105` = 1000），在 `:827` 传入 | ✓ |
| 推送之后的记账不变 | 条目 2 | diff 里 7 + 2 处只改实参；`verdict.pushed` / `verdict.push_failed` 的 `rec.record` 文本（如 `src/run.ts:3008-3016`）与基线相同 | ✓ |
| 点名允许的 `test/config.test.ts` 加一行 | 条目 3 | `test/config.test.ts:137` `push_timeout_secs: 120,`（唯一一处改动，`-U0` 确认） | ✓ |
| 不改受保护路径 | 额外禁止 | R2 计数 0 行；`git log base..head -- test/acceptance` 只有 `5dee660 docs: issue v046-b68 task envelope` | ✓ |
| 只改 4 个 `src/` 文件 | 额外禁止 | diffstat 的 `src/` 只有 `follow.ts`、`git.ts`、`run.ts`、`schema/index.ts` | ✓ |
| 模板里不加真的键 | 额外禁止 | `git diff base..head -- templates/` 为空 | ✓ |
| 不给 fetch / ls-remote 加时限 | 额外禁止 | `git()`（`src/git.ts:26-48`）未动；`git.ts` 里除了 `push` 没有第二处 `setTimeout`/`kill` | ✓ |
| 不当场重试、不改补推条件与退出码 | 额外禁止 | diff 里没有重试逻辑；补推分支 `src/run.ts:1246-1290` 的条件文本未变 | ✓ |
| 不删/跳过测试，不改点名之外的断言 | 额外禁止 | 两个测试文件各只加 1 行（下方单列）；无删除行 | ✓ |
| 不为凑验收改注释或字面（铁律 26） | 额外禁止 | `scripts/mutation.ts`、`test/invariants.test.ts` 均无改动；改动只在新代码自带的 JSDoc | ✓ |
| 不新增依赖 | 额外禁止 | R2：依赖变化 0 项 | ✓ |
| 不变量数值变化 | 必填行 | 无（`test/invariants.test.ts` 未改） | — |
| 被改写或删去的断言 | 必填行 | 无被改写/删去的断言。新增两行：`test/config.test.ts:137`（条目 3 点名允许）、`test/schema.test.ts:60`（`validConfig` 的类型是 `CollieConfig`，`push_timeout_secs` 在输出类型里是必填；删掉这行 `npm run typecheck` 报 `test/schema.test.ts(44,3): error TS2741: Property 'push_timeout_secs' is missing`，所以它是补齐类型化夹具，不是断言改动）。后一个文件不在条目 3 点名的两个文件里，但它不是受保护路径、也没改断言，属于条目 1 必然带来的连带改动 | ✓ |

范围：diff 落在条目之内。`test/schema.test.ts` 是清单外多出来的文件，理由如上（类型检查强制），不是顺手重构。

## 情形与验收测试

| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 挂住的远端、`push_timeout_secs = 1`、队列 PASS | `new.test.ts` `S1: queue PASS, exit 0, one verdict.push_failed with "timed out", reviewer→run.finished < 60s` | 是：`code===0`、`queue.finished.batches[0].verdict==='PASS'`、恰好 1 条 `verdict.push_failed` 且 `error` 含 `timed out`、`reviewer.finished` 之后 < 60 秒。配置值 1 秒真的被用上（默认 120 秒或忽略时限都会让这条用例撞 180 秒超时） | 会。实验 5 把 `timeoutMs` 整条分支去掉，同一机制的 S3 在 30 秒超时失败；S1 的助手同样挂 600 秒，必然失败 |
| S2 立刻失败的远端 | `S2: one verdict.push_failed whose error has no "timed out"` | 是：队列确实跑了这一批（`queue.finished.batches[0].batch_id`）、恰好 1 条 `verdict.push_failed`、`error` 不含 `timed out` | 会。若把超时错误套到所有失败上，`not.toContain('timed out')` 失败 |
| S3 直接调 `push(…, 200)` | `S3: rejects with GitError mentioning "timed out" and 200 within 10s, no hanging child left` | 是：`GitError`、消息含 `timed out` 与 `200`、< 10 秒、调用返回后 /proc 里没有任何命令行带沙箱目录的进程 | 会，且三段都实测有效（实验 1、5）。唯一缺口是「SIGKILL 那一段」见 test_gaps 第 1 条 |
| S4 follow 带 7 秒时限 | `S4: follow --once pushes the local report commit with a 7000 ms limit` | 是：替身至少被调 1 次，每次 `args[0]===box.root`、`args[3]===7000` | 部分：去掉 `src/follow.ts:744` 的参数 S4 失败（实验 3）；去掉 `:783` 那处不失败（test_gaps 第 3 条） |
| K1 不写配置、本地裸仓库 | `keep.test.ts` `K1: verdict.pushed recorded, no verdict.push_failed, remote has the verdict commit` | 是：1 条 `verdict.pushed`，sha 等于 HEAD 且远端确实含它，无 `verdict.push_failed` | 属「保持」，与基线同级 |
| K2 缺省 120 / 0、负数、小数报错 | `new.test.ts` `K2: parseConfig of the template config…`；`keep.test.ts` 三条 `K2: push_timeout_secs = 0 / -5 / 1.5 → ConfigError` | 是：模板配置解析出 120；三种非法值都抛 `ConfigError` 且消息里带字段名（`.int()` 正是挡住 1.5 的那一条） | 属「保持」，且 1.5 一条确实守着 `.int()` |
| K3 推送失败后的做法不变 | `keep.test.ts` 三条 `K3: …` | 是：结论 PASS、退出码 0；下一次启动 HEAD 未变时补推成功；HEAD 变了记 `push_skipped`/`head_is_not_verdict` 且不推失败 sha | 属「保持」 |

## 做过的实验

每一轮实验前后都 `cmp` 过备份、`git diff --stat` 为空才继续；结束时 `git status --short` 只剩既有的 `?? node_modules`。

1. **撤掉进程组（`src/git.ts:271` 的 `process.kill(-pid, …)` 改成 `process.kill(pid, …)`）**，跑 `npx vitest run test/acceptance/v046-b68/new.test.ts -t S3`：失败，`AssertionError: expected [ 1713360, 1713361 ] to deeply equal []`。S3 的「不留挂住的子进程」确实守着整组信号。
2. **换一个忽略 SIGTERM 的远端助手（自写临时用例：`ext::` 助手在 `git-receive-pack` 分支 `trap '' TERM` 后死循环，`push(work,'origin','main',200)`）**：实现这一版——调用在 203 毫秒返回 `…timed out after 200 ms:`，之后每 100 毫秒查一次 /proc，19 次（约 1.9 秒）后残留归零，即宽限到点后 SIGKILL 生效。
3. **撤掉 SIGKILL 那一段（删 `src/git.ts:318-321`）**：`npx vitest run test/acceptance/v046-b68` 仍然 `12 passed`；同一个忽略 SIGTERM 的临时用例则失败，`leftover=[1717327] timeline=1,1,…`（60 次轮询后仍在），elapsed 6332ms。→ 验收测试没有守住规则的第二个阶段（test_gaps 1）。
4. **撤掉 `src/follow.ts:744` 的 `pushLimitMs`**：`S4` 失败。这一处是守住的。**改成撤掉 `:783`（分叉→rebase→再推）的那一个**：`S4` 通过，`test/follow.test.ts` `38 passed`（test_gaps 3）。
5. **让 `push` 忽略时限（`if (timeoutMs === undefined)` 改成 `if (true)`）**：`-t S3` 在 30074ms 撞超时失败，说明「掐掉子进程」这一行为被 S3 守住。
6. **撤掉 `src/run.ts:1267-1272` 补推处的第 4 个实参**：`npx vitest run test/acceptance/v046-b68/keep.test.ts` `7 passed`（test_gaps 2 的具体一例）。
7. **删掉 `test/schema.test.ts:60` 那一行**，跑 `npm run typecheck`：`test/schema.test.ts(44,3): error TS2741: Property 'push_timeout_secs' is missing…`。这一行是类型检查强制的。

## 结论与理由

条目 1~3 都做到了：配置项与缺省值、`push` 的可选毫秒时限与 SIGTERM→宽限→SIGKILL 的进程组信号、错误信息写明超时与毫秒数、`run.ts` 7 处 + `follow.ts` 2 处全部带上配置值，记账与补推条件一字未动；额外禁止一条没犯；点名之外的断言没有改动。

做实验没有查出实现与条目、情形对不上：进程组、SIGKILL 阶梯、时限真的被忽略时的失败路径都在实测中成立。留下的是测试侧的空白（`test_gaps` 三条）：SIGKILL 阶段、`run.ts` 除裁定推送之外的 6 处、`follow.ts` 分叉后再推的那一处，改坏了都不会有测试变红。按第 3 节，这不影响结论。

两点非阻塞观察，供 R2 与后续批次参考（不进 `gaps`）：
- 超时后 `killTimer`（`src/git.ts:318`）不随子进程退出而清掉，两秒后仍会 `process.kill(-pid, 'SIGKILL')`；子进程已被回收时（ESRCH）被吞掉，只有在极短窗口里 pid 被复用才可能误伤别的进程组。不属于本批次任何条目或情形的要求。
- `src/git.ts:304` 收集的 `stdout` 在超时分支没有用上，属无害的冗余。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b68",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "S3 / 条目 1 的「宽限之后 SIGKILL」没有用例守着：删掉 src/git.ts:318-321 的 killTimer 整段，npm test -- test/acceptance/v046-b68 仍 12/12 通过；用一个 trap '' TERM 的 ext:: 助手跑 push(200ms)，删掉后调用返回 6 秒仍有助手进程活着（现版本约 1.9 秒被 SIGKILL 收掉）。建议补一条：远端助手忽略 SIGTERM，断言调用返回后数秒内 /proc 里没有残留进程。",
    "run.ts 除裁定提交推送（src/run.ts:2620，由 S1/S2 守着）之外的 6 处没有用例断言第 4 个参数：实测去掉 src/run.ts:1267-1272 补推处的时限实参，test/acceptance/v046-b68/keep.test.ts 仍 7/7 通过；src/run.ts:3009（batchCleanup）、:3584、:3639 同样没有任何用例走到。建议补一条用 vi.mock 记录 push 实参、走补推或收尾推送的用例。",
    "follow 的第二处推送（src/follow.ts:783，分叉→rebase 之后再推）没有被 S4 覆盖：去掉这一处的 pushLimitMs，S4 通过，test/follow.test.ts 38/38 也通过；S4 只走到 src/follow.ts:744「本地领先」那一条路径。"
  ],
  "reason": "条目 1~3 逐条做到（配置项与缺省 120、push 的可选毫秒时限与 SIGTERM→宽限→SIGKILL 的进程组信号、错误写明超时与时限、run.ts 7 处与 follow.ts 2 处全部带配置值、记账与补推不变），额外禁止一条未犯，点名之外无断言改动；实验证明进程组与 SIGKILL 阶梯实际有效。遗留的三处都是验收测试覆盖不到（撤掉实现不会有测试失败），按第 3 节记入 test_gaps，不影响通过。"
}
```
