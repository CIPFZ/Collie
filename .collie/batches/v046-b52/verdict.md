读完了 diff、`task.md`、`test/config.test.ts` 的改动上下文，以及另外三处 `claude-opus-4-6` 的来源。

# 批次 v046-b52 审核

## 读了什么
- 本批次 diff：`git diff a2383ed..331d2f5 -- . ':(exclude).collie/batches'`（`--numstat`：`templates/collie.toml` 3/3、`test/config.test.ts` 8/8；`git diff --name-only` 另外只有信封 `.collie/batches/v046-b52/task.md`）。
- 提交日志：`331d2f5 config: template model claude-opus-5-5 ...`，一个提交，没碰 `test/acceptance/`、`scripts/mutation.ts`、`test/invariants.test.ts`、`package.json`。
- 读了 `templates/collie.toml` 全文（`cat -A` 看行尾）、`test/config.test.ts` 第 1–40、90–160、240–272 行、`test/support/template-config.ts`。
- 读了 `test/evidence.test.ts:320-345`、`test/schema.test.ts:25-45`、`test/view.test.ts:65-80`，确认那三处 `claude-opus-4-6` 是各自独立的夹具（不读模板）。
- SPEC：3.1 配置块（第 108–130 行）、14.46（第 2603–2625 行）。
- 没读 `report.md`，也没读 `.collie/batches/` 下任何别的文件。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| worker 的 `model` 改成 `claude-opus-5-5` | task 条目 1；SPEC 3.1:116 | `templates/collie.toml:12`：`model = "claude-opus-5-5"` | ✅ |
| reviewer 的 `model` 改成 `claude-opus-5-5` | 条目 1；SPEC 3.1:122 | `templates/collie.toml:19`：`model = "claude-opus-5-5"` | ✅ |
| tester 的 `model` 改成 `claude-opus-5-5` | 条目 1；SPEC 14.46（模板由 v046-b52 改） | `templates/collie.toml:27`：`model = "claude-opus-5-5"` | ✅ |
| 模板别的字节不动 | 条目 1 | `git diff --numstat` 为 `3	3`；diff 只有三行 `-model`/`+model`，其余全是上下文行；`cat -A` 显示三行行尾仍为单个 `<EOL>`，注释、`bash_deny`、`max_turns` 原样；无 mode 变化 | ✅ |
| `test/config.test.ts` 开头的内联 TOML 里三个角色跟着改 | 条目 2 | `test/config.test.ts:19,25,32`：`model = "claude-opus-5-5"` | ✅ |
| 第 100、109、151 行附近三个 `toEqual` 对象的 `model` 跟着改 | 条目 2 | `test/config.test.ts:100`（worker）、`:109`（reviewer）、`:151`（tester）均为 `model: 'claude-opus-5-5'`；同对象的 `allowed_tools`/`max_turns`/`bash_deny` 逐字未变 | ✅ |
| `loads config without [agent.tester] section (tester is optional)` 的两条 `toBe` 换成新模型 | 条目 2 | `test/config.test.ts:259-260`：`toBe('claude-opus-5-5')` ×2；同用例 `:257` 的 `expect(parsed.agent.tester).toBeUndefined()` 原样保留 | ✅ |
| 不动 `evidence.test.ts`/`view.test.ts`/`schema.test.ts` 的旧模型 | 条目 2（R1 已查） | 三文件不在 `--name-only` 里；`test/evidence.test.ts:331,335`、`test/schema.test.ts:33,38`、`test/view.test.ts:74` 仍是 `claude-opus-4-6`，且都不读模板（`test/support/template-config.ts` 之外无读取） | ✅ |
| 额外禁止：受保护路径（含 `.collie/collie.toml`、`SPEC.md`） | 额外禁止 | R2 实测受保护文件改动 0 行；`--name-only` 无 `SPEC.md`、无 `.collie/collie.toml` | ✅ |
| 额外禁止：改 `src/` | 额外禁止 | `--name-only` 无 `src/` 下文件 | ✅ |
| 额外禁止：改 `test/config.test.ts` 之外的测试文件 | 额外禁止 | `--name-only` 里测试只有 `test/config.test.ts` | ✅ |
| 额外禁止：删或跳过测试、改写点名之外的断言 | 额外禁止 | diff 无删除的用例、无 `it.skip`/`describe.skip`；断言改动只有上述 5 处 `model` 值（3 处 `toEqual` 字段 + 2 处 `toBe`），全部是条目 2 点名的 | ✅ |
| 额外禁止：新增依赖 | 额外禁止 | `package.json`、`package-lock.json` 不在 `--name-only`；R2 记依赖变化 0 项 | ✅ |
| 范围：diff 只落在条目之内 | 手册 §2 | 改动集 = `templates/collie.toml` + `test/config.test.ts` + 信封 `task.md`，无顺手重构、无改名、无别的文件 | ✅ |
| 变异检查清单 | 手册 §2 | `scripts/mutation.ts` 不在 diff 里，清单无改动，无需逐项核对 | 无改动 |
| **不变量数值变化** | 手册 §2 | `test/invariants.test.ts` 不在改动范围内，无 | 无 |
| **被改写或删去的断言** | 手册 §2 | 共 5 处，全是 `model` 字面量：`test/config.test.ts:100`（`toEqual` 的 `model: 'claude-opus-4-6'` → `'claude-opus-5-5'`）、`:109` 同、`:151` 同、`:259`（`toBe('claude-opus-4-6')` → `'claude-opus-5-5'`）、`:260` 同。没有删断言、没有改松；这 5 处正是条目 2 点名允许的，SPEC 3.1/14.46 里这些值本来就该是新模型，原要求仍然有效 | 均为点名允许 |

## 情形与验收测试
`task.md` 没有「本批次情形」一节，本节不适用。worker 也没有新增用例。

补一句守不守得住的判断（不因此判 FIX，`test_gaps` 为空）：模板被 `test/config.test.ts` 的三个 `toEqual` 钉着，它们经 `test/support/template-config.ts` 真读 `templates/collie.toml`（`readFileSync(TEMPLATE_PATH)`），所以把模板改回 `claude-opus-4-6` 会让「has the worker agent of SPEC 3.1」等三条直接失败——行为确实被守住，不是只靠那条 grep 验收命令。

## 结论与理由
PASS。两个条目逐条核对都做到了：模板恰好三行 `model` 改成 `claude-opus-5-5`，其余字节未动；`test/config.test.ts` 只改了条目 2 点名的内联 TOML、三个 `toEqual` 的 `model` 字段和 tester 可选用例里的两条 `toBe`，没有删断言、没有改松、没有跳测试。额外禁止一条没犯，范围干净，`src/`、其他测试文件、受保护路径、依赖都没碰。R2 的实测证据（lint、typecheck、1666 测试、变异 48/0、推送、CI）与上述核对一致。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b52",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "模板三处 model 改为 claude-opus-5-5 且无其他字节改动；test/config.test.ts 只改了条目 2 点名的内联 TOML、三个 toEqual 的 model 字段与 tester 可选用例的两条 toBe，无删除、无改松；范围、受保护路径、依赖均未越界。"
}
```
