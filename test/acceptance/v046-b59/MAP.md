# v046-b59 对照表

情形：`test_gaps` 的 PASS 不再当场停队列，而是先跑下一批，把该批的 `queue.paused`
留到 `queue.finished` 之前再记。

## 情形 → 用例

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | `new.test.ts` | `S1: both batches run, A pauses after B gate-passed, reason paused, exit 30` |
| S2 | 新 | `new.test.ts` | `S2: only A and B run, A pauses, reason paused, exit 30, C stays pending` |
| S3 | 新 | `new.test.ts` | `S3: B edits SPEC.md, queue stops blocked (exit 20) with A paused first` |
| K1 | 保持 | `keep.test.ts` | `K1: exit 0, no queue.paused, finished reason exhausted` |
| K2 | 保持 | `keep.test.ts` | `K2: only A runs, one queue.paused for A, reason paused, exit 30` |
| K3 | 保持 | `keep.test.ts` | `K3: exit 30, only A ran, queue.paused reasons include gaps` |
| K4 | 保持 | `keep.test.ts` | `K4: B used one extra tool, exit 30 with reasons ["audit_mismatch"]` |
| K5 | 保持 | `keep.test.ts` | `K5: run <batch> with a test_gaps PASS exits 0` |

每条情形的每个期望都在同一条用例里断言，先断言「新行为才成立」的那一项
（`queue.batch_started` 的条数 / 退出码 / `queue.gate_passed` 的归属），
所以三条 `[新]` 用例在没有新实现的代码上都会执行并失败，而不是中途空转。

## 用例里用到的名字与假定

- **批次号**：A = `v99-x01`、B = `v99-x02`、C = `v99-x03`；标题分别为甲、乙、丙；
  依赖一律写 `—`（无依赖），按优先级 1、2、3 排。
- **队列 journal**：`box.events()` 里按 `run_id.startsWith('q-')` 筛出队列那一串，
  先后比较只在这串里做索引（`queue.gate_passed` < `queue.paused` < `queue.finished`）。
  字段名按接口给的 `batch_id` / `reasons` / `reason` / `paused_count`。
- **假 reviewer 的 `batch_id`**：在 `effect` 里读 `cwd/.collie/batches/<批次>/task.md`
  的 frontmatter（正则 `^batch_id:`），把读到的值写进裁决，不写死。
- **假 worker**：写 `feature.txt`（内容逐次变化，保证每次都有提交）、`tests/t000.sh`
  （`exit 0`），汇报里 `honestClaims(1, true)`、推送；S3 里 B 的 worker 另外改 `SPEC.md`。
  每批只留一个测试文件，所以 `tests_passed: 1` 与 R2 实测一致。
- **假 reviewer 的结论**：PASS，`gaps` 默认空；`test_gaps` 只在情形要它非空时才出现在
  裁决 JSON 里（K1 的「不带 test_gaps」就是没有这个键）。
- **审计不符（K4）**：reviewer 的 init 事件里工具比白名单多一个 `Exec`，
  写法照 `test/queue-audit.test.ts`。
- **单批次模式（K5）**：用沙箱默认 backlog 的 `BATCH`（`v99-b01`），`box.run(...)` 即
  `run v99-b01`，不带 `--continue`。

## 写不成测试的情形

无。

## 类别疑问

无。
