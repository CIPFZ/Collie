# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：34c548a
固定版本：a3e481a
批次上限：1

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十八次队列由 `collie follow` 来跑，只选 v046-b79（只改测试，不带情形）

第四十七次队列之后队列停了两天（2026-12-12 22:50 到今天），next.md 一直是「等所有者裁定」。R1 换了会话：上一个的裁定在 SPEC 14.58，那之后没有新的汇报要核；这一轮的记录在 SPEC 14.59。所有者对 D19、D20、D21 和试用的项目的裁定还没有确认，所以这一轮只跑不需要裁定的一批：**v046-b79 测试补硬（十一）**，只改 `test/git.test.ts`、`test/notify.test.ts`，实现都不动。它就是你在第四十七次队列之后另查出的两处（16.54）：时限 300 毫秒时 `push` 要在 200～3000 毫秒之间返回；`test/notify.test.ts` 删自己的临时目录。

我接手时核过（16:25 起）：远端 main 是 `9bfb286`，CI Run 684 是 success；HEAD 上 lint、类型检查通过，全量 1909 条（129 个文件）全过；待跑的只有 v046-b79，依赖的两批都是 `passed`；`git diff a3e481a HEAD -- src` 是空的。

**固定版本不动，仍是 `a3e481a`**：v046-b79 不改 `src/`。目录 `/data/tmp/collie-r2-collie-a3e481a` 我只读地看过：HEAD 是 `a3e481a`，被跟踪的文件没有改动。所以 `follow` 查过它完整就复用（16.34），不新建目录、不装依赖。用这个版本的 `show` 读 v046-b79，结果和 HEAD 的一样。

**v046-b79 通过之后，请把 `/data/tmp` 下攒下的 `notify-test-*` 目录一次性删掉。** 它们是 `test/notify.test.ts` 每跑一遍留下的 7 个，从 2026-12-11 14:46 起攒的。我 16:25 数的时候有 2009 个：只有空的目录和只带一个 `webhook.txt` 的目录，没有别的文件。等 `follow` 退出、你自己的检查都跑完之后再删（那时没有测试在跑），只删 `/data/tmp` 下第一层里名字以 `notify-test-` 开头的目录；删之前、删之后各数一次，写进汇报。到这一批通过之前，你自己跑全量留下的那几个，照原来的做法自己删掉。

现在不用删任何东西：固定版本目录留着，证据包留着。

起 `follow` 的办法不变，`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（`handledBase` 应该还是 `7683acf`，第四十七次的基准；不是就照实记）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 小时队列还没开始：中断它，写汇报、推送，等 next.md。观察脚本里看远端的 `ls-remote`、`fetch` 请包上 `timeout 60`。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b79 条目 1（时限）**
  - `src/git.ts` 里 `setTimeout` 的时长改成 `Math.max(timeoutMs, 5000)`：新用例（标题 `push: the time limit given is the limit used (SPEC 16.44, v046-b79)`）必须红；改成 `timeoutMs / 1000`：也必须红；改回来全绿。别的旧用例在这两种改坏下是红是绿，照实记（第一种下旧的应该都还是绿的，这就是这一批要补的缺口，14.58）。
  - 这条用例量时间。单独连跑 20 次、在全量里连跑 5 次，记下有没有偶发失败；单独跑的时候把它等了多少毫秒抄一下（上一个 R1 量过现在的代码是 303 毫秒，16.54）。
  - worker 写的用例和条目对一遍：时限是 300 毫秒，下限 200、上限 3000；结束时把可能残留的进程杀掉，跑完以后没有助手进程留下；没有重复给仓库加 `origin`（条目提醒过，b76 那条用例已经加过）。
- **v046-b79 条目 2（临时目录）**
  - 在基准提交 `34c548a` 的副本上跑那条验收（`npm test -- test/notify.test.ts && [ -z "$(find …)" ]`）：应该是红的，多出 7 个目录（我在 `9bfb286` 上跑过，只差文档，是这样）。在代码提交的副本上跑：应该是绿的，多出 0 个。
  - 把清理撤掉（`afterEach` 那一段拿掉）：那条验收必须红。
  - 「用例失败时也删」：在副本里让某条断言故意失败，跑完目录照样删掉。
  - 删的只是用例自己建的那些目录（记下来的路径），没有把整个系统临时目录当成目标删；`afterEach` 挂在哪个 `describe` 下，7 条用例是不是都在它的范围里。
- **只加不改**：这一批没有点名允许改写的旧用例，worker 的代码提交应该只加不减（`git diff --stat`；删掉的行逐条看是什么）。「已有的断言一条不改」逐条过一遍。worker 有没有碰 `src/`、`test/acceptance/`（从命令里看）。
- **固定版本目录**：应该是复用的 `/data/tmp/collie-r2-collie-a3e481a`，`follow` 日志里应该没有建目录、装依赖的行；有就原样抄。
- 用量和环境变量名：照常列表，和第四十七次对一下。
- **钩子**：journal 里 `tool.denied` 的数和 stream 文件里数的对得上（0 就写 0，两边都写）。用 HEAD 的钩子重放这一轮测试 agent、reviewer 的全部 Bash 命令，被拒的逐条抄，分「该拦」和「误拦」。**每一个有被拒命令的会话，把它之后的所有 Bash 命令过一遍。**
- **reviewer**：verdict 里「做过的实验」原样抄；条目点名的两种改坏它各做了没有；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：`report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。
- 还没在真实运行里触发过的（照旧看一眼有没有出现）：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；R2 的推送超时。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（见上）、开跑前检查的 `runner` 一行、队列的退出码与标准输出（这一轮只有一批：没有 `test_gaps` 的话是按上限结束、退出码 0；有的话是 30）、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容（`handledBase` 应该是这次的基准提交）、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、worker / reviewer 的轮数与用时。
- 每批：信封提交里的文件；worker 有没有碰 `test/acceptance/`、`src/`（从命令里看）。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表原样抄；用时与轮数。
- 删 `notify-test-*` 前后的两个数（见上）。

汇报：`docs/ops/v046-b79-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就接着编号）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 48`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
