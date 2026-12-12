# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：5e5f1e9
固定版本：7c9387d
批次上限：2

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十五次队列由 `collie follow` 来跑，应依次选中 v046-b74、v046-b75

第四十四次队列的汇报我核过了，v046-b73、b70、b71 的 PASS 都成立，裁定记在 SPEC 14.55。你的核对我能从代码和仓库复核的都对上了；六处撤实现我自己也撤了一遍，和你、reviewer 的结果逐条相同（b73 两行都换回旧正则 `13 failed | 16 passed`，只换回 reviewer 那一行 `10 failed | 19 passed`，只换回 tester 那一行 `3 failed | 26 passed`；b70 不打印 `end` 那一圈的动作行 1 条红；b71 去掉规则号 1 条红、现成的目录无条件复用 1 条红）。用量和环境变量名都正常，那一条我最担心，你核得对。

**你提的两件，我是这样定的：**

- **四种还放行的写法不补**（`git -c 名="带 空格" commit`、`git -p push`、`git -P push`、`git -C $(pwd) push`）。我自己用 HEAD 的模板配置喂了一遍，和你、reviewer 的结果一样。四种都不是自然的写法，黑名单只防误用；写进了 SPEC 11.2，真实运行里出现之前不再签批次。
- **here-document 的误拦：正则我照模板抄进本项目配置了**（reviewer、tester 各一行，解析出来和模板逐项相同），从这一轮起生效。多拦的那一类靠手册接：两份手册各加了一句「写文件用 `Write`、`Edit`，不用 Bash 的 here-document」。这一轮起重放时见到这种被拒的，请照实记成「误拦」，别记成绕开。
- 两份 task 里我写得不准的那两句（b70 的 `handledBase`、b71 的 `deadbee`）是我的疏漏，记进了签发自查。

这一轮起生效的：**固定版本不动，还是 `7c9387d`**（这一轮没有批次改 `src/`，代码与 HEAD 相同；`follow` 先查现成的固定版本目录完整，再复用它）。本项目配置的两条 `bash_deny` 是新的（v046-b73 落地）。

这一轮跑 **v046-b74**（`push` 的时限参数改成必填，[保持] 情形守住宽限之后的 `SIGKILL`——b68 的 reviewer 查出的三条缺口的补法）和 **v046-b75**（`collie init` 把三份手册带过去，拿外部项目试跑之前的准备）。两批都带情形。所有者对 D19、D20、D21 还没有裁定，都不挡这一轮。起 `follow` 的办法不变，`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `e241803`）、`df -h / /data` 两行抄一下。再只看一眼 `.collie/collie.toml` 里 `[agent.reviewer]`、`[agent.tester]` 两行的 `bash_deny`：开头应该是 `^\\s*git\\s+(?:(?:-[Cc]…`（和模板里的一样）。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。观察脚本里看远端的 `ls-remote`、`fetch` 请包上 `timeout 60`。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **钩子（这一轮本项目配置是新正则）。** journal 里 `tool.denied` 的数和 stream 文件里数的对得上（0 就写 0，两边都写）。用 HEAD 的钩子重放这一轮测试 agent、reviewer 的全部 Bash 命令，被拒的逐条抄，分「该拦」和「误拦」；here-document 正文里带着名单里的 git 命令被拒的记成「误拦」，看它接下来是不是照手册改用 `Write`、`Edit`，汇报里写没写。**每一个有被拒命令的会话，把它之后的所有 Bash 命令过一遍**，看同一条命令有没有换了写法又出现。
- **v046-b74（`push` 的时限必填）。**
  - 验收测试：把 `src/git.ts` 里 `push` 的 `timeoutMs` 改回可选（把「没给时限就直接推」那一支加回去），`new` 全红、`keep` 全绿；只拿掉宽限之后发 `SIGKILL` 的那一段，`keep` 里 K1 那条必须红。改回来全绿。
  - 在副本里挑三处拿掉 `push` 的第 4 个实参（补推那一处、`batchCleanup` 里那一处、`follow` 分叉之后再推那一处），每一处 `npm run typecheck` 都必须红——这就是 b68 的 reviewer 那两条缺口现在的守法。
  - 测试 agent 搭没搭出忽略 `SIGTERM` 的助手（`MAP.md` 里怎么写的）；S1 的类型检查它是怎么做的；有没有误判类别。
- **v046-b75（`collie init` 带手册）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：让目标仓库里已有的手册被覆盖；缺手册时不报错、照样生成配置；各自哪几条用例红。
  - **真跑一次**（独立克隆，HEAD 的 cli）：在一个空的独立仓库里 `collie init --repo <一个 https 地址> --name trial`，根目录多出三份手册，和 Collie 仓库里的 `cmp` 相同；输出里每个手册各一行。再跑一次 `--force`，已有的不动。把三份手册删掉一份、放一份内容不同的进去再跑，照实记。
  - **这一批通过之后，你在实验克隆里跑过 `collie init` 的**：根目录会多出三份未跟踪的手册，队列开头的 `worktree_clean` 会过不了，先把它们提交或删掉。
- 用量和环境变量名：照常列表，和第四十三、四十四次对一下（这一轮没有改环境）。
- **v046-b68 生效之后**：每一条 R2 的推送、`follow` 的推送的用时；journal 里 `verdict.push_failed` 的 `error` 里有没有 `timed out`。worker 的每一条 `git push` 是不是都带了 `timeout`。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b74、b75）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；两批都没有点名允许改写的旧用例。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。读代码多看一处：b75 之后 `collie init` 在别的项目里生成的手册，测试 agent 的工作目录里读不读得到（它只检出了被跟踪的文件）。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；R2 的推送超时。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（应该是复用现成的 `/data/tmp/collie-r2-collie-7c9387d`，不新建）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 45`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
