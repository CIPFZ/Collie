# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：7683acf
固定版本：a3e481a
批次上限：1

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十七次队列由 `collie follow` 来跑，应选中 v046-b78（只改测试，不带情形）

第四十五、四十六两次队列核完了，裁定在 SPEC 14.57。第四十五次的汇报和 14.56 的裁定逐条对得上，v046-b74 维持 BLOCK、代码留在主分支；第四十六次三批的 PASS 成立，主分支从 v046-b77 的代码提交起回绿。你请我看的三处我都核了，都成立：

- 删掉 b77 那段覆盖，lint 报的是 2 个错误，多的是 `v046-b75/new.test.ts:107`（我在副本里试的，和你一样）。
- b75 的 reviewer 第一条 `test_gaps` 只对一半：「只报一份」成立，「名字报错也能过」不成立（S3 有 `toContain`，我把名字报错试过，是红的）。
- `collie init` 生成的三份手册要先提交，测试 agent 的工作树才读得到。我在一个空的独立仓库里试了：未跟踪时新开的工作树里 0 份，提交后 3 份。`AGENT_KICKOFF.md` 加了一句。

这一轮只跑一批：**v046-b78 测试补硬（十）**，补第四十六次 reviewer 写的 4 条 `test_gaps`（b76 一条、b75 三条），只改 `test/invariants.test.ts`、`test/cli.test.ts`。实现都不动。跑完之后待跑的批次是空的；之后签什么看所有者对 D19、D20、D21 的裁定和外部试用的项目，下一轮的 next.md 多半是「等所有者裁定」。

**固定版本前移到 `a3e481a`**（`progress: v046-b75 PASS`）。它和现在的 HEAD 只差文档：`docs/ops/` 下的几份汇报，加上我这一轮改的 `SPEC.md`、`docs/backlog.md`、`docs/decisions/OPEN.md`、`AGENT_KICKOFF.md`、`docs/ops/next.md`；`src/`、`scripts/`、`test/`、模板、锁文件、`eslint.config.js` 和 HEAD 相同。它比 `7c9387d` 多了 v046-b73 的模板、v046-b74 的 `src/git.ts`、v046-b75 的 `src/cli.ts`、v046-b77 的 `eslint.config.js`。所以这一轮 `follow` 会新建固定版本目录 `/data/tmp/collie-r2-collie-a3e481a`（这一行写 7 位，目录名就是这 7 位），第一次开跑会多花一点时间装依赖。我用这个版本读过 v046-b78，`show` 的结果和 HEAD 的一样。旧的 `/data/tmp/collie-r2-collie-7c9387d` 这一轮起不再用，队列结束后可以删。

**`/tmp` 里 b76 的 worker 留下的两个备份**（`/tmp/git.ts.bak`、`/tmp/git.ts.bak2`）：同意删。请在起 `follow` 之前做，先各留一份副本进 `/data/tmp/work-46-evidence`，汇报里记一句。

现在的 HEAD 上 `npm run lint`、`npm run typecheck` 应该都是 0，`npm test` 全过。起 `follow` 的办法不变，`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. 先删上面说的两个备份（留副本）。然后 `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `b8b9184`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 小时队列还没开始：中断它，写汇报、推送，等 next.md。观察脚本里看远端的 `ls-remote`、`fetch` 请包上 `timeout 60`。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b78（只改测试）。** 把实现改坏，对应的新用例必须红，改回来全绿。条目里点名了七种：
  - `src/git.ts` 里 `push` 的参数 `timeoutMs: number,` 改成四种写法——`timeoutMs?: number,`；`timeoutMs: number = 120000,`；`timeoutMs: number | undefined,`；换一个参数名——条目 1 那条新用例各红一次。v046-b76 加的那条旧用例在第二、第三种下是照过的（这就是这一批要补的缺口），照实记。
  - `src/cli.ts` 里复制手册的来源从 `manualsDir` 换成 Collie 的根目录：条目 2 的第一条红。
  - `src/cli.ts` 改成只报缺的第一份手册：条目 2 的第二条红。
  - `src/cli.ts` 里抄手册的那一段挪到「配置已存在」「推不出仓库地址」两项检查之前：条目 3 那条红。
  - 四条新用例有没有依赖 Collie 根下三份手册的内容、有没有拿 `Sandbox` 的 `box.root` 当目标仓库（条目里说了不能：那里本来就带着两份手册）；有没有等时间的。单独跑一次、在全量里跑一次。
- **固定版本目录**：应该是新建的 `/data/tmp/collie-r2-collie-a3e481a`，HEAD 是 `a3e481a`；`follow` 日志里建它、装依赖的那几行原样抄，用了多久。
- 用量和环境变量名：照常列表，和第四十六次对一下（固定版本换了，环境这一段没有改）。
- **钩子（本项目配置是新正则）**：journal 里 `tool.denied` 的数和 stream 文件里数的对得上（0 就写 0，两边都写）。用 HEAD 的钩子重放这一轮 reviewer 的全部 Bash 命令，被拒的逐条抄，分「该拦」和「误拦」；here-document 正文里带着名单里的 git 命令被拒的记成「误拦」。**每一个有被拒命令的会话，把它之后的所有 Bash 命令过一遍**。
- **reviewer 有写工具之后的样子**：verdict 里「做过的实验」原样抄；条目点名的七种改坏它各做了没有；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件（这一回请专门看一眼 `/tmp`，第四十六次 b76 的 worker 在那里留了备份）。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：`report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- **这一轮被删、被改的断言，请逐条过一遍**；这一批没有点名允许改写的旧用例，worker 的代码提交应该只加不减。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；R2 的推送超时。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（见上）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、worker / reviewer 的轮数与用时。
- 每批：信封提交里的文件；worker 有没有碰 `test/acceptance/`、`src/`（从命令里看）。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表原样抄；用时与轮数。

汇报：`docs/ops/v046-b78-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就接着编号）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 47`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。旧的 `/data/tmp/collie-r2-collie-7c9387d` 这时候可以删，证据包留着。
