# MAP — v046-b65

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: exit 0; journal has the tester tool.denied between tester.started and tester.finished` |
| S2 | 新 | new.test.ts | `S2: journal has the reviewer tool.denied between reviewer.started and reviewer.finished` |
| S3 | 新 | new.test.ts | `S3: formatWhy has both tool.denied lines; collie show lists both commands in the tool.denied section` |
| S4 | 新 | new.test.ts | `S4: progress title says reviewer 未跑 and not reviewer 原判` |
| K1 | 保持 | keep.test.ts | `K1: journal has the worker tool.denied and collie show lists it` |
| K2 | 保持 | keep.test.ts | `K2: batch with scenarios, no role emits tool.denied: journal and formatWhy have none` |
| K3 | 保持 | keep.test.ts | `K3: progress title is FIX（reviewer 原判 PASS，规则 6 降级）` |

## 搭法与假定

- 沙箱用 `test/support/sandbox.ts` 的 `Sandbox`。带情形的批次：拷入 `AGENT-tester.md`，把 `docs/backlog.md` 换成带「情形：」「接口：」的版本，提交并推送；配置里的测试 agent 用模板自带的 `[agent.tester]`。红检查经 `CliDeps.redCheck` 注入一个通过的假实现（同 `test/tester-step.test.ts`）。
- 假测试 agent 在工作区写 `test/acceptance/v99-b01/` 下的 `new.test.ts`、`keep.test.ts`、`MAP.md` 三个文件。
- 各角色在 `effect` 里经 `ctx.opts.onEvent` 发事件。
- `collie show` 里的「`tool.denied` 那一段」：从输出里的 `tool.denied (` 开始往后的部分（`src/cli.ts` 现有的段标题是 `tool.denied (<个数>)`）。
- `progress.md` 里「这一条的标题」：以 `### v99-b01 · ` 开头的那一行。
- S4：CI 回 `failure` 用 `Sandbox.ciConclusion = 'failure'`（与 `rule9-same-head.test.ts` 的假 fetch 等价）。另外断言了 `reviewer.skipped` 存在、没有 `reviewer.started`、`run.finished` 是 FIX / 规则 9，以确认走的是情形里的那条路。

## K3 的写法

「reviewer 跑过，结论又被规则 6 降级」在端到端的运行里搭不出来：reviewer 之前的预裁定（SPEC 16.29）和之后的裁定，用的证据（`collected.evidence`）和 claims 都一样，规则 6 一旦命中，预裁定就会跳过 reviewer。所以 K3 直接调 `src/progress.ts` 的 `renderEntry`，传入一条 reviewer 跑过之后的条目（original PASS、final FIX、rule 6、downgraded），并断言标题行。条目以不带标注的常量经 `as unknown as ProgressEntry` 传入；假定实现若给 `ProgressEntry` 加了「reviewer 是否跑过」的标记，不带这个标记就表示 reviewer 跑过（即现有调用方的行为）。

## 写不成测试的情形

无
