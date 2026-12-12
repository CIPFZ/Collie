---
schema_version: 1
run_id: r-20261212111504
batch_id: v046-b75
base_sha: e0994f546ee47290d03ec3351b156731d14e8bee
created_at: 2026-12-12T11:17:55.966Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b75：`collie init` 把三份手册带过去（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.50。`src/cli.ts` 的 `init`：动手写任何东西之前，必须先确认手册目录里三份手册都在（文件名用 `src/roles/` 里那三个 `*_MANUAL` 常量，不要另写一遍字面量）；缺哪一份就往 `deps.err` 输出一行、写明缺的是哪一份，以退出码 1 结束，配置、`.gitignore`、手册一样都不写。手册目录缺省是运行这份 cli 的 Collie 仓库的根目录；`CliDeps` 加一个可选的 `manualsDir?: string`，给了就用它。
2. 写完配置和 `.gitignore` 之后，把三份手册逐个抄到目标仓库的根目录（`deps.cwd`）：那里已经有同名文件的，一个字节不动（带不带 `--force` 都一样，`--force` 只管配置）；没有的才写，内容和源文件逐字节相同。输出：`created .collie/collie.toml for …` 那一行不变，每个手册后面各占一行：`created AGENT-worker.md` 或 `left AGENT-tester.md (already exists)`（文件名用常量拼）。
3. 不改别的：不动 `templates/collie.toml`、三份手册本身、`.gitignore` 的规则、别的命令。R1 查过：`test/cli.test.ts` 里 `init` 的三条用例断言的是退出码、配置内容、`.gitignore` 的行和输出里的片段，这一批之后照旧成立；别的测试文件里没有调用 `collie init` 的用例（其余的 `init` 都是 `git init`）。
   已有断言一条都不改。别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 一个新建的 git 仓库（没有 remote），根目录没有 `AGENT-*.md`：`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 0；根目录下多了 `AGENT-worker.md`、`AGENT-tester.md`、`AGENT-reviewer.md` 三个文件，和运行这份 cli 的 Collie 仓库根目录下的同名文件逐字节相同；`.collie/collie.toml`、`.collie/batches/`、`.gitignore` 照旧生成；输出里 `created .collie/collie.toml for widgets (https://github.com/acme/widgets)` 那一行不变，后面每个手册各一行 `created AGENT-<角色>.md`
- S2 [新] 根目录原来就有 `AGENT-worker.md`、内容是自己写的：`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 0，那个文件的内容一个字节不变，输出里有一行 `left AGENT-worker.md (already exists)`，另外两份生成；之后带上 `--force` 再跑一次（配置已存在），那个文件还是不变
- S3 [新] 手册目录里缺一份（只有 `AGENT-worker.md`、`AGENT-tester.md`；手册目录由 `CliDeps` 的 `manualsDir` 指定）：`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 1，输出里写着缺的是 `AGENT-reviewer.md`；`.collie/`、`.gitignore` 都没有被写，根目录也没有多出手册
- K1 [保持] 配置那一段的做法不变：`.collie/collie.toml` 已存在又没带 `--force`，退出码 1、输出里有 `already exists`，什么都不写（手册也不写）；origin 不是 GitHub 的地址又没给 `--repo`，退出码 1、输出里有 `pass --repo <url>`，什么都不写；origin 是 GitHub 的 ssh 地址时转成 https 地址；`.gitignore` 里已有的行不重复

## 本批次接口

- `src/cli.ts` 导出的 `main` 和 `CliDeps`；`manualsDir?: string` 是这一批新加的可选字段（测试钩子），现在 `CliDeps` 上还没有：测试里把它放进不带标注的常量，经 `as unknown as Partial<CliDeps>` 交给 `extra`（手册第 2 节的办法）。缺省的手册目录是 `src/cli.ts` 所在目录的上两级，和 `src/cli.ts` 里 `TEMPLATE` 的取法同一个根
- 调用的办法照 `test/cli.test.ts` 里 `init` 的三条用例：`Sandbox` 的 `box.cli(['init', …], undefined, extra)`，`extra` 就是往 `CliDeps` 里加字段（`Sandbox` 在 `test/support/sandbox.ts`）
- 三个文件名和角色的对应关系见 `src/roles/worker.ts`、`src/roles/tester.ts`、`src/roles/reviewer.ts` 里各自的 `*_MANUAL` 常量；这一批要什么见 16.50

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b75` | exit 0 |

`test/acceptance/v046-b75/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `AGENT-*.md`）；改 `templates/collie.toml`；改 `src/cli.ts` 之外的 `src/` 文件
- 覆盖目标仓库里已有的手册（`--force` 也不许）；在缺手册时照样生成配置
- 改动配置、`.gitignore` 的现有做法；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 测试里访问网络；把生成的文件留在仓库里

## 汇报要求

完成后写 `.collie/batches/v046-b75/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b75` 为提交信息单独提交并推送该文件。
