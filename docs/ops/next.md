# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：fa4cc19
固定版本：e23d1dd
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第三十八次队列由 `collie follow` 来跑，应依次选中 v046-b54、v046-b55、v046-b56

第三十七次队列的汇报我核过了，v046-b53 的 PASS 成立，裁定记在 SPEC 14.48。reviewer 查出的那条测试缺口成立，我签了 v046-b58 来补（只改测试）；队列按设计停下也对。
你按点停 `follow`、D17 的一次性实验、把 reviewer 的 7 个实验各重做一遍，都做了。实验的数据我记进了 `docs/decisions/OPEN.md` 的 D17，所有者还没有定。

这一轮的三批上一轮都没跑，核对项照上一轮 next.md 写的，列在下面；v046-b56 是新加进这一轮的。

- **v046-b54**（只改测试）、**v046-b55**（`bash_deny` 查复合命令的每一段）。
- **v046-b56**（`follow` 每圈那一行带上时间）。`follow` 是用起它那一刻的代码跑的，所以这一轮它自己的日志里还是没有时间；真实运行里的效果要到下一次队列才看得到。这一轮能核对的是验收测试，加上用 HEAD 的 cli 跑一次 `follow --dry-run`。

固定版本前移到 `e23d1dd`（v046-b53 的裁定提交，代码与 HEAD 相同，锁文件没变）。从这一轮起 R2 带着 b53 的改动：worker 要是把 `head_sha` 写成 7 位，事件、`why`、提示词里也都该是 40 位。上一轮记的数（各批 `report.md` 里是几位）这一轮接着记。

这是 16.7 第二轮计数的第二次队列。上一轮只有一批：你判 PASS 之后查出 2 条，reviewer 发现或判断了 2 条。这一轮照旧——判 PASS 之后撤一次、读代码，每一批写清 reviewer 自己的实验接住了多少。

所有者对 D16、D17、D18 都还没有裁定，都不挡这一轮。D18 是这一轮新提的：通过但有 `test_gaps` 时队列要不要立刻停下（上一轮因此少跑了两批）。**D17 没定之前，起 `follow` 的办法和前两轮一样，不改环境变量。** D17 请你再做一个一次性实验，在下面最后一条。

v046-b57、b58 留给第三十九次队列。`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑（`cd /data/workspace/collie-ops &&`，或者用 `git -C`）。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `54ecf79`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b54（只改测试）。**
  - 把 `src/runner/claude.ts` 改回自己写一份内容相同的字面（`['MultiEdit', 'NotebookEdit']`，import 留着不用）：新加的那条用例必须红。
  - **反向对照（最要紧）**：把新加的那条用例拿掉，只跑 `npx tsx scripts/mutation.ts --only runner-disallowed-one-definition`，必须是 `survived`。不是的话，这一项是靠副本里别的用例替它红的，等于白设，请写明是哪一条红了。
  - 把 `src/view.ts` 里 `test_gaps:` 那一行挪到 reviewer 那一行之前：新加的位置用例必须红。
  - `scripts/mutation.ts` 的 diff 原样贴；49 项的用时。
- **v046-b55（`bash_deny` 查每一段）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 读代码：分段的规矩与 SPEC 16.34 对一遍——引号里的分隔符、反斜杠转义、换行、`(`；引号没配对时它怎样处理；用 heredoc 写文件时正文里顶格的 `git commit` 会不会被误拦（会的话是预期内的，记一笔）。
  - 这一批要到下一次队列才进固定版本，这一轮的真实运行里看不到它的效果。
- **v046-b56（`follow` 每圈那一行带上时间）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 逐处撤：只让动作是 `run` 的那一圈那一行不带时间、只让 `wait` 的不带，各自哪几条用例红。
  - 用 HEAD 的 cli 在副本里跑一次 `follow --dry-run`：输出仍然只有一行 `action: …`，没有 `at=`。
  - 时间取的是注入的时钟：读代码确认真实运行里用的是 `Date.now` 那一类的墙钟，格式是 `toISOString()`。
- **真实数据（b53 的效果）**：这一轮各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 的 `ci.resolved`、`reviewer.started` 和 `why` 里 `head_sha:` 那一行是几位，照实记。有 worker 写了 7 位的，就是 b53 在真实运行里第一次显出效果。
- **reviewer 有写工具之后的样子（第二轮计数的要点，每批都写）**：
  - verdict 里「做过的实验」原样抄；它写文件、改实现用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认上一次已还原（手册这一轮加了这一句）；有没有写到当前目录以外；有没有碰 `node_modules`。
  - `audit.result` 是不是 `match`；`tool.denied`；`reviewer_touched_main_tree` 有没有触发；运行结束后运行目录的 `git status --porcelain` 是否为空；系统临时目录里以 `collie-<批次>-` 开头的目录有没有留下。
  - 它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方，你各撤一次看对不对。它判「撤了没有可观察的差别、不算缺口」的，你核一下判断对不对。
- **16.7 的对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。只写测试的批次（v046-b54）也照写：看 reviewer 对 worker 自己加的测试做了什么实验。
- **队列要是又因为 `test_gaps` 停下**（D18 还没定）：照常记下停在第几批、后面几批没跑，不要重跑。
- **带情形的验收测试**（b55、b56）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；三批都没有点名允许改写的旧用例（v046-b54 只加不改）。
- 偶发失败、读代码找问题：照常。
- **一次性实验（D17 的第二个；独立克隆，真跑一个小批次，不在队列里）**：上一个实验只调了一次「回一个 ok」，这次看过滤之后真跑一个批次是什么样。
  在 `/data/tmp` 下的独立克隆里用 HEAD 的 cli 跑一个小批次（和第三十六次之后你给 reviewer 加 `Write`、`Edit` 跑的那一个一样），起命令时只带你上次试出来的那 8 个变量（`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`HOME`、`LANG`、`LC_CTYPE`、`PATH`、`TMPDIR`、`IS_SANDBOX`）。
  看：测试 agent、worker、reviewer 三个会话能不能照常做完；它们的初始化消息里还有没有 skill、agent、插件、自动记忆目录；reviewer 做实验照不照旧；结论是什么。**汇报里只写变量名，任何变量的值都不要写。**

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（时间取自你的观察日志）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-e23d1ddc0188`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。旧的 `/data/tmp/collie-r2-collie-9f23032` 这一轮起不再用，队列结束后可以删。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、`tool.denied`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果与 `acceptance_passed` / `acceptance_total`（v046-b54 通过之后应该是 49 项）；每个会话里接口重试的次数与状态码；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 38`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
