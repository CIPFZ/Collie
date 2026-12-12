---
schema_version: 1
run_id: r-20261212093607
batch_id: v046-b74
base_sha: 0adb6a372b281e385b8eb6dff4164886405cead3
created_at: 2026-12-12T09:39:15.607Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b74：`git push` 的时限不能漏传；宽限之后的 `SIGKILL` 有用例守（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.44 与 16.49。`src/git.ts` 的 `push`：第 4 个参数 `timeoutMs` 从可选改成必填（`timeoutMs: number`）；「没给时限就直接推」的那一支删掉。`src/` 里现有的 9 处调用（`src/run.ts` 7 处、`src/follow.ts` 2 处）都已经带了实参，一处都不用动，也不许改。
2. 超时之后的做法不变（12.1、16.44）：对子进程的进程组先发 `SIGTERM`，宽限之后发 `SIGKILL`；错误信息写明是超时和时限；推送失败的记账、补推、`follow` 的两处都不变。
3. 不改别的文件，不改 `push` 返回与抛出的错误的形状。R1 查过：`test/`、`scripts/` 里没有用例直接调用 `push`；`test/acceptance/v046-b68/` 里 S1、S3、S4 和 `keep.test.ts` 的 7 条走的是 `collie run`、`follow`，或者直接调 `push(…, 200)`，照旧成立。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 在 `src/git.ts` 导出的 `push` 上少传时限的一次调用（只有 `cwd`、`remote`、`branch` 三个实参）：这一处调用类型检查报错；带上了第 4 个实参的同一次调用没有错误。用 `typescript` 包的 API 在测试里对 `src/git.ts` 加这样一段调用做一次类型检查，断言诊断里指向这一处调用的错误至少有一条，指向带时限那一次的错误一条都没有
- K1 [保持] 远端助手忽略 `SIGTERM`（`ext::` 外部助手在 `git-receive-pack` 那一支 `trap '' TERM` 之后一直循环不返回）：`push(工作目录, 'origin', 'main', 200)` 很快带着写明超时的错误返回；返回之后几秒内（宽限是 `src/git.ts` 里的常量，2000 毫秒；等待按它另加余量），命令行里带这个助手路径的进程一个都不剩。把宽限之后发 `SIGKILL` 的那一段拿掉，这条用例必须失败

## 本批次接口

- `src/git.ts` 导出的 `push`、`GitError`；宽限的时长是 `src/git.ts` 里的常量 `PUSH_KILL_GRACE_MS`（2000 毫秒），测试里的等待按它另加余量，不要写死成比它短的数
- 搭本地裸仓库和让推送挂住的外部助手：照 `test/acceptance/v046-b68/` 里 S1、S3 的搭法（它的 `MAP.md` 里写了）；找残留进程照那一条 S3 的办法（在 `/proc` 里找命令行带沙箱目录的进程）
- 类型检查用 `typescript` 包的 API（已经是开发依赖，不新增）

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b74` | exit 0 |

`test/acceptance/v046-b74/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改 `src/git.ts` 之外的 `src/` 文件
- 改宽限的时长、信号的次序、`push_timeout_secs` 的缺省值；改推送失败之后的记账与补推
- 让任何一处调用回到不带时限；新增依赖（`typescript` 已经是开发依赖）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 测试里访问网络、用真实远端；在系统临时目录里留下仓库、助手脚本和进程

## 汇报要求

完成后写 `.collie/batches/v046-b74/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b74` 为提交信息单独提交并推送该文件。
