---
schema_version: 1
run_id: r-20261212104900
batch_id: v046-b76
base_sha: 392557a93cc00454b73679a34c7cc1a9336af2fc
created_at: 2026-12-12T10:49:01.215Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b76：测试补硬（九）：给 v046-b74 已在主分支上的做法补两处测试（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.44 与 16.49。`test/git.test.ts` 加一条用例，标题是 `push: a helper that ignores SIGTERM is gone shortly after the grace (SPEC 16.49, v046-b74)`：搭一个本地裸仓库和一个 `ext::` 外部助手，助手在 `git-receive-pack` 那一支 `trap '' TERM` 之后一直循环不返回（搭法照 `test/acceptance/v046-b68/` 的 S1、S3 和它的 `MAP.md`）；`push(工作目录, 'origin', 'main', 200)` 很快带着写明超时的错误返回；返回之后几秒内（宽限是 `src/git.ts` 里的常量 `PUSH_KILL_GRACE_MS`，2000 毫秒；等待按它另加余量），在 `/proc` 里找命令行带这个助手路径的进程，一个都不剩。用例结束时把可能残留的进程杀掉、临时目录删掉。把 `src/git.ts` 里宽限之后发 `SIGKILL` 的那一段拿掉，这条用例必须失败。
2. `test/invariants.test.ts` 加一条用例，标题是 `src/git.ts push takes a required time limit (SPEC 16.49, v046-b74)`：读 `src/git.ts` 的文本，`export async function push(` 的参数表里 `timeoutMs` 是必填的（有 `timeoutMs: number`，没有 `timeoutMs?`），函数体里没有 `timeoutMs === undefined` 那一支。把 `timeoutMs` 改回可选，这条用例必须失败。
3. 只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/git.test.ts` 没有引入 `push`，也没有带 `SIGTERM`、`SIGKILL` 的用例；`test/invariants.test.ts` 里读 `src/git.ts` 的两条只查 `push` 有没有导出和 `GIT_OPTIONAL_LOCKS`，没有查参数表。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/git.test.ts test/invariants.test.ts` | exit 0 |
| 新的两条用例在 | `grep -qF "a helper that ignores SIGTERM is gone shortly after the grace" test/git.test.ts && grep -qF "src/git.ts push takes a required time limit" test/invariants.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 让助手的进程或临时目录留在机器上；依赖真实远端、访问网络
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b76/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b76` 为提交信息单独提交并推送该文件。
