# 批次 v046-b62 审核

## 读了什么
- `.collie/batches/v046-b62/task.md` 全文。
- 提交列表：`git log --format='%h %s' 4ac3c659..e9b67407 -- . ':(exclude).collie/batches'`，有两个提交：`52b8668 docs: issue v046-b62 task envelope` 和 `e9b6740 config: template reviewer allowed_tools gains Write and Edit`。
- `git diff --stat` 和完整 diff，范围是 `templates/collie.toml`、`test/cli.test.ts`、`test/config.test.ts`、`test/queue-audit.test.ts`、`test/reviewer-isolation.test.ts`、`test/runner-claude.test.ts`。
- `git log … -- test/acceptance`：这条路径上只有信封提交 52b8668。
- 验收测试 `test/acceptance/v046-b62/MAP.md`、`new.test.ts`、`keep.test.ts` 全文。
- `test/runner-claude.test.ts` 第 1–40 行和第 120–150 行。
- `src/roles/reviewer.ts` 第 120–135 行。
- `src/runner/claude.ts`：只 grep 了 `allowedTools`/`allowed_tools` 命中的几行（474、536、601–607）。
- `SPEC.md`：16.39 全节，以及第 123 行（grep 得到）。
- 全仓 grep 了旧的四工具清单 `['Read', 'Glob', 'Grep', 'Bash']`。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| reviewer `allowed_tools` 改成六个工具，次序相同 | 条目 1 | `templates/collie.toml:20` `allowed_tools = ["Read", "Glob", "Grep", "Bash", "Write", "Edit"]` | ✓ |
| 段首注释改成说现状（临时目录、不进仓库、MultiEdit/NotebookEdit 由运行器拿掉、SPEC 16.24、11.2） | 条目 1 | `templates/collie.toml:18` `# SPEC 3.1、16.24：reviewer 只在用完即删的临时工作目录里写临时实验，不进仓库；MultiEdit、NotebookEdit 由运行器拿掉（SPEC 11.2）` | ✓ |
| `permission_mode` 行末注释去掉「白名单仍无 Write/Edit」 | 条目 1 | `templates/collie.toml:22` `permission_mode = "bypassPermissions"   # SPEC 3.1` | ✓ |
| 模板里别的行一个字节不动 | 条目 1、额外禁止 | diff 只有 hunk `@@ -15,11 +15,11 @@`，改了 3 行，正好是上面三行 | ✓ |
| config.test.ts：内联 TOML 改；用例改名；期望改 | 条目 2 | `test/config.test.ts:26` 改成六工具；`:107` 改名为 `has the reviewer agent of SPEC 3.1, with Write/Edit for scratch experiments`；`:110` 期望改成六工具，仍用 `toEqual` | ✓ |
| cli.test.ts：多出来的工具换成白名单外的，`extra:` 断言跟着改 | 条目 2 | `test/cli.test.ts:266` tools 改为六个加 `'WebFetch'`；`:273` `extra: WebFetch` | ✓ |
| queue-audit.test.ts：`REVIEWER_INIT_EVENT.tools` 改成六个 | 条目 2 | `test/queue-audit.test.ts:22` | ✓ |
| reviewer-isolation.test.ts：改名，期望改成六个 | 条目 2 | `test/reviewer-isolation.test.ts:127` 改名为 `runs with the configured reviewer whitelist`；`:130-137` `toEqual([...六个])` | ✓ |
| 不改 `src/` | 额外禁止 | diff 里没有 `src/` | ✓ |
| 不放行 MultiEdit/NotebookEdit，不改 disallowedTools | 额外禁止 | 模板里没有这两个工具；`src/runner/claude.ts` 没改 | ✓ |
| **点名四个文件之外的测试文件** | 额外禁止 vs 条目 2 末句 | `test/runner-claude.test.ts:143`：`allowedTools: ['Read','Glob','Grep','Bash']` 改成六工具。见下方说明 | ✓（条目 2 末句允许，见结论） |
| 受保护路径 | 额外禁止 | R2 统计为 0 行；`test/acceptance` 只有信封提交 | ✓ |
| 铁律 26（为了凑验收命令改注释或字面） | 额外禁止 | 注释的改动是条目 1 直接要求的内容，没有为凑 grep 改别的地方 | ✓ |
| 变异检查清单 | — | diff 里没有 `scripts/mutation.ts` | ✓ |
| 不变量数值变化 | — | 无（没碰 `test/invariants.test.ts`） | ✓ |
| 被改写或删去的断言 | — | ① config.test.ts `has the reviewer agent…` 原期望 `['Read','Glob','Grep','Bash']`，现在是六个，并改了名（点名允许）。② cli.test.ts 原 `extra: Write`，现 `extra: WebFetch`（点名允许）。③ reviewer-isolation 原 `toEqual(['Read','Glob','Grep','Bash'])`，现六个，并改了名（点名允许）。④ runner-claude.test.ts `uses the reviewer config for the reviewer role`：原 `allowedTools: ['Read','Glob','Grep','Bash']`，现六个，仍是精确数组，没有改松。这一条不在点名之列，是条目 2 末句兜底的情况。这些断言原来守的是「reviewer 的工具来自模板」，SPEC 16.39 改了模板的缺省值，所以新的期望值才是对的。没有删断言 | ✓ |

**关于 `test/runner-claude.test.ts`：** R1 在 task 里写「第 142 行附近传给运行器的 `allowedTools` 不读模板，不受影响」，这个前提不对。该用例在第 135 行传入的是 `config.agent.reviewer.allowed_tools`，`config = templateConfig()`（第 20 行），读的就是模板，所以第 143 行写死的四工具期望一定会失败。实验 1 证实了这一点。条目 2 末句写着「别的现有用例因为本批次的改动而失败时：只许做直接要求的最小改动，不许删断言、不许把断言改松，照上面逐条列出」。worker 的改动正好是这种最小改动：只换了期望数组，仍是精确匹配。它和额外禁止里的「改点名的四个测试文件之外的测试文件」字面上冲突，但条目 2 已经预先给了兜底，而且这个改动不是拿不准的那一类，我判定为条目允许。worker 有没有在 report 的「偏离或疑问」里列出这一条，我不能读 report，请 R2 自行比对。

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new `S1: …six tools in order` | 是：`toEqual(SIX)`，次序敏感 | 会（实验 2、3） |
| S2 | new `S2: runReviewer…scratch-write prompt line` | 是：调用了 1 次；allowedTools 是 SIX；提示词含那一句、不含旧句 | 会（实验 2、3、4） |
| S3 | new `S3: ClaudeRunner as reviewer…` | 是：tools、allowedTools 都是 SIX，disallowedTools 精确等于两项 | 会（实验 2、3、5） |
| K1 | keep `K1` it.each 两条 | 是：`rejects.toThrow(tool)`，runner 调用 0 次 | 没有实验（它守的是没改动的 src 行为，变异检查覆盖那一处） |
| K2 | keep `K2` | 是：worker、tester 两个角色都是精确数组 | — |
| K3 | keep `K3` | 是：三个 model 都是 `claude-opus-5-5`，原文不含 `claude-opus-4-6` | — |

S2 里的 `await expect(...).resolves.not.toThrow()` 写法有点别扭，但后面另有调用次数和内容的断言，它守得住。没有发现守不住的情形。

## 做过的实验
每次改之前都先 `cp` 一份到 `.scratch/`，试完拷回去，然后用 `git status --short` 确认只剩 `?? .scratch/`、`?? node_modules`。
1. 把 `test/runner-claude.test.ts:143` 恢复成旧的四工具期望，跑 `npx vitest run test/runner-claude.test.ts`，结果 `× uses the reviewer config for the reviewer role`、`Tests 1 failed | 91 passed`。证明这个文件不改就会失败，R1 的前提不对。已还原。
2. 把 `templates/collie.toml:20` 恢复成旧的四工具，跑 `npx vitest run test/acceptance/v046-b62`，S1、S2、S3 全部失败，`Tests 3 failed | 4 passed (7)`。已还原。
3. 模板里只去掉 `Edit`（保留 Write），同一命令下 S1、S2、S3 全部失败，`3 failed`。说明单独漏掉 Edit 也拦得住，不只靠「有没有 Write」。已还原。
4. `src/roles/reviewer.ts:130` 的 `=== true` 改成 `=== false`，结果 S2 失败：`AssertionError: expected '# 审核批次 v01-b03…' to contain '你可以在当前目录里写临时文件做实验'`。已还原。
5. `src/runner/claude.ts:536` 改成 `[...FORBIDDEN_WRITE_TOOLS].slice(1)`，结果 S3 失败，`1 failed | 6 passed`。已还原。

## 结论与理由
结论是 **PASS**。

条目 1 的三行改动都做到了，模板的其余部分没动。条目 2 点名的四个旧用例都按要求改了名和期望，断言仍是精确匹配。另外多改了 `test/runner-claude.test.ts` 的一条期望：R1 以为它不读模板，其实它读模板（实验 1 证实）。这正是条目 2 末句兜底允许的「直接要求的最小改动」，没有改松，所以不算超出范围。额外禁止里的其他各条都没有违反。验收用例的 S1–S3 在各种撤除实验下都会失败，没有发现测试缺口。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b62",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "模板三行改动与点名四处旧用例均按条目完成；另改的 test/runner-claude.test.ts:143 一条期望是因为该用例实际读模板（R1 的『不读模板』前提有误，实验已证实不改即失败），属条目 2 末句允许的最小改动、未改松；S1–S3 在撤除实验下均会失败。"
}
```
