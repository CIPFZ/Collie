我已读完 task、diff、SPEC 16.32、验收测试和 `report` 的调用路径，下面是裁决。

# 批次 v046-b50 审核

## 读了什么
- `task.md`（条目 2 个、情形 S1/S2/K1/K2、接口、额外禁止）
- `git log` / `git diff 2f310a7..906f790 -- . ':(exclude).collie/batches'`：共两个提交。`a755838 docs: issue v046-b50 task envelope` 放入了 `test/acceptance/v046-b50/` 的三个文件；`906f790` 只改了 `src/view.ts`（+15 行）
- `SPEC.md` 16.32 全节（重点读最后一段）
- `src/view.ts` 中 `projectWhyAttempt`（约 1066–1086 行）和 `formatWhy` reviewer 一段（1463–1480 行）
- `src/cli.ts:702-712`（`why`）、`src/cli.ts:764-766`（`report`），确认 `report` 每个批次那一段用的也是 `formatWhy(projectWhy(...))`
- `src/run.ts:2340-2352`：确认 `reviewer.verdict` 事件只在 `test_gaps` 非空时才带这个键
- `test/acceptance/v046-b50/{MAP.md,new.test.ts,keep.test.ts}`

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| `reviewer.verdict` 事件带 `test_gaps` 时，`projectWhy` 那次 attempt 的 `reviewer` 带 `testGaps` | 条目 1 | `src/view.ts:1084` `...testGapsOf(reviewerEvent),`；`src/view.ts:129-133` `testGapsOf` 只在过滤后数组非空时返回 `{ testGaps: gaps }`，其余情况返回 `{}` | ✓ |
| `formatWhy` 在 reviewer 那一行**之后**多一行 `test_gaps: <JSON.stringify 的数组>` | 条目 1、SPEC 16.32 | `src/view.ts:1472` 先 push `reviewer: ...`，紧接着 `:1474-1476` `lines.push(\`test_gaps: ${JSON.stringify(a.reviewer.testGaps)}\`)` | ✓ |
| 没有 `test_gaps` 时文字和 JSON 一个字节都不变（键不出现） | 条目 1、额外禁止 2 | 用的是展开 `{}`，不是 `testGaps: undefined`，所以 JSON 里不出现这个键；文字一行只在 `testGaps !== undefined && length > 0` 时才加。其余代码没动 | ✓ |
| `report` 跟着变，不单独改 | 条目 1 | `src/cli.ts:764-766` `whyTexts.set(bid, formatWhy(whyProj))`，用的是同一个函数；`cli.ts` 没改 | ✓ |
| 签名不变：`loadRuns`、`projectWhy`、`formatWhy` | 接口 | diff 没碰这三个签名，只在 `WhyAttempt.reviewer` 上多了可选字段 `testGaps?: string[]`（`src/view.ts:876-877`） | ✓ |
| 不改别的文件；不改 `src/view.ts` 之外的 `src/` | 条目 2、额外禁止 1 | worker 提交 `906f790` 的 stat 只有 `src/view.ts` | ✓ |
| 不改判定、事件和它们的字段 | 额外禁止 1 | `run.ts`、`gate.ts`、`schema` 都没改；view 只读事件 | ✓ |
| 不改受保护路径 | 额外禁止 1 | `test/acceptance` 只出现在信封提交 `a755838` 里，worker 提交没碰 | ✓ |
| 不删、不跳过测试，不改写已有断言 | 条目 2、额外禁止 3 | diff 里没有任何已有测试文件 | ✓ |
| 不为了过验收而改注释或字面（铁律 26） | 额外禁止 4 | 新增注释只是说明性的 SPEC 引用，没有改动已有注释或字面 | ✓ |
| 不拉真实 runner 或网络、不用 git 全局配置、不加依赖 | 额外禁止 5 | worker 没加测试，没改 `package.json` | ✓ |
| 范围：没有顺手的重构或改名 | 第 2 节 | 15 行新增全部服务于本条目 | ✓ |
| 变异清单 `scripts/mutation.ts` | 第 2 节 | 没改 | ✓ |
| 不变量数值变化 | — | 无（`test/invariants.test.ts` 没改） | — |
| 被改写或删去的断言 | — | 无 | — |

补充一点：`testGapsOf` 会把非字符串元素过滤掉，过滤后为空也不出这个键。事件经 schema（`src/schema/index.ts:474` 规定是 `z.array(z.string())`）和 `run.ts:2352`（只在非空时写入）两道把关，正常运行里不会出现空数组或非字符串，所以这个过滤不会改变任何现有输出。

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new.test.ts `S1: formatWhy has a line exactly ...` | 是。把文字按行切开后 `toContain('test_gaps: ["S2 只断言了不报错"]')`，是整行精确匹配。假 reviewer 的结论带 `test_gaps`，走的是真实的 `box.run` → 事件 → `loadRuns` 这条路 | 会失败：删掉 `view.ts:1474-1476` 就没有这一行；删掉 `:1084` 的展开，`testGaps` 是 undefined，这一行同样不出现 |
| S2 | new.test.ts `S2: JSON.stringify(projectWhy) contains "testGaps":[...]` | 是，精确子串，含键名和数组 | 会失败：删掉 `:1084` 的展开就没有这个键 |
| K1 | keep.test.ts `K1: no line starting with test_gaps: ...` | 是。断言没有以 `test_gaps:` 开头的行、JSON 里没有 `testGaps`；还有一条健全性断言确认 reviewer 真的跑了（`reviewer: PASS` 那一行存在），避免空跑也能通过 | 会失败：要是实现无条件输出 `testGaps: []` 或总是加那一行，这条就失败 |
| K2 | keep.test.ts `K2: formatWhy has a line starting with reviewer: PASS` | 是 | 会失败：要是新行替换掉了 reviewer 那一行，这条就失败 |

另外说明一点，不算情形缺口：SPEC 说新行在 reviewer 那一行「之后」，S1 只断言「有这一行」，没断言它紧跟在 reviewer 行后面。情形 S1 本身也只写了「有一行恰好是」，所以测试和情形是一致的；实现上的位置已经由 `view.ts:1472-1476` 的代码顺序核对过。

## 结论与理由
两个条目都做到了：新键和新行只在 `test_gaps` 非空时出现，没有时输出不变；`report` 通过同一个 `formatWhy` 跟着变。改动只在 `src/view.ts`，额外禁止一条都没犯，没有改动已有测试或断言。四条情形的验收测试都直接断言了情形写的结果，把对应行为拿掉都会失败。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b50",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "src/view.ts 在 test_gaps 非空时给 reviewer 加 testGaps 键，并在 reviewer 那一行之后加 test_gaps 行；没有时输出不变，report 通过同一个 formatWhy 跟着变。改动只在 view.ts，没有犯额外禁止，验收测试能守住 S1/S2/K1/K2。"
}
```
