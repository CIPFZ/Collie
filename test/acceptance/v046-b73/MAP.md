# v046-b73 情形对照表

钩子取法：用 `templateConfig()` 以角色 `reviewer` / `tester` 跑一次 `ClaudeRunner`（替身 `query`），取 `options.hooks.PreToolUse[0].hooks[0]`。拒绝＝返回里 `hookSpecificOutput.permissionDecision` 是 `deny`；放行＝返回 `{}`。

| 情形 | 文件 | 用例 |
| --- | --- | --- |
| S1 | new.test.ts | `S1: reviewer denies …`，7 条，每条一个命令 |
| S2 | new.test.ts | `S2: reviewer denies …`，3 条（`git switch main`、`git switch -c tmp`、`git clean -fdx`） |
| S3 | new.test.ts | `S3: tester denies …`，3 条（`git -C . push`、`git switch main`、`git clean -fdx`） |
| K1 | keep.test.ts | `K1: reviewer allows …`，9 条 |
| K2 | keep.test.ts | `K2: reviewer denies …`，5 条；`K2: reviewer allows …`，2 条 |

没有写不成测试的情形。
