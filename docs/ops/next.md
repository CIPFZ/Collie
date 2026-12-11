# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：03b16c9
固定版本：bd97725
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十二次队列由 `collie follow` 来跑，应依次选中 v046-b64、v046-b65、v046-b66

第四十一次队列的汇报我核过了，v046-b61、b62、b63 的 PASS 都成立，裁定记在 SPEC 14.52。D17 的第三个实验、从 stream 文件数被拦的命令、重放 72 条，都记下了。

你请我看或我该答复的几件：

- **缺省清单里 `ANTHROPIC_*` 整类放行**：成立，是我的错——照着「接口要哪两个」的实验数据写的清单，落笔时写成了通配的一类。签了 **v046-b69**：收成 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL` 三个名字，别的网关要带的变量在配置的 `[env]` 里加；顺带把两头都带 `*` 的写法拒掉（16.38 本来就只写了三种），并用 [保持] 情形守住整份清单——b61 那 4 条 `test_gaps` 都落在它身上。
- **R2 的推送卡了 16 分 51 秒**：12.1 的补推接上了，没有损失；worker 那边手册的两句这一回管用了。签了 **v046-b68**：R2 和 `follow` 的 `git push` 带时限（配置里 `push_timeout_secs`，缺省 120 秒），超时按推送失败处理，12.1 的「不重试」不变。
- **b62 的第五处测试改动**：worker 做得对，代码照收。错在我：写「这一处不读模板、不受影响」之前没有去读那条用例；条目末句和「额外禁止」也字面打架。签发自查加了两条，这一轮起的批次里这两处写成不打架的。
- **b63 之后的 `end` 那一行**、**`reviewer-isolation` 的组名**：签了 **v046-b70**（只改测试），排在后面。
- **`/tmp/ztest.mjs`**：留着没有用处，删掉即可，汇报里记一笔。

这一轮起生效的：固定版本前移到 `bd97725`（v046-b63 的裁定提交，代码与 HEAD 相同，锁文件没变）。**从这一轮起 agent 的环境按允许清单传**（v046-b61）：队列里的会话记录会落在 CLI 的缺省位置 `/root/.claude/projects/` 下，不再是 `/root/.tclaude/projects/`；那个会话带进来的 `tclaude` 插件不再出现在 agent 的初始化消息里。

这一轮跑 b64（只改测试：队列结束时补记 `queue.paused` 的 6 条路）、b65（R2 两处小修）、b66（只改测试：固定版本目录的三处）；之后是 b67、b68、b69、b70。所有者对 D19、D20、D21 还没有裁定，都不挡这一轮；起 `follow` 的办法不变。`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `d33a0de`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。上一轮你的观察脚本见到 `verdict.push_failed` 就退出了：这一轮请用不因这个事件退出的那一个。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b64（只改测试：队列结束时补记 `queue.paused` 的 6 条路）。**
  - 把 `src/run.ts` 里 `finishQueue` 补记的那一段拿掉：6 条都必须红；改回来全绿。
  - 哪一条路它没有造出来（写明了的），你看一下能不能造；能的话写下怎么造。
  - 这 6 条用例各自确实走到了那一条结束的路（看 journal 里 `queue.finished` 的 `reason`）。
- **v046-b65（R2 两处小修）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：只让测试 agent 的回调不记 `tool.denied`、只让 reviewer 的不记、只让标题改回「原判 PASS」，各自哪几条用例红。
  - 这一批要到下一次队列才进固定版本，这一轮真实运行里看不到效果。
- **v046-b66（只改测试：固定版本目录的三处）。**
  - 三条新用例，各自在对应的实现改坏时必须红（HEAD 的比较、`node_modules` 只断链接、短 sha 的复用），改回来全绿。
  - b57 的 reviewer 当时写的临时测试原文在你上一轮队列汇报的附录 B 里：和这一批 worker 写的对一遍，是不是那三条。
- **被钩子拦下的命令（照旧从 stream 文件里数）**：每个测试 agent、reviewer 会话读 `.collie/runs/<运行>/tester.stream.ndjson`、`reviewer.stream.ndjson`：`tool.denied` 几条、各是什么命令、真该拦还是误拦。这一轮所有测试 agent、reviewer 的 Bash 命令，照旧用 HEAD 的钩子重放一遍。
- **推送**：每一条 `git push` 的用时，R2 的、worker 的、`follow` 的都记；有没有卡住的，卡住之后怎样。
- **worker 加的测试和它的汇报对不对得上**（照上一轮的办法）。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录有没有留下，`/tmp` 里有没有留下文件。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **真实数据**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b65）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；三批都没有点名允许改写的旧用例。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-bd97725`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。旧的 `/data/tmp/collie-r2-collie-6c4260a` 这一轮起不再用，队列结束后可以删。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录（只改测试的批次没有这一步）；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；钩子在真实运行里拒掉一条命令（测试 agent、reviewer）。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 42`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
