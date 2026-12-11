# 批次 v046-b64 审核

## 读了什么
- `.collie/batches/v046-b64/task.md`（全文）。
- `git log` / `git diff --stat e9174815..bffbbe0 -- . ':(exclude).collie/batches'`：只有两个提交，`7a409e2 docs: issue v046-b64 task envelope` 和 `bffbbe0 test: …`。改动只有一个文件：`test/queue-deferred-pause.test.ts`，新增 410 行。
- `test/queue-deferred-pause.test.ts` 第 1–410 行，逐行读过。
- `SPEC.md` 16.36（3735–3746 行）、16.40（3790–3797 行）。
- `src/run.ts` 3230–3470 行：`finishQueue`、`pendingTestGaps`，以及审计不符、放行判定、`rule9_twice`、`limit` 这几条路；另外 grep 了 3470–3600 行里各处 `return finishQueue(...)`，即 blocked、evidence_unavailable、rule9_same_head、fix_max 这四条路。
- 工作区里 `.collie/batches/v046-b64/task.md` 显示有改动。这是 R2 为第 2 轮写进来的信封，不是我改的，也不在取证范围内。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 新建 `test/queue-deferred-pause.test.ts`，describe 标题照写 | 条目 1 | `test/queue-deferred-pause.test.ts:257` `'queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)'` | ✓ |
| 先让一批以「只带 `test_gaps`」PASS | 条目 1 | `:188-190` `aPassesWithTestGaps` 用的是 `reviewerScene(A, { testGaps: A_TEST_GAPS })`，gaps 为空；`:221` 断言 A 没有 `queue.gate_passed`；`:225` 断言 A 的 reasons 为 `['test_gaps']` | ✓ |
| 审计不符：多一个工具 | 条目 1 | `:145-149` 的 tools 比白名单多一个 `Exec`；`:277` 用了 `extraTool: true`；`:283` 断言 `audit.result` 含 `mismatch`；`:284-288` 断言 exit 30、reason `paused`、B 自己的 pause 为 `['audit_mismatch']` | ✓ |
| 放行判定的别的理由：PASS 而 `gaps` 非空 | 条目 1 | `:295` `reviewerScene(B, { gaps: [...] })`；`:300` 断言 ownPause 为 `['gaps']`、exit 30；`:302-303` 断言两批都是 passed | ✓ |
| 规则 9 连续两批 | 条目 1 | `:309-317`：A、B 第一次都不推送（规则 9），第二次推送后 PASS，A 那次 PASS 只带 test_gaps；`:322-326` 断言两批都有 rule 9 降级；`:327-331` 断言 ownPause 为 `['rule9_twice']` | ✓ |
| `rule9_same_head` | 条目 1 | `:339-346`：CI 失败；B 重跑时复用同一个 head；`:351-356` 断言 escalated 恰好 1 条、batch_id=B、head_sha=首个 head；`:357` 断言 exit 20、reason `rule9_same_head` | ✓ |
| `evidence_unavailable` | 条目 1 | `:362-373`：CI 返回 500，且不推送；`:377-381` 断言 escalated 恰好 1 条，属于 B；`:382` 断言 exit 20 | ✓ |
| `fix_max` | 条目 1 | `:387-395`：B 连续三次 FIX（fix_max 缺省为 2）；`:399-404` 断言 escalated 为 fix_max、exit 20；`:406-407` 断言 A 是 passed、B 是 blocked | ✓ |
| 每条用例都断言：攒下的 pause 在 `queue.finished` 之前、reasons 为 `["test_gaps"]`、`paused_count` 算进去、退出码和 reason 与没攒时相同 | 16.40 | 共用断言 `:208-250`：`:224-225` A 的 pause 恰好 1 条，reasons 为 `['test_gaps']`；`:227` 在 B 开始之后；`:232` 在 finished 之前；`:233` 核 reason；`:238`/`:245` 核 paused_count 为 1 或 2；`:244` B 自己的 pause 排在 A 的前面（16.36 末两句） | ✓ |
| 不改 `src/`、不改受保护路径、不新建别的测试文件 | 额外禁止 | diff --stat 只有这一个新文件 | ✓ |
| 不改写或删去已有断言；新用例不能永远通过 | 额外禁止 | 没有改任何已有文件；把实现改坏后用例会变红，见实验 | ✓ |
| 不新增依赖 | 额外禁止 | 本批没有动 package.json，R2 也数得 0 项 | ✓ |
| 不变量数值变化 | — | 无（没有改 `test/invariants.test.ts`） | — |
| 被改写或删去的断言 | — | 无 | — |

## 做过的实验
每次实验前都先 `cp` 备份 `src/run.ts` 到 `.scratch/`，再用 `.scratch/mut.mjs` 改写，跑 `npx vitest run test/queue-deferred-pause.test.ts`，然后拷回备份。每轮开始前用 `cmp` 确认上一轮已经还原。

前六个实验用同一个办法：给 `finishQueue`（`src/run.ts:3254`）加一个参数 `flush`，然后在某一条路上传 `false`，也就是只有这条路不补记攒下的 pause。

1. 审计不符这条路（约 `:3349`）不补记 → `× audit mismatch on B …`，`Tests 1 failed | 5 passed`
2. 放行判定的别的理由（约 `:3374`）→ `× B PASS with gaps …`，`1 failed | 5 passed`
3. `rule9_twice`（约 `:3397`）→ `× rule 9 on both batches …`，`1 failed | 5 passed`
4. `rule9_same_head` → `× rule9_same_head on B …`，`1 failed | 5 passed`
5. `evidence_unavailable` → `× evidence_unavailable on B …`，`1 failed | 5 passed`
6. `fix_max` → `× fix_max on B …`，`1 failed | 5 passed`
7. 让 `fix_max` 在攒着 test_gaps 时错改成 reason `paused`、exit 30 → `× fix_max on B …`，`1 failed`
8. 审计不符这条路上，把补记攒下的 pause 挪到 B 自己的 pause 之前（次序反了）→ `× audit mismatch on B …`，`1 failed`
9. `finishQueue` 补记时不把它们算进 `pausedCount` → 6 条全部 `×`

还原后 `cmp` 结果一致，原样再跑一遍 `Tests 6 passed (6)`。`git status --short` 里只有 R2 写的 task.md 信封、`.scratch/` 和 `node_modules` 链接，`src/run.ts` 已经还原。

## 结论与理由
条目要求的 6 条结束路，每条正好一条用例，都按条目点名的参照搭法造出来了。每条用例除了守 16.40 要求的三件事（攒下的 pause 在 `queue.finished` 之前且 reasons 为 `["test_gaps"]`、`paused_count` 算进去、退出码和 reason 不变），还守了 16.36 里「当前这一批自己的 pause 排在攒下的之前」这一句。

逐条路改坏实现，每次都恰好是对应那条用例变红，没有一条是永远通过的。diff 只新增了这一个文件，没有改 `src/`，也没有改已有断言。验收测试方面我没有查出守不住的地方，所以 `test_gaps` 为空。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b64",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "6 条结束路各一条用例；逐条路去掉补记、改掉次序或计数后，都是对应那条用例变红。只新增了这一个测试文件，没有改 src/，也没有改已有断言。"
}
```
