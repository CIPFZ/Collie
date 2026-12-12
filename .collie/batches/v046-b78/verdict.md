# 批次 v046-b78 审核

## 读了什么
- `git log` 和 `git diff fb43be66..2a89db60 -- . ':(exclude).collie/batches'`：一个信封提交（`2d3c037 docs: issue`）加一个 worker 提交（`2a89db6`）。只改了 `test/cli.test.ts`（+70/−1）和 `test/invariants.test.ts`（+14）。
- `.collie/batches/v046-b78/task.md` 全文。
- `src/git.ts:283-295`（`push` 的签名）。
- `src/cli.ts:95-188`（`CliDeps.manualsDir`、`MANUALS`、`init` 全函数）。
- `test/cli.test.ts:1-141`（import、已有的三条 init 用例、新加的三条用例）。
- `test/support/sandbox.ts:165-188`（`cli()` 把 `extra` 合进 deps）。
- `test/invariants.test.ts` 的 diff 段（约 :817-830）。
- SPEC 里 `grep` 到的几行：1450-1454、2711、3133、3224、4129（16.50、16.53 的背景）。
- `ls AGENT-*`：Collie 根下三份手册都在。
- 实验时跑过 `npx vitest run test/invariants.test.ts -t "v046-b7"` 和 `npx vitest run test/cli.test.ts -t "v046-b78"`，见「做过的实验」。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 条目1：invariants 加用例，标题一字不差 | 条目1 | `test/invariants.test.ts`（diff +818）：`it('src/git.ts push: the time limit is exactly number, with no default (SPEC 16.49, v046-b78)'` | ✓ |
| 条目1：参数表里 `timeoutMs` 那一段去掉空白后必须是 `timeoutMs:number` | 条目1 | diff +820 用正则 `export async function push\(([\s\S]*?)\)\s*:\s*Promise<void>\s*\{` 取参数表；+826 `.replace(/\s/g,'').split(',')`；+827 筛出 `startsWith('timeoutMs')` 的项；+829 `expect(limit).toEqual(['timeoutMs:number'])` | ✓（四种写法都失败，见实验 1） |
| 条目1：v046-b76 那条用例不动 | 条目1 | 该用例所在区域 diff 无改动，新用例接在它后面（hunk 只有 `+`） | ✓ |
| 条目2a：manualsDir 里放自写的三份手册，退出码 0，目标里逐字节相同 | 条目2 | `test/cli.test.ts`（diff +89-100）：自写内容；`expect(...equals(readFileSync(join(repoRoot, m)))).toBe(false)` 先确认和 Collie 根下的不同；`toBe(0)`；`readFileSync(join(target,m)).equals(readFileSync(join(manualsDir,m)))).toBe(true)` | ✓ |
| 条目2b：只给 worker 手册时退出码 1；报缺的行正好两行，tester、reviewer 各一行；`.collie/`、`.gitignore`、手册都没写 | 条目2 | diff +102-118：`toBe(1)`；`reported` 的长度为 2；tester、reviewer 各 1 行；worker 不在其中；`existsSync(.collie)` 和 `existsSync(.gitignore)` 为 false；`agentFiles(target)` 为 `[]` | ✓ |
| 条目3：两条什么都不写的路上没有手册；第一条路上 collie.toml 不变；两处的输出文字 | 条目3 | diff +120-140：路一 `toBe(1)`，输出含 `already exists`，toml 内容 `toBe(config)`，`agentFiles(existing)` 为 `[]`；路二 origin 设为 gitlab、不带 `--repo`，`toBe(1)`，输出含 `pass --repo <url>`，`agentFiles(gitlab)` 为 `[]` | ✓ |
| 目标仓库照 `freshRepo` 在 `box.dir` 下另 `git init`，经 `extra.cwd` 传入；`manualsDir` 写进 `extra` | 条目3 | diff +78-83 `freshRepo`：`join(box.dir,name)` + `git init -q`；调用处是 `{ cwd: target, manualsDir }`；sandbox.ts:186 的 `...extra` 会覆盖 `cwd` | ✓ |
| 不改 `src/` | 额外禁止 | `git diff --stat` 只有两个 test 文件 | ✓ |
| 不改写、不删除已有断言；新用例不能永远通过 | 额外禁止 | 唯一的 `−` 行是 `test/cli.test.ts:1` 的 import（加了 `existsSync, readdirSync`），不是断言；新用例改坏实现后都会失败（实验 1-3） | ✓ |
| 不访问网络、不把生成的文件留在仓库里 | 额外禁止 | 生成的东西都在 `box.dir`（sandbox 临时目录）下；`https://github.com/acme/widgets` 只是参数，origin 用的是 gitlab 的假地址且只做 `remote add`，不 fetch；实验后 `git status --short` 只有 `.scratch/` 和 node_modules 链接 | ✓ |
| 不新增依赖 | 额外禁止 | 没有 package 文件的改动 | ✓ |
| 范围：没有清单之外的文件 | 只加不改 | 只改了条目点名的两个文件 | ✓ |
| `scripts/mutation.ts` 清单 | 第 2 节 | diff 不含该文件 | 无变化 |
| 不变量数值变化 | — | 无 | — |
| 被改写或删去的断言 | — | 无 | — |

## 做过的实验
每次实验前都把被改的文件备份到 `.scratch/`，试完拷回，并用 `cmp` 确认已还原。

1. **改 `src/git.ts:287`，跑 `npx vitest run test/invariants.test.ts -t "v046-b7"`：**
   - `timeoutMs?: number,` → `× ...exactly number, with no default (SPEC 16.49, v046-b78)`，b76 那条也失败。
   - `timeoutMs: number = 120000,` → 新用例 `×`（`Tests 1 failed | 2 passed`）。b76 那条通过，这正是本批次要补的缺口。
   - `timeoutMs: number | undefined,` → 新用例 `×`。
   - `limitMs: number,` → 两条都 `×`。
   - 另试了 `timeoutMs: Number,` → `×`。
   - 有两次 sed 写坏了（注释写法和 `& {}` 写法），结果作废，不计。
   - 还原后：`Tests 3 passed`。
2. **复制来源改成 `COLLIE_ROOT`**（`src/cli.ts:184` 改成 `copyFileSync(join(COLLIE_ROOT, m), dest)`）→ `× init copies the manuals from manualsDir...`，`AssertionError: expected false to be true`。
3. **只报缺的第一份**（`src/cli.ts:148` 改成 `deps.err(... ${absent[0]} ...)`）→ `× init names every missing manual...`，`expected [ Array(1) ] to have a length of 2 but got 1`。
4. **抄手册那一段挪到两项检查之前**（用 `.scratch/moveC.py`）→ `× init writes no manual on the paths that write nothing`，`expected [ 'AGENT-reviewer.md', …(2) ] to deeply equal []`。
5. **只挪到 `--repo` 检查之前**（单独试第二条路，`.scratch/moveD.py path2`）→ 同一条用例 `×`。说明第二条路是单独守住的，不是靠第一条路顺带失败。
6. **缺手册的检查挪到写完配置之后**（`moveD.py late`，也就是先写 `.collie/` 再报缺）→ `× init names every missing manual...`，`expected true to be false`。说明「什么都不写」这一半也守住了。

最后 `git status --short` 只有 `?? .scratch/` 和 `?? node_modules`，实现文件都已还原。

## 结论与理由
结论是 PASS。
- 三个条目的用例都在，标题一字不差，断言覆盖了条目写的每一项结果。
- task 点名的每一种改坏写法，相应的用例都会失败；另加的几种改法也会失败（见实验 5、6 和 `Number`）。
- 只动了两个测试文件，没有改已有断言，没碰 `src/` 和受保护路径。
- 实验没有查出实现缺口，也没有发现守不住的测试。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b78",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "四条新用例按条目写成，task 点名的每种改坏写法（可选参数、默认值、并上 undefined、改名；复制来源换成 Collie 根；只报第一份；抄手册挪到检查之前）都让对应用例失败；只改了两个测试文件，没有改已有断言。"
}
```
