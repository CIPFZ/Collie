---
schema_version: 1
run_id: r-20261211121000
batch_id: v046-b55
base_sha: d34391e6bdd1f0561dfa35b5f3c786306755628e
created_at: 2026-12-11T12:13:03.377Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b55：`bash_deny` 对复合命令的每一段简单命令都查（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 11.2 里「reviewer 的 Bash 命令级黑名单」那一条与 16.34。`src/runner/claude.ts` 的 PreToolUse 钩子：不再拿整条命令去匹配，而是把命令分成几段简单命令，**必须**每一段去匹配每一条 `bash_deny` 正则；任何一段匹配任何一条就拒绝这一次调用。分段的规矩：没有被引号包住的 `;`、`&&`、`||`、`|`、`&`、`(` 和换行都是分界；单引号、双引号里面的（含反斜杠转义）不算；每一段去掉开头的空白再匹配。拒绝时的返回与 `tool.denied` 事件的字段不变（`command` 是整条命令）。正则本身不改。
2. 不改别的文件。R1 查过：`test/runner-claude.test.ts` 的两组 `bash_deny` 用例喂进去的都是单独一条命令，改动之后照旧成立；其他测试文件里没有调用这个钩子的用例。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 模板配置（reviewer 的 `bash_deny` 是模板里那两条）；以角色 `reviewer` 跑一次，拿到 PreToolUse 钩子；命令是 `cd /tmp/x && git push origin main`：钩子返回的 `permissionDecision` 是 `deny`；记了 1 条 `tool.denied`，`command` 是整条命令，`pattern` 是第一条正则（`git` 那一条）的原文
- S2 [新] 同一个钩子，命令是 `npm test; git commit -m x`：`permissionDecision` 是 `deny`
- S3 [新] 同一个钩子，命令是两行：第一行 `npm test`，第二行 `git stash`：`deny`
- S4 [新] 同一个钩子，命令是 `(cd sub && gh api repos)`：`deny`；`pattern` 是第二条正则（`gh` 那一条）的原文
- S5 [新] 以角色 `tester` 跑一次拿到钩子，命令同 S2：`deny`
- K1 [保持] reviewer 的钩子，命令是 `echo "a; git commit"`：不拒绝；命令是 `echo 'git push'`：不拒绝
- K2 [保持] reviewer 的钩子，命令是 `npm test && git log --oneline | head -5`：不拒绝
- K3 [保持] reviewer 的钩子，单独一条命令的行为不变：`git push origin main`、`git merge x`、`git stash`、`gh api repos` 拒绝；`git merge-base --is-ancestor a b`、`git branch -v`、`git log --oneline`、`npm test` 不拒绝
- K4 [保持] reviewer 的钩子，命令 `git push origin main`：`permissionDecisionReason` 是 `command matches bash_deny pattern /<第一条正则的原文>/`
- K5 [保持] 以角色 `worker` 跑：交给 SDK 的 `hooks` 里没有 PreToolUse；reviewer 的 `bash_deny` 是空数组时，以角色 `reviewer` 跑也没有

## 本批次接口

- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`；替身 `query` 怎么写、怎样从 `calls[0].options.hooks.PreToolUse` 取出钩子函数、怎样按 SDK 的形状传一条 Bash 的 `tool_input`，照 `test/runner-claude.test.ts` 的 `describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', …)` 与 `describe('runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)', …)` 两组
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`；`tool.denied` 事件经 `RunOptions` 的 `onEvent` 收
- 钩子的返回：不拒绝时 `hookSpecificOutput` 不出现；拒绝时 `hookSpecificOutput.permissionDecision` 是 `deny`

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b55` | exit 0 |

`test/acceptance/v046-b55/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`templates/collie.toml`、`SPEC.md`）；改 `bash_deny` 的正则
- 改动 `tools` 与 `allowedTools`、`disallowedTools` 的传法；worker 与测试 agent 的选项（测试 agent 只多了同一条钩子的分段逻辑）；`tool.denied` 事件的字段
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b55/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b55` 为提交信息单独提交并推送该文件。
