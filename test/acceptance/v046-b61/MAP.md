# v046-b61 对照表

`options.env` = 替身 `query` 收到的 `params.options.env`。往 `process.env` 放的变量都在 `withEnv` 里设、跑完恢复原样（原来没有的删掉）；`PATH`、`HOME` 在每个情形里也显式设了一次（取现有值），保证宿主没有 `HOME` 时也能跑。

| 情形 | 类别 | 用例 |
| --- | --- | --- |
| S1 | 新 | `S1: allow = ["PATH", "HOME"] passes exactly PATH and HOME, values unchanged` |
| S2 | 新 | `S2: allow = ["PROBE_*"] matches by prefix only` |
| S3 | 新 | `S3: allow = ["*_proxy"] matches by suffix, case-sensitively` |
| S4 | 新 | `S4: without an [env] section the default list drops COLLIE_* and CLAUDE_CODE_* but keeps PATH and HOME` |
| S5 | 新 | `S5: GITHUB_TOKEN and GH_TOKEN are dropped even when allow lists them` |
| S6 | 新 | `S6: a well-formed [env] section is accepted (control)`；`S6: rejects allow item "A*B" and names it`；`S6: rejects allow item "1ABC" and names it`；`S6: rejects allow item "A-B" and names it`；`S6: rejects the empty allow item ""` |
| S7 | 新 | `S7: reviewer and tester also get exactly the allowed keys` |
| K1 | 保持 | `K1: options.env has no GITHUB_TOKEN / GH_TOKEN`；`K1: the spawnClaudeCodeProcess hook hands the child no GITHUB_TOKEN / GH_TOKEN` |
| K2 | 保持 | `K2: worker …`、`K2: reviewer …`、`K2: tester …`（三个角色各一条） |
| K3 | 保持 | `K3: options.env.PATH is exactly process.env.PATH` |

## 说明与假定

- 带 `env` 的配置：`{ ...templateConfig(), env: { allow } }` 放进不带标注的常量后直接作为 `CollieConfig` 返回（这个值不是字面量，不做多余属性检查；写成 `as unknown as CollieConfig` 会被 lint 判为多余断言）。
- S4 中「以 `CLAUDE_CODE_` 开头的变量」用的是 `CLAUDE_CODE_PROBE_S4`，另断言 `templateConfig()` 确实没有 `env`。
- S5 另断言键恰好是 `["PATH"]`，确认清单本身生效。
- S6：配置是模板 TOML 末尾追加 `[env]\nallow = [...]`，用 `parseConfig` 解析。现在根对象是严格的，任何 `[env]` 都会因「unknown field」抛错，所以每条拒绝用例先断言 `allow = ["PATH"]` 能解析（对照），再断言坏项抛错。`"A*B"`、`"1ABC"`、`"A-B"` 断言错误信息含该项原文；空串 `""` 没有可找的原文，改为断言信息里有 `env.allow`（`ConfigError` 会把出错路径写进信息）。
- K1 的子进程那条：钩子收到的 env 里放了 `GITHUB_TOKEN`、`GH_TOKEN`、`PATH`，起真实 node 子进程回报自己的环境变量名。
- K2 的「与现在相同」按现有行为写：`tools`、`allowedTools` 等于角色白名单，`settingSources` 是 `[]`，`model`、`maxTurns` 取角色配置；reviewer 的 `disallowedTools` 恰好是 `["MultiEdit", "NotebookEdit"]`，worker、tester 没有这个键。
- K3 把 `PATH` 临时设成 `/collie/k3 bin:/opt/k3/::<原 PATH>`（含空格、空段、尾斜杠），断言原样传下。

## 写不成测试的情形

无。
