# 批次 v046-b75 汇报

## 做了什么

只改了 `src/cli.ts`（提交 769b921）：

1. **先确认手册齐全**：`CliDeps` 新增可选字段 `manualsDir?: string`（测试钩子）。缺省的手册目录是 `COLLIE_ROOT = join(import.meta.dirname, '..')`，也就是 `src/cli.ts` 所在目录的上两级。`TEMPLATE` 改成从同一个 `COLLIE_ROOT` 取，路径和原来一样。三个文件名取自 `src/roles/` 的 `WORKER_MANUAL`、`TESTER_MANUAL`、`REVIEWER_MANUAL` 常量，组成 `MANUALS` 数组，没有另写字面量。`init` 第一步就检查这三份；缺几份就往 `deps.err` 写几行 `missing handbook <文件名> in <目录>`，以 `EXIT_CODES.ERROR`（1）退出。这时配置、`.gitignore`、手册都还没写。
2. **抄手册**：写完配置和 `.gitignore`，输出原来那行 `created .collie/collie.toml for …` 之后，按 worker、tester、reviewer 的顺序逐份处理：
   - 目标根目录（`deps.cwd`）已有同名文件的，输出 `left <文件名> (already exists)`，文件不动。这一步不看 `--force`。
   - 没有的，用 `copyFileSync` 逐字节复制，输出 `created <文件名>`。
3. 别的都没动：`templates/collie.toml`、三份手册、`.gitignore` 的规则、别的命令都没改，已有测试和断言也一条没改。

## 测试结果

- `npm run lint`：exit 0。prettier 第一次报了 `src/cli.ts` 的格式问题，`prettier --write` 修好之后通过。
- `npm run typecheck`：exit 0
- `npm test`（提交前最后一次）：Test Files 129 passed (129)，Tests 1901 passed (1901)。其中包括 `test/acceptance/v046-b75/`。
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- 手册检查放在了配置是否已存在、仓库地址能否推出这两项检查之前。所以手册缺失、而配置又已存在（且没带 `--force`）时，报的是缺手册，不是 `already exists`。两种情况都不写任何东西，退出码都是 1，task 和 SPEC 没有规定这两个报错谁先谁后。
- 有一个小的边界情况没有处理：检查文件存在和复制之间没有加 `COPYFILE_EXCL`，单线程的 CLI 里不会出现两者之间被插入文件的情况。
- 其余无。没有新增依赖，也没有动受保护的路径。

## 下一步建议

- 按 SPEC 16.50，R1 可以更新 SPEC 5 命令表里 `collie init` 那一行，并在 14.47 记上落地。
- `collie init` 不会提交生成的手册，外部项目的使用说明里应提醒：init 之后要先把三份手册提交，否则 `worktree_clean` 过不了，测试 agent 也读不到手册。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b75",
  "head_sha": "769b9211ff41a8faecad8283763125451865a1fe",
  "claims": {
    "commits": ["769b9211ff41a8faecad8283763125451865a1fe"],
    "tests_passed": 1901,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
