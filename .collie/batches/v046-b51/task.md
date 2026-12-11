---
schema_version: 1
run_id: r-20261211071541
batch_id: v046-b51
base_sha: a1527affc2a384e5a6eb66d954c9c8d8c9b99002
created_at: 2026-12-11T07:20:23.704Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b51：真实运行器对 reviewer 只拿掉 MultiEdit、NotebookEdit；补 v046-b49 的测试缺口（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 11.2 里「工具白名单要同时传 `tools` 与 `allowedTools`」那一条与 SPEC 16.33。`src/runner/claude.ts`：给 reviewer 的 `disallowedTools` 改成只有 `MultiEdit`、`NotebookEdit`，**必须**与 `src/roles/reviewer.ts` 的 `FORBIDDEN_WRITE_TOOLS` 用同一份定义（导入它，或把它挪到两边都能导入的地方），不另写一份字面；不要造成循环导入。worker、测试 agent 仍不传 `disallowedTools`。那几行注释跟着改成现在的意思。
2. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/runner-claude.test.ts` 的 `reviewer options contain disallowedTools with Write and Edit`：改名为说清现在的行为，四条 `toContain` 换成一条 `toEqual(['MultiEdit', 'NotebookEdit'])`（不许只删掉两条 `toContain` 了事，那样就守不住「不多不少」）。
   R1 查过：`test/invariants.test.ts` 第 202 行只查 `claude.ts` 里有 `disallowedTools` 这个词，不受影响；`test/runner-claude.test.ts` 里 worker、tester 不带 `disallowedTools` 的两条照旧；K3、K4 守的那条路径现有代码已经做到，不用改 `src/run.ts`。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] `new ClaudeRunner(templateConfig(), { query })`（`query` 是记录调用的替身）以角色 `reviewer`、`allowedTools` 为 `Read`、`Glob`、`Grep`、`Bash`、`Write`、`Edit` 跑一次：传给 `query` 的 `options.disallowedTools` 恰好是 `['MultiEdit', 'NotebookEdit']`（次序相同）
- S2 [新] 同 S1，但 `allowedTools` 是模板配置里 reviewer 的工具（没有写工具）：`options.disallowedTools` 恰好是 `['MultiEdit', 'NotebookEdit']`
- K1 [保持] S1 那一次：`options.tools` 与 `options.allowedTools` 都恰好是那六个工具、次序相同
- K2 [保持] 同样的办法以角色 `worker`、以角色 `tester` 各跑一次：`options` 里都没有 `disallowedTools` 这个键
- K3 [保持] 沙箱的配置里 reviewer 的工具加上 `Write`、`Edit`（已提交）；假 worker 如实；假 reviewer 往**主仓库**根写一个新文件 `stray.txt`，然后以错误结束（场景用 `error`，不给 `result`）；单批次跑一次：退出码 20；journal 里有一条 `escalated`，它的 `reason` 以 `reviewer_touched_main_tree` 开头并含 `stray.txt`；运行结束后 `stray.txt` 仍然存在
- K4 [保持] 同 K3 的配置，假 reviewer 在主仓库里已被跟踪的 `SPEC.md` 末尾加一行，然后正常结束，`result` 的 `finalText` 是一段没有 JSON 块的文字（结论解析不了）：退出码 20；journal 里有一条 `escalated`，它的 `reason` 以 `reviewer_touched_main_tree` 开头并含 `SPEC.md`；运行结束后主仓库里 `SPEC.md` 的内容与运行之前相同

## 本批次接口

- `ClaudeRunner`（`src/runner/claude.ts`）的构造是 `new ClaudeRunner(config, { query })`；替身 `query` 怎么写、怎样拿到传进去的 `options`、`run` 的参数怎么造，照 `test/runner-claude.test.ts` 开头的 `opts`、`success`、`scripted` 与 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 一组
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`workerScene`、`honestClaims`、`fooledReviewerScene`（照着写假 reviewer 的场景）；改沙箱配置里 reviewer 的工具：`box.read('.collie/collie.toml')`，把 `[agent.reviewer]` 一节的 `allowed_tools` 那一行换掉，`box.write` 写回并 `box.commitAll`
- 假运行器的场景（`src/runner/fake.ts` 的 `FakeScene`）：要么给 `result`（`RunResult`，最终文字在 `finalText`），要么给 `error`（一个 `Error`，表示崩溃）；`effect` 在结束之前执行，可以写文件（主仓库用 `box.root`）

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b51` | exit 0 |

`test/acceptance/v046-b51/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`templates/collie.toml`、`SPEC.md`、`AGENT-reviewer.md`、`CONSTRAINTS.md`、`ROLES.md`）
- 改动 `bash_deny` 的处理、`tools` 与 `allowedTools` 的传法、worker 与测试 agent 的选项；改 `src/run.ts`
- `runReviewer` 拒绝的清单与运行器拿掉的清单分成两份字面
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b51/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b51` 为提交信息单独提交并推送该文件。
