---
schema_version: 1
run_id: r-20261212102800
batch_id: v046-b77
base_sha: fcbb3615c6a0f34583acd7f9bebe5987829ec07e
created_at: 2026-12-12T10:28:01.710Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b77：eslint 对验收测试不查「多余的断言」（不带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.52。`eslint.config.js` 里加一段覆盖：`files` 是 `test/acceptance/**/*.test.ts`，`rules` 里 `@typescript-eslint/no-unnecessary-type-assertion` 设成 `'off'`；别的规则、别的段都不动。那一段上面写两行注释说明原因（实现之后断言变多余；验收测试受保护，测试 agent 不能回来改；SPEC 16.52）。它放在文件里对 `test/**/*.ts` 的那一段之后（后写的覆盖先写的）。
2. `test/invariants.test.ts` 加一条用例守着这段覆盖，标题是 `eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)`：对 `test/acceptance/v046-b68/new.test.ts` 这样的路径，这条规则算出来是关的；对 `test/git.test.ts`，这条规则是开的。实现办法由你定（ESLint 的 API，或者读 `eslint.config.js` 的文本）。把那一段覆盖删掉，或者把它的 `files` 改成别的，这条用例必须失败。
3. 不改别的文件，不改别的规则。R1 查过：`eslint.config.js` 里对 `test/**/*.ts` 已有一段只关两条规则（`no-magic-numbers`、`no-restricted-syntax`），照旧；`test/invariants.test.ts` 里提到 `eslint.config.js` 的用例只查它列在受保护清单里，不受影响；`test/backlog.test.ts`、`test/batch-authorisation.test.ts`、`test/evidence.test.ts` 里的 `eslint.config.js` 只是受保护路径的字面量，不读它的内容。已有断言一条都不改。

## 本批次可改的受保护路径

- eslint.config.js

只做条目要求的改动，并在「偏离或疑问」里列出改了什么。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这条覆盖在 | `grep -qF "test/acceptance/**/*.test.ts" eslint.config.js && grep -qF "no-unnecessary-type-assertion" eslint.config.js` | exit 0 |
| 新的一条用例在 | `grep -qF "eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)" test/invariants.test.ts` | exit 0 |

## 本批次额外禁止

- 关掉 `test/acceptance/` 以外任何文件的这条规则；关掉别的任何规则；删改已有的段
- 改动点名的 `eslint.config.js` 之外的受保护路径；改 `src/` 下任何文件；改 `vitest.config.ts`
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b77/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b77` 为提交信息单独提交并推送该文件。
