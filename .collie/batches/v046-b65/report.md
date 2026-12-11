# 批次 v046-b65 汇报

## 做了什么

1. **测试 agent、reviewer 的 `tool.denied` 记进 journal（SPEC 3.6、16.41）。** 把 `src/run.ts` 里 worker 回调中记 `tool.denied` 的那段原样抽成模块内函数 `recordToolDenied(rec, event)`（字段取法、默认值 `unknown` / `''` 不变），worker 的 `onEvent`、测试 agent 那一步的 `onTesterEvent`、reviewer 的 `reviewerOnEvent` 三处都调用它；三处的 `appendStream` 照旧在前面写事件流文件，没有多写或少写。reviewer 的事件在 `reviewer.started` 与 `reviewer.finished` 之间到达，测试 agent 的在 `tester.started` 与 `tester.finished` 之间。
2. **reviewer 被跳过时 `progress.md` 标题照实写（SPEC 16.41）。** `ProgressEntry` 加可选字段 `reviewerSkipped`（缺省表示 reviewer 跑过）；`renderEntry` 在结论被降级且 `reviewerSkipped === true` 时写 `<结论>（reviewer 未跑，规则 <N> 降级）`，其余分支一字不变。`src/run.ts` 在主路径的 `writeProgress` 调用处，当 `outcome.skipped`（journal 里记了 `reviewer.skipped`）时传 `reviewerSkipped: true`。其他 `writeProgress` 调用处（上报、无法解析的 claims 等）`original` 为 null 或不降级，标题不受影响，没动。
3. 只改了 `src/run.ts`、`src/progress.ts`，没有改任何测试或其他文件。

## 测试结果

- `npm run lint`：exit 0（Prettier：All matched files use Prettier code style!）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 121 passed (121)，Tests 1812 passed (1812)，含 `test/acceptance/v046-b65` 的 S1~S4、K1~K3
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- 无已有断言被改写；没有现有用例因新行为失败。
- 提交 scope 用了 `roles`（改动在 R2 的 `src/run.ts` / `src/progress.ts`，铁律 20 的 scope 列表里没有更贴切的项）。

## 下一步建议

- 下一次真实队列里可核对 `collie report` / `follow` 的 `tool.denied` 合计是否开始包含测试 agent 与 reviewer 的拒绝。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b65",
  "head_sha": "b4de616c9493ec2203b01669c2cade30f2cf030e",
  "claims": {
    "commits": ["b4de616c9493ec2203b01669c2cade30f2cf030e"],
    "tests_passed": 1812,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
