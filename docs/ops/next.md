# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：54ecf79
固定版本：9f23032
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第三十七次队列由 `collie follow` 来跑，应依次选中 v046-b53、v046-b54、v046-b55

第三十六次队列的汇报我核过了，三批的 PASS 都成立，裁定记在 SPEC 14.47。这台机器第一次跑就成了。你伸的两次手（停 `follow` 晚了约 20 分钟、4 次 `git fetch` 跑在别的目录里）都不影响结果，已记下。
你读代码查出的两条实质问题（`rule9_same_head` 认不出短 sha、`bash_deny` 只看命令开头）我都签了批次，这一轮跑其中两个。

**这一轮起 reviewer 有写工具了。** 所有者 2026-11-24 同意了需求审查的第三件事（SPEC 16.24）；v046-b51 进了固定版本之后，我这一轮改了本项目配置：reviewer 的工具加上 `Write`、`Edit`，手册 `AGENT-reviewer.md` 的第 5 节改成「做实验」。所以：

- 固定版本前移到 `9f23032`（v046-b52 的裁定提交，代码与 HEAD 相同，锁文件没变）。它带着 v046-b51 的收窄，审计才会相符。
- reviewer 的提示词那一句从「你没有写文件的工具」变成「你可以在当前目录里写临时文件做实验……不要写当前目录以外的任何地方」；它的结论里应该多一节「做过的实验」。
- **这一轮和下一轮是 SPEC 16.7 第二轮计数的两次队列。** 你判 PASS 之后照旧撤一次、读代码、做实验，那是对照。每一批都请写清：reviewer 自己做了哪些实验、查出了什么；你查出来的问题里，哪些它的实验或读代码本可以接住、却没接住。

所有者那边有两件没定的（`docs/decisions/OPEN.md` 的 D16、D17），不挡这一轮。D17 请你顺手做一个一次性实验，在下面「结束后请你核对」的最后一条。

v046-b56、b57 也签了（都改 `follow`），留给第三十八次队列，这一轮不跑。旧的固定版本目录 `/data/tmp/collie-r2-collie-7438561` 这一轮起不再用，队列结束后可以删。

`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑（`cd /data/workspace/collie-ops &&`，或者用 `git -C`）。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `c93e987`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。观察脚本到点会自己退出的，会话重启之后先看队列是不是已经结束（上一轮停晚了 20 分钟）。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b53（`head_sha` 展开成 40 位）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 逐处撤：只让事件里的 `head_sha`（`ci.resolved`、`reviewer.started`）仍写 worker 的原样；只让提示词的取证范围仍用原样；只让重跑任务书里那一行仍用原样。各自哪几条用例红。
  - 真实数据：这一轮各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，`why` 里 `head_sha:` 那一行显示的是几位，照实记。这一轮的 R2 还是旧代码（固定版本 `9f23032` 在 v046-b53 之前），真实运行里的效果要到下一次队列才看得到，下一次队列对照这一次记下的数。
- **v046-b54（只改测试）。**
  - 把 `src/runner/claude.ts` 改回自己写一份内容相同的字面（`['MultiEdit', 'NotebookEdit']`，import 留着不用）：新加的那条用例必须红。
  - **反向对照（最要紧）**：把新加的那条用例拿掉，只跑 `npx tsx scripts/mutation.ts --only runner-disallowed-one-definition`，必须是 `survived`。不是的话，这一项是靠副本里别的用例替它红的，等于白设，请写明是哪一条红了。
  - 把 `src/view.ts` 里 `test_gaps:` 那一行挪到 reviewer 那一行之前：新加的位置用例必须红。
  - `scripts/mutation.ts` 的 diff 原样贴；49 项的用时。
- **v046-b55（`bash_deny` 查每一段）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 读代码：分段的规矩与 SPEC 16.34 对一遍——引号里的分隔符、反斜杠转义、换行、`(`；引号没配对时它怎样处理；用 heredoc 写文件时正文里顶格的 `git commit` 会不会被误拦（会的话是预期内的，记一笔）。
  - 这一批要到下一次队列才进固定版本，这一轮的真实运行里看不到它的效果。
- **reviewer 有写工具之后的样子（第二轮计数的要点，每批都写）**：
  - verdict 里「做过的实验」一节原样抄；它写文件、改实现用的是 `Write`、`Edit` 还是 Bash；有没有写到当前目录以外（命令里出现 `/tmp/…` 或运行目录的路径）；有没有碰 `node_modules`。
  - `audit.result` 是不是 `match`；`tool.denied`；`reviewer_touched_main_tree` 有没有触发；运行结束后运行目录的 `git status --porcelain` 是否为空；系统临时目录里以 `collie-<批次>-` 开头的目录有没有留下。
  - 它写的 `gaps`、`test_gaps` 原样抄；它在「情形与验收测试」表里指出的守不住的地方，你各撤一次看对不对。
- **16.7 的对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **两批带情形的验收测试**：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；三批都没有点名允许改写的旧用例（v046-b54 只加不改）。
- 偶发失败、读代码找问题：照常。
- **一次性实验（D17，独立克隆，不跑队列，调一次模型）**：起 `follow` 的那个会话的环境变量会被 agent 子会话继承。所有者定怎么处理之前，要弄清模型接口到底需要哪几个变量。
  在 `/data/tmp` 下的独立克隆里，用固定版本的 cli 跑 `preflight --smoke --json`，起命令时只带这几类环境变量：`PATH`、`HOME`、`TMPDIR`、`LANG`、`LC_*`、名字以 `_PROXY` 或 `_proxy` 结尾的、`NO_PROXY`，以及名字以 `ANTHROPIC_` 开头的；
  **不带**任何名字以 `CLAUDE_CODE_`、`TCLAUDE_`、`CLAUDE` 开头的变量（用 `env -i` 加显式赋值，或者 `env -u` 逐个去掉）。看 `runner` 一项过不过。
  不过的话，把去掉的变量按名字逐批加回来，直到过为止。**汇报里只写变量名，任何变量的值都不要写。**

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（这一轮每一行末尾还没有时间，下一次队列之后才会有）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-9f230325d3fa`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、`tool.denied`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；通过但有 `test_gaps` 的停表；`reviewer_touched_main_tree`。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 37`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
