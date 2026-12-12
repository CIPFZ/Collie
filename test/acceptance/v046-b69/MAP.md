# v046-b69 对照表

`options.env` = 替身 `query` 收到的 `params.options.env`。往 `process.env` 放的变量都在 `withEnv` 里设、跑完恢复原样（原来没有的删掉）。

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: without [env], ANTHROPIC_API_KEY/AUTH_TOKEN/BASE_URL pass, other ANTHROPIC_ variables do not` |
| S2 | 新 | new.test.ts | `S2: parseConfig rejects allow = ["*A*"] and names the item` |
| K1 | 保持（部分是新，见下） | keep.test.ts | `K1: every default-list item passes its variable unchanged; npm_lifecycle_*, npm_package_*, NODE, INIT_CWD and other CLAUDE_CODE_* do not` |
| K1 | 同上 | new.test.ts | `K1: without [env], CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS is passed, other CLAUDE_CODE_ variables are not`；`K1: DEFAULT_ENV_ALLOW is exactly the 17 items of SPEC 3.1 [env]` |
| K2 | 保持 | keep.test.ts | `K2: parseConfig rejects allow = []` |
| K3 | 保持 | keep.test.ts | `K3: allow = ["ANTHROPIC_*"] passes ANTHROPIC_DEFAULT_OPUS_MODEL` |
| K4 | 保持 | keep.test.ts | `K4: worker options have exactly the current keys`；`K4: tester …`；`K4: reviewer …` |
| K5 | 保持 | keep.test.ts | `K5: GITHUB_TOKEN and GH_TOKEN are not in options.env` |

## 说明与假定

- **K1 拆成两半。** K1 标的是 [保持]，但其中两件在现有代码上不成立：
  1. `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 传下去——现有缺省清单（14 项）没有它，这一项是 v046-b69 新加的；
  2. 「把缺省清单的任何一项拿掉，用例必须失败」——`NO_PROXY` 这个变量同时被 `*_PROXY` 配上，单靠「每项各放一个变量」守不住 `NO_PROXY` 这一项；只能直接断言 `DEFAULT_ENV_ALLOW` 恰好是 SPEC 3.1 `[env]` 那 17 项（次序不限）。现有清单是 14 项，所以它也是红的。
  这两条放进 `new.test.ts`（用例名仍以 `K1:` 开头）；其余（16 个已有的变量都在、5 个清单之外的都不在）放在 `keep.test.ts`。
- `parseConfig` 实际在 `src/config.ts` 导出（`src/schema/index.ts` 没有导出它），测试从 `src/config.js` 导入。
- 「判断一项配不配得上一个变量名的内部函数」（`matchesEnvAllow`）现在没有导出，测试不直接用它，只通过 `options.env` 看结果。
- 带 `env` 的配置：`{ ...templateConfig(), env: { allow } }` 放进不带标注的常量后作为 `CollieConfig` 返回；`parseConfig` 用的 TOML 是模板加一段 `[env]`。
- K1 里 `PATH`、`HOME`、`TMPDIR`、`SHELL`、`LANG`、`TERM` 取宿主本来的值，宿主没有时给一个固定值。
- K4 用模板配置：worker 没有 `bash_deny`，所以没有 `hooks`；没有 `resumeSessionId`，所以没有 `resume`。
