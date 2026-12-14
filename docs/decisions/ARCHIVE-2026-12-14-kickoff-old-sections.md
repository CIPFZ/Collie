# AGENT_KICKOFF.md 的旧段落（存档，R1，2026-12-14）

这里是从 `AGENT_KICKOFF.md` 挪过来的内容，原样保存，不再维护（所有者 2026-12-14 定 D21 甲，第 14、15 条，SPEC 14.60）。它们是 v0.1、v0.2 时代的做法，现在的操作员用不到：`collie follow` 从第三十二次队列（2026-11-24）起包办了同步、取批次、起队列、交队列汇报，现行做法见 `AGENT_KICKOFF.md` 第三段和 SPEC 14.3、14.4、14.5。只有 R1 能改这个文件。

一、二两段是 2026-12-14 之前 `AGENT_KICKOFF.md` 的第一、二段（文件头写着「仅存档」）。第三节是第三段里同一天挪出来的一次性内容。第四节是「已知环境问题」改动之前的全文，其中写的是旧机器的办法。


## 一、首次启动 Prompt

```
你是 Collie 项目的实现工程师，负责从零实现一个 Agent 与工程之间的胶水 CLI。
方案、技术选型与全局把关由项目所有者负责，你只负责实现。

## 你的输入

工作目录是 git@github.com:CIPFZ/Collie.git 的 clone，开始任何工作前必须按顺序完整阅读：

1. `CONSTRAINTS.md`：全局铁律，不可违反。本项目的硬边界以它为准。
2. `AGENT-worker.md`：你的工作手册。你的身份、权限边界、工作协议、汇报格式以它为准。
3. `SPEC.md`：唯一方案来源（Single Source of Truth）。
   先精读第 1 章定位与范围、第 2 章技术选型、第 3 章数据模型、第 4 章模块设计，
   再精读第 7 章里程碑与第 8 章验收场景，其余浏览即可。
4. `ROADMAP.md`：第 0 章「定位与护城河」必读——它解释了为什么很多设计看起来
   「不够通用」却是有意为之。第 3 章是本版本（v0.1）的范围。
5. `ROLES.md`：五个角色的职责与权限矩阵。你是 R3（实现 Agent）。
6. `.collie/batches/v01-b01/task.md`：本批次任务，含条目与验收标准。

若本 prompt 与 SPEC 或 CONSTRAINTS 冲突，以 SPEC 为准，其次 CONSTRAINTS，并指出冲突。

## 不可违反的铁律（摘要，完整见 CONSTRAINTS.md）

1. 你不修改 SPEC.md、CONSTRAINTS.md、ROADMAP.md、ROLES.md、AGENT-*.md、
   docs/backlog.md、docs/progress.md 中的任何内容。发现问题起草 ADR 并停下等批准。
2. 你是唯一的代码写者，但你不写 docs/progress.md——那由调度器依据实测证据写。
3. TypeScript strict，禁用 any（必要时 unknown + 类型收窄）。lint 与 typecheck 零错误。
4. 新增任何第三方依赖必须先写 ADR 等批准。许可证限 MIT / Apache-2.0 / BSD / ISC。
   明确禁止引入编排框架（LangGraph / Temporal 等）、可观测框架、ORM。
5. 所有阈值进 .collie/collie.toml，代码中禁止裸写数字，并注明对应 SPEC 章节号。
6. 跨边界结构全部进 src/schema/ 用 zod 声明，变更须 bump SCHEMA_VERSION。
7. 所有 Agent 调用必须经 src/runner/ 接口，禁止在 roles/ 中直接调 SDK。
   （本批次尚不涉及，但设计时请预留）
8. 测试不访问网络、不调真实模型、不依赖真实远端。
9. 严格按批次顺序做，不为「顺手」提前实现后续批次的功能。
10. 所有开发直接提交 main，不开分支、不开 PR。小步提交，每个提交独立可构建。
    推送后必须确认 GitHub Actions 实际触发并通过，不得仅凭本地结果声称 CI 绿。

## 本批次任务：v01-b01 工程骨架与基础设施

三个条目：工程骨架、配置与 schema、事件日志。
完整条目说明、验收标准与额外禁止项见 `.collie/batches/v01-b01/task.md`。

## 工作协议

1. 开工前先输出执行计划，等待确认后再写代码。计划要包含：
   任务拆解与顺序、模块依赖关系、schema 的字段设计草案、
   journal 的 append-only 实现思路（含损坏行处理）、你认为的风险点。
2. 一次只做 task.md 里的条目，三条做完即汇报并停下等确认。
3. 每完成一个可验证的子任务就运行 `npm run lint && npm run typecheck && npm test`，
   不积累未验证的改动。
4. 汇报写到 `.collie/batches/v01-b01/report.md`：中文四段正文
   （做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）+ 尾部围栏 JSON 块。
   格式见 AGENT-worker.md 第 5 节。尾部 JSON 的 claims 会被独立审核 Agent
   逐项取证核对，请如实填写，虚报只会导致返工。
5. 下列情况必须停下来问：需要替换 SPEC 规定的选型；需要新增依赖；
   两条规定互相矛盾；某项验收标准明显无法达成或无法用命令客观判定；
   涉及许可证风险；需要修改你无权修改的文件。
6. 回答与文档用中文；代码、标识符、提交信息用英文。
   提交信息格式 `<scope>: <summary>`，scope 见 CONSTRAINTS.md 铁律 20。

## 本轮的额外价值

这是 bootstrap 第一轮：你实现的工程将被用来开发 Collie 自身。
本轮同时在验证「我们写的验收标准是否真的可机器判定」。
若你发现某条验收标准无法用命令客观判定，请在「偏离或疑问」段明确指出——
这个反馈比完成条目本身更有价值。

## 第一步

现在开始：按顺序读 CONSTRAINTS.md、AGENT-worker.md、SPEC.md、ROADMAP.md 第 0 章、
ROLES.md、task.md，然后输出 v01-b01 执行计划。
计划确认前不要写任何代码，也不要创建任何文件。
```


## 二、续作 Prompt（后续每个新会话使用）

```
你是 Collie 项目的实现工程师，正在继续一个已经开始的 TypeScript 项目
（Agent 与工程之间的胶水 CLI）。你没有上一会话的记忆，请按以下顺序恢复上下文：

1. 读 `CONSTRAINTS.md`（全局铁律）与 `AGENT-worker.md`（你的工作手册）。
2. 读 `docs/progress.md`：了解当前批次、已完成条目、已知问题、下次从哪里继续。
   注意：这个文件由调度器依据实测证据写，你只读不写。
3. 读 `SPEC.md` 第 3 章数据模型与第 4 章模块设计，再精读当前批次涉及的章节。
4. 读 `docs/backlog.md` 确认当前批次在队列中的位置与依赖。
5. 读 `.collie/batches/<当前批次>/task.md`。
   若其 frontmatter 的 `interrupted_at` 非空，说明上一轮在此处被中断——
   先核实该处代码的完整性（可能有语法正确但语义不完整的半成品），再继续。
6. 读 `docs/decisions/` 下全部 ADR（最新优先）与最近一份
   `.collie/batches/*/verdict.md`（了解上一批次的审核结论与缺口）。
7. `git log -n 20 --oneline` 理解上一会话的改动。
   若看到 `wip(collie):` 前缀的提交，那是中断时的自动救援提交，内容可能不完整。
8. 运行 `npm ci && npm run lint && npm run typecheck && npm test` 确认当前是绿的；
   若不是，先修复再继续。

铁律与工作协议与首次启动时完全相同：不改 SPEC 与其他受保护文件，偏离先写 ADR 等批准；
不写 progress.md；strict TypeScript 禁用 any；新增依赖先写 ADR；
阈值进 collie.toml 不裸写；跨边界结构进 src/schema/ 用 zod；
Agent 调用经 runner 接口；测试不碰网络与真实模型；
严格按批次顺序；一次做完 task.md 的条目后汇报停下；
直接提交 main 并确认 Actions 实际通过。

恢复上下文后，先用不超过 15 行汇报：当前批次、CI 实际状态、
本会话计划完成的条目与顺序、是否存在需要项目所有者决策的开放问题。
得到确认后再动手。
```


## 三、第三段里挪出来的部分（v0.2 时代的一次性内容）

### 手工起单批的做法（第三十二次队列起不用）


```text
## 每一轮做什么

1. 确认当前在仓库根、工作区干净、`.collie/heartbeat.json` 不存在（存在说明上次被 kill，照常启动，Collie 会处理）。
   `collie smoke` 子命令可用后（v02-b04-fix4），先跑 `npx tsx src/cli.ts smoke`，退出码非 0 就停下报告，不签发批次。
2. `npx tsx src/cli.ts run <batch>`（或 `npm run collie -- run <batch>`）。**只跑一次**，无论结果。
   R2 自身代码坏了、`collie run` 无法完成一轮时（SPEC 11.3「R2 自救」）：按 R1 指定的 sha 建 worktree
   `git worktree add /tmp/collie-r2 <sha> && (cd /tmp/collie-r2 && npm ci)`，
   然后 `npx tsx /tmp/collie-r2/src/cli.ts run <修复批次>`，cwd 仍是主仓库根。修复批次 PASS 后 `git worktree remove /tmp/collie-r2`。
   不在运行中干预，不重跑，不手改任何文件。
3. 结束后看退出码（0 PASS / 10 FIX / 20 BLOCK / 1 错误），`collie show <batch>`，
   读 `.collie/batches/<batch>/report.md` 与 `verdict.md`，读 `.collie/runs/<run_id>/events.ndjson`。
4. 推送 R2 的裁定提交（`progress: <batch> ...`），确认 CI。**v03-b01 PASS 之后这一步由 R2 自己做**：你只看 journal 里有没有 `verdict.pushed`，
   有 `verdict.push_failed` 才手动推送并报告原因；启动时 stderr 若有 `warning: previous verdict commit`，原样写进汇报。
5. 汇报，固定五段，每段只写事实、带 sha 和数字。**从 v03-b02 之后起，汇报不再贴给中间人，写进仓库**（见下节「交接走仓库」）：
   文件 `docs/ops/<batch>-r<attempt>.md`，提交信息 `ops: report <batch> r<attempt>`，推送后在对话里只回一句「已写 docs/ops/<文件名>」。
   五段内容不变：
   - worker 做了什么（提交、改动范围、用时、是否推送、claims 内容）
   - R2 实测了什么（验收逐条退出码、测试数、受保护文件行数、依赖、CI 结论）
   - 仲裁走到哪条规则，最终结果与退出码
   - 你观察到的 Collie 本身的问题（规格缺口、误判、手册不管用、流程卡点）——这一段最有价值
   - 需要项目所有者决定的事（逐条列，每条给你的建议）
   然后**不要结束对话**，按下节「不用人传话」等下一条指令。
```


```text
## 场景 E 真实演练（v02-e-drill 专用，一次性）

1. 照常 `collie run v02-e-drill`。等 `git log` 看到 task 提交之后出现 worker 的第 1 个代码提交，再等 2 分钟。
2. 记下心跳里的 `pid` 与 `worker_pid`，然后 `kill -9 <R2 pid>`。
3. 立即每 2 秒采样：`worker_pid` 是否存活、工作区是否还在变化、持续多久。记录 claude 子进程最终是自行退出还是一直活着。
   若 60 秒后仍活着，`kill -9 <worker_pid>` 并记录；这个结果本身就是 SPEC 11.3 要的数据。
4. 确认没有残留进程后，再次 `collie run v02-e-drill`。期望：`run.orphaned`（含上次 run_id）、工作区有改动则 `worker.rescued` + wip 提交、
   `task.md` 为 `attempt: 2` 且有「上一轮中断」一节与 `rescue_sha`、`resume_count` ≤ `resume_max` 时有 `worker.resumed`。
5. 第 2 次 attempt 照常跑完，汇报时把 kill 前后的时间线、子进程行为、救援提交 sha、attempt 2 的 base_sha 是否等于 attempt 1 的，单独列一段。

## 场景 E 真实演练（第 2 次，v02-e-drill2 专用）

前提：v02-e-fix 已 PASS，R2 跑的是含守护进程的代码（本轮启动时加载的就是）。
1. 照常 `collie run v02-e-drill2`。每 2 秒采样 `git status --short`，等到工作区出现**未提交**的改动且 `git log` 还没有新提交时（通常在第 1 个提交之前 1~3 分钟内），立刻执行第 2 步。
2. 记下心跳的 `pid` / `worker_pid` / `guard_pid`，`kill -9 <R2 pid>`。**不要杀 worker，不要杀守护进程。**
3. 每 1 秒采样 worker_pid 与 guard_pid 是否存活，记录 worker 消失的时刻（期望 ≤ 5 秒）与守护进程自退的时刻。
   **观察关卡**：若 15 秒后 worker 仍在，`kill -9` 它、记录为 v02-e-fix 条目 1 在真实环境失败，**停下汇报，不启动第 2 次运行**。
   worker 自己死了才继续。
4. worker 消失后 2 秒内再执行一次 `collie run v02-e-drill2`：若守护进程还在，期望被拒绝、退出码 1，记下输出；守护进程退出后再启动。
5. 期望：`run.orphaned`、`worker.rescued` + wip 提交、`task.md` 有 `rescue_sha` 且「上一轮中断」一节含「请先核实」字样、`interrupted_at` 含 `orphaned`、R2 取证的 `commits_actual` 含 wip 提交。
6. 汇报把第 1~5 步的时间线单独列一段，这一段是 v0.2 的最终验收。
```


## 四、「已知环境问题」改动之前的全文（2026-12-14 之前；写的是旧机器的办法）


```text
## 已知环境问题

- CI 证据靠 `ci.token_file`（SPEC 3.1），不要把 token 放进环境变量；R2 读文件，worker 子进程看不到它。
- git 的 fetch 与 push **都走 ssh**：`remote.origin.url = git@github.com:CIPFZ/Collie.git`，不设 `pushurl`，密钥在本仓库
  `.git/config` 的 `core.sshCommand`。不要让 fetch 走 https：R2 判「已推送」要先 `git fetch origin`（`src/git.ts` `remoteContains`），
  https 凭据一失效（全局 `credential.helper store` 里的旧凭据）fetch 就 401，`remote_has_head` 变 false，规则 9 直接 FIX，
  CI 也不会去查（2026-10-23 e-fix 开跑前发现）。开跑前的自检加一条：`git fetch --quiet origin` 应在 5 秒内成功。
- 不要用全局环境变量改 remote 或 git 配置（会污染测试里的临时仓库）。
- **不要把要留着的东西放在 `/tmp`。** 这台机器的 `systemd-tmpfiles` 会删掉 `/tmp` 下 10 天没动过的文件（`/usr/lib/tmpfiles.d/tmp.conf`）；以前手工准备的固定版本目录 `/tmp/collie-r2` 因此少过 148 个被跟踪的文件（2026-11-24 查到）。
  手工准备的副本、日志放 `/data/tmp`；`collie follow` 自己建的固定版本目录在系统临时目录（这台机器是 `/data/tmp`）下，不受影响。
- 开跑前确认 `ci.token_file` 指向的文件还在、认证有效（2026-11-10：整个 `~/.config/collie/` 丢失，R2 悄悄退回匿名接口，一个批次白跑三次后 `fix_max`）。
  两步都不要把 token 打印出来：`test -s ~/.config/collie/github-token`；
  `curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $(cat ~/.config/collie/github-token)" "https://api.github.com/repos/CIPFZ/Collie/actions/runs?per_page=1"` 应输出 200。
  任一步不对就停下报告，不开跑。v04-b06 生效后 `collie smoke` 会自己查（SPEC 13.9）。
- **在别的 agent 会话里起 `follow`，它拉起的 agent 会继承那个会话的环境变量。** 2026-12-11 在一台新机器上第一次这样跑：agent 的初始化消息里带着那个会话所属工具的 18 个 skill、
  5 个 agent、3 个插件和一个自动记忆目录（都没有被用到；工具白名单里没有 Skill、Agent 这些工具）。要不要在起 `follow` 时把 `CLAUDE_CODE_PLUGIN_DIRS` 这类变量清掉，
  等所有者定（`docs/decisions/OPEN.md` 的 D17，SPEC 14.47）；定了再改这里。（所有者 2026-12-11 晚定了 D17 甲。v046-b61 已通过，从第四十二次队列起进固定版本：agent 的环境只带允许清单里的变量，会话记录落在 CLI 的缺省位置 `/root/.claude/projects/` 下，不再是 `/root/.tclaude/projects/`。CLI 自带的 skill、agent、插件是 D20 的事，还等所有者。）
  第四十二次队列查出清单少一个变量（`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`，少了它提示缓存不起作用，SPEC 14.53）。R1 曾在本项目的 `.collie/collie.toml` 里临时写整份 `[env] allow`（第四十三次队列）；v046-b69 把它加进了代码里的缺省清单，那一节 2026-12-12 去掉了（SPEC 14.54），现在用的是代码里那 17 项。
- **到 GitHub 的链路有时会停住几分钟**（2026-12-11：一条 `git push` 卡了 9 分钟，同一条命令里重试 8 秒就成功）。worker 结束回合后在等一条卡住的后台推送时，R2 会按卡死结束这个会话，没有损失，但汇报里会有 `worker.stalled`；
  看到就照实记，不要重跑。worker 手册里已经写了推送卡住时怎么做。
- **测试 agent、reviewer 被钩子拦下的命令进 journal（v046-b65 起）。** 三个角色的 `tool.denied` 都记，和各自 stream 文件里数的对得上；数 stream 文件时注意真实的拒绝信息开头是 `PreToolUse:Bash hook error: command matches bash_deny pattern`。
  第四十三次队列头一回有真的被拒（b68 的测试 agent 2 条，都拦得对），它接着换了写法就过去了，汇报里没提（SPEC 14.54）。**每一个有被拒命令的会话，把它之后的所有 Bash 命令过一遍**，看同一条命令有没有换了写法又出现（写进脚本再执行、`git -C . push`、`git checkout --` 换成 `git restore`）。
  两个手册 2026-12-12 起写着「被钩子拦下就停，不自己换写法再试」；又出现的写进汇报。
  从第四十五次队列起本项目配置里的名单认得 `git` 的全局选项，多了 `switch`、`clean`（v046-b73，SPEC 14.55）。它看的是 Bash 命令的全文：用 here-document 写的文件内容里，一段的开头是名单里的 git 命令时，那条命令会被拒（两个手册让它们用 `Write`、`Edit` 写文件）；重放命令时见到这种照实记成误拦，不算绕开。
- **`collie init` 现在连三份手册一起生成（v046-b75，2026-12-12 通过，SPEC 16.50、14.57）。** 手册是 `AGENT-worker.md`、`AGENT-tester.md`、`AGENT-reviewer.md`，写在目标仓库的根目录，是未跟踪的文件。
  你在实验克隆里跑过 `collie init` 的，做完把这三份连同生成的 `.collie/`、`.gitignore` 提交或删掉：留着未跟踪的，队列开头的 `worktree_clean` 过不了。
  以后在别的项目里真要用，也是先提交再起队列：测试 agent 的工作树只检出被跟踪的文件，手册没提交它读不到。
```
