---
schema_version: 1
run_id: r-20261212020716
batch_id: v046-b68
base_sha: cb5848a3138713abbefbeb0ce01549c9063be9b3
created_at: 2026-12-12T02:20:50.056Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b68：R2 和 `follow` 的 `git push` 带时限（带情形）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 12.1 里推送那几行与 16.44。`src/schema/index.ts`：`LimitsSchema` 加可选的 `push_timeout_secs`（正整数，缺省 120，注明 SPEC 小节号）。`src/git.ts`：`push` 多一个可选的参数（时限，毫秒）；`git push` 超过时限就把子进程掐掉（先 `SIGTERM`，宽限之后 `SIGKILL`），按失败处理，抛出的错误信息里写明是超时和时限是多少。
2. 读 16.44。`src/run.ts` 的 7 处推送和 `src/follow.ts` 的 2 处推送都带上配置里的时限。推送之后的记账（`verdict.pushed`、`verdict.push_failed`、通知、`follow.json`）不变。
3. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/config.test.ts` 的 `has the limits of SPEC 3.1`，期望对象里加一行 `push_timeout_secs: 120`。

## 本批次情形

- S1 [新] 沙箱配置里 `[limits] push_timeout_secs = 1`（已提交）；远端换成一个只让推送挂住的外部助手（`git fetch`、`git ls-remote` 照常，`git push` 一直不返回）；带 `--continue` 的队列跑一批不带 `test_gaps` 的 PASS 批次：这一批的结论照常是 PASS、队列的退出码照常是 0；journal 里有 1 条 `verdict.push_failed`，`error` 里有 `timed out`；从 `reviewer.finished` 到 `run.finished` 不到 60 秒
- S2 [新] 同样的配置，远端换成一个立刻以失败退出的地址：journal 里有 1 条 `verdict.push_failed`，`error` 里没有 `timed out`——和现在一样
- S3 [新] 直接调用 `src/git.ts` 的 `push`，远端是一个挂住的地址，时限传 200 毫秒：抛出的错误（`GitError`）的信息里有 `timed out` 和 `200`；从调用到抛出不到 10 秒；调用返回之后没有留下那个挂住的子进程
- S4 [新] 用 vitest 的 `vi.mock` 把 `src/follow.ts` 用到的 `push` 换成记录参数、立刻成功的替身；沙箱配置 `push_timeout_secs = 7`；`follow --once`，此时本地有领先、还没推上去的汇报提交：替身收到的那一次（或几次）调用，时限参数都是 7000 毫秒
- K1 [保持] 远端是本地的一个裸仓库、配置里不写 `push_timeout_secs`：推送照常成功，journal 里是 `verdict.pushed`，与现在相同
- K2 [保持] 配置里不写 `push_timeout_secs` 时它是 120 秒（`parseConfig` 读模板配置得到的 `limits.push_timeout_secs` 是 120）；写 0、负数、小数，`parseConfig` 都报错
- K3 [保持] 推送失败之后的做法不变：结论和退出码不受影响；下一次 `collie run` 启动时，journal 里最近一条 `verdict.push_failed.sha` 等于当前 `HEAD` 才补推（v03-b01 起的那几条用例照旧通过）

## 本批次接口

- `src/git.ts` 导出的 `push(cwd, remote, branch)`（现在只是 `git(cwd, ['push', …])`）和跑 git 命令的 `git(cwd, args)`；R2 的调用处在 `src/run.ts`，`follow` 的在 `src/follow.ts` 的 `syncWithRemote`
- 配置：`src/schema/index.ts` 的 `LimitsSchema`（`smoke_max_secs` 是最近加的一个可选项，缺省值在代码里，照它的写法）；`follow` 里已经有 `loadConfig`
- 沙箱里换远端地址：`git(box.root, ['remote', 'set-url', 'origin', …])`；改沙箱配置照以前的办法（`box.read('.collie/collie.toml')`、`box.write`、`box.commitAll`）；立刻失败的远端照 `test/follow.test.ts` 里推送失败的那几条用例
- 只让推送挂住的远端可以用 git 的外部助手写法 `ext::<命令>`：git 先后把 `capabilities` 和 `connect git-receive-pack …`（推送）或 `connect git-upload-pack …`（取、`ls-remote`）两行交给它，它照第二行决定是挂住还是转给对应的 git 命令。这条确实搭不出来的话，在 `MAP.md` 里写明卡在哪，不要凑一条永远通过的用例
- S4 里替身的写法：用 vitest 的 `vi.mock` 把 `src/git.ts` 模块里的 `push` 换成记录参数、立刻成功的替身，别的导出保留原样（`importActual`）；`follow --once` 的搭法照 `test/follow.test.ts` 第一条用例，本地领先的那个提交照它「推送失败」那几条用例的办法造

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b68` | exit 0 |

`test/acceptance/v046-b68/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）。

## 本批次额外禁止

- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；改动 `src/git.ts`、`src/run.ts`、`src/follow.ts`、`src/schema/index.ts` 之外的 `src/` 文件；在模板里加成真的键
- 给 `git fetch`、`ls-remote` 或别的 git 命令加时限（只管 `git push`）；当场重试；改变 12.1 里推送失败之后的任何做法（记账、退出码、补推的条件）
- 时限到了不掐子进程，或者掐掉之后留下挂着的进程
- 为了让测试过而删除或跳过任何测试；点名之外、上面那一句允许的范围之外，改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；在测试结束后留下挂住的子进程；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b68/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b68` 为提交信息单独提交并推送该文件。
