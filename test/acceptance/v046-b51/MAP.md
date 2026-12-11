# v046-b51 情形与用例对照

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: reviewer with Write/Edit allowed → disallowedTools is exactly [MultiEdit, NotebookEdit]` |
| S2 | 新 | new.test.ts | `S2: reviewer with template tools → disallowedTools is exactly [MultiEdit, NotebookEdit]` |
| K1 | 保持 | keep.test.ts | `K1: reviewer with six tools → options.tools and options.allowedTools are exactly those six` |
| K2 | 保持 | keep.test.ts | `K2: worker options have no disallowedTools key`、`K2: tester options have no disallowedTools key` |
| K3 | 保持 | keep.test.ts | `K3: reviewer writes stray.txt in the main tree then crashes → exit 20, escalated, file kept` |
| K4 | 保持 | keep.test.ts | `K4: reviewer appends to tracked SPEC.md, verdict unparseable → exit 20, escalated, SPEC.md restored` |

## 说明

- S1 / K1：`ClaudeRunner.run` 现有一道检查，`allowedTools` 超出配置里该角色的 `allowed_tools` 就抛错；模板里 reviewer 的工具没有 `Write`、`Edit`。所以用例用的配置是 `templateConfig()`，只把 `agent.reviewer.allowed_tools` 换成那六个工具（`writableReviewerConfig`），这和 K3/K4 在沙箱里给 reviewer 加上 `Write`、`Edit` 是同一回事。照情形原文直接用 `templateConfig()`，S1/K1 在实现前后都会抛错。
- K3：reviewer 崩溃时，现有代码会另外记一条 `escalated`（`reviewer failed: …`），所以用例断言的是「至少有一条」`reason` 以 `reviewer_touched_main_tree` 开头并含 `stray.txt`。
- 没有写不成测试的情形。
