# 批次 v046-b54 审核

## 读了什么
- `task.md`（本批次的条目和额外禁止。这一批没有「本批次情形」一节）
- 本批次 diff `25c7d82..0b65c95`（排除 `.collie/batches`）。只有一个提交 `0b65c95`，改了 3 个文件，加 94 行、删 1 行。唯一删掉的那行是变异清单的项数注释（48 改成 49）。
- `src/runner/claude.ts`：用 grep 查了 import、`FORBIDDEN_WRITE_TOOLS`、`MultiEdit`、`NotebookEdit`，命中第 13 行和第 429 行；读了第 420–435 行。
- `src/view.ts`：读了第 1455–1485 行（输出 reviewer 那一行和 test_gaps 那一行的地方）。
- `test/runner-claude.test.ts`、`test/why.test.ts`、`scripts/mutation.ts` 只读了 diff 里新增的部分。
- 实验里跑了 `npx vitest run test/runner-claude.test.ts` 和 `npx vitest run test/why.test.ts`。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| runner-claude 的 tools whitelist 那个 describe 组里加一条用例 | 条目 1 | `test/runner-claude.test.ts:881` 的 `it('takes disallowedTools from FORBIDDEN_WRITE_TOOLS instead of its own literals (SPEC 16.33)'`，位置在 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)'` 组的末尾，紧接着就是 `describe('runner-claude: PreToolUse bash deny hook` | ✓ |
| 断言有一条从 `'../roles/reviewer.js'` 导入 `FORBIDDEN_WRITE_TOOLS` 的 import | 条目 1 | 新用例逐行找同时满足三个条件的行：以 `import` 开头、含 `'../roles/reviewer.js'`、含 `FORBIDDEN_WRITE_TOOLS`，然后 `expect(importsForbidden).toBe(true)`。实现那边对应的是 `src/runner/claude.ts:13` `import { FORBIDDEN_WRITE_TOOLS } from '../roles/reviewer.js';` | ✓ |
| 断言非注释行里没有 `'MultiEdit'`、`'NotebookEdit'` | 条目 1 | 新用例先滤掉 `//` 开头的行，再 `expect(code).not.toContain("'MultiEdit'")` 和 `not.toContain("'NotebookEdit'")` | ✓（缺点见结论） |
| 把实现换成两个字面后这条用例失败 | 条目 1 | 实验 1 | ✓ |
| 变异清单加 `runner-disallowed-one-definition`，原文和替换都照 task 写 | 条目 2 | `scripts/mutation.ts` 新增的那一项：`original: 'const reviewerDisallowedTools: string[] = [...FORBIDDEN_WRITE_TOOLS];'`、`replacement: "const reviewerDisallowedTools: string[] = ['MultiEdit', 'NotebookEdit'];"`。原文和 `src/runner/claude.ts:431` 逐字一致 | ✓ |
| `testFilesFor` 加 `src/runner/claude.ts` → `['test/runner-claude.test.ts']` | 条目 2 | `scripts/mutation.ts:52-53` `case 'src/runner/claude.ts': return ['test/runner-claude.test.ts'];` | ✓ |
| 项数注释改成 49 | 条目 2 | `scripts/mutation.ts:60` `// Mutation list — 49 items (… v046-b54: runner-disallowed-one-definition)` | ✓ |
| 新用例不放进 invariants | 条目 2 | `test/invariants.test.ts` 在 diff 里没有改动 | ✓ |
| why.test 加一条用例：test_gaps 那一行的前一行以 `reviewer: ` 开头 | 条目 3 | `test/why.test.ts:1162` 的 `it('test_gaps line follows the reviewer line (v046-b54)'`，断言是 `expect(gapIndex).toBeGreaterThan(0)` 和 `expect(lines[gapIndex - 1]?.startsWith('reviewer: ')).toBe(true)`。夹具里 `reviewer.verdict` 带了 `test_gaps: ['S2 只断言了不报错']`，不是空的 | ✓ |
| 把输出位置挪到 reviewer 那一行之前，这条用例失败 | 条目 3 | 实验 2 | ✓ |
| 不改 `src/`、受保护路径，也不改那三个文件以外的文件 | 额外禁止 | diff --stat 只有 `scripts/mutation.ts`、`test/runner-claude.test.ts`、`test/why.test.ts` | ✓ |
| 不改写已有断言，不动变异清单里已有的项 | 额外禁止 | diff 里唯一以 `-` 开头的行是项数注释，已有的变异项和断言都没动 | ✓ |
| 新用例不是永远通过的 | 额外禁止 | 实验 1、2 都能让它们失败 | ✓ |
| 不新增依赖 | 额外禁止 | 只新增了 `node:fs` 的 `readFileSync`，是内置模块；R2 报的依赖变化是 0 | ✓ |
| 不变量数值变化 | 第 2 节 | 无（`test/invariants.test.ts` 没改） | — |
| 被改写或删去的断言 | 第 2 节 | 无 | — |

## 做过的实验
1. **撤一次（条目 1、2）**：先把 `src/runner/claude.ts` 备份到 `.scratch/`，然后把第 431 行的 `[...FORBIDDEN_WRITE_TOOLS]` 换成 `['MultiEdit', 'NotebookEdit']`，做法和变异项一样。跑 `npx vitest run test/runner-claude.test.ts`，结果是 `× takes disallowedTools from FORBIDDEN_WRITE_TOOLS instead of its own literals (SPEC 16.33)`、`AssertionError: expected 'import { spawn } … not to contain '\'MultiEdit\''`、`Tests  1 failed | 87 passed (88)`。失败的只有新用例，原来那些用例这次一条都没失败。试完从备份拷回，`cmp` 一致。
2. **撤一次（条目 3）**：先确认实验 1 已经还原，再把 `src/view.ts` 备份。把 `test_gaps:` 那一行的 `lines.push` 挪到 `reviewer:` 那一行之前（第 1472–1476 行）。跑 `npx vitest run test/why.test.ts`，结果是 `× test_gaps line follows the reviewer line (v046-b54)`、`AssertionError: expected false to be true`、`Tests  1 failed | 28 passed (29)`。v046-b50 那条原有用例这次也没有失败，可见新用例补上了原来守不住的位置。试完拷回，`cmp` 一致。最后跑 `git status --short`，只剩 `.scratch/` 和 `node_modules`（指向主工作区的链接，本来就在），实现文件都已还原。

如果整行 test_gaps 都不输出，`gapIndex` 是 -1，`toBeGreaterThan(0)` 会失败，所以这种情况也守住了。这一条是读测试推出来的，没有单独跑实验。

## 结论与理由
三个条目都做到了，改动只是新增，没有越界。两次实验确认两条新用例都能抓到 task 里点名的那种改坏方式。R2 的变异检查结果是 `caught 49`，说明新变异项在副本里也被抓到了。

有一处小瑕疵，不影响结论：条目 1 的用例在去掉注释时只滤掉了以 `//` 开头的行，没滤 JSDoc 里以 ` * ` 开头的行。以后有人在块注释里写上带引号的 `'MultiEdit'`，这条用例会误报失败。它只会多报，不会漏掉实现缺口，所以不算守不住，不写进 `test_gaps`。

结论：PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b54",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "三个条目都只是新增，原文、映射、项数注释都照 task 写；两次撤一次的实验里，新用例都在 task 点名的那种改坏方式下失败，没有改动已有断言和变异项。"
}
```
