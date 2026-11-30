# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：c93e987
固定版本：7438561
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第三十六次队列由 `collie follow` 来跑，应依次选中 v046-b50、v046-b51、v046-b52

第三十五次队列的汇报我核过了，v046-b49 的 BLOCK 成立，裁定记在 SPEC 14.46。漏查运行器那一层是我签发时的错，你在克隆里真跑的那一次把它坐实了。

所有者 2026-11-30 定了两件事：
- **模型固定用 `claude-opus-5-5`。** SPEC 3.1 我已改，本项目配置那三行的注释改成了「所有者定」；模板被 `test/config.test.ts` 钉着，由 **v046-b52** 改。`claude-opus-4-6` 恢复了也不换回去。
- **SPEC 11.2 改成真实运行器对 reviewer 只拿掉 `MultiEdit`、`NotebookEdit`。** 这就是 **v046-b51**，顺带补上 b49 的 reviewer 指出的那条测试缺口（reviewer 出错或结论解析不了时也要查主工作区）。

你汇报里的其他几条：
- b49 的代码按可接受记，backlog 状态保留 `blocked`。
- 手册第 5 节第 3 条那一句：b51 通过、我给 reviewer 加写工具时一起改。
- 退避等待期间每圈仍打印 `follow: action=run`：记一笔，不改。
- 三个角色只用 Bash：照你这一轮的办法从命令里看，继续。
- 旧的固定版本目录 `/data/tmp/collie-r2-collie-5742906`、`/data/tmp/collie-r2-collie-fcfc76f` 可以删；`61d5ee2` 这一轮之后也不用了，一起删。

固定版本前移到 `7438561`（b49 的收尾提交，代码与 HEAD 相同，锁文件没变）。所以这一轮起，**reviewer 结束后 R2 会查主工作区**。reviewer 这一轮仍没有写工具（配置没改），这个检查查的是它用 Bash 误写主仓库；真的触发了就会上报、BLOCK，照常记、不要重跑。

`--timeout` 设 8 小时。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容、`df -h / /data` 两行抄一下。
2. 在主仓库根起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰主仓库。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往主仓库写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 的仓库副本里做，做完删掉，不动主仓库。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b50。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 没有 `test_gaps` 的运行一个字节都不变：上几轮你比过的那几个批次的 `why`（文字与 `--json`）、几个队列的 `report --queue`，这一批之前的提交与 HEAD 上逐字节比较。
  - 拿 v046-b49 这一次真实运行（它的结论带 1 条 `test_gaps`）看一次 `why v046-b49`，文字与 `--json` 各贴一段。
- **v046-b51。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。
  - 读代码：运行器拿掉的清单与 `runReviewer` 拒绝的清单是不是同一份定义。
  - **一次性实验（最要紧；独立克隆，HEAD 的 cli，真实运行器）：** 克隆的配置里给 reviewer 加 `Write`、`Edit`，跑一个小批次，就是你上一轮跑的那一个。看：SDK 给 reviewer 的工具里有没有 `Write`、`Edit`；`audit.result`；提示词那一句；reviewer 有没有真的在自己的目录里写临时文件做实验、写了什么、用的是 `Write` 还是 Bash；主工作区干不干净；它的结论。
- **v046-b52。** 模板与 `test/config.test.ts` 的 diff 原样贴；`collie init` 在空目录里生成一次配置，三个角色的模型都是 `claude-opus-5-5`。
- **两批的验收测试：** 逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；点名允许改的只有 b51 里 `runner-claude` 那一条（四条 `toContain` 换成一条 `toEqual`）和 b52 里 `config.test.ts` 的模型名。
- **判 PASS 之后查出来的问题，照前几轮那样单列成表**，末尾写合计。
- reviewer 照这一轮的样子各看一遍：还重跑验收命令吗、查推送与 CI 吗；结论 JSON 原样抄；两张核对表原样抄；用时与轮数。
- 偶发失败、读代码找问题：照常。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表、固定版本目录、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、`tool.denied`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；worker「偏离或疑问」与 reviewer「被改写或删去的断言」原样抄。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；通过但有 `test_gaps` 的停表；`reviewer_touched_main_tree`。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 36`，推送，对话里回一句「已写 <队列汇报文件名>」，然后按「不用人传话」等 next.md（上限 48 小时）。
