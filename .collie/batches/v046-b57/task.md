---
schema_version: 1
run_id: r-20261211162207
batch_id: v046-b57
base_sha: 1b1121e37463be41d7f629a1bf8af31b35c0d98d
created_at: 2026-12-11T16:26:21.572Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b57：`follow` 复用固定版本目录之前先查它完整（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 14.4 第 2 步、14.44 与 16.34。`src/follow.ts` 的 `preparePinnedR2`：目录已存在时先查两件事——`git -C <目录> rev-parse HEAD` 的输出等于固定版本提交的 40 位 sha；`git -C <目录> status --porcelain --untracked-files=no` 的输出为空（没有被删、被改的被跟踪文件）。两件都成立才复用。有一件不成立：**必须**把这个目录整个删掉（只删这一个路径；`node_modules` 只断开链接，不动它指向的那一份），`git worktree prune`，然后照目录不存在时的办法重建（`git worktree add --detach`、链接 `node_modules` 或 `npm ci`）。准备失败时的通知与退避不变。
2. 不改别的文件。R1 查过：`test/follow.test.ts` 里建出来又复用固定版本目录的用例，目录都是完整的，照旧成立。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

## 本批次情形

- S1 [新] 注入的父目录里已经有固定版本目录（先照 `test/follow.test.ts` 第一条用例的搭法跑一轮，让它建出来），删掉里面一个被跟踪的文件 `templates/collie.toml`；换一个新的基准提交（固定版本不变）再跑一轮：跑完那个文件回来了，内容与 `git show <固定版本提交>:templates/collie.toml` 的输出相同；这一轮照常起了队列（假的子进程收得到带 `--continue` 的那一次，命令行里 cli 的路径还是同一个目录）
- S2 [新] 同 S1，但不删文件，把一个被跟踪的文件 `src/git.ts` 的内容改掉：再跑一轮之后它与 `git show <固定版本提交>:src/git.ts` 的输出相同
- S3 [新] 同 S1，但删掉的是目录里的 `.git` 那个文件（它不再是 git 的工作区）：再跑一轮之后 `git -C <目录> rev-parse HEAD` 的输出是固定版本提交的 40 位 sha
- K1 [保持] 固定版本目录已在、完整（先跑一轮建出来，再往里面放一个没有被跟踪的文件 `marker.txt`），换一个新的基准提交再跑一轮：直接复用——`marker.txt` 还在；假的子进程没有收到 `npm ci`
- K2 [保持] 固定版本目录不存在：新建，`git -C <目录> rev-parse HEAD` 是固定版本提交的 40 位 sha；沙箱里没有 `package-lock.json`，所以照旧起一次 `npm ci`（假的子进程收得到）
- K3 [保持] `npm ci` 失败（假的子进程对 `npm ci` 回非零）：目录被删掉、通知一次、进入退避；过了退避再跑，照常建成并起队列
- K4 [保持] 固定版本目录只建在注入的父目录里，系统临时目录里没有新的 `collie-r2-` 目录
- K5 [保持] 同一个父目录里另有一个无关的目录（名字任取，里面放一个文件）：S1 那一轮跑完它还在、里面的文件还在；主仓库里没有被跟踪的文件被改动（`git status --porcelain` 里没有被跟踪的路径）

## 本批次接口

- `src/follow.ts` 导出的 `follow(opts)`，`opts` 可注入：`now`、`sleep`、`spawn`（假的子进程）、`sendNotify(text)`、`out(text)`、`pinnedParentDir`（固定版本目录的父目录），另有 `once`、`intervalSecs`、`timeoutSecs`
- 固定版本目录是 `<pinnedParentDir>/collie-r2-<项目名>-<固定版本提交的前 12 位>`；沙箱的项目名是 `sandbox`
- 沙箱、带远端的仓库、假的子进程、假的通知怎样搭，照 `test/follow.test.ts` 的第一条用例与它用的辅助函数（它们没有导出，照着写一份）；固定版本目录相关的三条现成用例是 `different lock file → npm ci subprocess command starts with npm`、`pinned dirs created only inside injected parent, not system tmpdir`、`npm ci failure → pinned dir removed, success on retry → continues`
- 「换一个新的基准提交再跑一轮」：往仓库里再提交一次（比如改一下 `docs/ops/next.md` 的基准提交并推送），否则 `follow` 认得这个基准已经跑过，不会再跑

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b57` | exit 0 |

`test/acceptance/v046-b57/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径；改动 `src/follow.ts` 之外的 `src/` 文件
- 除了这一个目录，不删任何东西（别的 `collie-r2-` 目录、主仓库里的文件、`node_modules` 链接指向的那一份）；不在主仓库里跑 `git clean`
- 改变目录的命名、第一次新建的办法、`npm ci` 失败时的处理、通知与退避
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里起真实的子进程、真的等待或真实网络请求；用到机器的 git 全局配置；新增依赖；在系统临时目录里留下东西

## 汇报要求

完成后写 `.collie/batches/v046-b57/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b57` 为提交信息单独提交并推送该文件。
