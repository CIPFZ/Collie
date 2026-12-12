# 批次 v046-b74 汇报

## 做了什么

1. 条目 1：`src/git.ts` 的 `push` 第 4 个参数从 `timeoutMs?: number` 改成 `timeoutMs: number`，删掉 `if (timeoutMs === undefined) { await git(cwd, args); return; }` 那一支；文档注释同步改成「时限必填（SPEC 16.44、16.49）」。`src/` 里 9 处调用一处没动（typecheck 通过，说明它们都带了实参）。
2. 条目 2：超时之后的做法一个字没动：进程组先 `SIGTERM`，`PUSH_KILL_GRACE_MS`（2000）之后 `SIGKILL`，错误信息 `timed out after <ms> ms: …`；`run.ts` / `follow.ts` 都没改。
3. 条目 3：只改了 `src/git.ts`（diff 3 增 8 删），`push` 的返回与抛出形状不变，没有改任何测试。

提交：`77c989fa71f693952f7a619d8a40b366f13d3bed` `git: push time limit is a required argument (SPEC 16.49, v046-b74)`，已推送（`git status -sb` 显示 `## main...origin/main`，不领先）。

## 测试结果

- `npm run typecheck`：exit 0。
- `npm test`：`Test Files 129 passed (129)`，`Tests 1889 passed (1889)`。
- `npm test -- test/acceptance/v046-b74`：`Test Files 2 passed (2)`，`Tests 2 passed (2)`（S1、K1）。
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`。
- `npx eslint src`：exit 0。
- **`npm run lint`：失败，2 个错误，都在受保护的验收测试里**（见下节）：
  ```
  test/acceptance/v046-b68/new.test.ts
    278:20  error  This assertion is unnecessary since it does not change the type of the expression  @typescript-eslint/no-unnecessary-type-assertion
  test/acceptance/v046-b74/keep.test.ts
    100:29  error  This assertion is unnecessary since it does not change the type of the expression  @typescript-eslint/no-unnecessary-type-assertion
  ```
  在改动之前（`git stash` 后）`npm run lint` 是通过的。

## 偏离或疑问

**验收标准第 1 条（`npm run lint` exit 0）达不到，原因在受保护的测试，不在实现。**

- `test/acceptance/v046-b74/keep.test.ts:100` 写的是 `push as unknown as PushWithLimit`，`test/acceptance/v046-b68/new.test.ts:278` 写的是 `actual.push as unknown as PushWithTimeout`。两个别名都是 `(cwd: string, remote: string, branch: string, timeoutMs: number) => Promise<void>`。
- 在 `timeoutMs` 还是可选时，这两处转换是有意义的。条目 1 要求把它改成必填以后，`push` 的类型和目标类型一模一样，`@typescript-eslint/no-unnecessary-type-assertion` 就判这两处转换「多余」，报错。MAP.md 里写的是「参数改成必填前后类型检查都过得了」，类型检查确实都能过，但 lint 没有试。
- 这两个文件我都不能改（`test/acceptance/` 受保护），`eslint.config.js` 也不能改。我能想到的绕法是在实现这边给 `push` 加一个人为的类型差别（比如 `this: void` 参数），让这个转换重新变得「有意义」。但那是为了凑 lint 把实现写歪，违背铁律 26 的本意，也改了 `push` 的签名，所以我没有这样做。
- 正确的修法（由 R6/R1 来做）：把这两行的转换去掉，直接调用 `push(box.root, 'origin', 'main', 200)`（或 `actual.push(...)`），然后删掉不再用到的 `PushWithLimit` / `PushWithTimeout` 别名。
- 后果：这个提交上 CI 的 lint 一步会红。按手册的「验收测试写错了」流程，我照常提交、推送了实现，并在 JSON 里加了 `disputed_tests`。

本批次没有改动任何已有断言，也没有改 `scripts/mutation.ts` 和 `test/invariants.test.ts`。

## 下一步建议

- R1/R6 修正上面两处受保护测试里多余的 `as unknown as` 转换（以及它们的类型别名）之后，`npm run lint` 应该就能通过；实现这边不用再改。
- 以后验收测试的作者用 `as unknown as` 来兼容「改动前后两种签名」时，自检里除了 typecheck，也要在改动后的签名上跑一次 `npm run lint`。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b74",
  "head_sha": "77c989fa71f693952f7a619d8a40b366f13d3bed",
  "claims": {
    "commits": ["77c989fa71f693952f7a619d8a40b366f13d3bed"],
    "tests_passed": 1889,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": [
    "npm run lint fails only on two redundant `as unknown as` casts in protected acceptance tests (v046-b68/new.test.ts:278, v046-b74/keep.test.ts:100) once timeoutMs is required; tests need the casts removed"
  ],
  "disputed_tests": [
    { "test": "test/acceptance/v046-b74/keep.test.ts: K1: push(..., 200) rejects quickly with a timed-out GitError and no helper process is left after the grace", "why": "line 100 `push as unknown as PushWithLimit` becomes an identical-type assertion once timeoutMs is required (item 1), so @typescript-eslint/no-unnecessary-type-assertion fails npm run lint; the acceptance row `npm run lint` exit 0 cannot hold without changing a protected file or warping push's signature" },
    { "test": "test/acceptance/v046-b68/new.test.ts: S3: rejects with GitError mentioning \"timed out\" and 200 within 10s, no hanging child left", "why": "same redundant assertion after timeoutMs becomes required; lint error no-unnecessary-type-assertion at 278:20" }
  ]
}
```
