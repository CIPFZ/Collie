# 批次 v046-b69 审核

## 读了什么
- `.collie/batches/v046-b69/task.md` 全文。
- 提交：`git log --format='%h %s' 2f8d198a..73995700` 共两个提交，`5fbd927 docs: issue v046-b69 task envelope` 和 `7399570 runner: …`。`git log … -- test/acceptance` 只有信封提交。
- `git diff --stat 2f8d198a..73995700 -- . ':(exclude).collie/batches'` 列出：`src/runner/claude.ts`、`src/schema/index.ts`、`templates/collie.toml`；另有 `test/acceptance/v046-b69/{MAP.md,keep.test.ts,new.test.ts}`，三个都来自信封提交。`git diff -- src templates` 全文读过。
- `src/runner/claude.ts:85-116`：缺省清单、`matchesEnvAllow`。`src/schema/index.ts:190-220`：`ENV_ALLOW_ITEM_PATTERN`、`EnvAllowItemSchema`、`EnvConfigSchema`。
- `test/acceptance/v046-b69/` 下三个文件全文。
- SPEC：3.1 `[env]` 一段（约 150-168 行）、16.45（3883-3889 行）、14.53 开头几段（2980-3000 行附近），以及 3822、3829 行。
- `grep` 了 `ENV_ALLOW_ITEM_PATTERN|DEFAULT_ENV_ALLOW|EnvAllowItemSchema`（src、test）和 `ANTHROPIC_\*`（src、templates、docs）。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 去掉 `ANTHROPIC_*`，换成 API_KEY、AUTH_TOKEN、BASE_URL 三个名字 | 条目 1 | `src/runner/claude.ts:104-106` `'ANTHROPIC_API_KEY',` `'ANTHROPIC_AUTH_TOKEN',` `'ANTHROPIC_BASE_URL',`；src 里 grep `ANTHROPIC_\*` 只剩 `:84` 注释里一句「narrowed the old `ANTHROPIC_*`」 | ✓ |
| 加 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`，共 17 项 | 条目 1 | `src/runner/claude.ts:108`；数过 `:92-108` 一共 17 行，和 SPEC 3.1 配置块那一行逐项相同 | ✓ |
| 清单上面那段说明跟着改 | 条目 1 | `src/runner/claude.ts:79-90`，写了 16.45、三个名字、14.53。注释里说「3.5-4x」，和 SPEC 14.53「三倍半到四倍」一致 | ✓ |
| 模板注释改成新清单，仍然是注释 | 条目 1、额外禁止 | `templates/collie.toml` 的 diff：`# NO_PROXY、…、ANTHROPIC_API_KEY、ANTHROPIC_AUTH_TOKEN、ANTHROPIC_BASE_URL、` / `# npm_config_*、CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS（17 项…）`，`# allow = [...]` 以 `#` 开头。S2 的对照组用模板加 `allow=["PATH"]` 能解析，说明模板没有多出真的 `[env]` 键 | ✓ |
| 两头都带 `*` 的项不合法，只许三种写法 | 条目 2 | `src/schema/index.ts:197` `/^(?:\*[A-Za-z_][A-Za-z0-9_]*\|[A-Za-z_][A-Za-z0-9_]*\*?)$/`；实验 1 的边界都对 | ✓ |
| 报错指出是哪一项 | 条目 2 | `src/schema/index.ts:207` `invalid env.allow item "${item}"`（这一行原来就有）；实验 1 实测：`env.allow.1: invalid env.allow item "*A*"` | ✓ |
| 不改别的文件，不改 `.collie/collie.toml` | 条目 3、额外禁止 | diff 只有上面三个文件和信封里的验收测试 | ✓ |
| 其余 13 项不动 | 额外禁止 | diff 里 `PATH`…`SSH_AUTH_SOCK`、`npm_config_*` 都没碰，次序不变 | ✓ |
| `GITHUB_TOKEN`/`GH_TOKEN` 不传，`spawnClaudeCodeProcess` 不改 | 额外禁止 | claude.ts 的 diff 只在 79-108 行；K5 通过 | ✓ |
| 不改交给 SDK 的其他选项，三个角色都适用 | 额外禁止 | `src/runner/claude.ts:504` `this.config.env?.allow ?? DEFAULT_ENV_ALLOW` 没动；缺省清单是模块常量，不按角色、项目区分；K4 三个角色都通过 | ✓ |
| 不升 SCHEMA_VERSION，不加依赖 | 额外禁止 | schema 的 diff 只改了 188-197 行；R2：依赖变化 0 | ✓ |
| 不删、不跳过测试，不改已有断言 | 额外禁止 | diff 里没有动 `test/` 下已有的文件 | ✓ |
| 没有为了过命令去改注释、字面 | 铁律 26 | 注释的改动都跟着条目内容走 | ✓ |
| `scripts/mutation.ts` | 第 2 节 | 不在 diff 里 | 无改动 |
| 不变量数值变化 | — | `test/invariants.test.ts` 不在 diff 里 | 无 |
| 被改写或删去的断言 | — | 已有测试文件都没改 | 无 |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new.test.ts `S1: …` | 是。三个名字的值逐个 `toBe`，另外三个用 `not.toContain` 查键 | 会。放回 `ANTHROPIC_*` 后 S1 红（实验 3）；删三个名字中任一个，S1 也红（实验 2） |
| S2 | new.test.ts `S2: …` | 是。`toThrow('*A*')`，并有一个能解析的对照组 | 会。换回旧正则 S2 红；报错信息去掉项名 S2 也红（实验 1、4） |
| K1 | keep.test.ts `K1: every default-list item …`；new.test.ts 两条 `K1:` | 是。16 个变量的值都原样传下去，5 个清单外的变量都不在；另有一条直接断言清单恰好是这 17 项 | 会。逐项删掉，17 项每一项都至少让一条用例红；`NO_PROXY` 会被 `*_PROXY` 配上，靠「恰好 17 项」那条兜住（实验 2） |
| K2 | keep.test.ts `K2` | 是，有对照组 | 这一批没碰这个行为，`nonempty()` 原样还在 |
| K3 | keep.test.ts `K3` | 是 | 这一批没碰 |
| K4 | keep.test.ts 三条 `K4` | 是。键集合排序后用 `toEqual` 比 | 这一批没碰 |
| K5 | keep.test.ts `K5` | 是 | 这一批没碰 |

## 做过的实验
每次改实现之前都 `cp` 了备份到 `.scratch/`，改完拷回去，再用 `git diff --stat` 确认为空。

1. **试写法的边界**：临时写了 `test/zz-scratch/re.test.ts`，试完已删除，对 `ENV_ALLOW_ITEM_PATTERN` 逐条测：
   - 合法：`*_`、`_*`、`A`、`LC_*`、`*_proxy`
   - 拒掉：`*A*`、`*`、`**`、`A**`、`**A`、`*1A`、`1A`、`A*B`、`*A*B`、`*_*`、`A\n`、`*A*\n`、`" A"`、`"A "`、`-A`、`""`、`"A\0"`
   
   用 `parseConfig` 读 `["PATH","*A*"]`，报错 `env.allow.1: invalid env.allow item "*A*": …`；读 `["*_*"]`，报错 `env.allow.0: … "*_*"`。结论都对。
2. **撤一次：把旧正则放回 `src/schema/index.ts:197`**，跑 `test/acceptance/v046-b69` 和 `test/config.test.ts`，结果 `× S2: parseConfig rejects allow = ["*A*"] and names the item`，`Tests 1 failed | 44 passed (45)`。
3. **撤一次：从 `src/runner/claude.ts:92-108` 逐个删掉一项（17 次）**，每次跑 `test/acceptance/v046-b69`：
   - 每一项都至少一条红。
   - `NO_PROXY` 只让 `K1: DEFAULT_ENV_ALLOW is exactly the 17…` 红。
   - `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 让 new 里两条 K1 红。
   - 三个 `ANTHROPIC_` 名字各让 S1 和两条 K1 红。
4. **撤一次：把三个名字换回 `'ANTHROPIC_*'`**，结果 `× S1 …`、`× K1: DEFAULT_ENV_ALLOW is exactly the 17…`，`Tests 2 failed | 9 passed (11)`。
5. **撤一次：报错信息去掉 `"${item}"`（`src/schema/index.ts:207`）**，结果 `× S2 …`，`Tests 1 failed | 10 passed (11)`。

最后 `git status --short` 只剩 `?? .scratch/`，以及原来就有的 `?? node_modules`。实现文件都已还原。

## 结论与理由
三条条目都做到了：缺省清单正好是 SPEC 3.1 写的那 17 项，说明注释和模板注释都跟着改了，正则拒掉了两头都带 `*` 的写法，报错指出是哪一项。diff 没有超出两个 `src` 文件加模板，额外禁止一条没犯，已有断言没有改动。验收测试守得住：清单的每一项、旧通配写法、旧正则、报错里的项名，拿掉任何一个都有用例变红。写法边界的实验也没有查出缺口。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b69",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "缺省清单收成 SPEC 3.1 的 17 项，两头都带 * 的项被拒且报错指出是哪一项，改动只在条目允许的三个文件里；撤回实验表明清单每一项、正则和报错项名都有验收用例守着。"
}
```
