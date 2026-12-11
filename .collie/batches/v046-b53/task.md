---
schema_version: 1
run_id: r-20261211102059
batch_id: v046-b53
base_sha: e77e5025173861b4ea487362b5ef54b05e7bfb2e
created_at: 2026-12-11T10:25:45.042Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b53：R2 把 worker 写的 `head_sha` 展开成 40 位再往下传（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 3.5 里「R2 取证前先把 report 的 `head_sha` 与 `commits[]` 用 `git rev-parse` 展开成 40 位」那一段、13.23 与 16.34。`src/run.ts`：三步校验都通过之后，`head_sha` 一律用 `git rev-parse` 展开成的 40 位（第三步已经算出来的那一个），往下传的每一处都换成它：建 reviewer 工作目录用的、交给 `collectEvidence` 的 `headSha`、`ci.wait_timeout` 与 `ci.resolved` 的 `head_sha`、`reviewer.started` 的 `head_sha`、交给 reviewer 的输入里的 `head_sha`。三步校验本身、各条报错文字不变。
2. 不改别的文件。R1 查过：`claims.commits[]` 现在只逐个核对能不能解析，之后没有哪里拿它的字符串做比较，不动；现有用例里经过 R2 的运行，假 worker 写的 `head_sha` 都是 40 位；`test/reviewer.test.ts` 与 v046-b46、b47 的验收测试是把短 sha 直接喂给 `buildReviewerPrompt`，那一个函数不动。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 沙箱默认配置；假 worker 如实提交并推送，但汇报里 `head_sha` 与 `claims.commits` 写的是它那个代码提交的前 7 位；假 reviewer 判 PASS；单批次跑一次：退出码 0；journal 里 `ci.resolved`、`reviewer.started` 两条事件的 `head_sha` 都等于那个提交的 40 位 sha
- S2 [新] S1 那一次运行：`formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行恰好是 `head_sha: <那个提交的 40 位 sha>`
- S3 [新] S1 那一次运行：假运行器第 2 次被调用（角色是 reviewer）时拿到的提示词里，取证范围是 `<base_sha 的 40 位>..<那个提交的 40 位>`，后面的两条命令是 `git log <这个范围> -- . ':(exclude).collie/batches'` 与 `git diff <这个范围> -- . ':(exclude).collie/batches'`
- S4 [新] 队列模式（`run --continue`），沙箱的 CI 每次都回 `failure`，backlog 里只有一个 `pending` 的批次；第 1 次运行假 worker 如实提交并推送，汇报 `head_sha` 写前 7 位，假 reviewer 判 PASS：规则 9 判 FIX 并自动重跑；重跑的任务书（attempt 2 的 `task.md`）里规则 9 那一节有一行 `- head_sha：<那个提交的 40 位 sha>`
- S5 [新] 同 S4 的队列；第 1 次运行汇报 `head_sha` 写 40 位；第 2 次运行假 worker 没有新提交，汇报写前 7 位，假 reviewer 仍判 PASS：队列只跑了 2 次运行就停下——队列 journal 里有 `escalated`，`reason` 是 `rule9_same_head`，`head_sha` 是那个提交的 40 位 sha；退出码 20；backlog 里这个批次的状态是 `blocked`
- S6 [新] 同 S5，但第 1 次运行写前 7 位、第 2 次运行写 40 位：结果与 S5 相同
- K1 [保持] 同 S1，但汇报里 `head_sha` 写的就是 40 位：`ci.resolved`、`reviewer.started` 的 `head_sha`、`why` 文字里的 `head_sha:` 行、reviewer 提示词里的取证范围，都是那个 40 位 sha
- K2 [保持] 同 S1（短 sha）：沙箱的假 CI 收到的查询地址里，`head_sha` 参数是那个提交的 40 位 sha
- K3 [保持] 汇报里 `head_sha` 是一个不存在的 40 位 sha：journal 里有 `claim.mismatch`（`field` 是 `head_sha`、`actual` 是 `unresolvable`），结论 FIX、退出码 10，没有 `reviewer.started`，没有 `escalated`
- K4 [保持] 汇报里 `head_sha` 能解析、但不是 `base_sha` 的后代：上报——journal 里有 `escalated`，`reason` 里有 `is not a descendant of base_sha`；退出码 20

## 本批次接口

- `src/run.ts`：三步校验（SPEC 13.17、13.21）之后到拉起 reviewer 的那一段；`revParse`（`src/git.ts`）
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`honestClaims`、`fooledReviewerScene`；`workerScene` 写的 `head_sha` 是 40 位，要短 sha 就照它另写一个场景（自己写汇报的写法照 `test/report-sha.test.ts` 开头那条用例）
- `FakeRunner` 的 `calls` 每项有 `role`、`prompt`；`loadRuns`、`projectWhy`、`formatWhy` 是 `src/view.ts` 的导出（用法照 `test/acceptance/v046-b50/keep.test.ts`）；假 CI 收到的地址可以用 `Sandbox` 的 `cli(…, extra)` 里注入的 `fetch` 记下来
- 队列模式照 `test/rule9-same-head.test.ts`：单批次、`pending` 的 backlog，每次都回 `failure` 的假 CI，判 PASS 的假 reviewer，第一次提交并推送的 worker 场景与重跑时不提交的 worker 场景（那一份写的是 40 位，这里的场景要把汇报里的 `head_sha` 换成前 7 位）
- K3、K4 的现成写法在 `test/report-sha.test.ts`

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b53` | exit 0 |

`test/acceptance/v046-b53/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改动 `src/run.ts` 之外的 `src/` 文件
- 改变三步校验与它们的报错文字、仲裁规则、重跑任务书里规则 9 那一节之外的任何内容；`rule9_same_head` 仍然是拿两次运行 `ci.resolved` 的 `head_sha` 作比较，不许改成别的判法
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b53/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b53` 为提交信息单独提交并推送该文件。
