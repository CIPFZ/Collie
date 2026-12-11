# 批次 v046-b55 汇报

## 做了什么

1. `src/runner/claude.ts`：新增导出函数 `splitSimpleCommands(command)`，把 Bash 命令切成几段简单命令。没有被引号包住的 `;`、`&`（因此 `&&` 也算）、`|`（因此 `||` 也算）、`(` 和换行都是分界；单引号、双引号里面的不算。反斜杠在引号外和双引号里转义下一个字符（`\"` 不会结束双引号，`\;` 不算分界）；单引号里的反斜杠照 bash 的规矩是普通字符，这样 `echo 'x\'; git push` 拆不出空子。每一段去掉开头空白。
   PreToolUse 钩子改为：按顺序取每条 `bash_deny` 正则，只要有一段匹配就拒绝，所以 `pattern` 是第一条命中的正则。拒绝时的返回、`permissionDecisionReason`、`tool.denied` 的字段（`command` 是整条命令）都没变；正则、`tools`/`allowedTools`/`disallowedTools` 的传法、worker 不注册钩子、`bash_deny` 为空时不注册，都没变。
2. 没有改别的文件，没有改任何已有断言，也没加测试文件（条目 2 写的是「不改别的文件」）。已有用例全部照旧通过。

## 测试结果

- `npm run lint`：exit 0（eslint 无输出，Prettier 输出 "All matched files use Prettier code style!"）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 106 passed，Tests 1700 passed（含 `test/acceptance/v046-b55` 下的 new/keep 两个文件）
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- 无偏离。
- 风险点（照 SPEC 16.34 已知的情况）：heredoc 正文里顶格写的 `git commit` 会被当成一段，导致误拦；`2>&1` 里的 `&` 会多切出一段，只会多出无害的小段，不会漏拦。`$(...)`、反引号和 `bash -c "..."` 里的命令依然查不到（双引号里的内容不分段，SPEC 11.2 列为管不到的写法）。
- `splitSimpleCommands` 没有单独的单元测试，也没有变异清单项（本批次不许改别的文件）。它的行为由验收测试 S1~S5、K1~K3 覆盖。

## 下一步建议

- 以后的批次可以给 `splitSimpleCommands` 补一条变异项，比如把「单引号里反斜杠是普通字符」去掉，并补一个 `echo 'x\'; git push` 的用例把它钉住。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b55",
  "head_sha": "4805a32338059abafb168c4b46843df838d03b4c",
  "claims": {
    "commits": ["4805a32338059abafb168c4b46843df838d03b4c"],
    "tests_passed": 1700,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
