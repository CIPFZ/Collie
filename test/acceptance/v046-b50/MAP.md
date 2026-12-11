# v046-b50 情形 → 用例对照

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: formatWhy has a line exactly \`test_gaps: ["S2 只断言了不报错"]\`` |
| S2 | 新 | new.test.ts | `S2: JSON.stringify(projectWhy) contains "testGaps":["S2 只断言了不报错"]` |
| K1 | 保持 | keep.test.ts | `K1: no line starting with test_gaps: and no testGaps key in projection` |
| K2 | 保持 | keep.test.ts | `K2: formatWhy has a line starting with \`reviewer: PASS\`` |

说明：

- 沙箱为 `Sandbox.create()` 默认配置，单批次 `box.run(runner)` 跑一次；假 worker 为 `workerScene(… honestClaims(47))`。
- 带 `test_gaps` 的假 reviewer 照 v046-b48 写法自建；K1 用 `fooledReviewerScene(box, 'PASS')`（不带 `test_gaps`）。
- 本批次无写不成测试的情形。
