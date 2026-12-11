# 批次 v046-b58 审核

## 读了什么
- `git log --format='%h %s' base..head`：一共两个提交。`e70e07c docs: issue v046-b58 task envelope` 只加了 `.collie/batches/v046-b58/task.md`，`3bfad75 test: cover ci.wait_timeout head_sha …` 是 worker 的提交。
- `git diff --stat`（不含 `.collie/batches`）：只改了 `test/report-sha.test.ts`，+113 行、删 0 行。完整 diff 读过，新增内容在 `test/report-sha.test.ts:502-614`。
- `task.md` 全文，以及 SPEC 3.6 事件表 `ci.wait_timeout` 那一行（SPEC.md:400）、16.34 的 SPEC.md:3578、16.35（SPEC.md:3607-3610）。
- `src/run.ts:2109-2132`（`resolvedHead` 由 `revParse` 得到，再赋给 `headSha`）和 `src/run.ts:2150-2185`（`ci.wait_timeout` 的记录处）。
- `test/exit-codes.test.ts:177-200`，只 grep 了 `ciPendingPolls` 所在的行。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| describe 标题是 `ci.wait_timeout head_sha (SPEC 3.5, v046-b58)` | 条目 1 | report-sha.test.ts 新增段 `describe('ci.wait_timeout head_sha (SPEC 3.5, v046-b58)', …)` | ✓ |
| 假 worker 真的提交并推送 | 条目 1 | `sceneWithHead` 里有 `box.commitAll('feat: add feature with tests', cwd)` 和 `git(cwd, ['push', '-q', 'origin', 'main'])` | ✓ |
| 汇报里的 `head_sha` 写代码提交的前 7 位 | 条目 1 | `written = head.slice(0, 7)`，并断言 `expect(written).toHaveLength(7)`、`codeSha.startsWith(written)` | ✓ |
| CI 一直显示还在跑，时钟不真等 | 条目 1 | `box.ciPendingPolls = Number.POSITIVE_INFINITY`；`instantClock()` 的 `sleep` 只把 `t += ms`；通过 `box.run(runner, { clock: instantClock() })` 注入。用例实际耗时约 300ms | ✓ |
| journal 里 `ci.wait_timeout.head_sha` 等于那个提交的 40 位 sha | 条目 1 | `expect(timedOut?.head_sha).toBe(codeSha)`，另有 `toMatch(SHA40)` | ✓ |
| 确实走到了超时那条路：退出码 10、结论 FIX、没有 `reviewer.started` | 条目 1 | `box.run` 的返回值 `toBe(EXIT_CODES.FIX)`；`finished?.exit_code` 为 10、`verdict` 为 'FIX'；`reviewer.started` 的条数为 0；另外还断言了没有 `ci.resolved`、`last_state` 是 'pending' | ✓ |
| 把 run.ts 那一处改回 `report.head_sha` 时用例必须失败 | 条目 1 | 见实验 A：失败了 | ✓ |
| 只加不改，不动别的文件 | 条目 2 / 额外禁止 | diff 只改了一个文件，0 行删除 | ✓ |
| 不改 `src/`，不改受保护路径，不加依赖 | 额外禁止 | diff stat 里只有这一个测试文件 | ✓ |
| 用例不能写成永远通过 | 额外禁止 | 实验 A、B 都让它失败了 | ✓ |
| 不变量数值变化 | — | 无（没碰 `test/invariants.test.ts`） | ✓ |
| 被改写或删去的断言 | — | 无（0 行删除） | ✓ |
| 变异清单 `scripts/mutation.ts` | — | 没有改动 | ✓ |

## 做过的实验
- **A：撤掉被守的那一处。** 把 `src/run.ts:2173` 的 `head_sha: headSha,` 改成 `head_sha: report.head_sha,`，然后跑 `npx vitest run test/report-sha.test.ts`。结果：
  `× journals the 40-char sha when the report wrote a 7-char head_sha`，`Expected: "b3c91ecbc54b8320108cc202e12994e7a234b29f"`，`Received: "b3c91ec"`，`Tests 1 failed | 11 passed (12)`。
  对照用例（汇报本来就写 40 位）照样通过，这是应该的：两种写法下的值一样。试完用 cp 还原。
- **B：确认用例确实走的是超时路径。** 先用 cmp 确认上一次已经还原。把 `src/run.ts:2171` 的 `timedOut === true` 改成 `=== false`，跑同一个文件。结果两条新用例都失败：`expected undefined to be defined` 等，`Tests 2 failed | 10 passed (12)`。试完还原，`git status --short` 里只剩 `.scratch/` 和 `node_modules`。

## 结论与理由
条目 1 的每项要求都有对应的断言：40 位 sha、退出码 10、FIX、没有 `reviewer.started`。把被守的代码改回 `report.head_sha`，用例确实失败。条目 2 和额外禁止都没有违反：只在一个测试文件里加了内容，没有删也没有改任何已有断言。本批次没有「本批次情形」一节，所以没有单独的情形表。新加的用例守住了它名字里说的情形，没有发现测试守不住的地方。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b58",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "新加的一组用例在 7 位 head_sha、CI 一直 pending 直到超时的情形下，断言 ci.wait_timeout.head_sha 是 40 位、退出码 10、FIX、没有 reviewer.started；把 run.ts 改回 report.head_sha 时用例失败（实验 A）。只加不改，没有越界。"
}
```
