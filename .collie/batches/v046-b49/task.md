---
schema_version: 1
run_id: r-20261130051154
batch_id: v046-b49
base_sha: 2600d7e3a9dfd39831e00ef3773076012dd560a7
created_at: 2026-11-30T05:15:46.029Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b49：reviewer 能在自己的工作目录里写临时实验，结束后 R2 查主工作区（需求审查第 3 批，带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.32 的「reviewer 写临时实验」一段。`src/roles/reviewer.ts`：`runReviewer` 只拒绝 `MultiEdit`、`NotebookEdit`（`Write`、`Edit` 放行）；`buildReviewerPrompt` 「输出」一节那句「你没有写文件的工具。」在 reviewer 的工具含 `Write` 时换成 SPEC 16.32 写的那句（工具清单由调用方传进去，输入里加一个可选项就行），不含时与现在逐字节相同。
2. `src/run.ts`：reviewer 结束之后（不论结论能不能解析）查主工作区的 `git status --porcelain`。不干净：被跟踪的文件恢复到 HEAD、未跟踪的留着，用现有的上报函数上报（原因 `reviewer_touched_main_tree: <文件，用 , 连起来>`，说明文字前缀 `上报：reviewer 改动了主工作区 — `），BLOCK、退出码 20。
   做法照测试 agent 那一步现成的「动了主工作区」检查，**必须**抽成一个函数两处共用，不要抄一份。干净时与现在相同。
3. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/reviewer-isolation.test.ts` 的 `refuses to launch when the whitelist grants %s`：`it.each` 的清单去掉 `Write`、`Edit`（只剩 `MultiEdit`、`NotebookEdit`）。`src/roles/reviewer.ts` 里 `WRITE_TOOLS` 若改名或拆开，引用它的地方跟着改。
   R1 查过：本项目配置与模板里 reviewer 的工具都还没有写工具（R1 之后改），现有用例里 reviewer 的工具清单都不变。`test/invariants.test.ts` 里推送个数的上限不受影响（复用现有的上报函数）。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 配置里 reviewer 的 `allowed_tools` 是 `Read`、`Glob`、`Grep`、`Bash`、`Write`、`Edit`，调用 `runReviewer`（假运行器）：不抛错；假运行器被调用 1 次，拿到的 `allowedTools` 恰好是这六个、次序相同
- S2 [新] 沙箱的配置里 reviewer 的工具加上 `Write`、`Edit`（已提交）；假 worker 如实；假 reviewer 在判 PASS 之前往**主仓库**根写一个新文件 `stray.txt`；单批次跑一次：退出码 20；journal 里有 `escalated`，它的 `reason` 以 `reviewer_touched_main_tree` 开头并含 `stray.txt`
- S3 [新] 同 S2，但假 reviewer 改的是主仓库里一个已被跟踪的文件 `SPEC.md`（在末尾加一行）：退出码 20；运行结束后主仓库里 `SPEC.md` 的内容与运行之前相同
- S4 [新] 同 S2 的配置，假 reviewer 只在它自己的工作目录里写一个文件 `probe.txt`（`effect` 里拿到的 `cwd`），然后判 PASS：退出码 0；`run.finished` 的 `verdict` 是 `PASS`
- S5 [新] 同 S2 的配置，假 reviewer 判 PASS：假运行器第 2 次被调用（角色是 reviewer）时拿到的提示词里有「你可以在当前目录里写临时文件做实验」，没有「你没有写文件的工具」
- S6 [新] S2 那一次运行：主仓库里的 `stray.txt` 在运行结束后仍然存在（未跟踪的文件不删）
- K1 [保持] 配置里 reviewer 的 `allowed_tools` 含 `MultiEdit`，或者含 `NotebookEdit`：调用 `runReviewer` 两种都抛错，信息里有 `reviewer must not have write tools`，假运行器一次都没被调用
- K2 [保持] 沙箱默认配置（reviewer 没有写工具），假 worker 如实，假 reviewer 判 PASS：退出码 0；假运行器第 2 次被调用时拿到的提示词里有「你没有写文件的工具」

## 本批次接口

- `src/roles/reviewer.ts` 已有的导出 `runReviewer(runner, cfg, input, root, opts?)`、`buildReviewerPrompt(input)`；怎样造一份配置与合法的输入、怎样断言抛错，照 `test/reviewer-isolation.test.ts` 的 `describe('reviewer-isolation: no write capability', …)` 一组
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`（`root` 是主仓库根；`run(runner)` 是单批次；`read`、`write`、`commitAll`、`events()`）、`workerScene`、`honestClaims`；
  改沙箱配置里 reviewer 的工具：`box.read('.collie/collie.toml')`，把 `[agent.reviewer]` 一节的 `allowed_tools` 那一行换掉，`box.write` 写回并 `box.commitAll`
- 假 reviewer 要在判 PASS 之前做点事：照 `fooledReviewerScene` 写一个场景，在 `effect` 里写文件（主仓库用 `box.root`，自己的工作目录用 `effect` 拿到的 `cwd`），`result` 里回一份合法的 PASS 结论
- 假运行器 `FakeRunner` 的 `calls` 每项有 `role`、`prompt`、`allowedTools`

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b49` | exit 0 |

`test/acceptance/v046-b49/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`templates/collie.toml`、`AGENT-reviewer.md`、`CONSTRAINTS.md`、`ROLES.md`）；改动 `bash_deny` 的处理
- 放行 `MultiEdit`、`NotebookEdit`；让 reviewer 的工作目录变成主仓库；在 reviewer 之后重新取证或改变仲裁
- 改变测试 agent 那一步的行为（共用函数之后它的事件、文字、退出码都不变）
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b49/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b49` 为提交信息单独提交并推送该文件。
