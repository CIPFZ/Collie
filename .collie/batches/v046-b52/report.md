# 批次 v046-b52 汇报

## 做了什么

1. `templates/collie.toml`：`[agent.worker]`、`[agent.reviewer]`、`[agent.tester]` 三处 `model = "claude-opus-4-6"` 改为 `model = "claude-opus-5-5"`。diff 只有这三行，注释和其他行一个字节没动。
2. `test/config.test.ts`：跟着模板改了点名的旧用例（见下面「偏离或疑问」）。`src/` 和其他测试文件都没有改。

提交：331d2f5dbb2f9a3fce21f2e6942d6fc927d103e5（`config: template model claude-opus-5-5 for worker/reviewer/tester (SPEC 3.1, 14.46)`），已推送到 origin/main。

## 测试结果

- `npm run lint`：exit 0（eslint 无输出；prettier 输出 "All matched files use Prettier code style!"）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 102 passed (102)，Tests 1666 passed (1666)
- `npm run test:mutation`：`mutation: caught 48 survived 0 invalid 0 timeout 0 stale 0`
- 验收第 4、5 条（grep 模板计数为 3、模板不含旧模型、config.test.ts 不含旧模型）：本地跑合起来 exit 0

## 偏离或疑问

条目 2 点名允许改写的部分，逐条列出（都在 `test/config.test.ts`）：
- 文件开头的 `VALID_TOML` 字面量（第 19、25、32 行）：worker、reviewer、tester 的 `model = "claude-opus-4-6"` → `model = "claude-opus-5-5"`
- 第 100、109、151 行附近对应的期望对象：`model: 'claude-opus-4-6'` → `model: 'claude-opus-5-5'`（共三处）
- 用例 `loads config without [agent.tester] section (tester is optional)`：原来断言 `parsed.agent.worker.model` 和 `parsed.agent.reviewer.model` 都 `toBe('claude-opus-4-6')`，现在两条都是 `toBe('claude-opus-5-5')`。原因是夹具里的模型名变了，断言的语义不变（没有 tester 段时，worker 和 reviewer 仍按夹具里的值解析）。

除此之外没有改别的断言，也没有其他用例因本批次而失败。`.collie/collie.toml` 没有动。

## 下一步建议

无。evidence/view/schema 测试里的 `claude-opus-4-6` 按 task 说明是独立夹具，保留未动。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b52",
  "head_sha": "331d2f5dbb2f9a3fce21f2e6942d6fc927d103e5",
  "claims": {
    "commits": ["331d2f5dbb2f9a3fce21f2e6942d6fc927d103e5"],
    "tests_passed": 1666,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
