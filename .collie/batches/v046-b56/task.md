---
schema_version: 1
run_id: r-20261211143040
batch_id: v046-b56
base_sha: 665ffc6445349e7d832531b4bac169c7e6708728
created_at: 2026-12-11T14:34:08.153Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b56：`follow` 每圈那一行带上时间（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 14.4 与 16.34。`src/follow.ts` 的主循环：每一圈算出动作之后打印的那一行，改成 `follow: action=<动作> at=<时间>`。时间是这一圈调用注入的时钟（`now`）得到的毫秒数，按 `Date.prototype.toISOString()` 格式化（UTC）。`dryRun` 的那一行、`follow: timeout reached`、`follow: 收工`、`action: run baseSha=…` 都不变。
2. 不改别的文件。R1 查过：`test/acceptance/v046-b44/new.test.ts` 的 S3 用「以 `follow: action=wait` 开头」数行数，时间放在行尾之后照旧成立；`test/follow.test.ts` 的 33 条用例里没有断言这一行的全文。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 照 `test/follow.test.ts` 第一条用例的搭法（`docs/ops/next.md` 是「开跑」，假的子进程让开跑前检查通过、让队列正常结束并留下队列 journal）；注入的时钟起点是 `Date.UTC(2026, 11, 11, 8, 5, 14)`，`intervalSecs` 设 60，注入的 `sleep` 每次把时钟往前拨它被要求睡的毫秒数，`timeoutSecs` 设 100；调用 `follow`（不带 `once`）：返回 0；输出里以 `follow: action=` 开头的行恰好 2 行，依次是 `follow: action=run at=2026-12-11T08:05:14.000Z` 与 `follow: action=wait at=2026-12-11T08:06:14.000Z`
- K1 [保持] 同一个搭法，`docs/ops/next.md` 是「开跑」，带 `dryRun` 调用 `follow`：输出恰好一行，以 `action: run` 开头，里面没有 `at=`
- K2 [保持] S1 那一次调用：输出里有一行恰好是 `follow: timeout reached`；以 `action: run baseSha=` 开头、含 `exitCode=0` 的那一行照旧，里面没有 ` at=`
- K3 [保持] 先让 `.collie/follow.json` 里的 `handledBase` 等于基准提交（照 S1 跑一次即可），`timeoutSecs` 设 150 再调用一次 `follow`：输出里以 `follow: action=wait` 开头的行恰好 3 行；假的子进程一次都没有被调用
- K4 [保持] 动作名不变（`run`、`wait`、`notify_wait`、`notify_end`）：`docs/ops/next.md` 是「等所有者裁定」时那一行是 `follow: action=notify_wait` 开头；通知、`.collie/follow.json`、提交与推送都与现在相同

## 本批次接口

- `src/follow.ts` 导出的 `follow(opts)`，`opts` 可注入：`now`（毫秒）、`sleep(ms)`、`spawn`（假的子进程）、`sendNotify(text)`、`out(text)`、`pinnedParentDir`，另有 `once`、`dryRun`、`intervalSecs`、`timeoutSecs`
- 沙箱、带远端的仓库、假的子进程、假的通知、假的时钟怎样搭，照 `test/follow.test.ts` 的第一条用例 `开跑 → starts preflight, run, report; commits (base marker); pushes on second cycle; notifies; records handledBase` 与它用的辅助函数（它们没有导出，照着写一份）；那一份的假时钟从 0 起算，这里要从情形里的时刻起算
- 状态文件是 `.collie/follow.json`（`handledBase`、`notified`、`pendingReport`）；每一圈走几步读 `src/follow.ts` 的主循环

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b56` | exit 0 |

`test/acceptance/v046-b56/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改动 `src/follow.ts` 之外的 `src/` 文件
- 改变每一圈做什么、动作名、退避、同步、通知、提交与推送；给别的输出行加时间
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里起真实的子进程、真的等待或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b56/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b56` 为提交信息单独提交并推送该文件。
