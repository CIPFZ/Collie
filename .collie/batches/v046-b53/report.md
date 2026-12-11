# 批次 v046-b53 汇报

## 做了什么

对应条目 1（`head_sha` 展开成 40 位）：

- `src/run.ts` 里三步校验（SPEC 13.17 的解析、13.21 的后代判断，以及第三步「head_sha 是 HEAD 的祖先」）
  原样保留，逐条报错文字一字未动。第三步本来就调用 `revParse(root, report.head_sha)` 得到 `resolvedHead`，
  我紧了它一步，在它之后加了一行 `const headSha = resolvedHead;`，并把往下传的每一处 `report.head_sha`
  换成这个 40 位值：
  - 建 reviewer 工作目录的 `withHeadWorktree(root, batchId, headSha, …)`；
  - 交给 `collectEvidence` 的 `headSha`；
  - `ci.wait_timeout` 的 `head_sha`；
  - 两条 `ci.resolved`（等待型与单次查询型）的 `head_sha`；
  - `reviewer.started` 的 `head_sha`；
  - 交给 `runReviewer` 的输入里的 `head_sha`（也就是提示词里的取证范围）。
- 三步校验内部的 `report.head_sha` 全部保留：它们要判断的正是 worker 声称的那个值本身，
  其中第一步的 `revParse` 还在 `head_sha` 解析不了时照样记 `claim.mismatch`/FIX。
- `claims.commits[]` 只核对能否解析，未改。

对应条目 2：只改了 `src/run.ts`，没有碰其它 `src/` 文件、测试、配置或受保护路径；
`buildReviewerPrompt` 没动，`test/reviewer.test.ts` 等直接喂短 sha 的用例照旧。

行为上的连带效果（都是本条目的直接结果，没有额外代码）：
- `why` 的 `head_sha:` 行取 `reviewer.started.head_sha`（13.23），自然是 40 位；
- 重跑任务书里规则 9 那一节的 `head_sha：` 取上一次运行的 `ci.resolved.head_sha`，也是 40 位；
- `rule9_same_head` 仍然拿两次运行 `ci.resolved` 的 `head_sha` 直接比较，判法没改，
  只是因为两边现在都是 40 位，worker 写 7 位还是 40 位不再影响结果。

## 测试结果

- `npm run lint` → exit 0（eslint 与 prettier 都通过）
- `npm run typecheck` → exit 0
- `npm test -- test/acceptance/v046-b53` → 2 个文件、10 个用例全部通过
- `npm test` → 104 个文件、1686 个用例全部通过，无跳过
- `npm run test:mutation` → `mutation: caught 48 survived 0 invalid 0 timeout 0 stale 0`

已有用例一条都没改，本批次的新行为没有让任何一条现有用例失败。

## 偏离或疑问

无。改动范围与 SPEC 3.5 / 16.34 的描述一致；`resolvedHead` 非空（第一步已用无 catch 的
`revParse` 校验过同一 rev，解析不了会在第三步之前就返回 FIX），因此没有为它加空串兜底。

## 下一步建议

本批次两条验收命令（含验收测试目录）均已在主仓库实跑通过。后续批次 b54~b57 与本批次无交叉，
`rule9_same_head` 的比较语义未变，可照常签发。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b53",
  "head_sha": "a5687a90282aa6b30bd9ae41b3bde4ab208006f1",
  "claims": {
    "commits": ["a5687a90282aa6b30bd9ae41b3bde4ab208006f1"],
    "tests_passed": 1686,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
