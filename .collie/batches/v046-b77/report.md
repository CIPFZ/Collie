# 批次 v046-b77 汇报

## 做了什么
1. `eslint.config.js`：在对 `test/**/*.ts`（以及 `vitest.config.ts`、`scripts/**/*.ts`）那一段之后、`prettier` 之前加了一段覆盖：`files: ['test/acceptance/**/*.test.ts']`，`'@typescript-eslint/no-unnecessary-type-assertion': 'off'`。上面两行注释写明原因：验收测试先于实现写，实现之后断言变多余；该目录受保护，测试 agent 不能回来改；SPEC 16.52。其他段、其他规则都没动。
2. `test/invariants.test.ts`：新增用例 `eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)`。它用 ESLint 的 API（`new ESLint({ cwd: ROOT }).calculateConfigForFile`）算出最终配置：断言这条规则对 `test/acceptance/v046-b68/new.test.ts` 的严重级别是 0（关），对 `test/git.test.ts` 是 2（error）。为此新增 `import { ESLint } from 'eslint'`，`eslint` 已经是现有的开发依赖，不算新依赖。
   反向验证：把这段覆盖的 `files` 临时改成 `test/other/**/*.test.ts` 后，该用例失败（`expected 2 to be +0`），之后已恢复原样。
3. 别的文件都没改，已有断言一条都没改。

## 测试结果
- `npm run lint`：exit 0（改之前是 1 个错误：`test/acceptance/v046-b68/new.test.ts:278:20` no-unnecessary-type-assertion）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 127 passed (127)，Tests 1892 passed (1892)
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`
- 两条 grep 验收命令都能匹配到（覆盖段的 `files` 和规则名都在代码里，不在注释里）

## 偏离或疑问
- 改了受保护路径 `eslint.config.js`（本批次已授权）：只新增了上面那一段覆盖（8 行，含 2 行注释），没有改动或删除任何已有内容。
- 新用例要通过 ESLint 的 API 解析整份配置（会加载 typescript-eslint 的配置），单条用例约耗时 1 秒，目前没有超出 vitest 的超时时间。

## 下一步建议
主分支从这个提交起 lint 回到绿，可以按队列继续跑 v046-b76、v046-b75。按 SPEC 16.52，R1 在 SPEC 2.3 记一笔。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b77",
  "head_sha": "815add7d95a6406fef10e9986c38d0a158272740",
  "claims": {
    "commits": ["815add7d95a6406fef10e9986c38d0a158272740"],
    "tests_passed": 1892,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
