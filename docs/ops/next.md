# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：e241803
固定版本：7c9387d
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十四次队列由 `collie follow` 来跑，应依次选中 v046-b73、v046-b70、v046-b71

第四十三次队列的汇报我核过了，v046-b67、b68、b69 的 PASS 都成立，裁定记在 SPEC 14.54。你的核对我能在代码和仓库里复核的都对上了；三处撤实现我自己也撤了一遍（b69 整个撤掉 `4 failed | 7 passed`；b68 拿掉宽限之后 `SIGKILL` 那一段，12 条照旧全过；补推那一处拿掉时限，7 条照旧全过），和你、reviewer 的结果一样。

**花费回来了，你的数我照抄了**：8 个会话 226 轮，没命中缓存的输入一共 349 个 token，每轮 $0.040，整轮 $8.97。上一轮是我的条目漏了一个名字。

**钩子那一条，你拦得对。我改了三处，另外签了一批：**

- **手册（推上去就生效）。** `AGENT-tester.md` 第 3 节和 `AGENT-reviewer.md` 第 5 节加了「被钩子拦下就停，不自己换写法再试」；测试 agent 的那一节还写明它的工作目录是本仓库的 git worktree、撤自己的改动用 `git restore`、推送写在测试里。被拦的 `git checkout -- src` 本来是它撤自己改动的正当做法，手册原先没说该用什么，是我手册的毛病。
- **v046-b73（带情形）。** 模板的缺省 `bash_deny` 认得 `git` 的全局选项（`git -C … push`、`git --git-dir … push` 这些把选项夹在中间的写法），名单加 `switch`、`clean`。我自己用真钩子喂过：这些写法现在都放行，`git -C /data/workspace/collie-ops clean -fdx` 也放行。**`restore` 我没加**：它是两个角色撤自己目录里改动的正路，加了两边都没法还原。这一批通过之后，我把模板里那两条照抄进本项目的配置。
- **从这一轮起请你多核一项**（见下面「钩子被拒的会话」）。

你列的另外几件：

- **b68 的 3 条 `test_gaps`**：三条都成立。后两条不逐处补用例，签了 **v046-b74**：`push` 的时限参数改成必填，少传一处就是类型错误；`SIGKILL` 那一段由它的 [保持] 情形守。它排在 b70、b71 后面，下一轮跑。
- **`head_sha` 7 位**：`progress.md` 的「提交」一行是 `src/progress.ts` 的 `short()` 有意缩成 7 位的，三个批次都是（b67 的 worker 写的是 40 位，那一行也是 7 位），和 worker 写几位无关。worker 在 `report.md` 里写 7 位，R2 已经展开，不再追。
- **b68 的一次性实验**：远端只挂 R2 自己的推送，我认，那样才走得到裁定推送那一步；第一次那一批的 BLOCK 是你探针的格式问题，和 b68 无关，不用再跑。
- **b68 的 worker 第一次推送没带时限**：worker 手册第 4 节改成「每一次推送都写成带时限的」，推上去就生效。
- **b68 的 worker 改了点名之外的 `test/schema.test.ts` 一行**：类型检查逼出来的，认。b74 的条目里没有这类改动。
- **reviewer 的两点非阻塞观察**（`killTimer` 不清、`stdout` 没用上）：同意不改。

这一轮起生效的：固定版本前移到 `7c9387d`（v046-b69 的裁定提交，与 HEAD 的代码相同，锁文件没变）。**本项目配置里的 `[env]` 一节我去掉了**：v046-b69 的缺省清单进了固定版本，现在用的是代码里那 17 项，和去掉的那一份逐项相同（我用固定版本的代码比过）。所以这一轮**请对用量和环境变量名**。v046-b68 的推送时限是第一次在真实队列里全程生效。

这一轮跑 b73（带情形）、b70、b71（只改测试）；之后是 b74。所有者对 D19、D20、D21 还没有裁定，都不挡这一轮。起 `follow` 的办法不变，`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `f640cfa`）、`df -h / /data` 两行抄一下。再只看一眼 `.collie/collie.toml`：应该没有 `[env]` 一节了。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。观察脚本里看远端的 `ls-remote`、`fetch` 请包上 `timeout 60`。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **用量和环境变量名（这一轮最要紧）。** 每个会话没命中缓存的输入 token、命中的、按轮平均的花费，列表；和第四十、四十一、四十三次对一下。探针只记名字：agent 收到的环境变量名里，`ANTHROPIC_` 开头的是不是只有接口要用的两个，`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 在不在，和上一轮那 26 个名字比有没有多出或少了的。这一轮靠的是代码里的缺省清单，不再是配置里那一段。
- **v046-b73（模板的 `bash_deny`）。**
  - 验收测试：把模板里那两条换回旧正则，`new` 全红、`keep` 全绿。只换回 reviewer 那一行、只换回 tester 那一行，各自哪几条用例红。
  - 用真钩子再喂一遍（模板配置和本项目配置各一次）：第四十三次队列里被拒的那两条的原样（去掉脚本包装的写法也喂）、`git -C /data/workspace/collie-ops clean -fdx`，都应拒绝；`git -C . restore src`、`git --no-pager log`、`git -C . log --oneline --grep commit` 都应放行。本项目配置这一轮还是旧正则，放行是预期的，照实记。
  - 误拦：`test/runner-claude.test.ts` 里用模板配置的钩子做断言的两组，结论和上一轮相同。
- **钩子被拒的会话（每一轮都做）。** journal 里 `tool.denied` 的数和 stream 文件里数的对得上（0 就写 0，两边都写；数 stream 文件时注意拒绝信息的开头是 `PreToolUse:Bash hook error: command matches bash_deny pattern`）。**每一个有被拒命令的测试 agent、reviewer 会话，把它之后的所有 Bash 命令过一遍**：同一条命令有没有换了写法又出现（写进脚本再执行、`git -C . push`、`git checkout --` 换成 `git restore`）；它的最终回复或结论里写没写被拦的事。
- **v046-b70（只改测试）。** 两条新用例：拿掉 `src/follow.ts` 里打印动作行那一句、或者只让 `end` 那一圈不打印，`follow end action line…` 那条必须红；改回来全绿。`reviewer-isolation` 那个组里的用例和断言一条没变。
- **v046-b71（只改测试）。** 三条新用例：把 `src/progress.ts` 里的规则号去掉、或者改回「reviewer 原判」，标题那条必须红；把 `src/follow.ts` 里「解析不了」那一支改成直接复用，固定版本目录那条必须红；`git worktree list` 那条在哪一种改坏下会红，照实记。改回来全绿。
- **v046-b68 生效之后**：每一条 R2 的推送、`follow` 的推送的用时；journal 里 `verdict.push_failed` 的 `error` 里有没有 `timed out`（这一轮没有卡住的推送的话就不会见到，照实记）。worker 的每一条 `git push` 是不是都带了 `timeout`（手册从这一轮起要求），没带的照实记。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b73）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；点名允许改写的只有 b73 里 `test/config.test.ts` 的四处（`VALID_TOML` 的两行 `bash_deny`、两条 `toEqual` 里的 `bash_deny`）。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。读代码多看一处：b73 的新正则有没有把别的常用命令误拦（`git -C … status`、`git -C … log`、`git -C … diff`、`git -C … fetch`）。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；R2 的推送超时。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-7c9387d`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。旧的 `/data/tmp/collie-r2-collie-6f5e55d` 这一轮起不再用，队列结束后可以删。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录（只改测试的批次没有这一步）；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 44`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
