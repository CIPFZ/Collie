# 批次 v046-b60 汇报

## 做了什么

1. 条目 1：只改了 `src/runner/claude.ts` 的 `splitSimpleCommands`，钩子与 `bash_deny` 正则、`tool.denied` 字段、拒绝的返回都没动。
   - 没被引号包住的 `)` 加进分界符（与 `;`、`&`、`|`、`(`、换行并列）。
   - 段首关键字：每段 `trimStart()` 之后用一条正则 `^(?:(?:if|then|elif|else|while|until|do|time|exec|\{|!)\s+)+` 去掉开头连着出现、且后面跟空白的关键字。`done`、`timeout …`、`echo if …` 不受影响。
   - 注释：维护一个 `wordStart` 标志，在段首（每次分界之后）或刚读到一个没被引号包住、没被反斜杠转义的空白字符时为真；此时遇到没被引号包住的 `#`，直接跳到这一行的换行之前（行内的引号、分界符都不认），换行照常作为分界；没有换行就结束。`#` 前面是非空白（`echo a#`）、转义的空白（`echo \ #`）或在引号里时都不是注释。
   - 单引号、双引号、反斜杠的规矩保持原样；分出的段仍逐段对每条正则匹配。
2. 条目 2：没有改别的源文件；已有断言一条未改。在 `test/runner-claude.test.ts` 末尾新增一个 describe（4 条用例）直接测 `splitSimpleCommands` 的三处新规矩及其边界（引号里的 `)`、`done`/`timeout`、`a;# x`、转义空白后的 `#`），并在 import 列表里加了 `splitSimpleCommands`。

## 测试结果

- `npm run lint`：exit 0（Prettier: All matched files use Prettier code style!）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 114 passed (114)，Tests 1761 passed (1761)，含 `test/acceptance/v046-b60` 与 `test/acceptance/v046-b55`
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- 无与 SPEC/task 的偏离。没有改任何已有断言，没有动变异清单。
- 一处自行取舍：「`#` 前面是空白」我按 bash 的语义理解为没被引号包住、没被转义的空白，所以 `echo \ # ; git push` 里的 `#` 不当注释（仍会拦下 `git push`）。这只会让拦截更严，不会放过什么。
- 风险点（已知，未改，与 SPEC 16.37 一致）：heredoc 正文仍会误拦；`sudo`/`env`/`nohup` 前缀、引号里的命令替换仍管不到。

## 下一步建议

- 可按 SPEC 16.38 / 16.39 继续 v046-b61、v046-b62。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b60",
  "head_sha": "65bc8f70272df188ee7213005f41b5a706eced95",
  "claims": {
    "commits": ["65bc8f70272df188ee7213005f41b5a706eced95"],
    "tests_passed": 1761,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
