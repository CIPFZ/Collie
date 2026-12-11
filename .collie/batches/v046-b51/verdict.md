# 批次 v046-b51 审核

## 读了什么

- diff 范围 `a1527aff..f35c787`，排除 `.collie/batches`：共 5 个文件（`src/runner/claude.ts`、`test/runner-claude.test.ts`、`test/acceptance/v046-b51/{MAP.md,new.test.ts,keep.test.ts}`）；两个 worker 提交之间的 `git log` 只有 `f35c787`（a10eaf4 是 `docs: issue` 信封）。
- 读了 `src/runner/claude.ts`（340–520 行：角色选择、白名单校验、选项拼装）、`src/roles/reviewer.ts`（1–40、190–221 行）、`src/run.ts` 2340–2375 行（`reviewer_touched_main_tree` 上报路径）、`test/runner-claude.test.ts` 836–875 / 1349–1360、`test/invariants.test.ts` 195–210、`test/support/template-config.ts`、`templates/collie.toml` 的 `[agent.reviewer]`、`SPEC.md` 711–715 行与 16.33、`eslint.config.js` 的 import 限制、`scripts/mutation.ts` 的 diff。
- 自己跑了：`npx vitest run test/runner-claude.test.ts` → `Tests 87 passed (87)`；`npx vitest run test/acceptance/v046-b51` → `Tests 7 passed (7)`。其余验收命令用 R2 的取证结果。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| reviewer 的 `disallowedTools` 只有 `MultiEdit`、`NotebookEdit` | task 条目 1 / SPEC 11.2:715、16.33 | `src/runner/claude.ts:431` `const reviewerDisallowedTools: string[] = [...FORBIDDEN_WRITE_TOOLS];`；`src/roles/reviewer.ts:30` `export const FORBIDDEN_WRITE_TOOLS: readonly string[] = ['MultiEdit', 'NotebookEdit'];` | ✓ |
| 与 `runReviewer` 用同一份定义，不另写字面 | task 条目 1 | `claude.ts:13` `import { FORBIDDEN_WRITE_TOOLS } from '../roles/reviewer.js';`；`claude.ts:431` 直接展开它。全仓 `grep FORBIDDEN_WRITE_TOOLS\|MultiEdit` 在 `src/` 下只有 `reviewer.ts:30` 一处字面；旧的 `const REVIEWER_DISALLOWED_TOOLS = ['Write', 'Edit', …]` 已删（diff 第 424–431 行） | ✓ |
| 不造成循环导入 | task 条目 1 | `src/roles/reviewer.ts:8` 是 `import type { AgentRunner, RunResult } from '../runner/index.js';`（类型导入，编译后擦除）；`src/runner/index.ts` 没有任何 import/再导出；`grep -rn "runner/claude" src` 只命中 `src/cli.ts:26`、`src/run.ts:52`，没有反向依赖 | ✓ |
| worker、测试 agent 仍不传 `disallowedTools` | task 条目 1 | `claude.ts:500` `...(opts.role === 'reviewer' ? { disallowedTools: reviewerDisallowedTools } : {}),`；`test/runner-claude.test.ts:869-873`（worker `not.toHaveProperty`）、`:1349-1360`（tester 同）均未改、全量测试通过 | ✓ |
| 那几行注释跟着改成现在的意思 | task 条目 1 | `claude.ts:426-430` 与新注释「One definition only: the same list runReviewer refuses」；`claude.ts:498-499`「physically block the tools the role refuses too; worker and tester pass none」。`grep "Write.*Edit" src/runner/claude.ts` 无残留旧说法 | ✓ |
| 旧用例改名说清现在的行为 | task 条目 2 | `test/runner-claude.test.ts:855` `it('reviewer options have disallowedTools that are exactly MultiEdit and NotebookEdit', …)` | ✓ |
| 四条 `toContain` 换成一条 `toEqual(['MultiEdit','NotebookEdit'])` | task 条目 2 | `test/runner-claude.test.ts:866` `expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit']);`；原四条 `toContain` 已不在 | ✓ |
| 其余现有用例不动 | task 条目 2 / 额外禁止 | diff 里 `test/runner-claude.test.ts` 只有这一个用例的一处 hunk；`test/invariants.test.ts` 未改（202–206 行仍是 `expect(content).toContain('disallowedTools')`）；`src/run.ts` 未改 | ✓ |
| 只有两处 worker 改动、范围不越界 | task 范围 / 额外禁止 | `git diff --stat`：`src/runner/claude.ts` 14 行、`test/runner-claude.test.ts` 11 行；3 个 acceptance 文件随 `a10eaf4 docs: issue v046-b51 task envelope` 进入（`git log … -- test/acceptance` 只有这一条），不是 worker 产出 | ✓ |
| 额外禁止：受保护路径、`bash_deny`、`tools`/`allowedTools` 传法、worker/tester 选项 | task 额外禁止 | R2 取证：受保护文件改动 0 行；diff 中 `claude.ts:496-497` `tools: [...opts.allowedTools]` / `allowedTools: [...opts.allowedTools]` 原样，`bashDeny` 段（435–489）原样 | ✓ |
| 额外禁止：不为过命令改注释/字面、不删测、不拉起真 runner | task 额外禁止 | diff 无测试删除/跳过；acceptance 用例全部注入 `query` 替身与 `FakeRunner`，无网络；注释改动是意思更新，不是为匹配 grep | ✓ |
| **不变量数值变化** | — | 无（`test/invariants.test.ts` 未在 diff 中） | ✓ |
| **被改写或删去的断言** | — | 只有点名的那一条：改名 + 原 `expect(disallowed).toBeDefined()` 与四条 `toContain('Write'/'Edit'/'MultiEdit'/'NotebookEdit')` → 现一条 `toEqual(['MultiEdit','NotebookEdit'])`（`test/runner-claude.test.ts:866`）。`toBeDefined` 在 `toEqual` 下被蕴含，不是放宽；task 条目 2 允许此改写。其余无 | ✓ |

## 情形与验收测试

| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | `new.test.ts:55`；`expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit'])`（`:59`） | 是。`toEqual` 钉住内容与次序，多一项少一项都红；用例造出了 Write/Edit 在 `allowedTools` 里的前提（把模板 reviewer 白名单扩到六个工具） | 会。退回旧的四项列表即失败（`Write`/`Edit` 多出）。注：情形原文写的 `new ClaudeRunner(templateConfig(), …)` 配六个 `allowedTools` 会被 `claude.ts:372` 的白名单校验直接抛错（模板 reviewer 只有四个工具），`MAP.md` 已说明并改成 `writableReviewerConfig`——这是唯一能造出该前提的写法，未削弱断言 |
| S2 | `new.test.ts:62`；`:68` 同一条 `toEqual` | 是。用模板 reviewer 的四个工具跑，仍断言恰好两项 | 会。列表改动即失败 |
| K1 | `keep.test.ts:60`；`:70-71` `expect(calls[0]?.options?.tools).toEqual(SIX_TOOLS)` / `allowedTools` 同 | 是。六个工具、次序相同，两个键都断言 | 会。`tools`/`allowedTools` 任一被截断或换序即失败 |
| K2 | `keep.test.ts:74`、`:82`；`:79`、`:95` `not.toHaveProperty('disallowedTools')` | 是。worker 与 tester 各一条 | 会。若条件从 `opts.role === 'reviewer'` 放宽成无条件传，两条都红 |
| K3 | `keep.test.ts:138`；`expect(code).toBe(20)`（`:154`）、`escalatedReasons` 过滤 `startsWith('reviewer_touched_main_tree') && includes('stray.txt')` 且 `length >= 1`（`:155-158`）、`existsSync(join(sb.root,'stray.txt'))`（`:159`） | 是。三件事（退出码、上报原因、未跟踪文件保留）都断言了；假 reviewer 用 `error`，走崩溃路径 | 会。删掉 `run.ts:2360-2363` 的上报分支，`code` 与 `hits` 同时不成立；若改成删除未跟踪文件，`:159` 红。`>=1` 的写法是因为崩溃本身另有一条 `escalated`，`MAP.md` 已说明，过滤条件把它排除在外，不会误判 |
| K4 | `keep.test.ts:162`；`:179` `toBe(20)`、`:180-183` 过滤含 `SPEC.md`、`:184` `expect(sb.read('SPEC.md')).toBe(before)` | 是。退出码、上报原因、被跟踪文件恢复三件都断言 | 会。不恢复 `SPEC.md` 时最后一条红；不上报时 `hits` 与退出码都红 |

`MAP.md` 逐条对照了情形与用例，没有「写不成测试」的情形。

一处不影响结论的观察（不属于情形缺口，故不进 `test_gaps`）：条目 1 的「同一份定义」是结构要求，验收用例只能观测到列表内容，`claude.ts` 若改回自写字面而内容相同，S1/S2 仍会通过；这一条由上面的核对表守。当前实现确实只导入一份定义。

## 结论与理由

条目 1 与条目 2 都按 SPEC 11.2 / 16.33 做到了：`claude.ts` 只从 `FORBIDDEN_WRITE_TOOLS` 派生一份 `['MultiEdit','NotebookEdit']`，没有第二份字面，也没有循环依赖（roles 对 runner 只有类型导入）；worker/tester 的选项原样；点名允许改写的旧用例按指名改成一条 `toEqual`，其余断言、`test/invariants.test.ts`、`scripts/mutation.ts` 都没动，diff 范围只有两个文件。四条情形（S1、S2、K1–K4）都用断言钉住了情形写的结果，把实现退回去就会红，`test_gaps` 为空。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b51",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "条目 1、2 都已按 SPEC 11.2 / 16.33 做到：reviewer 的 disallowedTools 只由 reviewer.ts 的 FORBIDDEN_WRITE_TOOLS 派生，没有第二份字面也没有循环导入，worker/tester 仍不传；点名允许改写的旧用例改成了 toEqual(['MultiEdit','NotebookEdit'])，其余断言与文件未动。S1、S2、K1–K4 的验收用例都断言了情形写的结果，拿掉对应实现会失败。"
}
```
