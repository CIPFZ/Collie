---
schema_version: 1
run_id: r-20261211074419
batch_id: v046-b52
base_sha: a2383edcb9b14031a1eba6c2a17a94584506c522
created_at: 2026-12-11T07:44:20.629Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b52：模板配置的模型改成 claude-opus-5-5

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 3.1 的配置块与 14.46。`templates/collie.toml`：`[agent.worker]`、`[agent.reviewer]`、`[agent.tester]` 三处 `model = "claude-opus-4-6"` 改成 `model = "claude-opus-5-5"`，别的一个字节都不动。
2. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/config.test.ts` 里代表 SPEC 3.1 的内联配置（文件开头那份 TOML 字面与第 100、109、151 行附近对应的对象）里三个角色的 `model` 跟着改成 `claude-opus-5-5`；`loads config without [agent.tester] section (tester is optional)` 里两条 `toBe('claude-opus-4-6')` 换成 `toBe('claude-opus-5-5')`。
   R1 查过：`test/evidence.test.ts`、`test/view.test.ts`、`test/schema.test.ts` 里的 `claude-opus-4-6` 是各自独立的夹具，与模板无关，不改。
   别的现有用例因为本批次的改动而失败时：只许做直接要求的最小改动，不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准的，才停下不改，写明是哪一条。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 模板三处都是新模型、没有旧模型 | `test "$(grep -c '^model = "claude-opus-5-5"$' templates/collie.toml)" = 3 && ! grep -qF "claude-opus-4-6" templates/collie.toml` | exit 0 |
| 钉着模板的用例跟着改了 | `! grep -qF "claude-opus-4-6" test/config.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；在模板里加注释或改三行 `model` 之外的任何行
- 改 `src/` 下任何文件；改 `test/config.test.ts` 之外的测试文件
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b52/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b52` 为提交信息单独提交并推送该文件。
