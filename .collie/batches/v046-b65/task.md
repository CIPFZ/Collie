---
schema_version: 1
run_id: r-20261211232503
batch_id: v046-b65
base_sha: afa9bea5a1ea89a4ac3d475f69ddd26eba2670d9
created_at: 2026-12-11T23:31:24.472Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b65：R2 两处小修：测试 agent、reviewer 的 `tool.denied` 记进 journal；reviewer 被跳过时 `progress.md` 的标题照实写（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 3.6 里 `tool.denied` 那一行、16.29（`reviewer.skipped`）与 16.41。`src/run.ts`：测试 agent、reviewer 的事件回调里遇到 `tool.denied` 事件，也像 worker 的回调那样记进 journal（字段取法与 worker 的回调相同）；事件流文件照旧写。三个角色记的是同一种事件，字段不变。
2. 读 16.41。`src/progress.ts`（连同 `src/run.ts` 里调用它的地方）：这一次运行里 reviewer 没有被拉起（journal 里有 `reviewer.skipped`）而结论被降级时，标题写成 `<结论>（reviewer 未跑，规则 <N> 降级）`；reviewer 跑过的运行，标题一个字不变。
3. 不改别的文件。R1 查过：`test/progress.test.ts` 第 62 行附近断言的是 reviewer 跑过、被规则 6 降级的标题，不受影响；`test/invariants.test.ts` 只查 `src/run.ts` 里有 `tool.denied` 这个词；`test/show.test.ts` 那条用的是 worker 场景。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 沙箱的配置带测试 agent（照带情形的批次那样搭）；假测试 agent 在 `effect` 里经它拿到的 `onEvent` 发一条事件 `{ event: 'tool.denied', role: 'tester', tool: 'Bash', command: 'git commit -m x', pattern: 'p-tester' }`，然后照常交出三个文件，红检查通过；假 worker 如实，假 reviewer 判 PASS；单批次跑一次：退出码 0；journal 里有一条 `tool.denied`，`role` 是 `tester`、`tool` 是 `Bash`、`command` 是 `git commit -m x`、`pattern` 是 `p-tester`；它排在 `tester.started` 之后、`tester.finished` 之前
- S2 [新] 同样的批次，假测试 agent 不发事件；假 reviewer 在 `effect` 里经 `onEvent` 发一条 `{ event: 'tool.denied', role: 'reviewer', tool: 'Bash', command: 'git push origin main', pattern: 'p-reviewer' }`，然后判 PASS：journal 里有一条 `tool.denied`，`role` 是 `reviewer`、`command` 是 `git push origin main`、`pattern` 是 `p-reviewer`；它排在 `reviewer.started` 之后、`reviewer.finished` 之前
- S3 [新] S1、S2 两处都发生的一次运行：`formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行以 `tool.denied: command=git commit -m x` 开头、一行以 `tool.denied: command=git push origin main` 开头；`collie show` 的输出里 `tool.denied` 那一段列着这两条命令
- S4 [新] 不带情形的批次；假 worker 如实提交并推送，`claims` 里 `ci_passed` 是 `false`；沙箱的 CI 回 `failure`（规则 9 降成 FIX，reviewer 没被拉起，journal 里有 `reviewer.skipped`）：`docs/progress.md` 这一条的标题里有「reviewer 未跑」，没有「reviewer 原判」
- K1 [保持] 假 worker 在 `effect` 里经 `onEvent` 发一条 `{ event: 'tool.denied', role: 'worker', tool: 'Bash', command: 'git push', pattern: 'p-worker' }`：journal 里照旧有这条 `tool.denied`，`collie show` 的输出里列着它
- K2 [保持] 没有角色发 `tool.denied` 的运行：journal 里没有 `tool.denied`，`formatWhy` 的文字里没有以 `tool.denied:` 开头的行
- K3 [保持] reviewer 跑过、结论被规则 6 降级的运行：`docs/progress.md` 这一条的标题与现在相同，是「FIX（reviewer 原判 PASS，规则 6 降级）」

## 本批次接口

- `src/run.ts`：worker 的事件回调（现在只有它把 `tool.denied` 记进 journal）；测试 agent 那一步的回调经 `src/acceptance.ts` 的 `onTesterEvent` 传进去；reviewer 的回调在调用 `runReviewer` 的地方
- 假运行器的场景在 `effect` 里经 `FakeSceneContext` 的 `opts.onEvent` 发事件，照 `test/show.test.ts` 的 `tool.denied event from runner reaches the journal and collie show lists it`；带情形的沙箱怎样搭（配置里加测试 agent、测试 agent 的假场景）照 `test/acceptance/v046-b21`、`test/acceptance/v046-b36`；CI 回 `failure` 的假 fetch 照 `test/rule9-same-head.test.ts`
- `docs/progress.md` 的标题由 `src/progress.ts` 写；`formatWhy`、`loadRuns`、`projectWhy` 是 `src/view.ts` 的导出
- journal 的先后：单批次运行只有一个运行目录，`Sandbox` 的 `events()` 的先后就是文件里的先后

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b65` | exit 0 |

`test/acceptance/v046-b65/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改动 `src/run.ts`、`src/progress.ts` 之外的 `src/` 文件
- 改变 `tool.denied` 事件的字段、仲裁规则、放行判定；让事件流文件少写或多写东西
- 改变 reviewer 跑过的运行在 `progress.md` 里的任何一行
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b65/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b65` 为提交信息单独提交并推送该文件。
