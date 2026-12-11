# v046-b53 情形 → 用例对照

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: exit 0; ci.resolved and reviewer.started carry the full 40-char sha` |
| S2 | 新 | new.test.ts | `S2: formatWhy has a line exactly \`head_sha: <full sha>\`` |
| S3 | 新 | new.test.ts | `S3: reviewer prompt range and git log/diff commands use full shas` |
| S4 | 新 | new.test.ts | `S4: rule 9 FIX rerun task (attempt 2) lists the full head_sha` |
| S5 | 新 | new.test.ts | `S5: 40-char then 7-char same head → rule9_same_head after 2 runs, exit 20, blocked` |
| S6 | 新 | new.test.ts | `S6: 7-char then 40-char same head → rule9_same_head after 2 runs, exit 20, blocked` |
| K1 | 保持 | keep.test.ts | `K1: 40-char head_sha → events, why text and reviewer prompt all use that sha` |
| K2 | 保持 | keep.test.ts | `K2: short head_sha → the CI query carries the full 40-char head_sha` |
| K3 | 保持 | keep.test.ts | `K3: non-existent 40-char head_sha → claim.mismatch unresolvable, FIX exit 10, no reviewer, no escalation` |
| K4 | 保持 | keep.test.ts | `K4: head_sha not descending from base_sha → escalated "is not a descendant of base_sha", exit 20` |

## 说明与假定

- S3 / K1 的 `base_sha` 取自本次运行 journal 里 `batch.selected` 事件的 `base_sha`。
- S4–S6：CI 每次回 `failure`，预裁决按规则 9 直接跳过 reviewer（`reviewer.skipped`），
  所以「假 reviewer 判 PASS」实际不会被调用；照 `test/rule9-same-head.test.ts`，FakeRunner
  里不放 reviewer 场景（放了会被下一次 worker 调用撞上角色不符）。
- S4：「attempt 2 的 task.md」取的是第 2 次运行的 worker 在自己工作目录里读到的
  `.collie/batches/<批次>/task.md`，并断言其中有 `attempt: 2`；「规则 9 那一节」按
  `### 降级原因` 小节（含 `- 规则 9` 行）到下一个标题为止。第 2 次运行的 worker 不提交新代码，
  汇报写 40 位 sha（S4 只看任务书，不看第 2 次的结局）。
- S5 / S6：「只跑了 2 次运行」断言为 journal 里 `run.finished` 恰好 2 条且 worker 只被调用 2 次；
  队列用 `run --continue --max 1`（同参考测试）。backlog 的 `blocked` 断言在这个批次那一行的状态列。
- 无写不成测试的情形。
