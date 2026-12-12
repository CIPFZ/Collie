三个实验都按预期变红了，之后我已把全部改动还原。现在写裁决。

# 批次 v046-b71 审核

## 读了什么

- 本批 diff：`git diff 4ca97aef..21c3d689 -- . ':(exclude).collie/batches'`，只有两个文件，`183 insertions(+), 0 deletions(-)`（只加不改）。
- `.collie/batches/v046-b71/task.md`（条目、额外禁止、验收标准）。
- `SPEC.md` 3803–3920 行（16.34 全文，含 v046-b57 那一段与短 sha 那一句）、3909–4000 行（16.41、16.42、16.47）。
- `src/progress.ts` 46–86 行（`renderEntry` 的标题分支）；`test/progress.test.ts` 1–137 行（含已有的「reviewer 原判 PASS，规则 6 降级」用例，第 63 行）。
- `src/follow.ts` 160–284 行（`isPinnedDirIntact`、`removePinnedDir`、`preparePinnedR2`）、300–330 行（`isHandledInGitLog`）、440–535 行（`executeRun` 第 2 步与固定版本失败的通知/退避）、860–1010 行（`follow` 主循环里 `retry` / `retryBase` 的落盘）。
- `test/follow.test.ts` 1–60 行（导入与 `nextRunMd`）、2150–2412 行（v046-b66 那一组，作搭法对照）、2413–2580 行（本批新增的两条）。
- 命令：`npx vitest run test/progress.test.ts test/follow.test.ts` → `Test Files 2 passed (2)` / `Tests 49 passed (49)`（还原后重跑同样结果）。

没有重跑 lint/typecheck/全量测试，以 R2 的取证为准。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 条目 1：新增的 `describe` 标题原样 | task 条目 1 / SPEC 16.47 第一条 | `test/progress.test.ts:127`：`describe('progress title for a skipped reviewer is exact (SPEC 16.41, v046-b71)', () => {` | ✓ |
| 条目 1：渲染 `reviewerSkipped: true`、规则 9 降成 FIX 的条目 | 同上 | `test/progress.test.ts:129-133`：`decision: { ...decision, final: 'FIX', original: 'PASS', rule: 9, downgraded: true },` 与 `reviewerSkipped: true,` | ✓ |
| 条目 1：标题**整行相等**，不是包含 | 同上 | `test/progress.test.ts:134-135`：`const heading = renderEntry(skipped).split('\n')[0];` / `expect(heading).toBe('### v046-b71 · r-1 · FIX（reviewer 未跑，规则 9 降级）');`——`toBe`，且字符串里带规则号与「reviewer 未跑」 | ✓ |
| 条目 1：条目的搭法照已有的「reviewer 原判 PASS，规则 6 降级」那条 | task 条目 1 | 既有那条用 `entry('v01-b04')`（`test/progress.test.ts:62`，断言在 `:63`）；新用例 `...entry('v046-b71')` 再覆盖 `decision`（`:130-131`），同一个 helper、同一个 `evidence`、`runId` 仍是 `r-1`（由 `:135` 的期望字符串可见） | ✓ |
| 条目 1：改实现时必须变红（规则号去掉 / 改回「reviewer 原判」） | task 条目 1 / SPEC 16.47 | 见「做过的实验」A、B 两个实验，两次都只红这一条 | ✓ |
| 条目 2：新增的 `describe` 标题原样 | task 条目 2 / SPEC 16.47 第二条 | `test/follow.test.ts:2416-2417`：`'pinned dir: unresolvable sha is not intact; worktree list has one entry (SPEC 16.34, v046-b71)',` | ✓ |
| 条目 2：搭法照 v046-b66 那一组 | task 条目 2 | `test/follow.test.ts:2420-2433`（`Sandbox` + `beforeEach` 里 `baseSha` / `pinnedParent`，`afterEach` `box.dispose()`）、`:2436-2440`（同一个 `makeSpawn` 假子进程：preflight ok、`--continue` 建 `q-` 目录、report ok），与 `:2213-2300` 一带的 b66 组一致 | ✓ |
| 条目 2-1：先建出固定版本目录 | task 条目 2 第一小条 | `test/follow.test.ts:2504-2508`：跑一圈后 `expect(created).toHaveLength(1)`，`expect((await git(dir, ['rev-parse', 'HEAD'])).trim()).toBe(baseSha);` | ✓ |
| 条目 2-1：「固定版本」换成解析不出来的字符串，且**同名**（同 12 位前缀） | 同上 | `:2512-2517`：`const unresolvable = \`${baseSha.slice(0, 12)}${suffix}\`;`（19 位），并先用 `git rev-parse --verify … ^{commit}` 断言它确实解析不了；同名这一条由 `:2522` 的 `existsSync(dir) === false` 间接逼住——若第二次算出的目录名不同，老目录会留着 | ✓ |
| 条目 2-1：换一个基准提交 | 同上 | `:2518`：`const newBaseSha = await newBase(unresolvable, 'unresolvable');`，`newBase` 在 `:2478-2485` 里提交新 base、改 next.md、推 origin | ✓ |
| 条目 2-1：没有复用它——目录被删、重建失败、走通知与退避 | 同上 | `:2522` `expect(existsSync(dir)).toBe(false);`、`:2523` `expect(pinnedEntries()).toHaveLength(0);`、`:2524` `expect(runs()).toBe(1);`、`:2525` `expect(notifications).toContain(\`[Collie] 固定版本目录准备失败：${unresolvable}\`);`、`:2529-2532` `failures === 1` / `notBefore > clock.now()` / `retryBase === newBaseSha` | ✓ |
| 条目 2-1：把「解析不了」那一支改成直接复用，必须变红 | task 条目 2 / SPEC 16.47 | 实验 C：只红这一条 | ✓ |
| 条目 2-2：目录完好的一轮不重建 | task 条目 2 第二小条 | `:2553-2558`：`newBase(baseSha, 'reuse')` 后跑第二圈，`expect(existsSync(join(dir, 'marker.txt'))).toBe(true);`（未跟踪文件还在＝真复用）、`expect(runs()).toBe(2);` | ✓ |
| 条目 2-2：`worktree list --porcelain` 里只登记一次、同前缀下没有别的条目 | 同上 | `:2561-2576`：取 `worktree ` 行，`name.startsWith('collie-r2-')`、`name.endsWith('-<sha12>')`，再按 basename 以 `name` 开头过滤，`expect(samePrefix).toHaveLength(1)` 且 `expect([dir, realDir]).toContain(samePrefix[0]);` | ✓ |
| 条目 2-2：拿掉实现会红 | SPEC 16.42 末句 / 16.47 第三条 | 实验 E（删 `worktree prune`）红在条目 2-1 的残余登记断言 `:2535`；实验 F（复用路径再多登记一份）红在 `:2575`。见「做过的实验」 | ✓ |
| 只加不改：不改任何已有断言（含 v046-b66 的三条） | task 条目 3 | `git diff --stat` 只有 `183 insertions(+)`、0 deletions；`test/progress.test.ts:63` 那条「reviewer 原判 PASS，规则 6 降级」原样在 | ✓ |
| 只加不改：不动 `src/` | task 条目 3 | `git diff … -- src` 为空；`git status --short -- src test` 为空（实验已还原） | ✓ |
| 额外禁止：改这两个文件之外的文件 | task 额外禁止 | 同上，diff 只有 `test/follow.test.ts`、`test/progress.test.ts` | ✓ |
| 额外禁止：在系统临时目录里留下固定版本目录 | task 额外禁止 | 两条用例都传 `pinnedParentDir: pinnedParent`（`:2467` 一带的 `cycle`），`pinnedParent = join(box.dir, 'pinned')`（`:2427`），落在沙箱里；`afterEach` `box.dispose()`（`:2431-2433`） | ✓ |
| 额外禁止：新增依赖 | task 额外禁止 | diff 里没有 `package.json` / `package-lock.json` | ✓ |
| 受保护路径 | task 额外禁止 / CONSTRAINTS | R2：受保护文件改动行数 0；本批 diff 里也没有 `.collie/` 与 SPEC | ✓ |
| **不变量数值变化** | — | 无（`test/invariants.test.ts` 不在 diff 里） | ✓ |
| **被改写或删去的断言** | — | 无（diff 0 删除；逐行看过新增块，只有新增的 `expect`） | ✓ |
| 变异检查清单 | — | `git diff … -- scripts/mutation.ts` 为空，本批不改实现，不需要动清单 | ✓ |

## 情形与验收测试

本批 `task.md` 没有「本批次情形」一节（SPEC 16.47 明写「只加不改，不带情形」），因此不列情形表。按第 3 节对不带情形批次的后半段，改为核对 worker 自己加的用例有没有造出名字里说的情形：

| 用例 | 名字说的情形 | 测试里是否真造出来 | 实现改坏会不会红 |
|---|---|---|---|
| `test/progress.test.ts:128` | reviewer 被跳过、结论被规则 9 降级时的完整标题 | 是：`reviewerSkipped: true`、`rule: 9`、`downgraded: true`（`:131-132`），断言整行 | 是：实验 A、B |
| `test/follow.test.ts:2496` | 固定版本解析不了且目录同名、完好 → 不复用 | 是：目录先建出并核对 `HEAD`（`:2504-2508`），再换成确实解析不了的 19 位同名 sha（`:2512-2517`） | 是：实验 C、E |
| `test/follow.test.ts:2538` | 完好目录复用后 `worktree list` 只登记一次 | 是：未跟踪 marker 留着 + 第二次 `run`（`:2557-2559`），再数 `worktree list`（`:2561-2576`） | 是：实验 D、F |

## 做过的实验

先 `cp` 备份到 `.scratch/`，每个实验前确认上一次已还原（`cmp`），实验完 `git status --short -- src test` 为空、`git diff --stat` 为空。

**A. 去掉规则号**（改 `src/progress.ts:52`，把 `` `${decision.final}（reviewer 未跑，规则 ${String(decision.rule)} 降级）` `` 改成 `` `${decision.final}（reviewer 未跑，降级）` ``），跑 `npx vitest run test/progress.test.ts`：

```
Expected: "### v046-b71 · r-1 · FIX（reviewer 未跑，规则 9 降级）"
Received: "### v046-b71 · r-1 · FIX（reviewer 未跑，降级）"
 ❯ test/progress.test.ts:135:21
Tests  1 failed | 7 passed (8)
```

**B. 改回「reviewer 原判」**（改 `src/progress.ts:51-53`，删掉 `reviewerSkipped` 分支），跑同一个文件：

```
Expected: "### v046-b71 · r-1 · FIX（reviewer 未跑，规则 9 降级）"
Received: "### v046-b71 · r-1 · FIX（reviewer 原判 PASS，规则 9 降级）"
Tests  1 failed | 7 passed (8)
```

**C. 「解析不了」直接复用**（改 `src/follow.ts:240-242` 的 `catch`，`return pinnedDir;`），跑 `npx vitest run test/follow.test.ts -t "unresolvable sha is not intact"`：

```
× 固定版本 unresolvable, same dir name, dir intact → not reused: deleted, rebuild fails, notify and back off
AssertionError: expected true to be false
 ❯ test/follow.test.ts:2522:31  expect(existsSync(dir)).toBe(false);
Tests  1 failed | 1 passed | 39 skipped
```

**D. 反过来：`isPinnedDirIntact` 永远返回 false**（`src/follow.ts:180-181` 开头插 `return false;`），同一个过滤：

```
× intact dir reused (not rebuilt) → worktree list registers the pinned dir once, nothing else under its prefix
AssertionError: expected false to be true
 ❯ test/follow.test.ts:2557:51  expect(existsSync(join(dir, 'marker.txt'))).toBe(true);
```
说明第二条断言的是「真复用」，不是「重建后看起来一样」。

**E. 删掉 `git worktree prune`**（`src/follow.ts:245-246` 去掉第 246 行），同一个过滤：

```
AssertionError: expected 'worktree /data/tmp/collie-sandbox-ZJS…' not to contain 'collie-r2-sandbox-d64cc1ead21c'
Received: … worktree /data/tmp/collie-sandbox-ZJSqeL/pinned/collie-r2-sandbox-d64cc1ead21c
          HEAD d64cc1ead21c… detached
          prunable gitdir file points to non-existent location
 ❯ test/follow.test.ts:2535:24  expect(list).not.toContain(created[0] ?? '');
```

**F. 复用路径多登记一份**（`src/follow.ts:243` 的 `return pinnedDir;` 前加一次 `git worktree add` 到 `join(parentDir, '..', dirName)`，basename 相同、路径不同），同一个过滤：

```
AssertionError: expected [ …(2) ] to have a length of 1 but got 2
 ❯ test/follow.test.ts:2575:26  expect(samePrefix).toHaveLength(1);
```
这一条正是 v046-b66 的 reviewer 说「单独逼不红」的那处——在本批里它独立可红（至少当多出来的是同基名的登记时），且与 `:2557-2559` 的复用断言合起来把「不重建」与「不重复登记」都守住了。

**试边界：** 无需要另写临时用例的边界——本批条目是三处测试本身，三个「必须变红」的条件都用上面的撤一次实验逐个验过；另外顺手确认了 `list.not.toContain('')` 不会被空串偶然满足（`created[0] ?? ''` 之前已断言 `created` 长度为 1，且 `''` 是无法被 `not.toContain` 满足的，真出空串会红），`unresolvable` 也是先断言解析不了才用。

**未做：** 没有借实验重跑全量测试或验收命令。

## 结论与理由

条目 1、2 都按原文做到：两个 `describe` 标题逐字对上；progress 那条断言的是整行相等、带规则号与「reviewer 未跑」；follow 的两条把「同名、解析不了 → 删目录、重建失败、通知、退避、`retryBase`」和「完好目录真复用 + `worktree list` 只登记一次」都断言到了。三处「实现改坏必须变红」的条件由实验 A、B、C 逐个确认。diff 是纯新增（183 行、0 删除），只碰这两个测试文件，`src/`、受保护路径、不变量与变异清单都没动，新用例的固定版本目录落在沙箱里。没有查出需要修的实现或测试缺口，也无需项目所有者裁决。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b71",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "两条新用例与 SPEC 16.41/16.47 一致、纯新增；三个必须变红的条件（去规则号、改回 reviewer 原判、解析不了改成复用）与复用/重复登记的守点均用实验逐个确认，现状无法在条目之外找缺口。"
}
```
