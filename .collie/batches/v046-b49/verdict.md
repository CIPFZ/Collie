# 批次 v046-b49 审核

## 读了什么
- `task.md`（3 个条目、S1–S6 和 K1–K2 八条情形、接口、额外禁止）。
- 本批次 diff `2600d7e..82835ff`，排除 `.collie/batches`。共两个提交：`313f118 docs: issue v046-b49 task envelope` 和 `82835ff roles: …`。改到的文件有 `src/roles/reviewer.ts`、`src/run.ts`、`src/runner/claude.ts`（只改了注释）、`test/reviewer-isolation.test.ts`，以及信封带进来的 `test/acceptance/v046-b49/*`。
- `git log --format='%h %s' 2600d7e..82835ff -- test/acceptance`：只有信封提交 `313f118`。
- `git diff 2600d7e..82835ff -- scripts/mutation.ts test/invariants.test.ts`：两个文件都没改。
- 读了 `src/run.ts` 中 reviewer 那一段（2270–2370 行）、测试 agent「动了主工作区」那一段（1620–1652 行）和 `escalateAndCommit`（1400 行起）。
- 读了 `src/runner/claude.ts` 424–500 行，`test/runner-claude.test.ts` 855–870 行。
- 读了 SPEC 16.32 和 SPEC 11.2 中工具白名单那一条（约 713–715 行）。
- 读了 `test/acceptance/v046-b49/` 下的 MAP.md、new.test.ts、keep.test.ts。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| `runReviewer` 只拒绝 `MultiEdit`、`NotebookEdit` | 条目 1 | `src/roles/reviewer.ts:30` `export const FORBIDDEN_WRITE_TOOLS … = ['MultiEdit', 'NotebookEdit'];`；`:204` `tools.filter((t) => FORBIDDEN_WRITE_TOOLS.includes(t))` | ✓ |
| 工具清单由调用方传入，输入里加一个可选项 | 条目 1 | `reviewer.ts:117-120` `ReviewerPromptOptions { allowedTools?: readonly string[] }`；`:208` `buildReviewerPrompt(input, { allowedTools: tools })` | ✓ |
| 含 `Write` 时换成 SPEC 16.32 写的那句 | 条目 1 | `reviewer.ts:129-132` `opts.allowedTools?.includes(SCRATCH_WRITE_TOOL) === true ? '你可以在当前目录里写临时文件做实验，它们不会进仓库；不要写当前目录以外的任何地方。' : '你没有写文件的工具。'`，与 SPEC 16.32 原文一致 | ✓ |
| 不含 `Write` 时提示词逐字节不变 | 条目 1 | `reviewer.ts:178` `` `${writeLine}把完整裁决（推理正文 + 尾部 \`\`\`json 块…` ``。`writeLine` 等于原字面，转义后的反引号还原成 ```` ``` ````，与旧行逐字节相同。K2 也守着这一点 | ✓ |
| reviewer 结束后查主工作区，不论结论能不能解析 | 条目 2 | `run.ts:2330` `const reviewerTouch = await restoreMainTree(root);` 位于 try/catch（含 `reviewer failed` 分支）之后、`persistVerdict` 之前，所以 verdict.md 不会被算成「改动」 | ✓ |
| 被跟踪的恢复到 HEAD，未跟踪的留着 | 条目 2 | `run.ts:291-299`：`code !== '??'` 的走 `git checkout HEAD -- …`；`??` 的不动 | ✓ |
| 原因与说明文字前缀 | 条目 2 | `run.ts:2362` `` reason: `reviewer_touched_main_tree: ${…files.join(', ')}` ``；`:2363` `progressPrefix: '上报：reviewer 改动了主工作区 — '` | ✓ |
| 用现有的上报函数，BLOCK，退出码 20 | 条目 2 | `run.ts:2361` `return await escalateAndCommit({…})`（定义在 1400 行，没有新写上报函数）；退出码 20 由 S2、S3 断言 | ✓ |
| 抽成一个函数两处共用，不抄一份 | 条目 2 | `run.ts:291` `async function restoreMainTree(root)`；测试 agent 那一步在 `:1623` 调用，reviewer 在 `:2330` 调用。旧的内联代码已删除 | ✓ |
| 干净时与现在相同 | 条目 2 | `restoreMainTree` 返回 `undefined` 时，`:2359` 的 if 不进入，后面的仲裁流程原样执行 | ✓ |
| 测试 agent 那一步的事件、文字、退出码都不变 | 额外禁止 | `run.ts:1623-1651`：`tester_touched_main_tree: ${files.join(', ')}`、tester.md 的两节、`testerEscalate` 都和旧代码一样，只把取值换成了 `mainTouch.*` | ✓ |
| `WRITE_TOOLS` 改名后，引用它的地方跟着改 | 条目 3 | 全仓库 grep 只剩 `reviewer.ts:30,204`，另有 `claude.ts:428` 一处注释，提到的名字跟着改了 | ✓ |
| 不放行 `MultiEdit`、`NotebookEdit` | 额外禁止 | `reviewer.ts:30`；K1 | ✓ |
| reviewer 的工作目录不变成主仓库 | 额外禁止 | `run.ts:2296` 传给 `runReviewer` 的仍是 `tree`（`withHeadWorktree` 提供的目录），没变 | ✓ |
| reviewer 之后不重新取证、不改仲裁 | 额外禁止 | 新增的只有 `:2359-2366` 这个提前上报的分支，`arbitrate` 的调用没动 | ✓ |
| 不碰受保护路径、`bash_deny` 的处理 | 额外禁止 | diff 里没有这些文件；claude.ts 里 bash_deny 那段没改 | ✓ |
| 范围 | — | `claude.ts` 只改了 3 行注释，属于条目 3「引用它的地方跟着改」。除此之外没有改到条目以外的文件 | ✓ |
| 不变量数值变化 | — | 无（`test/invariants.test.ts` 没改） | — |
| 被改写或删去的断言 | — | `test/reviewer-isolation.test.ts:133` `refuses to launch when the whitelist grants %s`：清单原为 `['Write', 'Edit', 'MultiEdit', 'NotebookEdit']`，现为 `['MultiEdit', 'NotebookEdit']`。条目 3 点名允许，改动是最小的。除此之外无 | ✓ |
| 变异检查的清单 | — | `scripts/mutation.ts` 没改 | ✓ |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new.test.ts `S1: does not throw…six tools` | 是：`resolves`、调用 1 次、`allowedTools` 用 `toEqual` 比六个工具且次序相同 | 会。恢复旧的 `WRITE_TOOLS` 就会抛错，`resolves` 失败 |
| S2 | `S2: a new file in the main tree escalates…` | 是：退出码 20，在 `escalated` 事件里找以 `reviewer_touched_main_tree` 开头的一条，并要求它含 `stray.txt` | 会。旧代码给出的原因是 `reviewer failed: …`，开头对不上；去掉检查后结果是 PASS、退出码 0 |
| S3 | `S3: editing tracked SPEC.md…restored` | 是：退出码 20，`touched === true`，SPEC.md 与运行前相同 | 会。去掉 checkout，SPEC.md 就和运行前不同；`touched` 防止了在旧代码上假绿 |
| S4 | `S4: writing probe.txt in its own cwd…` | 是：退出码 0，最后一条 `run.finished` 的 `verdict` 是 PASS | 会。如果把 cwd 换成主仓库，probe.txt 会让主工作区变脏，退出码就是 20 |
| S5 | `S5: the reviewer prompt invites scratch files…` | 是：第 2 次调用的角色是 reviewer，提示词含新句、不含旧句 | 会 |
| S6 | `S6: the untracked stray.txt is still…` | 是：退出码 20，`wrote` 为真，stray.txt 仍在 | 会。如果把未跟踪文件也清掉（例如 `git clean`），这条会失败 |
| K1 | keep.test.ts `K1: refuses a whitelist containing %s…` ×2 | 是：抛错信息含 `reviewer must not have write tools`，假运行器调用 0 次 | 会 |
| K2 | `K2: PASS exits 0 and the reviewer prompt says it has no write tools` | 是：退出码 0，提示词含旧句 | 会 |

验收测试没有守住的地方：「不论结论能不能解析」这半句。没有一条用例让假 reviewer 先改主工作区、再回一份解析不了的结论或抛错，然后断言仍会以 `reviewer_touched_main_tree` 上报、文件被恢复。当前实现是对的，因为检查放在 try/catch 之后、`persistVerdict` 之前；但如果把检查挪进「结论能解析」的分支，测试也拦不住。

## 结论与理由
批次内的代码我逐条核对过：三个条目都做到了，范围和额外禁止都没越界，被改的断言只有点名允许的那一条。

但有一处 SPEC 自相矛盾，本批次的约束下没法解决，导致 SPEC 16.32 想要的「reviewer 能写临时实验」在真实运行中做不到：
- SPEC 11.2（约 715 行）仍然要求真实 runner 给 reviewer 传 `disallowedTools: ['Write', 'Edit', 'MultiEdit', 'NotebookEdit']`。`src/runner/claude.ts:430`、`:498` 现在照此执行。
- `test/runner-claude.test.ts:855-869` `reviewer options contain disallowedTools with Write and Edit` 断言 `disallowed` 含 `Write`、`Edit`。task 禁止改写条目 3 点名之外的断言，所以 worker 不能动它。worker 这里的处理是对的：只更新了注释，没改行为。

这样一来，等 R1 照 16.32 在配置里给 reviewer 加上 `Write`、`Edit` 之后，会出现三件事：
1. 提示词会告诉 reviewer「你可以在当前目录里写临时文件做实验」；
2. SDK 却按 `disallowedTools` 把 Write、Edit 拿掉，reviewer 实际写不了；
3. 工具审计（`auditReviewerTools` 拿初始化消息里的工具和白名单比对）很可能报 `missing: Write, Edit`。

这需要项目所有者裁决：修订 SPEC 11.2，再签一批把 `REVIEWER_DISALLOWED_TOOLS` 收窄到 `MultiEdit`、`NotebookEdit`，并同步改 `runner-claude.test.ts:855` 那条用例。这不是 worker 能在本批次里修的缺口，所以判 BLOCK，不判 FIX。如果所有者认定可以先合入、另批跟进，本批次的代码本身可以按 PASS 接受。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b49",
  "verdict": "BLOCK",
  "gaps": [],
  "test_gaps": [
    "条目 2「不论结论能不能解析」没有用例守着：S2/S3/S6 的假 reviewer 都回一份合法的 PASS。缺一条用例：假 reviewer 改主工作区后回一份解析不了的结论（或抛错），断言退出码 20、escalated 里有以 reviewer_touched_main_tree 开头的原因、被跟踪文件已恢复。现在把检查挪进 verdict.ok 分支，测试不会失败"
  ],
  "reason": "三个条目都做到了，范围和额外禁止都没越界（证据见核对表）；但 SPEC 11.2 仍要求真实 runner 给 reviewer 传 disallowedTools 含 Write、Edit（claude.ts:430、:498，runner-claude.test.ts:855 断言它，本批次不许改），与 16.32 相矛盾。R1 给 reviewer 加 Write 后，提示词会说能写、SDK 实际不给写、审计可能报 missing。需要所有者修订 11.2 并另签一批收窄 REVIEWER_DISALLOWED_TOOLS。"
}
```
