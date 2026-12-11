# 批次 v046-b51 汇报

## 做了什么

条目 1：`src/runner/claude.ts` 给 reviewer 的 `disallowedTools` 收窄成只有 `MultiEdit`、`NotebookEdit`。
原先方法体里有一份 `REVIEWER_DISALLOWED_TOOLS = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit']` 的字面，
现改为在模块顶部 `import { FORBIDDEN_WRITE_TOOLS } from '../roles/reviewer.js'`，方法体里用
`const reviewerDisallowedTools: string[] = [...FORBIDDEN_WRITE_TOOLS];` 展开一份（展开是因为 SDK 的
`disallowedTools` 是可变数组，直接传 `readonly string[]` 类型对不上）。这样 `runReviewer` 拒绝的清单和运行器
拿掉的清单是同一份定义，符合 SPEC 16.33「不另写一份字面」。

没有造成循环导入：`src/roles/reviewer.ts` 只 `import type` 自 `../runner/index.js`，并不 import `claude.ts`；
新加的这条依赖是 `claude.ts` → `roles/reviewer.ts`，单向。`src/runner/index.ts` 不知道任何 Claude 概念，
把它当作共享定义的位置不合适，所以没有把常量挪走，直接导入 `roles/reviewer.ts` 里既有的导出。

worker、测试 agent 的行为不变：`disallowedTools` 仍然只在 `opts.role === 'reviewer'` 时放进 `queryOptions`，
K2 的「没有这个键」由 `not.toHaveProperty` 守住。`bash_deny` 处理、`tools`/`allowedTools` 的传法、`src/run.ts`
都没有改动。

那几行注释跟着改了：方法体里的注释说明现在是「同一份定义，与 `runReviewer` 拒绝的清单同源」，
`queryOptions` 处的注释改成「reviewer 拿到 `disallowedTools` 挡掉角色也拒绝的工具；worker 与 tester 不传」。

条目 2：把 `test/runner-claude.test.ts` 的用例 `reviewer options contain disallowedTools with Write and Edit`
改名为 `reviewer options have disallowedTools that are exactly MultiEdit and NotebookEdit`，四条 `toContain`
换成一条 `expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit'])`。按条目要求没有只删
`Write`/`Edit` 两条了事——`toEqual` 同时守住「不多不少」和次序。

## 测试结果

全部在本机主仓库、提交 `f35c787` 之前的工作区上实跑：

- `npm run lint` → exit 0（eslint 无输出，prettier `All matched files use Prettier code style!`）
- `npx tsc --noEmit`（`npm run typecheck` 等价）→ exit 0，无输出
- `npm test` → `Test Files 102 passed (102)`，`Tests 1666 passed (1666)`，Duration 21.68s
- `npm test -- test/acceptance/v046-b51` → `Test Files 2 passed (2)`，`Tests 7 passed (7)`，Duration 1.12s
- `npm run test:mutation` → 末行 `mutation: caught 48 survived 0 invalid 0 timeout 0 stale 0`

除条目 2 点名的那一条外，没有别的现有用例因为本批次的新行为失败，断言改动只有上面这一处。

## 偏离或疑问

点名允许改写的旧用例（逐条按要求列出）：

- 文件与用例名：`test/runner-claude.test.ts` — `reviewer options contain disallowedTools with Write and Edit`
  （现名 `reviewer options have disallowedTools that are exactly MultiEdit and NotebookEdit`）
- 原断言：`expect(disallowed).toBeDefined()` 加四条 `toContain('Write')`、`toContain('Edit')`、
  `toContain('MultiEdit')`、`toContain('NotebookEdit')`
- 现断言：`expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit'])`
- 为什么冲突：原断言守的是 SPEC 11.2 旧写法下「Write 与 Edit 在 `disallowedTools` 里」；所有者 2026-11-30
  把这条收窄成只拿掉 `MultiEdit`、`NotebookEdit`（SPEC 14.46、16.33），`Write`、`Edit` 交给配置的白名单决定，
  继续断言 `Write`/`Edit` 在列与仍然有效的要求相反。`toEqual` 比原来的 `toContain` 更严，不放松任何要求。

`test/invariants.test.ts` 第 202 行的 `expect(content).toContain('disallowedTools')` 如 task 所述不受影响
（`claude.ts` 里仍有 `disallowedTools` 这个词，且它在代码而非注释里）。`test/runner-claude.test.ts` 里
worker、tester 不带 `disallowedTools` 的两条用例照旧通过。

没有需要决策的开放问题。

## 下一步建议

SPEC 16.33 的后半句是 b51 进固定版本之后 R1 的事：给本项目配置里的 reviewer 加 `Write`、`Edit`，
同时改手册第 5 节、铁律 2、`ROLES.md` 的工具白名单一行。那是 b52 或之后的批次，与本批次无关；
本批次已经保证了配置一旦加上 `Write`、`Edit`，运行器不会再把它们从 `disallowedTools` 里挡掉。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b51",
  "head_sha": "f35c787",
  "claims": {
    "commits": ["f35c787"],
    "tests_passed": 1666,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
