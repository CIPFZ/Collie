---
schema_version: 1
run_id: r-20261211165320
batch_id: v046-b58
base_sha: 151d31444171cc41a70339eaf2e30eb8d71b6767
created_at: 2026-12-11T16:53:21.274Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b58：给 `ci.wait_timeout` 的 `head_sha` 补一条用例（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 3.5 里「R2 取证前先把 report 的 `head_sha` 与 `commits[]` 用 `git rev-parse` 展开成 40 位」那一段、3.6 的事件表里 `ci.wait_timeout` 那一行，与 16.35。`test/report-sha.test.ts` 加一组用例，`describe` 的标题是 `ci.wait_timeout head_sha (SPEC 3.5, v046-b58)`：假 worker 真提交并推送，汇报里 `head_sha` 写它那个代码提交的前 7 位；CI 一直回还在跑，等到超时（照 `test/exit-codes.test.ts` 的 `gives up at ci_wait_secs, journals ci.wait_timeout and treats the CI claim as unproven`：`box.ciPendingPolls` 设成 `Number.POSITIVE_INFINITY`，注入一个不真等的时钟）。
   断言：journal 里 `ci.wait_timeout` 的 `head_sha` 是那个提交的 40 位 sha；这一次运行确实走到了超时那条路——退出码 10、结论 FIX、没有 `reviewer.started`。把 `src/run.ts` 里 `ci.wait_timeout` 的 `head_sha` 改回 `report.head_sha`，这条用例必须失败。
2. 只加不改：不改任何已有断言，不动别的文件。R1 查过：`test/exit-codes.test.ts` 那一条只断言 `waited_secs` 与 `last_state`，不看 `head_sha`；没有别的用例断言 `ci.wait_timeout` 的 `head_sha`。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/report-sha.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "ci.wait_timeout head_sha (SPEC 3.5, v046-b58)" test/report-sha.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/report-sha.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b58/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b58` 为提交信息单独提交并推送该文件。
