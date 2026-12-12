---
schema_version: 1
run_id: r-20261212074423
batch_id: v046-b71
base_sha: 4ca97aef18165b6716f5e7783285fb4a99c7489c
created_at: 2026-12-12T07:44:24.783Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b71：测试补硬（八）：`progress.md` 的完整标题；固定版本目录的两处（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.41 与 16.47。`test/progress.test.ts` 加一条用例，`describe` 的标题是 `progress title for a skipped reviewer is exact (SPEC 16.41, v046-b71)`：`renderEntry` 渲染一个 `reviewerSkipped: true`、结论被规则 9 降成 FIX 的条目，标题恰好是 `### <批次> · <运行> · FIX（reviewer 未跑，规则 9 降级）`（整行相等；条目的搭法照这个文件里已有的那条「reviewer 原判 PASS，规则 6 降级」的用例）。把 `src/progress.ts` 里的规则号去掉、或者改回「reviewer 原判」，这条用例必须失败。
2. 读 SPEC 16.34 里 v046-b57 那一段与 16.47。`test/follow.test.ts` 加两条用例，`describe` 的标题是 `pinned dir: unresolvable sha is not intact; worktree list has one entry (SPEC 16.34, v046-b71)`，搭法照 v046-b66 加的那一组：
   - 先让 `follow` 建出固定版本目录；把 next.md 的「固定版本」换成一个解析不出来的字符串（比如 `deadbee`），换一个基准提交跑一轮：`follow` 没有复用它——那个目录被删掉了，重建失败，走「固定版本目录准备失败」的通知与退避。把 `src/follow.ts` 里「解析不了」那一支改成直接复用，这条用例必须失败。
   - 目录完好的一轮（不重建）跑完之后，`git worktree list --porcelain` 里固定版本目录只登记一次，同一个前缀（`collie-r2-<项目名>-<sha12>`）下没有别的条目。
3. 只加不改：不改任何已有断言（v046-b66 加的那三条也不改），不动 `src/` 下任何文件。R1 查过：`test/progress.test.ts` 里没有带 `reviewerSkipped` 的条目；`test/follow.test.ts` 里没有「固定版本解析不了」的用例。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/progress.test.ts test/follow.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "progress title for a skipped reviewer is exact (SPEC 16.41, v046-b71)" test/progress.test.ts && grep -qF "pinned dir: unresolvable sha is not intact; worktree list has one entry (SPEC 16.34, v046-b71)" test/follow.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改这两个文件之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 在系统临时目录里留下固定版本目录；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b71/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b71` 为提交信息单独提交并推送该文件。
