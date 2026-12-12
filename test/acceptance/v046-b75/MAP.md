# v046-b75 情形对照表

做法：每条用例用 `Sandbox` 拿到隔离的 git 配置和临时目录；目标仓库是在 `box.dir` 下新 `git init` 的目录（S1–S3 没有 remote），经 `extra.cwd` 交给 `main`。源手册取本仓库根目录（测试文件的上三级）。`manualsDir` 按接口放进不带标注的常量，经 `as unknown as Partial<CliDeps>` 传入。

| 情形 | 文件 | 用例 |
| --- | --- | --- |
| S1 | new.test.ts | `S1: a fresh repository gets all three manuals, byte-identical to the Collie root` |
| S2 | new.test.ts | `S2: an existing AGENT-worker.md is left untouched, with and without --force` |
| S3 | new.test.ts | `S3: a missing manual in manualsDir fails with exit 1 and writes nothing` |
| K1 | keep.test.ts | `K1: existing collie.toml without --force …`、`K1: non-GitHub origin without --repo …`、`K1: a GitHub SSH origin becomes an https repo URL …`、`K1: .gitignore keeps existing lines …`，共 4 条 |

假定：S1 里「后面每个手册各一行」按「每行 `created AGENT-<角色>.md` 出现在配置那一行之后」断言，三份手册之间的先后不限。K1 的「输出第一行」按输出的第一行就是 `created .collie/collie.toml for …` 断言。

没有写不成测试的情形。
