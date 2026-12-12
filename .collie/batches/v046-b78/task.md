---
schema_version: 1
run_id: r-20261212132509
batch_id: v046-b78
base_sha: fb43be662a687982fbc143ba8a994d2ea41c6c68
created_at: 2026-12-12T13:25:10.307Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b78：测试补硬（十）：`push` 的时限没有默认值；`collie init` 的复制源、缺多份、不写的路上没有手册（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.49。`test/invariants.test.ts` 加一条用例，标题是 `src/git.ts push: the time limit is exactly number, with no default (SPEC 16.49, v046-b78)`：读 `src/git.ts` 的文本，`export async function push(` 的参数表里 `timeoutMs` 这一个参数的类型就是 `number`——没有问号、没有默认值、没有并上别的类型、参数名就是 `timeoutMs`。做法由你定；一种做法是取参数表里从 `timeoutMs` 到下一个逗号（或参数表末尾）的那一段，去掉空白之后必须等于 `timeoutMs:number`。
   把 `src/git.ts` 的那一个参数改成下面四种写法，这条用例都必须失败：`timeoutMs?: number,`；`timeoutMs: number = 120000,`；`timeoutMs: number | undefined,`；换一个参数名。现在的写法（`timeoutMs: number,`）必须通过。
   v046-b76 加的那条用例（`src/git.ts push takes a required time limit (SPEC 16.49, v046-b74)`）不动，它的断言一条不改。
2. 读 SPEC 16.50。`test/cli.test.ts` 加两条用例，各测 `collie init` 抄手册的一处：
   - 标题 `init copies the manuals from manualsDir, not from the Collie root (SPEC 16.50, v046-b78)`：`manualsDir` 里三份手册都是自己写的内容（不要抄 Collie 根下的），`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 0，目标仓库里三份手册和 `manualsDir` 里的逐字节相同。把 `src/cli.ts` 里复制手册的来源从 `manualsDir` 换成 Collie 的根目录，这条用例必须失败。
   - 标题 `init names every missing manual, one line each, and writes nothing (SPEC 16.50, v046-b78)`：`manualsDir` 里只有 `AGENT-worker.md`，同一个命令退出码 1；输出里报缺手册的行正好两行，一行写着 `AGENT-tester.md`，一行写着 `AGENT-reviewer.md`；`.collie/`、`.gitignore`、三份手册都没有被写。把 `src/cli.ts` 改成只报缺的第一份，这条用例必须失败。
3. 读 SPEC 16.50。`test/cli.test.ts` 加一条用例，标题 `init writes no manual on the paths that write nothing (SPEC 16.50, v046-b78)`：`collie init` 什么都不写就退出的两条路上，三份手册也都没有写——目标仓库里 `.collie/collie.toml` 已存在又没带 `--force`（退出码 1，输出里有 `already exists`）；origin 不是 GitHub 的地址又没给 `--repo`（退出码 1，输出里有 `pass --repo <url>`）。
   第一条路上那个已有的 `.collie/collie.toml` 内容没有变；两条路上根目录都没有多出 `AGENT-` 开头的文件。把 `src/cli.ts` 里抄手册的那一段挪到这两项检查之前，这条用例必须失败。
   只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/` 下（`test/acceptance/` 除外）提到 `manualsDir` 的用例没有；`test/cli.test.ts` 里 `init` 的三条用例不断言手册；读 `src/git.ts` 参数表的用例只有 v046-b76 加的那一条。
   目标仓库：`Sandbox` 的 `box.root` 里本来就带着 `AGENT-worker.md`、`AGENT-reviewer.md`（`test/support/sandbox.ts` 放进去给角色读的），不能拿它断言手册。照 `test/acceptance/v046-b75/new.test.ts` 的 `freshRepo`，在 `box.dir` 下另 `git init` 一个目录，经 `extra.cwd` 交给 `main`；`manualsDir` 直接写进 `extra`。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/invariants.test.ts test/cli.test.ts` | exit 0 |
| 新的四条用例在 | `grep -qF "the time limit is exactly number, with no default (SPEC 16.49, v046-b78)" test/invariants.test.ts && grep -qF "init copies the manuals from manualsDir, not from the Collie root" test/cli.test.ts && grep -qF "init names every missing manual, one line each, and writes nothing" test/cli.test.ts && grep -qF "init writes no manual on the paths that write nothing" test/cli.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 测试里访问网络；把生成的文件留在仓库里
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b78/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b78` 为提交信息单独提交并推送该文件。
