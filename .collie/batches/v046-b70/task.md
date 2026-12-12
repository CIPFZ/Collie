---
schema_version: 1
run_id: r-20261212072334
batch_id: v046-b70
base_sha: cc0f7c320b60f52dba075fea9eada9def7c944de
created_at: 2026-12-12T07:23:35.024Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b70：测试补硬（七）：`follow` 的 `end` 那一行；`reviewer-isolation` 的组名（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.46。`test/follow.test.ts` 加一条用例，`describe` 的标题是 `follow end action line is printed and timed before 收工 (v046-b70)`：`docs/ops/next.md` 是「收工」（`handledBase` 已经等于基准提交，所以这一圈的动作是 `end`），注入的时钟从一个固定的时刻起算；输出里有一行以 `follow: action=end at=` 开头、后面是那一刻的 ISO 时间，它的下一行恰好是 `follow: 收工`。把 `src/follow.ts` 里打印动作行那一句拿掉、或者只让 `end` 那一圈不打印，这条用例必须失败。
2. `test/reviewer-isolation.test.ts`：`describe('reviewer-isolation: no write capability', …)` 的组名改成说清现在的样子（比如 `reviewer-isolation: write tools only for the scratch worktree`）；组里的用例和断言一条不动。
3. 只加不改（第 2 条只改一个组名）：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/follow.test.ts` 里没有用例断言 `action=end`；那个组名在别的测试文件里没有被引用。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/follow.test.ts test/reviewer-isolation.test.ts` | exit 0 |
| 新的一条用例在 | `grep -qF "follow end action line is printed and timed before 收工 (v046-b70)" test/follow.test.ts` | exit 0 |
| 旧的组名不在了 | `! grep -qF "reviewer-isolation: no write capability" test/reviewer-isolation.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改这两个文件之外的文件
- 改写或删去任何已有断言（改一个 `describe` 的组名不算）；把新用例写成永远通过的
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b70/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b70` 为提交信息单独提交并推送该文件。
