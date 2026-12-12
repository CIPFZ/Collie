---
schema_version: 1
run_id: r-20261212025637
batch_id: v046-b69
base_sha: 2f8d198a5cece7c96c3d942551b2f8cdc41545f7
created_at: 2026-12-12T03:00:46.373Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b69：缺省清单里 `ANTHROPIC_*` 收成三个名字；两头都带 `*` 的项拒掉；守住整份清单（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 3.1 里 `[env]` 那一段与 16.45。`src/runner/claude.ts` 的缺省清单（`DEFAULT_ENV_ALLOW`）：`ANTHROPIC_*` 换成 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`，再加上 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`（SPEC 14.53：少了它 agent 的提示缓存不起作用），共 17 项；清单上面那段说明跟着改。`templates/collie.toml` 里 `[env]` 那段注释中的缺省清单跟着改（仍然是注释，不加成真的键）。
2. 读 16.38、16.45。`src/schema/index.ts`：`allow` 的项两头都带 `*` 的不合法——只许完整的名字、以 `*` 结尾、以 `*` 开头三种；报错时指出是哪一项。
3. 不改别的文件，不改 `.collie/collie.toml`。R1 查过：`test/acceptance/v046-b61/` 里没有一条用例往 `process.env` 放 `ANTHROPIC_` 开头的变量，也没有一条断言缺省清单的内容；`test/config.test.ts` 没有断言缺省清单。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 配置就是 `templateConfig()`（没有 `env` 这一段）；跑之前往 `process.env` 里放进 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`ANTHROPIC_DEFAULT_OPUS_MODEL`、`ANTHROPIC_SMALL_FAST_MODEL`、`ANTHROPIC_CUSTOM_HEADERS`（跑完恢复原样）；以角色 `worker` 跑一次：替身 `query` 收到的 `options.env` 里有前三个，没有后三个
- S2 [新] 用 `parseConfig` 读一份 `[env]` 的 `allow` 是 `["*A*"]` 的配置：抛错，信息里有 `*A*`
- K1 [保持] 配置就是 `templateConfig()`；往 `process.env` 里给缺省清单的每一项各放一个变量——`PATH`、`HOME`、`TMPDIR`、`SHELL`、`LANG`、`TERM` 用它们本来的值，另放 `LC_ALL`、`HTTP_PROXY`、`http_proxy`、`NO_PROXY`、`IS_SANDBOX`、`SSH_AUTH_SOCK`、`ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`npm_config_REGISTRY`、`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`（跑完恢复原样）——再放几个清单之外的：`npm_lifecycle_event`、`npm_package_name`、`NODE`、`INIT_CWD`，和一个名字以 `CLAUDE_CODE_` 开头、又不是 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 的变量；以角色 `worker` 跑一次：`options.env` 里前一组每一个都在，后一组一个都不在。把缺省清单的任何一项拿掉，这条用例必须失败
- K2 [保持] 用 `parseConfig` 读一份 `[env]` 的 `allow` 是 `[]` 的配置：抛错
- K3 [保持] 配置里写了 `env` 时照配置来：`allow` 是 `["ANTHROPIC_*"]` 时，`ANTHROPIC_DEFAULT_OPUS_MODEL` 传下去
- K4 [保持] 三个角色各跑一次：交给 SDK 的选项的键恰好是现有代码给的那些（照 `src/runner/claude.ts` 里现在的 `queryOptions` 列：`settingSources`、`model`、`maxTurns`、`systemPrompt`、`tools`、`allowedTools`、`cwd`、`abortController`、`permissionMode`、`allowDangerouslySkipPermissions`、`env`、`spawnClaudeCodeProcess`；测试 agent 和 reviewer 另有 `hooks`，reviewer 另有 `disallowedTools`；次序不限）。这一批不给选项加键，也不去掉键
- K5 [保持] `process.env` 里有 `GITHUB_TOKEN`、`GH_TOKEN`：`options.env` 里没有它们

## 本批次接口

- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`、`DEFAULT_ENV_ALLOW`（缺省清单）和判断一项配不配得上一个变量名的内部函数；替身 `query` 与 `scripted` 照 `test/runner-claude.test.ts` 开头；`options.env` 是替身收到的选项里的 `env`
- 配置：`src/schema/index.ts` 导出的 `CollieConfig`、`parseConfig`、`ENV_ALLOW_ITEM_PATTERN`（`allow` 每一项的写法）；模板配置用 `test/support/template-config.ts` 的 `templateConfig()`；往 `process.env` 里放变量、跑完恢复，照 `test/runner-claude.test.ts` 的 `options.env does not contain GITHUB_TOKEN or GH_TOKEN`
- 写法与缺省清单见 SPEC 3.1 的 `[env]` 一段（收成之后是 17 项）与 16.38、16.45

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b69` | exit 0 |

`test/acceptance/v046-b69/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；改动 `src/runner/claude.ts`、`src/schema/index.ts` 之外的 `src/` 文件；在模板里加成真的键
- 改动缺省清单里其余 13 项；把 `GITHUB_TOKEN`、`GH_TOKEN` 传给 agent；改 `spawnClaudeCodeProcess` 钩子里去掉这两个的做法
- 改动交给 SDK 的其他选项；只给某一个角色做；只给某一个项目做（缺省清单写在代码里，别的项目也要用）
- 让 `PATH`、`HOME` 的值被改写或拼接；升 `SCHEMA_VERSION`；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；在 `process.env` 里留下测试放的变量

## 汇报要求

完成后写 `.collie/batches/v046-b69/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b69` 为提交信息单独提交并推送该文件。
