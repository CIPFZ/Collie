---
schema_version: 1
run_id: r-20261214121007
batch_id: v046-b80
base_sha: 237412338b380c51ee568c94dc0afbf8639acf18
created_at: 2026-12-14T12:12:37.006Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b80：批次授权的范围加上别的批次的旧验收测试文件（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 16.21、16.56。`src/backlog.ts`：`isAllowablePath` 多认一类——`test/acceptance/<批次>/new.test.ts` 和 `test/acceptance/<批次>/keep.test.ts`，`<批次>` 由字母、数字、连字符组成；已有的三类不变；带 `..`、以 `/` 开头、带 `*` 或 `?` 的照旧一律先拒掉。
   `validateAllowedProtected` 对每一项先查它是不是本批次自己的验收测试文件（`<批次>` 等于这个批次的 id）：是就抛 `BacklogError`，信息里有那个路径和 `a batch cannot authorise its own acceptance tests`；不是，再照 `isAllowablePath` 查，不行照旧抛 `BacklogError`，信息里有那个路径，并且仍然含 `only .github, paths under .github/, eslint.config.js, vitest.config.ts`（这一段之后可以补上新的一类）。报错里 source、行号、批次号的做法不变。
2. 不改别的文件。`collectEvidence` 不用改：点名的路径本来就从受保护行数里扣掉（16.21），换成验收测试的文件也一样。
   R1 查过：`test/backlog.test.ts` 里被拒的那几个路径（`SPEC.md`、`docs/backlog.md`、`test/acceptance/x.test.ts`、`.collie/collie.toml`、`../x`、`/etc/x`、`.github/*`）新做法下照旧被拒；`test/acceptance/v046-b34/`、`test/batch-authorisation.test.ts`、`test/task-envelope.test.ts` 里没有断言写死了报错信息的后半段——R1 把这个改动打进副本跑过，全量 1909 条全过。已有断言一条都不改。

## 本批次情形

- S1 [新] 一个批次（id 是 `v99-b01`）的「可改的受保护路径」写着两项：`test/acceptance/v046-b69/keep.test.ts`、`eslint.config.js`：`parseBacklog` 读得出来，这一批的 `allowed_protected` 恰好是这两项，次序照写的。换成只写 `test/acceptance/v046-b69/new.test.ts`：同样读得出来，`allowed_protected` 恰好是它
- S2 [新] 批次的 id 是 `v99-b01`，它的「可改的受保护路径」写着 `test/acceptance/v99-b01/keep.test.ts`（试一次）或 `test/acceptance/v99-b01/new.test.ts`（再试一次）：`parseBacklog` 抛 `BacklogError`，信息里有这个路径，也有 `a batch cannot authorise its own acceptance tests`
- K1 [保持] 「可改的受保护路径」写着 `.github`、`.github/workflows/ci.yml`、`eslint.config.js`、`vitest.config.ts`：这一批的 `allowed_protected` 恰好是这四项，次序照写的
- K2 [保持] 「可改的受保护路径」写着下面这些，各试一次：`parseBacklog` 抛 `BacklogError`，信息里有那一项——`SPEC.md`；`test/acceptance`；`test/acceptance/v046-b69`；`test/acceptance/v046-b69/MAP.md`；`test/acceptance/v046-b69/other.test.ts`；`test/acceptance/x.test.ts`；`test/acceptance/../v046-b69/keep.test.ts`
- K3 [保持] 一个小仓库的基准提交里有 `test/acceptance/v046-b69/keep.test.ts`（三行）和 `SPEC.md`，之后的一个提交只给前者加了一行：`collectEvidence` 的输入里 `allowedProtected` 是这个文件时，返回值里 `evidence.spec_diff_lines` 是 0，返回值顶层的 `authorizedDiffLines` 是 1
- K4 [保持] 同 K3，但那一个提交还给 `SPEC.md` 加了一行：`evidence.spec_diff_lines` 是 1，顶层的 `authorizedDiffLines` 是 1

## 本批次接口

- `src/backlog.ts` 导出的 `parseBacklog`、`BacklogError`；带「可改的受保护路径」那一小节的最小 backlog，照 `test/backlog.test.ts` 里 `backlogAllowedProtected` 的写法（`test/acceptance/v046-b34/new.test.ts` 里也有一份）
- 可以点名的旧验收测试文件只有两种写法：`test/acceptance/<批次>/new.test.ts`、`test/acceptance/<批次>/keep.test.ts`；`<批次>` 是由字母、数字、连字符组成的批次的 id，不是本批次的 id
- `src/evidence.ts` 导出的 `collectEvidence`，输入里可以带 `allowedProtected: string[]`；小仓库、git 身份、配置、`fetch` 替身和调用照 `test/evidence.test.ts` 的 `collect`（`templateConfig()` 的配置、回空 CI 列表的 `fetch`）。`evidence` 在返回值里叫 `evidence`，`authorizedDiffLines` 在返回值的顶层

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b80` | exit 0 |

`test/acceptance/v046-b80/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`、`test/acceptance/` 下已有的文件）
- 放宽别的路径：`test/acceptance` 或它下面某一批的目录、`MAP.md`、`new.test.ts` 和 `keep.test.ts` 之外的文件名、带 `..` 的写法
- 允许批次点名自己那一批的验收测试；把 `only .github, paths under .github/, eslint.config.js, vitest.config.ts` 这一段拿掉或改写
- 升 `SCHEMA_VERSION`；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里访问网络；把生成的文件留在仓库里、系统临时目录里

## 汇报要求

完成后写 `.collie/batches/v046-b80/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b80` 为提交信息单独提交并推送该文件。
