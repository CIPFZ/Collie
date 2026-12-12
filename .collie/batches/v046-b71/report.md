# 批次 v046-b71 汇报

## 做了什么

1. `test/progress.test.ts` 新增 describe `progress title for a skipped reviewer is exact (SPEC 16.41, v046-b71)`：沿用文件里已有的 `entry()` / `decision` 搭条目，设 `reviewerSkipped: true`、`original: 'PASS'`、`rule: 9`、`downgraded: true`、`final: 'FIX'`，调用 `renderEntry`，取第一行断言**整行相等** `### v046-b71 · r-1 · FIX（reviewer 未跑，规则 9 降级）`。为此在 import 中加了 `renderEntry`。
2. `test/follow.test.ts` 新增 describe `pinned dir: unresolvable sha is not intact; worktree list has one entry (SPEC 16.34, v046-b71)`，搭法照 v046-b66 那组（Sandbox、注入的 `pinnedParentDir`、假 spawn、假时钟），两条用例：
   - 第一轮用 `baseSha` 建出固定版本目录并在其中放未跟踪的 `marker.txt`（目录完好）；然后把「固定版本」换成**与原 sha 前 12 位相同**、后缀为 `deadbee`（若恰好冲突则用 `beefcaf`）的 19 位十六进制串——先断言主仓库里 `rev-parse --verify <它>^{commit}` 失败——并换新基准提交再跑一轮。断言：目录已被删掉、父目录下没有 `collie-r2-` 条目、`run --continue` 没有再被调用、通知里有 `[Collie] 固定版本目录准备失败：<该串>`、`follow.json` 的 `retry.failures` 为 1、`notBefore` 晚于当前时钟、`retryBase` 是新基准、`worktree list` 里没有残余登记。
   - 第一轮建出目录、放 marker，换基准（固定版本不变）再跑一轮：marker 还在、run 跑了两次（复用而非重建）；`git worktree list --porcelain` 里 basename 以 `collie-r2-<项目名>-<sha12>` 开头的条目恰好 1 个，且就是该目录（原路径或 realpath）。
3. 只加不改：没有改动任何已有断言，没有动 `src/` 与这两个测试文件之外的任何文件。

自检变异（临时改 `src/`，验完已复原，`git status` 只剩两个测试文件）：
- `src/progress.ts` 去掉「规则 N」→ 新 progress 用例失败；改回「reviewer 原判 …」→ 失败。
- `src/follow.ts` 中 `revParse` 失败的 `catch` 改为 `return pinnedDir`（直接复用）→ 第一条 follow 新用例失败。

## 测试结果

- `npm run lint`：通过（Prettier 全部合规）
- `npm run typecheck`：通过
- `npm test`：Test Files 127 passed (127)，Tests 1885 passed (1885)
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- task 条目 2 的例子写「比如 `deadbee`」。但固定版本目录名取 `固定版本` 的前 12 位，若直接换成 `deadbee`，目录名变成 `collie-r2-<项目>-deadbee`，那是另一个不存在的目录，根本走不到「已在的目录要不要复用」这一支，改坏实现也不会红；且 handoff 只接受 7~40 位十六进制。所以我用「原 sha 前 12 位 + `deadbee`」这种同名但解析不出的串，满足「目录已在且完好」的前提，变异能被抓到。
- 「worktree list 只登记一次」那条，按 SPEC 16.42 落地记录所说单独难以逼红；本条用例照 task 写成断言，未另构造能让它单独变红的变异。

## 下一步建议

无特别建议；可按队列继续。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b71",
  "head_sha": "21c3d6895dfc05f60cd22ee984a6077047ca75fa",
  "claims": {
    "commits": ["21c3d6895dfc05f60cd22ee984a6077047ca75fa"],
    "tests_passed": 1885,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
