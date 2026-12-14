# 批次 v046-b80 汇报

## 做了什么

1. `src/backlog.ts`：
   - `isAllowablePath` 多认一类：正则 `^test/acceptance/[A-Za-z0-9-]+/(?:new|keep)\.test\.ts$`。原有三类不变；带 `..`、以 `/` 开头、带 `*`/`?` 的仍在最前面先拒掉。目录本身、`MAP.md`、其他文件名都不匹配，照旧被拒。
   - 新增 `isOwnAcceptanceTest(path, batchId)`：路径等于 `test/acceptance/<本批次 id>/new.test.ts` 或 `keep.test.ts` 时为真。
   - `validateAllowedProtected` 对每一项先查是否本批次自己的验收测试，是则抛 `BacklogError`，信息为 `「可改的受保护路径」 contains "<路径>": a batch cannot authorise its own acceptance tests`；否则照 `isAllowablePath` 查，不行时报错信息保留原有的 `only .github, paths under .github/, eslint.config.js, vitest.config.ts`，其后补上 `, test/acceptance/<batch>/new.test.ts or keep.test.ts of another batch`。source、行号、批次号的传法不变。
2. 没改别的文件。`collectEvidence` 未改动（K3、K4 由验收测试覆盖，均通过）。

## 测试结果

- `npm run lint`：exit 0
- `npm run typecheck`：exit 0
- `npm test`：Test Files 131 passed，Tests 1926 passed（0 failed）
- `npm test -- test/acceptance/v046-b80`：14 passed
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- 代码提交的 scope 用的是 `roles`。这次改的是 `src/backlog.ts`，更贴切的 scope 是 `backlog`，两个都在铁律 20 的列表里，没有修改提交历史。
- 已有断言一条都没改，测试文件也没改，`scripts/mutation.ts` 没改。

## 下一步建议

- 这一批通过后把固定版本前移，D20 的批次（16.55）才能点名 v046-b69 的验收测试。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b80",
  "head_sha": "4dfc146a2eb3fe64daeae77fad0ab367d69a2aab",
  "claims": {
    "commits": ["4dfc146a2eb3fe64daeae77fad0ab367d69a2aab"],
    "tests_passed": 1926,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
