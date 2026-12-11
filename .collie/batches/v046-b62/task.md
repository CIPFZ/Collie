---
schema_version: 1
run_id: r-20261211204225
batch_id: v046-b62
base_sha: 4ac3c659116278f2488ee14f39e44dd971377235
created_at: 2026-12-11T20:45:15.059Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b62：模板里 reviewer 的缺省工具加上 `Write`、`Edit`（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 3.1 的配置块、14.49 与 16.39。`templates/collie.toml` 的 `[agent.reviewer]`：`allowed_tools` 改成 `["Read", "Glob", "Grep", "Bash", "Write", "Edit"]`；那一段上面的那行注释改成说现状（reviewer 只在用完即删的临时工作目录里写临时实验，不进仓库；`MultiEdit`、`NotebookEdit` 由运行器拿掉；SPEC 16.24、11.2）；`permission_mode` 那一行末尾注释里的「白名单仍无 Write/Edit」去掉。模板里别的行一个字节都不动。
2. 点名允许改写的旧用例，在「偏离或疑问」里逐条列出原断言与现断言：
   - `test/config.test.ts`：文件开头内联 TOML 里 `[agent.reviewer]` 的 `allowed_tools`；`has the reviewer agent of SPEC 3.1, without Write/Edit` 改名说清现在的样子（比如 `has the reviewer agent of SPEC 3.1, with Write/Edit for scratch experiments`），期望对象里的 `allowed_tools` 跟着改。
   - `test/cli.test.ts` 的 `exit 1 when init tools do not match reviewer whitelist`：多出来的工具从 `Write` 换成白名单里没有的一个（比如 `WebFetch`），`extra: …` 那条断言跟着改。
   - `test/queue-audit.test.ts` 的 `REVIEWER_INIT_EVENT`：`tools` 改成模板里 reviewer 的六个工具（它上面的注释写着必须与模板的白名单一致）。
   - `test/reviewer-isolation.test.ts` 的 `runs with the configured reviewer whitelist, which has no write tools`：改名（比如 `runs with the configured reviewer whitelist`），期望的清单改成模板里的六个。
   R1 查过：以 `['Read', 'Glob', 'Grep', 'Bash']` 出现的其他地方（`test/schema.test.ts` 的夹具、`test/runner-claude.test.ts` 第 142 行附近传给运行器的 `allowedTools`）不读模板，不受影响；`test/queue-audit.test.ts` 另外两条审计不符的用例多出来的工具是 `Exec`，照旧不符；
   `test/acceptance/` 下没有用例断言模板里 reviewer 的工具清单，也没有用例断言提示词里「你没有写文件的工具」这一句。别的现有用例因为本批次的改动而失败时：只许做直接要求的最小改动，不许删断言、不许把断言改松，照上面逐条列出；拿不准的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 模板配置（`templateConfig()`）里 reviewer 的 `allowed_tools` 恰好是 `["Read", "Glob", "Grep", "Bash", "Write", "Edit"]`（次序相同）
- S2 [新] 用模板配置调用 `runReviewer`（假运行器）：不抛错；假运行器拿到的 `allowedTools` 恰好是上面那六个；拿到的提示词里有「你可以在当前目录里写临时文件做实验」，没有「你没有写文件的工具」
- S3 [新] 以角色 `reviewer`、`allowedTools` 取模板里 reviewer 的工具跑一次 `ClaudeRunner`：替身 `query` 收到的 `options.tools` 与 `options.allowedTools` 都恰好是那六个；`options.disallowedTools` 恰好是 `['MultiEdit', 'NotebookEdit']`
- K1 [保持] `runReviewer` 对含 `MultiEdit`、含 `NotebookEdit` 的白名单都抛错，假运行器一次都没被调用
- K2 [保持] 模板里 worker、tester 的 `allowed_tools` 不变，都是 `["Read", "Write", "Edit", "Glob", "Grep", "Bash"]`
- K3 [保持] 模板里三个角色的 `model` 都是 `claude-opus-5-5`，整个模板里没有 `claude-opus-4-6`

## 本批次接口

- `src/roles/reviewer.ts` 导出的 `runReviewer(runner, cfg, input, root, opts?)`；怎样造一份合法的输入、怎样断言抛错，照 `test/reviewer-isolation.test.ts` 的 `describe('reviewer-isolation: no write capability', …)` 一组（那里的 `config` 就是模板配置，`root` 里放着 `AGENT-reviewer.md`）
- `src/runner/claude.ts` 的 `ClaudeRunner` 与替身 `query`，照 `test/runner-claude.test.ts` 的 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 一组
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`，它读的就是 `templates/collie.toml`；模板原文用 `readFileSync(join(import.meta.dirname, '..', 'templates', 'collie.toml'))` 读

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b62` | exit 0 |
| 模板里 reviewer 的工具是那六个 | `test "$(grep -c '^allowed_tools = \["Read", "Glob", "Grep", "Bash", "Write", "Edit"\]$' templates/collie.toml)" = 1 && ! grep -qF "物理上无法改代码" templates/collie.toml` | exit 0 |

`test/acceptance/v046-b62/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`）；在模板里改 `[agent.reviewer]` 那三行之外的任何行
- 改 `src/` 下任何文件；改点名的四个测试文件之外的测试文件
- 放行 `MultiEdit`、`NotebookEdit`；改 `disallowedTools`
- 为了让测试过而删除或跳过任何测试；改写点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b62/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b62` 为提交信息单独提交并推送该文件。
