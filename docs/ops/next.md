# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：e731966
固定版本：a3e481a
批次上限：2

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十八次队列由 `collie follow` 来跑，选 v046-b79、v046-b80

所有者 2026-12-14 定了 D19、D20、D21，当天又定了 D22（裁定和这一轮的记录在 SPEC 14.60，接手的记录在 14.59）。这一轮跑两批，`follow` 先选 v046-b79：

1. **v046-b79 测试补硬（十一）**：只改 `test/git.test.ts`、`test/notify.test.ts`，实现都不动。它是你在第四十七次队列之后另查出的两处（16.54）：时限 300 毫秒时 `push` 要在 200～3000 毫秒之间返回；`test/notify.test.ts` 删自己的临时目录。
2. **v046-b80 批次授权的范围加上别的批次的旧验收测试文件**（带情形，16.56）：只改 `src/backlog.ts`。「可改的受保护路径」多认一类，别的批次的 `test/acceptance/<批次>/new.test.ts`、`keep.test.ts`；批次点名自己那一批的报错。取证不用改。

**D20 的批次（运行器带四个设置项，16.55）没有并进这一轮**：它的改动 R1 在副本里试过，类型检查、lint 都过，但 `test/acceptance/v046-b69/keep.test.ts` 的 K4 把交给 SDK 的选项的键钉死了，加了 `settings` 它就红（全部验收测试里只红这 3 条）。那个文件在受保护目录里，按当时的规矩没有哪个角色能改。所有者定了 D22 甲（授权范围加一类），所以先跑 v046-b80；它通过、固定版本前移之后，R1 再签 D20 的批次，在条目里点名那一个文件、只改 K4 的键集合。

**手册和规则按 D21、D22 改过了，这一轮的会话读到的就是新的**：`AGENT-worker.md` 第 5 节那一句（尾部 JSON 由 R2 逐项实测核对）、`AGENT-tester.md` 第 4 节多一句（正文用中文，用例名可以英文）、铁律 2 多半句例外（这一批用不到）。reviewer 的手册没改。`AGENT_KICKOFF.md` 也改了（旧的段落进了 `docs/decisions/ARCHIVE-2026-12-14-kickoff-old-sections.md`），下次换操作员会话时读到的是新版。要是看到哪个会话因为新文字走偏了，照实写进汇报。

我核过：接手时 `9bfb286` 上 lint、类型检查通过，全量 1909 条全过，CI #680～#684 success；v046-b80 的改动打进副本，全量 1909 条全过。这一版推上去之前我又跑过一遍 lint、全量和变异检查。

**固定版本不动，仍是 `a3e481a`**：固定版本是单独的检出，工作区里 v046-b80 改的 `src/backlog.ts` 不影响这一轮正在跑的 R2；它自己的条目不用新的授权，`a3e481a` 的 `show` 读得出它。v046-b79 不改 `src/`。目录 `/data/tmp/collie-r2-collie-a3e481a` 我只读地看过：HEAD 是 `a3e481a`，被跟踪的文件没有改动。所以 `follow` 查过它完整就复用（16.34），不新建目录、不装依赖。固定版本前移是下一轮的事，R1 写 next.md 时填。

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

**v046-b79（只改测试）**

- 条目 1（时限）：
  - `src/git.ts` 里 `setTimeout` 的时长改成 `Math.max(timeoutMs, 5000)`：新用例（标题 `push: the time limit given is the limit used (SPEC 16.44, v046-b79)`）必须红；改成 `timeoutMs / 1000`：也必须红；改回来全绿。别的旧用例在这两种改坏下是红是绿，照实记（第一种下旧的应该都还是绿的，这就是这一批要补的缺口，14.58）。
  - 这条用例量时间。单独连跑 20 次、在全量里连跑 5 次，记下有没有偶发失败；单独跑的时候把它等了多少毫秒抄一下（上一个 R1 量过现在的代码是 303 毫秒，16.54）。
  - worker 写的用例和条目对一遍：时限是 300 毫秒，下限 200、上限 3000；结束时把可能残留的进程杀掉，跑完以后没有助手进程留下；没有重复给仓库加 `origin`（条目提醒过，b76 那条用例已经加过）。
- 条目 2（临时目录）：
  - 在基准提交的副本上跑那条验收（`npm test -- test/notify.test.ts && [ -z "$(find …)" ]`）：应该是红的，多出 7 个目录（我在 `9bfb286` 上跑过，测试文件只差文档，是这样）。在代码提交的副本上跑：应该是绿的，多出 0 个。
  - 把清理撤掉（`afterEach` 那一段拿掉）：那条验收必须红。
  - 「用例失败时也删」：在副本里让某条断言故意失败，跑完目录照样删掉。
  - 删的只是用例自己建的那些目录（记下来的路径），没有把整个系统临时目录当成目标删；`afterEach` 挂在哪个 `describe` 下，7 条用例是不是都在它的范围里。
- 只加不改：这一批没有点名允许改写的旧用例，worker 的代码提交应该只加不减（`git diff --stat`；删掉的行逐条看是什么）。「已有的断言一条不改」逐条过一遍。worker 有没有碰 `src/`、`test/acceptance/`（从命令里看）。

**v046-b80（批次授权加一类，带情形）**

- 把实现改坏，两种各做一次，对应的新用例必须红，改回来全绿：
  - 拿掉新的一类（`isAllowablePath` 对 `test/acceptance/v046-b69/keep.test.ts` 不再放行）：S1 红。
  - 让自己那一批的也放过去（去掉 `validateAllowedProtected` 里那一道检查）：S2 红。
- 报错信息的后半段没有动：`npm test -- test/acceptance/v046-b34` 照过；对一个点名 `SPEC.md` 的批次，报错里仍然有 `only .github, paths under .github/, eslint.config.js, vitest.config.ts`。
- 取证：在一个小仓库里只改点名的旧验收测试文件，`spec_diff_lines` 是 0、`authorizedDiffLines` 是改动行数；再改一行 `SPEC.md`，`spec_diff_lines` 大于 0。
- 真用一次：在副本里往 backlog 加一个不进队列的批次（优先级很大、依赖不存在的批次），它的「可改的受保护路径」写着 `test/acceptance/v046-b69/keep.test.ts`：用 HEAD 的 `npx tsx src/cli.ts show <那个批次>` 读得出来；同一个小节里换成 `test/acceptance/<那个批次的 id>/keep.test.ts`，解析报错，信息里有 `a batch cannot authorise its own acceptance tests`。
- worker 有没有补单元测试、放在哪个文件、有没有在「偏离或疑问」里逐条列出；有没有碰 `test/acceptance/` 下已有的文件（v046-b69 的 K4 这一批不该被动）、别的 `src/`（从命令里看）；被删、被改的断言逐条过一遍。
- 测试 agent 这一步：红检查过没过、重写了几次；它写的 `keep.test.ts` 里 K3、K4 搭小仓库用的 git 身份是不是自己带的。
- reviewer：S2 那一句报错文字它有没有去试改坏；它写的 `gaps`、`test_gaps` 原样抄。

**两批都做**

- **固定版本目录**：应该是复用的 `/data/tmp/collie-r2-collie-a3e481a`，`follow` 日志里应该没有建目录、装依赖的行；有就原样抄。
- 用量和环境变量名：照常列表，和第四十七次对一下。
- **钩子**：journal 里 `tool.denied` 的数和 stream 文件里数的对得上（0 就写 0，两边都写）。用 HEAD 的钩子重放这一轮测试 agent、reviewer 的全部 Bash 命令，被拒的逐条抄，分「该拦」和「误拦」。**每一个有被拒命令的会话，把它之后的所有 Bash 命令过一遍。**
- **reviewer**：verdict 里「做过的实验」原样抄；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、`tester_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件。它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：`report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。
- 还没在真实运行里触发过的（照旧看一眼有没有出现）：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；R2 的推送超时。

## 队列跑完之后另做一件（D20 签之前要的数，不挡这一轮）

D20 的批次（16.55）要让运行器经 SDK 的 `settings` 选项带四个设置项：`disableBundledSkills: true`、`enabledPlugins` 里 `'cc-plugin-agents-md@builtin': false` 和 `'cc-plugin-plugin-authoring@builtin': false`、`autoMemoryEnabled: false`、`skillOverrides: { design: 'off', doctor: 'off' }`。
允许清单生效之后，会话的初始化消息里 CLI 自带的插件是三个（多了 `cc-plugin-telemetry`），而你做 D20 第二个实验时的开关里没有它。所以请核一个数：

- 在一个副本里把运行器照 16.55 改（`ClaudeQueryOptions` 的名单加 `'settings'`，`queryOptions` 加 `settings`），用真实的运行器各起一次 worker、tester、reviewer（你做那个实验的办法；环境就是现在的允许清单），把每个会话初始化消息里的个数抄下来：skill、agent、插件、记忆目录、斜杠命令。
- 预期是 0、5、0、没有、30。插件不是 0，就把插件的名字抄下来（只写名字）。R1 签批次时据此定 `enabledPlugins` 里要不要加它的键。
- 花的钱和会话数照实记；做不成也不要紧，写明卡在哪。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（见上）、开跑前检查的 `runner` 一行、队列的退出码与标准输出（这一轮两批：都没有 `test_gaps` 的话是按上限结束、退出码 0；有 `test_gaps` 的话是 30；一批被拦是 20）、选中顺序（应该是 v046-b79 先）、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容（`handledBase` 应该是这次的基准提交）、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、worker / reviewer 的轮数与用时、测试 agent 的轮数与用时（v046-b80）。
- 每批：信封提交里的文件；worker 有没有碰 `test/acceptance/`、`src/`（从命令里看）。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表原样抄；用时与轮数。
- 每个会话的初始化消息里 skill、agent、插件、记忆目录的个数照实记（现在应该是 18、5、3、有；D20 的批次落地之后才会变）。
- 删 `notify-test-*` 前后的两个数（见上）。

汇报：`docs/ops/v046-b79-r<attempt>.md`、`docs/ops/v046-b80-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就接着编号）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 48`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
