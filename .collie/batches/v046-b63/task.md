---
schema_version: 1
run_id: r-20261211210912
batch_id: v046-b63
base_sha: 391d7112fe10cfe54ffc6ced32d8f9a38a5e7c2f
created_at: 2026-12-11T21:09:12.747Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b63：测试补硬（三）：`follow` 的「收工」那一行不变、`notify_*` 两圈的行带时间（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 16.34 里 v046-b56 那一段与 16.40。`test/follow.test.ts` 加一组用例，`describe` 的标题是 `收工 line stays untimed and notify_* action lines carry the cycle time (v046-b63)`，搭法照这个文件的第一条用例（注入的时钟从一个固定的时刻起算，`sleep` 每次把时钟往前拨它被要求睡的毫秒数）。两条用例：
   - `docs/ops/next.md` 是「收工」：输出里有一行恰好是 `follow: 收工`。把 `src/follow.ts` 里这一行也加上 ` at=<时间>`，这条用例必须失败。
   - `docs/ops/next.md` 先是「等所有者裁定」，睡过一圈之后换成「收工」（在注入的 `sleep` 里改写并提交）：输出里 `follow: action=notify_wait at=…`、`follow: action=notify_end at=…` 两行各以 ` at=` 加那一圈的 ISO 时间结尾。只让这两圈不带时间，这条用例必须失败。
2. 只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/follow.test.ts` 里只断言输出里有含「收工」的行，没有断言整行；除 v046-b56、v046-b44 的验收测试外没有用例断言 `follow: action=` 这些行，而 v046-b56 的 K4 用的匹配对不带时间的旧行也成立。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/follow.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "收工 line stays untimed and notify_* action lines carry the cycle time (v046-b63)" test/follow.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/follow.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b63/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b63` 为提交信息单独提交并推送该文件。
