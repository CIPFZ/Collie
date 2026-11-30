# v046-b49 情形 → 用例对照

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: does not throw and passes exactly the six tools, in order, to the runner` |
| S2 | 新 | new.test.ts | `S2: a new file in the main tree escalates (exit 20, reason reviewer_touched_main_tree … stray.txt)` |
| S3 | 新 | new.test.ts | `S3: editing tracked SPEC.md in the main tree escalates and SPEC.md is restored` |
| S4 | 新 | new.test.ts | `S4: writing probe.txt in its own cwd is fine (exit 0, run.finished PASS)` |
| S5 | 新 | new.test.ts | `S5: the reviewer prompt invites scratch files and drops the no-write-tools line` |
| S6 | 新 | new.test.ts | `S6: the untracked stray.txt is still in the main tree after the run` |
| K1 | 保持 | keep.test.ts | `K1: refuses a whitelist containing MultiEdit and never calls the runner`、`K1: refuses a whitelist containing NotebookEdit and never calls the runner` |
| K2 | 保持 | keep.test.ts | `K2: PASS exits 0 and the reviewer prompt says it has no write tools` |

## 说明

- 沙箱里改 reviewer 工具：只替换 `[agent.reviewer]` 一节里的 `allowed_tools` 行（`[agent.tester]` 也有同名行，不动），断言恰好替换 1 行，然后提交。
- S2 的 journal 断言：在所有 `escalated` 事件里找 `reason` 以 `reviewer_touched_main_tree` 开头的那一条，再断言它含 `stray.txt`。
- S3、S6 额外断言假 reviewer 的 `effect` 真的执行过（否则在现有代码上 reviewer 因白名单含 Write 被拒、根本不运行，退出码同样是 20，SPEC.md 自然不变，测试会假绿）。
- 无写不成测试的情形。
