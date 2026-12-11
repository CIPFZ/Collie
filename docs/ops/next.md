# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：6ab1066
固定版本：99016b7
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十次队列由 `collie follow` 来跑，应依次选中 v046-b57、v046-b58、v046-b60

第三十九次队列的汇报我核过了，v046-b59、b56 的 PASS 都成立，裁定记在 SPEC 14.50。两批 reviewer 查出的测试缺口，加上你读代码查出的那 6 条结束路，都成立：
我签了 v046-b63（`follow` 的几行输出）和 v046-b64（队列结束时补记 `queue.paused` 的 6 条路），都只改测试，排在后面。你为 D20 做的实验、把 94 条命令重放一遍、b56 的一次性实验，都记下了。

**这一轮有两处新东西生效**（固定版本前移到 `99016b7`，v046-b56 的裁定提交，代码与 HEAD 相同，锁文件没变）：

- **D18 的新规则**：reviewer 判 PASS 但写了 `test_gaps` 时，队列不再停下，接着跑这一轮剩下的批次；攒下的 `queue.paused` 在队列结束时补记，退出码 30 不变。
  队列要是出了 `test_gaps`，请把队列 journal 里这几条的先后原样抄下来（`queue.gate_passed`、`queue.paused`、`queue.finished`），`follow` 的汇报里「放行与打扰」那一节也抄一下。
- **`follow` 自己的日志带时间了**：它是从运行目录当时的 HEAD 起的，这一轮起每圈那一行末尾有 ` at=<UTC 时间>`。逐圈的表可以直接用它的日志。

你提的另外几条：16.36 补了两句——队列被中断时攒下的 `queue.paused` 不记，R1 以各批 `progress.md` 里的 `test_gaps:` 行和 `why` 为准；当前这一批自己的 `queue.paused` 排在攒下的之前。
next.md 里固定版本目录的名字上一轮写错了，是我的错：实现取的是「固定版本」这一行写的那一串 sha 的前 12 位，这一行写 7 位，目录就是 7 位。这一轮应该是 `/data/tmp/collie-r2-collie-99016b7`。

所有者对 D19、D20 还没有裁定；D21（铁律、角色契约、手册和签发自查的整理清单）是这一轮新提的。都不挡这一轮。D20 的第二个实验在下面最后一条，只收集数据。
D17 的批次（v046-b61）排在后面；它落地之前，起 `follow` 的办法和前几轮一样，不改环境变量。

这一轮跑 b57（上两轮都没跑到）、b58、b60；之后是 b61、b62、b63、b64。`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `3d84b39`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b57（复用固定版本目录之前先查它完整）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：不查缺文件、不查被改的文件、不查 `.git` 在不在、删目录之后不 `prune`、目录完整时也重建，各自哪几条用例红。
  - **一次性实验（独立克隆；每跑一次 `follow --once` 会调一次模型做开跑前检查）**：克隆配置里的项目名改成一个别的名字（比如 `probe`），免得它的固定版本目录和 `follow` 的混在一起。
    用 HEAD 的 cli 在克隆里跑一次 `follow --once`（next.md 写「开跑」，backlog 里没有 `pending` 的批次，队列立刻结束），让它建出固定版本目录。然后每一步之后看这个目录：
    1. 删掉目录里一个被跟踪的文件，换一个基准提交（next.md 里改一下并提交、推送到克隆自己的远端）再跑一次：那个文件回来了，目录还是同一路径。
    2. 往目录里放一个没有被跟踪的文件，再换一个基准提交跑一次：它还在（目录完整，没有重建）。
    3. 删掉目录里的 `.git` 那个文件，再跑一次：`git -C <目录> rev-parse HEAD` 又是固定版本提交的 40 位 sha。
    4. 同一个父目录里另建一个无关的目录、放一个文件：三步做完它还在。

    顺带看 `follow --once` 的日志：每圈那一行末尾的时间对不对。做完把克隆和它的固定版本目录删掉，不要碰 `/data/tmp/collie-r2-collie-99016b7`。
  - 读代码：完整性检查用的是哪两条 git 命令、在哪一步跑；`follow` 自己正从那个目录里运行的时候重建会怎样（SPEC 14.4 说一个 sha 一个目录、不在原地切换版本——重建算不算原地切换，写下你的看法）。
- **v046-b58（只改测试：`ci.wait_timeout` 的 `head_sha`）。**
  - 把 `src/run.ts` 里 `ci.wait_timeout` 的 `head_sha` 改回 `report.head_sha`：新加的那条用例必须红；改回来是绿的。
  - 这条用例确实走到了超时那条路（退出码 10、没有 `reviewer.started`）。
- **v046-b60（`bash_deny` 分段再补三处）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：不把 `)` 当分界、不去段首的关键字、不认注释，各自哪几条用例红。
  - **真钩子探针（照你上一轮的办法）**：上一轮那 73 条加 22 条，再补关键字开头、括号、注释这几类的写法，喂给 HEAD 的钩子；钩子放行的那些，用替身函数在真 bash 里跑一遍，看还有没有「放行、bash 却真跑」的。
  - 这一轮所有测试 agent、reviewer 的 Bash 命令，用 HEAD 的钩子重放一遍：几条会被拒、是不是误拦。
  - 这一批要到下一次队列才进固定版本，这一轮的真实运行里看不到它的效果。
- **D18 在真实运行里**：队列要是出了 `test_gaps`，照上面说的把 journal 里那几条的先后抄下来；没出就写没出。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验（v046-b60 是改分段规矩的批次，正是该做这一类的地方）；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。
  `audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录有没有留下。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **worker 的推送**：每条 `git push` 的用时；有没有被判 `stalled`；结束回合之前有没有留着没结束的后台命令；有没有把备份留在仓库工作区或 `/tmp`。
- **真实数据（b53 的效果）**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b57、b60）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；三批都没有点名允许改写的旧用例。
- 偶发失败、读代码找问题：照常。
- **一次性实验（D20 的第二个；独立克隆，只在克隆里改，不动运行目录）**：这些开关怎么交给运行器。
  在克隆的 `src/runner/claude.ts` 里加一个探针：拉起 agent 时带上你试出来的开关（`disableBundledSkills`；`enabledPlugins` 里 3 个插件写 `false`；`autoMemoryEnabled: false`；`skillOverrides` 把 `design`、`doctor` 写 `off`）。
  设置项能不能经 SDK 的选项交给 CLI、走哪一个选项，在 SDK 的类型定义里找。然后真跑一个带情形的小批次（和 D17 第二个实验那一个一样），看：
  - 三个会话的初始化消息里还剩什么（skill、agent、插件、自动记忆目录、斜杠命令）；
  - 三个会话能不能照常做完，结论是什么；
  - **Collie 自己的东西还在不在**：reviewer 的 `Write`、`Edit`（审计是不是 `match`）；`bash_deny` 的钩子（看 `tool.denied`，或者让假场景里带上一条 `git push`）；`settingSources: []`；
  - 再试 `--disable-slash-commands`（或它对应的环境变量、设置项）。

  **汇报里只写选项名、设置项的键、变量名，不写任何值。**

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（可以直接用它日志里的时间）、固定版本目录（应该是新建的 `/data/tmp/collie-r2-collie-99016b7`）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。旧的 `/data/tmp/collie-r2-collie-ca29689` 这一轮起不再用，队列结束后可以删。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、`tool.denied`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；b55 的钩子在真实运行里拒掉一条命令；D18 的「带 `test_gaps` 的 PASS 之后队列接着跑、结束时补记」（这一轮起才可能）。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 40`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
