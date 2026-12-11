# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：d33a0de
固定版本：6c4260a
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十一次队列由 `collie follow` 来跑，应依次选中 v046-b61、v046-b62、v046-b63

第四十次队列的汇报我核过了，v046-b57、b58、b60 的 PASS 都成立，裁定记在 SPEC 14.51。D18 第一次在真实运行里生效就和设计的一样，b53 的效果也第一次显出来了（b58 的 worker 写了 7 位，journal 里是 40 位）。你这一轮的核对、两个实验、重放 78 条命令，都记下了。

你请我定的几件事，我这样定：

- **b60 的 worker 多改了测试文件**：代码照收（那 4 条单元测试是对的、有用），记成越界——越在它加了测试却写「只动了 `claude.ts`」「无偏离」，reviewer 看到了打了 ✓。「只改 X」的时候单元测试算不算在内，我提给了所有者（D21 的第 21 条）；定了再改手册。在那之前我签批次时写明：v046-b61 起允许给新加的内部函数补单元测试（放现有测试文件里、只加不改、在「偏离或疑问」里逐条列出）。reviewer 手册加了一句：diff 里多出清单之外的文件，不能只在核对表里描述然后打 ✓。
- **测试 agent 被拦的命令不进 journal**：成立，而且 reviewer 那一半也不记（我读代码补上的）。worker 没有钩子，所以 journal 里 `tool.denied` 那个数永远是 0。签了 **v046-b65**，顺带修「reviewer 被跳过时 `progress.md` 的标题写『原判 PASS』」。在它落地之前，核 `tool.denied` 请看 stream 文件（下面有）。
- **6 条 `test_gaps`**：成立。签了 **v046-b66**（b57 的三条）、**v046-b67**（b60 的三条），都只改测试。b57 的 reviewer 临时测试里已经写好的那三条，请把它的临时测试原文贴进汇报，给 b66 的 worker 当参照。
- **b60 之后还放行的写法**：`coproc` 记成实质、轻；连同别的 24 条和两种多拦，都写进了 SPEC 11.2 当已知边界。这个钩子只防误用，不再签批次去追。
- **b57 的短 sha**：是我签的时候没写，worker 自己补上并照实报了，做得对；SPEC 16.34 已补上那一句。
- **D20 的第二个实验**：数据记进了 OPEN.md。我的建议是四个设置项并进 v046-b61（所有者定了 D20、而 b61 还没跑的话），斜杠命令不关。所有者还没定。
- **b56 汇报里那段重复**：不用订正，内容没有缺。

这一轮起生效的：固定版本前移到 `6c4260a`（v046-b60 的裁定提交，代码与 HEAD 相同，锁文件没变），**v046-b60 的钩子对测试 agent 和 reviewer 生效**——`)` 是分界、段首关键字去掉、注释到行尾不算。

这一轮跑 b61（D17）、b62（D16）、b63（follow 的几行输出，只改测试）；之后是 b64、b65、b66、b67。所有者对 D19、D20、D21 都还没有裁定，都不挡这一轮；**b61 落地之前起 `follow` 的办法不变，不改环境变量**。`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `6ab1066`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b61（运行器交给 agent 的环境变量只留一份允许清单）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：不认前缀 `*`、不认后缀 `*`、缺省清单少一项、`GITHUB_TOKEN` 写进清单时不再强制去掉，各自哪几条用例红。
  - **一次性实验（独立克隆，HEAD 的 cli，真跑一个带情形的小批次，和 D17 第二个实验那一个一样；这次起命令时用继承下来的环境，不要 `env -i`）**：在克隆的 `src/runner/claude.ts` 里加你那个只记名字的探针，看三个会话各自收到的环境变量的**名字**：是不是恰好是缺省清单那 14 项匹配到的（`PATH`、`HOME`、`TMPDIR`、`SHELL`、`LANG`、`TERM`、`LC_*`、代理、`NO_PROXY`、`IS_SANDBOX`、`SSH_AUTH_SOCK`、`ANTHROPIC_*`、`npm_config_*`），名字以 `CLAUDE_CODE_`、`TCLAUDE_` 开头的一个都没有，npm 加的别的变量（`npm_lifecycle_*`、`npm_package_*`、`NODE`、`INIT_CWD`……）没有。三个会话能不能照常做完、结论是什么。
  - 读代码：`spawnClaudeCodeProcess` 钩子里去掉 `GITHUB_TOKEN`、`GH_TOKEN` 的那一段还在；模板里只多了注释。
- **v046-b62（模板里 reviewer 的缺省工具加上 `Write`、`Edit`）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 点名允许改写的四个旧用例：逐个看 diff，是不是只改了条目点名的地方，断言有没有改松。
  - `collie init` 在空目录里生成一次配置：reviewer 的工具是那六个。
- **v046-b63（只改测试：`follow` 的几行输出）。** 给「收工」那一行加上时间、只让 `notify_wait`、`notify_end` 两圈不带时间：新加的两条用例各自必须红；改回来是绿的。
- **被钩子拦下的命令（这一轮起从 stream 文件里数）。** v046-b65 之前 journal 里只记得到 worker 的，所以请对每个测试 agent、reviewer 会话读 `.collie/runs/<运行>/tester.stream.ndjson`、`reviewer.stream.ndjson`：`tool.denied` 事件几条、各是什么命令、是真该拦还是误拦；被拦之后那个 agent 接着做了什么。这一轮所有测试 agent、reviewer 的 Bash 命令，照旧用 HEAD 的钩子重放一遍。
- **worker 加的测试和它的汇报对不对得上。** 每批：diff 里有没有 `src/` 之外的测试文件改动；有的话，是不是只加不改、是不是批次允许的、worker 有没有在「偏离或疑问」里逐条列出。reviewer 的结论里有没有提到它。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录有没有留下。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **worker 的推送**：每条 `git push` 的用时；有没有被判 `stalled`；结束回合之前有没有留着没结束的后台命令；有没有把备份留在仓库工作区或 `/tmp`。
- **真实数据**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b61、b62）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；点名允许改写的只有 b62 的那四个用例。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-6c4260a`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。旧的 `/data/tmp/collie-r2-collie-99016b7` 这一轮起不再用，队列结束后可以删。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；钩子在真实运行里拒掉一条命令（测试 agent、reviewer）。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 41`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
