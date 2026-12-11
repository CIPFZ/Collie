# 批次 v046-b64 汇报

## 做了什么

**第 2 次运行（attempt 2）：** 上一轮判 BLOCK，原因是规则 1「verdict unparseable: reviewer returned no final text」，是 reviewer 没有返回最终文本，和代码无关。本轮核实了 `bffbbe0` 已经推上远端（`git branch -r --contains bffbbe0` 输出 origin/main），代码、测试都没有改，只重跑了验证、重写了这份汇报。下面是上一轮的说明，原样保留。


条目 1：新建 `test/queue-deferred-pause.test.ts`，`describe` 标题为 `queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)`。只加了这个测试文件，没改 `src/`，也没动任何已有测试。

搭法照 `test/acceptance/v046-b59/new.test.ts`：backlog 里有两个互不依赖的 pending 批次 A（v99-x01）和 B（v99-x02）。A 由诚实 worker 推送，reviewer 判 PASS，只带 `test_gaps`。之后由 B 走 6 条结束路，每条一个用例：

1. **审计不符**：B 的 reviewer init 事件里的工具是白名单六个再加 `Exec`（照 `test/queue-audit.test.ts`），另外断言 `audit.result` 中出现 `mismatch`。
2. **放行判定的别的理由**：B 判 PASS，`gaps` 非空（照 K4）。
3. **规则 9 连续两批**：A、B 都是第一轮不推送（被规则 9 降级为 FIX，reviewer 被跳过），第二轮推送后 PASS。A 的 PASS 只带 `test_gaps`（照 scenario-l `rule9_twice`）。另外断言两批都有 `verdict.downgraded rule=9`。
4. **`rule9_same_head`**：B 的 worker 开工时把沙箱的假 CI 改为 `failure`。B 重跑时不做新提交，沿用同一个 head（照 `test/rule9-same-head.test.ts`）。另外断言 `escalated` 的 `batch_id` 是 B，`head_sha` 是 B 的首个提交。
5. **`evidence_unavailable`**：fetch 外面包了一层开关，B 的 worker 开工时打开，此后 CI 查询一律返回 HTTP 500；B 不推送（照 blocked-cleanup 的那条）。另外断言出现 `escalated reason=evidence_unavailable`。
6. **`fix_max`**：B 连续三次 FIX，超过缺省的 `fix_max=2`（照 queue-limit）。用了 `--max 3`，因为 `--max 1` 会在 A 的 PASS 处以 limit 结束。另外断言 backlog 里 B 为 blocked。

六个用例共用的断言（`expectDeferredFlush`）：
- A 的 `queue.paused` 恰好一条，`reasons` 等于 `["test_gaps"]`。它记在 B 的 `queue.batch_started` 之后，也就是攒到最后才补记，不是当场暂停；并且在 `queue.finished` 之前。
- A 没有 `queue.gate_passed`。
- `queue.finished` 只有一条，`reason` 和退出码与没有攒下时相同：前三条是 `paused`/30，后三条分别是 `rule9_same_head`/20、`evidence_unavailable`/20、`fix_max`/20。
- B 自己停下的三条路（审计不符、gaps、rule9_twice）：B 的 `queue.paused`（各自的 reasons）排在 A 那条之前（SPEC 16.36 最后一条），`paused_count` 为 2。另外三条路 B 没有 `queue.paused`，`paused_count` 为 1。
- 每个用例都断言 `runner.remaining === 0`，确认每个脚本场景都真的跑到了。

为确认这些用例不是永远通过，我临时把 `src/run.ts` 里 `finishQueue` 的补记循环改成空循环，6 条全部变红；之后已用 `git checkout src/run.ts` 还原，这一改动没有提交。

## 测试结果

本轮（attempt 2）在 `bffbbe0` 之上重跑的结果，与上一轮一致：lint exit 0；typecheck exit 0；`npm test` Test Files 119 passed (119)，Tests 1805 passed (1805)；`npm test -- test/queue-deferred-pause.test.ts` Tests 6 passed (6)；验收第 5 条 grep exit 0；`npm run test:mutation` 末行 `mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`。

上一轮的记录：

- `npx vitest run test/queue-deferred-pause.test.ts`：Test Files 1 passed，Tests 6 passed (6)
- `npm run lint`：通过。第一次跑时报了一条 `no-irregular-whitespace`（全角空格），已改成 `\u3000` 转义。
- `npm run typecheck`：通过
- `npm test`：Test Files 119 passed (119)，Tests 1805 passed (1805)
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`
- 验收第 5 条的 `grep -qF ...`：exit 0

## 偏离或疑问

无。6 条路在沙箱里都造得出来。补充一点实现细节：「从 B 开始 CI 失败或不可达」是在 B 的 worker 场景开头翻转开关做到的（`box.ciConclusion = 'failure'`，或包装 fetch 的 `ciDown = true`），没有改 sandbox 支持代码。

## 下一步建议

16.36 里「队列被中断时攒下的 `queue.paused` 不记」这条目前也没有用例守。需要的话，可以另开一个只改测试的批次补上。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b64",
  "head_sha": "bffbbe0ff2dbf37b7a0aac7cacc0c2bd842e6e4e",
  "claims": {
    "commits": ["bffbbe0ff2dbf37b7a0aac7cacc0c2bd842e6e4e"],
    "tests_passed": 1805,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
