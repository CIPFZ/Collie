# 批次 v046-b49 汇报

## 做了什么

1. **`src/roles/reviewer.ts`**
   - `WRITE_TOOLS` 改名为 `FORBIDDEN_WRITE_TOOLS`，只剩 `MultiEdit`、`NotebookEdit`（SPEC 16.32）；`runReviewer` 只拒绝这两个，`Write`、`Edit` 放行，错误文字 `reviewer must not have write tools, got …` 不变。
   - `buildReviewerPrompt(input, opts?)` 加了第二个可选参数 `{ allowedTools?: readonly string[] }`（没有放进 `ReviewerInputSchema`，那是严格的 SPEC 4.2 输入白名单）。工具清单含 `Write` 时，「输出」一节第一句换成「你可以在当前目录里写临时文件做实验，它们不会进仓库；不要写当前目录以外的任何地方。」；不含或不传时，生成的文字与原来逐字节相同。`runReviewer` 把配置里的工具清单传进去。
2. **`src/run.ts`**
   - 把测试 agent 那一步「动了主工作区」的检查抽成模块级函数 `restoreMainTree(root)`：跑 `git status --porcelain`，干净返回 `undefined`；不干净时把被跟踪的文件 `git checkout HEAD --` 恢复、未跟踪的留着，返回 `{ files, trackedFiles, untrackedFiles }`。测试 agent 一处改为调用它，原因文字、tester.md、上报前缀、事件与退出码都不变（恢复仍发生在写 tester.md 之前）。
   - reviewer 一处：`runReviewer` 的 try/catch 之后、`persistVerdict` 之前调用 `restoreMainTree(root)`，所以不论结论能否解析都会查，且 verdict.md 本身不会被算成「改动」。`reviewer.verdict` 事件照常记录；离开 `withHeadWorktree` 之后，如果查到了改动，用现有的 `escalateAndCommit` 上报：原因 `reviewer_touched_main_tree: <文件, 文件>`，说明前缀 `上报：reviewer 改动了主工作区 — `，verdict.md 存在时一并提交，结果为 BLOCK、退出码 20。不再仲裁。干净时流程与原来相同。
3. **`test/reviewer-isolation.test.ts`**：按条目 3 改了 `it.each` 的清单。

## 测试结果

- `npm run lint`：exit 0（eslint 无输出，prettier「All matched files use Prettier code style!」）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 100 passed (100)，Tests 1660 passed (1660)
- `npm run test:mutation`：`mutation: caught 48 survived 0 invalid 0 timeout 0 stale 0`
- 本批次验收测试 `test/acceptance/v046-b49` 包含在上面的全量运行里，全部通过。

## 偏离或疑问

- **改写的已有断言（条目 3 点名允许）**：`test/reviewer-isolation.test.ts` 的 `refuses to launch when the whitelist grants %s`：`it.each` 原来是 `['Write', 'Edit', 'MultiEdit', 'NotebookEdit']`，断言这四个都被拒；现在是 `['MultiEdit', 'NotebookEdit']`。原因：SPEC 16.32 要求放行 `Write`、`Edit`。除此之外没有改别的断言，也没有其他用例因为新行为而失败。
- **`WRITE_TOOLS` 改名为 `FORBIDDEN_WRITE_TOOLS`**：只剩两个工具之后，原来的名字会让人误读。引用它的只有 `reviewer.ts` 本身，以及 `src/runner/claude.ts` 里的一句注释（已同步改了注释）。
- **需要 R1 决定（影响生产环境的效果）**：`src/runner/claude.ts` 里的 `REVIEWER_DISALLOWED_TOOLS` 仍是 `['Write', 'Edit', 'MultiEdit', 'NotebookEdit']`，真实运行器会通过 SDK 的 `disallowedTools` 把 reviewer 的 `Write`/`Edit` 物理拦掉。所以就算 R1 以后在配置里给 reviewer 加上 `Write`、`Edit`，真实的 reviewer 也写不了临时文件（提示词却会告诉它可以写）。这次没改它：条目没有点名，而且它被 `test/runner-claude.test.ts` 的 `reviewer options contain disallowedTools with Write and Edit` 守着，改它就要改条目 3 点名之外的断言。建议在 R1 改配置之前先发一批，把它缩到 `MultiEdit`、`NotebookEdit`。
- 原因里文件之间用 `, `（逗号加空格）连接，和测试 agent 的 `tester_touched_main_tree` 一样；task 写的是「用 , 连起来」，我理解成同一个意思。
- 上报时如果 verdict.md 已经落盘，会把它一起放进 progress 提交（和正常路径一致），这样结论文本有留档。

## 下一步建议

- 先发一批把 `claude.ts` 的 `REVIEWER_DISALLOWED_TOOLS` 对齐 SPEC 16.32，再由 R1 在 `.collie/collie.toml` 和模板里给 reviewer 加 `Write`、`Edit`。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b49",
  "head_sha": "82835ff3ad1fc971a35c038b80fa253b1a20216f",
  "claims": {
    "commits": ["82835ff3ad1fc971a35c038b80fa253b1a20216f"],
    "tests_passed": 1660,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": [
    "src/runner/claude.ts REVIEWER_DISALLOWED_TOOLS still blocks Write/Edit for the real reviewer via SDK disallowedTools; needs a batch to narrow it to MultiEdit/NotebookEdit before R1 grants Write/Edit in config"
  ]
}
```
