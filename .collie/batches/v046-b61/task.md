---
schema_version: 1
run_id: r-20261211195151
batch_id: v046-b61
base_sha: da8fcb49a6171262a49d301191599f9f0db046e0
created_at: 2026-12-11T19:55:47.584Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b61：运行器交给 agent 的环境变量只留一份允许清单（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 3.1 里讲 `[env]` 的那一段、11.2 与 16.38。`src/schema/index.ts`：配置加一段可选的 `[env]`，只有 `allow` 一个键（非空字符串数组，每一项的写法见接口；不合法的项报错并指出是哪一项）。`src/runner/claude.ts`：交给 SDK 的 `env`（`options.env`）只含 `process.env` 里名字在清单里的变量，值原样；清单取配置的 `env.allow`，没有这一段用缺省清单（接口里那 14 项，写在代码里并注明 SPEC 小节号）。`GITHUB_TOKEN`、`GH_TOKEN` 不论在不在清单里都不传。`spawnClaudeCodeProcess` 钩子里去掉这两个的做法不变。三个角色相同。`SCHEMA_VERSION` 不升（新增可选字段）。
2. `templates/collie.toml`：在 `[ci]` 那一段之前加一段注释掉的说明，不加成真的键：`[env]` 是做什么的、缺省清单是哪些、别的模型网关要带的变量在这里加。照 v046-b42 给 `smoke_max_secs` 加说明的办法。
3. 不改别的文件，不改 `.collie/collie.toml`（旧固定版本的 R2 读到 `[env]` 会拒绝加载；缺省清单已经够用）。R1 查过：现有用例里断言 `options.env` 的只有 `test/runner-claude.test.ts` 的两条（`GITHUB_TOKEN`、`GH_TOKEN` 不在里面），新做法下照旧成立；没有用例靠别的环境变量传到 agent。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 配置是 `templateConfig()` 只多一段 `env`，`allow` 是 `["PATH", "HOME"]`；跑之前往 `process.env` 里放进 `COLLIE_PROBE_A`、`CLAUDE_CODE_PLUGIN_DIRS`、`GITHUB_TOKEN`（跑完恢复原样）；以角色 `worker` 跑一次：替身 `query` 收到的 `options.env` 的键恰好是 `PATH`、`HOME` 两个，值与 `process.env` 里的相同
- S2 [新] 同 S1，但 `allow` 是 `["PROBE_*"]`，`process.env` 里有 `PROBE_A`、`PROBE_B`、`OTHER_PROBE_A`：`options.env` 的键恰好是 `PROBE_A`、`PROBE_B`
- S3 [新] 同 S1，但 `allow` 是 `["*_proxy"]`，`process.env` 里有 `http_proxy`、`HTTPS_proxy`、`proxy_x`：`options.env` 的键恰好是 `http_proxy`、`HTTPS_proxy`
- S4 [新] 配置就是 `templateConfig()`（没有 `env` 这一段）；`process.env` 里有 `COLLIE_PROBE_X` 和一个名字以 `CLAUDE_CODE_` 开头的变量：`options.env` 的键里没有它们，有 `PATH`、`HOME`
- S5 [新] 同 S1，但 `allow` 是 `["PATH", "GITHUB_TOKEN", "GH_TOKEN"]`，`process.env` 里有 `GITHUB_TOKEN`、`GH_TOKEN`：`options.env` 的键里没有这两个
- S6 [新] 用 `parseConfig` 读一份配置，`[env]` 的 `allow` 里有不合法的项（`"A*B"`、`""`、`"1ABC"`、`"A-B"` 各试一次）：抛错，信息里有那一项
- S7 [新] 配置同 S1（`allow` 是 `["PATH", "HOME"]`），以角色 `reviewer` 跑一次、以角色 `tester` 跑一次：两次的 `options.env` 的键都恰好是 `PATH`、`HOME`
- K1 [保持] `process.env` 里有 `GITHUB_TOKEN`、`GH_TOKEN`、`PATH`：`options.env` 里没有前两个；`spawnClaudeCodeProcess` 钩子交给子进程的环境里也没有
- K2 [保持] 配置里没有 `env` 这一段时，除了环境变量，交给 SDK 的选项与现在相同（`tools`、`allowedTools`、`disallowedTools`、`settingSources`、`model`、`maxTurns`）
- K3 [保持] `PATH` 的值原样传下去，不拼接、不改写

## 本批次接口

- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`；替身 `query` 与 `scripted` 照 `test/runner-claude.test.ts` 开头；`options.env` 是替身收到的选项里的 `env`
- 配置：`src/schema/index.ts` 导出的 `CollieConfig`，`parseConfig`（`test/config.test.ts` 里有用法）；模板配置用 `test/support/template-config.ts` 的 `templateConfig()`；`env` 这一段现有类型上还没有，照 `AGENT-tester.md` 第 2 节的办法（不带标注的常量，经 `as unknown as CollieConfig` 传进去）
- `[env]` 的写法：`allow` 是字符串数组，每一项要么是完整的变量名，要么以 `*` 结尾（按前缀匹配），要么以 `*` 开头（按后缀匹配）；其余字符是字母、数字、下划线，第一个不是数字
- 缺省清单（配置里没有这一段时用它）：`PATH`、`HOME`、`TMPDIR`、`SHELL`、`LANG`、`TERM`、`LC_*`、`*_PROXY`、`*_proxy`、`NO_PROXY`、`IS_SANDBOX`、`SSH_AUTH_SOCK`、`ANTHROPIC_*`、`npm_config_*`
- 往 `process.env` 里放变量、跑完恢复，照 `test/runner-claude.test.ts` 的 `options.env does not contain GITHUB_TOKEN or GH_TOKEN`

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b61` | exit 0 |
| 模板里只有注释、没有真的 `[env]` 段 | `grep -q '^# \[env\]' templates/collie.toml && ! grep -q '^allow = ' templates/collie.toml` | exit 0 |

`test/acceptance/v046-b61/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`）；在模板里加成真的 `[env]` 键，或改动那段注释之外的行
- 把 `GITHUB_TOKEN`、`GH_TOKEN` 传给 agent；改 `spawnClaudeCodeProcess` 钩子里去掉这两个的做法
- 改动交给 SDK 的其他选项；只给某一个角色做；让 `PATH`、`HOME` 的值被改写或拼接
- 升 `SCHEMA_VERSION`；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；在 `process.env` 里留下测试放的变量

## 汇报要求

完成后写 `.collie/batches/v046-b61/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b61` 为提交信息单独提交并推送该文件。
