---
schema_version: 1
run_id: r-20261212014520
batch_id: v046-b67
base_sha: ca0c2b13a6eba587fcedd11c03e249a4a079cbb3
created_at: 2026-12-12T01:45:21.015Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b67：测试补硬（六）：`bash_deny` 分段的三处（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 16.37 与 16.43。`test/runner-claude.test.ts` 加一组用例，`describe` 的标题是 `bash_deny split: word start after a quote, elif/else/while/until, comment stops at end of line (SPEC 16.37, v046-b67)`。用 reviewer 的钩子断言拒不拒绝（取出钩子的办法照这个文件里 `describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', …)` 那一组，角色与 `allowedTools` 照 `describe('runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)', …)`）。三条，每一条都要在实现改坏时变红：
   - 命令 `echo "a"# ; git push`、命令 `echo 'a'# ; git push`：都拒绝。把 `src/runner/claude.ts` 里开引号时把「在词首」标志清掉的那一句拿掉，这两条必须失败。
   - `while git push; do break; done`、`until git push; do :; done`、`if false; then :; elif git push; then :; fi`、`if true; then :; else git push; fi`：各拒绝。从关键字名单里逐个拿掉 `while`、`until`、`elif`、`else`，对应的用例必须失败。
   - 命令是两行：第一行 `echo a # x`，第二行 `git push`：拒绝。把「注释只吃到行尾」改成连换行一起吃掉，这条必须失败。
2. 只加不改：不改任何已有断言，不动 `src/` 下任何文件，不动这个文件里已有的 `splitSimpleCommands` 单元测试。R1 查过：`test/acceptance/v046-b60/` 的 S2、S3 只守了 `then`、`do`；S6 的注释在段首，守不住「连换行一起吃掉」；v046-b60 的 worker 在这个文件里加的那组单元测试没有覆盖这三处。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/runner-claude.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "bash_deny split: word start after a quote, elif/else/while/until, comment stops at end of line (SPEC 16.37, v046-b67)" test/runner-claude.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/runner-claude.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b67/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b67` 为提交信息单独提交并推送该文件。
