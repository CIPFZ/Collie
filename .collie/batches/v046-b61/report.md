# 批次 v046-b61 汇报

## 做了什么

1. **配置加可选 `[env]`（SPEC 3.1 / 16.38）**，`src/schema/index.ts`：
   - 新增 `ENV_ALLOW_ITEM_PATTERN = /^(\*?[A-Za-z_][A-Za-z0-9_]*\*?)$/`、`EnvAllowItemSchema`（逐项 `superRefine`，不合法时把那一项原文写进 message）、`EnvConfigSchema`（`strictObject`，只有 `allow`，`z.array(...).nonempty()`）与 `EnvConfig` 类型。
   - `CollieConfigSchema` 末尾加可选 `env: EnvConfigSchema.optional()`。`SCHEMA_VERSION` 未升（新增可选字段，铁律 14）。
   - 报错形状：zod 的 issue path 是 `env.allow.<下标>`，`ConfigError` 会把它渲染成 `env.allow.N`；message 里带该项原文，空串也至少能从路径定位（空串时 message 以 `[]` 结尾）。
2. **运行器按清单筛选环境变量（SPEC 16.38）**，`src/runner/claude.ts`：
   - 新增导出常量 `DEFAULT_ENV_ALLOW`（14 项，与 SPEC 16.38 逐字一致，注释注明本批次与来源小节）与内部函数 `matchesEnvAllow(entry, name)`：`*` 在尾按前缀、`*` 在头按后缀、否则整名相等，大小写敏感。
   - `run()` 里原先「除了两个 token 全都传」的 `sanitizedEnv` 改为：遍历 `process.env`，值非 `undefined`、名字不在 `STRIPPED_ENV_KEYS`（`GITHUB_TOKEN`、`GH_TOKEN`）、且被 `this.config.env?.allow ?? DEFAULT_ENV_ALLOW` 中任一项匹配，才放进去，值原样赋值不做拼接或改写。三个角色走同一段代码，没有按角色分支。
   - `spawnClaudeCodeProcess` 钩子里去掉两个 token 的那段逻辑原样保留（钩子里那道剥离仍然独立生效）。
   - `options.env` 的注释补上 16.38。
3. **模板**，`templates/collie.toml`：在 `[ci]` 之前加了一段全注释的说明（`# [env]` 与 `# allow = [...]` 都被注释），写明用途、缺省 14 项、别的模型网关的变量在此加、`GITHUB_TOKEN`/`GH_TOKEN` 一律不传。没有加成真的键，也没有动 `[ci]` 段的任何行。
4. 没有改任何已有测试、没有改 `.collie/collie.toml`、没有新增依赖。

## 测试结果

- `npm run lint` → exit 0（eslint 与 prettier --check 都通过）
- `npm run typecheck` → exit 0
- `npm test` → 116 个文件、1784 条用例全部通过，0 失败
- `npm test -- test/acceptance/v046-b61` → 2 个文件、17 条用例全部通过
- 模板验收命令 `grep -q '^# \[env\]' templates/collie.toml && ! grep -q '^allow = ' templates/collie.toml` → exit 0
- `npm run test:mutation` → 末行 `mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

说明：变异检查在代码推送之后才跑完，期间没有产生任何代码改动，其上方的测试数字取自推送前的那次全量运行。

## 偏离或疑问

- 无。已有断言一条未改：`test/runner-claude.test.ts` 里那条 `env: expect.any(Object)` 与 `options.env does not contain GITHUB_TOKEN or GH_TOKEN`（后者现在还断言 `env.PATH` 存在）在新做法下照旧成立；没有别的用例依赖「任意环境变量会传给 agent」。

## 下一步建议

- 本批次只改运行器与 schema，`[env]` 尚未进本项目 `.collie/collie.toml`（task 明确要求不加：旧固定版本 R2 收到会拒绝加载）。等固定版本跟上 16.38 后，再由 R1 把这段补进配置块与模板的缺省值说明。
- 若要放宽缺省清单（例如某部署不用 root、想去掉 `IS_SANDBOX`），用配置的 `[env] allow` 覆盖即可，不需要改代码。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b61",
  "head_sha": "542fe5fb5e83c7fb7a869175d1ba705f5f519ae8",
  "claims": {
    "commits": ["542fe5fb5e83c7fb7a869175d1ba705f5f519ae8"],
    "tests_passed": 1784,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
