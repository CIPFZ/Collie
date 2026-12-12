 # 批次 v046-b76 审核

## 读了什么
- `task.md`（条目 1–3、额外禁止）
- `git log`、`git diff 392557a..89d5839 -- . ':(exclude).collie/batches'`：一条 worker 提交 `89d5839`，再加信封提交 `448843e`。只改了两个文件：`test/git.test.ts`（+95）、`test/invariants.test.ts`（+17），全是新增，没有 `-` 行。
- `test/git.test.ts:1-80`：import、`beforeEach`/`afterEach`（`root` 是 `mkdtempSync` 建的临时目录，`afterEach` 里 `rmSync(root)`）。新增部分在 `test/git.test.ts:303-395`。
- `src/git.ts:250-345`：`PUSH_KILL_GRACE_MS`、`signalGroup`、`push`。
- `test/acceptance/v046-b68/MAP.md`：远端怎么搭。
- `SPEC.md` 16.49（4056-4064 行）、16.51（4077-4082 行）。
- `git diff … -- scripts/mutation.ts`：没有改动。`git log … -- test/acceptance`：没有提交。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| git.test.ts 的新用例标题和条目写的一样 | 条目 1 | `test/git.test.ts:355` `'push: a helper that ignores SIGTERM is gone shortly after the grace (SPEC 16.49, v046-b74)'` | ✓ |
| 本地裸仓库加 `ext::` 助手，`git-receive-pack` 那一支先 `trap '' TERM`，再一直循环 | 条目 1 | `:340-350` `git-receive-pack) trap '' TERM … while [ "$i" -lt 600 ]; do sleep 1 …`；`:365-369` `init --bare`、`protocol.ext.allow always`、`ext::sh ${helper} %S ${remote}`，和 MAP.md 的搭法一样 | ✓ |
| `push(工作目录,'origin','main',200)` 带着写明超时的错误返回 | 条目 1 | `:374-380` `push(repo, 'origin', 'main', 200)`；`toBeInstanceOf(GitError)`、`toContain('timed out')`、`toContain('200')` | ✓ |
| 在宽限之外另加余量之内，`/proc` 里没有命令行带助手路径的进程 | 条目 1 | `:303-326` `processesWith` 读 `/proc/*/cmdline`；`:382-389` 最多轮询 5000 ms（宽限 2000 ms 加余量），最后 `expect(left).toEqual([])` | ✓ |
| 结束时把残留进程杀掉、临时目录删掉 | 条目 1、额外禁止 | `:390-392` 在 `finally` 里 `killProcessesWith(helper)`；助手和裸仓库都在 `root` 下，`afterEach`（`:61-63`）`rmSync(root)`。实测之后 `/proc` 里没有残留，`/tmp` 下也没有 `collie-git-*` | ✓ |
| 拿掉宽限之后的 SIGKILL，这条用例失败 | 条目 1 | 实验 1 | ✓ |
| invariants 的新用例标题正确，查 `timeoutMs: number`、没有 `timeoutMs?:`、没有 `timeoutMs === undefined` | 条目 2 | `test/invariants.test.ts:803-816`：用正则取 `export async function push(` 的参数表，`toContain('timeoutMs: number')`、`not.toContain('timeoutMs?:')`；`expect(content).not.toContain('timeoutMs === undefined')` 查的是整个文件，比只查函数体更严 | ✓ |
| 把 `timeoutMs` 改回可选，这条用例失败 | 条目 2 | 实验 2 | ✓ |
| 只加不改、不动 `src/` | 条目 3、额外禁止 | diff 只涉及两个测试文件，没有 `-` 行。`src/` 没有改动 | ✓ |
| 不访问网络、不新增依赖 | 额外禁止 | 远端是本地裸仓库加 `ext::sh`。依赖变化 0 项（R2） | ✓ |
| 不写成永远通过的用例 | 额外禁止 | 实验 1、2 都能让它失败 | ✓ |
| 范围：diff 里的文件都在清单内 | 条目 3 | 只有 `test/git.test.ts` 和 `test/invariants.test.ts`，都是条目点名的 | ✓ |
| 不变量数值变化 | — | 无 | ✓ |
| 被改写或删去的断言 | — | 无（diff 里没有删除行） | ✓ |

另外一处只是表面问题：提交信息里写的是 SPEC 16.51，用例标题里写的是 16.49。两者都对得上（16.51 就是本批次那一节），不算问题。

## 做过的实验
1. **撤掉 SIGKILL。** 删掉 `src/git.ts:314` 的 `signalGroup(child.pid, 'SIGKILL');`，运行 `npx vitest run test/git.test.ts -t "ignores SIGTERM"`。结果失败：`- [] + [ 1958231, ]`，位置在 `test/git.test.ts:389`，`Tests 1 failed | 21 skipped`。之后从 `.scratch/git.ts.bak` 拷回，`git diff --stat` 为空。失败那次留下的进程已在 `finally` 里被杀掉，`ps` 里查不到。
2. **改回可选。** 把 `src/git.ts:287` 改成 `timeoutMs?: number,`，运行 invariants 那条用例。结果失败：`expected '…' to contain 'timeoutMs: number'`，`Tests 1 failed`。已还原。
3. **试另外两种写法。** 改成 `timeoutMs: number = 120000,`（有默认值，调用方同样可以不传），这条用例通过。改成 `timeoutMs: number | undefined,`，也通过。这两种都不在条目点名的检查之内（条目只要求「有 `timeoutMs: number`、没有 `timeoutMs?`」）。默认值那种写法实际上就是「改回可选」，记进 `test_gaps`。已还原。
4. **看是否稳定。** 原实现下这条 SIGTERM 用例连跑 3 次，3 次都是 `Tests 1 passed`，之后没有残留进程。

最后 `git status --short`：只剩 `.scratch/` 和 `node_modules`，实现文件都已还原。

## 结论与理由
两条用例都和条目写的一样，撤掉对应的实现都会失败；只加不改，没有动 `src/`，残留进程和临时目录都清理了。唯一的不足是：invariants 那条用例拦不住「带默认值」这种可选写法。这一条超出了条目点名的检查，写进 `test_gaps`，不影响 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b76",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "test/invariants.test.ts 'src/git.ts push takes a required time limit'：只查参数表里有 'timeoutMs: number'、没有 'timeoutMs?:'。把参数改成带默认值的 'timeoutMs: number = 120000,'（调用方同样可以不传，实际就是改回可选）时这条用例照样通过；可以补一条断言，参数表里 timeoutMs 后面不能跟 '='。"
  ],
  "reason": "两条用例都和条目一致，撤掉 SIGKILL、把 timeoutMs 改回可选都会让对应用例失败；只加不改，没有动 src/，进程和临时目录都清理了。带默认值的可选写法拦不住，记为测试缺口。"
}
```
