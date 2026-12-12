# 批次 v046-b75 审核

## 读了什么

- diff `e0994f5..769b921`（排除 `.collie/batches`）：`src/cli.ts` 的新增段与 `init` 全文（:96-188）、`test/acceptance/v046-b75/MAP.md`、`new.test.ts`、`keep.test.ts` 全文。
- `task.md` 全文；`SPEC.md:4065-4080`（16.50）、`SPEC.md:318-348`（3.5）；`src/roles/worker.ts:22`、`tester.ts:16`、`reviewer.ts:21` 的手册常量与三个文件开头的 import；`test/cli.test.ts:22-90`（`init` 的三条用例）；`test/support/sandbox.ts:170-188`（`cli` 的 `extra` 合并）；`src/run.ts:76-84`（`EXIT_CODES`）。
- 跑过的命令：`npx vitest run test/acceptance/v046-b75`（基线一次、还原后一次，均 7 passed）、`npx vitest run test/cli.test.ts`（22 passed），以及第 5 节的各次实验。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 手册文件名用 `src/roles/` 的三个 `*_MANUAL` 常量，不另写字面量 | 条目 1 | `src/cli.ts:17-19` 导入；`:106` `const MANUALS = [WORKER_MANUAL, TESTER_MANUAL, REVIEWER_MANUAL] as const;`；`grep -n "AGENT-" src/cli.ts` 无输出 | ✓ |
| 写任何东西之前先确认三份都在 | 条目 1 / SPEC 16.50 | `src/cli.ts:144-150`，位于 `:151` 配置检查、`:167` `mkdirSync`、`:168` `writeFileSync` 之前 | ✓ |
| 缺哪一份往 `deps.err` 输出一行、写明缺的是哪一份 | 条目 1 | `src/cli.ts:148` `for (const m of absent) deps.err(\`missing handbook ${m} in ${manualsDir}\n\`);`；S3 断言输出含 `AGENT-reviewer.md`；临时用例两份缺失时看到两行各写一份 | ✓ |
| 缺手册时退出码 1，配置、`.gitignore`、手册一样都不写 | 条目 1 | `src/cli.ts:149` `return EXIT_CODES.ERROR`（`src/run.ts:82` `ERROR: 1`）；`new.test.ts:108-112` 断言 `.collie`、`.gitignore` 都不存在、根目录无 `AGENT-*`；E2 把检查挪到写配置之后，S3 报 `expected true to be false` | ✓ |
| 手册目录缺省是 Collie 仓库根 | 条目 1 / SPEC 16.50 | `src/cli.ts:103-104` `COLLIE_ROOT = join(import.meta.dirname, '..')`，`TEMPLATE` 改用它（与改前等价）；`:145` `deps.manualsDir ?? COLLIE_ROOT`；S1/S2 不传 `manualsDir`，比较对象是仓库根的同名文件 | ✓ |
| `CliDeps` 加可选 `manualsDir?: string` | 条目 1 | `src/cli.ts:99-100` | ✓ |
| 写完配置和 `.gitignore` 之后才逐个抄手册 | 条目 2 | `src/cli.ts:167-176`（mkdir、写配置、写 gitignore）→ `:177` created 行 → `:179-187` 抄；E4 把抄挪到 `:177` 之前，S1 与 K1 SSH 两条失败 | ✓ |
| 目标已有同名文件一个字节不动，带不带 `--force` 一样 | 条目 2 | `src/cli.ts:181-183`：只 `existsSync(dest)` 判 left，循环里没有 `opts.force`；`init` 里 `force` 只出现在 `:152`；E1 改成总是 `copyFileSync`，S2 在 `new.test.ts:84` 失败 | ✓ |
| 没有的才写，内容与源文件逐字节相同 | 条目 2 | `src/cli.ts:184` `copyFileSync(join(manualsDir, m), dest)`；`new.test.ts:59-61` 用 `Buffer.equals` 与仓库根比 | ✓ |
| 输出：`created .collie/collie.toml for …` 不变，每个手册各一行、文件名用常量拼 | 条目 2 | `src/cli.ts:177` 与改前同字符串；`:182` `left ${m} (already exists)`；`:185` `created ${m}`；`new.test.ts:70-75` 断言三行都在 created 行之后，`new.test.ts:85` 断言 left 行 | ✓ |
| 只改 `src/cli.ts`，不动 `templates/`、手册、`.gitignore` 规则、别的命令 | 条目 3 / 额外禁止 | `git diff --name-only base..head`：`src/cli.ts` 与三份验收测试（后者的唯一提交是信封 `42aac7b docs: issue v046-b75 task envelope`） | ✓ |
| 已有断言一条都不改 | 条目 3 | diff 里没有任何已有测试文件；`test/cli.test.ts` 不在 diff 内，单独跑 22 passed | ✓ |
| 额外禁止：受保护路径 | 额外禁止 | R2 记 0 行；name-only 无 `AGENT-*.md`、`templates/` | ✓ |
| 额外禁止：缺手册时照样生成配置 | 额外禁止 | `src/cli.ts:147-150` 在写配置之前返回；S3 的状态断言 | ✓ |
| 额外禁止：新增依赖 | 额外禁止 | `src/cli.ts` 只多 `node:fs` 的 `copyFileSync` 与三个既有常量模块；R2 记 0 项 | ✓ |
| 额外禁止：删/跳过测试、改写断言 | 额外禁止 | 无测试文件被改 | ✓ |
| 额外禁止：改动配置、`.gitignore` 的现有做法 | 额外禁止 | `src/cli.ts:151-176` 与改前逐字相同（diff 里只有新增块与 `TEMPLATE` 那一行的替换） | ✓ |
| 不变量数值变化 | — | 无（`test/invariants.test.ts` 不在 diff 内） | — |
| 被改写或删去的断言 | — | 无（diff 内没有任何已有测试文件，`scripts/mutation.ts` 也不在 diff 内） | — |

## 情形与验收测试

| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | `new.test.ts:50-76` | 是：退出码 0、三份存在且 `Buffer.equals` 与仓库根相同、`.collie/collie.toml`、`.collie/batches`、`.gitignore` 行、`created … for widgets (…)` 行不变且三条 `created AGENT-<角色>.md` 都在它之后 | 会（E1 让复制逻辑出错、E4 让顺序出错都在 S1 上红） |
| S2 | `new.test.ts:78-96` | 是：自写内容原样、`left AGENT-worker.md (already exists)`、另两份与源逐字节相同、带 `--force` 再跑一次 worker 手册仍不变 | 会（E1 在 `:84` 失败） |
| S3 | `new.test.ts:98-113` | 是：退出码 1、输出含 `AGENT-reviewer.md`、`.collie` 与 `.gitignore` 都不存在、根目录无 `AGENT-*` | 会（E2 在状态断言 `expected true to be false` 失败） |
| K1 | `keep.test.ts:29-39`、`:41-48`、`:50-60`、`:62-73` | 是：退出码、`already exists` / `pass --repo <url>`、写入状态、SSH 转 https、输出第一行、`.gitignore` 不重复 | 会（`created` 行或 `.gitignore` 逻辑一动即红；E4 让 K1 SSH 条失败） |

## 做过的实验

- **E1 撤一次（覆盖保护）：** 删掉 `src/cli.ts:181-183` 的 `existsSync(dest)` 分支，改成一律 `copyFileSync` 并输出 `created`。`npx vitest run test/acceptance/v046-b75` → `Tests 1 failed | 6 passed`，失败点 `new.test.ts:84`（`expected '# 我们自己的 worker 手册…' to be …`）。守得住，已还原（`cmp` 通过）。
- **E2 撤一次（先检查后写）：** 把 `:144-150` 的检查整块挪到 `:177`（写配置与 `.gitignore` 之后）。→ `Tests 1 failed | 6 passed`，S3 报 `AssertionError: expected true to be false`（`.collie` 已被写出）。守得住，已还原。
- **E3 撤一次（复制源）：** 只把 `:184` 的源从 `join(manualsDir, m)` 换成 `join(COLLIE_ROOT, m)`（存在性检查仍用 `manualsDir`）。→ `Tests 7 passed (7)`，没有任何验收测试失败。这是测试缺口（见 `test_gaps` 第 2 条），实现本身已还原。
- **E4 撤一次（顺序）：** 把 `:179-187` 的整段（含输出）挪到 `:177` 之前。→ `Tests 2 failed | 5 passed`，S1 与 K1「GitHub SSH origin」两条在 putput 顺序断言上红。守得住，已还原。
- **E5 试边界（临时测试放在 `test/acceptance/tmp-b75-review/`，跑完已删）：**
  - 两份手册缺失：`code= 1`，输出 `missing handbook AGENT-tester.md …\nmissing handbook AGENT-reviewer.md …\n`，`.collie` 未生成、根目录无 `AGENT-*`。实现与条目 1 一致；验收测试只有「缺一份」的情形。
  - `manualsDir` 里三份都写成 `custom <名字>` 的自定义内容：`code= 0`，目标仓库里三份正是 `custom <名字>\n`。实现确实从 `manualsDir` 复制；这条没有被任何验收测试覆盖（与 E3 同一处）。
  - 目标仓库已有三份、`manualsDir` 缺 `AGENT-reviewer.md`：`code= 1`，输出缺的那份，`.collie` 未生成。符合 16.50「动手之前先确认三份都在」的无条件检查。
  - 记录一个不构成缺口的观察：`manualsDir` 里若有**同名目录**（而非文件），`existsSync` 判它「在」，之后 `copyFileSync` 抛 `EISDIR`，此时配置、`.gitignore` 与另两份手册已经写出，退出码 1。条目与情形都没有把「目录」算进「在」的判定，缺省手册目录是 Collie 仓库根，这条路径不现实；列在这里供 R1 判断，我没有据此判 FIX。
- 实验后实现文件逐字节还原：`git diff --stat` 为空，`git status --short` 只剩既有的 `node_modules` 链接。

## 结论与理由

三个条目逐条核对都有具体位置，额外禁止一条没犯，已有断言一条没动，diff 只落在 `src/cli.ts` 与随信封进来的验收测试。两种撤法（覆盖保护、先检查后写）和一种顺序撤法实验都被验收测试抓住，说明核心行为守得住；剩下的是验收测试一侧的缺口：手册的复制源没有被区分 `manualsDir` 与仓库根（E3 实测全绿），多份缺失时的输出与「每份各一行」没有用例。按第 3 节记进 `test_gaps`，不影响本批 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b75",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "S3 只覆盖「缺一份」，且输出断言只 toContain 缺的那份名字：把 manualsDir 里只放 AGENT-worker.md 时实现输出两行（tester、reviewer 各一行）、退出码 1、什么都不写，是对的，但把输出改成只报一份、或把缺的那份报成别的名字，验收测试仍会过（new.test.ts:109 只做 toContain）。",
    "没有任何验收用例把 manualsDir 的内容与 Collie 根下的手册区分开：把 src/cli.ts:184 的复制源从 join(manualsDir, m) 换成 join(COLLIE_ROOT, m)（存在性检查仍用 manualsDir），`npm test -- test/acceptance/v046-b75` 7 passed。manualsDir「给了就用它」的复制一侧没有守住，建议加一条把 manualsDir 里写成自定义内容、断言目标仓库拿到的是那一份的用例。",
    "K1 第 1 条（keep.test.ts:32、38）只拿 AGENT-tester.md 当「手册也没写」的证物，worker 与 reviewer 两份在这个路径上没有断言，属次要缺口。"
  ],
  "reason": "三个条目都有文件:行号证据且逐条满足，额外禁止未犯、已有断言未改；覆盖保护、先检查后写、输出顺序三处撤法实验都被验收测试抓到，剩下的问题都在验收测试一侧（复制源未区分 manualsDir、多份缺失无覆盖），记入 test_gaps，不影响本批 PASS。"
}
```
