# 批次 v046-b59 汇报

## 做了什么

条目 1（唯一动代码的条目，只改 `src/run.ts`）：`--continue` 主循环里，放行判定
`gateDecision` 给出 `reasons` 后先判断「恰好只有 `test_gaps` 一项」：

- 这一支记为通过：不记 `queue.gate_passed`，不记 `queue.paused`，把
  `{ batch_id, reasons }` 推进本轮队列内存里的 `pendingTestGaps`，然后照常走
  rule 9 连续检查与 `--max` 计数（`--max` 只数 PASS，带 `test_gaps` 的 PASS 照数）。
- `reasons` 里还有别的（`gaps`、`downgraded`、审计不符、规则 9 连续两批等）时，
  原样立刻停下，退出码 30。
- `src/gate.ts` 一个字没动。

收尾：加了一个 `runQueue` 内部的 `finishQueue(reason, exitCode)`，它先把
`pendingTestGaps` 里的每一项按当时记下的 `batch_id`、`reasons` 各记一条
`queue.paused`（每条 `pausedCount++`），清空列表，再记 `queue.finished`，返回
`QueueOutcome`。原来 9 个 `queue.finished` 退出点里有 8 个改走它（`preflight_failed`
那一处在 `pendingTestGaps` 声明之前，且此时必然为空，保持原样）：

- `exhausted` / `limit`：有攒着的 `test_gaps` 时 `reason` 改成 `paused`、退出码 30；
  否则 `reason` 与退出码 0 不变（K1 保持）。
- `audit_mismatch`、gate 其它原因、`rule9_twice`：先记自己那条 `queue.paused`，再走
  `finishQueue('paused', PAUSED)`，攒着的批次在其后补记。
- `blocked`、`evidence_unavailable`、`rule9_same_head`、`fix_max`：`reason` 与退出码
  不变，攒着的 `queue.paused` 在其 `queue.finished` 之前补记（S3 的 exit 20 / `blocked`）。

条目 2：没有改别的文件，没有改写任何已有断言，没有改变异清单。全量测试 108 个文件、
1716 条全过，说明现有用例没有因为新行为失败，不需要做条目 2 允许的那种最小改动。

## 测试结果

- `npm run lint`：exit 0（eslint 无错，prettier 全部匹配）
- `npm run typecheck`：exit 0
- `npx vitest run test/acceptance/v046-b59`：`Test Files 2 passed (2)`, `Tests 8 passed (8)`
- `npm test`：`Test Files 108 passed (108)`, `Tests 1716 passed (1716)`
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

无。实现与 SPEC 16.36 逐条对应；`evidence_unavailable` 那一处把 `ctx.err?.()` 挪到了
`finishQueue` 之后调用，只影响 stderr 与 journal 的先后，`queue.finished` 的内容与退出码
不变，没有用例断言这两者的相对顺序。

## 下一步建议

`why` 里 `test_gaps:` 那一行（16.32）与 `follow` 汇报的 `paused` / 30 在本批次的
内存攒积做法下不需要改。下一批可以照 16.37 修 `bash_deny` 分段。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b59",
  "head_sha": "bc91af9e09b083aefc56e9a4670b1dba0e04d2c8",
  "claims": {
    "commits": ["bc91af9e09b083aefc56e9a4670b1dba0e04d2c8"],
    "tests_passed": 1716,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
