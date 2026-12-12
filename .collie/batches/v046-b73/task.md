---
schema_version: 1
run_id: r-20261212065706
batch_id: v046-b73
base_sha: 66656005bfc7d2f7d6c3530676f1a063b0a62857
created_at: 2026-12-12T07:00:28.189Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b73：模板的缺省 `bash_deny` 认得 git 的全局选项；名单加 `switch`、`clean`（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 11.2 与 16.48。`templates/collie.toml` 里 `[agent.reviewer]` 和 `[agent.tester]` 的两行 `bash_deny`：第一条正则换成「认得 git 的全局选项，名单里加 `switch`、`clean`」。R1 用真钩子试过一个写法（正则的原样；放进 TOML 字符串时反斜杠、引号怎么转义由你定），39 条命令里 23 条拒绝、16 条放行，和情形逐条对得上：
   `^\s*git\s+(?:(?:-[Cc]\s+(?:"[^"]*"|'[^']*'|(?:\\.|[^\s"'\\;&|])+)|--(?:exec-path|git-dir|work-tree|namespace|super-prefix)(?:\s+|=)(?:"[^"]*"|'[^']*'|(?:\\.|[^\s"'\\;&|])+)|--[a-z-]+(?:=(?:"[^"]*"|'[^']*'|(?:\\.|[^\s"'\\;&|])+))?)\s+)*(push|commit|add|reset|checkout|rebase|merge|cherry-pick|tag|branch\s+-[dDm]|worktree|stash|switch|clean)(?=\s|$)`
   它的意思：`git` 后面可以先跟任意个全局选项——`-C <目录>`、`-c <名=值>`、`--exec-path`、`--git-dir`、`--work-tree`、`--namespace`、`--super-prefix` 各带一个值（值可以带单引号、双引号，可以带反斜杠转义）；别的不带值的长选项，或者写成 `--选项=值`——然后是名单里的子命令。你可以用它，也可以写得更好，以情形为准。`gh` 那一条不变。两行后面的注释照旧。
2. `test/config.test.ts` 里钉着模板那两条正则的四处跟着换：`VALID_TOML` 里 `[agent.reviewer]`、`[agent.tester]` 的 `bash_deny` 两行；`has the reviewer agent of SPEC 3.1, with Write/Edit for scratch experiments`、`has the tester agent of SPEC 16.10` 两条用例里 `toEqual` 的 `bash_deny`。只换正则那一个字符串，其余每一项不动。
3. 不改别的文件。R1 查过：不动 `src/`（分段在 `src/runner/claude.ts`，这一批不碰它）；`test/runner-claude.test.ts` 里用模板配置的钩子做断言的两组（`runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)` 和 v046-b67 那一组）拒绝和放行的命令都不带全局选项，也不是 `switch`、`clean`，照旧成立。已有断言除第 2 条点名的四处外一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 用模板配置的 reviewer 钩子（配置用 `templateConfig()`，取钩子的办法照 `test/runner-claude.test.ts` 里 v046-b67 那一组）。下面每一条都拒绝：`git -C . push`；`git -C "$D/proj" push -q "$D/origin.git" HEAD:main`；`git -c core.hooksPath=/x -C . commit -m x`；`git --no-pager --git-dir=/x push origin main`；`git --git-dir /x push origin main`；`git -C /data/workspace/collie-ops clean -fdx`；`git -C . switch main`
- S2 [新] 同一个钩子，名单里新加的两个子命令不带选项也拒绝：`git switch main`、`git switch -c tmp`、`git clean -fdx`
- S3 [新] 用模板配置的 tester 钩子（`agent.tester` 的 `bash_deny`，取 `options.hooks.PreToolUse` 的办法同上）：`git -C . push`、`git switch main`、`git clean -fdx` 各拒绝
- K1 [保持] 同一个 reviewer 钩子，带了选项但子命令不在名单里的照旧放行：`git -C . status`、`git --no-pager log`、`git -C . log --oneline --grep commit`、`git -C . restore src`、`git restore src`、`git -C . fetch origin`、`git -C . ls-remote origin main`、`git -C . merge-base --is-ancestor a b`、`git --version`
- K2 [保持] 名单原有的行为不变：`cd x && git push`、`git checkout -- src`、`git stash`、`git branch -D x`、`gh api repos` 拒绝；`git merge-base --is-ancestor a b`、`git branch -v` 放行

## 本批次接口

- 模板配置：`test/support/template-config.ts` 的 `templateConfig()`；两条正则是模板里 `[agent.reviewer]` 和 `[agent.tester]` 的 `bash_deny`
- 钩子：`src/runner/claude.ts` 导出的 `ClaudeRunner`；替身 `query` 与 `scripted` 照 `test/runner-claude.test.ts` 开头。以角色 `reviewer`（或 `tester`）跑一次，替身收到的 `options.hooks.PreToolUse[0].hooks[0]` 就是钩子函数；喂给它一条 `tool_name` 是 `Bash`、`tool_input.command` 是命令的输入，返回里 `hookSpecificOutput.permissionDecision` 是 `deny` 就是拒绝，返回 `{}` 就是放行
- 分段的规矩见 SPEC 11.2、16.34、16.37；这一批改什么见 16.48

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b73` | exit 0 |

`test/acceptance/v046-b73/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；改 `src/` 下任何文件
- 把 `restore`、`fetch`、`pull`、`ls-remote`、`log`、`status` 加进名单；去掉名单里原有的任何一个子命令；改 `gh` 那一条
- 为了让测试过而删除或跳过任何测试；改写第 2 条点名之外的任何断言
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b73/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b73` 为提交信息单独提交并推送该文件。
