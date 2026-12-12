# 批次 v046-b78 汇报

## 做了什么

1. `test/invariants.test.ts`（在 `structural invariants: push time limit (SPEC 16.49)` 这个 describe 里）新加用例 `src/git.ts push: the time limit is exactly number, with no default (SPEC 16.49, v046-b78)`：用和 v046-b76 那条一样的正则取出 `export async function push(` 的参数表，去掉所有空白后按逗号切开，挑出以 `timeoutMs` 开头的项，断言结果正好是 `['timeoutMs:number']`。v046-b76 那条用例一字未动。
   我临时把 `src/git.ts` 改成四种写法挨个跑过：`timeoutMs?: number,`、`timeoutMs: number = 120000,`、`timeoutMs: number | undefined,`、`limitMs: number,`，新用例每次都失败；还原后通过。
2. `test/cli.test.ts`（在 `cli: init, show and the R2 commits` 这个 describe 里）新加两条用例：
   - `init copies the manuals from manualsDir, not from the Collie root (SPEC 16.50, v046-b78)`：`manualsDir` 里三份手册的内容是测试自己写的，并先断言它们和 Collie 根下的不同；`init --repo https://github.com/acme/widgets --name widgets` 退出码 0，目标仓库里的三份手册和 `manualsDir` 里的逐字节相同。临时把复制来源改成 `COLLIE_ROOT` 后这条失败。
   - `init names every missing manual, one line each, and writes nothing (SPEC 16.50, v046-b78)`：`manualsDir` 里只放 `AGENT-worker.md`，退出码 1；输出里提到手册文件名的行正好两行，`AGENT-tester.md`、`AGENT-reviewer.md` 各占一行，没有提到 `AGENT-worker.md` 的；`.collie/`、`.gitignore`、`AGENT-*` 都不存在。临时改成只报缺的第一份（`absent.slice(0, 1)`）后这条失败。
3. `test/cli.test.ts` 新加 `init writes no manual on the paths that write nothing (SPEC 16.50, v046-b78)`，覆盖两条路：
   - 路 1：目标仓库里预先放好 `.collie/collie.toml`，不带 `--force`。断言退出码 1、输出含 `already exists`、文件内容没变、根目录没有 `AGENT-` 开头的文件。
   - 路 2：目标仓库的 origin 是 gitlab 地址，不带 `--repo`。断言退出码 1、输出含 `pass --repo <url>`、根目录没有 `AGENT-` 开头的文件。
   临时把复制手册的那段循环挪到这两项检查之前，这条用例失败（`expected [ 'AGENT-reviewer.md', …(2) ] to deeply equal []`）。
   三条 cli 用例的目标仓库都是在 `box.dir` 下另外 `git init` 出来的，经 `extra.cwd` 传给 `main`；`manualsDir` 是 `CliDeps` 里已有的可选字段，直接写进 `extra`，不需要类型断言。

上面所有临时改动都在 `/tmp` 留了备份，跑完就还原并删掉了备份。`git status` 确认 `src/` 下没有任何改动。

## 测试结果

- `npm run lint`：exit 0（eslint 无错误，prettier 全部通过）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 129 passed (129)，Tests 1907 passed (1907)
- `npm test -- test/invariants.test.ts test/cli.test.ts`：Test Files 2 passed，Tests 126 passed
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`
- 验收表里的四条 grep：四个标题都在。

## 偏离或疑问

无。只加了用例，没有改写或删掉已有断言，没有动 `src/`、受保护路径或 mutation 清单，也没有加依赖。

## 下一步建议

v046-b78 列出的 test_gaps 都已补上。如果要用 npm 包分发 Collie（SPEC 14.57），`package.json` 的 `files` 还需要把三份手册加进去。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b78",
  "head_sha": "2a89db6030571706a404a97948e06e1bc8e6c1ca",
  "claims": {
    "commits": ["2a89db6030571706a404a97948e06e1bc8e6c1ca"],
    "tests_passed": 1907,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
