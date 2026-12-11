---
schema_version: 1
run_id: r-20261211114413
batch_id: v046-b54
base_sha: 25c7d8237eb191c17e7148662d7c191bea01a4f1
created_at: 2026-12-11T11:44:14.127Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b54：测试补硬：运行器与 reviewer 的清单是同一份定义；`test_gaps:` 那一行的位置（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 11.2 里「工具白名单要同时传 `tools` 与 `allowedTools`」那一条、16.33 与 16.34。`test/runner-claude.test.ts` 的 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 这一组里加一条用例，守两件事：`src/runner/claude.ts` 里有一条从 `'../roles/reviewer.js'` 导入 `FORBIDDEN_WRITE_TOOLS` 的 `import`；它的非注释行里没有 `'MultiEdit'`、`'NotebookEdit'` 这两个字面。把 `claude.ts` 里的 `[...FORBIDDEN_WRITE_TOOLS]` 换成 `['MultiEdit', 'NotebookEdit']`，这条用例必须失败。
2. `scripts/mutation.ts`：变异清单加一项，名字是 `runner-disallowed-one-definition`——把 `src/runner/claude.ts` 里的 `const reviewerDisallowedTools: string[] = [...FORBIDDEN_WRITE_TOOLS];` 换成 `const reviewerDisallowedTools: string[] = ['MultiEdit', 'NotebookEdit'];`；`testFilesFor` 加一种，`src/runner/claude.ts` 对应 `['test/runner-claude.test.ts']`；清单的项数注释跟着改（49）。这条新用例不放进 `test/invariants.test.ts`：变异检查的副本不带 `.git`，那一份在副本里跑不起来。
3. `test/why.test.ts` 加一条用例：`reviewer.verdict` 事件带非空的 `test_gaps` 时，`formatWhy` 的文字里以 `test_gaps:` 开头的那一行的前一行以 `reviewer: ` 开头。把 `src/view.ts` 里输出那一行的位置挪到 reviewer 那一行之前，这条用例必须失败。
   三处都只是加：不改任何已有断言，不动变异清单里已有的项。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 变异清单里有这一项 | `npx tsx scripts/mutation.ts --list \| grep -qx runner-disallowed-one-definition` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/runner-claude.test.ts`、`test/why.test.ts`、`scripts/mutation.ts` 之外的文件
- 改写或删去任何已有断言；删掉或改写变异清单里已有的项；把新用例写成永远通过的
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b54/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b54` 为提交信息单独提交并推送该文件。
