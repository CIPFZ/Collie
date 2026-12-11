# v046-b62 对照表

| 情形 | 文件 | 用例 |
| --- | --- | --- |
| S1 | new.test.ts | `S1: template reviewer allowed_tools is exactly the six tools in order` |
| S2 | new.test.ts | `S2: runReviewer with the template config passes six tools and the scratch-write prompt line` |
| S3 | new.test.ts | `S3: ClaudeRunner as reviewer with template tools sends six tools and disallows MultiEdit/NotebookEdit` |
| K1 | keep.test.ts | `K1: runReviewer refuses a whitelist containing MultiEdit / NotebookEdit without calling the runner`（it.each 两条） |
| K2 | keep.test.ts | `K2: worker and tester allowed_tools are unchanged` |
| K3 | keep.test.ts | `K3: all three roles use claude-opus-5-5 and the template never names claude-opus-4-6` |

无法写成测试的情形：无。
