# 批次 v046-b53 审核

## 读了什么
- 本批次 `task.md`（条目、情形、接口、额外禁止）。
- `git log --format='%h %s' e77e502..a5687a9`：一共两个提交，`f5a58bd docs: issue v046-b53 task envelope` 和 `a5687a9 verify: head_sha expanded …`。
- `git diff --stat`：worker 的提交只改了 `src/run.ts`（+12/−7）。`test/acceptance/v046-b53/` 的三个文件只出现在信封提交 `f5a58bd` 里，`git log … -- test/acceptance` 列出的也只有这一个信封提交。
- `src/run.ts` 的 diff 全文，第 2085–2135 行（第 2、3 步校验和 `resolvedHead` 的来源），第 236–262 行（`withHeadWorktree`）。用 `grep` 查了 `report.head_sha|resolvedHead|headSha` 的所有出现位置，也查了 `head_sha：`、`rule9_same_head` 在 `src/run.ts` 里的位置（第 521 行，第 3533–3572 行）。
- `src/evidence.ts` 只 grep 了 `headSha`，看到第 209 行 `const headSha = await revParse(root, input.headSha);`。
- `test/acceptance/v046-b53/MAP.md`、`new.test.ts` 读了全文，`keep.test.ts` 读了 K1 的后半段到 K4。
- SPEC 第 345–360 行（3.5 讲展开成 40 位的那一段）、第 3408–3425 行（16.34）。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 三步校验之后用第 3 步算出的 40 位 sha | 条目 1 | `src/run.ts:2109` `const resolvedHead = await revParse(root, report.head_sha)…`；`src/run.ts:2132` `const headSha = resolvedHead;` | ✓ |
| 建 reviewer 工作目录用它 | 条目 1 | `src/run.ts:2135` `withHeadWorktree(root, batchId, headSha, …)` | ✓ |
| `collectEvidence` 的 `headSha` 用它 | 条目 1 | `src/run.ts:2157` `headSha,` | ✓ |
| `ci.wait_timeout` 的 `head_sha` 用它 | 条目 1 | `src/run.ts:2173` `head_sha: headSha,` | ✓ |
| `ci.resolved` 的 `head_sha` 用它（两处） | 条目 1 | `src/run.ts:2186`、`src/run.ts:2200` `head_sha: headSha,` | ✓ |
| `reviewer.started` 的 `head_sha` 用它 | 条目 1 | `src/run.ts:2277` `head_sha: headSha,` | ✓ |
| 交给 reviewer 的输入里的 `head_sha` 用它 | 条目 1 | `src/run.ts:2294` `head_sha: headSha,` | ✓ |
| 第 2132 行之后不再有 `report.head_sha` | 条目 1 | `grep -n report.head_sha src/run.ts` 只剩第 1987、1989、2094、2103、2109、2114、2123 行，都在三步校验之内 | ✓ |
| 三步校验和报错文字不变 | 条目 1、额外禁止 | diff 只有一个 hunk，从第 2126 行开始，在第 3 步之后；第 2103 行 `is not a descendant of base_sha`、第 2123 行 `is not an ancestor of HEAD` 都没动 | ✓ |
| 不改别的文件，不碰 `src/run.ts` 之外的 `src/` | 条目 2、额外禁止 | worker 提交 `a5687a9` 的 stat 只有 `src/run.ts` | ✓ |
| `rule9_same_head` 仍然拿 `ci.resolved` 的 `head_sha` 比较 | 额外禁止 | 判定在第 3531–3572 行，不在 diff 里；第 521 行 `info.ciResolvedHeadSha` 也没动 | ✓ |
| `buildReviewerPrompt`、`claims.commits[]` 不动 | 条目 2 | diff 里没有这两处 | ✓ |
| 受保护路径 | 额外禁止 | 只有信封提交动了 `test/acceptance`，worker 提交没碰 | ✓ |
| 不删、不跳过测试，不改断言 | 额外禁止 | worker 提交里没有测试文件 | ✓ |
| 没有为了凑验收命令改注释或字面 | 额外禁止 | 新加的只有第 2129–2131 行这段说明注释 | ✓ |
| `scripts/mutation.ts` | 第 2 节 | 不在 diff 里 | 无改动 |
| 不变量数值变化 | — | `test/invariants.test.ts` 不在 diff 里 | 无 |
| 被改写或删去的断言 | — | worker 提交没改测试文件 | 无 |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new `S1: …` | 是：退出码 0；`ci.resolved`、`reviewer.started` 每一条的 `head_sha` 都是 `full`，并且两种事件都断言了至少有一条 | 会（实验 1、B、C） |
| S2 | new `S2: …` | 是：`formatWhy` 的行里有 `head_sha: ${full}` | 会（实验 1、B） |
| S3 | new `S3: …` | 是：范围里的 base 取 `batch.selected` 的 40 位；`git log`、`git diff` 两行逐字比对 | 会（实验 1、A） |
| S4 | new `S4: …` | 是：断言了 `attempt: 2`、有 `- 规则 9` 行，以及 `- head_sha：${full}` | 会（实验 1、C） |
| S5 | new `S5: …` | 是：`run.finished` 恰好 2 条，worker 恰好被调了 2 次；`escalated` 的 reason 是 `rule9_same_head`，`head_sha` 是 full；退出码 20；backlog 那一行是 `blocked` | 会（实验 1、C） |
| S6 | new `S6: …` | 同 S5，只是前后两次的长短反过来 | 会（实验 1、C） |
| K1 | keep `K1: …` | 是 | 保持项，现在的行为下通过 |
| K2 | keep `K2: …` | 是：每一次查 CI 的 `head_sha` 参数都等于 full，并且至少查过一次 | 保持项（`evidence.ts:209` 自己会展开） |
| K3 | keep `K3: …` | 是：`claim.mismatch` 的 field 和 actual、退出码 10、FIX、没有 `reviewer.started`、没有 `escalated` 都断言了 | 保持项 |
| K4 | keep `K4: …` | 是：退出码 20，`escalated.reason` 里有 `is not a descendant of base_sha` | 保持项 |

情形本身都守住了。条目 1 点名的 `ci.wait_timeout` 不在任何一条情形里，没有测试守着它（见实验 F）。

## 做过的实验
每一次改动前都备份到 `.scratch/run.ts.bak`，跑完拷回去。最后用 `git status --short` 确认只剩 `?? .scratch/` 和原来就有的 `?? node_modules`。

1. **整体撤掉**：把 `src/run.ts:2132` 改成 `const headSha = report.head_sha;`，跑 `npx vitest run test/acceptance/v046-b53`，结果 `Tests  6 failed | 4 passed (10)`，S1–S6 全部失败。
   - 跑完这一次我忘了还原，紧接着做的第一次「只撤 reviewer 输入」是叠在这个改坏的状态上跑的，结果作废，后面的 A 是还原后重做的。
2. **A. 只撤 reviewer 输入**：`src/run.ts:2294` 改回 `report.head_sha`，结果 `× S3`，`Tests 1 failed | 9 passed`。
3. **B. 只撤 `reviewer.started`**：`src/run.ts:2277`，结果 `× S1`、`× S2`，`Tests 2 failed | 8 passed`。
4. **C. 只撤两处 `ci.resolved`**：`src/run.ts:2186`、`src/run.ts:2200`，结果 `× S1`、`× S4`、`× S5`、`× S6`，`Tests 4 failed | 6 passed`。
5. **D. 只撤工作目录那一处**：`src/run.ts:2135`，结果 `Tests 10 passed (10)`。
   - `git worktree add` 收到短 sha 也一样能检出，外面看不出任何差别，所以这不算测试缺口。
6. **E. 只撤 `collectEvidence` 那一处**：`src/run.ts:2157`，结果 `Tests 10 passed (10)`。
   - `src/evidence.ts:209` 自己会先 `revParse(root, input.headSha)`，行为不变，也不算缺口。
7. **F. 只撤 `ci.wait_timeout`**：`src/run.ts:2173`，跑本批次验收测试，再加上所有提到 `ci.wait_timeout` 的测试文件（`test/exit-codes.test.ts`、`test/schema.test.ts`），结果 `Tests 122 passed (122)`。
   - 实现是对的，但改坏之后没有任何测试失败，所以记一条 test_gap。

## 结论与理由
条目 1 点名的 7 处（含 `ci.resolved` 的两处）都换成了第 3 步算出的 40 位 sha。三步校验、报错文字、规则 9 的判定都没有动，worker 只改了 `src/run.ts`，没有超出范围，也没有改断言。

S1–S6 的验收测试断言的都是情形写的结果，逐处撤掉实现时，对应的用例都会失败。唯一守不住的是 `ci.wait_timeout` 的 `head_sha`：它不在情形里，现有测试也查不出来。这一条记进 test_gaps，不影响结论。

结论：PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b53",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "条目 1 点名的 ci.wait_timeout 事件的 head_sha（src/run.ts:2173）没有测试守着：把它改回 report.head_sha 后，test/acceptance/v046-b53、test/exit-codes.test.ts、test/schema.test.ts 全部通过（122 passed）。S1–S6 都没有造出「汇报写短 sha 并且 CI 等待超时」的情形，需要补一条：短 sha 加 CI 一直 pending、等到超时，断言 ci.wait_timeout.head_sha 是 40 位。"
  ],
  "reason": "条目 1 要求的 7 处都换成了第 3 步 rev-parse 得到的 40 位 sha；三步校验、报错文字、rule9 判定都没动，worker 只改了 src/run.ts。逐处撤掉实验确认 S1–S6 能守住各自的行为，只有 ci.wait_timeout 一处没有测试守着，已记入 test_gaps。"
}
```
