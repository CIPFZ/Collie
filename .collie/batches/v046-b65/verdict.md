# 批次 v046-b65 审核

## 读了什么
- `.collie/batches/v046-b65/task.md`，全文读过。
- 提交：`git log afa9bea..b4de616`。范围内有两个提交：`9cc54ea docs: issue v046-b65 task envelope`，和 worker 的 `b4de616`。
- diff：`git diff afa9bea..b4de616 -- . ':(exclude).collie/batches'`，改了 5 个文件：`src/progress.ts`、`src/run.ts`，以及 `test/acceptance/v046-b65/` 下的三个文件。
- `src/run.ts`：读了 176–200（新函数 `recordToolDenied`）、1455–1475、1615–1630、1850–1862、2060–2075、2255–2300、2380–2410、2530–2585、2640–2665。
- `src/progress.ts`：读了 20–80。
- SPEC：16.41（3800–3805）；第 737 行附近关于 `tool.denied` 的那句。
- 验收测试：`test/acceptance/v046-b65/MAP.md` 和 `new.test.ts` 读了全文，`keep.test.ts` 读了 60–184。
- 用 grep 查了：`writeProgress` 的四处调用、`onTesterEvent` 和 `runReviewer(` 的调用点、仓库里出现「reviewer 原判 / reviewer 未跑」的地方、用到 `reviewer.skipped` 的测试文件。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 测试 agent 的回调把 `tool.denied` 记进 journal | 条目 1 | `src/run.ts:1624-1628` 是 `onTesterEvent: (_attempt, event) => { appendStream(...TESTER_STREAM_FILE_NAME); recordToolDenied(rec, event); }`。`onTesterEvent` 在 src 里只有这一个调用点 | ✓ |
| reviewer 的回调把 `tool.denied` 记进 journal | 条目 1 | `src/run.ts:2293-2297` 的 `reviewerOnEvent` 先调 `appendStream(...REVIEWER_STREAM_FILE_NAME)`，再调 `recordToolDenied(rec, event)`。`runReviewer(` 只有 2299 这一处 | ✓ |
| 字段取法与 worker 相同，字段不变 | 条目 1、额外禁止 | worker 原来的内联代码被原样抽成 `src/run.ts:184-198` 的 `recordToolDenied`：字段还是 role/tool/command/pattern，缺省值还是 'unknown'/'unknown'/''/''。worker 回调在 `src/run.ts:1859` 改成调这个函数，`monitor.onEvent()` 还在它前面 | ✓ |
| 事件流文件照旧写 | 条目 1 | 两处 `appendStream` 都没动，新加的调用排在它们之后 | ✓ |
| reviewer 被跳过且结论被降级时，标题写 `<结论>（reviewer 未跑，规则 <N> 降级）` | 条目 2 | `src/progress.ts:51-52`：`entry.reviewerSkipped === true ? \`${decision.final}（reviewer 未跑，规则 ${String(decision.rule)} 降级）\``。`src/run.ts:2575` 只在 `reviewerSkipped` 为真时传入 `{ reviewerSkipped: true }`，这个变量在 2389 由 `outcome.skipped` 赋值；2270 的 `reviewer.skipped` 也只在这一条路上记 | ✓ |
| reviewer 跑过的运行，标题一个字不变 | 条目 2、额外禁止 | `src/progress.ts:53` 保留了原来的模板。reviewer 跑过时 run.ts 不传这个标记。另外三处 `writeProgress`（1464、2068、2654）都没改，传参和原来一样 | ✓ |
| 只改 `src/run.ts`、`src/progress.ts` | 条目 3、额外禁止 | diff 里没有别的 src 文件，也没有别的测试文件 | ✓ |
| 受保护路径 | 额外禁止 | `git log -- test/acceptance` 只列出信封提交 `9cc54ea` | ✓ |
| 没有为凑验收命令改注释或字面 | 额外禁止 | 新加的注释只是说明 SPEC 出处 | ✓ |
| 变异检查的清单 | 第 2 节 | `scripts/mutation.ts` 没有改动 | ✓ |
| 不变量数值变化 | — | 无（`test/invariants.test.ts` 没有改动） | ✓ |
| 被改写或删去的断言 | — | 无 | ✓ |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new.test.ts `S1: …tester tool.denied…` | 是。断言了退出码 0、只有一条、四个字段，以及它排在 tester.started 与 tester.finished 之间 | 会（实验 1） |
| S2 | new.test.ts `S2: …reviewer tool.denied…` | 是。断言了 role、command、pattern，以及它排在 reviewer.started 与 reviewer.finished 之间 | 会（实验 2） |
| S3 | new.test.ts `S3: …` | 是。formatWhy 里有两行分别以这两条命令开头；show 的 `tool.denied (` 段里列着两条命令 | 会（实验 1、2） |
| S4 | new.test.ts `S4: …` | 部分是。断言了 reviewer.skipped、规则 9、标题里有「reviewer 未跑」、没有「reviewer 原判」，但没有断言 `（reviewer 未跑，规则 9 降级）` 的完整写法 | 拿掉标记会失败（实验 3）；把标题里的规则号去掉不会失败（实验 4） |
| K1 | keep.test.ts `K1` | 是 | 不受本批次影响 |
| K2 | keep.test.ts `K2` | 是 | — |
| K3 | keep.test.ts `K3` | 是。直接用 `renderEntry` 断言完整标题。MAP 里说明了端到端搭不出这条路，理由成立 | 把三元判断写反会失败 |

## 做过的实验
改之前先把 `src/run.ts` 和 `src/progress.ts` 备份到 `.scratch/`。每次实验做完都拷回去，并用 `git diff --stat` 确认是空的。

1. 删掉 `src/run.ts:1627-1628`（tester 回调里的 `recordToolDenied`），跑 `npx vitest run test/acceptance/v046-b65`。结果：`× S1 …`、`× S3 …`，`Tests 2 failed | 5 passed (7)`。改动已还原。
2. 删掉 `src/run.ts:2296-2297`（reviewer 回调里的 `recordToolDenied`），跑同一组测试。结果：`× S2 …`、`× S3 …`，`Tests 2 failed | 5 passed (7)`。改动已还原。
3. 删掉 `src/run.ts:2575` 的 `...(reviewerSkipped ? { reviewerSkipped: true } : {})`，跑同一组测试。结果：`× S4 …`，`Tests 1 failed | 6 passed (7)`。改动已还原。
4. 把 `src/progress.ts:52` 改成 `` `${decision.final}（reviewer 未跑）` ``，去掉了「规则 N 降级」。跑了 `test/acceptance/v046-b65`、`test/progress.test.ts`、`test/rule9-same-head.test.ts`，结果 `Tests 18 passed (18)`。又跑了用到 `reviewer.skipped` 的 scenario-a/d/l/m、acceptance v046-b43/b45、queue-deferred-pause，结果 `Tests 46 passed (46)`。说明条目要求的这种写法没有测试守着。改动已还原。
5. 看实际写出的标题：临时复制一份 S4，把 `toBeDefined` 换成 `toBe("SHOWME")`，看测试报出的值。结果是 `Received: "### v99-b01 · r-20261019120000 · FIX（reviewer 未跑，规则 9 降级）"`，和条目要求的格式一个字不差。临时文件已删。

最后一次 `git status --short` 只有 `.scratch/` 和 `node_modules`，实现文件都已还原。

## 结论与理由
两个条目都做到了。
- **`tool.denied`：** worker 原来的那段代码被原样抽成函数，测试 agent 和 reviewer 的回调各调一次。字段、默认值、事件流文件的写入都没变。
- **`progress.md` 的标题：** 只有 reviewer 被跳过的那条路会带上标记，reviewer 跑过的运行标题不变，其他几处写 progress 的地方也没动。

diff 没有超出范围，额外禁止一条没犯，已有断言一条没改。撤掉任何一处实现，验收测试都会变红。

剩下一个测试的缺口：S4 没有断言标题的完整写法（实验 4）。这条写进 `test_gaps`，不影响 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b65",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "S4（new.test.ts 'S4: progress title says reviewer 未跑 and not reviewer 原判'）只断言标题里有「reviewer 未跑」、没有「reviewer 原判」，没有断言条目 2 要求的完整写法 `FIX（reviewer 未跑，规则 9 降级）`：把 src/progress.ts:52 改成 `${decision.final}（reviewer 未跑）`、去掉规则号后，本批次验收测试和其他所有用到 reviewer.skipped 的测试都照样通过（共 64 条）。"
  ],
  "reason": "两个条目都做到了，范围和额外禁止都没犯，撤掉任何一处实现验收测试都会变红；只有 S4 没守住标题的完整格式，记为 test_gaps。"
}
```
