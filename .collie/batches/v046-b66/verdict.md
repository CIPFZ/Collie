 全部实验完成，实现已还原、测试 38 条全绿。下面写裁决。

# 批次 v046-b66 审核

## 读了什么

- 本批次 diff：`git diff c8ed1c3c..90777321 -- test/follow.test.ts`，`--numstat` 为 `191 0`（纯新增，无删除行），`git status` 里没有 `src/` 改动。
- `test/follow.test.ts` 全文的相关部分：1~30（import）、35~43（`nextRunMd`）、58（`createFakeClock`）、2220~2411（本批次新增的整个 `describe`）。
- `test/support/sandbox.ts` 第 95、117、126 行（沙箱根目录是 `<box.dir>/project`，写 `.collie/collie.toml`）。
- `src/follow.ts` 第 160~285 行全文（`projectName`、`isPinnedDirIntact`、`removePinnedDir`、`preparePinnedR2`），第 505~530、860~865 行（调用点）。
- `SPEC.md` 第 3694~3730 行（16.34 里 v046-b57 那一段）、第 3807~3815 行（16.42）。
- `.collie/batches/v046-b66/task.md` 全文（47 行；**没有**「本批次情形」一节）。
- 命令：`npx vitest run test/follow.test.ts`、`npx vitest run test/follow.test.ts -t "pinned dir integrity"`（反复数次）、以及下面第 5 节列出的那些改坏后的重跑。

## 条目要求与额外禁止

### 条目 1 的总体要求

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 加在 `test/follow.test.ts` | task 条目 1 | `git diff --numstat` 只有 `test/follow.test.ts 191 0` | ✓ |
| `describe` 标题逐字一致 | task 条目 1 | `test/follow.test.ts:2231` `'pinned dir integrity: HEAD comparison, node_modules link, short sha reuse (SPEC 16.34, v046-b66)'` | ✓ |
| 注入的 `pinnedParentDir` | task 条目 1 | `test/follow.test.ts:2305`（`pinnedParentDir: pinnedParent`，`pinnedParent` 在 `beforeEach` 的 2239 行建在 `box.dir` 里）、`:2288` | ✓ |
| 假子进程（不跑真的 `npm ci`） | task 条目 1 | `test/follow.test.ts:2250~2280`：`makeSpawn` 里 `cmd[0]==='npm' && cmd[1]==='ci'` 只计数返回 `OK`；`--continue` 只 `mkdirSync` 一个 q- 目录；`preflight` 返回固定 JSON | ✓ |
| 假时钟 | task 条目 1 | `test/follow.test.ts:2285`（`now: clock.now, sleep: clock.sleep`）、`createFakeClock` 定义在 :58 | ✓ |
| 三条各自在实现改坏时变红 | task 条目 1 | 见「做过的实验」1、2、3 三行，三条各自单独变红 | ✓ |

### 三条用例逐条

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| **HEAD 比较**：先建目录、`rev-parse HEAD` 等于固定版本 sha | task 条目 1 | `test/follow.test.ts:2326` `expect((await git(dir, ['rev-parse', 'HEAD'])).trim()).toBe(pinnedSha);` | ✓ |
| 在固定版本目录里 `git checkout --detach` 到另一个提交 | task 条目 1 | `:2329` `await git(dir, ['checkout', '-q', '--detach', otherSha]);`，`:2330` 断言 HEAD 变成 `otherSha` | ✓ |
| 工作区干净 | task 条目 1 | `:2331` `status --porcelain --untracked-files=no` 为空 | ✓ |
| 换基准提交再跑一轮 | task 条目 1 | `:2333` `await newBase(pinnedSha, 'head');` `:2334` `await cycle(...)` | ✓ |
| 目录被重建且仍是同一个路径 | task 条目 1 | `:2336` `expect(onlyPinnedDir()).toBe(dir);` | ✓ |
| `HEAD` 是 40 位 | task 条目 1 | `:2337` `expect(head).toMatch(/^[0-9a-f]{40}$/);` | ✓ |
| `HEAD` 等于固定版本提交 | task 条目 1 | `:2338` `expect(head).toBe(pinnedSha);` | ✓ |
| **拿掉 HEAD 比较必须失败** | task 条目 1 | 实验 1：删 `src/follow.ts:182` 后此条红 | ✓ |
| **`node_modules` 链接**：沙箱提交 `package-lock.json` | task 条目 1 | `:2342` `box.write('package-lock.json', '{"lockfileVersion": 3}\n', box.root)`，`:2345` `commitAll` | ✓ |
| 沙箱里先建 `node_modules`、放文件、写进 `.gitignore` | task 条目 1 | `:2347` `mkdirSync(modules, …)`、`:2348` `writeFileSync(join(modules,'keep.txt'),'keep\n')`、`:2344` `.gitignore` 含 `node_modules/` | ✓ |
| 锁文件相同 → 目录里建出指向沙箱的链接 | task 条目 1 | `:2356` `lstatSync(link).isSymbolicLink()` 为 true、`:2357` `realpathSync(link)===realpathSync(modules)`；`:2360` `npmCi()` 为 0（确实走链接、没跑 `npm ci`） | ✓ |
| 删掉一个被跟踪的文件弄坏目录 | task 条目 1 | `:2363` `unlinkSync(join(dir,'tracked.txt'))`（`tracked.txt` 在 `:2343` 提交） | ✓ |
| 换基准提交再跑一轮 | task 条目 1 | `:2365` `newBase(pinnedSha,'link')`、`:2366` `cycle` | ✓ |
| 沙箱 `node_modules` 里那个文件还在 | task 条目 1 | `:2369` `expect(existsSync(join(modules,'keep.txt'))).toBe(true);`、`:2370` 内容 `=== 'keep\n'` | ✓ |
| 重建后 `node_modules` 又是链接、指向同一份 | task 条目 1 | `:2371` 目录仍是同一路径、`:2372` `tracked.txt` 回来了、`:2373` `isSymbolicLink()` true、`:2374` `realpathSync` 相等 | ✓ |
| `git worktree list` 里只出现一次 | task 条目 1 | `:2376~2385`，`:2385` `expect(entries).toHaveLength(1)`；过滤用 `p === dir \|\| p === realDir`（`:2381`），把两种路径写法都算成同一个 | ✓ |
| **改成先删链接指向的那一份必须失败** | task 条目 1 | 实验 2：`src/follow.ts:207` 改成先 `rmSync(realpathSync(child))` 后红在 `:2369` | ✓ |
| **短 sha 复用**：「固定版本」写 7 位 | task 条目 1 | `:2389` `const shortSha = baseSha.slice(0, 7);`、`:2390` 写进 `nextRunMd` | ✓ |
| 第一轮建出目录、`HEAD` 是 40 位、`npm ci` 一次 | task 条目 1 | `:2397` `rev-parse HEAD` 等于 `baseSha`、`:2400` `expect(npmCi()).toBe(1);`（沙箱无锁文件 → 走 `npm ci` 分支） | ✓ |
| 放一个未跟踪的 `marker.txt` | task 条目 1 | `:2401` `writeFileSync(join(dir,'marker.txt'),'marker\n')` | ✓ |
| 换基准提交再跑一轮 | task 条目 1 | `:2403` `newBase(shortSha,'short')`、`:2404` `cycle` | ✓ |
| `marker.txt` 还在（目录完好、直接复用） | task 条目 1 | `:2406` 目录仍是同一路径、`:2407` `expect(existsSync(join(dir,'marker.txt'))).toBe(true)` | ✓ |
| `npm ci` 仍只有第一轮那一次 | task 条目 1 | `:2408` `expect(npmCi()).toBe(1);`（第二圈若重建目录就会变 2） | ✓ |
| **拿掉「先解析成 40 位再比」必须失败** | task 条目 1 | 实验 3：`src/follow.ts:238` 改掉后红在 `:2407` | ✓ |

### 条目 2：只加不改

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 不改任何已有断言 | task 条目 2 | `git diff --numstat` = `191 0`，`git diff ... \| grep -c '^-[^-]'` = 0（零删除行）；`:2966` 起原有的 `describe` 原样到 `:2220` 结束，新 `describe` 追加在文件末尾 | ✓ |
| 不动 `src/` 下任何文件 | task 条目 2 | `git diff --stat c8ed1c3c..90777321 -- . ':(exclude).collie/batches'` 只有 `test/follow.test.ts` | ✓ |
| 不改 `test/follow.test.ts` 之外的文件 | 额外禁止 | 同上；`git log … -- test/acceptance` 无输出（本批没往 `test/acceptance` 放东西） | ✓ |
| 不把新用例写成永远通过 | 额外禁止 | 三条各自都在对应的实现被改坏后变红（实验 1、2、3），且 `grep -E '\.(only\|skip\|todo)\('` 无命中 | ✓ |
| 不在系统临时目录留固定版本目录 | 额外禁止 | `:2305` 注入 `pinnedParentDir`（在 `box.dir` 里）；`:1127` 那条老用例也仍在守「只建在注入的 parent 里」 | ✓ |
| 不新增依赖 | 额外禁止 | `git diff` 未触及 `package.json` / lock；新增 import 只有 `node:fs` 的 `lstatSync`、`realpathSync` | ✓ |
| 不变量数值变化 | — | 无（diff 不触及 `test/invariants.test.ts`） | — |
| 被改写或删去的断言 | — | 无（零删除行，纯追加） | — |

### 新用例引用的既有帮助函数（确认它们真的造出了 assets）

| 项 | 证据 | 结论 |
|---|---|---|
| `Sandbox` 是真 git 仓库、有 `origin` 可 push | `test/support/sandbox.ts:95`（`this.root = join(this.dir,'project')`）、`:117~126`（写 `collie.toml`）；`:2299` `git(box.root,['push','-q','origin','main'])` 全部成功（测试绿） | 成立 |
| `projectName(root)` 能读 `collie.toml` | `src/follow.ts:163~171`；新用例 `:2309` 用前缀 `collie-r2-` 找目录且 `toHaveLength(1)` 通过 | 成立 |
| 目录名的 sha 前缀来自「固定版本」原样前 12 位 | `src/follow.ts:229` `pinnedSha.slice(0, SHA_PREFIX_LEN)`；短 sha 用例两轮都解析到同一个目录（`:2406` 同一路径） | 成立 |

## 情形与验收测试

`task.md` 全文 47 行，无「本批次情形」一节（`grep -n 情形` 无输出）。本批次是「只改测试」类，验收测试就是 worker 自己加的这组用例，已在上面的表里逐条核对，不再是另加一张情形表。

不过按第 3 节的口径检视这组测试本身「守不守得住」，结果如下（不影响结论，写进 `test_gaps`）：

- 三处改坏（`src/follow.ts:182`、`:207`、`:238`）都让对应用例单独变红，**这三处守得住**。
- `src/follow.ts:240~241` 那个 `catch`（解析不了时按原样比）没有用例守着：把它改成 `return pinnedDir`（解析不了就当完好、直接复用），`test/follow.test.ts` 38 条全绿（实验 8）；把它整个删掉、让 `revParse` 的异常冒出去，也全绿（实验 9）。SPEC 16.34 明确写了「解析不了就当不完整」，这一条没被守住。
- `src/follow.ts:245` 单独看不出是否有人守：把它删掉，`onlyPinnedDir` 找得到两个 `collie-r2-*` 目录 —— 实验 4 里 HEAD 用例与 `node_modules` 用例**都红**了（`expected [] to have a length of 1 but got +0`，`test/follow.test.ts:2310` 与 `:2372`）。不过要注意：实验 4 的红发生在 `:2310` 与 `:2372` 这两处 `onlyPinnedDir`，`:2385` 那条 `worktree list` 断言本身没单独验证过。为把这一条查清，我做了实验 10（用 `checkout --force` + `clean -fd` 原地修复代替删目录重建），只有 `node_modules` 用例红在 `:2369` —— 这说明「重建」这件事确实被 `node_modules` 用例守着；`:2385` 的 `worktree list` 断言在实验 4 之前就有机会被别的断言先红掉，因此没有一条实验能证明「删掉 `prune`、但重建一切照旧」会让哪条用例单独红。按第 5 节口径，这属于「测试的缺口」，不是实现缺口 —— 实现里 `prune` 在，实验证明删掉它会红，只是红的落点并非 `:2385` 那一条。

## 做过的实验

实验前先 `cp src/follow.ts .scratch/follow.ts.orig`；每个实验跑完 `cp` 回去并用 `cmp` 确认还原（除最后一次外每次都有 `cmp … && echo restored` 输出 `restored`）；最后 `git status --short` 只剩 `.scratch/`（我的备份目录）与 `node_modules`（既有软链），`git diff --stat` 为空。

1. **拿掉 HEAD 比较**（`src/follow.ts:182`，`if (head !== pinnedFullSha) return false;` → `void head; void pinnedFullSha;`）。`npx vitest run test/follow.test.ts`：
   ```
   × HEAD moved to another commit (clean worktree) → dir rebuilt, HEAD back at the pinned 40-char sha
   AssertionError: expected '2b1bd3ac…' to be '8909ff5a…'
   Tests  1 failed | 37 passed (38)
   ```
   条目要求「变红」——满足。
2. **改成先删链接指向的那一份**（`src/follow.ts:207`，`unlinkSync` 改成先 `rmSync(realpathSync(child), {recursive:true})` 再 `unlinkSync`）。`npx vitest run test/follow.test.ts`：
   ```
   × same lock file → node_modules linked; dir broken → shared node_modules kept, link rebuilt, one worktree entry
   AssertionError: expected false to be true
    ❯ test/follow.test.ts:2369:53
   Tests  1 failed | 37 passed (38)
   ```
   `:2369` 正是「沙箱 `node_modules` 里那个文件还在」——满足。
3. **拿掉「先解析成 40 位」**（`src/follow.ts:238`，`pinnedFullSha = await revParse(root, pinnedSha);` → `void revParse;`）。`npx vitest run test/follow.test.ts`：
   ```
   × 固定版本 written as 7-char short sha, dir intact → reused as is (untracked marker kept, npm ci once)
   AssertionError: expected false to be true
    ❯ test/follow.test.ts:2407:51
   Tests  1 failed | 37 passed (38)
   ```
   满足。
4. **主线之外的探测：删 `src/follow.ts:245` 的 `git worktree prune`**。`-t "pinned dir integrity"`：
   ```
   × HEAD moved …        AssertionError: expected [] to have a length of 1 but got +0
     ❯ onlyPinnedDir test/follow.test.ts:2310:23
   × same lock file …    AssertionError: expected [] to have a length of 1 but got +0
     ❯ test/follow.test.ts:2372:14
   Tests  2 failed | 1 passed | 35 skipped
   ```
   删 `prune` 会红，但红在 `onlyPinnedDir` 而不是 `:2385` 那条 `worktree list`。
5. **把 `isPinnedDirIntact` 改成恒真**（函数体首行插 `return true;`）：HEAD 用例与 `node_modules` 用例都红（`Tests 2 failed | 1 passed`）。说明「目录坏了要重建」这条路两端都有用例守。
6. **把 `status` 的 `--untracked-files=no` 去掉**（`src/follow.ts:188` → `['status','--porcelain']`）：
   ```
   × 固定版本 written as 7-char short sha …   ❯ test/follow.test.ts:2407:51
   Tests  1 failed | 2 passed
   ```
   短 sha 用例顺带守住了「未跟踪文件不算不完整」——`marker.txt` 正好是未跟踪文件。
7. **不建 `node_modules` 链接**（`src/follow.ts:261` → `void symlinkSync;`）：
   ```
   × same lock file …   ❯ test/follow.test.ts:2358:14
   Tests  1 failed | 2 passed
   ```
   `:2358` 是第一圈后的链接断言——守得住。
8. **解析不了当作完好**（`src/follow.ts:240` 的 `catch { … }` 改成 `return pinnedDir;`）。`test/follow.test.ts` 全套 **38 passed**。SPEC 16.34 要求「解析不了就当不完整」，这条行为没有用例守 → `test_gaps`。
9. **删掉 `revParse` 的 `try/catch`**（`src/follow.ts:236~241` 改成 `const pinnedFullSha = await revParse(root, pinnedSha);`）。38 passed。同一处行为换一种改坏方式也没有用例变红 → 并入第 8 条的 `test_gaps`。
10. **原地修复代替重建**（`src/follow.ts:244~245` 换成 `checkout --force --detach <sha>` + `clean -fd` + `return pinnedDir`）：
    ```
    × same lock file …   Tests  1 failed | 2 passed
    ```
    「坏了要整个删掉重建」由 `node_modules` 用例守着（`:2369`）。
11. **稳定性**：`-t "pinned dir integrity"` 连跑 3 次，每次 `Tests 3 passed | 35 skipped (38)`。没有 flaky 迹象（300s 超时下三条各 250~290ms）。

没做的：本轮没有重跑 lint / typecheck / 全量 `npm test` / 变异检查 —— 这些 R2 已在 `head_sha` 上实测过，按第 0 节不是我的活。我在最后一次还原之后跑了 `npx vitest run test/follow.test.ts`，38 passed，确认还原干净、文件处于可交付状态。

## 结论与理由

条目 1 的三条要求逐条落地：HEAD 比较、`node_modules` 只在链接处断开、短 sha 先解析成 40 位再比，每一条都配了能在对应实现被改坏时变红的用例（实验 1、2、3 各自单独变红并给出断言位置）；各种断言（40 位格式、`realpathSync` 同一份、`worktree list` 只有一次、`npm ci` 计数）都不是「不报错」式的空断言。条目 2「只加不改」量得出来：`191 0`，零删除行，`src/` 未动，`test/acceptance` 没多提交。额外禁止一条没犯。

实验 8 与 9 暴露出 `src/follow.ts:240~241`（「解析不了就当不完整」）这一行为没有用例守 —— 但这是**测试的缺口**，不是实现与条目对不上：条目 1 点名的三处（HEAD 比较、只断链接、先解析成 40 位）都守住了，SPEC 16.34 里那一句避讳的 `catch` 不在本批条目范围内（task 条目 1 只点名了三处实验）。按第 3、4 节的口径，这写进 `test_gaps`，不判 FIX，也不由 worker 去加（worker 这轮是测试 Agent 的角色，条目只点名三条；补一条要另签批次或由 R1 决定）。同理，`:2385` 那条 `worktree list` 断言在本轮没能被任何实验单独逼红（实验 4 先红在 `onlyPinnedDir`），作为「守不住的那一半」一并记进 `test_gaps`。

`verdict` 给 PASS；`test_gaps` 两条，队列按 16.36 跑完这一轮停下等 R1。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b66",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "src/follow.ts:236~241（SPEC 16.34「解析不了就当不完整」）没有用例守：实验 8 把 catch 改成 `return pinnedDir`（解析不了直接复用固定版本目录）、实验 9 把整个 try/catch 删掉让 revParse 异常冒出去，两种改坏方式下 test/follow.test.ts 都是 38 passed，无一条变红。三条新用例只覆盖了「能解析、返回的 40 位与目录 HEAD 不同」这一路。",
    "test/follow.test.ts:2376~2385 那条 `git worktree list` 断言在本轮没能被单独逼红：实验 4 删掉 src/follow.ts:245 的 `git worktree prune` 后确实红了两条用例，但红的落点是 onlyPinnedDir（test/follow.test.ts:2310、:2372）而不是 :2385 这一条 —— 也就是说「删掉 prune、重建其余照旧」这种改坏下，:2385 并没有被证明会红。建议再签一批时，把那条断言收紧成只断言「worktree list 里前缀匹配 collie-r2-<project>-<sha12> 的条目只有一条」，或者在不重建的路径上补一条用例。"
  ],
  "reason": "条目 1 的三条用例逐条落实，三条点名的改坏方式（拿掉 HEAD 比较、先删链接指向的那一份、拿掉短 sha 解析）各自让对应用例单独变红（实验 1、2、3），断言的落点具体、不是空断言；条目 2 只加不改经 numstat 确认 191 增 0 删，src/ 与 test/acceptance 未动，额外禁止一条没犯。实验 8、9 查出 src/follow.ts 里「解析不了就当不完整」这一行为以及 :2385 那条 worktree list 断言守不住，属测试缺口，按第 3 节写进 test_gaps，不影响本批次 PASS。"
}
```
