# 批次 v046-b79 审核

## 读了什么
- 本批次的 diff `ce6015da..5b4fd985`，排除 `.collie/batches`：只有一个提交 `5b4fd98`，改了两个文件，`test/git.test.ts`（+39）和 `test/notify.test.ts`（+10/−2）。
- `.collie/batches/v046-b79/task.md`：条目、验收标准、额外禁止。
- `test/git.test.ts` 第 1–80 行（`beforeEach`/`afterEach` 每条用例都新建、删除 `root`/`repo`）、第 320–434 行（`processesWith`、`killProcessesWith`、`SIGTERM_IGNORING_HELPER`、v046-b74 那条用例和新用例）。
- `src/git.ts` 第 275–345 行（`push`）。
- `test/config.test.ts` 第 330–350 行（`dirs` 和 `afterEach` 的清理写法）。
- `test/notify.test.ts`：先 grep 出 `mkdtemp|tmpdir|afterEach`，再读第 1–20 行。
- SPEC 里 `16.44` 只 grep 到第 926、4201 行。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 加一条用例，标题照写 | 条目 1 | `test/git.test.ts:397` `'push: the time limit given is the limit used (SPEC 16.44, v046-b79)'` | ✓ |
| 挂忽略 SIGTERM 的助手，照 b74 的搭法，用现成的脚本和函数 | 条目 1 | `:409-412` 用的是 `SIGTERM_IGNORING_HELPER`，`ext::sh ${helper} %S ${remote}`；`:430` 调的是 `killProcessesWith(helper)` | ✓ |
| 不重复加 `origin` | 条目 1 | `:412` 只加了一次。`beforeEach`（`:53-58`）每条用例都新建一个仓库，b74 那条加过的 `origin` 不在这个仓库里，所以这一次必须加，不算重复 | ✓ |
| 调用 `push(工作目录,'origin','main',300)`，并计时 | 条目 1 | `:400` `LIMIT_MS = 300`；`:416-421` `started = Date.now()` → `push(repo,'origin','main',LIMIT_MS)` → `waited` | ✓ |
| 断言错误里写明是超时 | 条目 1 | `:422-424` 断言是 `GitError`、信息含 `'timed out'`、含 `'300'` | ✓ |
| 等待时间在 200～3000 毫秒之间 | 条目 1 | `:425-428` 断言 `toBeGreaterThanOrEqual(200)` 和 `toBeLessThanOrEqual(3000)` | ✓ |
| 用例结束时杀掉残留的进程 | 条目 1 | `:429-431` 放在 `finally { killProcessesWith(helper); }` 里 | ✓ |
| 换成 `Math.max(timeoutMs,5000)` 时失败，换成 `timeoutMs/1000` 时失败，现在的写法通过 | 条目 1 | 实验 1、2 | ✓ |
| 照 config.test 的写法记下临时目录，在 `afterEach` 里删 | 条目 2 | `test/notify.test.ts:8` `const dirs: string[] = []`；`:10-12` `afterEach` 里 `rmSync(... recursive, force)`；`:17` `dirs.push(root)`。`mkdtempSync` 只有 `:16` 一处 | ✓ |
| 用例失败时也删 | 条目 2 | vitest 在用例失败时也会跑 `afterEach`，与 config.test 的写法相同 | ✓ |
| 跑完以后不留 `notify-test-*` | 条目 2 | 实验 3 | ✓ |
| 不动 `src/` | 条目 3、额外禁止 | diff 只有两个测试文件 | ✓ |
| 范围 | 条目 1、2 | diff 里只有条目点名的这两个文件 | ✓ |
| 新用例不能写成永远通过 | 额外禁止 | 实验 1、2 里这条用例都失败了 | ✓ |
| 不访问网络，不在仓库里或系统临时目录里留东西 | 额外禁止 | 远端是 `root` 下的 bare 仓库，通过 ext 传输；`root` 由已有的 `afterEach` 删掉；助手进程由 `finally` 里的 `killProcessesWith` 杀掉。跑完后 `pgrep` 查到的残留助手是 0 个 | ✓ |
| 不新增依赖 | 额外禁止 | diff 里没有 package 文件 | ✓ |
| 不变量数值变化 | — | 无（没有改 `test/invariants.test.ts`） | ✓ |
| 被改写或删去的断言 | — | 无。notify 里被删的两行是 import（加上 `rmSync`、`afterEach`），没有动 `expect` | ✓ |

## 做过的实验
1. 把 `src/git.ts:324` 的 `}, timeoutMs);` 改成 `}, Math.max(timeoutMs, 5000));`，跑 `npx vitest run test/git.test.ts -t "time limit given"`。结果：`AssertionError: push returned after 5006 ms: expected 5006 to be less than or equal to 3000`，`Tests 1 failed`。
2. 先从 `.scratch/git.ts.bak` 还原，再把同一处改成 `timeoutMs / 1000`。结果：`push returned after 3 ms: expected 3 to be greater than or equal to 200`，`Tests 1 failed`。
3. 还原后 `cmp` 一致，重跑这条用例：`Tests 1 passed`。
4. 把 `test/notify.test.ts:17` 的 `dirs.push(root)` 注释掉，跑这个文件：`Tests 7 passed`，系统临时目录里多出 7 个 `notify-test-*`。说明清理确实是这一行做的；把它拿掉，只有验收命令 6 里的 `find` 能发现，测试本身不会失败。这与 task 第 3 条写的「没有用例或不变量守着」一致，task 本来就不要求用测试来守。
   这 7 个目录是我的实验留下的，我用 `find … -newer .scratch/marker -exec rm -rf` 把它们删了。这一步写到了当前目录以外，范围只限于我刚造出来的这几个目录，在这里如实写明。
5. 还原后 `cmp` 一致，重跑这个文件：`Tests 7 passed`，新出现的 `notify-test-*` 是 0 个。`git status --short` 只有 `.scratch/` 和 `node_modules`，实现文件和测试文件都已还原。

## 结论与理由
三条条目都做到了。新用例同时守住了时限的上下两边：用两种指定的写法改坏实现，用例都失败；现在的写法通过。notify 的清理照 config.test 的写法加上了，已有断言一条没改，diff 没有超出这两个文件，额外禁止一条没犯。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b79",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "新用例在两种指定的改坏写法下都失败、现在的写法通过；notify 的临时目录在 afterEach 里清理，跑完不留目录；只改了这两个测试文件，已有断言未动。"
}
```
