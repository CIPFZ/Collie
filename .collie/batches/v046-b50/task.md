---
schema_version: 1
run_id: r-20261211065259
batch_id: v046-b50
base_sha: 2f310a7ea72c3df50a0dda1c45349de184841dc6
created_at: 2026-12-11T06:56:21.510Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b50：why 显示 reviewer 的 test_gaps（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 16.32 的最后一段。`src/view.ts`：`reviewer.verdict` 事件带 `test_gaps` 时，`projectWhy` 那次 attempt 的 `reviewer` 带 `testGaps`；`formatWhy` 在 reviewer 那一行之后多一行 `test_gaps: <JSON.stringify 的数组>`。
   没有时文字与 JSON 一个字节都不变（键不出现）。`report` 跟着变，不单独改。
2. 不改别的文件。R1 查过：`test/why.test.ts`、`test/report.test.ts` 里的 `reviewer.verdict` 事件都不带 `test_gaps`。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 沙箱默认配置，假 worker 如实，假 reviewer 的结论 `verdict` 是 `PASS`、`test_gaps` 是只有一条 `S2 只断言了不报错` 的数组，单批次跑一次：对这个批次 `formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行恰好是 `test_gaps: ["S2 只断言了不报错"]`
- S2 [新] S1 那一次运行：`JSON.stringify(projectWhy(…))` 里有 `"testGaps":["S2 只断言了不报错"]`
- K1 [保持] 同 S1，但假 reviewer 的结论不带 `test_gaps`：`formatWhy` 的文字里没有以 `test_gaps:` 开头的行；`JSON.stringify(projectWhy(…))` 里没有 `testGaps`
- K2 [保持] S1 那一次运行：`formatWhy` 的文字里有以 `reviewer: PASS` 开头的行

## 本批次接口

- `src/view.ts` 已有的导出，签名不变：`loadRuns(root)`、`projectWhy(runDataList, batchId, filterAttempt?)`、`formatWhy(proj)`；本批次起 attempt 的 `reviewer` 在 `test_gaps` 非空时多一个键 `testGaps`
- 沙箱与场景照 `test/acceptance/v046-b48/new.test.ts`（那里有回带 `test_gaps` 结论的假 reviewer）与 `test/acceptance/v046-b45/new.test.ts`（那里有 `projectWhy`、`formatWhy` 的用法）

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b50` | exit 0 |

`test/acceptance/v046-b50/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改动 `src/view.ts` 之外的 `src/` 文件；改任何判定、事件与它们的字段
- 改变没有 `test_gaps` 的运行的 `why` / `report` 输出哪怕一个字节（文字与 JSON 都算）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b50/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b50` 为提交信息单独提交并推送该文件。
