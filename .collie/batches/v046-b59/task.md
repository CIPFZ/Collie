---
schema_version: 1
run_id: r-20261211135337
batch_id: v046-b59
base_sha: 9c0e1dc11023d301a0db746215a85ab0059eed4f
created_at: 2026-12-11T14:04:50.241Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b59：通过但有 `test_gaps` 时队列不停下，跑完这一轮再停（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 16.31 里 `test_gaps` 那一条、16.36。`src/run.ts` 的 `--continue` 主循环：放行判定的 `reasons` 恰好只有 `test_gaps` 一项时不再停下——这一批记为通过，队列接着选下一批，把这一批的 `batch_id` 与当时的 `reasons` 攒起来（只在这一个队列运行的内存里）。`queue.paused` 挪到队列结束时记：队列记 `queue.finished` 之前，先给攒下的每个批次各记一条 `queue.paused`（`batch_id`、`reasons` 同当时），`paused_count` 把它们算进去。队列本来会以 `limit` 或 `exhausted` 结束而攒着 `test_gaps` 时，`queue.finished` 的 `reason` 改成 `paused`，退出码是 `EXIT_CODES.PAUSED`；其余的结束原因退出码与 `reason` 不变。放行判定的 `reasons` 里除了 `test_gaps` 还有别的时，照旧立刻停下。`gateDecision`（`src/gate.ts`）不改。
2. 不改别的文件。R1 查过：`test/acceptance/v046-b48/` 的 S3、K3、K4（单批次、带或不带 `test_gaps`）在新做法下照旧成立；`test/queue-limit.test.ts`、`test/queue-journal.test.ts`、`test/gate.test.ts` 的用例里没有带 `test_gaps` 的 PASS。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 队列模式（`run --continue --max 3`），backlog 里有两个 `pending` 的批次 A、B；A：假 worker 如实，假 reviewer 判 PASS 带 1 条 `test_gaps`；B：假 worker 如实，假 reviewer 判 PASS 不带 `test_gaps`：两批都被运行（`queue.batch_started` 恰好 2 条，A、B 各一条）；`queue.gate_passed` 恰好 1 条，是 B 的；队列 journal 里 `queue.paused` 恰好 1 条——`batch_id` 是 A、`reasons` 恰好是 `["test_gaps"]`，排在 B 的 `queue.gate_passed` 之后、`queue.finished` 之前；`queue.finished` 的 `reason` 是 `paused`、`paused_count` 是 1；退出码 30；backlog 里 A、B 的状态都是 `passed`
- S2 [新] backlog 里有三个 `pending` 的批次 A、B、C，`--max 2`；A 带 `test_gaps` PASS，B 正常 PASS：只运行了 A、B（`queue.batch_started` 恰好 2 条）；`queue.paused` 恰好 1 条（A）；`queue.finished` 的 `reason` 是 `paused`；退出码 30；C 在 backlog 里仍是 `pending`
- S3 [新] 两个批次 A、B，`--max 3`；A 带 `test_gaps` PASS；B 的假 worker 改了 `SPEC.md`（BLOCK）：队列在 B 之后停下，退出码 20，`queue.finished` 的 `reason` 是 `blocked`；队列 journal 里有 A 的 `queue.paused`（`reasons` 是 `["test_gaps"]`），排在 `queue.finished` 之前
- K1 [保持] 两个批次都正常 PASS，`--max 3`：没有 `queue.paused`；`queue.finished` 的 `reason` 是 `exhausted`；退出码 0
- K2 [保持] `--max 1`，A 带 `test_gaps` PASS：只运行 A；`queue.paused`（A）恰好 1 条；`queue.finished` 的 `reason` 是 `paused`；退出码 30
- K3 [保持] A 的 reviewer 判 PASS，`gaps` 非空（`test_gaps` 也非空）：立刻停下，只运行了 A；`queue.paused` 的 `reasons` 含 `gaps`；退出码 30
- K4 [保持] A 正常 PASS，B 的 reviewer 用过的工具比白名单多一个（审计不符）：立刻停下，退出码 30；有一条 `queue.paused` 的 `reasons` 是 `["audit_mismatch"]`
- K5 [保持] 单批次模式（`run <批次号>`，不带 `--continue`），假 reviewer 判 PASS 带 `test_gaps`：退出码 0

## 本批次接口

- `src/run.ts` 里 `--continue` 的主循环：放行判定 `gateDecision`（`src/gate.ts`，不改）给出 `reasons`；现在的做法是 `reasons` 非空就记 `queue.paused`、`queue.finished`（`reason: paused`）并返回退出码 30；退出码常量是 `src/run.ts` 导出的 `EXIT_CODES`
- 队列 journal 的事件与字段：`queue.batch_started`（`batch_id`、`batch_run_id`、`attempt`、`why`）、`queue.gate_passed`（`batch_id`、`batch_run_id`）、`queue.paused`（`batch_id`、`reasons`）、`queue.finished`（`reason`、`batches`、`paused_count`）。队列的事件在运行目录名以 `q-` 开头的那个运行里，各批次自己的事件在 `r-` 开头的运行里；`Sandbox` 的 `events()` 把它们按运行目录名排序后接在一起，队列那一串排在最前、先后不变，按 `run_id` 以 `q-` 开头筛出来就是队列自己的先后
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`honestClaims`、`workerScene`（`editSpec: true` 就是改 `SPEC.md`）；多批次的 backlog、队列模式怎样搭，照 `test/queue-limit.test.ts` 的 `makeBacklog` 与它 `no --max, two batches both one-shot PASS` 那条用例；回带 `test_gaps` 的结论的假 reviewer 照 `test/acceptance/v046-b48/new.test.ts` 的 S3，审计不符的假 reviewer 照 `test/queue-audit.test.ts`
- 假 reviewer 的结论里 `batch_id` 要等于正在审的批次：在场景的 `effect` 里从工作目录的 `.collie/batches/<批次>/task.md` 读出批次号（照 `test/acceptance/v046-b53/new.test.ts` 的 `sameHeadWorker` 读 `task.md` 的做法）

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b59` | exit 0 |

`test/acceptance/v046-b59/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改动 `src/run.ts` 之外的 `src/` 文件（含 `src/gate.ts`）
- 改变放行判定的各项、仲裁规则、`--max` 的数法、单批次模式；给 `test_gaps` 之外的原因（`gaps`、`downgraded`、`audit_mismatch`、`rule9_twice`……）也加上「接着跑」
- 把攒下的 `test_gaps` 写进 backlog 的状态或重跑的任务书；让带 `test_gaps` 的那一批记 `queue.gate_passed`
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b59/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b59` 为提交信息单独提交并推送该文件。
