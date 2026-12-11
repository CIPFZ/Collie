---
schema_version: 1
run_id: r-20261211171639
batch_id: v046-b60
base_sha: d5a774e3f23ee6f1cc6c50f988a32ee8aafade0b
created_at: 2026-12-11T17:24:56.090Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b60：`bash_deny` 分段再补三处：`)`、段首的关键字、注释（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 11.2 里「reviewer 的 Bash 命令级黑名单」那一条与 16.37。`src/runner/claude.ts` 里分段的那一段（`splitSimpleCommands` 和调用它的钩子）改三处，每一段最后还是拿去匹配每一条 `bash_deny` 正则（正则不改）：
   - 没被引号包住的 `)` 也是分界。
   - 每一段去掉开头空白之后，开头的这些如果后面跟着空白，去掉再匹配，可以连着出现：`if`、`then`、`elif`、`else`、`while`、`until`、`do`、`time`、`exec`、`{`、`!`。
   - 注释：没被引号包住的 `#`，如果它在这一段的开头或者前面是空白，从它到这一行的行尾不算（里面的引号、分界符都不认）；换行照常是分界。
   其余不变：`;`、`&`、`|`、`(`、换行是分界；单引号、双引号、反斜杠的规矩；拒绝时的返回与 `tool.denied` 的字段。
2. 不改别的文件。R1 查过：`test/acceptance/v046-b55/` 的十条情形在新做法下照旧成立；`test/runner-claude.test.ts` 两组 `bash_deny` 用例喂进去的都是单独一条命令。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] reviewer 的钩子（模板配置），命令 `(git stash)`：拒绝
- S2 [新] 同一个钩子，命令 `if true; then git push; fi`：拒绝
- S3 [新] 同一个钩子，命令 `for x in a; do git push; done`：拒绝
- S4 [新] 同一个钩子，命令 `{ git push; }`：拒绝
- S5 [新] 同一个钩子，命令 `time git push`：拒绝；命令 `! git push`：拒绝
- S6 [新] 同一个钩子，命令是两行：第一行 `# don't do this`，第二行 `git push origin main`：拒绝
- S7 [新] 同一个钩子，命令 `echo hi # ; git push`：不拒绝
- S8 [新] 同一个钩子，命令 `case a in a) git push;; esac`：拒绝
- S9 [新] 同一个钩子，命令 `echo $(git push)`：拒绝
- K1 [保持] 同一个钩子，命令 `echo "a; git push origin main"`：不拒绝
- K2 [保持] 命令 `echo 'a; git commit'`：不拒绝
- K3 [保持] 命令 `echo "x\"; git commit -m y"`：不拒绝
- K4 [保持] 命令 `ls | gh api x`：拒绝；命令 `true || git push`：拒绝
- K5 [保持] 命令 `(gh api repos)`：拒绝
- K6 [保持] 命令 `npm test && git log --oneline | head -5`：不拒绝；命令 `grep -rn "a; git push" src`：不拒绝
- K7 [保持] 命令 `echo a# ; git push`：拒绝（`#` 前面不是空白，不是注释）
- K8 [保持] 命令 `echo "$(echo a; git push)"`：不拒绝（双引号里的内容不分段，是已知管不到的写法）
- K9 [保持] 命令 `git push origin main`：拒绝，`permissionDecisionReason` 是 `command matches bash_deny pattern /<第一条正则的原文>/`；拒绝时 `tool.denied` 的 `command` 是整条命令，`pattern` 是匹配到的那条正则的原文
- K10 [保持] 用 heredoc 写文件、正文里顶格写 `git commit -m x` 的命令：拒绝（已知的误拦，不变）

## 本批次接口

- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`；替身 `query` 怎么写、怎样从 `calls[0].options.hooks.PreToolUse` 取出钩子函数、怎样按 SDK 的形状传一条 Bash 的 `tool_input`，照 `test/acceptance/v046-b55/new.test.ts` 的 `getHook` 与 `test/runner-claude.test.ts` 的 `describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', …)`
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`；拒绝与不拒绝看钩子返回的 `hookSpecificOutput.permissionDecision`；`tool.denied` 事件经 `RunOptions` 的 `onEvent` 收
- 现在的分段规矩在 `src/runner/claude.ts` 的 `splitSimpleCommands`（v046-b55 加的，有导出），可以直接调它看分出来的段，但情形里写的是钩子拒不拒绝，断言要落在钩子的返回上

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b60` | exit 0 |

`test/acceptance/v046-b60/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`）；改 `bash_deny` 的正则
- 改动 `tools` 与 `allowedTools`、`disallowedTools` 的传法，钩子注册的条件，`tool.denied` 事件的字段；worker 的选项
- 为了「拦得多」而让引号里的内容也被分段；去认 heredoc 的正文（已知的误拦，照旧）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b60/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b60` 为提交信息单独提交并推送该文件。
