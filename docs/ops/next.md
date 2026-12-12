# 下一轮指令（R1 → 操作员）

状态：开跑
基准提交：b8b9184
固定版本：7c9387d
批次上限：3

上面四行是给 `collie follow` 读的键值行（SPEC 14.3）。

## 本轮：第四十六次队列由 `collie follow` 来跑，应依次选中 v046-b77、v046-b76、v046-b75

**开跑之前先做一件事**：v046-b74 被拦、main 的 lint 红了这一件，掌控者让我先处理，裁定在 SPEC 14.56。你手写的第四十五次队列汇报我写这一份的时候还没有交——**请先把 `ops: report queue 45` 提交并推上去**（队列汇报 `docs/ops/queue-<当天日期>-N.md` 和 `docs/ops/v046-b74-r1.md`），再 `git pull --ff-only`，再起 `follow`。汇报到了我在下一轮对着核。

**worker 上报得对，是我的条目漏查了。** 我签 v046-b74 时只查了「有没有用例直接调用 `push`」，没查 v046-b68 的验收测试里对它的类型断言。worker 把时限改成必填之后那处断言变成多余的，lint 报错；它在受保护目录里，worker 不能改，上报 `acceptance_disputed` 是照规矩做的。
我在 HEAD 上跑过：`npm run lint` 只有 1 个错误（`test/acceptance/v046-b68/new.test.ts:278`），类型检查和全量测试都过——b74 的代码是对的，红只红在 lint。b74 记 `blocked`，不重跑。

这一轮跑三批，次序有讲究：

- **v046-b77（先跑，不带情形）**：`eslint.config.js` 加一段覆盖，`test/acceptance/` 下的验收测试不再查「多余的断言」。验收测试写在实现之前，实现之后这类断言会变多余，而验收测试受保护、测试 agent 回不来改——这一条规则对它们关掉。**它通过之后 main 才是绿的。** 不带情形是因为基线的 lint 红着的时候，带情形的批次过不了测试 agent 那一步（静态检查）。
- **v046-b76（只改测试）**：给 b74 已在主分支上的做法补两处测试（宽限之后的 `SIGKILL`；`timeoutMs` 必填）。
- **v046-b75（带情形）**：排在最后，必须等 b77 通过。

b77 要是没通过，队列会停在它那里，后面的批次不会在红基线上起跑。

现在的 HEAD（`b8a304b`，或你交了汇报之后的那一个）上 `npm run lint` 是红的（1 个错误）：你开跑前自己跑的那一遍 lint 红是预期的，不用停；`npm test` 应该全过。固定版本不动，还是 `7c9387d`（b77、b76 不改 `src/`，b75 改 `src/cli.ts`，它通过之后我再前移）。所有者对 D19、D20、D21 还没有裁定，都不挡这一轮。起 `follow` 的办法不变，`--timeout` 设 8 小时。每一条 git 命令都在运行目录里跑。

## 步骤

1. 先把第四十五次队列的汇报提交并推上去。然后 `git pull --ff-only`。只看、不改：`git status --porcelain` 应为空；`.collie/heartbeat.json` 应不存在；没有残留的 Collie 进程。有一条不对就停下报告，不起 `follow`。`.collie/follow.json` 的内容（上一轮留下的是 `handledBase` 等于 `5e5f1e9`）、`df -h / /data` 两行抄一下。
2. 在运行目录起 `follow`（日志放 `/data/tmp`）：
   `nohup sh -c 'npx tsx src/cli.ts follow --timeout 28800; echo "exit=$?"' > /data/tmp/follow-$(date +%Y%m%d-%H%M).log 2>&1 &`
3. 它在跑的时候只读地观察，不碰运行目录。开跑前检查连着失败时，让它照常退避，不要删 `follow.json` 里的重试等待；起了 2 个小时队列还没开始：中断它，写汇报、推送，等 next.md。观察脚本里看远端的 `ls-remote`、`fetch` 请包上 `timeout 60`。
4. 看到远端有了**起之后新出现的** `ops: report queue <q_run_id> (base …)` 提交，再让它空转两圈，然后 `kill -INT`。它退出之后你才可以往运行目录写东西。
5. 之后做下面的核对、写汇报。

## 结束后请你核对

都在 `/data/tmp` 下的仓库副本和独立克隆里做，做完删掉，不动运行目录。每一条写：你做了什么、看到了什么（原样）、和预期是否一致。跑到哪一批就核对到哪一批。

- **v046-b77（lint 的覆盖）。**
  - 在副本里把那一段覆盖删掉：`npm run lint` 又红在那 1 个错误上，新加的那条用例变红；把那一段的 `files` 改成别的目录，那条用例也变红。改回来全绿。
  - 这条规则在别处照旧：把一处「多余的断言」（比如 `const n = 1 as number;`，配一个用到它的表达式）分别放进 `test/` 下一个临时文件、`src/` 下一个临时文件、`test/acceptance/<临时目录>/x.test.ts`，各跑一次 `npx eslint <文件>`：前两个报 `no-unnecessary-type-assertion`，第三个不报这一条。做完把三个文件删掉。
  - 它新加的那条用例用的是 ESLint 的 API 还是读文件文本；在只有它一个文件的树上 `npm test` 要跑多久。
- **v046-b76（b74 的补测）。** 把 `src/git.ts` 里宽限之后发 `SIGKILL` 的那一段拿掉，`test/git.test.ts` 新加的那条必须红；把 `timeoutMs` 改回可选，`test/invariants.test.ts` 新加的那条必须红。第一条在 CI 那样的机器上会不会因为等待时间偶发失败：照实记它等了多久、上限是多少。
- **v046-b75（`collie init` 带手册）。**
  - 验收测试：实现整个撤掉，`new` 全红、`keep` 全绿。逐处撤：让目标仓库里已有的手册被覆盖；缺手册时不报错、照样生成配置；各自哪几条用例红。
  - **真跑一次**（独立克隆，HEAD 的 cli）：在一个空的独立仓库里 `collie init --repo <一个 https 地址> --name trial`，根目录多出三份手册，和 Collie 仓库里的 `cmp` 相同；输出里每个手册各一行。再跑一次 `--force`，已有的不动。
  - **你在实验克隆里跑过 `collie init` 的**：这一批之后根目录会多出三份未跟踪的手册，队列开头的 `worktree_clean` 会过不了，先把它们提交或删掉。
- **main 回绿**：v046-b77 的代码提交起，CI 的运行都是 success；`#659` 起那几次红的运行是第四十五次留下的，不追溯。
- **v046-b74 的补核（第四十五次队列留下的）**：worker 的 `disputed_tests` 两条各核一遍——在 `77c989f` 的树上 `npm run lint` 报的是那两处（1 个在 v046-b74 的 `keep.test.ts`，1 个在 v046-b68 的 `new.test.ts`）；收尾提交 `6bdf573` 拿掉的只有 `test/acceptance/v046-b74/`；`src/git.ts` 在 `77c989f` 之后没有被收尾改动。它照常提交并推送了实现——照手册这是对的，核一下手册那一段的原话。
- **钩子（本项目配置是新正则）**：journal 里 `tool.denied` 的数和 stream 文件里数的对得上（0 就写 0，两边都写）。用 HEAD 的钩子重放这一轮测试 agent、reviewer 的全部 Bash 命令，被拒的逐条抄，分「该拦」和「误拦」；here-document 正文里带着名单里的 git 命令被拒的记成「误拦」，看它接下来是不是照手册改用 `Write`、`Edit`，汇报里写没写。**每一个有被拒命令的会话，把它之后的所有 Bash 命令过一遍**。
- 用量和环境变量名：照常列表，和第四十三、四十四次对一下（这一轮没有改环境）。
- **v046-b74 之后**：`npm run typecheck` 守着每一处 `push` 调用；这一轮 R2 的推送、`follow` 的推送的用时；journal 里 `verdict.push_failed` 的 `error` 里有没有 `timed out`。worker 的每一条 `git push` 是不是都带了 `timeout`。
- **reviewer 有写工具之后的样子（每批都写）**：verdict 里「做过的实验」原样抄；有没有做第三类实验；用的是 `Write`、`Edit` 还是 Bash；每个实验之前有没有确认已还原；有没有写到当前目录以外；有没有碰 `node_modules`。`audit.result`、`reviewer_touched_main_tree`、运行目录干不干净、临时目录和 `/tmp` 里有没有留下文件。它写的 `gaps`、`test_gaps` 原样抄；它指出的守不住的地方你各撤一次；它判「不算缺口」的你核一下。
- **对照表**：每批判 PASS 之后你查出来的问题列成表，每条写「reviewer 发现了 / 没发现 / 它没做这一类实验」，末尾写合计。
- **推送**：每一条 `git push` 的用时（R2 的、worker 的、`follow` 的）；有没有卡住的。
- **真实数据**：各批 `report.md` 里的 `head_sha` 是 7 位还是 40 位，journal 和 `why` 里是几位，照实记。
- 带情形的验收测试（b75）：逐条情形对一遍用例；红检查的 `problems`；有没有 `misclassified`。
- **这一轮被删、被改的断言，请逐条过一遍**；三批都没有点名允许改写的旧用例。v046-b77 改的是受保护的 `eslint.config.js`，看 R2 的取证里它算不算授权（`allowed_protected`）。
- 队列要是出了 `test_gaps`：journal 里那几条的先后照旧抄。
- 偶发失败、读代码找问题：照常。读代码多看一处：b75 之后 `collie init` 在别的项目里生成的手册，测试 agent 的工作目录里读不读得到（它只检出了被跟踪的文件）。
- 还没在真实运行里触发过的：sha 写错判 FIX 并自动重跑；audit 不符停表；队列开头的 preflight 不过；worker 的 `api_error` 续跑；`rule9_same_head`；测试 agent 这一步上报；真实队列里的 `reviewer.skipped`；`reviewer_touched_main_tree`；R2 的推送超时。

## 常规项（写进汇报）

- `follow` 这一次：逐圈的表（用它自己日志里的时间）、固定版本目录（应该是复用现成的 `/data/tmp/collie-r2-collie-7c9387d`，不新建）、开跑前检查的 `runner` 一行、队列的退出码与标准输出、汇报在哪一步提交与推送、通知几条与结果、`.collie/follow.json` 最后的内容、**有没有哪一步是你不得不伸手的**。
- 每批 attempt、`ci.resolved`、本次队列所有提交的 CI、`audit.result`、backlog 状态列每次只动一格、测试 agent / worker / reviewer 的轮数与用时。
- 每批：`tester.started` 到 `batch.task_written` 的先后；信封提交里的文件；`test/acceptance/<批次>/` 下三个文件的全文和测试 agent 的最终回复全文贴进批次汇报的附录（只改测试、不带情形的批次没有这一步）；worker 有没有碰 `test/acceptance/`（从命令里看）。测试 agent 这一步没过、或者 worker 声明了 `disputed_tests`：照以前的办法记，不要重跑。
- 每次取证里变异检查的结果（49 项）与 `acceptance_passed` / `acceptance_total`；每个会话里接口重试的次数与状态码；会话里有没有安全提示（`safety_stops`）、有没有被接口拒绝；worker「偏离或疑问」原样抄。
- reviewer 照前几轮那样各看一遍：重跑验收命令吗、查推送与 CI 吗；「条目要求与额外禁止」表、「情形与验收测试」表原样抄；用时与轮数。

汇报：每个批次每次运行一份 `docs/ops/<batch>-r<attempt>.md`，外加你手写的队列汇报 `docs/ops/queue-<开跑当天日期>.md`（同一天已有就加 `-2`、`-3`）。队列汇报 `docs/ops/queue-<q_run_id>.md` 由 `follow` 写。
提交 `ops: report queue 46`，推送。做完在对话里回一句「已写 <队列汇报文件名>」；掌控者会发消息叫你进行下一轮，你不用自己等 next.md。
