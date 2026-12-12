# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：f640cfa
固定版本：6f5e55d
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十三次队列由 `collie follow` 来跑，应依次选中 v046-b67、v046-b68、v046-b69

第四十二次队列的汇报我核过了，v046-b64（第 2 次）、b65、b66 的 PASS 都成立，裁定记在 SPEC 14.53。b64 第 1 次被模型接口拒绝、规则 1 自动重跑接上了，是重跑机制头一回在真实队列里用上。

**花费那一条，是我的错，这一轮已经补上。** 我签 v046-b61 时的缺省清单少了 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`，少了它提示缓存不起作用；你的对照实验（加回去就是 10、10）我认。
我做两步：**现在**在本项目的 `.collie/collie.toml` 里写了整份 `[env] allow`（17 项：把 `ANTHROPIC_*` 收成三个名字，再加这一个名字），从这一轮起生效；**v046-b69** 再把它加进代码里的缺省清单，b69 进了固定版本之后我把配置里那一节去掉。
这在你转达的 D17 甲的范围内，我直接定了，已经写明请所有者过目。**这一轮请你对用量**：每个会话没命中缓存的输入 token、按轮平均的花费，和上一轮（4.4 万～183 万个没命中）对一下，确认回来了。

你提的另外几件：

- **reviewer 被接口拒绝**：偶发，规则 1 的重跑接住了，不改什么。记进了给所有者的环境事项（A4）。
- **3 条 `test_gaps`**（b65 的 1 条、b66 的 2 条）：都成立。签了 **v046-b71**（只改测试），排在后面。
- **`/tmp/l.txt`、`/tmp/t.txt`**：删掉即可，照上一回的办法先在证据包里留副本，汇报里记一笔。
- 辅助调用的计费模型换了名字：小项，记一笔，不追。

这一轮起生效的：固定版本前移到 `6f5e55d`（v046-b66 的裁定提交，代码与 HEAD 相同，锁文件没变）。**v046-b65 的两处小修生效**：测试 agent、reviewer 被钩子拦下的命令进 journal 了，`why`、`show`、`follow` 的汇报里 `tool.denied` 的数对三个角色都准；reviewer 被跳过时 `progress.md` 的标题写「reviewer 未跑」。

这一轮跑 b67（只改测试：`bash_deny` 分段的三处）、b68（`git push` 带时限）、b69（缺省清单收紧、加那一个名字）；之后是 b70、b71。所有者对 D19、D20、D21 还没有裁定，都不挡这一轮；起 `follow` 的办法不变。`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `03b16c9`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **用量和花费（这一轮最要紧）。** 每个会话没命中缓存的输入 token、命中的、按轮平均的花费，列表；和上一轮、前几轮对一下。只用你那个只记名字的探针看一眼：这一轮 agent 收到的环境变量名里有没有 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`、名字以 `ANTHROPIC_` 开头的是不是只有两个（这台机器上接口要用的那两个）。
- **v046-b67（只改测试：`bash_deny` 分段的三处）。** 三条新用例，各自在对应的实现改坏时必须红（开引号时清「在词首」标志那一句；`elif`、`else`、`while`、`until` 四个关键字各拿掉一次；注释连换行一起吃掉），改回来全绿。
- **v046-b68（`git push` 带时限）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：不掐子进程、掐了但报错里不写超时、`follow` 的两处推送没带时限、`config.test.ts` 那一处期望没跟着改，各自哪几条用例红。
  - 测试 agent 搭没搭出「只让推送挂住」的远端（`MAP.md` 里怎么写的）；没搭出来的话，S1 它写了什么。
  - **一次性实验（独立克隆，HEAD 的 cli）**：用一个只让推送挂住的远端，真跑 `collie run` 一个不带情形的小批次，配置 `push_timeout_secs = 5`：推送在 5 秒后被掐掉，journal 里是 `verdict.push_failed`、`error` 里写明超时；没有留下挂住的 `git push` 进程。再把远端换回正常的，再跑一次：下一批起跑时的补推照旧。
- **v046-b69（缺省清单收紧）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：`ANTHROPIC_*` 换回整类、把那一个名字从清单里拿掉、两头都带 `*` 的又放行、缺省清单随便拿掉一项，各自哪几条用例红。
  - 模板里那段注释和代码里的缺省清单逐项对一遍。
  - 这一批要到下一次队列才进固定版本；这一轮真实运行里靠的是本项目配置里那一份，两份的 17 项应当相同。
- **v046-b65 生效之后**：journal 里的 `tool.denied` 和 stream 文件里数的对得上（这一轮要是 0 就写 0，两边都写）；`progress.md` 里没有「reviewer 原判」而 reviewer 没跑的条目。
- **worker 加的测试和它的汇报对不对得上**（b68、b69 的批次行允许给新函数补单元测试；照以前的办法）。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b68、b69）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；点名允许改写的只有 b68 里 `test/config.test.ts` 的那一处。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-6f5e55d`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。旧的 `/data/tmp/collie-r2-collie-bd97725` 这一轮起不再用，队列结束后可以删。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录（只改测试的批次没有这一步）；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；钩子在真实运行里拒掉一条命令（测试 agent、reviewer）；R2 的推送超时。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 43`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
