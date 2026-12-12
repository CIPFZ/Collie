# 批次 v046-b69 汇报

## 做了什么

1. **条目 1：缺省清单收成 17 项。** 读 SPEC 3.1 的 `[env]` 一段与 16.45 之后，改 `src/runner/claude.ts` 的 `DEFAULT_ENV_ALLOW`：
   去掉 `ANTHROPIC_*`，换成 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`，并在末尾加 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`。
   其余 13 项一字未动，次序也照旧（新加的那一项放在最后，与 SPEC 3.1 配置块里那一行相同），共 17 项。
   清单上面那段说明跟着改：写明 16.45 为什么把整类前缀收成三个名字（第四个实验里那个会话额外设的十几个 `ANTHROPIC_` 变量被一起传了进去，14.53），
   以及最后那个名字管的是提示缓存、少了它这一轮的花费是 3.5~4 倍（14.53）。
   判断一项配不配得上变量名的既有逻辑（`matchesEnvAllow`）没有改：三种写法本来就在那里，这批次只改了清单内容。
   `templates/collie.toml` 里 `[env]` 那一段注释：缺省清单改成 17 项、名字逐个写出；另在第一句里补了「两头都带 `*` 的不合法」。
   仍然整段是注释，`[env]` 与 `allow` 两行都还是注释，没有加成真的键（模板加载时不会多出 `env` 这一段）。
2. **条目 2：两头都带 `*` 的项拒掉。** 改 `src/schema/index.ts` 的 `ENV_ALLOW_ITEM_PATTERN`。
   原来的 `^(\*?[A-Za-z_][A-Za-z0-9_]*\*?)$` 两个 `\*?` 互不排斥，`*A*` 两头都能配上，于是被收下了。
   现在写成二选一：`^(?:\*[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*\*?)$`——以 `*` 开头的那个分支后面不许再有 `*`，
   完整名字与以 `*` 结尾的那个分支前面不许有 `*`。三种合法写法（完整名字、前缀、后缀）与原来接受的集合完全一致，只是把 `*A*` 这一类去掉。
   报错仍走 `EnvAllowItemSchema` 的 `superRefine`，消息里带 `invalid env.allow item "*A*"`，本来就指出了是哪一项（路径 `env.allow.N` 也在）。
   `SCHEMA_VERSION` 没升：只是收紧校验，字段与语义没变。
3. **条目 3：没有动别的文件。** 只改了上述三个文件。`.collie/collie.toml`、`SPEC.md`、`test/acceptance/`、`test/` 下任何文件、其余 `src/` 文件都没有碰，
   模板里没有加真的键，没有新增依赖。已有断言一条都没改（`test/config.test.ts`、`test/runner-claude.test.ts` 里没有断言缺省清单的内容，跑下来也全绿，不需要按新行为做最小改动）。

## 测试结果

按顺序实跑，输出末尾原文：

```
$ npm test -- test/acceptance/v046-b69
 Test Files  2 passed (2)
      Tests  11 passed (11)

$ npm run lint
Checking formatting...
All matched files use Prettier code style!

$ npm run typecheck
（无输出，exit 0）

$ npm test
 Test Files  125 passed (125)
      Tests  1848 passed (1848)
   Duration  25.19s

$ npm run test:mutation
All mutations caught ✓
mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0
```

验收命令四条都 exit 0。变异检查清单没有改动（没有盯着本批次这几行的项），末行是 `survived 0 invalid 0 timeout 0 stale 0`。

## 偏离或疑问

- 无。条目与 SPEC 16.45 一致，验收测试 11 条全过，不需要对任何已有用例做改动。
- 备查：`test/acceptance/v046-b69/MAP.md` 把 K1 拆成两半，其中「`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 传下去」与「`DEFAULT_ENV_ALLOW` 恰好是 17 项」放在 `new.test.ts` 里执行，
  另有一句「把缺省清单的任何一项拿掉，这条用例必须失败」。后者的守法是直接断言清单本身（`NO_PROXY` 同时被 `*_PROXY` 配上，只靠「每项放一个变量」守不住它），
  验收测试自己就把这点写明了，我没有额外补测试：清单最后一行的 `toEqual` 就是那条守卫，拿掉任意一项或换掉任意一项都会红。

## 下一步建议

- 本批次进了固定版本之后，按 14.53 的第 2 条，R1 可以把本项目 `.collie/collie.toml` 里的 `[env]` 一段去掉，只留代码里这一份。
- 顺带记一笔（不在本批次范围）：`matchesEnvAllow` 里 `startsWith('*')` 的分支排在 `endsWith('*')` 之前，
  现在校验层已经不许 `*A*` 进来，所以没有歧义；将来若放松校验，这两支的先后要重新想。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b69",
  "head_sha": "7399570",
  "claims": {
    "commits": ["7399570"],
    "tests_passed": 1848,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
