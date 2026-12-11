# v046-b60 对照表

依据 SPEC 16.37（`bash_deny` 分段再补三处：`)`、段首的关键字、注释）。所有情形都走模板配置下 reviewer 的 PreToolUse 钩子（`templateConfig()` + `getHook('reviewer', …)`）。

| 情形 | 类别 | 用例 |
| --- | --- | --- |
| S1 | 新 | `S1: "(git stash)" is denied` |
| S2 | 新 | `S2: "if true; then git push; fi" is denied` |
| S3 | 新 | `S3: "for x in a; do git push; done" is denied` |
| S4 | 新 | `S4: "{ git push; }" is denied` |
| S5 | 新 | `S5: "time git push" is denied`；`S5: "! git push" is denied` |
| S6 | 新 | `S6: a comment line does not hide the next line's "git push origin main"` |
| S7 | 新 | `S7: "echo hi # ; git push" is not denied (the rest of the line is a comment)` |
| S8 | 新 | `S8: "case a in a) git push;; esac" is denied` |
| S9 | 新 | `S9: "echo $(git push)" is denied` |
| K1 | 保持 | `K1: echoing a double-quoted "a; git push origin main" is not denied` |
| K2 | 保持 | `K2: echoing a single-quoted 'a; git commit' is not denied` |
| K3 | 保持 | `K3: a backslash-escaped double quote inside double quotes does not split` |
| K4 | 保持 | `K4: "ls \| gh api x" is denied`；`K4: "true \|\| git push" is denied` |
| K5 | 保持 | `K5: "(gh api repos)" is denied` |
| K6 | 保持 | `K6: "npm test && git log --oneline \| head -5" is not denied`；`K6: grep for "a; git push" in quotes is not denied` |
| K7 | 保持 | `K7: "echo a# ; git push" is denied ("#" not preceded by whitespace is no comment)` |
| K8 | 保持 | `K8: a quoted command substitution with ";" is not denied` |
| K9 | 保持 | `K9: "git push origin main" is denied and reports the first pattern in reason and event` |
| K10 | 保持 | `K10: a heredoc body with "git commit -m x" at column 0 is still denied (known false positive)` |

断言口径：

- 「拒绝」= `hookSpecificOutput.permissionDecision === 'deny'`，且事件流里恰好一条 `tool.denied`，其 `command` 是整条命令（SPEC 11.2、16.34）。K9 另断言 `permissionDecisionReason` 是 `command matches bash_deny pattern /<第一条正则原文>/`，事件的 `pattern` 也是那条原文；正则原文取 `config.agent.reviewer.bash_deny[0]`。
- 「不拒绝」= `permissionDecision` 不是 `deny`，且事件流里没有 `tool.denied`。
- S5 的两条命令、K4 / K6 各两条命令各写成一条用例，用例名都以情形编号开头。
- K10 用的具体命令是 `cat > notes.md <<'EOF'` + 正文顶格的 `git commit -m x` + `EOF`：heredoc 正文不认，换行照常分段，于是误拦（SPEC 16.37「已知、不改」）。

假定：

- 模板 `templates/collie.toml` 的 `[agent.reviewer].bash_deny` 保持现在的两条（第一条 git 写操作、第二条 `gh`）；K9 依赖这个次序，S1 等断言 `pattern` 时依赖第一条匹配。
- 情形都写的是 reviewer 的钩子，因此没有用 tester 角色。

无写不成测试的情形。
