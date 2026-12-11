---
schema_version: 1
run_id: r-20261211230457
batch_id: v046-b64
base_sha: e91748154eccb4a32fcfa73c1a19e914e48ef320
created_at: 2026-12-11T23:05:01.632Z
attempt: 2
interrupted_at: r-20261211224220 blocked run.finished@2026-12-11T23:04:57.146Z
issued_by: collie
---

# 批次 v046-b64：测试补硬（四）：队列 6 条结束路上补记攒下的 `queue.paused`（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（1 个）

1. 读 SPEC 16.36 与 16.40。新建 `test/queue-deferred-pause.test.ts`，`describe` 的标题是 `queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)`。先让一批以「只带 `test_gaps`」PASS（搭法照 `test/acceptance/v046-b59/new.test.ts`），再分别走 6 条结束的路，每条一条用例：
   - 审计不符：后面一批的 reviewer 用过的工具比白名单多一个（照 `test/queue-audit.test.ts`）。
   - 放行判定的别的理由：后面一批 PASS 而 `gaps` 非空（照 `test/acceptance/v046-b48/keep.test.ts` 的 K4）。
   - 规则 9 连续两批：前后两批都有过规则 9 的降级、后来都 PASS，前一批 PASS 时只带 `test_gaps`（照 `test/scenario-l.test.ts` 里 `rule9_twice` 的两条用例）。
   - `rule9_same_head`：后面一批在同一个提交上两次被规则 9 降级（照 `test/rule9-same-head.test.ts`）。
   - `evidence_unavailable`：照 `test/blocked-cleanup.test.ts` 的 `evidence_unavailable stops queue → no cleanup`。
   - `fix_max`：后面一批的 FIX 次数用完（照 `test/queue-limit.test.ts` 的 `--max 1, FIX exceeds fix_max`）。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/queue-deferred-pause.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)" test/queue-deferred-pause.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；新建的这一份之外的测试文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b64/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b64` 为提交信息单独提交并推送该文件。

## 上一轮中断

中断信息：`r-20261211224220 blocked run.finished@2026-12-11T23:04:57.146Z`
上一轮结论：规则 1：verdict unparseable: reviewer returned no final text

上一轮的提交仍在审核范围内，按上面的结论只补缺口。
