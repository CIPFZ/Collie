# v046-b55 对照表

| 情形 | 类别 | 用例 |
| --- | --- | --- |
| S1 | 新 | `S1: "cd /tmp/x && git push origin main" is denied and records one tool.denied with git pattern`（用例开头另断言模板 reviewer 的 bash_deny 是 git、gh 两条） |
| S2 | 新 | `S2: "npm test; git commit -m x" is denied` |
| S3 | 新 | `S3: two lines "npm test" / "git stash" is denied` |
| S4 | 新 | `S4: "(cd sub && gh api repos)" is denied with the gh pattern` |
| S5 | 新 | `S5: tester hook denies "npm test; git commit -m x"` |
| K1 | 保持 | `K1: quoted git commands inside echo are not denied` |
| K2 | 保持 | `K2: "npm test && git log --oneline | head -5" is not denied` |
| K3 | 保持 | `K3: single commands keep their decisions` |
| K4 | 保持 | `K4: deny reason names the first pattern` |
| K5 | 保持 | `K5: worker has no PreToolUse; reviewer with empty bash_deny has none either` |

说明：
- 「正则原文」取模板配置 `config.agent.reviewer.bash_deny[i]` 的字符串，与事件的 `pattern`、拒绝理由里 `/…/` 之间的内容逐字比较。
- S5 用模板里 `agent.tester` 的配置（与 reviewer 的 `bash_deny` 相同）。

无写不成测试的情形。
