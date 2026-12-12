# 批次 v046-b76 汇报

## 做了什么

只改了两个测试文件，`src/` 一个字节没动。

1. `test/git.test.ts` 加了一条用例，标题是
   `push: a helper that ignores SIGTERM is gone shortly after the grace (SPEC 16.49, v046-b74)`。
   用法照 `test/acceptance/v046-b68/` 的 S3 搭：在建好的裸仓库 `remote.git` 之外，
   写一个 `ext::` 外部助手（`protocol.ext.allow=always`），它在 `git-receive-pack` 那一支先 `trap '' TERM`
   再循环 600 秒，其它子命令照旧转给真 git；然后 `push(repo, 'origin', 'main', 200)`。
   断言：返回的是 `GitError`，message 里同时有 `timed out` 与 `200`；返回之后按
   `PUSH_KILL_GRACE_MS`（2000 ms）另加 3000 ms 余量（合计 5000 ms）轮询 `/proc`，
   找不到任何命令行带这个助手路径的进程。用例在 `finally` 里把所有带该路径的进程 SIGKILL 掉，
   临时目录仍由文件已有的 `afterEach`（`rmSync(root)`）清理，所以也顺手清掉了助手与裸仓库。
   `/proc` 扫描与清理用的是本文件内新加的两个小函数 `processesWith` / `killProcessesWith`，
   与验收测试里的同名函数同义，但不跨目录 import 验收测试。
   变异验证：把 `src/git.ts` 里宽限之后发 `SIGKILL` 的那一段换成空转（`setTimeout` 保留），
   这条用例立刻失败（`left` 里有残留 pid），随后用备份还原，`git diff src/` 为空。

2. `test/invariants.test.ts` 加了一条用例，标题是
   `src/git.ts push takes a required time limit (SPEC 16.49, v046-b74)`。
   读 `src/git.ts` 的文本，用 `/export async function push\(([\s\S]*?)\)\s*:\s*Promise<void>\s*\{/`
   切出 `push` 的参数表，断言其中有 `timeoutMs: number`、没有 `timeoutMs?:`，
   且整个文件里没有 `timeoutMs === undefined`（「没给时限就直接推」那一支）。
   为了避免这条用例变成永远通过，切不到参数表时断言 `match` 不为 `null` 并写明理由。
   变异验证：把 `timeoutMs: number` 临时改成 `timeoutMs?: number`，这条用例失败；
   随后还原。

3. 只加不改：两条新用例放在新加的 `describe` 块（`test/git.test.ts` 的
   `git: push time limit (SPEC 16.44, 16.49)`、`test/invariants.test.ts` 的
   `structural invariants: push time limit (SPEC 16.49)`），没有改任何已有断言，
   也没有动已有用例的名字。`test/git.test.ts` 的 import 块只增加了 `readdirSync` 与 `push` 两项。

## 测试结果

- `npm run lint`：exit 0（`eslint .` 无输出，`prettier --check .` 报
  `All matched files use Prettier code style!`）。第一次跑时 prettier 报两个文件的排版，
  用 `npx prettier --write` 修过之后复跑通过。
- `npm run typecheck`：exit 0。
- `npm test`：`Test Files 127 passed (127)`，`Tests 1894 passed (1894)`，exit 0。
- `npm test -- test/git.test.ts test/invariants.test.ts`：两个文件 122 条全过
  （`test/git.test.ts` 22 条，`test/invariants.test.ts` 100 条）。
- `npm run test:mutation`：末行 `mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`，
  没有改 `scripts/mutation.ts` 的清单（`src/git.ts` 的 `push` 不在清单里）。
- 两条新用例的变异验证（见上）：各自删除/放宽被守的那段代码时失败，还原后通过。
- 推送：`timeout 90 git push --quiet origin main` exit 0，`git status -sb` 显示
  `## main...origin/main` 不领先。

## 偏离或疑问

- 新用例没有直接 import `PUSH_KILL_GRACE_MS`（`src/git.ts` 里它是模块内常量、未导出），
  而是在用例里按 task 写明的 2000 ms 重新声明，另加 3000 ms 余量。若以后改了这个常量，
  这里的等待量需要同步，否则用例会给出误导性的失败。已在注释里写明来源。
- `test/git.test.ts` 里新的 `processesWith` / `killProcessesWith` 与
  `test/acceptance/v046-b68/new.test.ts` 里的同名辅助函数有重复。验收测试受保护且不适合
  被普通测试 import，所以没做共用。
- 没有其他偏离；`src/`、受保护路径与两份 `test/acceptance/` 均未改动。

## 下一步建议

- 16.49 的两处缺口（`SIGKILL` 那一段与 `timeoutMs` 必填）现在都有普通测试守着，
  v046-b74 的代码在主分支上可以按 `passed` 依赖使用。
- 队列里排在后面的 v046-b75（`collie init` 带手册过去）可以接着跑；基线 lint 已绿。
- 若以后 `PUSH_KILL_GRACE_MS` 要调整，建议顺手把它导出或在测试里改为从 `src/git.ts`
  文本读取，免得测试与实现各写一份数字。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b76",
  "head_sha": "89d5839d7de96c84d6745ca5ab7cc26bfad5b83c",
  "claims": {
    "commits": ["89d5839d7de96c84d6745ca5ab7cc26bfad5b83c"],
    "tests_passed": 1894,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
