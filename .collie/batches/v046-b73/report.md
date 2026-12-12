# 批次 v046-b73 汇报

## 做了什么

1. `templates/collie.toml` 里 `[agent.reviewer]` 和 `[agent.tester]` 两行 `bash_deny` 的第一条正则，换成了 task 条目 1 给出的写法，原样照抄，没有再改：认得 `-C`/`-c`/`--exec-path`/`--git-dir`/`--work-tree`/`--namespace`/`--super-prefix` 带值（值可以带引号、反斜杠转义）、其余长选项不带值或写成 `--选项=值`，名单里加了 `switch`、`clean`。TOML 里沿用原来的基本字符串，`\` 写成 `\\`，`"` 写成 `\"`。`gh` 那一条和两行行尾的注释都没动。替换是用脚本按「原字符串必须正好出现 2 次」做的；做完把模板解析出来，两行的第一条都和 task 里的正则逐字相等（脚本比对结果为 true）。
2. `test/config.test.ts` 里点名的四处跟着换了：`VALID_TOML`（模板字面量，在 TOML 转义的基础上再转义一层）里 reviewer、tester 的两行 `bash_deny`，以及 `has the reviewer agent of SPEC 3.1, ...`、`has the tester agent of SPEC 16.10` 两条用例 `toEqual` 里的正则字符串（单引号字符串，`'` 转义成 `\'`）。每处只换了这一个字符串。`equals the inline SPEC 3.1 fixture` 这条用例照旧通过，说明 `VALID_TOML` 和模板解析出来的结果一致。
3. 别的文件都没改，`src/` 也没动。

## 测试结果

- `npm run lint`：exit 0
- `npm run typecheck`：exit 0
- `npm test`：Test Files 127 passed (127)，Tests 1881 passed (1881)
- `npx vitest run test/config.test.ts test/acceptance/v046-b73 test/runner-claude.test.ts`：4 个文件，163 条用例全部通过
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

无。已有的断言除第 2 条点名的四处之外，一条都没改；变异清单也没改。

## 下一步建议

照 SPEC 16.48，这一批通过之后由 R1 把模板里的两条正则照抄进 `.collie/collie.toml`，并同步 SPEC 3.1 的配置块和 11.2 的说明。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b73",
  "head_sha": "4c54d95032a955189309a404247669a5061a8b8f",
  "claims": {
    "commits": ["4c54d95032a955189309a404247669a5061a8b8f"],
    "tests_passed": 1881,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
