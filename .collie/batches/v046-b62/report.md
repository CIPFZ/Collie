# 批次 v046-b62 汇报

## 做了什么

1. `templates/collie.toml` 的 `[agent.reviewer]` 改了三行，别的行都没动：
   - 注释行改成说现状：`# SPEC 3.1、16.24：reviewer 只在用完即删的临时工作目录里写临时实验，不进仓库；MultiEdit、NotebookEdit 由运行器拿掉（SPEC 11.2）`
   - `allowed_tools = ["Read", "Glob", "Grep", "Bash", "Write", "Edit"]`
   - `permission_mode` 行末注释从 `# SPEC 3.1；白名单仍无 Write/Edit` 改成 `# SPEC 3.1`
2. 按 task 点名，改写了四个文件里的旧用例（逐条见「偏离或疑问」）；还有一处 task 没点名的用例在 `test/runner-claude.test.ts` 里，也一并列在下面。
   `src/` 没动，`disallowedTools` 也没动。

## 测试结果

- `npm run lint`：exit 0
- `npm run typecheck`：exit 0
- `npm test`：Test Files 118 passed (118)，Tests 1791 passed (1791)
- `npm test -- test/acceptance/v046-b62`：Tests 7 passed (7)
- 第 5 条验收命令（grep 模板）：exit 0
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

改写的断言逐条列在下面：

1. `test/config.test.ts`
   - 文件开头内联 TOML 的 `[agent.reviewer]`：原来是 `allowed_tools = ["Read", "Glob", "Grep", "Bash"]`，现在是 `["Read", "Glob", "Grep", "Bash", "Write", "Edit"]`。
   - 用例 `has the reviewer agent of SPEC 3.1, without Write/Edit` 改名为 `has the reviewer agent of SPEC 3.1, with Write/Edit for scratch experiments`。期望对象里的 `allowed_tools` 原来是 `['Read','Glob','Grep','Bash']`，现在是六个工具。其余字段不变。
2. `test/cli.test.ts` 的 `exit 1 when init tools do not match reviewer whitelist`：init 里的 tools 原来是 `['Read','Glob','Grep','Bash','Write']`，现在是 `['Read','Glob','Grep','Bash','Write','Edit','WebFetch']`，也就是新白名单的六个工具加上一个 `WebFetch`。断言 `extra: Write` 改成 `extra: WebFetch`；`mismatch` 与退出码 MISMATCH 两条断言不变。
   我在六个工具的基础上加 WebFetch，而不是用原来的四个加 WebFetch，是为了让「多出来的」只有 WebFetch 一个，用例仍然只说「多一个工具」这一件事。
3. `test/queue-audit.test.ts` 的 `REVIEWER_INIT_EVENT.tools`：原来是四个工具，现在是模板里的六个。另外两条用 `Exec` 的不符用例没动。
4. `test/reviewer-isolation.test.ts`：用例 `runs with the configured reviewer whitelist, which has no write tools` 改名为 `runs with the configured reviewer whitelist`。期望的 `allowedTools` 原来是四个工具，现在是六个。
5. **task 没点名的一处**：`test/runner-claude.test.ts` 的 `runner-claude: options built from the role config > uses the reviewer config for the reviewer role`（第 143 行）。
   R1 在 task 里说这里「不读模板，不受影响」，实际上它读模板：它用的 `config` 是模板配置，传给运行器的是 `config.agent.reviewer.allowed_tools`，期望值却写死了 `allowedTools: ['Read', 'Glob', 'Grep', 'Bash']`。所以改了模板之后它必然失败。
   我做了最小的改动：只把期望改成六个工具，`model`、`maxTurns` 两条断言不变。
   这里有一处要说明：task 的条目 2 允许「别的现有用例因为本批次的改动而失败时，只做直接要求的最小改动并列出」，「额外禁止」却写着「改点名的四个测试文件之外的测试文件」。两条互相冲突。
   我按条目 2 处理，因为它正是为这种情形写的，而且不改的话 `npm test` 这条验收过不了。如果审核认为应当以「额外禁止」为准，回滚这一行即可。

另外，`test/runner-claude.test.ts` 第 142 行附近那一组（R1 说的「传给运行器的 allowedTools」）应当指的就是这一处。schema 测试里的夹具确实不读模板，没有受影响。

## 下一步建议

- R1 以后在 task 里写「不读模板、不受影响」之前，建议先确认那里的 `config` 是不是 `templateConfig()`。本批次的冲突就是这么来的。
- 本项目的 `.collie/collie.toml` 已经是六个工具，和模板一致了，可以考虑把 SPEC 3.1 配置块里「模板现在的缺省值」那段注释改成现状（R1 的事）。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b62",
  "head_sha": "e9b67407af9563c982789e149a630b7bb9963324",
  "claims": {
    "commits": ["e9b67407af9563c982789e149a630b7bb9963324"],
    "tests_passed": 1791,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": [
    "test/runner-claude.test.ts 'uses the reviewer config for the reviewer role' reads the template config and pinned the old 4-tool list; updated minimally under item 2, which conflicts with the extra prohibition on test files outside the named four"
  ]
}
```
