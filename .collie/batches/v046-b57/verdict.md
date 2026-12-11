# 批次 v046-b57 审核

## 读了什么
- `task.md`（全文）；`git log` 与 `git diff --stat` 查了 `1b1121e..83c0e72`。去掉 `.collie/batches` 后共两个提交：`e603ee0 docs: issue v046-b57 task envelope`（放入 `test/acceptance/v046-b57/` 的三个文件），`83c0e72 cli: follow rebuilds a pinned R2 dir…`（只改了 `src/follow.ts`，+65/−3）。
- `src/follow.ts` 的完整 diff，以及第 170–285 行（`isPinnedDirIntact`、`removePinnedDir`、`preparePinnedR2` 全部）。
- `src/git.ts` 第 1–51 行（`git()` 在退出码非零时 reject；`revParse` 用 `--verify …^{commit}`）。
- SPEC 第 3599–3604 行（16.34 中 v046-b57 一段）、第 2686 行（14.44 留下的问题）。
- `test/acceptance/v046-b57/MAP.md`、`new.test.ts`、`keep.test.ts` 全文。
- `test/follow.test.ts` 只用 grep 查了含 `pinned`/`固定版本` 的行。
- `git log --format='%h %s' 1b1121e..83c0e72 -- test/acceptance` 只有信封提交 `e603ee0`。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 目录已存在时先查 `rev-parse HEAD` 等于固定版本的 40 位 sha | 条目 1 | `src/follow.ts:181` `git(pinnedDir, ['rev-parse', 'HEAD'])`；`:182` `if (head !== pinnedFullSha) return false;`；`:238` `pinnedFullSha = await revParse(root, pinnedSha);` 把短 sha 解析成 40 位 | ✓ |
| 再查 `status --porcelain --untracked-files=no` 输出为空 | 条目 1 | `:188` `git(pinnedDir, ['status', '--porcelain', '--untracked-files=no'])`；`:189` `return status.trim() === '';` | ✓ |
| 两件都成立才复用 | 条目 1 | `:242` `if (await isPinnedDirIntact(pinnedDir, pinnedFullSha)) return pinnedDir;`。不是 git 工作区时 rev-parse 抛错，`:183-186` 的 catch 返回 false | ✓ |
| 有一件不成立就删掉整个目录，只删这一个路径 | 条目 1 / 禁止 | `:244` `removePinnedDir(pinnedDir)`；`:199-210` 只在 `pinnedDir` 里逐项删，最后 `rmdirSync(pinnedDir)` | ✓ |
| `node_modules` 只断开链接 | 条目 1 | `:207` `if (entry.isSymbolicLink()) unlinkSync(child);`。实验 5 证实链接指向的那一份没有被动 | ✓ |
| 删完跑 `git worktree prune` | 条目 1 | `:245` `await git(root, ['worktree', 'prune']);` | ✓ |
| 照目录不存在时的办法重建 | 条目 1 | 删掉后接着走原来的 `:249` `worktree add --detach`，以及原有的 lock 比对、链接或 `npm ci`（`:272`） | ✓ |
| 准备失败时的通知与退避、`npm ci` 失败的处理不变 | 条目 1 / 禁止 | diff 没有碰 `:270-280`（`worktree remove --force`、throw）和调用方 | ✓ |
| 目录命名、第一次新建的办法不变 | 禁止 | diff 没有碰 `dirName` 与 `worktree add` 那几行 | ✓ |
| 不改别的文件，`src/` 里只改 `src/follow.ts` | 条目 2 / 禁止 | `git diff --stat` 里 worker 只改了 `src/follow.ts` | ✓ |
| 不碰受保护路径；acceptance 目录只有信封提交 | 禁止 | `git log -- test/acceptance` 只有 `e603ee0 docs: issue …` | ✓ |
| 不新增依赖，测试里不起真实子进程、不碰真实网络 | 禁止 | 没有改 `package.json`；worker 没有加测试 | ✓ |
| 变异检查的清单 | — | diff 里没有 `scripts/mutation.ts` | 无变化 |
| 不变量数值变化 | — | diff 里没有 `test/invariants.test.ts` | 无 |
| 被改写或删去的断言 | — | 已有的测试文件一个都没改 | 无 |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new `S1: deleted tracked file…` | 是：文件回来了，内容等于 `git show`；第二轮正好一次 `--continue`，cli 路径在固定版本目录里 | 会。跳过 status 检查（实验 3）或不 prune（实验 2），S1 都失败 |
| S2 | new `S2: changed tracked file…` | 是：内容等于 `git show`，并且起了队列 | 会（实验 3） |
| S3 | new `S3: removed .git file…` | 是：HEAD 是 40 位且等于固定版本 | 会（实验 2）。只是 S3 靠 rev-parse 抛错走进 catch，HEAD 的比较本身没有用例守（见实验 1） |
| K1 | keep `K1` | 是：`marker.txt` 还在；没有 `npm ci`；起了一次队列 | 会。完好的目录如果被误判成坏的，marker 就没了 |
| K2 | keep `K2` | 是：HEAD 等于固定版本；`npm ci` 正好一次，cwd 是固定版本目录 | 会 |
| K3 | keep `K3` | 是：目录被删、通知一次、退避期内什么都不做、退避过后建成并起队列 | 会 |
| K4 | keep `K4` | 是：系统临时目录里没有新的 `collie-r2-` 目录 | 会 |
| K5 | keep `K5` | 是：无关目录和里面的文件都还在；主仓库里所有 porcelain 行都以 `??` 开头 | 会。把删除范围扩到父目录就会失败 |

情形里有两处没有用例守，`task.md` 的情形本身也没写到，见实验 1 和实验 5：
- HEAD 指向了别的提交、但没有被跟踪的改动。
- 坏目录里有 `node_modules` 链接（沙箱没有 `package-lock.json`，所以从来不会建出链接）。

## 做过的实验
先把 `src/follow.ts` 备份到 `.scratch/follow.ts.bak`。每做完一个实验就 `cp` 回去，再 `cmp` 确认还原了（每次都打印了 `restored`）；下一个实验开始前 `git diff --stat` 只显示这一次的一行改动。

1. **撤一次：去掉 HEAD 比较。** 把 `src/follow.ts:182` 改成 `void head;`，然后跑 `npx vitest run test/acceptance/v046-b57 test/follow.test.ts`，结果 `Tests  41 passed (41)`。HEAD 比较这一处没有任何测试守着，记为 test_gap。
2. **撤一次：去掉 `worktree prune`。** 注释掉 `:245`，跑验收测试：`Tests  4 failed | 4 passed (8)`，失败的是 S1、S2、S3、K5（`worktree add` 拒绝一个已登记的路径）。有测试守着。
3. **撤一次：跳过 status 检查。** 把 `:189` 改成 `return true`，跑验收测试：`Tests  2 failed | 6 passed (8)`，失败的是 S1、S2。有测试守着。
4. **试边界：写了临时测试 `test/scratch/probe.test.ts`。** 跑的时候设了 `TMPDIR=.scratch/tmp`，跑完已删掉。沙箱里放了 `package-lock.json` 和被 ignore 的 `node_modules/pkg/index.js`，让固定版本目录建出 `node_modules` 链接；`固定版本` 写的是 7 位短 sha。三条用例在原实现上 `Tests  3 passed (3)`：
   - (a) 短 sha、目录完好：复用，marker 还在，起了一次队列。
   - (b) 在固定版本目录里 `git checkout --detach` 到另一个提交：重建后 HEAD 等于固定版本，marker 没了，起了队列。
   - (c) 删掉被跟踪的 `package-lock.json` 让目录变坏：主仓库 `node_modules/pkg/index.js` 内容不变；链接重新建好并指向主仓库的 `node_modules`；没有 `npm ci`；`worktree list` 里正好 2 个工作区（没有留下残余登记）。
5. **撤一次，用临时测试验证。**
   - 把 `:182` 改成 `void head;`：probe (b) 失败（`1 failed | 2 passed`）。说明 (b) 能守住 HEAD 比较，而验收测试里没有对应的用例。
   - 把 `:207` 改成「先删链接指向目录里的 `pkg` 再断开链接」：跑 probe、验收测试和 `test/follow.test.ts`，结果 `Tests  1 failed | 43 passed (44)`，失败的只有 probe (c)。「不动 `node_modules` 指向的那一份」只有我的临时测试守着。
   - 把 `:238` 的 `revParse` 去掉（短 sha 不再解析成 40 位）：同一组测试 `1 failed | 43 passed (44)`，失败的只有 probe (a)。短 sha 的复用路径没有用例守。

最后 `git status --short` 只有 `?? .scratch/` 和 R2 放的 `?? node_modules`，`src/follow.ts` 已经还原。

## 结论与理由
条目 1 的每一步都有对应的代码，删除范围和 `node_modules` 的处理也用实验证实了是对的。条目 2 的范围也守住了：只改了 `src/follow.ts`，没有动已有测试，也没有碰受保护路径。实现上没有查出缺口，结论是 **PASS**。

不过验收测试有三处守不住：HEAD 比较、`node_modules` 链接指向的那一份、短 sha 的复用。这三处写进 `test_gaps`。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b57",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "条目 1 的「rev-parse HEAD 等于固定版本 40 位 sha」：src/follow.ts:182 的比较改成不比，test/acceptance/v046-b57 与 test/follow.test.ts 全绿（41 passed）。S3 只靠 rev-parse 抛错走 catch，没有用例造出「目录是完好的工作区，但 HEAD 指向别的提交」。缺一条：在固定版本目录里 checkout --detach 到另一个提交，再跑一轮后 HEAD 等于固定版本。",
    "条目 1 的「node_modules 只断开链接，不动它指向的那一份」：验收沙箱没有 package-lock.json，固定版本目录里从来没有 node_modules 链接。把 src/follow.ts:207 改成先删链接目标里的内容，相关测试全绿，只有 reviewer 的临时测试失败。缺一条：lock 相同、建出链接后让目录变坏再跑一轮，断言主仓库 node_modules 的内容还在、链接重新建好、worktree list 里没有残余登记。",
    "SPEC 16.34「等于 40 位 sha」在 `固定版本` 写短 sha 时的复用路径：去掉 src/follow.ts:238 的 revParse，完好的目录每轮都会被删掉重建，验收测试与 follow.test.ts 全绿。缺一条：固定版本写 7 位，目录完好时直接复用（未跟踪的 marker 还在）。"
  ],
  "reason": "条目 1 的检查、只删本目录、prune、重建都已做到；改动只在 src/follow.ts，没有改已有断言。实验没有查出实现缺口。HEAD 比较、node_modules 链接目标、短 sha 复用三处没有用例守，写进 test_gaps。"
}
```
