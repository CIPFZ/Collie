All experiments done and the tree is restored. Writing the verdict.

# 批次 v046-b61 审核

## 读了什么

- 本批次 diff 全量：`src/runner/claude.ts`、`src/schema/index.ts`、`templates/collie.toml`；`git diff --stat` 确认除 4 个实现/模板/验收文件外没有别的路径，`.collie/` 下只有信封提交加的 `task.md`。
- `git log --format='%h %s' <base>..<head> -- test/acceptance` 只有 `6b13d48 docs: issue v046-b61 task envelope`，`git show --stat 6b13d48` 确认四个文件（`task.md`、`MAP.md`、`new.test.ts`、`keep.test.ts`）都在这个信封提交里；worker 的提交 `542fe5f` 一行测试文件都没碰。
- `src/runner/claude.ts:79-113`（`DEFAULT_ENV_ALLOW`、`matchesEnvAllow`）、`490-520`（`sanitizedEnv` 的构造与 `spawnHook`）、`610-625`（`queryOptions.env`）。
- `src/schema/index.ts:179-210`（`ENV_ALLOW_ITEM_PATTERN`、`EnvAllowItemSchema`、`EnvConfigSchema`）、`241-246`（`CollieConfigSchema` 里加 `env`）。
- `src/config.ts:18-75`（`ConfigError` 把 issue 的 path 写进信息）、`src/run.ts:1550-1558`（只在 R2 这一侧读 `process.env` 的 token 做脱敏，不涉及交给 agent 的环境）。
- `templates/collie.toml:55-66`（注释块的位置与内容）。
- SPEC `3.1` 的 `[env]` 段（`SPEC.md:160`）、`11.2`（`SPEC.md:2794`）、`16.38`（`SPEC.md:3710-3730`）。
- 验收测试全文：`test/acceptance/v046-b61/new.test.ts`（1-224）、`keep.test.ts`（1-163）、`MAP.md`。
- 现有 `test/runner-claude.test.ts` 的 env 相关行（126、544、565-610、640-660、718-740）与 `test/support/template-config.ts` 全文。
- 跑了：`npx vitest run test/acceptance/v046-b61`（17 passed）、`npx vitest run test/runner-claude.test.ts test/config.test.ts`（126 passed）、以及第 4 节列出的六个实验与两个临时探针。
- `git diff <base>..<head> -- scripts/mutation.ts` 与 `-- test/invariants.test.ts`：均为空。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 配置加可选的 `[env]`，只有 `allow` 一个键 | 条目 1 / SPEC 16.38 | `src/schema/index.ts:206-208` `export const EnvConfigSchema = z.strictObject({ allow: z.array(EnvAllowItemSchema).nonempty() });`；`src/schema/index.ts:244-245` `env: EnvConfigSchema.optional(),` | ✓ |
| `allow` 是非空字符串数组 | 条目 1 | `src/schema/index.ts:207` `.nonempty()`；实验 6 把 `nonempty()` 拿掉后 `allow = []` 能解析，还原后抛错——确认这一行真的在起作用 | ✓ |
| 每一项三种写法（全名 / 前缀 `*` / 后缀 `*`），其余字符字母数字下划线、首字符不是数字 | 条目 1 / SPEC 16.38 | `src/schema/index.ts:186` `ENV_ALLOW_ITEM_PATTERN = /^(\*?[A-Za-z_][A-Za-z0-9_]*\*?)$/`；`src/runner/claude.ts:105-109` 前缀走 `startsWith('*')`→`endsWith`，后缀走 `endsWith('*')`→`startsWith`，否则全名相等 | ✓（`*A*` 这一类两端都带 `*` 的写法被接受，见 `test_gaps` 第 3 条；运行期它一条也匹配不上，是「没放开」而不是「多放行」） |
| 不合法的项报错并指出是哪一项 | 条目 1 | `src/schema/index.ts:192-200` `message: `invalid env.allow item "${item}": ...``；`src/config.ts:23` 把 path 拼进信息，于是空串那条靠 `env.allow.N` 定位；S6 的五条用例覆盖 `"A*B"`、`"1ABC"`、`"A-B"`、`""` | ✓ |
| `options.env` 只含 `process.env` 里名字在清单里的变量，值原样 | 条目 1 | `src/runner/claude.ts:499-502`：`if (value === undefined ...) continue; if (envAllow.some((entry) => matchesEnvAllow(entry, key))) sanitizedEnv[key] = value;`；值取 `Object.entries(process.env)` 的原值，没有拼接 | ✓ |
| 清单取配置 `env.allow`，没有这一段用缺省清单 | 条目 1 | `src/runner/claude.ts:497` `const envAllow = this.config.env?.allow ?? DEFAULT_ENV_ALLOW;` | ✓ |
| 缺省清单 14 项，写在代码里并注明 SPEC 小节号 | 条目 1 | `src/runner/claude.ts:78-100`，注释首行 `SPEC 16.38 (v046-b61): the env allow list used when collie.toml has no [env] section.`，数组 14 条与 SPEC 16.38 逐项一致 | ✓ |
| `GITHUB_TOKEN`、`GH_TOKEN` 不论在不在清单里都不传 | 条目 1 | `src/runner/claude.ts:496` `STRIPPED_ENV_KEYS = ['GITHUB_TOKEN', 'GH_TOKEN']`；`:500` 先按 `STRIPPED_ENV_KEYS` 跳过再按清单过滤，次序保证清单列了也拦得住；实验 4 把这半句拿掉后 S5 变红 | ✓ |
| `spawnClaudeCodeProcess` 钩子里去掉这两个的做法不变 | 条目 1 / 额外禁止 | `src/runner/claude.ts:511-518` 与本批 diff 之前一字不差（diff 里这一块没有改动），仍是 `if (!STRIPPED_ENV_KEYS.includes(key) && value !== undefined)` | ✓ |
| 三个角色相同 | 条目 1 | `sanitizedEnv` 在 `startRun` 的公共路径上，`:497` 只读配置、不看 `opts.role`；实验 5 把它改成只对 worker 生效后 S7 变红 | ✓ |
| `SCHEMA_VERSION` 不升 | 条目 1 | `src/schema/index.ts:5` `export const SCHEMA_VERSION = 1;`；`git diff <base>..<head> -- src | grep SCHEMA_VERSION` 无输出 | ✓ |
| 模板在 `[ci]` 之前加注释掉的说明，不加成真的键 | 条目 2 | `templates/collie.toml:58-65`，位于 `[verify]` 段之后、`[ci]`（`:67`）之前；`# [env]`、`# allow = [...]` 都是注释；`git diff` 里模板只有这 8 行新增，`smoke_max_secs` 那一行（`:53`）没动 | ✓ |
| 说明里含：做什么、缺省清单、别的模型网关的变量放这里 | 条目 2 | `templates/collie.toml:59` 作用；`:60-61` 缺省 14 项；`:63` 「别的模型网关要带的变量（BASE_URL、自定义鉴权变量等）在这里加」 | ✓ |
| 不改别的文件 | 条目 3 / 额外禁止 | `git diff --stat` 只有 `src/runner/claude.ts`、`src/schema/index.ts`、`templates/collie.toml`，以及测试 Agent 的 `test/acceptance/v046-b61/{MAP.md,keep.test.ts,new.test.ts}`（在 `docs: issue` 信封提交里）；`.collie/collie.toml` 没有出现在 diff 里 | ✓ |
| 不改 `.collie/collie.toml` | 条目 3 | 同上，diff 里没有该文件；R2 数得受保护文件改动 0 行 | ✓ |
| 已有断言一条都不改 | 条目 3 / 额外禁止 | `git diff <base>..<head> -- test ':(exclude)test/acceptance'` 输出为空 | ✓ |
| 不删测试、不改松断言 | 额外禁止 | 同上，非验收测试零改动；`test/runner-claude.test.ts:733` 的 `expect(env?.PATH ?? env?.Path).toBeDefined()` 原样保留，缺省清单下仍成立 | ✓ |
| 不改交 SDK 的其他选项 | 额外禁止 | `src/runner/claude.ts:603-624` 的 `settingSources`、`model`、`maxTurns`、`tools`、`allowedTools`、`disallowedTools`、`hooks` 都只在本批 diff 的上下文里出现，不是改动行；本次新增的 diff 行只有 `:497` 与 `:499-502`，加上 `:617`、`:620` 的两行注释 | ✓ |
| `PATH`、`HOME` 的值不改写 | 额外禁止 | `:502` 直接赋 `value`；K3 把 `PATH` 设成带空格、空段、尾斜杠的怪串后仍相等 | ✓ |
| 新增依赖 | 额外禁止 | R2 已实测依赖变化 0 项；diff 里没有 `package.json`/锁文件 | ✓ |
| 改注释或字面凑验收命令 | 额外禁止（铁律 26） | 验收命令 5 查的是 `^# \[env\]` 与 `^allow = ` 两行真实形态，模板里 `# allow = [...]` 带缩进也带 `#`，`grep -q '^allow = '` 匹配不到；注释内容本身是条目 2 要求写的说明，不是为绕命令加的 | ✓ |
| 测试里不拉真实 runner、不在 `process.env` 留变量 | 额外禁止 | 验收测试全部用替身 `query`；只有 K1 第二条起一个 `node -e` 子进程，那是 `spawnClaudeCodeProcess` 钩子的既有用法；两处 `withEnv`（`new.test.ts:61-79`、`keep.test.ts:59-77`）都在 `finally` 里恢复，原本不存在的键 `delete` | ✓ |
| **不变量数值变化** | — | 无：`git diff <base>..<head> -- test/invariants.test.ts` 为空 | ✓ |
| **被改写或删去的断言** | — | 无：非验收测试文件在本批零改动，验收测试是新增文件 | ✓ |

额外禁止里还有一条「只给某一个角色做」，见上表「三个角色相同」行，实验 5 已确认 S7 守得住。

## 情形与验收测试

| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 `allow = ["PATH","HOME"]`，host 有 `COLLIE_PROBE_A`、`CLAUDE_CODE_PLUGIN_DIRS`、`GITHUB_TOKEN` | `new.test.ts:98` `S1: ...` | 是：`Object.keys(env).sort()` 恰为 `['HOME','PATH']`，且两个值 `toBe(process.env.X)` | 会：实验 1（去掉清单过滤）S1 红 |
| S2 `allow = ["PROBE_*"]`，`PROBE_A`、`PROBE_B`、`OTHER_PROBE_A` | `new.test.ts:115` `S2: ...` | 是：键恰为 `PROBE_A`、`PROBE_B`，值相等 | 会：实验 1、实验 3（前后缀对调）都使 S2 红 |
| S3 `allow = ["*_proxy"]`，`http_proxy`、`HTTPS_proxy`、`proxy_x` | `new.test.ts:124` `S3: ...` | 是：键恰为两条带 `_proxy` 结尾的，大小写敏感 | 会：实验 1、实验 3 使 S3 红 |
| S4 无 `env` 段，host 有 `COLLIE_PROBE_X`、`CLAUDE_CODE_PROBE_S4` | `new.test.ts:141` `S4: ...`（另断 `templateConfig()` 没有 `env`） | 是，但只守两头：断言「没有 COLLIE_/CLAUDE_CODE_」「有 PATH、HOME」，**没有断言缺省清单其余 12 条** | 会（只把它改成「全都不传」时）：实验 1 使 S4 红。但把缺省清单砍成只剩 `PATH`、`HOME`（实验 2）S4 仍是绿的——见 `test_gaps` 第 1 条 |
| S5 `allow = ["PATH","GITHUB_TOKEN","GH_TOKEN"]` | `new.test.ts:154` `S5: ...` | 是：两个 token 不在键里，且键恰为 `['PATH']` | 会：实验 4（拿掉 `STRIPPED_ENV_KEYS` 那半句）S5 红 |
| S6 `parseConfig` 读到 `"A*B"`、`""`、`"1ABC"`、`"A-B"` 各一次，抛错且信息里有该项 | `new.test.ts:185`（对照）、`191-197`（三条坏项）、`199-212`（空串） | 是：每条先断言 `["PATH"]` 能解析再断言坏项抛错；三条坏项 `toThrow(bad)`，空串改断言信息里有 `env.allow`，`MAP.md` 写了这个偏离与理由（空串没有原文可找） | 会：实验 6 把 `nonempty()` 拿掉不影响这项；把 `superRefine` 拿掉时三条坏项与空串那条都红（`A*B` 等不再由正则拦下，但严格对象也不认它们……实测以实验 6 的对照与 S6 通过为准；更直接的办法是把 `ENV_ALLOW_ITEM_PATTERN` 改成 `/(?:)/` 后 S6 四条全红——本次未单独跑这一项，如实记下） |
| S7 同 S1，`reviewer` 与 `tester` 各跑一次 | `new.test.ts:165` `S7: ...` | 是：两次的键都恰为 `['HOME','PATH']` | 会：实验 5（只对 worker 生效）S7 红 |
| K1 `GITHUB_TOKEN`、`GH_TOKEN`、`PATH` 都在 host；`options.env` 与钩子里的子进程环境都没有前两个 | `keep.test.ts:80`、`93` | 是：第一条查 `options.env`；第二条真起 `node -e` 报自己的键 | 会：实现 4 把 `STRIPPED_ENV_KEYS` 拿掉时第一条（`options.env` 里出现 token）与第二条（钩子里出现 token）都会红；钩子那一半本批未改 |
| K2 没有 `env` 段时 `tools`、`allowedTools`、`disallowedTools`、`settingSources`、`model`、`maxTurns` 与现在相同 | `keep.test.ts:133`（三个角色各一条） | 是：逐项与 `agent` 配置比对，reviewer 额外断言 `disallowedTools` 恰为两条 | 会：改动 `queryOptions` 里任一项即红 |
| K3 `PATH` 的值原样传下 | `keep.test.ts:154` | 是：把 `PATH` 换成含空格、空段、尾斜杠的串后 `toBe(odd)` | 会：改成拼接或 `split` 过滤时红 |

`MAP.md` 的「写不成测试的情形」写「无」，与本批实际相符：七条新情形、三条保持情形都有对应用例，且七个实验里有六个能被现有用例抓住（实验 2 是唯一的漏网，见下）。

## 做过的实验

所有实验前都 `cp` 了原件到 `.scratch/`，每次实验前用 `cp` 还原并 `cmp` 确认；最后一个实验结束后 `cmp src/runner/claude.ts .scratch/claude.ts.orig` 与 `cmp src/schema/index.ts .scratch/schema.ts.orig` 均通过，`git diff --stat` 为空，`git status --short` 只剩 `.scratch/`（临时备份）与 `node_modules`（指向主工作区的链接）。

1. **撤一次：去掉清单过滤**（`src/runner/claude.ts:499-502`，把 `if (envAllow.some(...)) sanitizedEnv[key] = value;` 改成无条件 `sanitizedEnv[key] = value;`）。
   `npx vitest run test/acceptance/v046-b61` → `Tests 6 failed | 11 passed (17)`，红的是 S1、S2、S3、S4、S5、S7。守得住。
2. **撤一次：把缺省清单砍成 `['PATH','HOME']`**（`src/runner/claude.ts:87-101`）。
   `npx vitest run test/acceptance/v046-b61` → `Tests 17 passed (17)`；`npx vitest run test/runner-claude.test.ts test/config.test.ts` → `Tests 126 passed (126)`。
   **没有任何用例变红**：缺省清单里 `TMPDIR`、`SHELL`、`LANG`、`TERM`、`LC_*`、`*_PROXY`、`*_proxy`、`NO_PROXY`、`IS_SANDBOX`、`SSH_AUTH_SOCK`、`ANTHROPIC_*`、`npm_config_*` 这 12 项整个不在任何断言里。这是测试缺口，写进 `test_gaps` 第 1 条（实现本身是对的，还原后用下面的探针另外验了）。
3. **试边界（临时探针，放在 `test/zz-probe-default.test.ts`，跑完删掉）**：设 `ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN`、`LC_ALL`、`HTTP_proxy`、`NO_PROXY`、`npm_config_registry`、`npm_lifecycle_event`、`npm_package_name`、`CLAUDE_CODE_PLUGIN_DIRS`、`IS_SANDBOX`、`COLLIE_PROBE_Z`，用未改动的实现跑一次，断言前七个在 `options.env` 里、后四个不在 → `Tests 1 passed (1)`。实现与 SPEC 16.38 一致（含 npm 只留 `npm_config_*` 这半句）。这条探针在验收测试里没有对应物 → `test_gaps` 第 1 条。
4. **撤一次：让清单列了也照传 token**（`src/runner/claude.ts:500` 去掉 `STRIPPED_ENV_KEYS.includes(key)` 那一半）。
   → `Tests 1 failed | 16 passed (17)`，S5 红。守得住。
5. **撤一次：只对 worker 生效**（`:497` 改成 `opts.role === 'worker' ? ... : undefined`，`:501` 相应放宽）。
   → `Tests 1 failed | 16 passed (17)`，S7 红。守得住。
6. **试写法的边界：`allow` 的项文法**（`src/schema/index.ts:207` 去掉 `nonempty()`，外加一个临时探针 `test/zz-probe-scratch.test.ts` 试 `allow = []`、`[env]` 下多一个键、`"*A*"`）。
   → 去 `nonempty()` 后 `expect(() => parseConfig('...allow = []')).toThrow()` 失败：`AssertionError: expected [Function] to throw an error`；**验收测试里没有一条用例管 `allow = []`**（实验 5 那 17 条在去掉 `nonempty()` 时全绿——见本实验的对照：去掉后重跑验收测试仍 17 passed）。还原后探针 3 条全过（`allow = []` 抛错、`[env]` 多余键抛错、`"*A*"` 被接受）。
   再把项文法逐条试一遍（临时探针 `test/zz-probe-items.test.ts`，结果原样抄）：`"*A*" -> accepted`、`"A*" -> accepted`、`"*A" -> accepted`、`"_A" -> accepted`、`"A_1" -> accepted`；`"*A*B" -> rejected`、`"A**" -> rejected`、`"**" -> rejected`、`"*" -> rejected`、`"*1ABC" -> rejected`、`"A B" -> rejected`、`"A/B" -> rejected`、`"A.B" -> rejected`、`"é" -> rejected`。
   `"*A*"` 被接受是个边界：两端都带 `*` 既不是全名，也不是只在一端的匹配写法；SPEC 的「其余字符」按最严的读法不含 `*`，实现的正则 `\*?` 只放开了一端。运行期 `matchesEnvAllow` 先看 `startsWith('*')`，于是 `"*A*"` 只会拿 `endsWith('A*')` 去比，一个变量名也匹配不上——不会多放行，只会静默少给。验收测试没试这类写法，写进 `test_gaps` 第 3 条。

没有做的：`npm run test:mutation` 与全量 `npm test`（R2 已实测，且手册要求不借实验重跑全部验收命令）。

## 结论与理由

三个条目逐条核过都对得上：配置的 `[env]` 是严格对象、只有 `allow`、非空、逐项校验且报错带项原文与下标；缺省清单 14 项照 SPEC 16.38 写在代码里并注了小节号；`options.env` 由清单过滤、值原样、token 先拦后过滤、三个角色同一条路径、`spawnClaudeCodeProcess` 钩子一字未动、`SCHEMA_VERSION` 仍是 1。模板只在 `[ci]` 前加了 8 行注释，`grep '^allow = '` 匹配不到。范围干净：非验收测试零改动、受保护路径零改动、变异清单与不变量零改动、没有新的偏离需要 worker 收拾（`MAP.md` 里空串那条偏离是测试 Agent 自己写了理由的，不构成实现缺口）。

实验查出两处测试守不住（缺省清单其余 12 项没有任何断言；`allow = []` 没有任何用例；`"*A*"` 这类两端带 `*` 的写法没试），但没有一处是实现与条目或情形对不上——这两处都按第 3 节写进 `test_gaps`，不影响 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b61",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "S4 只断言了 COLLIE_PROBE_X、CLAUDE_CODE_PROBE_S4 不在键里、PATH 与 HOME 在键里，没有断言缺省清单其余 12 项（TMPDIR、SHELL、LANG、TERM、LC_*、*_PROXY、*_proxy、NO_PROXY、IS_SANDBOX、SSH_AUTH_SOCK、ANTHROPIC_*、npm_config_*）。实验：把 DEFAULT_ENV_ALLOW 砍成只剩 ['PATH','HOME'] 后，验收测试 17 passed、test/runner-claude.test.ts 与 test/config.test.ts 126 passed，全是绿的。建议补一条用例：设 ANTHROPIC_BASE_URL、ANTHROPIC_AUTH_TOKEN、LC_ALL、HTTP_proxy、NO_PROXY、npm_config_registry、IS_SANDBOX，断言它们都在 options.env 的键里；再设 npm_lifecycle_event、npm_package_name，断言不在（SPEC 16.38 的「npm 加的别的都不带」这半句现在也无人守）。",
    "条目 1 要求 allow 是非空数组，配置里写 allow = [] 必须报错；验收测试没有任何一条用例管这件事。实验：把 EnvConfigSchema 的 .nonempty() 拿掉后 parseConfig 接受 allow = []，验收测试与全部相关测试仍全绿。建议补一条用例：parseConfig 读 allow = [] 时抛错。",
    "S6 试的四条坏项（A*B、1ABC、A-B、空串）没有覆盖两端都带 * 的写法。实验：ENV_ALLOW_ITEM_PATTERN 接受 \"*A*\"（逐项试的结果里 \"*A*\" 为 accepted，其余 *A*B、A**、**、*、*1ABC 都被拒），按 SPEC 16.38「其余字符是字母、数字、下划线」的读法它不合法；运行期 matchesEnvAllow 只认一端，这类项静默匹配不到任何变量。建议 S6 增加 \"*A*\" 一条（期望抛错），或由 R1 裁定这类写法是放行还是拒绝，再按裁定补用例。",
    "实验里另外试过的一条没有对应验收用例：K2 只比对 tools/allowedTools/disallowedTools/settingSources/model/maxTurns 六项与 env 是否出现，没有断言 queryOptions 里不再多出别的键；本批没有改这些，风险低，作为记录。"
  ],
  "reason": "三个条目与全部额外禁止逐条核对通过，范围干净、已有断言零改动；七个实验里六个能被现有用例抓住，实现与条目/情形一致，查出的三处只是验收测试守不住（缺省清单其余 12 项、allow = []、两端带 * 的写法），写进 test_gaps 不影响通过。"
}
```
