# Collie 批次队列

> 唯一可修改者：R1 方案设计 Agent。其他角色只读。
> 优先级在方案确定阶段一次排定，批次随之固定，**不做滚动重新拆解**。
> v01 到 v045（v045-b18 除外）共 63 个已了结的批次在 [backlog-archive.md](./backlog-archive.md)（R1 2026-11-24 归档，SPEC 16.27、14.41）；R2 加载时两处都读。
>
> **R1 签发自查。** 2026-12-14 整理成四组（所有者定 D21 甲，第 17 条，SPEC 14.60），每条后面括号里是它来的那一回和 SPEC 小节。签发前逐条对照。
> 标「旧写法」的只适用于验收表里还写 grep 类命令的批次；带情形的批次验收只留 lint、类型检查、全量测试和本批次的验收测试。
>
> **一、条目与情形怎么写**
>
> - 条目正文必须写明要读的 SPEC 小节号（worker 不再通读 SPEC，task 也不带小节开头的说明文字）；小节号写在条目或情形里，不写在开头的说明里（说明文字不进任何任务书）（v04-b04、v045-b15 / v046-b03 后，13.12、13.13、14.21、14.23）。
> - 条目里要 worker 一定做到的事写成「必须」，并在验收里放一条能判定的命令，不写「能……就……」。
> - 每批最多 3 个条目，一批只做一件事；预计要动 5 个以上旧测试文件的批次单独成批，条目里不再带别的事（b43 的 worker 第 1 次用满了 60 分钟墙钟）（14.43）。
> - 一个批次不要既改 R2 又加新命令（v045-b01 因此用满了 200 轮）；改 R2 的条目单独成批，不和投影、多个测试文件的改动放在一起（v045-b06 用了 168 轮）（v045-b04、b05 / b06 后，14.8、14.11）。
> - 把一段留待以后的事拆成批次时，对着原来的清单逐项点一遍（16.14 留下四项，拆的时候漏了两项）（v046-b19、b20 后，14.31）。
> - 改已有模块的条目，写明哪些已有行为必须原样留下；允许改写的旧用例要点名，不写「与新行为冲突的可以改」这种交给 worker 判断的豁免（v045-b08 后，14.13）。
>   点名允许改写旧用例的批次：条目末句（「现有用例因本批次的改动而失败时只许做最小改动」）和「额外禁止」（「改点名之外的测试文件」）要写成不打架的，后者加上「按条目末句做的最小改动除外，逐条列出」。
> - 条目里不写「发现别的现有用例失败一律停下」，写「只许做新行为直接要求的最小改动并逐条列出，拿不准才停下」（b14 照「停下」把代码推了上去，主分支红了 26 分钟）（v046-b14 后，14.27、16.15）。
> - 条目里允许「改某条断言看的对象」时，同时写明「不许删这条断言」，并在指令里请操作员把被守的那一处撤掉、看测试变不变红（两条残留检查被删，reviewer 判为合理）（v046-b09 后，14.26）。
> - 写「输出不变」时写明是哪些输出（文字、JSON 都算），验收里各比一次；让测试删或改的文件，不能是 R2 自己本来就会重写的那个（v046-b19、b20 后，14.31）。
> - 条目要求展示某个值时，写明它取自哪个事件的哪个字段，并核对 R2 确实写了它；只读命令的测试至少有一组夹具来自 fake runner 跑出的真实运行；要求「数据来自真实运行」时点名是哪几条断言（v04-b04、v045-b04 后，13.12、13.13、14.8）。
> - 给一个函数加「防卡死」这类参数时写成必填的；写成可选的，每一处调用都要靠用例逐个守（v046-b68 的 `push` 写成可选，9 处调用里 6 处没有用例守；已由 v046-b74 改成必填）（v046-b68 后，14.54）。
> - 写缺省清单、白名单这类「放行哪些」的东西时按需要逐个写名字，不写通配的一类（b61 的 `ANTHROPIC_*` 把那个会话带来的 12 个变量也放了进去）（14.53）。
> - 批次写「本批次只改 X」时，写明 worker 给新加的内部函数补的单元测试算不算在内（b60 的 worker 加了 4 条、却报「无偏离」，reviewer 打了 ✓）；规矩本身在 SPEC 16.2 第 4 步（D21 第 21 条）（v046-b57、b60 后，14.51）。
> - 依赖只认 `passed` 的批次：给被拦的批次补测试时，依赖不能写那个批次（它是 `blocked`，写了永远选不中），写它依据的那个已通过的批次。
> - 要测试 agent 往沙箱配置里加一个键时，模板里不能有同名的真键（实现之后会重复）。
> - 「可改的受保护路径」加冒号独占一行就是小节标签，说明文字里提到它时不要让它独占一行（v046-b32 之后）。
> - 条目里有「只做一次」「重试」「退避」这类跨多圈才看得出的行为，写明「连续 N 圈之后是什么样」并要求测试真的走 N 圈；多圈行为的情形要一直写到「恢复之后」为止（失败几圈、恢复、再走几圈之后是什么样）（v045-b04、b05 / b06 后，14.8、14.11）。
> - 情形里每一个期望都单独想一遍在现有代码上成不成立：测试 agent 会把一条情形拆成几条用例，[新] 里混着现在就成立的期望，会被红检查判成「本该失败却通过」；现在就成立的归到 [保持]（v046-b34 后，14.37）。
> - [新] 情形里不夹「输出是合法 JSON」这类现在就成立的话；情形只写了「被拒绝的」时，补一条「被接受的」（v046-b40 后，14.41）。
> - [新] 情形里先想清楚现有代码在这个脚本下会怎样失败；「退出码是几」「被调用了几次」这类在出错的路上也可能碰巧成立的期望，放进 [保持] 或换一种现在一定不成立的写法（v046-b43 签发时）。
> - **[保持] 情形只写定了以后也不许变的行为**（2026-12-14，14.60）。「这一批不改 X」「键恰好是这些」这类只对本批成立的话，不写成验收测试：它在受保护目录里，以后所有者定了要改这个行为时，没有哪个角色能改（v046-b69 的 K4 挡住了 D20 的批次，D22）。
> - 一批是为了某个真实的命令或数据做的，情形里至少有一条用它的真实形状（b35 为变异检查做，情形里的脚本却都只往一个输出流打印）（v046-b35、b36 后，14.38）。
> - 被拦的批次代码已经在主分支上时，补测试的批次不带情形（情形会全是 [保持]，测试 agent 那一步要至少一条 [新]）（v046-b37 后，14.39）。
> - 加粗情形里写了「X 的时候」，就写明测试怎样造出 X，并在验收里放一条「把修复撤掉，这条测试必须失败」由操作员核对；不许用 `.gitignore` 之类的办法绕开要造的情形（v046-b24、b25 后，14.34）。
> - 加粗情形里写到的操作步骤（如「把状态格改回 pending 再跑」），先核对这条路在 R2 里走不走得通；走不通的不写（v046-b30 后，14.36、16.22）。
> - 条目里写到工具的行为（如「钩子跟着用例的时限走」）先查证再写，那一句是错的：vitest 的钩子时限是配置里的 `hookTimeout`（v046-b24 的时限后，14.35）。
> - 条目里举例时不拿本仓库的现状当例子（「本仓库的配置就没有这两项」被写成了断言）（v046-b07 / b08 后，14.25）。
> - 条目里解释现有代码行为的那一句（「所以动作是 X」）、举的例子（「把值换成 Y」），写之前对着代码核一遍它真的走到要守的那一支（b70 的 `handledBase` 那句、b71 的 `deadbee` 例子都不准，worker 自己写明了）（v046-b70、b71 后，14.55）。
> - 动 git 工作区的批次，加粗情形里要有「工作区里另有未跟踪文件时」；冲突类用例写明要内容冲突（v046-b22 后，14.32）。
> - 改匹配、分段这类规矩的批次，情形里要有关键字开头、括号、注释、引号里带着分界符这些不常见的写法（b55 漏了 `if …; then git push; fi` 一类，操作员事后才查出来）。
> - 情形里用来守某条规矩的命令，要挑「只拿掉这一处它就会红」的写法，签之前逐条想一遍（b55 的 K1 用 `echo 'git push'` 守单引号，里面没有分界符；S4 守的是 `&&` 不是 `(`）（v046-b55 后，14.49）。
> - 条目里写了「不论因为什么结束」「这几行都不变」这种全覆盖的要求，情形就要把每一处各列一条，或者写明只守哪几处（b59 的 9 条结束路只守了 3 条，b56 的「收工那一行不变」没有落成用例）（v046-b56、b59 后，14.50）。
> - 条目里点名的每一处（每一条事件、提示词里的行、任务书里的行），情形里都要有一条用例看得到它；签之前对着条目逐处数一遍（b53 的条目点名了 7 处，情形漏了 `ci.wait_timeout`，reviewer 做实验查了出来）（v046-b53 后，14.48）。
> - 情形里写到「某个角色判什么」之前，对着流程想一遍那一步会不会被跳过（取证没过的运行不拉 reviewer，b53 的 S4~S6 却写了「假 reviewer 判 PASS」）。
> - 情形里让某个角色带上它配置里没有的工具时，运行器那道检查会抛 `exceed the whitelist`——情形里要写明「配置只把该角色的白名单换成这几个」，测试 agent 照原文写会两头都抛错（b51 的 S1、K1）（v046-b51 后，14.47）。
> - 写「接口要哪些变量」的清单时，除了认人、找路的，还要问「CLI 在这台机器上要带着哪个变量才和操作员试的时候一个样」。情形里写「有 A、没有 B」之前先想一遍会不会太弱，要求完整写法的把完整写法写进情形（b65 的 S4：标题的规则号去掉也不红）（14.53）。
> - 情形要用到现有类型上还没有的字段时，在「接口」里写明；「接口」里点出可以照着搭的现有测试文件。
> - 条目里让测试查「某个声明长什么样」（参数表、字段、导出），把等价的改写各列一条——带默认值、并上 `undefined`、改回可选、改名——并写明它们都必须红；只写「有 X、没有 Y」的文本检查拦不住等价的改写（b76 的「有 `timeoutMs: number`，没有 `timeoutMs?`」是 R1 这么写的，带默认值就过了）（v046-b76 后，14.57）。
> - 批次里拿一个可能是短 sha 的值去比 40 位时，写明先解析（b57：next.md 的「固定版本」是 7 位，worker 不自己解析就每圈重建）（14.51）。
> - 断言 `collie init` 写不写手册的用例，目标仓库不能是 `Sandbox` 的 `box.root`（它本来就带着 `AGENT-worker.md`、`AGENT-reviewer.md`），要另建一个空的。
>
> **二、验收命令**
>
> - 有可测行为的批次按「情形」写，验收只留 lint、类型检查、全量测试与本批次的验收测试；变异检查已在全局命令里，验收表里不再单独写。
> - 验收不数用例个数（夹具里的 `it(` 也会被数进去），改成点名用例组的标题（v045-b15 / v046-b03 后，14.21、14.23）。
> - 改已有模块的条目，给容易被顺手删掉的那几条已有行为各配一条验收（v045-b08 后，14.13）。
> - 新测试文件要建 git 仓库、用临时目录的，验收里加一条「没有 git 全局身份、系统临时目录里有别人的同名前缀目录」时也通过的命令：CI 的机器和开发的机器不一样，worker 看不到 CI（v046-b07 / b08 后，14.25）。
> - 额外禁止里列了的命令（如 `reset`），验收里加一条 grep 守住（v046-b22 后，14.32）。
> - 旧写法（验收表里还写 grep 类命令的批次）：条目里每一条「测试要注入 X / 用 Y 替代 Z」的要求，验收必须同时 grep 源文件和对应测试文件，只 grep `src/` 的验收抓不住「接口做了、测试没用上」（b04：只注入 now；b04-fix：指纹可注入但场景 G 没注入）（v02-b04-fix 后）。
> - 旧写法：凡验收表含 grep 类结构检查的批次，结构检查同时写成测试，放进 `npm test` 跑得到的测试文件里（2026-12-14 起不再限定 `test/invariants.test.ts`，D21 第 18 条；要进变异清单的，放在变异副本里跑得起来的文件——那一份在变异副本里跑不起来，16.34）；验收里的 grep 只负责在本批次把它第一次立起来，条目里写明「同步加进哪个测试文件」（SPEC 3.2）。
>
> **三、改角色工具与手册**
>
> - 改某个角色工具的批次，签之前查到运行器那一层（`src/runner/claude.ts` 的 SDK 选项与 SPEC 11.2），只查角色模块与配置会漏掉运行器另外拿掉的工具（v046-b49 后，14.46）。
> - 写「隔离靠什么兜底」之前，对着那一条检查的正则与调用处读一遍它到底管到哪里（`bash_deny` 带行首锚点，只管写在最开头的命令，14.46 却把它写成了兜底）（v046-b51 后，14.47）。
> - 计划里写「某批通过后 R1 改某个角色的手册」之前，先读代码里拼给那个角色的提示词；手册与提示词说法相反时要一起换（手册一改就生效，提示词跟固定版本走）（v046-b46 后，14.44、16.31）。
> - 手册是 R1 的文档，R1 自己改，不放进批次（v046-b17 后，14.30）。
> - 手册里写「某某会被拦下」时，同时写清被拦下之后怎么办、哪种写法是可以的（测试 agent 被拦的 `git checkout -- src` 本来是撤自己改动的正当做法，手册没说该用 `git restore`，它自己换写法过去了，没提）。
> - 让钩子对新的角色生效时，问一句它被拦下的命令记不记得到（`tool.denied` 只有 worker 的回调记进 journal）（14.51）。
> - 改了 agent 怎么调模型接口的东西（环境、模型、提示词），落地后的第一轮请操作员对用量（每个会话没命中缓存的输入 token）和花费（v046-b61 落地后、b65、b66 后，14.53）。
> - 往配置里加一个带缺省值的可选项时，查一遍 `test/config.test.ts` 的 `has the limits of SPEC 3.1` 有没有整份比较。
> - 本项目配置里写一份会代替缺省值的整段时，记下什么时候把它去掉（v046-b69 进了固定版本之后去掉 `[env]`；2026-12-12 已去掉，14.54）。
> - 签会改函数签名的批次之前，除了查「有没有用例直接调用它」，还要查 `test/acceptance/` 里对它的类型断言（`as unknown as`、`as`）和替身的类型：实现之后断言变多余，lint 就红，而验收测试受保护、没人能回来改（v046-b74 撞上了 v046-b68 的一处）（v046-b74 后，14.56）。
> - 条目里「R1 查过」要写明查的是什么（v046-b74 写的是「没有用例直接调用 `push`」，只查了调用，没查断言）。
> - **签会改选项、配置、事件这一类「形状」的批次之前，把改动打进副本、带着全部验收测试跑一遍**，看哪些 [保持] 会变红（2026-12-14，14.60：v046-b69 的 K4）。
>
> **四、签发前的自查命令**
>
> - 签批次前先查现有测试里谁守着要改的行为，在条目里写「R1 查过」哪几条（v045-b15 / v046-b03 后，14.21、14.23）。
> - 签发前还要查钉死完整清单的用例（事件序列、事件类型个数、整段配置对象、变异清单项数）（v046-b14 后，14.27、16.15）。
> - 写「R1 查过：某一处不读模板、不受影响」之前，把那一条用例读一遍（b62：`test/runner-claude.test.ts` 第 143 行就读模板）（v046-b61、b62 后，14.52）。
> - 基线的 lint 或类型检查红着的时候，不签带情形的批次：红检查的静态检查在只多了验收测试的树上跑，过不了；先签不带情形的修补批次把基线修绿（v046-b77 排在 v046-b75 前面就是这个原因）。
> - 签完先 `show` 一遍（`npx tsx src/cli.ts show <批次>`）；条目之间互相对一遍，尤其是「要做的清理」和「要保留的现有断言」会不会打架；点名的文件先 `grep` 确认（超时写成了 `scenario-n`，实际在 `follow`）（v046-b17 后，14.30）。
> - 在主仓库里执行 `git clean` 这类会删别人文件的命令不签（v046-b17 后，14.30）。
> - 队列参数（如 `--max`）碰到没跑过的情形之前，先用假 runner 试一遍（v045-b08 后，14.13）。
> - 写进规格的自查办法，先确认用到的命令出错时会报错。
> - next.md 里写固定版本目录的名字时照实算：实现取的是「固定版本」那一行写的那一串 sha 的前 12 位，那一行写 7 位，目录名就是 7 位。
> - next.md 里写「`follow` 会怎么做」（建不建目录、装不装依赖、要多久）之前先读代码或对着 SPEC 的那一节看一遍——14.4 第 2 步写着锁文件相同就把 `node_modules` 链接进去，R1 没读就写了「会多花一点时间装依赖」（第四十七次队列后，14.58）。
> - 写「固定版本和 HEAD 只差什么」之前，先把自己这一轮的提交算进去。
> - R1 复核自查：检查工具报「全部被发现」「全部通过」时先做一次对照——不做任何改动走一遍它的判定路径，结果应该是「没被发现」；对照没做过的结论不写进规格（「变异检查 44 项全部被发现」里有 9 项是测试文件加载失败）（v045-b09 后，14.16）。
> - 汇报里说某个显示是几位 sha 之前，先看渲染的地方是不是有意缩短的（`progress.md` 的「提交」一行用的是 `short()`）。

更新时间：2026-12-14
当前版本：v0.4 已于 2026-11-16 记为收口（SPEC 13.24）；在做 SPEC 第 14 章「收掉操作员」与第 15 章，v045-b01 到 b10 已通过，v045-b11 是 `blocked`（代码已在 main 上，被拦的原因是 R2 的缺陷，见 SPEC 14.16）；所有者 2026-11-17 已裁定（SPEC 14.17）；v045-b12 到 b18 与 v046-b01 到 b16 已通过（SPEC 14.19~14.28）；v046-b08 是 `blocked`（代码已在 main 上，随 v046-b09 取证，见 SPEC 14.26）；v046-b17 是 `blocked`（两次因模型接口中断，改签为 v046-b20，见 SPEC 14.30）；v046-b18 到 b22、b24、b25、b27 已通过（SPEC 14.31~14.34；v046-b21 是第一个带情形的批次，v046-b25 是单批次重跑通过、状态格由 R1 改）；v046-b23 是 `blocked`（改签为 v046-b26）；v046-b26、b28、b29 已通过（SPEC 14.35）；v046-b30、b31、b32 已通过（SPEC 14.36）；v046-b33、b34 已通过（SPEC 14.37）；v046-b35、b36 已通过（SPEC 14.38）；v046-b37 是 `blocked`（代码采纳，补测试的是 v046-b39，SPEC 14.39）；v046-b39、b38 已通过（SPEC 14.40）；v046-b40 已通过，最早的 63 个批次已归档到 `docs/backlog-archive.md`（SPEC 14.41）；v046-b41、b42 已通过（SPEC 14.42）；v046-b43 已通过（SPEC 14.43）；v046-b44、b45、b46 已通过（SPEC 14.44）；v046-b47、b48 已通过，第 14 章已收口（SPEC 14.45）；v046-b49 是 `blocked`（代码已在 main 上，被拦的原因是 SPEC 11.2 仍拿掉 reviewer 的写工具，见 SPEC 14.46；它缺的那一处由 v046-b51 补上，SPEC 14.47）；v046-b50、b51、b52 已通过（SPEC 14.47）；本项目配置里 reviewer 从 2026-12-11 起带 `Write`、`Edit`，可以在临时工作目录里做实验（SPEC 14.47）；v046-b53 已通过（SPEC 14.48；它的 reviewer 查出的一条测试缺口由 v046-b58 补）；v046-b54、b55 已通过（SPEC 14.49；b55 的 reviewer 查出的测试缺口由 v046-b60 的 [保持] 情形补）；v046-b59、b56 已通过（SPEC 14.50；它们的 reviewer 查出的测试缺口由 v046-b63、b64 补）；v046-b57、b58、b60 已通过（SPEC 14.51；b57、b60 的 reviewer 查出的测试缺口由 v046-b66、b67 补）；v046-b61、b62、b63 已通过（SPEC 14.52；b61 的 reviewer 查出的测试缺口由 v046-b69 守住，b63 之后的 `end` 那一行由 v046-b70 补）；v046-b64、b65、b66 已通过（SPEC 14.53；b65、b66 的 reviewer 查出的测试缺口由 v046-b71 补）；v046-b67、b68、b69 已通过（SPEC 14.54；b68 的 reviewer 查出的测试缺口由 v046-b74 补）；v046-b73、b70、b71 已通过（SPEC 14.55；b73 落地后 R1 把模板里的正则照抄进了本项目配置）；v046-b74 是 `blocked`（代码已在 main 上：`push` 的时限参数必填；被拦的原因是 R1 签发时没查到 v046-b68 的验收测试里有一处类型断言会跟着变多余，worker 上报 `acceptance_disputed`；lint 由 v046-b77 修、测试由 v046-b76 补，SPEC 14.56）；v046-b77、b76、b75 已通过（SPEC 14.57；主分支回绿，`collie init` 生成三份手册；它们的 reviewer 查出的 4 条测试缺口由 v046-b78 补）；v046-b78 已通过（SPEC 14.58；固定版本从第四十七次队列起是 `a3e481a`）；待跑的是 v046-b79（SPEC 16.54，只改测试）和 v046-b80（SPEC 16.56，批次授权加一类），第四十八次队列跑这两批（SPEC 14.59、14.60）；所有者 2026-12-14 定了 D19、D20、D21、D22（SPEC 14.60），D20 的批次（SPEC 16.55）等 v046-b80 进了固定版本再签，队列由 `collie follow` 跑；本项目配置的全局命令里有变异检查，每次取证都跑
配套：[SPEC.md](./SPEC.md) 第 7 章里程碑、第 8 章验收场景

---

## 队列总览

| 优先级 | 批次 | 标题 | 依赖 | 状态 |
|---|---|---|---|---|
| 64 | v046-b01 | 配置解耦：测试不再盯着本仓库 .collie/collie.toml 里的数值 | v045-b13 | passed |
| 65 | v045-b18 | 运行器：失败的返回值一定带结束原因 | v045-b15 | passed |
| 66 | v046-b02 | 测试 agent 的角色模块：角色、配置段、提示词（不接进队列） | v046-b01 | passed |
| 67 | v046-b03 | 红检查：验收测试在没有实现时，新行为的全部失败、要保持的全部通过（不接进队列） | v046-b01 | passed |
| 68 | v046-b04 | 条目的「情形」写法：backlog 解析情形与接口，测试 agent 只拿情形（不接进队列） | v046-b02 | passed |
| 69 | v046-b05 | 红检查加静态检查：只多了验收测试的树上 lint 与类型检查必须通过（不接进队列） | v046-b03 | passed |
| 70 | v046-b06 | 情形与接口的列表允许空行；测试 agent 提示词两处小修（不接进队列） | v046-b04 | passed |
| 71 | v046-b07 | 配置加 tester_max 与静态检查命令、三个事件类型、test/acceptance 受保护（不接进队列） | v046-b05 | passed |
| 72 | v046-b08 | 测试 agent 这一步的模块：拉起、红检查、重写、只取走点名的文件（不接进队列） | v046-b06, v046-b07 | blocked |
| 73 | v046-b09 | 测试只依赖自己带的环境：git 身份、私有临时目录、不绑本仓库配置；沙箱可留 journal | v046-b06, v046-b07 | passed |
| 74 | v046-b10 | prepareAcceptance 收尾：带回测试 agent 的回复、类别标错不再重拉（不接进队列） | v046-b09 | passed |
| 75 | v046-b11 | R2 诊断信息：规则 9 重跑的 task 带 CI 链接；查裁定提交 CI 出异常时记事件 | v046-b09 | passed |
| 76 | v046-b12 | 接线前的铺垫补齐：测试 agent 的事件与中止、类别标错清单；三处测试小修（不接进队列） | v046-b10 | passed |
| 77 | v046-b13 | 活性指纹不占索引锁：R2 在 worker 工作期间不改写 .git/index | v046-b09 | passed |
| 78 | v046-b14 | R2 凭提交号认自己的提交：规则 2 不再按提交说明的开头跳过 | v046-b11 | passed |
| 79 | v046-b15 | 接线第一块：带情形的批次在写 task 信封之前先拉起测试 agent | v046-b12, v046-b14, v046-b16 | passed |
| 80 | v046-b16 | prepareAcceptance 里运行器抛错的两种情形；两条空过的测试改实（不接进队列） | v046-b12 | passed |
| 81 | v046-b17 | 接线收尾一：被跟踪文件不进提交、heartbeat 阶段改回、测试 agent 单独墙钟、放宽超时 | v046-b15 | blocked |
| 82 | v046-b18 | 接线收尾二：带情形的 worker 任务书多出情形与接口两节、写明验收测试不能改 | v046-b15, v046-b20 | passed |
| 83 | v046-b19 | 接线收尾三：why 与 report 显示测试 agent 的花费 | v046-b18 | passed |
| 84 | v046-b20 | v046-b17 改签：测试 agent 动过的被跟踪文件恢复原样、heartbeat 与墙钟补测试、放宽超时，把主分支修绿 | v046-b15 | passed |
| 85 | v046-b21 | 没有测试 agent 的运行，why 与 report 的 JSON 里不出现测试 agent 的键（第一个带情形的批次） | v046-b19 | passed |
| 86 | v046-b22 | 批次在队列里最终被拦时的收尾：撤销救援提交的改动、拿掉本批次的验收测试 | v046-b20 | passed |
| 87 | v046-b23 | 模型接口出错的 worker 会话算可续跑的中断：先等一段时间，自动续跑一次 | v046-b22 | blocked |
| 88 | v046-b24 | 小修：reviewer 读这一次运行的信封；两处守不住的测试改实 | v046-b20 | passed |
| 89 | v046-b25 | 收尾只提交自己改的路径：不提交未跟踪文件、冲突时只用 revert --abort | v046-b22 | passed |
| 90 | v046-b26 | （v046-b23 改签）模型接口出错的 worker 会话算可续跑的中断：先等一段时间，自动续跑一次 | v046-b25 | passed |
| 91 | v046-b27 | 开跑前检查：运行器退出码非零算不过，写出结束原因与用时 | v046-b20 | passed |
| 92 | v046-b28 | 测试改实：reviewer 信封、收尾的未跟踪文件与内容冲突三处造出真正的情形 | v046-b25 | passed |
| 93 | v046-b29 | 同一个 head_sha 第二次被规则 9 降级就上报，不再自动重跑（D10） | v046-b26 | passed |
| 94 | v046-b30 | 小修：rule9_same_head 只看这一次的 head_sha；api_error 续跑总带 waited_secs | v046-b29 | passed |
| 95 | v046-b31 | CI、lint、测试配置列为受保护路径，变异清单加三项（第 16 章第 2 步） | v046-b29 | passed |
| 96 | v046-b32 | 批次授权：条目点名的受保护路径由 worker 改，不计入受保护文件改动行数（D9） | v046-b31 | passed |
| 97 | v046-b33 | 测试时限提到 300 秒（第一个用批次授权的批次） | v046-b32 | passed |
| 98 | v046-b34 | 授权路径的两处补全：报错信息的说法、带 .. 的写法有测试守着（带情形） | v046-b32 | passed |
| 99 | v046-b35 | 没过的验收命令留下输出的末尾：进运行日志与重跑的任务书（带情形） | v046-b34 | passed |
| 100 | v046-b36 | worker 认为验收测试写错了：汇报里声明，R2 不拉审核、不计返工、上报停下（带情形） | v046-b34 | passed |
| 101 | v046-b37 | 输出末尾按两个输出流各取，变异检查没过时看得到是哪一项（带情形） | v046-b35 | blocked |
| 102 | v046-b38 | 三处上报合成一个函数，推送由 9 处变成 7 处（只重构） | v046-b36, v046-b39 | passed |
| 103 | v046-b39 | 给 v046-b37 已在主分支上的输出末尾取法补测试（只改测试） | v046-b35 | passed |
| 104 | v046-b40 | 批次清单归档：已了结的批次挪进归档文件，解析时两处都读（带情形） | v046-b38 | passed |
| 105 | v046-b41 | status、why、report 不再吞掉批次清单的错误（带情形） | v046-b40 | passed |
| 106 | v046-b42 | preflight --smoke 的用时上限：调一次模型超过 60 秒算不过（带情形） | v046-b27 | passed |
| 107 | v046-b43 | 先取证再审核：取证没过就不拉起 reviewer（需求审查第 1 批，带情形） | v046-b38 | passed |
| 108 | v046-b44 | follow 超时之前先同步，每圈打印一行（带情形） | v046-b43 | passed |
| 109 | v046-b45 | why 认得被跳过的 reviewer；重跑任务书的「声称不符」不再渲染成空（带情形） | v046-b43 | passed |
| 110 | v046-b46 | 把 R2 的取证结果交给 reviewer，它输出里的证据一块改成可选（需求审查第 2a 批，带情形） | v046-b43 | passed |
| 111 | v046-b47 | reviewer 的提示词：拿到取证结果时不再要求重跑验收命令（带情形） | v046-b46 | passed |
| 112 | v046-b48 | reviewer 的结论多一栏 test_gaps：通过但有测试缺口时队列停下（需求审查第 2b 批，带情形） | v046-b46 | passed |
| 113 | v046-b49 | reviewer 能在自己的工作目录里写临时实验，结束后 R2 查主工作区（需求审查第 3 批，带情形） | v046-b48 | blocked |
| 114 | v046-b50 | why 显示 reviewer 的 test_gaps（带情形） | v046-b48 | passed |
| 115 | v046-b51 | 真实运行器对 reviewer 只拿掉 MultiEdit、NotebookEdit；补 v046-b49 的测试缺口（带情形） | v046-b48 | passed |
| 116 | v046-b52 | 模板配置的模型改成 claude-opus-5-5 | v046-b48 | passed |
| 117 | v046-b53 | R2 把 worker 写的 `head_sha` 展开成 40 位再往下传（带情形） | v046-b52 | passed |
| 118 | v046-b54 | 测试补硬：运行器与 reviewer 的清单是同一份定义；`test_gaps:` 那一行的位置（只改测试） | v046-b51 | passed |
| 119 | v046-b55 | `bash_deny` 对复合命令的每一段简单命令都查（带情形） | v046-b52 | passed |
| 120 | v046-b59 | 通过但有 `test_gaps` 时队列不停下，跑完这一轮再停（带情形） | v046-b48, v046-b55 | passed |
| 121 | v046-b56 | `follow` 每圈那一行带上时间（带情形） | v046-b52 | passed |
| 122 | v046-b57 | `follow` 复用固定版本目录之前先查它完整（带情形） | v046-b56 | passed |
| 123 | v046-b58 | 给 `ci.wait_timeout` 的 `head_sha` 补一条用例（只改测试） | v046-b53 | passed |
| 124 | v046-b60 | `bash_deny` 分段再补三处：`)`、段首的关键字、注释（带情形） | v046-b55 | passed |
| 125 | v046-b61 | 运行器交给 agent 的环境变量只留一份允许清单（带情形） | v046-b55, v046-b60 | passed |
| 126 | v046-b62 | 模板里 reviewer 的缺省工具加上 `Write`、`Edit`（带情形） | v046-b51, v046-b61 | passed |
| 127 | v046-b63 | 测试补硬（三）：`follow` 的「收工」那一行不变、`notify_*` 两圈的行带时间（只改测试） | v046-b56 | passed |
| 128 | v046-b64 | 测试补硬（四）：队列 6 条结束路上补记攒下的 `queue.paused`（只改测试） | v046-b59 | passed |
| 129 | v046-b65 | R2 两处小修：测试 agent、reviewer 的 `tool.denied` 记进 journal；reviewer 被跳过时 `progress.md` 的标题照实写（带情形） | v046-b43, v046-b55 | passed |
| 130 | v046-b66 | 测试补硬（五）：固定版本目录的三处（只改测试） | v046-b57 | passed |
| 131 | v046-b67 | 测试补硬（六）：`bash_deny` 分段的三处（只改测试） | v046-b60 | passed |
| 132 | v046-b68 | R2 和 `follow` 的 `git push` 带时限（带情形） | v046-b44, v046-b59 | passed |
| 133 | v046-b69 | 缺省清单里 `ANTHROPIC_*` 收成三个名字；两头都带 `*` 的项拒掉；守住整份清单（带情形） | v046-b61 | passed |
| 134 | v046-b73 | 模板的缺省 `bash_deny` 认得 git 的全局选项；名单加 `switch`、`clean`（带情形） | v046-b55, v046-b60 | passed |
| 135 | v046-b70 | 测试补硬（七）：`follow` 的 `end` 那一行；`reviewer-isolation` 的组名（只改测试） | v046-b63, v046-b62 | passed |
| 136 | v046-b71 | 测试补硬（八）：`progress.md` 的完整标题；固定版本目录的两处（只改测试） | v046-b65, v046-b66 | passed |
| 137 | v046-b74 | `git push` 的时限不能漏传；宽限之后的 `SIGKILL` 有用例守（带情形） | v046-b68 | blocked |
| 138 | v046-b77 | eslint 对验收测试不查「多余的断言」（不带情形） | v046-b31, v046-b68 | passed |
| 139 | v046-b76 | 测试补硬（九）：给 v046-b74 已在主分支上的做法补两处测试（只改测试） | v046-b68 | passed |
| 140 | v046-b75 | `collie init` 把三份手册带过去（带情形） | v046-b73 | passed |
| 141 | v046-b78 | 测试补硬（十）：`push` 的时限没有默认值；`collie init` 的复制源、缺多份、不写的路上没有手册（只改测试） | v046-b76, v046-b75 | passed |
| 142 | v046-b79 | 测试补硬（十一）：`push` 等的是传进来的时限；`test/notify.test.ts` 不往系统临时目录留目录（只改测试） | v046-b76, v046-b78 | pending |
| 143 | v046-b80 | 批次授权的范围加上别的批次的旧验收测试文件（带情形） | v046-b34 | pending |

状态取值限 `pending` / `running` / `passed` / `blocked`（SPEC 3.2 枚举）。
本文件是批次的事实源，`task.md` 是其派生物；二者不一致时以本文件为准并重新签发 task。

---

## v046-b01 配置解耦：测试不再盯着本仓库 .collie/collie.toml 里的数值

优先级：64　依赖：v045-b13

分工改造的第 1 步（SPEC 第 16 章）。现在 7 个测试文件从仓库根加载 `.collie/collie.toml`，其中三处断言了它的具体数值。这个文件是受保护路径，worker 改不了，
所以本项目的任何阈值都没法单独调整。规格见 SPEC 16.9（读这一节；背景在 16.5）。

条目：
1. 新文件 `test/support/template-config.ts`，导出 `templateConfig()`：读 `templates/collie.toml`，把 `{{name}}`、`{{repo}}` 换成固定值后解析，返回配置对象。
   下面 7 个测试文件里从仓库自己的 `.collie/collie.toml` 取配置的地方（`loadConfig(repoRoot)` 与 `loadConfig(join(import.meta.dirname, '..'))`）都改用它：
   `test/cli.test.ts`、`test/config.test.ts`、`test/evidence.test.ts`、`test/reviewer-isolation.test.ts`、`test/reviewer.test.ts`、`test/runner-claude.test.ts`、`test/worker.test.ts`。
   `test/config.test.ts` 只留一条读本仓库配置的用例：它能加载、能通过校验，不断言任何数值。
   **做完之后的样子：把 `.collie/collie.toml` 里 reviewer 的 `max_turns` 改成 61、`wallclock_secs` 改成 3601，`npm test` 仍然全过。**
   **这一条由操作员在队列结束后在仓库副本里验证。你不要改 `.collie/collie.toml`，临时改也不行：它是受保护路径，留在工作区里会被拦停**
2. `scripts/mutation.ts`：临时副本不再复制 `.collie/`，改为复制 `templates/`（`test/evidence.test.ts` 改读模板之后不再需要本仓库的配置）。清单的 42 项不动。
3. 允许改写的旧用例只有下面几处，每一处都在「偏离或疑问」里列出用例名、原断言、现断言：
   `test/config.test.ts` 的 `config: the repository .collie/collie.toml` 一组（6 条）：断言的数值原样保留，一条不删、不放宽，只把对象从本仓库配置换成模板配置，组名相应改掉；`project` 那一条按 `templateConfig()` 填的固定值断言。
   `test/cli.test.ts` 的 `renders to exactly the SPEC 3.1 config the repository uses (no drift)`：改成「模板填上名字和仓库地址后能通过校验」，不再和本仓库配置比；`init derives the repo from an SSH origin…` 里的 `config.limits` 改成和模板配置的 `limits` 比。
   `test/reviewer.test.ts` 的 `launches role reviewer in root with the configured turns`：`maxTurns: 60` 改成取所用配置对象里的值。
   `test/invariants.test.ts` 加「`test/` 下的测试文件里，从仓库根加载配置的只有 `test/config.test.ts` 里的一处」。

本批次只改上面点名的 7 个测试文件、`test/support/template-config.ts`、`test/invariants.test.ts`、`scripts/mutation.ts`。不应改动 `test/invariants.test.ts` 已有的任何数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 改过的 7 个测试文件通过 | `npm test -- test/cli.test.ts test/config.test.ts test/evidence.test.ts test/reviewer-isolation.test.ts test/reviewer.test.ts test/runner-claude.test.ts test/worker.test.ts` | exit 0 |
| 取模板配置的函数存在，7 个文件都用上了 | `grep -qE "export function templateConfig" test/support/template-config.ts && grep -lE "templateConfig\(" test/*.test.ts \| grep -c . \| grep -qE "^([7-9]\|[1-9][0-9])$"` | exit 0 |
| 从仓库根加载配置的只剩 config.test.ts 里的一处 | `grep -nE "loadConfig\((repoRoot\|ROOT\|join\(import\.meta\.dirname)" test/*.test.ts \| grep -v "^test/invariants.test.ts:" \| grep -c . \| grep -qx 1 && grep -qE "loadConfig\((repoRoot\|ROOT\|join\(import\.meta\.dirname)" test/config.test.ts` | exit 0 |
| 变异副本复制模板，不再复制 .collie（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" scripts/mutation.ts \| grep -qF "'.collie'" && grep -qF "'templates'" scripts/mutation.ts` | exit 0 |
| 变异检查全部被发现，工作区里没有留下报告 | `out=$(npx tsx scripts/mutation.ts 2>&1) && printf '%s\n' "$out" \| tail -n 1 \| grep -qE "^mutation: caught 42 survived 0 invalid 0 timeout 0 stale 0$" && ! test -e .vitest` | exit 0 |
| 不变量同步 | `grep -qE "templateConfig\|template-config" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`，临时改也不行）；改动 `templates/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/` 下任何文件；改动 `test/support/sandbox.ts`
- 删除或跳过任何测试；改写条目 3 点名之外的任何已有断言；把点名用例里断言的数值删掉或放宽；从变异清单里去掉任何一项
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v045-b18 运行器：失败的返回值一定带结束原因

优先级：65　依赖：v045-b15

v045-b15 之后，只有一条结果消息时返回值有 3 处和以前不同（操作员实测，R1 读代码确认，SPEC 14.21）。其中一处自相矛盾：成功的结果消息之后 SDK 抛错，退出码非 0 却没有结束原因。
规格见 SPEC 14.22（读这一节；三处的来历在 14.21）。

条目：
1. `src/runner/claude.ts` 的 `run`：SDK 抛错的分支里，汇总出来没有结束原因的，记 `error`（被软停的仍是 `stopped`，有 `error_max_turns` 的仍是 `turns_exhausted`）。
   另外两处是 v045-b15 带来、现在定为正确的行为，不改代码，只补测试：一条 `subtype: success` 但 `is_error: true` → 结束原因 `error`；成功但文本为空 → 不带 `finalText`。
   **做完之后：`run` 的任何返回值，只要退出码不是 0，就带结束原因**
2. `test/runner-claude.test.ts` 新加一组 `describe('runner-claude: failed runs always carry a stop reason', …)`，用文件里已有的假 SDK 写法：
   一条成功的结果消息之后抛错 → 退出码非 0、结束原因 `error`、花费与轮数照常带回、没有 `finalText`；
   两条成功的结果消息之后抛错 → 同上，轮数是合计；
   一条 `success` 但 `is_error: true` → 退出码非 0、结束原因 `error`、没有 `finalText`；
   一条成功、文本是空串 → 退出码 0、返回值里没有 `finalText` 这个键。
   已有用例一条都不改。R1 查过：现有用例里断言「没有结束原因」的只有两条，都是成功的情形（`two successful results…`、`three successful results…`），与本条不冲突；
   `two results then SDK throws…` 那一条没有断言结束原因。你发现还有别的用例与本条冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。

本批次只改 `src/runner/claude.ts` 与 `test/runner-claude.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 运行器的测试通过 | `npm test -- test/runner-claude.test.ts` | exit 0 |
| 新的一组测试在 | `grep -qF "failed runs always carry a stop reason" test/runner-claude.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/follow.ts`；改动传给 SDK 的参数
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b02 测试 agent 的角色模块：角色、配置段、提示词（不接进队列）

优先级：66　依赖：v046-b01

分工改造第 3 步的第一块（SPEC 第 16 章）。测试 agent（角色 R6）在 worker 之前把条目里的情形写成验收测试。这一批只做它的角色模块，不动队列。
规格见 SPEC 16.10 的「v046-b02 角色模块」一段（读 16.10；它的手册是仓库根的 `AGENT-tester.md`，整体流程在 16.2）。

条目：
1. 角色与配置：`src/runner/index.ts` 的 `AgentRole` 加 `'tester'`；`src/schema/index.ts` 的配置里 `agent.tester` 是可选的一段，结构与 reviewer 段相同（含 `bash_deny`）；
   `templates/collie.toml` 加 `[agent.tester]`：`model = "claude-opus-4-6"`、`allowed_tools = ["Read", "Write", "Edit", "Glob", "Grep", "Bash"]`、`max_turns = 100`、
   `permission_mode = "bypassPermissions"`、`bash_deny` 与 reviewer 段的两条相同。没有这一段的配置照常能加载（本仓库的 `.collie/collie.toml` 就没有，本批次不许动它）。
2. `src/runner/claude.ts`：角色是 `tester` 时用 `agent.tester` 的白名单与轮数；`bash_deny` 的拦截对 tester 同样生效；reviewer 专有的「禁用写工具」不套到 tester 上（它要写文件）；
   配置里没有这一段而被要求以 tester 运行 → 抛出一个点名 `[agent.tester]` 的错误。worker 与 reviewer 的行为不变。
   **tester 运行一条匹配 `bash_deny` 的命令（`git commit -m x`）被拦下，和 reviewer 被拦时是同一条路径；传给 SDK 的 tester 工具清单里有 `Write` 与 `Edit`**
3. 新文件 `src/roles/tester.ts`，导出：`TESTER_MANUAL`（值是 `'AGENT-tester.md'`）；`TesterInputSchema`（严格对象，只有 `batch_id`、`items`、`spec_paths`、`out_dir` 四个字段，多一个字段就拒绝）；
   `buildTesterPrompt(input)`（提示词里有：批次号；条目原文，一字不改；要读的 SPEC 路径；输出目录与三个文件名 `new.test.ts`、`keep.test.ts`、`MAP.md`；自检用的两条 `npx vitest run <输出目录>/…` 命令）；
   `runTester(runner, cfg, input, cwd)`（以角色 `tester`、`agent.tester` 的工具与轮数、`cwd` 下的 `AGENT-tester.md` 作系统提示词拉起；配置里没有这一段时抛出点名 `[agent.tester]` 的错误）。
   新文件 `test/tester.test.ts` 用 `FakeRunner` 覆盖上面每一点；`test/runner-claude.test.ts` 加条目 2 的用例；
   `test/config.test.ts`：模板配置一组里加一条「有 tester 段」，另加一条「没有 tester 段的配置能加载」。
   允许改写的旧用例只有一处：`test/config.test.ts` 的 `equals the inline SPEC 3.1 fixture used by the error tests` 所用的内联配置 `VALID_TOML`，要跟着模板加上 tester 段（断言本身不变）；在「偏离或疑问」里写明。
   R1 查过：`reports an unknown agent role` 用的是 `[agent.auditor]`，仍然应当被拒绝，不要改。
   `test/invariants.test.ts` 加「`src/roles/tester.ts` 的源码里不出现 `report.md`」（它在 worker 之前运行，和 worker 的产出无关）

本批次只改 `src/runner/index.ts`、`src/schema/index.ts`、`src/runner/claude.ts`、`src/roles/tester.ts`、`templates/collie.toml`、`test/tester.test.ts`、`test/runner-claude.test.ts`、`test/config.test.ts`、`test/invariants.test.ts`。
类型检查因为 `AgentRole` 多了一个值而要求改这之外的文件时，可以改，在「偏离或疑问」里逐个列出。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 角色模块、配置、运行器的测试通过 | `npm test -- test/tester.test.ts test/config.test.ts test/runner-claude.test.ts` | exit 0 |
| 角色模块的三个导出都在 | `grep -qE "export (async )?function runTester" src/roles/tester.ts && grep -qE "export function buildTesterPrompt" src/roles/tester.ts && grep -qE "export const TesterInputSchema" src/roles/tester.ts` | exit 0 |
| 角色模块的专项测试不少于 8 个 | `grep -cE "^\s+it(\.each)?\(" test/tester.test.ts \| grep -qE "^([8-9]\|[1-9][0-9])$"` | exit 0 |
| 模板里有 tester 段，角色类型里有 tester | `grep -qE "^\[agent\.tester\]" templates/collie.toml && grep -qF "'tester'" src/runner/index.ts` | exit 0 |
| 不变量同步 | `grep -qE "roles/tester" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml` 与 `AGENT-tester.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/roles/reviewer.ts`、`src/roles/worker.ts`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/follow.ts`；把测试 agent 接进队列或加命令行子命令
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言；改动 worker、reviewer 两个角色的任何行为
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b03 红检查：验收测试在没有实现时，新行为的全部失败、要保持的全部通过（不接进队列）

优先级：67　依赖：v046-b01

分工改造第 3 步的第二块（SPEC 第 16 章）。测试 agent 写完验收测试之后、worker 动手之前，要确认这些测试在现有代码上「新行为的全部失败、要保持的全部通过」。
这一批只做判定与执行两个函数，不动队列。规格见 SPEC 16.10 的「v046-b03 红检查」一段与判据那一条（读 16.10；vitest 的 JSON 报告在几种情形下的形状见 15.5）。

条目：
1. 新文件 `src/redcheck.ts`，导出 `judgeRedCheck(reports)`：输入是 `new.test.ts` 与 `keep.test.ts`（可以没有）各自的 vitest JSON 报告，输出 `{ ok, problems }`；
   `problems` 是原因清单，每条点名是哪个文件、哪条用例、为什么。判据：
   `new`：至少执行了一条用例，且每一条都失败；有通过的、跳过的、todo 的，或者文件加载不了（报告里一条用例都没有），都不过。
   `keep`：可以没有这个文件；有的话至少执行了一条且全部通过。
   它是纯函数：不起子进程、不读写文件。
2. 同一文件导出 `runRedCheck(tree, outDir, opts)`：在目录 `tree` 里对 `<outDir>/new.test.ts` 与（存在时）`<outDir>/keep.test.ts` 各跑一次 vitest，
   JSON 报告用 `--outputFile` 写到 `tree` 之外的系统临时目录（目录名以 `collie-redcheck-` 开头）、读完删掉（不带 `--outputFile` 时 vitest 会在当前目录建 `.vitest/`，SPEC 15.5）；
   `new.test.ts` 不存在算不过；超时算不过并写明是超时。超时的毫秒数与起子进程的函数都由调用方经 `opts` 传入，不在 `src/` 里写死数字。
   返回 `judgeRedCheck` 的结果，外加两个文件各执行了几条用例。
   **在一个临时目录里放真实的测试文件、用真实的 vitest 跑：`new` 里两条都失败 → 过；`new` 里一条失败一条通过 → 不过，原因里点名通过的那一条；**
   **`new` 一导入就报错 → 不过，原因写明文件加载失败；`new` 全失败而 `keep` 里有一条失败 → 不过，原因里点名那一条**
3. 新文件 `test/redcheck.test.ts`：`judgeRedCheck` 的每条判据各一条用例，喂报告样例（含跳过、todo、没有 `keep`、`keep` 一条用例都没有）；
   条目 2 加粗的四种情形各一条，必须用真实的 vitest 跑临时目录里的真实文件（临时目录建在系统临时目录下、名字以 `collie-redcheck-` 开头，把仓库的 `node_modules` 链进去，用完删掉；
   跑完系统临时目录里不留下任何 `collie-redcheck-*`，仓库里不出现 `.vitest/`）；超时一条，用注入的假子进程。
   `test/invariants.test.ts` 加「`src/redcheck.ts` 用了 `--outputFile`」

本批次只改 `src/redcheck.ts`、`test/redcheck.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 红检查的专项测试通过，仓库里没有留下报告 | `npm test -- test/redcheck.test.ts && ! test -e .vitest` | exit 0 |
| 专项测试不少于 12 个 | `grep -cE "^\s+it(\.each)?\(" test/redcheck.test.ts \| grep -qE "^(1[2-9]\|[2-9][0-9])$"` | exit 0 |
| 两个函数都导出了 | `grep -qE "export function judgeRedCheck" src/redcheck.ts && grep -qE "export (async )?function runRedCheck" src/redcheck.ts` | exit 0 |
| 专项测试不在系统临时目录留下东西 | `d=$(mktemp -d) && TMPDIR=$d npm test -- test/redcheck.test.ts && ! ls -d "$d"/collie-redcheck-* >/dev/null 2>&1` | exit 0 |
| 不变量同步 | `grep -qE "redcheck" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/roles/`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/follow.ts`；把红检查接进队列或加命令行子命令
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求（本批次的测试可以起真实的 vitest 子进程，别的不行）；新增依赖

## v046-b04 条目的「情形」写法：backlog 解析情形与接口，测试 agent 只拿情形（不接进队列）

优先级：68　依赖：v046-b02

分工改造第 3 步（SPEC 第 16 章）。v046-b02 把写给 worker 的条目原文交给了测试 agent，操作员实测提示词后指出两者直接冲突。这一批定下条目里「情形」的写法，并让测试 agent 只拿情形。不动队列。

条目：
1. 读 SPEC 16.11 的「条目怎么写」一段。`src/backlog.ts` 与 `src/schema/index.ts`：批次小节里可选的两节，标签各占一行，写法与现有的 `条目` 标签相同（全角或半角冒号都认）。
   第一节的标签是 `情形`，内容是无序列表，每条 `- <编号> [新] <文字>` 或 `- <编号> [保持] <文字>`，编号是一个大写字母加数字，缩进的续行并进同一条（与条目的续行规则相同）；
   第二节的标签是 `接口`，内容是无序列表，自由文字。解析结果里多出 `scenarios`（每条有 `id`、`kind`（`new` 或 `keep`）、`text`）与 `interfaces`（字符串数组）。
   没有对应小节时，解析结果里不出现这个键。拒绝并报出行号的：编号重复；类别不是这两个；条目不符合上面的格式；有 `情形` 标签而一条都没有；一条 `[新]` 都没有；同一节出现两次。
   `collie show <批次>`：有情形时，在验收命令之后打印情形（编号、类别、文字）与接口。
   **一个带两条 `[新]`、一条 `[保持]`、两条接口的批次：解析出 3 条情形，编号、类别、文字都对；同一份 backlog 里不带这两节的批次，解析结果与现在逐字段相同，没有多出键**
2. 读 SPEC 16.11 的「测试 agent 拿到什么」一段。`src/roles/tester.ts`：`TesterInputSchema` 去掉 `items`，换成 `scenarios`（非空，至少一条 `new`）与 `interfaces`（可以为空数组），仍是严格对象，共五个字段。
   `buildTesterPrompt`：「情形」一节分「新行为」「必须保持」两组列出，编号与文字一字不改；「接口」一节逐条列出，为空时写「（未指定）」；通篇不出现「条目」二字。
   输出一节：`new.test.ts` 与 `MAP.md` 总是列出；`keep.test.ts` 与它的自检命令只在有 `keep` 情形时出现；自检命令的最后加 `npm run lint` 与 `npm run typecheck` 两行。
   **只有 `[新]` 情形时，提示词通篇不出现 `keep.test.ts`；有 `[保持]` 情形时，它和它的自检命令都在**
3. 测试。新用例放进点名的组里：`test/backlog.test.ts` 新加一组 `describe('backlog: scenarios and interfaces', …)`，含条目 1 加粗的情形、续行、两种冒号；
   `test/backlog-reject.test.ts` 新加一组 `describe('backlog: rejects malformed scenarios', …)`，条目 1 列的六种拒绝各一条，都断言报错里的行号；
   `test/cli.test.ts` 加一条 `show prints scenarios and interfaces when the batch has them`；
   `test/tester.test.ts` 新加一组 `describe('tester: scenarios in the prompt', …)`，含条目 2 加粗的两种情形、两组的先后、接口为空时的写法、自检命令里有 lint 与 typecheck 两行。
   R1 查过现有用例：`test/backlog.test.ts` 的 `matches the hand-written expectation including status` 用整对象比较，所以「没有小节时不出现这个键」必须成立，这一条不许改；
   `test/tester.test.ts` 里会被碰到的只有：夹具函数 `validInput`（`items` 换成 `scenarios` 与 `interfaces`）、`accepts a valid input with exactly four fields`（改成五个字段）、
   `includes items verbatim`（改成情形的文字一字不改）、`includes self-check vitest commands`（按有没有 `keep` 情形分开断言）。只许改写这四处，每处在「偏离或疑问」里列出原断言与现断言。
   你发现还有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   `test/invariants.test.ts` 加「`src/roles/tester.ts` 的非注释行里不出现 `items`」

本批次只改 `src/backlog.ts`、`src/schema/index.ts`、`src/cli.ts`、`src/roles/tester.ts`、`test/backlog.test.ts`、`test/backlog-reject.test.ts`、`test/cli.test.ts`、`test/tester.test.ts`、`test/invariants.test.ts`。
类型检查因为批次多了可选字段而要求改这之外的文件时，可以改，在「偏离或疑问」里逐个列出。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 解析、show、测试 agent 的测试通过 | `npm test -- test/backlog.test.ts test/backlog-reject.test.ts test/cli.test.ts test/tester.test.ts` | exit 0 |
| 解析的两组新用例在 | `grep -qF "backlog: scenarios and interfaces" test/backlog.test.ts && grep -qF "backlog: rejects malformed scenarios" test/backlog-reject.test.ts` | exit 0 |
| show 与提示词的新用例在 | `grep -qF "show prints scenarios and interfaces when the batch has them" test/cli.test.ts && grep -qF "tester: scenarios in the prompt" test/tester.test.ts` | exit 0 |
| 测试 agent 不再拿条目（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/roles/tester.ts \| grep -qE "\bitems\b"` | exit 0 |
| 不变量同步 | `grep -qE "roles/tester.*items\|items.*roles/tester" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `docs/backlog.md`、`.collie/collie.toml`、`AGENT-tester.md`）；改动 `templates/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/roles/worker.ts`、`src/roles/reviewer.ts`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/follow.ts`；把测试 agent 接进队列
- 改变不带这两节的批次的解析结果；为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b05 红检查加静态检查：只多了验收测试的树上 lint 与类型检查必须通过（不接进队列）

优先级：69　依赖：v046-b03

分工改造第 3 步（SPEC 第 16 章）。worker 改不了验收测试；带着格式错误或 lint 错误的验收测试一旦进了主工作区，批次就永远过不了。所以红检查要在它们进去之前多查一步。不动队列。

条目：
1. 读 SPEC 16.11 的「红检查加静态检查」一段（判据原文在 16.10）。`src/redcheck.ts`：`RunRedCheckOpts` 加可选的 `staticCommands`（字符串数组，每条是一条 shell 命令）。
   两个测试文件跑完之后，在 `tree` 里逐条执行（经注入的 `spawn`，以 `sh -c <命令>` 的形式，超时用同一个 `timeoutMs`）；退出码不是 0 的记一条问题：
   `file` 是 `'static'`，`testName` 是命令原文，`reason` 含退出码与输出的末 20 行；超时的同样记一条，写明是超时。测试的问题与静态检查的问题一起返回，`ok` 要两边都没有问题才是 true。
   不传 `staticCommands` 时，行为与返回值和现在完全一样。测试文件自己超时的，照旧直接返回，不再跑静态命令。
   **`new.test.ts` 两条都失败，静态命令是一条退出码 3、输出里有 `boom` 的命令 → 不过，问题里有这条命令的原文、`3` 与 `boom`；换成退出码 0 的命令 → 过**
2. 同一文件：`keep.test.ts` 存在而没有拿到它的报告（vitest 没有写出报告文件）时，记一条问题 `file` 为 `'keep'`、`reason` 是 `no report produced`，不再当成没有这个文件而放行。
   `judgeRedCheck` 不改：它的「`keepReport` 为 null 即没有 keep 文件」的约定留着，这一处在 `runRedCheck` 里判断。
3. `test/redcheck.test.ts` 新加一组 `describe('runRedCheck: static commands and missing reports', …)`：
   条目 1 加粗的两种情形（真实的 vitest 跑真实的文件，静态命令真实执行）；两条静态命令、第一条过第二条不过 → 只有第二条的问题；
   测试的问题与静态检查的问题同时存在 → 两类都在返回值里；静态命令超时（注入的假子进程）；不传 `staticCommands` → 一条静态命令都没执行；
   条目 2：`keep.test.ts` 存在、注入的假子进程不写报告 → 不过，原因是 `no report produced`。
   R1 查过现有用例：`passes when keep report is null (no keep file)` 是 `judgeRedCheck` 的用例，本批次不改 `judgeRedCheck`，它不受影响；
   `fails on timeout with injected fake spawn` 测的是测试文件超时，行为不变。已有用例一条都不改；你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明。
   `test/invariants.test.ts` 加「`src/redcheck.ts` 里有 `staticCommands`」

本批次只改 `src/redcheck.ts`、`test/redcheck.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 红检查的测试通过，仓库里没有留下报告 | `npm test -- test/redcheck.test.ts && ! test -e .vitest` | exit 0 |
| 新的一组用例在 | `grep -qF "runRedCheck: static commands and missing reports" test/redcheck.test.ts` | exit 0 |
| 静态检查与缺报告两处都进了代码与测试 | `grep -qF "staticCommands" src/redcheck.ts && grep -qF "staticCommands" test/redcheck.test.ts && grep -qF "no report produced" src/redcheck.ts && grep -qF "no report produced" test/redcheck.test.ts` | exit 0 |
| 测试不在系统临时目录留下东西 | `d=$(mktemp -d) && TMPDIR=$d npm test -- test/redcheck.test.ts && ! ls -d "$d"/collie-redcheck-* >/dev/null 2>&1` | exit 0 |
| 不变量同步 | `grep -qF "staticCommands" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `judgeRedCheck` 的判据；改动 `src/run.ts`、`src/roles/`、`src/runner/`、`src/backlog.ts`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/follow.ts`；把红检查接进队列
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求（本批次的测试可以起真实的 vitest 子进程与真实的 `sh`，别的不行）；新增依赖

## v046-b06 情形与接口的列表允许空行；测试 agent 提示词两处小修（不接进队列）

优先级：70　依赖：v046-b04

操作员读代码并实测：情形列表里两条之间空一行，空行之后的情形被悄悄丢掉，不报错。另外，测试 agent 试跑时把整份 SPEC 读了一遍，汇报里的批次号也填错了。三处都是小修，不动队列。

条目：
1. 读 SPEC 14.24 里「操作员读代码查出来的」第一条与 16.12 的「v046-b06 小修」。`src/backlog.ts`：「情形」与「接口」两节的列表项之间允许空行。
   规则：空行跳过；符合格式的列表项接着算进同一个列表；紧跟在一条之后的缩进续行并进那一条（与现在相同）；遇到别的非空行（下一个标签、表格、说明文字）列表结束。
   「情形」一节里，空行之后出现一条不符合情形格式的无序列表项，报错并带那一行的行号（列表中间出现的本来就报错）。「条目」「额外禁止」两节的列表规则不动。
   **三条情形、每两条之间空一行：解析出 3 条，编号、类别、文字都对；两条情形之后空一行再跟一条 `- 这不是情形`：报错，行号是这一行；**
   **「接口」一节两条之间空一行：解析出 2 条**
2. 读 SPEC 14.24 里同一段的第二、三条。`src/roles/tester.ts` 的 `buildTesterPrompt`：
   小标题「需要自行阅读的 SPEC 章节」改成「可查阅的文件」，标题下加一句「情形里点名了小节号的，只读那一节；不要通读」，路径照旧逐条列出；
   「输出」一节加一句，写明汇报末尾 JSON 块里的 `batch_id` 填本批次的批次号（把批次号原样写出来）。
3. 测试。`test/backlog.test.ts` 新加一组 `describe('backlog: blank lines inside scenario and interface lists', …)`：条目 1 加粗的三种情形，外加「情形之后空一行再是 `接口` 标签 → 两节都解析对」；
   拒绝的那一条断言报错里的行号。`test/tester.test.ts` 新加一组 `describe('tester: prompt wording (v046-b06)', …)`：新小标题与那句话在、旧小标题不在；`batch_id` 那一句里有批次号。
   R1 查过现有用例：`test/tester.test.ts` 没有一条断言旧小标题的原文，`includes SPEC paths` 只断言路径字符串，不受影响；
   `test/backlog-reject.test.ts` 的 `rejects a scenario that does not match the expected format` 测的是列表中间的情形，行为不变；
   `test/backlog.test.ts` 的 `a batch without scenario/interface sections has no extra keys` 不受影响。已有用例一条都不改；你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。

本批次只改 `src/backlog.ts`、`src/roles/tester.ts`、`test/backlog.test.ts`、`test/tester.test.ts`。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 解析与提示词的测试通过 | `npm test -- test/backlog.test.ts test/backlog-reject.test.ts test/tester.test.ts` | exit 0 |
| 两组新用例在 | `grep -qF "backlog: blank lines inside scenario and interface lists" test/backlog.test.ts && grep -qF "tester: prompt wording (v046-b06)" test/tester.test.ts` | exit 0 |
| 旧小标题不在了（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/roles/tester.ts \| grep -qF "需要自行阅读的 SPEC 章节"` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `docs/backlog.md`、`AGENT-tester.md`）；改动 `templates/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动「条目」「额外禁止」「验收标准」三节的解析；改变不带「情形」「接口」两节的批次的解析结果
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/roles/worker.ts`、`src/roles/reviewer.ts`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b07 配置加 tester_max 与静态检查命令、三个事件类型、test/acceptance 受保护（不接进队列）

优先级：71　依赖：v046-b05

分工改造第 3 步接线之前的铺垫（SPEC 第 16 章）：把接线要用到的配置项、事件类型和受保护路径先放好。这一批不调用测试 agent，不动队列的流程。

条目：
1. 读 SPEC 16.12 的「测试 agent 这一步怎么走」。`src/schema/index.ts` 与 `templates/collie.toml`：
   `[limits]` 加可选的 `tester_max`（正整数，缺省 2，缺省值的写法照 `grace_secs`）；`[verify]` 加可选的 `static`（非空字符串的数组；不写时解析结果里没有这个键）。
   模板里写上 `tester_max = 2` 与 `static = ["npm run lint", "npm run typecheck"]`，各带一行注释。本仓库的 `.collie/collie.toml` 不许动：它没有这两项，必须照常能加载。
   **没有这两项的配置能加载，`limits.tester_max` 是 2、`verify` 里没有 `static`；`tester_max = 0` 被拒绝，报错点名 `limits.tester_max`**
2. `src/schema/index.ts` 的事件类型加三个：`tester.started`、`tester.finished`、`redcheck.result`。这一批只加类型，不在任何地方记录它们。
3. `src/evidence.ts` 的受保护路径加 `test/acceptance`；`scripts/mutation.ts` 的清单加一项 `protected:test/acceptance`（写法照已有的 9 项），共 43 项。
   **worker 的提交在 `test/acceptance/` 下新增或改动一个文件：`spec_diff_lines` 大于 0**
   测试与允许改写的旧用例（只有下面四处，每处在「偏离或疑问」里列出原断言与现断言）：
   `test/config.test.ts` 的 `has the limits of SPEC 3.1`：期望对象里加 `tester_max: 2`；同一文件的内联配置 `VALID_TOML`：跟着模板加上 `static` 一行（`equals the inline SPEC 3.1 fixture…` 的断言本身不变）；
   `test/schema.test.ts` 的 `defines the v0.1 event types plus v0.2 and v0.3 types added so far`：个数 37 改成 40，并加三条 `toContain`；
   `test/mutation.test.ts` 的 `every protected path is in the mutation list`：9 改成 10。
   R1 查过：`test/cli.test.ts` 里比较 `limits` 的那条两边都取自模板，不受影响；`test/mutation.test.ts` 的 `has at least 42 items` 用的是「不少于」，不用改；
   没有现有测试在沙箱仓库里往 `test/acceptance/` 写文件。你发现有别的现有用例因此失败，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   新用例：`test/config.test.ts` 新加一组 `describe('config: tester_max and verify.static', …)`，含条目 1 加粗的情形、模板里两项的值；
   `test/evidence.test.ts` 加一条 `counts test/acceptance as protected (SPEC 16.12)`。
   `test/invariants.test.ts` 加「`src/evidence.ts` 里有 `test/acceptance`」

本批次只改 `src/schema/index.ts`、`src/evidence.ts`、`scripts/mutation.ts`、`templates/collie.toml`、`test/config.test.ts`、`test/schema.test.ts`、`test/evidence.test.ts`、`test/mutation.test.ts`、`test/invariants.test.ts`。
不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 配置、事件、取证、变异清单的测试通过 | `npm test -- test/config.test.ts test/schema.test.ts test/evidence.test.ts test/mutation.test.ts` | exit 0 |
| 配置的新用例组与受保护路径的新用例在 | `grep -qF "config: tester_max and verify.static" test/config.test.ts && grep -qF "counts test/acceptance as protected (SPEC 16.12)" test/evidence.test.ts` | exit 0 |
| 模板里有两项，本仓库的配置没有被动 | `grep -qE "^tester_max = 2" templates/collie.toml && grep -qE "^static = " templates/collie.toml && ! grep -qE "tester_max\|^static = " .collie/collie.toml` | exit 0 |
| 变异清单是 43 项 | `npx tsx scripts/mutation.ts --list \| grep -c . \| grep -qx 43` | exit 0 |
| 变异检查全部被发现，工作区里没有留下报告 | `out=$(npx tsx scripts/mutation.ts 2>&1) && printf '%s\n' "$out" \| tail -n 1 \| grep -qE "^mutation: caught 43 survived 0 invalid 0 timeout 0 stale 0$" && ! test -e .vitest` | exit 0 |
| 不变量同步 | `grep -qF "test/acceptance" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/backlog.ts`、`src/view.ts`、`src/follow.ts`；在任何地方记录新加的三个事件；在仓库里建 `test/acceptance/` 目录
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言；从变异清单里去掉任何一项
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b08 测试 agent 这一步的模块：拉起、红检查、重写、只取走点名的文件（不接进队列）

优先级：72　依赖：v046-b06, v046-b07

分工改造第 3 步接线之前的铺垫（SPEC 第 16 章）：把「拉起测试 agent → 红检查 → 不过就把原因交回重写 → 只取走点名的文件」做成一个依赖全部由调用方传入的函数。这一批不改 `src/run.ts`，不动队列。

条目：
1. 读 SPEC 16.12 的「测试 agent 这一步怎么走」前五条与「v046-b08」一段（红检查的接口在 `src/redcheck.ts`）。新文件 `src/acceptance.ts`，导出 `prepareAcceptance(opts)`：
   `opts` 有 `root`、`headSha`、`batch`、`config`、`runner`、`testerMax`、`redCheckOpts`，以及可选的 `record(事件名, 字段)` 与可选的 `redCheck`（缺省是 `runRedCheck`）。
   它在系统临时目录下建一个检出于 `headSha` 的 git worktree（目录名以 `collie-accept-` 开头；主仓库有 `node_modules` 就链进去），在里面最多拉起测试 agent `testerMax` 次：
   每次拉起之后做红检查；过了就结束；不过就把问题清单交给下一次。测试 agent 以非零退出的那一次不做红检查，直接算没过，原因写明退出码。
   过了之后只取走 `test/acceptance/<批次>/` 下的 `new.test.ts`、`MAP.md`，以及批次有 `[保持]` 情形时的 `keep.test.ts`；
   批次有 `[保持]` 情形而没有 `keep.test.ts`、或没有 `MAP.md`，算这一次没过。
   返回 `{ ok: true, attempts, files }`（每个文件有相对仓库根的 `path` 与 `content`）或 `{ ok: false, attempts, problems }`（字符串数组，最后一次的原因）。
   它不往 `root` 写任何东西、不提交；不论成败、是否抛错，结束时那个 worktree 都要拿掉。给了 `record` 时，每次拉起记 `tester.started` 与 `tester.finished`，每次红检查记 `redcheck.result`，字段见 SPEC 16.12「事件」一条。
   **第 1 次红检查不过、第 2 次过：测试 agent 一共被拉起 2 次，第 2 次的提示词里有第 1 次每一条问题的原文，返回 `ok` 为 true、`attempts` 为 2；**
   **`testerMax` 是 2 而两次都不过：测试 agent 恰好被拉起 2 次，返回 `ok` 为 false、`attempts` 为 2，`problems` 是第 2 次的原因；**
   **测试 agent 另外写了 `src/sneaky.ts` 和输出目录里的 `extra.ts`：返回的 `files` 里没有它们，主仓库 `git status --porcelain` 为空，`git worktree list` 只剩 1 行，系统临时目录里没有留下 `collie-accept-*`**
2. `src/roles/tester.ts`：`TesterInputSchema` 加可选的 `previous_problems`（非空字符串的数组）；非空时提示词在「情形」之前多一节「上一次没过的原因」，逐条原样列出，并写一句「只改有问题的地方，改完重新自检」。
   不给或为空数组时，提示词与现在逐字相同。
3. 新文件 `test/prepare-acceptance.test.ts`，三组：
   `describe('prepareAcceptance: retry loop', …)`：条目 1 前两处加粗的情形；测试 agent 非零退出的一次；`record` 收到的事件名与先后（两次都拉起时是 started、finished、result 各两条）。红检查用注入的假函数按次给结果。
   `describe('prepareAcceptance: what is taken from the tree', …)`：条目 1 第三处加粗的情形；有 `[保持]` 情形而没有 `keep.test.ts` → 没过；没有 `[保持]` 情形而测试 agent 写了 `keep.test.ts` → `files` 里没有它；没有 `MAP.md` → 没过；注入的红检查抛错 → 错误照常抛出，worktree 仍被拿掉。
   `describe('prepareAcceptance: real red check', …)`：一条，不注入 `redCheck`：`FakeRunner` 往工作目录里写一个真实的、两条用例都会失败的 `new.test.ts` 与一份 `MAP.md`，用真实的 `runRedCheck`（真实的 vitest，不带静态命令）→ `ok` 为 true。
   没有这一条，前两组什么也证明不了：它们的红检查是假的。
   做法：用 `Sandbox` 建仓库，自己往里提交一份 `AGENT-tester.md`；配置用 `templateConfig()`；测试 agent 用 `FakeRunner`（`files` 写进它拿到的工作目录）。不改 `test/support/sandbox.ts`。
   `test/tester.test.ts` 新加一组 `describe('tester: previous problems in the prompt', …)`：给了两条 → 两条原文都在、位置在「情形」之前；不给与给空数组 → 提示词与不带这个字段时逐字相同。
   R1 查过现有用例：`test/tester.test.ts` 的 `accepts a valid input with exactly five fields` 只断言能通过校验，多一个可选字段不影响它；`rejects an extra field (strict object)` 用的键是 `extra`，仍然应当被拒绝。
   已有用例一条都不改；你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   `test/invariants.test.ts` 加「`src/acceptance.ts` 里有 `removeWorktree`」与「`src/run.ts` 的非注释行里没有 `acceptance.js`（还没有导入这个模块）」（后一条到接线那一批由那一批改掉）

本批次只改 `src/acceptance.ts`、`src/roles/tester.ts`、`test/prepare-acceptance.test.ts`、`test/tester.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 模块与提示词的测试通过，仓库里没有留下报告 | `npm test -- test/prepare-acceptance.test.ts test/tester.test.ts && ! test -e .vitest` | exit 0 |
| 模块的三组用例在 | `grep -qF "prepareAcceptance: retry loop" test/prepare-acceptance.test.ts && grep -qF "prepareAcceptance: what is taken from the tree" test/prepare-acceptance.test.ts && grep -qF "prepareAcceptance: real red check" test/prepare-acceptance.test.ts` | exit 0 |
| 提示词的新用例组在 | `grep -qF "tester: previous problems in the prompt" test/tester.test.ts` | exit 0 |
| 函数导出了，队列还没有用它（不看注释行） | `grep -qE "export (async )?function prepareAcceptance" src/acceptance.ts && ! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qE "acceptance\.js"` | exit 0 |
| 测试不在系统临时目录留下工作目录 | `d=$(mktemp -d) && TMPDIR=$d npm test -- test/prepare-acceptance.test.ts && ! ls -d "$d"/collie-accept-* >/dev/null 2>&1` | exit 0 |
| 不变量同步 | `grep -qF "removeWorktree" test/invariants.test.ts && grep -qF "src/acceptance.ts" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-tester.md`、`.collie/collie.toml`）；改动 `templates/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/backlog.ts`、`src/schema/index.ts`、`src/evidence.ts`、`src/roles/worker.ts`、`src/roles/reviewer.ts`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`test/support/sandbox.ts`；把这个模块接进队列或加命令行子命令
- 让 `prepareAcceptance` 往主仓库的工作区写文件、提交或推送；让它取走点名之外的任何文件
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求（「real red check」那一条可以起真实的 vitest 子进程，别的不行）；新增依赖

## v046-b09 测试只依赖自己带的环境：git 身份、私有临时目录、不绑本仓库配置；沙箱可留 journal

优先级：73　依赖：v046-b06, v046-b07

主分支的 CI 自 `777ce2a` 起是红的：v046-b08 新加的一条测试用到了机器的 git 全局身份，开发的机器有，CI 的机器没有。这一批把它修绿，并收掉另外两处同类的依赖。只改测试，不改 `src/`。

条目：
1. 读 SPEC 16.13 的第一段与 14.25 开头关于 CI 的那一段。`test/prepare-acceptance.test.ts`：文件里的每一次 `git commit` 都用测试自己设的身份，不用机器的全局配置
   （可以改用 `Sandbox`，也可以让辅助函数设的身份在整个用例期间有效；用完还原环境变量）。
   同一文件与 `test/redcheck.test.ts`：各自建一个私有的临时目录（在系统临时目录下），把 `process.env.TMPDIR` 指过去，结束时还原并删掉；
   「没有 `collie-accept-*` / `collie-redcheck-*` 残留」的断言只看这个私有目录。两个文件里别的断言不改。
   **没有任何 git 全局身份时（`GIT_CONFIG_GLOBAL` 指向一个空文件、`GIT_CONFIG_NOSYSTEM=1`），`test/prepare-acceptance.test.ts` 全部通过；**
   **系统临时目录里事先有别人的 `collie-accept-other` 与 `collie-redcheck-other` 两个目录时，这两个测试文件全部通过，跑完那两个目录还在**
2. `test/config.test.ts`：v046-b07 加的 `.collie/collie.toml loads without tester_max or verify.static` 断言的是本仓库配置里现在没有这两项，
   R1 之后要往本仓库配置里加它们。把这一条改成用内联配置（从 `VALID_TOML` 里去掉这两行）证明「没有这两项的配置能加载，`limits.tester_max` 是 2、`verify` 里没有 `static`」，不读本仓库的配置。
   `test/invariants.test.ts`：v046-b01 那条不变量旁边加一条，数出现的次数：`test/config.test.ts` 里从仓库根加载配置（`loadConfig(repoRoot)` 这一类）的恰好一处。
   允许改写的旧用例只有上面点名的这一条，在「偏离或疑问」里列出原断言与现断言。
   **做完之后的样子：往本仓库的 `.collie/collie.toml` 里加 `tester_max = 3` 与 `static = ["npm run lint"]`，`npm test` 仍然全过。这一条由操作员在仓库副本里验证，你不要改 `.collie/collie.toml`**
3. `test/support/sandbox.ts`：设了环境变量 `COLLIE_TEST_KEEP_RUNS=<目录>` 时，`dispose()` 在删除沙箱之前把沙箱仓库的 `.collie/runs/` 整个复制到 `<目录>/<沙箱目录名>/runs/`，
   并在 `<目录>/<沙箱目录名>/TEST_NAME` 里写下当前用例的全名（取不到就写空）。沙箱里没有 `.collie/runs/` 时只写 `TEST_NAME`。不设这个环境变量时行为与现在完全一样。复制出错不许让用例失败。
   新文件 `test/sandbox-keep.test.ts`，一组 `describe('sandbox: COLLIE_TEST_KEEP_RUNS', …)`：设了 → 用假 runner 跑一次 `run` 之后 `dispose()`，目标目录里有 `events.ndjson` 与 `TEST_NAME`；
   不设 → 什么也不留。用例自己设、自己还原这个环境变量，目标目录用完删掉。
   R1 查过：`test/support/sandbox.ts` 的 `dispose()` 现在只还原两个 git 环境变量并删除目录；没有现有用例断言 `dispose()` 之后沙箱外有什么。

本批次只改 `test/prepare-acceptance.test.ts`、`test/redcheck.test.ts`、`test/config.test.ts`、`test/invariants.test.ts`、`test/support/sandbox.ts`、`test/sandbox-keep.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时全部测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test` | exit 0 |
| 临时目录里有别人的同名前缀目录时，两个文件通过，别人的目录还在 | `d=$(mktemp -d) && mkdir "$d/collie-accept-other" "$d/collie-redcheck-other" && TMPDIR=$d npm test -- test/prepare-acceptance.test.ts test/redcheck.test.ts && test -d "$d/collie-accept-other" && test -d "$d/collie-redcheck-other"` | exit 0 |
| config.test.ts 里从仓库根加载配置的恰好一处 | `grep -cE "loadConfig\((repoRoot\|ROOT\|join\(import\.meta\.dirname)" test/config.test.ts \| grep -qx 1` | exit 0 |
| 留 journal 的开关管用 | `d=$(mktemp -d) && COLLIE_TEST_KEEP_RUNS=$d npm test -- test/queue-limit.test.ts && find "$d" -name events.ndjson \| grep -q . && find "$d" -name TEST_NAME \| grep -q .` | exit 0 |
| 开关的用例组在 | `grep -qF "sandbox: COLLIE_TEST_KEEP_RUNS" test/sandbox-keep.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`；改动 `src/`、`scripts/`、`templates/` 下任何文件
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言（条目 1 里两处「没有残留」的断言只许改它看的目录）
- 在测试里改机器的 git 全局配置，或往仓库自己的 `.git/config` 里写身份
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b10 prepareAcceptance 收尾：带回测试 agent 的回复、类别标错不再重拉（不接进队列）

优先级：74　依赖：v046-b09

操作员用真实的运行器调了 `prepareAcceptance`：情形的类别标错时，测试 agent 照手册没有作弊、在汇报里请方案设计者改类别，但这句话调用方拿不到，第 2 次拉起也注定白跑。不动队列。

条目：
1. 读 SPEC 16.13 的「`prepareAcceptance` 的收尾」一段（流程在 16.12）。`src/acceptance.ts`：成功与失败两种返回值都加 `reports`（字符串数组，每次拉起的测试 agent 的最终回复原文，没有就是空串，按先后）；
   失败的返回值加 `reason`：`'red_check'`（红检查没过或缺文件）、`'tester_failed'`（最后一次是测试 agent 非零退出）、`'misclassified'`。
   红检查没过，而这一次测试 agent 最终回复的最后一个 JSON 围栏块里 `misclassified` 是非空数组时：不再拉起下一次，直接返回，`reason` 是 `'misclassified'`，`problems` 是这一次红检查的原因。
   最终回复里没有 JSON 块、解析不了、没有这个字段或是空数组，都按没有声明处理，照常重拉。红检查过了的，不看这个字段。
   **`testerMax` 是 2，第 1 次红检查没过且回复的 JSON 里 `misclassified` 列了一条：测试 agent 只被拉起 1 次，返回 `ok` 为 false、`attempts` 为 1、`reason` 为 `misclassified`，`reports` 有 1 条且就是那份回复；**
   **同样的红检查结果，但回复里没有 JSON 块：照常拉起第 2 次**
2. 同一文件：交给测试 agent 的要读的文件是 `SPEC.md` 与 `CONSTRAINTS.md` 两份；建工作目录的那一步失败时，已经建出来的目录与 git 里登记的 worktree 也要清理掉，错误照常抛出；
   测试 agent 以非零退出时，下一次拉起的「上一次没过的原因」里有一条写明上一次的退出码。
3. `test/prepare-acceptance.test.ts` 新加一组 `describe('prepareAcceptance: reports and early stop', …)`：条目 1 加粗的两种情形；`reports` 在成功时也有、条数等于拉起次数；
   三种 `reason` 各一条；JSON 里 `misclassified` 是空数组 → 照常重拉；非零退出之后第 2 次的提示词里有退出码；交给测试 agent 的提示词里两份文件都在；
   建工作目录失败（给一个不存在的 `headSha`）→ 抛错，`git worktree list` 只有 1 行，私有临时目录里没有 `collie-accept-*`。
   R1 查过现有用例：这个文件里的假测试 agent 返回的是 `{ exitCode: 0 }`，没有最终回复，所以现有的重拉用例（`first red check fails, second passes…`、`testerMax=2, both fail…`、`record receives events…`）不会被提前结束影响；
   现有用例对返回值都是逐个字段断言，多出两个字段不影响它们。已有用例一条都不改；你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   `test/invariants.test.ts` 加「`src/acceptance.ts` 里有 `misclassified`」

本批次只改 `src/acceptance.ts`、`test/prepare-acceptance.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时模块的测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/prepare-acceptance.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "prepareAcceptance: reports and early stop" test/prepare-acceptance.test.ts` | exit 0 |
| 两份要读的文件都给了（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/acceptance.ts \| grep -qF "CONSTRAINTS.md"` | exit 0 |
| 队列还没有用它（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qE "acceptance\.js"` | exit 0 |
| 不变量同步 | `grep -qF "misclassified" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-tester.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/backlog.ts`、`src/schema/index.ts`、`src/evidence.ts`、`test/support/sandbox.ts`；把这个模块接进队列
- 按红检查的原因文字去猜类别标错（只看测试 agent 自己在 JSON 里的声明）；让 `prepareAcceptance` 往主仓库的工作区写文件、提交或推送
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局身份；新增依赖

## v046-b11 R2 诊断信息：规则 9 重跑的 task 带 CI 链接；查裁定提交 CI 出异常时记事件

优先级：75　依赖：v046-b09

v046-b08 被规则 9 降级之后重跑了两次，task 里只有一句 `ci_conclusion=failure`，worker 不知道是哪次 CI 运行。另外，R2 查上一条裁定提交的 CI 时出了异常是悄悄吞掉的，一条偶发的测试失败因此无从查起。
这一批只加信息，不改任何判定。改 R2。

条目：
1. 读 SPEC 16.13 的「R2 的两处诊断信息」一段与 14.25 里关于后两次重跑的那一条。`src/run.ts`：上一次运行被规则 9 降级时，重跑的 task「降级原因」一节在规则与原因之后多两行，
   取自上一次运行 journal 里最后一条 `ci.resolved`：`- head_sha：<sha>` 与 `- CI 运行：<run_url>`（`run_url` 为空就不写这一行；没有 `ci.resolved` 就两行都不写）。别的规则降级时这一节不变。
   **上一次运行规则 9、`ci.resolved` 的 `conclusion` 是 `failure` 且带 `run_url`：重跑的 task 里有那个 `head_sha` 与那条链接**
2. `src/run.ts` 与 `src/schema/index.ts`：事件类型加 `ci.verdict_commit_error`。启动时查上一条裁定提交的 CI、取证之后复查，这两处捕获到异常时各记一条：
   `sha`、`when`（`startup` 或 `after_evidence`）、`error`（错误信息，限 500 字符）。别的行为不变：异常仍然不让这次运行失败，也不改它的结论与退出码。
   **启动时那次查询抛错：这次运行照常走完、结论与退出码和不抛错时相同，journal 里有 1 条 `ci.verdict_commit_error`、`when` 是 `startup`**
3. 测试。`test/queue-journal.test.ts` 加一条 `rule 9 FIX rerun task carries head_sha and CI run url`（条目 1 加粗的情形），再加一条 `run_url` 为空时没有「CI 运行」那一行；
   `test/verdict-ci-recheck.test.ts` 新加一组 `describe('verdict CI query errors are journaled', …)`：条目 2 加粗的情形；复查时抛错 → `when` 是 `after_evidence`，结论与退出码不变；两处都不抛错 → 没有这个事件。
   允许改写的旧用例只有一处：`test/schema.test.ts` 的 `defines the v0.1 event types plus v0.2 and v0.3 types added so far`，个数 40 改成 41，并加一条 `toContain`；在「偏离或疑问」里写明。
   R1 查过：`test/queue-journal.test.ts` 的 `rule 9 FIX rerun task contains 降级原因 with rule and reason` 只断言含「降级原因」与「规则 9」，多两行不影响它；
   `test/verdict-ci-recheck.test.ts` 现有 8 条都没有让查询抛错，不会多出新事件。你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   `test/invariants.test.ts` 加「`src/run.ts` 里有 `ci.verdict_commit_error`」

本批次只改 `src/run.ts`、`src/schema/index.ts`、`test/queue-journal.test.ts`、`test/verdict-ci-recheck.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 队列日志、CI 复查、事件类型的测试通过 | `npm test -- test/queue-journal.test.ts test/verdict-ci-recheck.test.ts test/schema.test.ts` | exit 0 |
| task 带 CI 链接的用例在 | `grep -qF "rule 9 FIX rerun task carries head_sha and CI run url" test/queue-journal.test.ts` | exit 0 |
| 异常记事件的用例组在 | `grep -qF "verdict CI query errors are journaled" test/verdict-ci-recheck.test.ts` | exit 0 |
| 新事件进了类型清单与 R2（不看注释行） | `grep -qF "ci.verdict_commit_error" src/schema/index.ts && grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "ci.verdict_commit_error"` | exit 0 |
| 不变量同步 | `grep -qF "ci.verdict_commit_error" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/view.ts`、`src/follow.ts`；改动任何一条规则的判定、`fix_max` 的计数、重跑的条件
- 让 CI 查询的异常影响这次运行的结论或退出码
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局身份；新增依赖

## v046-b12 接线前的铺垫补齐：测试 agent 的事件与中止、类别标错清单；三处测试小修（不接进队列）

优先级：76　依赖：v046-b10

把测试 agent 接进队列之前，`src/acceptance.ts` 与 `src/roles/tester.ts` 还缺几样接线要用的东西；另有三处测试的小修。这一批不改 `src/run.ts`。

条目：
1. 读 SPEC 16.14 的「铺垫补齐」一段。`src/roles/tester.ts` 的 `runTester` 加第五个可选参数 `opts`：`signal`、`onEvent`、`redact`，原样交给运行器（写法照 `src/roles/reviewer.ts` 的 `runReviewer`）。
   `src/acceptance.ts` 的 `prepareAcceptance`：`opts` 加可选的 `signal`、`onTesterEvent(attempt, event)`、`redact`，交给 `runTester`；`signal` 已经中止时不再拉起下一次，按 `tester_failed` 结束。
   `tester.started` 的字段是 `attempt`、`model`、`max_turns`；`tester.finished` 的字段是 `attempt`、`exit_code`，以及运行器给了的 `num_turns`、`cost_usd`、`duration_ms`、`usage`
   （写法照 `src/run.ts` 里记 `reviewer.finished` 的那一段）；现在的 `exitCode` 改名为 `exit_code`。
   **假测试 agent 的返回值带 `numTurns: 7`、`costUsd: 0.5`：`tester.finished` 里有 `exit_code: 0`、`num_turns: 7`、`cost_usd: 0.5`，没有 `exitCode` 这个键；每次拉起的事件都经 `onTesterEvent` 送出，第一个参数是第几次**
2. 同一文件：类别标错的声明，数组里的每一项可以是字符串，也可以是 `{ id, why }`；失败的返回值加 `misclassified`（字符串数组：字符串原样，对象转成 `<id>：<why>`；没有声明时是空数组）。
   **回复的 JSON 里是 `"misclassified": [{ "id": "S1", "why": "已有行为" }]`：返回值的 `misclassified` 是 `['S1：已有行为']`，不出现 `[object Object]`**
3. 测试。新用例放进点名的组里：`test/prepare-acceptance.test.ts` 新加 `describe('prepareAcceptance: tester events, signal and misclassified list', …)`（条目 1、2 加粗的情形；`signal` 中止 → 不再重拉、`reason` 是 `tester_failed`；字符串写法照旧能用）；
   `test/tester.test.ts` 新加 `describe('tester: run options are forwarded', …)`。另有三处小修：
   甲、`test/redcheck.test.ts`：测试自己建的目录换一个不以 `collie-redcheck-` 开头的名字；每条用例结束、删除私有临时目录之前，断言里面没有 `collie-redcheck-*`。
   新加一组 `describe('runRedCheck: leaves nothing behind', …)`，至少一条：真实跑一次之后私有临时目录里没有 `collie-redcheck-*`。`test/prepare-acceptance.test.ts` 里被 v046-b09 删掉的那条残留检查同样补回（只看私有目录）。
   乙、`test/prepare-acceptance.test.ts` 的建仓库辅助函数：整个用例期间把 `GIT_CONFIG_GLOBAL` 换成自己写的文件、`GIT_CONFIG_NOSYSTEM` 设为 1，用完还原（照 `test/support/sandbox.ts` 的做法），不再读机器的全局 git 配置。
   丙、这两个文件里真实起 vitest 子进程的用例：交给 `runRedCheck` 的 `timeoutMs` 改成 240 秒（现在 `test/redcheck.test.ts` 里是 60 秒，`test/prepare-acceptance.test.ts` 里是 30 秒），用例自己的超时设成 300 秒（慢机器上一个子进程要 60 到 120 秒）。注入假子进程的用例不动。
   R1 查过现有用例：`record receives events in the right order for two attempts` 只断言事件名，改字段名不影响它；`misclassified in reply JSON → …` 用的是字符串写法，仍然应当通过。
   已有断言一条都不改、不删（甲是补回断言，丙只改时限的数值）；你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   `test/invariants.test.ts` 加「`src/acceptance.ts` 里有 `onTesterEvent`」

本批次只改 `src/acceptance.ts`、`src/roles/tester.ts`、`test/prepare-acceptance.test.ts`、`test/tester.test.ts`、`test/redcheck.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 三个文件的测试通过 | `npm test -- test/prepare-acceptance.test.ts test/tester.test.ts test/redcheck.test.ts` | exit 0 |
| 全局 git 配置开了提交签名、没有身份时，模块的测试通过 | `e=$(mktemp) && printf '[commit]\n\tgpgsign = true\n[user]\n\tsigningkey = 0000000000000000\n' > "$e" && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/prepare-acceptance.test.ts` | exit 0 |
| 三组新用例在 | `grep -qF "prepareAcceptance: tester events, signal and misclassified list" test/prepare-acceptance.test.ts && grep -qF "tester: run options are forwarded" test/tester.test.ts && grep -qF "runRedCheck: leaves nothing behind" test/redcheck.test.ts` | exit 0 |
| 事件字段改了名（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/acceptance.ts \| grep -qF "exit_code" && ! grep -vE "^\s*(//\|\*\|/\*)" src/acceptance.ts \| grep -qF "exitCode: result.exitCode"` | exit 0 |
| 队列还没有用它（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qE "acceptance\.js"` | exit 0 |
| 不变量同步 | `grep -qF "onTesterEvent" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-tester.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/ladder.ts`、`src/evidence.ts`、`src/runner/`、`src/schema/index.ts`、`test/support/sandbox.ts`；把这个模块接进队列
- 为了让测试过而删除或跳过任何测试；改写或删去任何已有断言
- 在测试里改机器的 git 全局配置
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b13 活性指纹不占索引锁：R2 在 worker 工作期间不改写 .git/index

优先级：77　依赖：v046-b09

一条偶发的测试失败留下了 journal：沙箱里的假 worker 提交时报 `Unable to create '.git/index.lock': File exists`。worker 工作期间，R2 自己每 500 毫秒算一次活性指纹（`src/ladder.ts` 的 `computeFingerprint`：`git diff HEAD` 加 `git status`）。
R1 的推断（读代码得出，没有实跑）：`git diff HEAD` 在碰到时间戳变了、内容没变的文件时会顺手刷新索引，那一下要拿索引锁，`GIT_OPTIONAL_LOCKS=0` 管不住它。改 R2，只动指纹这一处。

条目：
1. 读 SPEC 14.26 里「偶发失败查到了直接原因」一段与 16.14 的「活性指纹不占索引锁」。**先写测试，再改代码**：新文件 `test/fingerprint-lock.test.ts`，一组 `describe('fingerprint: never rewrites the git index', …)`，用 `Sandbox` 建仓库：
   提交一个文件；把它的修改时间改到别的时刻、内容不变（让索引里的时间戳对不上）；记下 `.git/index` 的 inode 与修改时间；连调 5 次 `computeFingerprint`；断言 `.git/index` 的 inode 与修改时间都没变，过程中 `.git/index.lock` 没有出现过。
   **这条测试在现有代码上应该失败。它要是通过了，说明 R1 的推断不成立：停下，不要改 `src/ladder.ts`，在「偏离或疑问」里写明你看到的（包括你另外查到的、谁会占这把锁）**
2. `src/ladder.ts` 的 `computeFingerprint`：改成不创建 `.git/index.lock`、不改写 `.git/index` 的写法（比如给 `git diff` 关掉自动刷新索引，或者换成不刷新索引的底层命令；用哪种你定，在汇报里写明选了什么、为什么）。
   指纹仍然对内容敏感：被跟踪的文件内容变了，指纹必须变；HEAD 变了，指纹必须变；未跟踪的文件多了或变了，指纹必须变。只有时间戳变、内容没变时，指纹变不变都可以，在汇报里写明实际是哪一种。
3. 同一个测试文件再加三条，守条目 2 的三种「必须变」；`test/scenario-g.test.ts` 里已有的 `computeFingerprint: content-sensitive` 一组不许改，必须照常通过。
   R1 查过：现有测试里直接调 `computeFingerprint` 的只有 `test/scenario-g.test.ts` 那一组；别的测试经由 `LivenessMonitor` 间接用到它，或者注入了假的指纹函数。
   你发现有别的现有用例与本批次冲突，停下，在「偏离或疑问」里写明是哪一条，不要自己改。

本批次只改 `src/ladder.ts` 与 `test/fingerprint-lock.test.ts`。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 指纹的两组测试通过 | `npm test -- test/fingerprint-lock.test.ts test/scenario-g.test.ts` | exit 0 |
| 新的一组用例在，且用的是沙箱 | `grep -qF "fingerprint: never rewrites the git index" test/fingerprint-lock.test.ts && grep -qF "Sandbox" test/fingerprint-lock.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/git.ts`、`src/run.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/runner/`、`src/roles/`；改动活性检测的阈值、轮询间隔与判定（只改指纹怎么算）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b14 R2 凭提交号认自己的提交：规则 2 不再按提交说明的开头跳过

优先级：78　依赖：v046-b11

R2 取证时数「受保护路径被改了多少行」，会跳过提交说明以 `docs: issue `、`progress: `、`report(collie): `、`ops: ` 开头的提交（`src/evidence.ts`）。
R1 读代码的推断（没有实跑）：worker 的提交只要用了这四种开头之一，它对 SPEC、backlog、验收测试的改动就不计入，规则 2 不会命中。验收测试靠规则 2 保护，接线之前要堵上。改 R2。

条目：
1. 读 SPEC 16.14 的「R2 凭提交号认自己的提交」一段。**先写测试，再改代码**：新文件 `test/r2-commits.test.ts`，第一组 `describe('rule 2 counts every commit that R2 did not make', …)`，用 `Sandbox` 与 `FakeRunner` 跑真实的 `run`：
   假 worker 的一个提交改了 `SPEC.md`，提交说明分别以四种开头之一起头（各一条）→ 结论是 BLOCK、规则 2；
   假 worker 用 `docs: issue v99-b01 task envelope` 这个说明提交了 `test/acceptance/v99-b01/new.test.ts` → BLOCK、规则 2。
   **这一组在现有代码上应该失败（结论不是规则 2）。它要是通过了，说明 R1 的推断不成立：停下，不要改 `src/`，在「偏离或疑问」里写明你看到的**
2. `src/run.ts`、`src/evidence.ts`、`src/schema/index.ts`：事件类型加 `r2.commit`（`sha`、`subject`）。R2 自己的每一次提交都经同一个辅助函数做「提交并记一条 `r2.commit`」；
   `src/run.ts` 里现在直接调 `commit(` 的 8 处都改用它，之后整个文件里直接调 `commit(root` 的只剩辅助函数里的一处。救援提交（`wip(collie):`）不经过它、不记这个事件。
   取证：受保护路径的改动行数对 `base_sha..head_sha` 里的每个提交都数，只跳过 `r2Shas` 里的提交；`r2Shas` 由 `src/run.ts` 从本机全部 journal 里收集：
   `r2.commit` 的 `sha`、`batch.task_written` 的 `commit`、`verdict.pushed` 与 `verdict.push_failed` 的 `sha`。提交说明以什么开头不再影响这个数。`commits_actual` 的列法不变。
   **同一个批次先 FIX 再 PASS：范围里有 R2 自己的裁定提交（它改了 `docs/progress.md`，是受保护路径），第 2 次的 `spec_diff_lines` 仍是 0、结论 PASS**
3. 同一个测试文件第二组 `describe('R2 own commits stay out of the count', …)`：条目 2 加粗的情形；规则 1 自动重跑、中断后自动重跑这两条路径各一条（重跑的那一次不被规则 2 拦）；
   一次运行结束后，`git log` 里 R2 的提交个数等于 journal 里 `r2.commit` 的条数；两次运行之间把 `.collie/runs/` 删掉 → 第 2 次被规则 2 拦下（记下这是已知的保守行为）。
   允许改写的旧用例只有一处：`test/schema.test.ts` 的 `defines the v0.1 event types plus v0.2 and v0.3 types added so far`，个数 41 改成 42，并加一条 `toContain`；在「偏离或疑问」里写明。
   R1 查过：`test/evidence.test.ts` 没有用例手工造带这四种开头的提交再期望它被跳过；`test/invariants.test.ts` 的 `src/evidence.ts contains report(collie) in R2 commit prefixes (v03-b03-fix)` 仍然成立（开头的清单留着给 `commits_actual` 用）；
   FIX 重跑、规则 1 重跑、中断重跑的现有场景测试用的都是真实的 journal，应当照常通过。你发现有别的现有用例因此失败，停下，在「偏离或疑问」里写明是哪一条，不要自己改。
   `test/invariants.test.ts` 加「`src/run.ts` 的非注释行里直接调 `commit(root` 的恰好一处」与「`src/schema/index.ts` 里有 `r2.commit`」

本批次只改 `src/run.ts`、`src/evidence.ts`、`src/schema/index.ts`、`test/r2-commits.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 新测试与取证、事件类型的测试通过 | `npm test -- test/r2-commits.test.ts test/evidence.test.ts test/schema.test.ts` | exit 0 |
| 两组用例在 | `grep -qF "rule 2 counts every commit that R2 did not make" test/r2-commits.test.ts && grep -qF "R2 own commits stay out of the count" test/r2-commits.test.ts` | exit 0 |
| R2 的提交都走同一处（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -cE "\bcommit\(root" \| grep -qx 1` | exit 0 |
| 新事件进了类型清单 | `grep -qF "r2.commit" src/schema/index.ts` | exit 0 |
| 变异检查全部被发现，工作区里没有留下报告 | `out=$(npx tsx scripts/mutation.ts 2>&1) && printf '%s\n' "$out" \| tail -n 1 \| grep -qE "^mutation: caught 43 survived 0 invalid 0 timeout 0 stale 0$" && ! test -e .vitest` | exit 0 |
| 不变量同步 | `grep -qF "r2.commit" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`scripts/mutation.ts`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/acceptance.ts`、`src/ladder.ts`、`src/roles/`、`src/runner/`、`src/view.ts`、`src/follow.ts`；改动受保护路径的清单、任何一条规则的判定、`commits_actual` 的列法
- 把救援提交记成 R2 的提交；让提交说明的开头继续影响受保护路径的计数
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b15 接线第一块：带情形的批次在写 task 信封之前先拉起测试 agent

优先级：79　依赖：v046-b12, v046-b14, v046-b16

分工改造第 3 步的接线（SPEC 第 16 章）：带「情形」的批次，R2 在写 task 信封之前先调 `prepareAcceptance`，过了就把验收测试和信封一起提交，没过就上报停下。不带情形的批次什么都不变。改 R2。

条目：
1. 读 SPEC 16.14 的「接线第一块」六条（`prepareAcceptance` 的参数与返回值在 `src/acceptance.ts`，流程的来历在 16.12）。`src/run.ts`：照那六条做。几处写明：
   配置检查在写 heartbeat 之前，报错走配置无效时的同一条路径（退出码 1）；`RunContext` 加可选的 `redCheck`（原样交给 `prepareAcceptance`，测试用）与 `testerSignal`（给了就用它代替内部的计时，做法照 `workerSignal`）；
   测试 agent 的事件流用 `appendStream` 写进 `tester.stream.ndjson`；信封提交与上报的裁定提交都经 v046-b14 的那个辅助函数（记 `r2.commit`）；
   上报时的说明文字写「上报：验收测试没有准备好 — <原因>」，不带「无 report」。
   `src/heartbeat.ts` 的阶段加 `tester`；`src/schema/index.ts` 与 `templates/collie.toml` 加 `limits.redcheck_secs`（正整数，可选，缺省 600，写法照 `tester_max`；模板里写 `redcheck_secs = 600` 带一行注释）。本仓库的 `.collie/collie.toml` 不许动。
   **带情形的批次、红检查一次就过：运行器被调用的先后是 tester、worker、reviewer；`docs: issue` 那一个提交里同时有 `task.md`、`new.test.ts`、`MAP.md`；journal 里 `tester.started`、`tester.finished`、`redcheck.result` 都在 `batch.task_written` 之前；这次运行的结论与不带情形时一样由 worker 与 reviewer 决定**
   **不带情形的批次：运行器只被调用 worker、reviewer 两次，journal 里没有 `tester.` 与 `redcheck.` 开头的事件，没有 `tester.stream.ndjson`**
2. 没过与越界的三种结局，都不拉起 worker 与 reviewer：
   红检查两次都不过 → 退出码 20，`escalated` 的原因以 `red_check_failed` 开头，`.collie/batches/<批次>/tester.md` 在裁定提交里，`--continue` 下批次记 `blocked`、队列以 `blocked` 结束；
   测试 agent 声明了类别标错 → 只拉起 1 次，原因以 `misclassified` 开头，`tester.md` 里有它的回复与声明的清单；
   测试 agent 往主工作区写了文件 → 原因以 `tester_touched_main_tree` 开头并列出那个文件，`git log` 里没有任何提交含验收测试或那个文件，那个文件还留在工作区里。
   另：`testerSignal` 中止 → 原因以 `tester_failed` 开头；配置里没有 `[agent.tester]` → 退出码 1，标准错误点名 `[agent.tester]`，没有新提交，批次状态不变；
   **同一个批次先 FIX 再 PASS：测试 agent 只在第 1 次被拉起，整个队列里运行器被调用的先后是 tester、worker、reviewer、worker、reviewer**
3. 新文件 `test/tester-step.test.ts`，用 `Sandbox`、`FakeRunner` 与注入的 `redCheck`（沙箱里的 backlog 自己写一个带情形的批次并提交；假测试 agent 在它拿到的工作目录里写文件），三组：
   `describe('tester step: runs before the task envelope', …)`（条目 1 加粗的两种情形）；
   `describe('tester step: failures stop the batch', …)`（条目 2 的五种结局各一条）；
   `describe('tester step: skipped when the tests are already in the tree', …)`（条目 2 加粗的情形；HEAD 的树里事先就有 `new.test.ts` 时一次也不拉起）。
   允许改写的旧用例只有下面四处，每处在「偏离或疑问」里列出原断言与现断言：
   `test/config.test.ts` 的 `has the limits of SPEC 3.1`（期望对象加 `redcheck_secs: 600`）与内联配置 `VALID_TOML`（跟着模板加一行）；`test/schema.test.ts` 的夹具 `validConfig.limits`（加这个字段，类型要求）；
   `test/invariants.test.ts` 的 `src/run.ts non-comment lines do not contain acceptance.js (v046-b08)`：改成断言 `src/run.ts` 引用了 `acceptance.js`，名字相应改掉。
   R1 查过：`test/heartbeat.test.ts` 没有钉死阶段的清单；`test/cli.test.ts` 比较 `limits` 的那条两边都取自模板；现有测试的沙箱 backlog 都不带情形，所以现有的场景测试都走不到新的一步。
   钉死完整清单的用例 R1 也查过：`test/exit-codes.test.ts` 的 `records the v0.1 event sequence in order` 跑的是不带情形的批次，它的事件序列一个都不许变；本批次不加事件类型，变异清单的项数不变。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。
   `test/invariants.test.ts` 另加「`src/run.ts` 里有 `tester.stream.ndjson`」

本批次只改 `src/run.ts`、`src/heartbeat.ts`、`src/schema/index.ts`、`templates/collie.toml`、`test/tester-step.test.ts`、`test/config.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`。
类型检查因为 heartbeat 多了一个阶段而要求改这之外的文件时，可以改，在「偏离或疑问」里逐个列出。不应改动 `test/invariants.test.ts` 已有的任何数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时全部测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test` | exit 0 |
| 接线、配置、事件类型的测试通过 | `npm test -- test/tester-step.test.ts test/config.test.ts test/schema.test.ts test/heartbeat.test.ts` | exit 0 |
| 三组用例在 | `grep -qF "tester step: runs before the task envelope" test/tester-step.test.ts && grep -qF "tester step: failures stop the batch" test/tester-step.test.ts && grep -qF "tester step: skipped when the tests are already in the tree" test/tester-step.test.ts` | exit 0 |
| 队列用上了这个模块（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qE "acceptance\.js"` | exit 0 |
| 模板里有新配置项，本仓库的配置没有被动 | `grep -qE "^redcheck_secs = 600" templates/collie.toml && ! grep -qE "redcheck_secs\|agent\.tester" .collie/collie.toml` | exit 0 |
| 变异检查全部被发现，工作区里没有留下报告 | `out=$(npx tsx scripts/mutation.ts 2>&1) && printf '%s\n' "$out" \| tail -n 1 \| grep -qE "^mutation: caught 43 survived 0 invalid 0 timeout 0 stale 0$" && ! test -e .vitest` | exit 0 |
| 不变量同步 | `grep -qF "tester.stream.ndjson" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`AGENT-tester.md`、`AGENT-worker.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/backlog.ts`、`src/view.ts`、`src/follow.ts`；改动任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件
- 改变不带情形的批次的任何行为；在仓库里建 `test/acceptance/` 目录；替测试 agent 还原或删除它写到主工作区里的文件
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner、真实的 vitest 子进程或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b16 prepareAcceptance 里运行器抛错的两种情形；两条空过的测试改实（不接进队列）

优先级：80　依赖：v046-b12

操作员读代码并实测：测试 agent 的一次运行中途被中止时，`prepareAcceptance` 直接抛出 `AbortError`，不按失败返回，也不记 `tester.finished`。接线（v046-b15）调的就是这个函数，先修。
另有两条 v046-b14 加的测试守不住自己的名字，一并改实。这一批不改 `src/run.ts`。

条目：
1. 读 SPEC 16.15 的「`prepareAcceptance` 里运行器抛错的两种情形」一段。`src/acceptance.ts`：照那四条做。顺手去掉没用的变量 `lastMisclassified`（没有声明类别标错时，失败返回值的 `misclassified` 仍是空数组）。
   **假测试 agent 在第 1 次运行中途让 `signal` 中止，`testerMax` 是 2：`prepareAcceptance` 不抛错，返回 `ok` 为 false、`attempts` 为 1、`reason` 为 `tester_failed`；运行器只被调用 1 次；**
   **`record` 收到 `tester.started` 与 `tester.finished` 各 1 条，后者带 `error`；私有临时目录里没有留下 `collie-accept-*`**
   **第 1 次运行器抛出普通错误（`signal` 没有中止）、第 2 次正常且红检查通过：返回 `ok` 为 true、`attempts` 为 2，第 2 次的提示词里有第 1 次的错误信息**
2. `test/prepare-acceptance.test.ts` 新加一组 `describe('prepareAcceptance: abort and runner errors', …)`：条目 1 加粗的两种情形；两次都抛普通错误 → `tester_failed`、`attempts` 为 2、`problems` 里有错误信息；
   `onTesterEvent` 在第 2 次拉起时第一个参数是 2（现在只测了第 1 次）。
   R1 查过现有用例：这个文件里没有一条让运行器抛错（假测试 agent 的场景都给的是返回值）；`signal aborted before next attempt → tester_failed, no second invocation` 用的是一开始就中止的信号，一次都不拉起，行为不变；
   `injected redCheck throws → …` 与 `addWorktree fails (bad headSha) → …` 两条仍然应当抛错；`record receives events in the right order for two attempts` 的两次都正常结束，事件序列不变。
   `test/invariants.test.ts` 加「`src/acceptance.ts` 里没有 `lastMisclassified`」
3. `test/r2-commits.test.ts` 的两条用例改实。这两条点名允许改写，在「偏离或疑问」里列出原断言与现断言：
   `interrupt auto-retry: second run is not blocked by R2 retry commit`：现在 worker 是崩溃、没有走到中断重跑，断言包在 `if` 里，空过。改成真的走到中断重跑
   （做法照 `test/scenario-n.test.ts` 的 `idle once → interrupt retry → PASS → queue continues (exit 0)`），去掉 `if`，断言：队列 journal 里有 `why` 为 `interrupt_retry` 的 `queue.batch_started`；重跑那一次的 `spec_diff_lines` 是 0、结论 PASS；退出码 0。
   `R2 commit count in git log equals r2.commit count in journal`：现在只断言大于 0。改成真的比较：`git log` 里提交说明以 `docs: issue ` 或 `progress: ` 开头的提交的 sha 集合，等于 journal 里 `r2.commit` 的 sha 集合。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/acceptance.ts`、`test/prepare-acceptance.test.ts`、`test/r2-commits.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时两个文件的测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/prepare-acceptance.test.ts test/r2-commits.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "prepareAcceptance: abort and runner errors" test/prepare-acceptance.test.ts` | exit 0 |
| 没用的变量去掉了 | `! grep -qF "lastMisclassified" src/acceptance.ts` | exit 0 |
| 中断重跑那条不再空过 | `grep -qF "interrupt_retry" test/r2-commits.test.ts && ! grep -qE "if \(passEvents\.length > 0\)" test/r2-commits.test.ts` | exit 0 |
| 队列还没有用它（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qE "acceptance\.js"` | exit 0 |
| 不变量同步 | `grep -qF "lastMisclassified" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-tester.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/redcheck.ts`、`src/evidence.ts`、`src/ladder.ts`、`src/roles/`、`src/runner/`、`src/schema/index.ts`、`test/support/sandbox.ts`；把这个模块接进队列
- 让红检查抛出的错误被吞掉；让 `prepareAcceptance` 往主仓库的工作区写文件、提交或推送
- 为了让测试过而删除或跳过任何测试；条目 3 点名的两条之外，删去或改松任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b17 接线收尾一：被跟踪文件不进提交、heartbeat 阶段改回、测试 agent 单独墙钟、放宽超时

优先级：81　依赖：v046-b15

（2026-11-20：本批次两次运行都因模型接口中断，没有完成；条目 1 与条目 3 还互相矛盾。已改签为 v046-b20，本批次保持 blocked，见 SPEC 14.30、16.17。）

接线第一块（v046-b15）跑起来之后，操作员在克隆里实测查出两处必须在带情形的批次正式跑之前修（SPEC 14.28）：测试 agent 改了主工作区里被跟踪的文件会被 R2 一起提交；worker 工作期间 heartbeat 的 `phase` 停在 `tester`。
再加测试 agent 单独的墙钟，并把两条高负载下会超时的用例放宽。改 R2，只动测试 agent 这一步相关的几处，不碰 worker / reviewer / 仲裁的判定。

条目：
1. 读 SPEC 16.16 的「v046-b17」一段与 14.28「b15 查出两处」。`src/run.ts`：上报原因是 `tester_touched_main_tree` 时，走上报路径之前先把主工作区恢复干净
   （在 `root` 里 `git checkout -- .` 再 `git clean -fd`，只在这一条路径上做），这样测试 agent 动过的被跟踪文件不会进 R2 的 `progress.md` / backlog 提交；被动过的文件名写进 `tester.md`（这条路径现在不写 `tester.md`，补上）。
   未跟踪的新文件照旧由「只提交点名路径」挡住。
   **假测试 agent 除了写验收测试还往主工作区被跟踪的 `docs/progress.md` 加一行：批次以 `tester_touched_main_tree` 上报、退出码 20；`git log` 里 R2 的提交都不含测试 agent 加的那一行；`tester.md` 列出了被动过的文件**
   同一处还有 heartbeat：测试 agent 这一步结束、拉起 worker 之前，`phase` 从 `tester` 改回 `worker`（worker 真正开始时本就有一处写 `worker`，现在的问题是它在测试 agent 之前；补一处即可）。
   **带情形的批次，worker 工作期间读 heartbeat，`phase` 是 `worker`，不是 `tester`**
2. `src/schema/index.ts` 与 `templates/collie.toml`：`[limits]` 加可选的 `worktree_secs`（正整数，缺省 1800，写法照 `tester_max`；模板写 `worktree_secs = 1800` 带一行注释）。
   测试 agent 这一步的墙钟（`src/run.ts` 里现在用 `wallclock_secs` 建的那个 `AbortSignal.timeout`）改用 `worktree_secs`。本仓库的 `.collie/collie.toml` 不许动。
   允许改写的旧用例只有：`test/config.test.ts` 的 `has the limits of SPEC 3.1`（期望对象加 `worktree_secs: 1800`）与内联 `VALID_TOML`；`test/schema.test.ts` 的夹具 `validConfig.limits`；每处在「偏离或疑问」里列出（这几处由本条点名）。
3. `test/queue-limit.test.ts`、`test/scenario-n.test.ts` 等真实跑多轮队列或真实起子进程的用例，`describe` / `it` 自带的超时从 120 秒放宽到 300 秒（只改数值，不改断言；慢机器高负载下 120 秒会到点）。
   `test/tester-step.test.ts` 新加一组 `describe('tester step: heartbeat and tracked-file safety', …)`：条目 1、2 加粗的情形；测试 agent 改未跟踪的新文件时照旧上报、文件留在工作区（和现有那条对比）。
   R1 查过现有用例：`test/view.test.ts` 的 `phase` 断言用的是不带情形的批次，不受影响；`tester step: failures stop the batch` 里 `tester writes to main workspace` 那条写的是未跟踪文件、只断言文件还在，本批次把它移进新组并补「被跟踪文件」的情形，原断言保留。
   已有断言除上面点名处外一条都不改；别的现有用例因为本批次的新行为而失败时的处理见下。
   `test/invariants.test.ts` 加「`src/run.ts` 里有 `worktree_secs`」
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`src/schema/index.ts`、`templates/collie.toml`、`test/tester-step.test.ts`、`test/queue-limit.test.ts`、`test/scenario-n.test.ts`、`test/config.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时全部测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test` | exit 0 |
| 接线那一步的测试通过 | `npm test -- test/tester-step.test.ts test/config.test.ts test/schema.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "tester step: heartbeat and tracked-file safety" test/tester-step.test.ts` | exit 0 |
| 模板有新配置项，本仓库的配置没动 | `grep -qE "^worktree_secs = 1800" templates/collie.toml && ! grep -qE "worktree_secs" .collie/collie.toml` | exit 0 |
| 不变量同步 | `grep -qF "worktree_secs" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`AGENT-*.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/ladder.ts`、`src/backlog.ts`；改动任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件
- 把 `git checkout -- .` / `git clean` 用在 `tester_touched_main_tree` 以外的任何路径上；改变不带情形的批次的任何行为
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言（条目 4 只改超时数值）
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b18 接线收尾二：带情形的 worker 任务书多出情形与接口两节、写明验收测试不能改

优先级：82　依赖：v046-b15, v046-b20

带情形的批次，worker 现在拿到的 `task.md` 没有情形与接口两节，也没写验收测试在哪、不能改（v046-b15 真跑时看到的）。这一批给任务书补上。只改任务书的文字，不改任何判定。

条目：
1. 读 SPEC 16.16 的「v046-b18」一段。`src/roles/worker.ts` 的 `renderBody`（或它的调用处）：批次有情形时，`task.md` 在「本批次条目」之后、「验收标准」之前多两节：
   「本批次情形」——每条 `- <编号> [新|保持] <文字>`，和给测试 agent 的情形逐字相同；「本批次接口」——有接口才出现，每条一行；并在「验收标准」里或紧接一句写明
   「`test/acceptance/<批次>/` 下是本批次的验收测试，由测试 agent 写好，你不能改（受保护路径）」。
   批次没有情形时，`task.md` 逐字不变。
   **一个带 2 情形、1 接口的批次：渲染出的 `task.md` 里有「本批次情形」两条、「本批次接口」一条，以及「验收测试……你不能改」那句；一个不带情形的批次：渲染结果和现在逐字节相同**
2. `test/task-envelope.test.ts`：新加一组或在「body」组里加用例，覆盖条目 1 加粗的两种情形（有情形、无情形逐字不变）；
   现有的 `has the SPEC 3.3 section order` 用的是不带情形的批次，断言的小节清单不变，本批次不许改它。
   `test/worker.test.ts` 的闭环用例用的批次不带情形，应当照常通过。
   R1 查过：`test/task-envelope.test.ts` 的 body 组逐条跑 backlog 里的真实批次，这些批次现在都不带情形，所以渲染结果不变、现有断言不受影响。
   已有断言一条都不改；别的现有用例因为本批次的新行为而失败时的处理见下。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/roles/worker.ts`、`test/task-envelope.test.ts`。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 任务书与 worker 的测试通过 | `npm test -- test/task-envelope.test.ts test/worker.test.ts` | exit 0 |
| 带情形时任务书有两节，不带情形时逐字不变——由新用例覆盖 | `grep -qE "本批次情形" src/roles/worker.ts && grep -qE "本批次接口" src/roles/worker.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-*.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/reviewer.ts`、`src/roles/tester.ts`、`src/backlog.ts`、`src/schema/index.ts`、`src/runner/`；改变不带情形的批次的任务书哪怕一个字节
- 在这一步校验情形、拉起谁、改任何判定
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b19 接线收尾三：why 与 report 显示测试 agent 的花费

优先级：83　依赖：v046-b18

测试 agent 这一步的轮数和花费现在只在 journal 里，`why` 与 `report` 看不到。这一批补上。只改显示，不改任何判定。

条目：
1. 读 SPEC 16.16 的「v046-b19」一段的第一条（第二条已由 R1 做完，见 16.17）。`src/view.ts`：`why <run_id>` 与 `report`（队列汇报）读本批次 journal 里的 `tester.started` / `tester.finished`，
   把测试 agent 的轮数、花费、用时显示出来，和 worker、reviewer 并列；一次运行里测试 agent 拉起多次时合计；没有 `tester.*` 事件的运行，不显示这一栏（输出和现在逐字节相同）。
   **一个有 `tester.finished`（带 `num_turns`、`cost_usd`、`duration_ms`）的运行：`why` 的输出里有测试 agent 的轮数与花费，`report` 那一行的合计花费把它算进去；一个没有 `tester.*` 的运行：`why` 与 `report` 的输出和现在逐字节相同**
2. `test/why.test.ts`、`test/report.test.ts`：条目 1 加粗的两种情形各加用例（有测试 agent；拉起两次时合计；无测试 agent 逐字不变）。
   R1 查过：这两个文件现有的用例里没有一条用到 `tester.*` 事件，所以「无测试 agent 逐字不变」成立时现有断言都不受影响。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/view.ts`、`test/why.test.ts`、`test/report.test.ts`。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| why 与 report 的测试通过 | `npm test -- test/why.test.ts test/report.test.ts` | exit 0 |
| 视图读了测试 agent 的事件，两份测试都覆盖到 | `grep -qF "tester.finished" src/view.ts && grep -qF "tester.finished" test/why.test.ts && grep -qF "tester.finished" test/report.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-*.md`、`.collie/collie.toml`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/backlog.ts`、`src/schema/index.ts`、`src/runner/`；改任何判定
- 改变没有测试 agent 的运行的 `why` / `report` 输出哪怕一个字节
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b20 v046-b17 改签：测试 agent 动过的被跟踪文件恢复原样、heartbeat 与墙钟补测试、放宽超时，把主分支修绿

优先级：84　依赖：v046-b15

v046-b17 两次运行都因模型接口中断，没有完成；它做了一半的改动随救援提交 `bbdf673` 上了主分支，其中一处是错的，**主分支的 CI 现在是红的**：
`test/tester-step.test.ts` 的 `tester writes to main workspace → escalated with tester_touched_main_tree` 失败（全量测试恰好这 1 条）。那一处错在 R1 的条目（让你 `git clean -fd`，又要未跟踪的文件留着）。
这一批接着做完，并把主分支修绿。改 R2，只动测试 agent 这一步相关的几处。

条目：
1. 先读 SPEC 16.17 与 14.30 里讲主分支 CI 的那一段，再 `git show bbdf673` 看主分支上已有的半成品。`src/run.ts` 的 `tester_touched_main_tree` 路径：去掉 `git checkout -- .` 与 `git clean -fd`，换成 16.17 的做法：
   测试 agent 动过的被跟踪文件（改了内容的、删掉的）恢复成 HEAD 的样子；未跟踪的文件一个都不动；不执行 `git clean`；`tester.md` 分两节列出「恢复了的被跟踪文件」与「留在工作区的未跟踪文件」（哪一节没有就写「无」）。
   **假测试 agent 往主工作区被跟踪的 `docs/progress.md` 加一行，又新建一个未跟踪的 `rogue.txt`：以 `tester_touched_main_tree` 上报、退出码 20；`git log -p` 里没有任何提交含它加的那一行；`rogue.txt` 还在工作区、不在任何提交里；`tester.md` 两节各列出对应的那个文件**
   **现有用例 `tester writes to main workspace → escalated with tester_touched_main_tree` 一个字都不改，重新通过**
2. 半成品里另外三处是对的，留着，核对一遍并补上测试：`limits.worktree_secs`（`src/schema/index.ts`、`templates/collie.toml`；`test/config.test.ts` 的期望对象与内联配置、`test/schema.test.ts` 的夹具已经在半成品里加了这一项，
   这几处是点名允许的改写，照常在「偏离或疑问」里列出）；测试 agent 这一步的墙钟用 `worktree_secs`；测试 agent 这一步结束之后 heartbeat 的 `phase` 改回 `worker`。本仓库的 `.collie/collie.toml` 不许动。
   **带情形的批次：假 worker 在它的场景里读 `.collie/heartbeat.json`，`phase` 是 `worker`；`worktree_secs = 0` 的配置被拒绝，报错点名 `limits.worktree_secs`；不写这一项的配置能加载，值是 1800**
3. 测试。`test/tester-step.test.ts` 新加一组 `describe('tester step: heartbeat and tracked-file safety', …)`：条目 1、2 加粗的情形（配置的两条放 `test/config.test.ts` 新加的一组 `describe('config: worktree_secs', …)` 里）；
   再加一条：测试 agent 只删掉了一个被跟踪的文件 → 那个文件被恢复，`tester.md` 列在「恢复了的被跟踪文件」里。
   `test/queue-limit.test.ts` 第 188 行与 `test/follow.test.ts` 第 121 行两处 `describe` 自带的超时 `120_000` 改成 `300_000`（只改这两个数值）。
   `test/invariants.test.ts` 加「`src/run.ts` 里有 `worktree_secs`」与「`src/run.ts` 的非注释行里没有 `'clean'`（不在主仓库里执行 `git clean`）」。
   R1 查过现有用例：`test/view.test.ts` 里断言 `phase` 的用例用的是不带情形的批次，不受影响；`test/tester-step.test.ts` 现有 9 条里只有上面点名的那一条现在是红的，别的不受影响；
   `src/run.ts` 的非注释行里现在只有半成品那一处用到 `'clean'`。已有断言除条目 2 点名处外一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`src/schema/index.ts`、`templates/collie.toml`、`test/tester-step.test.ts`、`test/config.test.ts`、`test/schema.test.ts`、`test/queue-limit.test.ts`、`test/follow.test.ts`、`test/invariants.test.ts`。
不应改动 `test/invariants.test.ts` 已有的任何断言与数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时全部测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test` | exit 0 |
| 接线那一步与配置的测试通过 | `npm test -- test/tester-step.test.ts test/config.test.ts test/schema.test.ts` | exit 0 |
| 两组新用例在 | `grep -qF "tester step: heartbeat and tracked-file safety" test/tester-step.test.ts && grep -qF "config: worktree_secs" test/config.test.ts` | exit 0 |
| 不在主仓库里执行 git clean（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "'clean'"` | exit 0 |
| 模板有新配置项，本仓库的配置没动 | `grep -qE "^worktree_secs = 1800" templates/collie.toml && ! grep -qE "worktree_secs" .collie/collie.toml` | exit 0 |
| 不变量同步 | `grep -qF "worktree_secs" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`AGENT-*.md`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/ladder.ts`、`src/backlog.ts`；改动任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件
- 在主仓库里执行 `git clean`，或用任何别的办法删除、移动测试 agent 留下的未跟踪文件；改变不带情形的批次的任何行为
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言（条目 3 的超时只改那两个数值）
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b21 没有测试 agent 的运行，why 与 report 的 JSON 里不出现测试 agent 的键（第一个带情形的批次）

优先级：85　依赖：v046-b19

这是第一个按新流程走的批次（SPEC 16.18）：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b21/`，随 task 信封一起提交；worker 只写实现，不能改那个目录。
起因：v046-b19 之后，没有测试 agent 的运行，`why --json` 与 `report --json` 多出了值为 `null` 的新键，而那一批要求的是输出不变（SPEC 14.31）。

情形：
- S1 [新] 一次运行的 journal 里没有任何 `tester.` 开头的事件：`projectWhy` 得到的那个 attempt 对象没有 `tester` 这个键，它的 `cost` 对象也没有 `tester` 这个键；整个结果 `JSON.stringify` 之后不出现 `"tester":`
- S2 [新] 一个队列里每个批次的 journal 都没有任何 `tester.` 开头的事件：`projectReport` 得到的每一行 `batchRows` 都没有 `testerCost` 这个键；整个结果 `JSON.stringify` 之后不出现 `"testerCost":`
- K1 [保持] 一次运行的 journal 里有一条 `tester.finished`（`num_turns` 21、`cost_usd` 0.29、`duration_ms` 123000）：那个 attempt 的 `tester` 是 `turns` 21、`costUsd` 0.29、`durationMs` 123000、`invocations` 1，`cost.tester` 是 0.29；`formatWhy` 的文字里有以 `tester:` 开头的一行
- K2 [保持] 队列里一个批次的 journal 有一条 `tester.finished`（`cost_usd` 0.29）：`projectReport` 那一行的 `testerCost` 是 0.29；`formatReport` 的文字里有「tester 花费」这一列
- K3 [保持] 没有任何 `tester.` 开头事件的运行与队列：`formatWhy` 的文字里没有以 `tester:` 开头的行，`formatReport` 的文字里没有「tester 花费」

接口：
- `src/view.ts` 已有的导出，签名都不变：`loadRuns(root)`、`projectWhy(runDataList, batchId, filterAttempt?)`、`formatWhy(proj)`、`projectReport(allRunData, queueEvents, queueRunId)`、`formatReport(proj, whyTexts, showQueueText, queueRemainingText)`
- 类型 `RunData` 在 `src/view.ts`，`Event` 在 `src/schema/index.ts`；journal 是 `.collie/runs/<run_id>/events.ndjson`，一行一个事件

条目：
1. 读 SPEC 16.18 的「第一个带情形的批次」一段与 14.31 里「判 PASS 之后才查出来的三处」的第 1 条。`src/view.ts`：一次运行（或一个批次）的 journal 里没有 `tester.finished` 事件时，
   `projectWhy` 的 attempt 对象不带 `tester` 键、它的 `cost` 不带 `tester` 键，`projectReport` 的行不带 `testerCost` 键（类型上改成可选；不要输出值为 `null` 或 `undefined` 的占位）。
   有 `tester.finished` 时这三处与现在相同。`formatWhy`、`formatReport` 的文字输出一个字节都不变。
2. 现有用例里断言这三处是 `null` 的两条，改成断言键不存在。这是点名允许的改写，在「偏离或疑问」里列出原断言与现断言：
   `test/why.test.ts` 的 `no tester events: output identical to run without tester (tester field null)`（`a.tester` 与 `a.cost.tester` 两行；用例名里的 `tester field null` 相应改掉）；
   `test/report.test.ts` 的 `no tester events: output byte-identical (no tester column)`（`row.testerCost` 一行）。
   R1 查过：全部测试里断言这三个键为 `null` 的只有这三行；没有用例对 `cost` 或整行做整体的 `toEqual`。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/view.ts`、`test/why.test.ts`、`test/report.test.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，在「偏离或疑问」里写明是哪一条、错在哪。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b21` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`.collie/collie.toml`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/view.ts` 之外的 `src/` 文件；改变 `formatWhy`、`formatReport` 的文字输出；改变有测试 agent 时的 JSON
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b22 批次在队列里最终被拦时的收尾：撤销救援提交的改动、拿掉本批次的验收测试

优先级：86　依赖：v046-b20

所有者 2026-11-20 裁定 D12 选甲：救援提交会随之后的推送上主分支（v046-b17 的半成品让主分支红了一天）；批次在队列里最终被拦时，R2 自动把救援提交的改动撤掉。
同一处收尾还要把本批次的验收测试从树里拿掉（接线时留下没做的）。改 R2 的队列收尾，不改任何判定。

条目：
1. 读 SPEC 16.18 的「批次在队列里最终被拦时的收尾」一段（救援提交见 11.4）。`src/run.ts`：照那一段做，写成一个函数，在队列里两处调用：以 BLOCK 结束、规则 1 重跑与中断重跑都不适用（或已用过）、即将以 `blocked` 停下之前；超过 `fix_max`、即将以 `fix_max` 停下之前。
   提交经 `r2Commit`（记 `r2.commit`）。`src/schema/index.ts`：事件类型加 `batch.cleanup`、`batch.cleanup_failed`。单批次模式 `run <批次>` 不收尾。
   **队列里一个批次：第 1 次 worker 留下未提交的改动后被判空转（于是有救援提交），自动续跑的第 2 次又被判空转：队列以 `blocked` 结束，退出码 20；`git log` 最上面是 `progress: <批次> cleanup`，**
   **救援提交改过的文件恢复成开跑前的内容（`git diff <首次 base_sha> HEAD -- <那些文件>` 为空）；救援提交仍在历史里；journal 有 `batch.cleanup`，`reverted` 里是救援提交的 sha；这个提交记了 `r2.commit` 并推送了**
   **没有救援提交、树里也没有本批次验收测试的批次被拦：不多任何提交，journal 没有 `batch.cleanup`**
2. 同一个函数的另外几种情形：
   **带情形的批次超过 `fix_max`：收尾提交把 `test/acceptance/<批次>/` 从树里删掉（`removed_acceptance` 为 true）；worker 自己的代码提交一行不动**
   **撤销有冲突（救援提交之后，同一行又被 worker 后来的提交改过）：不留下半截的撤销，`git status --porcelain` 为空，记 `batch.cleanup_failed`；树里有本批次的验收测试时照样拿掉**
   **单批次模式 `run <批次>` 以 BLOCK 结束、有救援提交：不收尾，没有 `cleanup` 提交**
3. 新文件 `test/blocked-cleanup.test.ts`，用 `Sandbox` 与 `FakeRunner`，三组：
   `describe('blocked cleanup: rescue commits are reverted', …)`（条目 1 的情形；怎样让假 worker 被判空转，照 `test/scenario-n.test.ts` 的 `idle twice → exit 20 (BLOCK)`）；
   `describe('blocked cleanup: acceptance tests are removed', …)`（条目 2 第一条；带情形的沙箱批次、`[agent.tester]` 与注入的红检查照 `test/tester-step.test.ts`）；
   `describe('blocked cleanup: when it must not act', …)`（条目 2 后两条；以及队列以 `evidence_unavailable` 停下时不收尾）。
   允许改写的旧用例只有两处，在「偏离或疑问」里列出：`test/schema.test.ts` 的 `defines the v0.1 event types plus v0.2 and v0.3 types added so far`（个数 42 改成 44，加两条 `toContain`）；
   `test/invariants.test.ts` 的 `every await push( in run.ts has push_failed or verdict within 5 lines above (v03-b01-fix)`（上限 6 改成 7，前提是新加的推送恰好一处）。
   R1 查过：队列以 `blocked` 或 `fix_max` 结束的现有用例在 `test/scenario-n.test.ts`（2 条）、`test/scenario-j.test.ts`、`test/scenario-m.test.ts`、`test/queue-limit.test.ts`、`test/r2-commits.test.ts`；
   其中假 worker 留下过未提交改动的，队列结束时会多出一个收尾提交和 `r2.commit`、`verdict.pushed`、`batch.cleanup` 三条事件。`test/r2-commits.test.ts` 比较提交 sha 集合的那一条，收尾提交以 `progress: ` 开头并记了 `r2.commit`，应当仍然相等。
   单批次模式的用例（`test/scenario-e.test.ts`、`test/scenario-i.test.ts`、`test/show.test.ts` 里有救援提交的那些）不应受影响。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。
   `test/invariants.test.ts` 另加「`src/run.ts` 里有 `batch.cleanup`」

本批次只改 `src/run.ts`、`src/schema/index.ts`、`test/blocked-cleanup.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时新测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/blocked-cleanup.test.ts` | exit 0 |
| 三组用例在 | `grep -qF "blocked cleanup: rescue commits are reverted" test/blocked-cleanup.test.ts && grep -qF "blocked cleanup: acceptance tests are removed" test/blocked-cleanup.test.ts && grep -qF "blocked cleanup: when it must not act" test/blocked-cleanup.test.ts` | exit 0 |
| 两个事件进了类型清单 | `grep -qF "batch.cleanup_failed" src/schema/index.ts && grep -qE "'batch\.cleanup'" src/schema/index.ts` | exit 0 |
| 不在主仓库里执行 git clean（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "'clean'"` | exit 0 |
| 不变量同步 | `grep -qF "batch.cleanup" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/runner/`、`src/cli.ts`；改动任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件
- 撤销 worker 自己提交的代码；改写或删除历史里的提交（不许 `reset`、`rebase`、强推）；在主仓库里执行 `git clean`，或删除、移动未跟踪的文件；在单批次模式里收尾
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b23 模型接口出错的 worker 会话算可续跑的中断：先等一段时间，自动续跑一次

优先级：87　依赖：v046-b22

（2026-11-20：本批次因模型接口出错中断，没有完成，没有代码提交。R1 之后推了规格的改动，按 11.7 不能重跑；原样改签为 v046-b26，本批次保持 blocked，见 SPEC 14.32。）

所有者 2026-11-20 裁定 D11：worker 的会话因为模型接口出错而结束，算可续跑的中断。第十六、十九两次队列都因为它只跑了一批就停，其中一次 worker 的活已经做完、只差汇报。
改运行器与 R2 的队列，不改任何判定。

条目：
1. 读 SPEC 16.18 的「模型接口出错的会话算可续跑的中断」一段（中断后自动重跑见 13.14）。`src/runner/claude.ts` 与 `src/runner/index.ts`：读结果消息里的 `terminal_reason`；`RunResult.stopReason` 的取值加 `api_error`，
   先后是 `stopped` > `turns_exhausted` > `api_error` > `error`。
   **结果消息是 `subtype: success`、`is_error: true`、`terminal_reason: api_error`：返回值的 `exitCode` 非零、`stopReason` 是 `api_error`；同样的消息、会话是被中止的：`stopped`；出错而没有 `terminal_reason` 的消息：仍是 `error`**
2. `src/run.ts`、`src/schema/index.ts`、`templates/collie.toml`：`[limits]` 加可选的 `api_retry_wait_secs`（非负整数，缺省 300，写法照 `tester_max`；模板写 `api_retry_wait_secs = 300` 带一行注释）。本仓库的 `.collie/collie.toml` 不许动。
   队列里 `api_error` 与 `idling`、`stalled`、`wallclock` 一样算中断，共用每个批次每次队列一次的自动续跑；只有 `api_error` 在续跑之前先等 `api_retry_wait_secs`，`batch.retried` 多带 `waited_secs`。
   等待经可注入的函数做：`QueueContext` 加可选的 `retryDelay(ms)`（缺省真实等待），`src/cli.ts` 只做转发。v046-b22 的收尾仍在所有自动重跑的判断之后。
   **队列里 worker 第 1 次以 `api_error` 结束、没有 report：注入的等待函数收到 300000，然后自动重跑一次，`batch.retried` 是 `cause: interrupted`、`stop_reason: api_error`、`waited_secs: 300`；重跑 PASS：队列继续，退出码 0**
   **重跑又以 `api_error` 结束：不再重跑，队列以 `blocked` 结束，退出码 20；第 1 次是 `idling` 的重跑不等，等待函数没有被调用**
3. 测试。`test/runner-claude.test.ts` 新加一组 `describe('runner: api_error stop reason', …)`（条目 1 的三种情形）；新文件 `test/api-error-retry.test.ts`，一组 `describe('queue: api_error counts as a resumable interruption', …)`（条目 2 的情形；假 worker 的返回值直接给 `stopReason: 'api_error'`）。
   允许改写的旧用例只有：`test/config.test.ts` 的 `has the limits of SPEC 3.1`（期望对象加 `api_retry_wait_secs: 300`）与内联配置 `VALID_TOML`（跟着模板加一行）；`test/schema.test.ts` 的夹具 `validConfig.limits`（加这一项）。在「偏离或疑问」里列出。
   R1 查过：`test/runner-claude.test.ts` 现有 6 处断言 `stopReason` 是 `error` 的用例，夹具都不带 `terminal_reason`，不受影响；`test/scenario-n.test.ts` 的 `worker crash → no interrupt retry` 里 worker 是抛错，结束原因是 `error`，仍然不重跑；
   全部测试里现在没有一处用到 `terminal_reason` 或 `api_error`。测试要注入等待函数而 `test/support/sandbox.ts` 传不过去时，可以给它加转发，在「偏离或疑问」里写明。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。
   `test/invariants.test.ts` 加「`src/run.ts` 里有 `api_error`」

本批次只改 `src/runner/claude.ts`、`src/runner/index.ts`、`src/run.ts`、`src/schema/index.ts`、`src/cli.ts`、`templates/collie.toml`、`test/runner-claude.test.ts`、`test/api-error-retry.test.ts`、`test/config.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`
（以及上面说的 `test/support/sandbox.ts`）。不应改动 `test/invariants.test.ts` 已有的任何断言与数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 运行器、队列、配置的测试通过 | `npm test -- test/runner-claude.test.ts test/api-error-retry.test.ts test/scenario-n.test.ts test/config.test.ts test/schema.test.ts` | exit 0 |
| 两组新用例在 | `grep -qF "runner: api_error stop reason" test/runner-claude.test.ts && grep -qF "queue: api_error counts as a resumable interruption" test/api-error-retry.test.ts` | exit 0 |
| 模板有新配置项，本仓库的配置没动 | `grep -qE "^api_retry_wait_secs = 300" templates/collie.toml && ! grep -qF "api_retry_wait_secs" .collie/collie.toml` | exit 0 |
| 运行器与队列都认得 api_error（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/runner/claude.ts \| grep -qF "api_error" && grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "api_error"` | exit 0 |
| 不变量同步 | `grep -qF "api_error" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/ladder.ts`、`src/view.ts`；改动任何一条规则的判定、`fix_max` 的计数
- 让一个批次在一次队列里被自动续跑超过一次；让测试 agent 或 reviewer 的会话也走这条续跑；在测试里真的等待
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b24 小修：reviewer 读这一次运行的信封；两处守不住的测试改实

优先级：88　依赖：v046-b20

三处小修。第一处改 R2：重跑时 worker 要是没有新的代码提交，reviewer 读到的是上一次的任务书（SPEC 14.27）。后两处是 v046-b20 留下的、守不住的测试（SPEC 14.31）。

条目：
1. 读 SPEC 16.18 的「小修」一段。`src/run.ts` 给 reviewer 准备工作目录的地方（现在只留本批次的 `task.md`）：那份 `task.md` 换成主工作区里这一次运行的信封（`.collie/batches/<批次>/task.md`），不用 `head_sha` 的树里的。目录里仍然只有 `task.md`，别的批次的目录不动。
   **同一个批次第 1 次判 FIX，第 2 次 worker 没有新的代码提交、只重写了 report：第 2 次 reviewer 的工作目录里，`task.md` 的 frontmatter `attempt` 是 2，正文有「上一轮判 FIX」一节；目录里只有 `task.md`**
2. 测试。`test/reviewer-rerun.test.ts` 新加一组 `describe('reviewer-rerun: task.md comes from the current run', …)`（条目 1 的情形；怎样记下 reviewer 工作目录里的东西，照这个文件现有的做法）。
   `test/tester-step.test.ts` 的 `tester only deletes a tracked file → that file is restored, listed in tester.md`：它删的是 `docs/progress.md`，R2 上报时本来就会重写这个文件，所以恢复被撤掉它也通过。
   改成删 `SPEC.md`，并断言恢复之后的内容与 HEAD 上的相同。这是点名允许的改写，在「偏离或疑问」里列出。
   同一个文件新加一条 `tester wallclock uses worktree_secs`：沙箱配置里 `worktree_secs = 1`、`wallclock_secs` 不动、不注入 `testerSignal`，假测试 agent 一直等到中止信号才结束 → 以 `tester_failed` 上报，退出码 20。
   假测试 agent 的场景拿不到中止信号时，可以给 `src/runner/fake.ts` 的场景上下文加上它，在「偏离或疑问」里写明。
   `test/reviewer-rerun.test.ts` 的 `reviewer-rerun: FIX then PASS` 一组的 `beforeEach` 在慢机器上两次到了 120 秒的钩子超时（SPEC 14.31、14.32）：给这一组的 `describe` 加 `{ timeout: 300_000 }`（钩子跟着用例的时限走），新加的一组同样加上。只改时限。
   R1 查过：`test/reviewer-rerun.test.ts` 现有用例断言的是目录里只有 `task.md`、`task.md` 存在、别的批次的目录没有被动，不看 `task.md` 的内容，不受影响。已有断言除点名的那一条外都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`test/reviewer-rerun.test.ts`、`test/tester-step.test.ts`（以及上面说的 `src/runner/fake.ts`）。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 两个文件的测试通过 | `npm test -- test/reviewer-rerun.test.ts test/tester-step.test.ts` | exit 0 |
| 新的一组与新的一条在 | `grep -qF "reviewer-rerun: task.md comes from the current run" test/reviewer-rerun.test.ts && grep -qF "tester wallclock uses worktree_secs" test/tester-step.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/schema/index.ts`；改任何判定
- 让 reviewer 的工作目录里出现 `task.md` 之外的信封文件（`report.md`、`verdict.md`、`tester.md`）
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b25 收尾只提交自己改的路径：不提交未跟踪文件、冲突时只用 revert --abort

优先级：89　依赖：v046-b22

v046-b22 加的收尾（批次在队列里最终被拦时撤掉救援提交、拿掉验收测试）有两处问题，操作员实测、R1 读代码确认（SPEC 14.32）：它最后 `git add -A` 提交整个工作区，会把未跟踪的文件推上 `main`；冲突时用了 `git reset HEAD` 与 `git checkout .`，那条用例也守不住。
这一批只改 `batchCleanup`，不改它在什么时候被调用。

条目：
1. 读 SPEC 16.19（16.18 的收尾一段是背景）。`src/run.ts` 的 `batchCleanup`：只提交它自己改的路径（撤销了的救援提交改过的文件，与 `test/acceptance/<批次>/` 下被删的文件），经 `r2Commit` 传这些路径；
   去掉 `git add -A` 与提交 `.`；没有撤销任何救援提交、树里也没有本批次验收测试时，不提交、不推送、不记 `batch.cleanup`。
   **队列里一个带情形的批次以 `tester_touched_main_tree` 上报，主工作区留着测试 agent 新建的未跟踪 `rogue.txt`：没有 `cleanup` 提交，没有 `batch.cleanup` 事件；`rogue.txt` 还在工作区、不在任何提交里**
   **队列里假 worker 留下未提交的改动、两次被判空转（有救援提交），工作区里另有一个未跟踪的 `note.txt`：`cleanup` 提交只含救援提交改过的文件，`note.txt` 不在任何提交里、还在工作区**
2. 同一个函数的冲突处理：只执行 `git revert --abort`，不执行 `git reset`、`git checkout .`；放弃之后被跟踪的文件仍有改动时，记 `batch.cleanup_failed`（`reason: abort_left_changes`），什么都不提交；
   放弃干净了，记 `batch.cleanup_failed`（`reason` 以 `revert_conflict` 开头），树里有本批次验收测试时照常只提交删掉那个目录。
   **内容冲突（救援提交改了 `feature.txt` 的第 1 行，之后 worker 的提交又改了同一行）：没有任何提交里出现 `<<<<<<<`；`git status --porcelain` 里没有被跟踪文件的改动；journal 有 `batch.cleanup_failed`，`reason` 以 `revert_conflict` 开头**
3. 测试。`test/blocked-cleanup.test.ts` 新加一组 `describe('blocked cleanup: only its own paths', …)`：条目 1、2 加粗的三种情形（第一种照 `test/tester-step.test.ts` 让假测试 agent 写主工作区，第二、三种照这个文件第一组让假 worker 被判空转）。
   这个文件里现有的 6 条不改，都应当照常通过（R1 查过：它们的工作区里没有未跟踪文件，收尾提交里的路径不变）。
   `test/invariants.test.ts` 加两条：「`src/run.ts` 的非注释行里没有 `'reset'`」与「`src/run.ts` 的非注释行里 `['add', '-A']` 恰好一处（救援提交那一处）」。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`test/blocked-cleanup.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言与数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时收尾的测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/blocked-cleanup.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "blocked cleanup: only its own paths" test/blocked-cleanup.test.ts` | exit 0 |
| 不再 reset（不看注释行） | `! grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "'reset'"` | exit 0 |
| `add -A` 只剩救援那一处（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -cF "['add', '-A']" \| grep -qx 1` | exit 0 |
| 不变量同步 | `grep -qF "'reset'" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `batchCleanup` 被调用的位置与条件、任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件；改动 `src/` 下 `src/run.ts` 以外的文件
- 执行 `git reset`、`git clean`、`rebase`、强推；提交未跟踪文件；改写或删除历史里的提交
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b26 （v046-b23 改签）模型接口出错的 worker 会话算可续跑的中断：先等一段时间，自动续跑一次

优先级：90　依赖：v046-b25

（v046-b23 因模型接口出错中断，没有完成，原样改签为本批次，见 SPEC 14.32、16.19。下面的条目、验收与额外禁止与 v046-b23 相同。）

所有者 2026-11-20 裁定 D11：worker 的会话因为模型接口出错而结束，算可续跑的中断。第十六、十九两次队列都因为它只跑了一批就停，其中一次 worker 的活已经做完、只差汇报。
改运行器与 R2 的队列，不改任何判定。

条目：
1. 读 SPEC 16.18 的「模型接口出错的会话算可续跑的中断」一段（中断后自动重跑见 13.14）。`src/runner/claude.ts` 与 `src/runner/index.ts`：读结果消息里的 `terminal_reason`；`RunResult.stopReason` 的取值加 `api_error`，
   先后是 `stopped` > `turns_exhausted` > `api_error` > `error`。
   **结果消息是 `subtype: success`、`is_error: true`、`terminal_reason: api_error`：返回值的 `exitCode` 非零、`stopReason` 是 `api_error`；同样的消息、会话是被中止的：`stopped`；出错而没有 `terminal_reason` 的消息：仍是 `error`**
2. `src/run.ts`、`src/schema/index.ts`、`templates/collie.toml`：`[limits]` 加可选的 `api_retry_wait_secs`（非负整数，缺省 300，写法照 `tester_max`；模板写 `api_retry_wait_secs = 300` 带一行注释）。本仓库的 `.collie/collie.toml` 不许动。
   队列里 `api_error` 与 `idling`、`stalled`、`wallclock` 一样算中断，共用每个批次每次队列一次的自动续跑；只有 `api_error` 在续跑之前先等 `api_retry_wait_secs`，`batch.retried` 多带 `waited_secs`。
   等待经可注入的函数做：`QueueContext` 加可选的 `retryDelay(ms)`（缺省真实等待），`src/cli.ts` 只做转发。v046-b22 的收尾仍在所有自动重跑的判断之后。
   **队列里 worker 第 1 次以 `api_error` 结束、没有 report：注入的等待函数收到 300000，然后自动重跑一次，`batch.retried` 是 `cause: interrupted`、`stop_reason: api_error`、`waited_secs: 300`；重跑 PASS：队列继续，退出码 0**
   **重跑又以 `api_error` 结束：不再重跑，队列以 `blocked` 结束，退出码 20；第 1 次是 `idling` 的重跑不等，等待函数没有被调用**
3. 测试。`test/runner-claude.test.ts` 新加一组 `describe('runner: api_error stop reason', …)`（条目 1 的三种情形）；新文件 `test/api-error-retry.test.ts`，一组 `describe('queue: api_error counts as a resumable interruption', …)`（条目 2 的情形；假 worker 的返回值直接给 `stopReason: 'api_error'`）。
   允许改写的旧用例只有：`test/config.test.ts` 的 `has the limits of SPEC 3.1`（期望对象加 `api_retry_wait_secs: 300`）与内联配置 `VALID_TOML`（跟着模板加一行）；`test/schema.test.ts` 的夹具 `validConfig.limits`（加这一项）。在「偏离或疑问」里列出。
   R1 查过：`test/runner-claude.test.ts` 现有 6 处断言 `stopReason` 是 `error` 的用例，夹具都不带 `terminal_reason`，不受影响；`test/scenario-n.test.ts` 的 `worker crash → no interrupt retry` 里 worker 是抛错，结束原因是 `error`，仍然不重跑；
   全部测试里现在没有一处用到 `terminal_reason` 或 `api_error`。测试要注入等待函数而 `test/support/sandbox.ts` 传不过去时，可以给它加转发，在「偏离或疑问」里写明。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。
   `test/invariants.test.ts` 加「`src/run.ts` 里有 `api_error`」

本批次只改 `src/runner/claude.ts`、`src/runner/index.ts`、`src/run.ts`、`src/schema/index.ts`、`src/cli.ts`、`templates/collie.toml`、`test/runner-claude.test.ts`、`test/api-error-retry.test.ts`、`test/config.test.ts`、`test/schema.test.ts`、`test/invariants.test.ts`
（以及上面说的 `test/support/sandbox.ts`）。不应改动 `test/invariants.test.ts` 已有的任何断言与数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 运行器、队列、配置的测试通过 | `npm test -- test/runner-claude.test.ts test/api-error-retry.test.ts test/scenario-n.test.ts test/config.test.ts test/schema.test.ts` | exit 0 |
| 两组新用例在 | `grep -qF "runner: api_error stop reason" test/runner-claude.test.ts && grep -qF "queue: api_error counts as a resumable interruption" test/api-error-retry.test.ts` | exit 0 |
| 模板有新配置项，本仓库的配置没动 | `grep -qE "^api_retry_wait_secs = 300" templates/collie.toml && ! grep -qF "api_retry_wait_secs" .collie/collie.toml` | exit 0 |
| 运行器与队列都认得 api_error（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/runner/claude.ts \| grep -qF "api_error" && grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "api_error"` | exit 0 |
| 不变量同步 | `grep -qF "api_error" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/`、`src/ladder.ts`、`src/view.ts`；改动任何一条规则的判定、`fix_max` 的计数
- 让一个批次在一次队列里被自动续跑超过一次；让测试 agent 或 reviewer 的会话也走这条续跑；在测试里真的等待
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b27 开跑前检查：运行器退出码非零算不过，写出结束原因与用时

优先级：91　依赖：v046-b20

第二十二次队列开跑前，模型接口坏着：`preflight --smoke` 每次要 4 分钟，`runner` 一项写的是 `exitCode=1`，可这一项仍记 `ok`，整条命令退出码 0（SPEC 14.33）。
操作员是自己量用时、读那一行文字才拦下来的；`collie follow` 靠这条命令判断能不能开跑。改 `preflight` 与 `smoke` 两条命令对运行器结果的判断，不改队列。

条目：
1. 读 SPEC 14.33 的「开跑前检查的修补」一段（这条命令的来历在 14.1）。`src/preflight.ts` 的 `runner` 一项：运行器返回的退出码非零 → `ok` 为 false，`detail` 是 `exitCode=<N>`，返回值带 `stopReason` 时再加 ` stopReason=<原因>`；
   通过与不过的 `detail` 末尾都加 ` secs=<用时秒数，取整>`。用时经可注入的时钟算（缺省用真实时钟），测试里不许真的等。运行器抛错时照旧不过，`detail` 是错误信息。
   **假运行器返回 `exitCode: 1`、`stopReason: 'error'`：`preflight --smoke` 输出里有一行以 `FAIL runner: exitCode=1 stopReason=error` 开头，末行是 `preflight: failed (runner)`，命令的退出码非零；`--json` 里这一项的 `ok` 是 false**
   **假运行器返回 `exitCode: 0`：这一行以 `ok   runner: exitCode=0` 开头、带 `secs=`，命令的退出码是 0**
2. `src/cli.ts` 的 `collie smoke`：运行器返回的退出码非零 → 标准错误写 `smoke failed: exitCode=<N>`（有 `stopReason` 时带上），退出码 1，不再去查 CI，标准输出里没有 `smoke ok`。
   **假运行器返回 `exitCode: 1`：`collie smoke` 的退出码是 1，输出里有 `smoke failed: exitCode=1`、没有 `smoke ok`，CI 一次都没有被查询**
3. 测试。`test/preflight.test.ts` 新加一组 `describe('preflight: runner check judges the exit code', …)`（条目 1 的情形；`secs=` 用注入的时钟让它是一个确定的数）；`test/cli.test.ts` 新加一条 `smoke exits 1 when the runner returns a non-zero exit code`（条目 2 的情形）。
   R1 查过现有用例：`test/preflight.test.ts` 的 `--smoke adds runner and ci_query checks` 用的是 `exitCode: 0`，断言 `ok   runner`，仍然成立；`--smoke runner failure shows FAIL runner` 是运行器抛错，仍然成立；
   `test/cli.test.ts` 的 `smoke succeeds with a fake runner that returns a RunResult` 是 `exitCode: 0`，断言含 `smoke ok` 与 `exitCode=0`，仍然成立；`test/scenario-m.test.ts` 两条 `smoke exits 1 …` 的运行器都是成功的，不受影响；
   `test/follow.test.ts` 用假的子进程代替 `preflight`，不受影响。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/preflight.ts`、`src/cli.ts`、`test/preflight.test.ts`、`test/cli.test.ts`。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 两条命令与用到它们的测试通过 | `npm test -- test/preflight.test.ts test/cli.test.ts test/scenario-m.test.ts test/follow.test.ts` | exit 0 |
| 新的一组与新的一条在 | `grep -qF "preflight: runner check judges the exit code" test/preflight.test.ts && grep -qF "smoke exits 1 when the runner returns a non-zero exit code" test/cli.test.ts` | exit 0 |
| 两条命令都有了不过的说法（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/cli.ts \| grep -qF "smoke failed" && grep -vE "^\s*(//\|\*\|/\*)" src/preflight.ts \| grep -qF "stopReason"` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `src/run.ts`、`src/follow.ts`、`src/runner/`、`src/schema/index.ts`；改动 `preflight` 别的检查项、不带 `--smoke` 时的行为、队列开头那次检查
- 给用时加阈值或新的配置项（这一批只把用时写出来）；在 `detail` 或输出里写出模型的回复全文、token 或文件的绝对路径
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；测试里真的等待；新增依赖

## v046-b28 测试改实：reviewer 信封、收尾的未跟踪文件与内容冲突三处造出真正的情形

优先级：92　依赖：v046-b25

v046-b24、b25 加的三处测试没有造出它们名字里说的情形，把修复撤掉照样全过（SPEC 14.34，操作员撤一次查出来的）。这一批只改测试，不改 `src/`。

条目：
1. 读 SPEC 14.34「判 PASS 之后才查出的测试缺口」与 16.20。`test/reviewer-rerun.test.ts` 的 `describe('reviewer-rerun: task.md comes from the current run', …)`：第 2 次 worker 改成**不提交任何代码**，只重写 `.collie/batches/<批次>/report.md` 并以 `report(collie): <批次>` 提交、推送，`head_sha` 仍写第 1 次的代码提交。
   这一组现有的 4 条断言不改，都应当照常通过。
   **把 `src/run.ts` 里「reviewer 的 `task.md` 用主工作区这一次的信封」那几行撤掉：这一组的 `attempt 2 reviewer sees task.md with attempt: 2 frontmatter` 必须失败**
2. `test/blocked-cleanup.test.ts` 的 `describe('blocked cleanup: only its own paths', …)` 里两条：
   `idle workers with note.txt → cleanup only commits rescue paths; note.txt stays`：去掉把 `note.txt` 放进 `.gitignore` 的做法，改成在救援之后、收尾之前的一个场景里（最后一个 reviewer 场景）往主工作区写一个真正未跟踪的 `note.txt`；
   `content conflict → revert_conflict; no merge markers; workspace clean`：改成真正的内容冲突，沙箱基准里先有 `feature.txt`（两行），救援提交改第 1 行，之后 worker 的提交又改同一行，`fix_max = 1`。
   两条用例名与现有断言不变，可以加断言。这两处是点名允许的改写，在「偏离或疑问」里列出改了什么。
   **把 `batchCleanup` 改回提交前 `git add -A`：`note.txt` 那条必须失败；把冲突处理里 `git revert --abort` 之后补上 `git checkout -- .` 与提交：`content conflict` 那条仍要守住「没有任何提交里出现 `<<<<<<<`」**
3. 不改 `src/`；不改 `test/invariants.test.ts`。R1 查过：这三条用例之外的现有用例不受影响。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `test/reviewer-rerun.test.ts`、`test/blocked-cleanup.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 两个文件的测试通过 | `npm test -- test/reviewer-rerun.test.ts test/blocked-cleanup.test.ts` | exit 0 |
| 不再用 .gitignore 绕开未跟踪文件 | `! grep -qE "gitignore.*note\.txt\|note\.txt.*gitignore" test/blocked-cleanup.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/`、`.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 用 `.gitignore`、改配置或跳过步骤的办法绕开要造的情形
- 为了让测试过而删除或跳过任何测试；删去或改松任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b29 同一个 head_sha 第二次被规则 9 降级就上报，不再自动重跑（D10）

优先级：93　依赖：v046-b26

所有者 2026-11-20 裁定 D10：同一个 `head_sha` 第二次被规则 9 降成 FIX 时，不再重跑，直接上报。现在照常重跑到 `fix_max`，v046-b08 因此白跑过两次（代码没变，CI 的结论不会变）。改 R2 的队列，不改仲裁。

条目：
1. 读 SPEC 16.20 的「v046-b29」一段（规则 9 见 12.3，超过 `fix_max` 的那条路与收尾见 16.18）。`src/run.ts` 的队列循环：批次判 FIX、降级规则是 9，而本批次此前（本机 journal 里）已有一次规则 9 降级、两次 `ci.resolved` 的 `head_sha` 相同：
   不再 `fix_retry`；记 `escalated`（`reason: rule9_same_head`、`batch_id`、`head_sha`），批次记 `blocked`，照超过 `fix_max` 那条路提交、推送、收尾，`queue.finished` 的 `reason` 是 `rule9_same_head`，退出码 20。
   `head_sha` 不同时照旧按 `fix_max` 计数重跑。以 `evidence_unavailable` 停下的判断仍在它之前。
   **队列里一个批次：第 1 次 CI 失败被规则 9 降成 FIX，自动重跑的第 2 次 worker 没有新提交、CI 仍失败：只重跑了一次，第 2 次之后队列以 `rule9_same_head` 停下，退出码 20，backlog 记 `blocked`，journal 有 `escalated`（`reason: rule9_same_head`，带 `head_sha`）**
   **同样两次规则 9，但第 2 次 worker 有新的代码提交（`head_sha` 不同）：照常第 3 次重跑（`fix_max` 是 2）**
2. `src/schema/index.ts` 不加新事件类型（复用 `escalated`）。允许改写的旧用例：`test/invariants.test.ts` 的 `every await push( …` 上限 7 改成 8，前提是新加的推送恰好一处（复用现有那条路就不用改）；在「偏离或疑问」里列出。
3. 新文件 `test/rule9-same-head.test.ts`，一组 `describe('queue: rule 9 twice on the same head_sha escalates', …)`：条目 1 的两种情形，再加一条：第 1 次规则 9 之后第 2 次 PASS → 照常放行、队列继续。
   CI 结论用注入的假 `fetch` 给（做法照 `test/scenario-l.test.ts` 的 `scenario L group c` 与 `test/verdict-ci-recheck.test.ts`）。
   R1 查过：`test/scenario-l.test.ts` 的 group c 是两个不同批次各一次规则 9（`rule9_twice`），不受影响；`test/queue-limit.test.ts`、`test/scenario-j.test.ts` 超过 `fix_max` 的用例里没有规则 9 降级，不受影响。
   `test/invariants.test.ts` 加「`src/run.ts` 里有 `rule9_same_head`」。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`test/rule9-same-head.test.ts`、`test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时新测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/rule9-same-head.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "queue: rule 9 twice on the same head_sha escalates" test/rule9-same-head.test.ts` | exit 0 |
| 队列认得这条原因（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "rule9_same_head"` | exit 0 |
| 不变量同步 | `grep -qF "rule9_same_head" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/roles/`、`src/runner/`、`src/schema/index.ts`；改动任何一条仲裁规则的判定、`rule9_twice` 的判断
- 在单批次模式里加这条判断；`head_sha` 不同时也停下
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b30 小修：rule9_same_head 只看这一次的 head_sha；api_error 续跑总带 waited_secs

优先级：94　依赖：v046-b29

v046-b29、b26 通过之后查出来的两处小问题（SPEC 14.35）。改 R2 的队列，不改仲裁。

条目：
1. 读 SPEC 16.21 的「v046-b30」一段与 14.35「查出来的两处」。`src/run.ts` 队列里 `rule9_same_head` 的判断：现在是「本批次历史上有某个 `head_sha` 被规则 9 降级过两次」，改成只看这一次——
   这一次运行的 `ci.resolved` 的 `head_sha`，等于本批次此前别的运行里被规则 9 降级那一次的 `head_sha`，才上报；`escalated` 的 `head_sha` 写这一次的。
   **一个批次在第一次队列里两次被规则 9 降级、`head_sha` 都是 A，以 `rule9_same_head` 停下。把 backlog 里它的状态格改回 pending 并提交，再跑一次队列：worker 这一次有新的代码提交（`head_sha` 是 B），CI 仍失败、被规则 9 降级 → 照常自动重跑，不上报；**
   **重跑时 worker 没有新提交、仍被规则 9 降级 → 以 `rule9_same_head` 停下，`escalated` 的 `head_sha` 是 B**
2. `src/run.ts`：`api_error` 的自动续跑，`batch.retried` 总带 `waited_secs`（`api_retry_wait_secs = 0` 时是 0）；别的中断原因仍不带这个字段。
   **沙箱配置里 `api_retry_wait_secs = 0`，worker 第 1 次以 `api_error` 结束：`batch.retried` 带 `waited_secs: 0`，然后照常重跑一次**
3. 测试。`test/rule9-same-head.test.ts` 加一条 `second queue with a new head_sha is retried, then escalates on its own repeat`（条目 1 的情形）；
   `test/api-error-retry.test.ts` 加一条 `api_error with api_retry_wait_secs = 0 still records waited_secs: 0`（条目 2 的情形）。
   R1 查过：`test/rule9-same-head.test.ts` 现有 3 条都在同一次队列里，结果不变；`test/api-error-retry.test.ts` 的 `idling first → retry does NOT wait, retryDelay never called` 断言 `idling` 的续跑不带 `waited_secs`，仍然成立。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`test/rule9-same-head.test.ts`、`test/api-error-retry.test.ts`。不应改动 `test/invariants.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时两个文件的测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/rule9-same-head.test.ts test/api-error-retry.test.ts` | exit 0 |
| 两条新用例在 | `grep -qF "second queue with a new head_sha is retried, then escalates on its own repeat" test/rule9-same-head.test.ts && grep -qF "api_error with api_retry_wait_secs = 0 still records waited_secs: 0" test/api-error-retry.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `src/` 下 `src/run.ts` 以外的文件；改动任何一条仲裁规则的判定、`fix_max` 的计数、`rule9_twice` 的判断、收尾（`batchCleanup`）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；测试里真的等待；用到机器的 git 全局配置；新增依赖

## v046-b31 CI、lint、测试配置列为受保护路径，变异清单加三项（第 16 章第 2 步）

优先级：95　依赖：v046-b29

分工改造第 2 步（SPEC 第 16 章，所有者 2026-11-17 裁定的原 D1）：`.github/`、`eslint.config.js`、`vitest.config.ts` 定义的是检查本身，worker 不能随手改（v045-b07 的 worker 改过 `eslint.config.js` 给自己的目录豁免规则）。
这一批把它们列为受保护路径。以后要改它们靠批次授权，那是下一批（v046-b32）。

条目：
1. 读 SPEC 16.21 的「v046-b31」一段。`src/evidence.ts` 的 `PROTECTED_PATHS` 加三项：`.github`、`eslint.config.js`、`vitest.config.ts`（写法照现有各项，每项一行）。
   **worker 的提交改了 `.github/workflows/ci.yml`、`eslint.config.js`、`vitest.config.ts` 当中任何一个：`spec_diff_lines` 大于 0（于是按规则 2 拦停）**
2. `scripts/mutation.ts` 的清单加三项 `protected:.github`、`protected:eslint.config.js`、`protected:vitest.config.ts`（写法照已有的 10 项），共 46 项；清单上方注释里的项数相应改掉。
3. 测试。`test/evidence.test.ts` 加一组 `it.each`，用例名 `counts %s as protected (SPEC 16.21)`，三个路径是 `.github/workflows/ci.yml`、`eslint.config.js`、`vitest.config.ts`；
   `test/mutation.test.ts` 的 `every protected path is in the mutation list`：10 改成 13（点名允许的改写，在「偏离或疑问」里列出）；
   `test/invariants.test.ts` 加一条，用例名 `src/evidence.ts has .github, eslint.config.js and vitest.config.ts in PROTECTED_PATHS (v046-b31)`。
   R1 查过：`test/mutation.test.ts` 的 `has at least 42 items` 用的是「不少于」，不用改；`test/prepare-acceptance.test.ts`、`test/redcheck.test.ts` 往自己的临时仓库里写 `vitest.config.ts`，不经过 R2 的取证，不受影响；
   没有现有测试让假 worker 的提交带上这三类文件再去取证。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/evidence.ts`、`scripts/mutation.ts`、`test/evidence.test.ts`、`test/mutation.test.ts`、`test/invariants.test.ts`。不应改动 `test/invariants.test.ts` 已有的任何断言与数值上下限。
注意：你不能改 `.github/`、`eslint.config.js`、`vitest.config.ts` 这三处本身，只是把它们的名字加进清单。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 取证与变异清单的测试通过 | `npm test -- test/evidence.test.ts test/mutation.test.ts` | exit 0 |
| 三个路径进了清单，新用例在 | `grep -qF "'.github'," src/evidence.ts && grep -qF "'eslint.config.js'," src/evidence.ts && grep -qF "'vitest.config.ts'," src/evidence.ts && grep -qF "as protected (SPEC 16.21)" test/evidence.test.ts` | exit 0 |
| 变异检查全部被发现，工作区里没有留下报告 | `out=$(npx tsx scripts/mutation.ts 2>&1) && printf '%s\n' "$out" \| tail -n 1 \| grep -qE "^mutation: caught 46 survived 0 invalid 0 timeout 0 stale 0$" && ! test -e .vitest` | exit 0 |
| 不变量同步 | `grep -qF "in PROTECTED_PATHS (v046-b31)" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`
- 改动 `src/` 下 `src/evidence.ts` 以外的文件；改动任何一条仲裁规则的判定；从 `PROTECTED_PATHS` 里去掉或改写已有的项
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b32 批次授权：条目点名的受保护路径由 worker 改，不计入受保护文件改动行数（D9）

优先级：96　依赖：v046-b31

所有者 2026-11-20 裁定 D9：CI、lint、测试配置受保护之后，要改它们由 R1 在批次里点名授权、worker 来改，R2 对点名的路径不按规则 2 拦，别的照拦。这一批让 backlog、任务书和取证认得这种授权。不改仲裁规则本身。

条目：
1. 读 SPEC 16.21 的「v046-b32」一段。`src/backlog.ts`、`src/schema/index.ts`：批次可以多一个可选小节，标签是「可改的受保护路径」加冒号（全角半角都认，写法照 `LABEL_INTERFACES`），下面是 `- <路径>` 的列表（允许空行，照「接口」一节）；
   解析结果多一个可选字段 `allowed_protected`。能点名的只有 `.github`、`.github/` 下的路径、`eslint.config.js`、`vitest.config.ts`；别的一律报错并指出是哪一项。
   `src/roles/worker.ts`：有这一节时，`task.md` 在「本批次条目」之后多一节「本批次可改的受保护路径」，逐条列出，后面一句「只做条目要求的改动，并在『偏离或疑问』里列出改了什么」。
   **批次有这一节、两行是 `- vitest.config.ts` 与 `- .github/workflows/ci.yml`：`allowed_protected` 是这两项，`task.md` 里有「本批次可改的受保护路径」一节两条；**
   **点名 `SPEC.md`、`docs/backlog.md`、`test/acceptance/x.test.ts`、`.collie/collie.toml`、`../x`、`/etc/x`、`.github/*` 当中任何一个：解析报错，错误信息里有那一项；没有这一节的批次：没有 `allowed_protected` 这个键，`task.md` 逐字节不变**
2. `src/evidence.ts`、`src/run.ts`：取证时把本批次 `allowed_protected` 里的路径排除在受保护文件改动行数之外，这部分行数另记在 `evidence.collected` 事件的 `authorized_diff_lines`（批次没有授权时不带这个字段）。别的受保护路径照计。
   **批次授权了 `vitest.config.ts`，worker 的提交只改了它和普通源码：`spec_diff_lines` 是 0，`evidence.collected` 带 `authorized_diff_lines` 且大于 0，reviewer 判 PASS 时批次通过；**
   **同一个批次 worker 还改了 `eslint.config.js`（没有授权）：`spec_diff_lines` 大于 0，按规则 2 拦停；没有授权的批次改了 `vitest.config.ts`：按规则 2 拦停，`evidence.collected` 不带 `authorized_diff_lines`**
3. 测试。`test/backlog.test.ts` 新加一组 `describe('backlog: allowed protected paths', …)`（条目 1 的解析情形）；`test/task-envelope.test.ts` 加条目 1 里任务书的两种情形；
   新文件 `test/batch-authorisation.test.ts`，一组 `describe('batch authorisation: named protected paths do not count', …)`，用 `Sandbox` 与 `FakeRunner` 跑条目 2 的三种情形（沙箱 backlog 的写法照 `test/tester-step.test.ts` 里带「情形」的那种，自己拼小节）。
   `test/invariants.test.ts` 加「`src/backlog.ts` 里有 `可改的受保护路径`」与「`src/run.ts` 里有 `authorized_diff_lines`」。
   R1 查过：`docs/backlog.md` 现有的批次都没有这一节，`test/task-envelope.test.ts` 逐条跑真实批次的那两组不受影响；`evidence.collected` 只在有授权时多一个字段，`test/exit-codes.test.ts` 的事件序列不变；
   `BatchSchema` 加的是可选字段，现有夹具不用改。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/backlog.ts`、`src/schema/index.ts`、`src/roles/worker.ts`、`src/evidence.ts`、`src/run.ts`、`test/backlog.test.ts`、`test/task-envelope.test.ts`、`test/batch-authorisation.test.ts`、`test/invariants.test.ts`。
不应改动 `test/invariants.test.ts` 已有的任何断言与数值上下限。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 没有 git 全局身份时新测试通过 | `e=$(mktemp) && GIT_CONFIG_GLOBAL=$e GIT_CONFIG_NOSYSTEM=1 npm test -- test/batch-authorisation.test.ts` | exit 0 |
| 解析、任务书、取证的测试通过 | `npm test -- test/backlog.test.ts test/task-envelope.test.ts test/evidence.test.ts test/batch-authorisation.test.ts` | exit 0 |
| 两组新用例在 | `grep -qF "backlog: allowed protected paths" test/backlog.test.ts && grep -qF "batch authorisation: named protected paths do not count" test/batch-authorisation.test.ts` | exit 0 |
| 解析与取证都认得授权（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/backlog.ts \| grep -qF "可改的受保护路径" && grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "authorized_diff_lines"` | exit 0 |
| 变异检查仍然全部被发现 | `out=$(npx tsx scripts/mutation.ts 2>&1) && printf '%s\n' "$out" \| tail -n 1 \| grep -qE "^mutation: caught 46 survived 0 invalid 0 timeout 0 stale 0$" && ! test -e .vitest` | exit 0 |
| 不变量同步 | `grep -qF "authorized_diff_lines" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`、`templates/collie.toml`、`scripts/mutation.ts`
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/acceptance.ts`、`src/redcheck.ts`、`src/roles/reviewer.ts`、`src/roles/tester.ts`、`src/runner/`；改动任何一条仲裁规则的判定；从 `PROTECTED_PATHS` 里去掉任何一项
- 让授权能点名那三类之外的路径；让授权来自 backlog 之外的任何地方（task、report、配置、环境变量）；有授权时把别的受保护路径也放过
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b33 测试时限提到 300 秒（第一个用批次授权的批次）

优先级：97　依赖：v046-b32

`vitest.config.ts` 里用例与钩子的时限现在都是 120 秒。R1 的机器比操作员的机器慢十几倍，那里有两个测试文件的 `beforeEach` 要 160 秒左右，全量测试 3 次里有 2 次因此到点（SPEC 14.35）。没有任何断言依赖这两个数。
`vitest.config.ts` 是受保护路径（v046-b31）；这一批用下面的授权小节点名它，你只许改这一个文件。

条目：
1. 读 SPEC 16.22 的第一段。`vitest.config.ts`：`testTimeout` 与 `hookTimeout` 都改成 `300_000`，那一行的注释相应改成说明现在的值与原因（慢机器上钩子要 160 秒左右；没有断言依赖这个值）。别的配置项不动。
   在「偏离或疑问」里列出你对这个文件做的每一处改动。

可改的受保护路径：
- vitest.config.ts

本批次只改 `vitest.config.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 两个时限都是 300 秒 | `grep -qE "testTimeout: 300_000" vitest.config.ts && grep -qE "hookTimeout: 300_000" vitest.config.ts` | exit 0 |

额外禁止：
- 改动授权小节点名之外的任何受保护路径（含 `.github/`、`eslint.config.js`）；改动 `vitest.config.ts` 里两个时限与那一行注释之外的任何内容
- 改动 `src/`、`test/`、`scripts/`、`templates/`、`package.json`
- 为了让验收命令通过而改注释或字面（铁律 26）
- 新增依赖

## v046-b34 授权路径的两处补全：报错信息的说法、带 .. 的写法有测试守着（带情形）

优先级：98　依赖：v046-b32

v046-b32 加了批次授权。操作员核对时查出两处（SPEC 14.36）：报错信息里把 `.github/*` 列成能点名的写法，可它正好拒绝字面上的 `.github/*`；`.github/../SPEC.md` 这类写法现在是拒绝的，但没有测试守着。
这一批按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b34/`，随 task 信封一起提交；你只写实现，不能改那个目录。

情形：
- S1 [新] 批次的授权小节点名 `SPEC.md`：`parseBacklog` 抛出 `BacklogError`，它的 `message` 里有 `only .github, paths under .github/, eslint.config.js, vitest.config.ts`，并且整条 `message` 里不出现 `.github/*`
- K1 [保持] 授权小节点名 `.github/../SPEC.md`：`parseBacklog` 抛出 `BacklogError`，`message` 里有 `.github/../SPEC.md`
- K2 [保持] 授权小节点名 `.github/workflows/../../docs/backlog.md`：`parseBacklog` 抛出 `BacklogError`
- K3 [保持] 授权小节点名 `/etc/x`、`../x`、`.github/*`、`.github/workflows/?.yml` 当中任何一个：`parseBacklog` 抛出 `BacklogError`，`message` 里有被点名的那一项
- K4 [保持] 授权小节依次点名 `.github`、`.github/workflows/ci.yml`、`eslint.config.js`、`vitest.config.ts`：不报错，那个批次的 `allowed_protected` 就是这四项、次序相同
- K5 [保持] 没有授权小节的批次：解析结果里没有 `allowed_protected` 这个键

接口：
- `src/backlog.ts` 已有的导出，签名不变：`parseBacklog(text: string, source?: string): Batch[]`、`class BacklogError extends Error`（有 `message`、`batchId`、`line`）
- 授权小节的标签是「可改的受保护路径」后面跟一个冒号、独占一行，下面每行一个 `- <路径>`（SPEC 16.21）；一份最小的 backlog 文本怎么拼，照 `test/backlog.test.ts` 里 `describe('backlog: allowed protected paths', …)` 一组用的辅助函数

条目：
1. 读 SPEC 16.21 的「v046-b32」一段与 14.36「判 PASS 之后才查出来的」第 2、3 条。`src/backlog.ts`：授权小节里点名了不许点名的路径时，报错信息末尾括号里的说法改成
   `(only .github, paths under .github/, eslint.config.js, vitest.config.ts)`。哪些路径能点名、哪些被拒绝，一概不变。
2. `src/evidence.ts` 第 103 行附近那条注释里的「受保護」改成「受保护」（只改这一个字）。
   R1 查过：`test/backlog.test.ts` 的 `rejects %s as not allowable` 一组只断言报错信息里有被点名的那一项，改说法不影响它；别的测试没有断言这句括号里的文字。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/backlog.ts`、`src/evidence.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，在「偏离或疑问」里写明是哪一条、错在哪。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b34` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/backlog.ts`、`src/evidence.ts` 之外的 `src/` 文件；改变哪些路径能被授权；改动 `src/evidence.ts` 里那一个字之外的任何内容
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；新增依赖

## v046-b35 没过的验收命令留下输出的末尾：进运行日志与重跑的任务书（带情形）

优先级：99　依赖：v046-b34

变异检查现在每次取证都跑。它没过时，R2 只在 `docs/progress.md` 里留输出的最后一行，`acceptance.failed` 事件与重跑的 task 里只有命令和退出码：哪一项没被发现，worker 要自己重跑才知道（SPEC 14.37）。
这一批让没过的验收命令把输出的末尾留下来。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b35/`；你只写实现，不能改那个目录。

情形：
- S1 [新] `renderFixSection` 拿到的 `failedAcceptance` 里有一项是 `cmd` 为 `sh noisy.sh`、`exit_code` 为 1、`output_tail` 为两行文字 `line A` 与 `line B`：返回的文字里，`sh noisy.sh` 那一行之后有一个围栏代码块，块里依次是 `line A`、`line B` 两行
- S2 [新] 沙箱的全局验收命令里多一条 `sh noisy.sh`，它依次打印 `out 1` 到 `out 30` 共 30 行后以 1 退出；假 worker 如实提交、假 reviewer 判 PASS，跑一次：journal 里 `cmd` 为 `sh noisy.sh` 的 `acceptance.failed` 事件带 `output_tail`，按行拆开恰好 20 行，第一行是 `out 11`，最后一行是 `out 30`
- S3 [新] 同样的沙箱，`noisy.sh` 改成先打印一行 500 个 `x` 再以 1 退出：`output_tail` 里那一行恰好是 300 个 `x`
- S4 [新] 同样的沙箱，测试里把环境变量 `GITHUB_TOKEN` 设成 `tok-secret-12345`（用完还原），`noisy.sh` 打印一行 `token=tok-secret-12345` 后以 1 退出：`output_tail` 恰好是一行 `token=***`
- S5 [新] 接着 S2 那一次（结论是 FIX）再跑一次，第 2 次的假 worker 把它拿到的 `task.md` 读出来：`task.md` 里有单独成行的 `out 11`，也有单独成行的 `out 30`
- K1 [保持] `renderFixSection` 拿到的 `failedAcceptance` 里那一项不带 `output_tail`：返回的文字里有一行 ``- `sh noisy.sh` → exit 1``，并且「未通过的验收命令」那一节里没有围栏代码块
- K2 [保持] S2 那一次运行里，`acceptance.failed` 事件的 `cmd`、`exit_code`、`expect` 三个字段照旧都在；结论是 FIX、规则 8，退出码 10
- K3 [保持] 全局验收命令都通过的一次运行：journal 里没有 `acceptance.failed` 事件

接口：
- `src/run.ts` 已有的导出：`renderFixSection(info: FixInfo): string` 与类型 `FixInfo`。`FixInfo.failedAcceptance` 每一项现在是 `{ cmd, exit_code }`，本批次起多一个可选的 `output_tail?: string`（多行文字，用换行分隔）；实现之前类型上还没有它
- `acceptance.failed` 事件本批次起多一个字段 `output_tail`（字符串）；读事件用 `Sandbox` 的 `events()`
- 沙箱、假 worker、假 reviewer 怎么搭，照 `test/scenario-d.test.ts`（它就是「worker 如实、验收命令没过、reviewer 判 PASS」）与 `test/support/sandbox.ts` 导出的 `Sandbox`、`workerScene`、`fooledReviewerScene`、`honestClaims`、`TEST_CMD`；
  往全局验收命令里加一条的办法：改写沙箱里 `.collie/collie.toml` 的 `commands` 一行并提交，`noisy.sh` 写在沙箱仓库根并提交；第 2 次运行里读 `task.md` 的假 worker 自己写一个场景

条目：
1. 读 SPEC 16.23 的「没过的验收命令留下输出的末尾」一段。`src/run.ts`：记 `acceptance.failed` 的地方带上 `output_tail`；从上一次运行的 journal 重建 `failedAcceptance` 的地方把它取出来；`renderFixSection` 把它渲染成那条命令下面的围栏代码块。
   取多少行、每行截到多少字符写成具名常量（20、300）；脱敏用这次运行已有的那份清单，替换成 `***`；命令没有输出时不带这个字段。
2. 不许变的：`acceptance.failed` 原有的三个字段；`docs/progress.md` 里每条命令的摘要；`why` 与 `report` 的输出；命令通过时不记事件；事件类型的个数。
   R1 查过：`test/scenario-d.test.ts` 对 `acceptance.failed` 的断言用的是 `objectContaining`，多一个字段不影响；`test/scenario-n.test.ts`、`test/why.test.ts` 里涉及这个事件的用例不受影响。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`（确有需要时加 `src/verify.ts`，在「偏离或疑问」里写明为什么）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，在「偏离或疑问」里写明是哪一条、错在哪。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b35` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/view.ts`、`src/progress.ts`、`src/schema/index.ts`、`src/roles/`、`src/runner/`；改任何一条规则的判定
- 把整段输出不截断、不脱敏地写进 journal 或 task
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b36 worker 认为验收测试写错了：汇报里声明，R2 不拉审核、不计返工、上报停下（带情形）

优先级：100　依赖：v046-b34

分工改造第 4 步（SPEC 第 16 章）：验收测试是测试 agent 写的，worker 改不了。worker 认为某条验收测试和情形对不上时，现在只能在汇报里写一句，批次照常被判验收没过、返工到上限才停。
这一批给它一条正路：在汇报的 JSON 里声明，R2 就不拉审核、不计返工，直接上报停下，等 R1 裁定。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b36/`；你只写实现，不能改那个目录。

情形：
- S1 [新] `ReportSchema` 解析一份别的字段都合法、另带 `disputed_tests` 的汇报，`disputed_tests` 是只有一项的数组，那一项的 `test` 为 `test/acceptance/v99-b01/new.test.ts: S1: x`、`why` 为 `情形要的是 A，测试断言的是 B`：解析成功，结果里这一项原样在
- S2 [新] 单批次运行（`run <批次>`），假 worker 照常提交代码与汇报，汇报的 JSON 里 `disputed_tests` 有 S1 的那一项，脚本里只给了 worker 一个场景：journal 里 `escalated` 事件的 `reason` 以 `acceptance_disputed: ` 开头并含 `S1: x`，它的 `disputed` 等于汇报里那个数组；`docs/progress.md` 里有「worker 认为验收测试有错」
- S3 [新] 汇报的 JSON 里 `disputed_tests` 是空数组，假 worker 如实、验收全过、假 reviewer 判 PASS：运行器被调用的先后是 worker、reviewer，退出码 0
- K1 [保持] 汇报的 JSON 里没有 `disputed_tests` 这个键，其余同 S3：运行器被调用的先后是 worker、reviewer，退出码 0，journal 里没有 `escalated`
- K2 [保持] `ReportSchema` 解析带 `disputed_tests` 的汇报，其中那一项的 `test` 是空串，或 `why` 是空串，或多出一个 `note` 键：三种都解析失败
- K3 [保持] S2 那一次运行：退出码 20；运行器只被调用 1 次、角色是 worker；journal 里没有 `reviewer.started`，也没有 `evidence.collected`（现在这样的汇报会被当成格式不对而上报，这几样已经如此；实现之后上报的原因变了，这几样不变）
- K4 [保持] 队列运行（`run --continue`），同 S2 的假 worker：退出码 20；`docs/backlog.md` 里这个批次的状态是 `blocked`；队列 journal 里这个批次的 `queue.batch_started` 只有 1 条；`queue.finished` 的 `reason` 是 `blocked`

接口：
- `src/schema/index.ts` 已有的导出 `ReportSchema`（zod 的严格对象，用 `safeParse`）；本批次起多一个可选字段 `disputed_tests`，实现之前带这个键的汇报会被拒绝
- 汇报是 `.collie/batches/<批次>/report.md` 末尾的围栏 JSON 块；一份合法的汇报怎么写、假 worker 怎么提交它，照 `test/support/sandbox.ts` 的 `workerScene`。它不支持多出来的键：要带 `disputed_tests` 时在测试文件里自己写一个假 worker 的场景，JSON 用不带类型标注的对象拼
- 沙箱与两种运行方式照 `test/support/sandbox.ts` 导出的 `Sandbox`（`run(runner)` 是单批次，`cli(['run', '--continue'], runner)` 是队列）、`fooledReviewerScene`、`honestClaims`、`BATCH`；运行器被调用了几次、各是什么角色，读 `FakeRunner` 的 `calls`
- `escalated` 事件本批次起在这条路上多带 `disputed`（数组）；读事件用 `Sandbox` 的 `events()`，队列 journal 的读法照 `test/queue-limit.test.ts`

条目：
1. 读 SPEC 16.23 的「worker 认为验收测试写错了」一段。`src/schema/index.ts`：`ReportSchema` 加可选的 `disputed_tests`（数组，每项是只有 `test`、`why` 两个非空字符串的严格对象）。
2. `src/run.ts`：读到有效的汇报而 `disputed_tests` 非空时，照那一段上报（不拉 reviewer、不取证；`escalated` 的 `reason` 与 `disputed`；progress 的说明文字「上报：worker 认为验收测试有错 — …」；`--continue` 下记 `blocked`；裁定提交经 `r2Commit` 并按 12.1 推送；BLOCK、退出码 20）。
   做法照现有的 `escalate` 与 `testerEscalate`；能合成一个带说明文字参数的函数就合，不要再抄一份。队列的循环不用改：它走现有 BLOCK 那一支，停下之前照常收尾。
   `test/invariants.test.ts` 的 `every await push( in run.ts has push_failed or verdict within 5 lines above (v03-b01-fix)`：你新加了一处推送时上限 8 改成 9（点名允许的改写）；复用现有函数、没有新加推送就不改。在「偏离或疑问」里写明是哪一种。
3. 不许变的：没有这个字段或它是空数组时的全部行为；`escalated` 在别的上报路径上的字段；事件类型的个数（复用 `escalated`，不加新类型）。`test/support/` 不许改。
   R1 查过：`test/envelope.test.ts`、`test/worker.test.ts` 与 `test/support/sandbox.ts` 里的汇报都不带这个字段，加一个可选字段不影响它们。已有断言除上面点名的那一处外都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/schema/index.ts`、`src/run.ts`、`test/invariants.test.ts`（仅条目 2 点名的那一处）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，在「偏离或疑问」里写明是哪一条、错在哪（这一批还没生效，你不要在自己的汇报里用 `disputed_tests`）。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b36` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/acceptance.ts`、`src/roles/`、`src/runner/`、`src/view.ts`、`test/support/`；改任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件、收尾
- 在这条路上拉起 reviewer 或自动重跑；让 worker 的声明改动、删除或跳过任何验收测试
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b37 输出末尾按两个输出流各取，变异检查没过时看得到是哪一项（带情形）

优先级：101　依赖：v046-b35

（2026-11-23：worker 用 `disputed_tests` 指出 S4 那条验收测试写错了，R1 核对后认定 worker 对。代码采纳、留在主分支上，本批次保持 blocked；补测试的是 v046-b39，见 SPEC 14.39、16.26。）

v046-b35 让没过的验收命令把输出的最后 20 行留在 `acceptance.failed` 事件与重跑的 task 里。它是为变异检查做的，可真的变异检查没过时用不上：
`scripts/mutation.ts` 把 46 项的进度写标准错误，把没被发现的各项与结论行写标准输出；现在的取法是「标准输出在前、标准错误在后、合起来取最后 20 行」，留下的全是进度（SPEC 14.38）。
这一批把取法改成两个输出流各取末尾。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b37/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱的全局验收命令里多一条 `sh split.sh`，它向标准输出打印一行 `result: 1 survived`，再向标准错误依次打印 `progress 1` 到 `progress 30`，以 1 退出；假 worker 如实提交、假 reviewer 判 PASS，跑一次：`cmd` 为 `sh split.sh` 的 `acceptance.failed` 事件的 `output_tail` 按行拆开，第一行是 `result: 1 survived`，第二行是 `--- stderr ---`
- S2 [新] 同样的沙箱，`split.sh` 改成向标准输出依次打印 `o1` 到 `o25`、向标准错误依次打印 `e1` 到 `e25`，以 1 退出：`output_tail` 恰好 41 行，第一行是 `o6`，第 21 行是 `--- stderr ---`，第 22 行是 `e6`
- S3 [新] 同样的沙箱，`split.sh` 只向标准错误依次打印 `e1`、`e2`、`e3`，以 1 退出：`output_tail` 恰好 4 行，第一行是 `--- stderr ---`，第二行是 `e1`
- S4 [新] `renderFixSection` 拿到的 `failedAcceptance` 里那一项的 `output_tail` 是三行：`before`、恰好三个反引号的一行、`after`：返回的文字里，这条命令下面的代码块以恰好四个反引号的一行开头、以恰好四个反引号的一行结尾，这两行之间依次是 `before`、三个反引号、`after`
- K1 [保持] 同样的沙箱，`split.sh` 只向标准输出依次打印 `out 1` 到 `out 30`，以 1 退出：`output_tail` 恰好 20 行，第一行是 `out 11`，最后一行是 `out 30`，其中没有 `--- stderr ---` 这一行
- K2 [保持] S1 那一次运行：`output_tail` 里有单独成行的 `progress 30`，没有单独成行的 `progress 10`；这条 `acceptance.failed` 事件的 `cmd`、`exit_code`、`expect` 三个字段都在
- K3 [保持] 同样的沙箱，测试里把环境变量 `GITHUB_TOKEN` 设成 `tok-secret-12345`（用完还原），`split.sh` 向标准错误打印一行 `token=tok-secret-12345` 后以 1 退出：`output_tail` 里有 `token=***`，没有 `tok-secret-12345`
- K4 [保持] `renderFixSection` 拿到的那一项的 `output_tail` 是两行 `line A`、`line B`：代码块以恰好三个反引号的一行开头、以恰好三个反引号的一行结尾，这两行之间依次是 `line A`、`line B`
- K5 [保持] 同样的沙箱，`split.sh` 什么都不打印、以 1 退出：`cmd` 为 `sh split.sh` 的 `acceptance.failed` 事件没有 `output_tail` 这个键

接口：
- `src/run.ts` 已有的导出，签名都不变：`renderFixSection(info: FixInfo): string`、类型 `FixInfo`（`failedAcceptance` 每一项是 `{ cmd, exit_code, output_tail? }`）
- `acceptance.failed` 事件的 `output_tail` 是一个多行字符串，用换行分隔；读事件用 `Sandbox` 的 `events()`
- 沙箱怎么搭、怎样往全局验收命令里加一条、假 worker 与假 reviewer 怎么写，照上一批的验收测试 `test/acceptance/v046-b35/new.test.ts` 与 `keep.test.ts`（那里的脚本叫 `noisy.sh`）；脚本里往标准错误打印用 `>&2`

条目：
1. 读 SPEC 16.25 的「`output_tail` 的取法」一段与 14.38「判 PASS 之后查出来的」第 1、3 条。`src/run.ts` 的 `buildOutputTail`：标准输出与标准错误分开取（各去掉末尾空行、各取最后 `OUTPUT_TAIL_MAX_LINES` 行、每行照旧截断、各自脱敏），
   标准错误有内容时在两段之间加一行 `--- stderr ---`；两边都没有内容时照旧返回 `undefined`。
   `renderFixSection`：围栏用的反引号个数，比内容里行首最长的一串反引号多一个，最少三个。
2. 不许变的：只往标准输出打印的命令，`output_tail` 与现在逐字节相同；`acceptance.failed` 的其余字段；`docs/progress.md` 的摘要；`why` 与 `report` 的输出。
   `test/acceptance/v046-b35/` 下的测试（上一批的验收测试，现在是回归测试）必须照常通过，你不能改它们。R1 查过：它们的脚本都只往标准输出打印，新取法不影响它们。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次与上一批的验收测试通过 | `npm test -- test/acceptance/v046-b37 test/acceptance/v046-b35` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/run.ts` 之外的 `src/` 文件；改动 `scripts/mutation.ts`（不靠改变异脚本的输出来解决）；改任何一条规则的判定
- 把整段输出不截断、不脱敏地写进 journal 或 task
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b38 三处上报合成一个函数，推送由 9 处变成 7 处（只重构）

优先级：102　依赖：v046-b36, v046-b39

`src/run.ts` 里有三条上报路径：没有有效汇报（`escalate`）、验收测试没有准备好（`testerEscalate`）、worker 认为验收测试有错（v046-b36 加的那一段）。三处各有一份几乎相同的代码：
取提交清单与推送状态、写 progress、`--continue` 下改状态格、提交、推送。v046-b36 的条目要求合并，没有做到（SPEC 14.38）。这一批把它们合成一个函数。只重构，三条路径的行为一个字都不变；不带情形。

条目：
1. 读 SPEC 16.25 的「三处上报合成一个」一段。`src/run.ts`：三条上报路径**必须**共用同一个函数来做「取提交清单与推送状态、写 progress、改状态格、提交、推送、返回 BLOCK」。
   三处不同的地方作为参数传进去：`escalated` 事件的 `reason` 与附加字段（如 `disputed`）、progress 说明文字的前缀（「上报：无 report — 」「上报：验收测试没有准备好 — 」「上报：worker 认为验收测试有错 — 」）、
   随裁定提交一起提交的附加文件（如 `tester.md`）、取提交清单用的基准（「没有有效汇报」那条路径上可以没有）。
   各条路径记的事件、事件的字段与先后、progress 里的文字、提交里的文件、退出码，都与现在相同。
2. `test/invariants.test.ts` 的 `every await push( in run.ts has push_failed or verdict within 5 lines above (v03-b01-fix)`：上限 9 改成 7，上面那句注释里的清单相应改（点名允许的改写，是改严；在「偏离或疑问」里列出）。
   合并之后 `src/run.ts` 的非注释行里 `await push(` 必须恰好 7 处。
3. 不加新测试，不改别的测试。三条路径现在各有测试守着：`test/exit-codes.test.ts`、`test/scenario-e.test.ts`、`test/tester-step.test.ts`、`test/blocked-cleanup.test.ts`、`test/acceptance/v046-b36/`。它们都必须照常通过。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`test/invariants.test.ts`（仅条目 2 点名的那一处）。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 三条上报路径的测试通过 | `npm test -- test/exit-codes.test.ts test/scenario-e.test.ts test/tester-step.test.ts test/blocked-cleanup.test.ts test/acceptance/v046-b36` | exit 0 |
| 推送恰好 7 处（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -cF "await push(" \| grep -qx 7` | exit 0 |
| 不变量的上限同步成 7 | `grep -qF "toBeLessThanOrEqual(7)" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`）；改动 `.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 改动 `src/run.ts` 之外的 `src/` 文件；改变任何一条上报路径的事件、字段、文字、提交的文件或退出码；改任何一条规则的判定、队列的重跑与收尾
- 顺手做别的重构或改名
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 新增依赖

## v046-b39 给 v046-b37 已在主分支上的输出末尾取法补测试（只改测试）

优先级：103　依赖：v046-b35

v046-b37 改了 `src/run.ts` 里的 `buildOutputTail` 与 `renderFixSection`：两个输出流各取最后 20 行，标准错误有内容时中间加一行 `--- stderr ---`；代码块的围栏比内容里行首最长的一串反引号多一个。
实现是对的，已在主分支上，但它的验收测试有一条写错了，随收尾拿掉了（SPEC 14.39）。现在这段代码没有测试守着。这一批只写测试，不改 `src/`。

条目：
1. 读 SPEC 16.25 的「`output_tail` 的取法」一段与 14.39。新文件 `test/output-tail.test.ts`，一组 `describe('output_tail: per-stream tail and fence width (SPEC 16.25)', …)`，把下面九种情形各写成至少一条用例（用例名以编号开头），每个期望都要有断言：
   - S1：沙箱的全局验收命令里多一条 `sh split.sh`，向标准输出打印 `result: 1 survived`，再向标准错误打印 `progress 1` 到 `progress 30`，以 1 退出；假 worker 如实、假 reviewer 判 PASS：`cmd` 为 `sh split.sh` 的 `acceptance.failed` 的 `output_tail` 第一行是 `result: 1 survived`，第二行是 `--- stderr ---`
   - S2：`split.sh` 向标准输出打印 `o1` 到 `o25`、向标准错误打印 `e1` 到 `e25`：`output_tail` 恰好 41 行，第 1 行 `o6`，第 21 行 `--- stderr ---`，第 22 行 `e6`
   - S3：只向标准错误打印 `e1`、`e2`、`e3`：`output_tail` 恰好 4 行，第 1 行 `--- stderr ---`，第 2 行 `e1`
   - S4：`renderFixSection` 拿到的那一项的 `output_tail` 是 `before`、一行恰好三个反引号、`after`：那条命令下面的代码块以恰好四个反引号的一行开头，**收尾找与开头那一行完全相同的下一行**，它也是恰好四个反引号；两行之间依次是 `before`、三个反引号、`after`
   - K1：只向标准输出打印 `out 1` 到 `out 30`：恰好 20 行，第 1 行 `out 11`，最后一行 `out 30`，没有 `--- stderr ---`
   - K2：S1 那一次：`output_tail` 里有单独成行的 `progress 30`、没有单独成行的 `progress 10`；这条事件的 `cmd`、`exit_code`、`expect` 都在
   - K3：环境变量 `GITHUB_TOKEN` 设成 `tok-secret-12345`（用完还原），`split.sh` 向标准错误打印 `token=tok-secret-12345`：`output_tail` 里有 `token=***`，没有 `tok-secret-12345`
   - K4：`output_tail` 是 `line A`、`line B` 两行：代码块以恰好三个反引号的一行开头、以同样的一行结尾，中间依次是 `line A`、`line B`
   - K5：`split.sh` 什么都不打印、以 1 退出：那条 `acceptance.failed` 事件没有 `output_tail` 这个键
2. 沙箱、往全局验收命令里加一条、假 worker 与假 reviewer 的搭法，照 `test/acceptance/v046-b35/new.test.ts`（那里的脚本叫 `noisy.sh`，往标准错误打印用 `>&2`）。被拿掉的那份 v046-b37 验收测试在提交 `b86382a` 里，可以 `git show b86382a:test/acceptance/v046-b37/new.test.ts` 参考，**但它的 S4 找法是错的，不要照抄**。
   把 `src/run.ts` 里下面四处各撤一次（只在你自己的工作区里试，不提交），各自都必须有这个文件里的用例失败；在汇报的「测试结果」里逐条写明撤了哪里、哪几条红：
   两个输出流分开取（改回合起来取）；`--- stderr ---` 那一行；标准错误那一段的 20 行上限；围栏按内容加长（改回永远三个）。
3. 不改别的测试。`test/acceptance/` 下现有的测试必须照常通过。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只新建 `test/output-tail.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 新测试与上一批的验收测试通过 | `npm test -- test/output-tail.test.ts test/acceptance/v046-b35` | exit 0 |
| 新的一组用例在 | `grep -qF "output_tail: per-stream tail and fence width (SPEC 16.25)" test/output-tail.test.ts` | exit 0 |

额外禁止：
- 改动 `src/`、`scripts/`、任何受保护路径（含 `test/acceptance/`）、`.github/`、`eslint.config.js`、`vitest.config.ts`、`package.json`
- 用「以三个以上反引号开头」这类会被内容匹配到的模式找收尾围栏
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b40 批次清单归档：已了结的批次挪进归档文件，解析时两处都读（带情形）

优先级：104　依赖：v046-b38

`docs/backlog.md` 已有 4400 多行、一百多个批次，九成已经通过。这一批让 R2 认得一个归档文件 `docs/backlog-archive.md`：已了结的批次可以挪进去，加载时两处都读（SPEC 16.27）。
这一批只做「认得」，不挪任何批次（那是 R1 之后的事）。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b40/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 一个目录下 `docs/backlog-archive.md` 里有一个状态为 `passed` 的批次 `v01-a01`，`docs/backlog.md` 里有一个状态为 `pending`、依赖 `v01-a01` 的批次 `v01-b01`：`loadBacklog` 返回恰好两个批次，依次是 `v01-a01`、`v01-b01`，后者的 `depends_on` 是只含 `v01-a01` 的数组
- S2 [新] 批次号 `v01-a01` 在 `docs/backlog-archive.md` 与 `docs/backlog.md` 里各有一个（两个文件单独看都合法）：`loadBacklog` 抛出 `BacklogError`，它的 `message` 里有 `v01-a01`，也有 `backlog-archive.md`
- S3 [新] `docs/backlog-archive.md` 里那个批次的状态是 `pending`，或者是 `running`（`docs/backlog.md` 单独看合法）：两种都让 `loadBacklog` 抛出 `BacklogError`，`message` 里有归档里那个批次的批次号
- S4 [新] 沙箱里 `docs/backlog-archive.md` 有一个 `passed` 的批次 `v98-a01`，`docs/backlog.md` 里 `v99-b01` 是 `pending`、依赖 `v98-a01`，两个文件都已提交；假 worker 如实提交、假 reviewer 判 PASS，队列模式跑一次（`run --continue`）：退出码 0，`docs/backlog.md` 里 `v99-b01` 的状态是 `passed`
- S5 [新] 沙箱里 `docs/backlog-archive.md` 有一个 `passed` 的批次 `v98-a01`（已提交），`docs/backlog.md` 里 `v99-b01` 是 `pending`、不依赖别的；假 worker 在它的代码提交里另外往 `docs/backlog-archive.md` 末尾加了一个空行和一行文字 `note`，假 reviewer 判 PASS，单批次跑一次：退出码 20，`evidence.collected` 事件的 `spec_diff_lines` 大于 0
- K1 [保持] 目录下没有 `docs/backlog-archive.md`，`docs/backlog.md` 里有一个批次：`loadBacklog` 返回恰好这一个批次
- K2 [保持] `docs/backlog-archive.md` 存在且合法，`docs/backlog.md` 里的批次依赖一个两个文件里都没有的批次号 `v00-x99`：`loadBacklog` 抛出 `BacklogError`，`message` 里有 `v00-x99`
- K3 [保持] S4 那一次运行之后，`docs/backlog-archive.md` 的内容与运行之前逐字节相同

接口：
- `src/backlog.ts` 已有的导出，签名不变：`loadBacklog(root: string): Batch[]`、`class BacklogError extends Error`（有 `message`、`batchId`）。归档文件是 `<root>/docs/backlog-archive.md`，格式与 `docs/backlog.md` 完全相同：自己的「队列总览」表加各批次的小节
- 一份最小的 backlog 文本怎么拼，照 `test/backlog.test.ts` 里的辅助函数；直接测 `loadBacklog` 时，目录用 `mkdtempSync` 建在系统临时目录下、`afterEach` 里删掉
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`（`run(runner)` 是单批次，`cli(['run', '--continue'], runner)` 是队列；`read`、`write`、`commitAll`、`events()`）、`workerScene`、`fooledReviewerScene`、`honestClaims`、`BATCH`（就是 `v99-b01`）。
  沙箱自带一份 `docs/backlog.md`：要让 `v99-b01` 依赖别的批次，用 `box.read` 读出来改（总览表里「依赖」那一格与小节里「依赖：」那一行要一致）再提交；要在提交里多改一个文件的假 worker 自己写一个场景，写法照 `test/acceptance/v046-b36/`

条目：
1. 读 SPEC 16.27。`src/backlog.ts`：导出常量 `BACKLOG_ARCHIVE_RELATIVE_PATH`（`docs/backlog-archive.md`）；`loadBacklog` 在归档文件存在时两处都读，归档里的批次排在前面；
   依赖在两处的并集里核对；同一个批次号两处都有时报错（信息里有批次号与归档文件名）；归档里的批次状态不是 `passed` 或 `blocked` 时报错（信息里有批次号）。
   `parseBacklog` 对单份文本的现有检查都不变（需要的话给它加一个可选参数，传「另一处已有的批次号」）。R2 改状态格的地方不动，仍只写 `docs/backlog.md`。
2. `src/evidence.ts` 的 `PROTECTED_PATHS` 加 `docs/backlog-archive.md`（写法照现有各项，每项一行）；`scripts/mutation.ts` 的清单**必须**加一项 `protected:docs/backlog-archive.md`（写法照已有的 13 项），共 47 项，清单上方注释里的项数相应改。
3. 测试。`test/evidence.test.ts` 加一条 `counts docs/backlog-archive.md as protected (SPEC 16.27)`；`test/mutation.test.ts` 的 `every protected path is in the mutation list`：13 改成 14（点名允许的改写，在「偏离或疑问」里列出）；
   `test/invariants.test.ts` 加一条，用例名 `src/evidence.ts has docs/backlog-archive.md in PROTECTED_PATHS (v046-b40)`。
   R1 查过：仓库里现在没有归档文件，所有读真实 `docs/backlog.md` 的测试结果不变；`test/backlog.test.ts` 测的是 `parseBacklog` 单份文本的行为，不受影响；`test/mutation.test.ts` 的 `has at least 42 items` 用的是「不少于」，不用改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/backlog.ts`、`src/evidence.ts`、`scripts/mutation.ts`、`test/evidence.test.ts`、`test/mutation.test.ts`、`test/invariants.test.ts`。不要新建 `docs/backlog-archive.md`。
`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b40` | exit 0 |
| 变异清单里有新的一项 | `grep -qF "protected:docs/backlog-archive.md" scripts/mutation.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`docs/backlog.md`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）；新建或改动 `docs/backlog-archive.md`
- 改动 `src/run.ts`、`src/cli.ts`、`src/view.ts`、`src/arbiter.ts`、`src/gate.ts`、`src/roles/`、`src/runner/`；让 R2 写归档文件；让批次授权能点名归档文件
- 改变没有归档文件时的任何行为；从 `PROTECTED_PATHS` 里去掉或改写已有的项
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b41 status、why、report 不再吞掉批次清单的错误（带情形）

优先级：105　依赖：v046-b40

`status`、`why`、`report` 三条命令读批次清单出错时，现在把错误吞掉、当成「没有批次」接着走：`status` 退出码 0，只是少了几行；`why` 会说批次不在 backlog 里。
批次清单分成两个文件（归档）之后更容易出这种错，而且看不出来（SPEC 14.41）。这一批让它们报错。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b41/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱里把 `docs/backlog.md` 中 `v99-b01` 的依赖改成一个不存在的批次号 `v00-x99`（总览表「依赖」一格与小节里「依赖：」那一行都改），执行 `status`：退出码 1；命令的输出里有 `v00-x99`
- S2 [新] 同样的沙箱，执行 `status --json`：退出码 1；命令的输出里有 `v00-x99`
- S3 [新] 同样的沙箱，执行 `why v99-b01`：命令的输出里有 `v00-x99`，没有 `is not in docs/backlog.md`
- S4 [新] 同样的沙箱，执行 `report`：退出码 1；命令的输出里有 `v00-x99`
- K1 [保持] 沙箱的批次清单没有动过、还没有任何运行记录，执行 `status`：退出码 0，输出里有 `no runs recorded`
- K2 [保持] 沙箱的批次清单没有动过，执行 `why v99-b99`：退出码 1，输出里有 `batch v99-b99 is not in docs/backlog.md`
- K3 [保持] S1 那个沙箱，执行 `show v99-b01`：退出码 1，输出里有 `v00-x99`
- K4 [保持] 一个目录下 `docs/backlog-archive.md` 里有两个批次，状态依次是 `blocked`、`passed`，`docs/backlog.md` 里有一个 `pending` 的批次：`loadBacklog` 不报错，返回恰好三个批次，前两个的 `status` 依次是 `blocked`、`passed`

接口：
- 命令经 `test/support/sandbox.ts` 的 `Sandbox` 执行：`await box.cli(['status'], undefined)` 返回退出码；标准输出与标准错误都进 `box.output`（字符串数组，`join('')` 之后看），所以「命令的输出」指两者合起来
- 沙箱自带的 `docs/backlog.md` 只有 `v99-b01` 一个批次，依赖写的是「无」（总览表里是 `—`）：用 `box.read` 读出来，把这两处改成 `v00-x99`，再 `box.write` 写回，不必提交
- K4 直接测 `src/backlog.ts` 的 `loadBacklog(root)`：目录用 `mkdtempSync` 建在系统临时目录下、`afterEach` 里删掉；两个文件怎么拼，照 `test/acceptance/v046-b40/new.test.ts`

条目：
1. 读 SPEC 16.28 的第一段与 14.41「判 PASS 之后查出来的」第 1 条。`src/cli.ts` 的 `status`、`why`、`report`：一开头就读批次清单。`docs/backlog.md` 存在而加载失败时，把错误信息写到标准错误（一行，以 `collie: ` 开头，与 `show` 报错的写法相同），
   返回退出码 1，别的什么都不输出（`--json` 时也一样）。`docs/backlog.md` 不存在时照现在的做法，当成没有批次。三条命令**必须**共用同一个读法（一个函数），不要各写一份 `try`。
2. `scripts/mutation.ts` 里 `Protected paths (11)` 那句注释的项数改成 14（只改这个数）。
   不许变的：批次清单合法时这三条命令的输出与退出码；`show`、`run`、`timeline`、`preflight` 的行为。
   R1 没有查到在「批次清单存在却解析不了」的目录里跑这三条命令的现有用例；在没有 `docs/backlog.md` 的临时目录里跑它们的用例走「文件不存在」那一支，不应受影响。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/cli.ts`、`scripts/mutation.ts`（仅条目 2 那一处）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b41` | exit 0 |
| 变异脚本注释里的项数对了 | `grep -qF "Protected paths (14)" scripts/mutation.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`docs/backlog.md`、`docs/backlog-archive.md`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/cli.ts` 之外的 `src/` 文件；改动 `scripts/mutation.ts` 里那个数之外的任何内容；改变批次清单合法时任何命令的输出
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26；条目 2 点名的那一处除外）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b42 preflight --smoke 的用时上限：调一次模型超过 60 秒算不过（带情形）

优先级：106　依赖：v046-b27

`preflight --smoke` 会调一次模型来确认接口能用（v046-b27 起，退出码非零算不过，并写出用了几秒）。接口有时不报错、只是极慢：第二十七次队列开跑前有一次用了 95 秒才返回成功，照现在的代码算通过（SPEC 14.38）。
操作员一直是手工按「60 秒以内」判断的；`collie follow` 以后靠这条命令的退出码自己判断，所以把这个上限做进去（SPEC 16.28）。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b42/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 假运行器返回 `exitCode: 0`，注入的时钟让 `runner` 这一项用了 61 秒，沙箱配置里没有 `smoke_max_secs`，执行 `preflight --smoke --runner fake`：退出码不是 0；输出里有一行以 `FAIL runner: exitCode=0 secs=61` 开头；输出的最后一行是 `preflight: failed (runner)`
- S2 [新] 同 S1，但沙箱的 `.collie/collie.toml` 在 `[limits]` 一节里多了一行 `smoke_max_secs = 120`（已提交）：退出码是 0；输出里有一行以 `ok   runner: exitCode=0 secs=61` 开头
- S3 [新] 同 S1，命令再加 `--json`，把输出按 JSON 解析：`checks` 里 `name` 为 `runner` 的那一项的 `ok` 是 false，顶层的 `ok` 是 false
- K1 [保持] 假运行器返回 `exitCode: 0`，注入的时钟让这一项用了恰好 60 秒，沙箱配置里没有 `smoke_max_secs`：退出码是 0；输出里有一行以 `ok   runner: exitCode=0 secs=60` 开头
- K2 [保持] 假运行器返回 `exitCode: 1`，这一项用了 3 秒：输出里有一行以 `FAIL runner: exitCode=1` 开头，输出的最后一行是 `preflight: failed (runner)`
- K3 [保持] 不带 `--smoke` 执行 `preflight`：退出码是 0；输出里没有以 `ok   runner` 或 `FAIL runner` 开头的行

接口：
- `test/support/sandbox.ts` 的 `Sandbox`：`await box.cli(argv, runner, extra)`，第三个参数可以传 `{ preflightNow: () => number }`（毫秒）。`runner` 一项的用时是它在这一项前后两次返回值的差，四舍五入到秒；搭法照 `test/preflight.test.ts` 里 `describe('preflight: runner check judges the exit code', …)` 一组
- 假运行器：`new FakeRunner([{ expectRole: 'worker', result: { exitCode: 0 } }])`（来自 `src/runner/fake.ts`）
- 往沙箱配置里加一项：`box.read('.collie/collie.toml')`，在 `[limits]` 那一行后面插入一行，`box.write` 写回并 `box.commitAll`（开跑前检查要求工作区干净）。实现之前这个键不被认得，配置读不出来，所以 S2 现在是红的
- `--json` 的输出是 `{ "ok": boolean, "checks": [{ "name", "ok", "detail" }] }`；输出末尾有一个换行，「最后一行」指去掉它之后的最后一行

条目：
1. 读 SPEC 16.28 的第二段（来历在 14.33）。`src/schema/index.ts`：`[limits]` 加可选的 `smoke_max_secs`（整数，必须大于 0，缺省 60；写法照 `api_retry_wait_secs`）。
   `src/preflight.ts` 的 `runner` 一项：运行器的退出码是 0，而用时（就是 `secs=` 那个数）大于 `smoke_max_secs` 时，这一项不过，`detail` 是 `exitCode=0 secs=<N> exceeds smoke_max_secs=<M>`；不大于时与现在相同。退出码非零、运行器抛错两种情况不变。
2. `templates/collie.toml` 的 `[limits]` 里加一行**注释掉的**说明：`# smoke_max_secs = 60   # 可选；preflight --smoke 调一次模型超过这么多秒就算不过（SPEC 16.28）`。
   **不要加成真的键**：验收测试会往沙箱配置里自己加这一项，模板里已有同名的键就重复了。本仓库的 `.collie/collie.toml` 不许动。`collie smoke` 命令不改。
3. 点名允许改写的旧用例（因为解析结果里多了一个带缺省值的字段），在「偏离或疑问」里列出：`test/config.test.ts` 的 `has the limits of SPEC 3.1`（期望对象加 `smoke_max_secs: 60`）；`test/schema.test.ts` 的夹具 `validConfig.limits`（加这一项，只在它因此失败时才加）。
   R1 查过：`test/preflight.test.ts` 现有用例里注入的用时都在 60 秒以内；`test/follow.test.ts` 用假的子进程代替 `preflight`，不受影响。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/schema/index.ts`、`src/preflight.ts`、`templates/collie.toml`、`test/config.test.ts`、`test/schema.test.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b42` | exit 0 |
| 模板里只有注释掉的说明，本仓库的配置没动 | `grep -qE "^# smoke_max_secs = 60" templates/collie.toml && ! grep -qE "^smoke_max_secs" templates/collie.toml && ! grep -qF "smoke_max_secs" .collie/collie.toml` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/cli.ts`、`src/follow.ts`、`src/run.ts`、`src/runner/`；改动 `preflight` 别的检查项、`collie smoke`、队列开头那次检查
- 把模板里那一行加成真的键；在 `detail` 或输出里写出模型的回复、token 或文件的绝对路径
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；测试里真的等待；新增依赖

## v046-b43 先取证再审核：取证没过就不拉起 reviewer（需求审查第 1 批，带情形）

优先级：107　依赖：v046-b38

分工改造第 5 步「需求审查」的第 1 批（SPEC 16.24，所有者 2026-11-24 同意）。现在的顺序是 worker → reviewer → R2 取证：取证没过（验收命令失败、CI 红、动了受保护文件）的那些运行，reviewer 也照样跑了一遍，结论反正会被仲裁改掉。
这一批把取证挪到 reviewer 之前，取证没过就不拉起 reviewer。仲裁规则本身不改。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b43/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱的全局验收命令里多一条 `sh fail.sh`（什么都不打印、以 1 退出）；假 worker 如实提交并推送；假运行器的脚本里有 worker、reviewer（判 PASS）两个场景；单批次跑一次：假运行器只被调用了 1 次，角色是 worker；journal 里有 `reviewer.skipped` 事件，它的 `rule` 是 8；journal 里没有 `reviewer.started`
- S2 [新] S1 那一次运行：`verdict.downgraded` 事件的 `assumed` 是 true
- S3 [新] 沙箱没有 `fail.sh`；假 worker 的代码提交另外改了 `SPEC.md`；脚本里有 worker、reviewer（判 PASS）两个场景；单批次跑一次：假运行器只被调用了 1 次；`reviewer.skipped` 事件的 `rule` 是 2
- S4 [新] 沙箱没有 `fail.sh`，假 worker 如实，假 reviewer 判 PASS，单批次跑一次：journal 里 `evidence.collected` 排在 `reviewer.started` 之前
- K1 [保持] S1 那一次运行：退出码 10；`verdict.downgraded` 的 `from` 是 `PASS`、`to` 是 `FIX`、`rule` 是 8；有 `cmd` 为 `sh fail.sh` 的 `acceptance.failed` 事件；`run.finished` 的 `verdict` 是 `FIX`
- K2 [保持] S3 那一次运行：退出码 20；`evidence.collected` 的 `spec_diff_lines` 大于 0；`run.finished` 的 `verdict` 是 `BLOCK`、`rule` 是 2
- K3 [保持] S4 那一次运行：退出码 0；假运行器被调用的先后是 worker、reviewer；journal 里没有 `reviewer.skipped`，也没有 `verdict.downgraded`
- K4 [保持] 沙箱没有 `fail.sh`，假 worker 如实，假 reviewer 判 FIX，单批次跑一次：退出码 10；`run.finished` 的 `rule` 是 10

接口：
- 沙箱与场景用 `test/support/sandbox.ts` 导出的 `Sandbox`（`run(runner)` 是单批次；`events()`、`eventTypes()`、`read`、`write`、`commitAll`）、`workerScene`、`fooledReviewerScene(box, 'PASS' | 'FIX')`、`honestClaims`。
  如实的假 worker：`workerScene(box, { passing: 47, failing: 0, push: true, claims: honestClaims(47) })`；让它在代码提交里另外改 `SPEC.md`：计划里加 `editSpec: true`
- 往全局验收命令里加一条的办法，照 `test/acceptance/v046-b35/new.test.ts` 里的 `addNoisyScript`（那里的脚本叫 `noisy.sh`）
- 假运行器是 `src/runner/fake.ts` 的 `FakeRunner`；它被调用了几次、各是什么角色，读它的 `calls`（每项有 `role`）。脚本里没用到的场景不算错
- 本批次起多一种事件 `reviewer.skipped`（字段 `rule`：数字，`reason`：字符串）；`verdict.downgraded` 在没有拉起 reviewer 的运行里多带 `assumed: true`

条目：
1. 读 SPEC 16.29「第 1 批（v046-b43）的做法」一段（方案在 16.24）。`src/run.ts`：读到有效的汇报、核过提交之后先取证，再假定 reviewer 判了 PASS、拿 R2 自己的证据调用现有的 `arbitrate`。
   结果不是 PASS：不拉起 reviewer，记 `reviewer.skipped`（`rule`、`reason`），其余事件、裁定、退出码、progress 与「reviewer 判了 PASS 而被仲裁改判」时相同，`verdict.downgraded` 多带 `assumed: true`；不写 `verdict.md`，不做 audit。
   结果是 PASS：拉起 reviewer，拿它真实的结论再仲裁一次，与现在相同。`src/schema/index.ts` 的事件类型加 `reviewer.skipped`。`src/arbiter.ts` 不许改。
2. 旧测试。取证没过的那些运行里 reviewer 不再被拉起，一些旧用例要跟着动。**只许做下面三类改动**，每一处都在「偏离或疑问」里列出文件、用例名、改了什么：
   (a) 一个假运行器的脚本跨了几次运行、中间排着不会再被调用的 reviewer 场景：把那些场景拿掉；
   (b) 断言这类运行里「reviewer 被调用过」或「有 `reviewer.started` / `reviewer.finished` / `reviewer.verdict` 事件」的：改成断言没有，并断言有 `reviewer.skipped`；
   (c) 钉死事件先后的：`test/exit-codes.test.ts` 的 `records the v0.1 event sequence in order` 里 `ci.resolved`、`evidence.collected` 挪到 `reviewer.started` 之前；`test/schema.test.ts` 的事件类型个数 44 改成 45。
   **别的断言一条都不许动**：这些用例里的退出码、规则号、`verdict.downgraded`、`acceptance.failed`、`claim.mismatch`、队列停下的原因，都必须原样通过。哪一条不动就过不了，停下，在「偏离或疑问」里写明。
   `test/rule9-same-head.test.ts`、`test/scenario-l.test.ts`、`test/queue-limit.test.ts` 在做完 (a) 之后必须照常通过：它们守着「没有 reviewer 的规则 9 降级照样被队列认得」与返工次数的计数。
3. `scripts/mutation.ts`：只在 `npm run test:mutation` 报 `stale` 时，把那一项的原文同步成新的代码，不删项。`test/invariants.test.ts` 加一条，用例名 `src/run.ts records reviewer.skipped (v046-b43)`。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`src/schema/index.ts`、`test/invariants.test.ts`，以及条目 2 那三类改动涉及的 `test/` 下的普通测试文件（不含 `test/acceptance/`）；`scripts/mutation.ts` 仅限条目 3 说的情形。
`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b43` | exit 0 |
| R2 认得新事件（不看注释行） | `grep -vE "^\s*(//\|\*\|/\*)" src/run.ts \| grep -qF "reviewer.skipped" && grep -qF "reviewer.skipped" src/schema/index.ts` | exit 0 |
| 不变量同步 | `grep -qF "records reviewer.skipped (v046-b43)" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `test/acceptance/`、`AGENT-*.md`、`CONSTRAINTS.md`、`ROLES.md`、`.collie/collie.toml`、`.github/`、`eslint.config.js`、`vitest.config.ts`）
- 改动 `src/arbiter.ts`、`src/gate.ts`、`src/evidence.ts`、`src/roles/`、`src/runner/`、`src/view.ts`、`src/follow.ts`；改任何一条规则的判定、`fix_max` 的计数、队列自动重跑的条件、收尾、上报路径
- reviewer 被拉起之后的任何行为（它拿到什么、R2 怎么读它的结论）：那是下一批的事
- 为了让测试过而删除或跳过任何测试；改写条目 2 三类之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b44 follow 超时之前先同步，每圈打印一行（带情形）

优先级：108　依赖：v046-b43

`collie follow` 第一次真实使用时查出来的（SPEC 14.43）：主循环每一圈最前面先看超时，过了就退出，而推送队列汇报在它后面。队列要是跑过了 `--timeout` 才结束，汇报只提交在本地，不推送也不通知。
另外它在跑的时候日志里几乎看不出在做什么。这一批修这两处，只改 `follow`。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b44/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 照 `test/follow.test.ts` 第一条用例的搭法（`docs/ops/next.md` 是「开跑」，假的子进程让开跑前检查通过、让队列正常结束并留下队列 journal），`timeoutSecs` 设为 100，注入的时钟在假的 `run --continue` 子进程返回之前往前拨 200 秒，然后调用 `follow`（不带 `once`）：返回 0；返回之后，远端 `main` 的提交历史里有一个提交说明以 `ops: report queue` 开头的提交
- S2 [新] S1 那一次调用：注入的通知函数恰好收到过 1 条含「结束」的文本
- S3 [新] `.collie/follow.json` 里的 `handledBase` 已经等于 `docs/ops/next.md` 的基准提交，`timeoutSecs` 设为 150、`intervalSecs` 设为 60，注入的 sleep 每次把时钟往前拨它被要求睡的毫秒数，调用 `follow`：输出里以 `follow: action=wait` 开头的行至少有 2 行
- K1 [保持] S3 那一次调用：返回 0；假的子进程一次都没有被调用；输出里有 `follow: timeout reached`
- K2 [保持] `docs/ops/next.md` 是「开跑」，带 `dryRun` 调用 `follow`：返回 0；输出恰好一行，以 `action: run` 开头；远端没有新的提交；`.collie/follow.json` 不存在

接口：
- `src/follow.ts` 导出的 `follow(opts)`，`opts` 可注入：`now`（毫秒）、`sleep(ms)`、`spawn`（假的子进程）、`sendNotify(text)`、`out(text)`、`pinnedParentDir`，另有 `once`、`dryRun`、`intervalSecs`、`timeoutSecs`
- 沙箱、带远端的仓库、假的子进程怎样让 `preflight` 通过并让 `run --continue` 留下一个队列 journal、怎样看远端的提交历史，都照 `test/follow.test.ts` 的第一条用例 `开跑 → starts preflight, run, report; commits (base marker); pushes on second cycle; notifies; records handledBase` 与它用的辅助函数（它们没有导出，照着写一份）
- 状态文件是 `.collie/follow.json`（`handledBase`、`notified`、`pendingReport`）；「基准已经处理过」怎么判断，读 `src/handoff.ts` 的 `decide`

条目：
1. 读 SPEC 16.30 的第一段与 14.43「操作员看出来的」第 1、2 条。`src/follow.ts` 的主循环：超时到了之后、退出之前，不是 `dryRun` 时先做一次与每圈开头相同的同步（推送本地领先的汇报提交；`pendingReport` 还在而本地不再领先时发队列结束的通知并清掉它），然后才打印 `follow: timeout reached` 并返回 0。
   同步用现有的那一段，**必须**抽成一个函数在两处调用，不要抄一份。
2. 每一圈算出动作之后打印一行 `follow: action=<动作>`（`decide` 给出的名字）。`dryRun` 的输出不变。别的输出不变。
   R1 没有查到断言 `follow` 的输出「恰好等于」某几行的现有用例；`test/follow.test.ts` 的 33 条都必须照常通过。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/follow.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b44` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/follow.ts` 之外的 `src/` 文件（含 `src/handoff.ts`、`src/notify.ts`）
- 改变超时之前的任何行为、退避与通知的次数、提交说明的写法；在超时那一次同步里起队列或跑开跑前检查
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里起真实的子进程、真的等待或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b45 why 认得被跳过的 reviewer；重跑任务书的「声称不符」不再渲染成空（带情形）

优先级：109　依赖：v046-b43

v046-b43 之后，取证没过的运行不再拉起 reviewer。`why` 对这样的运行只写 `reviewer: —`，也看不出 `PASS → FIX` 里的 PASS 是假定的（SPEC 14.43）。
另有一处以前就有的毛病：重跑的 task 里「声称不符」一节，声称与实测是对象时渲染成空的（规则 6 的测试个数正是对象），worker 拿到的提示是 ``claimed ``，actual `` ``。
这一批改这两处显示。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b45/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱的全局验收命令里多一条 `sh fail.sh`（以 1 退出），假 worker 如实提交并推送，单批次跑一次（reviewer 被跳过）：对这个批次 `formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行恰好是 `reviewer: skipped (rule 8)`，没有恰好是 `reviewer: —` 的行
- S2 [新] S1 那一次运行：`formatWhy` 的文字里以 `verdict.downgraded:` 开头的那一行含 `PASS (assumed) → FIX`
- S3 [新] 沙箱默认配置；假 worker 提交的测试里 44 条通过、3 条失败，却声称 47 条通过、0 条失败（搭法照 `test/scenario-b.test.ts`）；单批次跑一次，退出码 10；再跑一次，第 2 次的假 worker 把它拿到的 `task.md` 读出来：`task.md` 里有 `{"passed":47,"failed":0}`，也有 `"failed":3`
- K1 [保持] 沙箱默认配置，假 worker 如实，假 reviewer 判 PASS，单批次跑一次：`formatWhy` 的文字里有以 `reviewer: PASS` 开头的行，没有 `skipped`，没有 `(assumed)`；`JSON.stringify(projectWhy(…))` 里不出现 `reviewerSkipped`，也不出现 `assumed`
- K2 [保持] `renderFixSection` 拿到的 `claimMismatches` 是一项 `field` 为 `head_sha`、`claimed` 为 `abc1234`、`actual` 为 `unresolvable`（都是字符串）：返回的文字里有一行恰好是 ``- head_sha：claimed `abc1234`，actual `unresolvable` ``
- K3 [保持] S3 的第一次运行：退出码 10；journal 里 `claim.mismatch` 事件的 `rule` 是 6、`field` 是 `tests`

接口：
- `src/view.ts` 已有的导出，签名不变：`loadRuns(root)`、`projectWhy(runDataList, batchId, filterAttempt?)`、`formatWhy(proj)`；`src/run.ts` 已有的导出 `renderFixSection(info: FixInfo)` 与类型 `FixInfo`
- 沙箱与场景用 `test/support/sandbox.ts` 导出的 `Sandbox`、`workerScene`、`fooledReviewerScene`、`honestClaims`、`BATCH`；往全局验收命令里加一条、第 2 次运行里读 `task.md` 的假 worker，都照 `test/acceptance/v046-b35/new.test.ts`
- 本批次起 `projectWhy` 的 attempt 在 reviewer 被跳过时多一个键 `reviewerSkipped`（`rule`、`reason`），它的 `downgraded` 在假定时多一个键 `assumed`（true）；别的时候这两个键都不出现

条目：
1. 读 SPEC 16.30 的第二段。`src/view.ts`：一次运行的 journal 里有 `reviewer.skipped` 时，attempt 带 `reviewerSkipped`，`formatWhy` 的 reviewer 一行是 `reviewer: skipped (rule <N>)`；`verdict.downgraded` 事件带 `assumed: true` 时，`downgraded` 带 `assumed`，那一行写成 `verdict.downgraded: PASS (assumed) → <结论>, rule <N>: …`。
   没有这两样的运行，`why`、`report` 的文字与 JSON 一个字节都不变（键不出现，不要输出值为 `null` 或 `false` 的占位）。
2. `src/run.ts` 从上一次运行的 journal 重建「声称不符」的地方：`claimed`、`actual` 不是字符串时用 `JSON.stringify` 渲染成紧凑的 JSON；是字符串时与现在相同。
   R1 查过：`test/why.test.ts`、`test/report.test.ts` 里的运行都没有 `reviewer.skipped`；`test/scenario-a.test.ts`、`test/scenario-d.test.ts` 断言的是 `show` 的输出，不经过 `why`。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/view.ts`、`src/run.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b45` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/view.ts`、`src/run.ts` 之外的 `src/` 文件；改任何判定、事件与它们的字段
- 改变没有跳过 reviewer 的运行的 `why` / `report` 输出哪怕一个字节（文字与 JSON 都算）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b46 把 R2 的取证结果交给 reviewer，它输出里的证据一块改成可选（需求审查第 2a 批，带情形）

优先级：110　依赖：v046-b43

分工改造第 5 步「需求审查」的第 2a 批（SPEC 16.29、16.30）。v046-b43 之后 R2 先取证、取证过了才拉起 reviewer，可 reviewer 拿不到取证的结果，仍照手册把验收命令重跑一遍；它输出里的证据一块 R2 也从来不读。
这一批把 R2 的取证结果放进 reviewer 的提示词，并把它输出里的证据一块改成可选。仲裁、门禁、事件都不改。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b46/`；你只写实现，不能改那个目录。

情形：
- S1 [新] `buildReviewerPrompt` 的输入除了现有各项，多一项 `evidence`：`verify_results` 是一条 `cmd` 为 `npm test`、`exit_code` 0、`summary` 为 `Tests 12 passed (12)`，`remote_has_head` 是 true，`ci_conclusion` 是 `success`，`spec_diff_lines` 是 0，其余照现有形状填合法的值：返回的提示词里有一行恰好是 `## R2 的取证结果`，并且有 `Tests 12 passed (12)`
- S2 [新] `VerdictSchema` 解析一份没有 `evidence` 这个键、其余都合法的结论（`verdict` 是 `PASS`，`gaps` 是空数组）：解析成功
- S3 [新] 沙箱默认配置，假 worker 如实；假 reviewer 的最终回复里那份 JSON 没有 `evidence` 这个键、`verdict` 是 `PASS`；单批次跑一次：退出码 0；`run.finished` 的 `verdict` 是 `PASS`
- S4 [新] 沙箱默认配置，假 worker 如实，假 reviewer 判 PASS（`fooledReviewerScene`），单批次跑一次：假运行器第 2 次被调用（角色是 reviewer）时拿到的提示词里有一行恰好是 `## R2 的取证结果`，并且有 `受保护文件改动行数：0`
- K1 [保持] `buildReviewerPrompt` 的输入不带 `evidence`：照常返回提示词，其中没有 `## R2 的取证结果`
- K2 [保持] `VerdictSchema` 解析一份带 `evidence` 的结论（现有的形状）：解析成功，结果里 `evidence.spec_diff_lines` 是原来的数
- K3 [保持] S4 那一次运行：退出码 0；假运行器被调用的先后是 worker、reviewer
- K4 [保持] 沙箱默认配置，假 worker 如实；假 reviewer 的 JSON 里 `evidence.spec_diff_lines` 写成 99、`verdict` 是 `PASS`；单批次跑一次：退出码 0；`evidence.collected` 事件的 `spec_diff_lines` 是 0

接口：
- `src/roles/reviewer.ts` 已有的导出 `buildReviewerPrompt(input)` 与类型 `ReviewerInput`（现有各项：`batch_id`、`base_sha`、`head_sha`、`items`、`acceptance`、`spec_paths`；怎么填合法的值照 `test/reviewer.test.ts`）。本批次起多一项可选的 `evidence`，实现之前带这个键的输入会被拒绝
- `evidence` 的形状就是现在结论里 `evidence` 那一块：`commits_actual`、`verify_results`（每项 `cmd`、`exit_code`、`summary`）、`remote_has_head`、`ci_conclusion`、`ci_run_url`、`ci_branch_matched`、`deps_diff`、`spec_diff_lines`
- `src/schema/index.ts` 已有的导出 `VerdictSchema`（用 `safeParse`）；一份合法的结论怎么写，照 `test/support/sandbox.ts` 的 `fooledReviewerScene`。要让假 reviewer 回一份不带 `evidence` 的结论，在测试文件里自己写一个场景
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`workerScene`、`fooledReviewerScene`、`honestClaims`；假运行器 `FakeRunner` 的 `calls` 每项有 `role` 与 `prompt`

条目：
1. 读 SPEC 16.30 的第三段（方案在 16.24，分批在 16.29）。`src/schema/index.ts`：把结论里证据那一块单独成一个导出的 `EvidenceSchema`，`VerdictSchema` 的 `evidence` 改成可选；R2 自己用的证据类型（`src/evidence.ts` 的 `Evidence`）仍然是必有各字段的那个形状，不许变成可选。
   `src/roles/reviewer.ts`：`ReviewerInputSchema` 加可选的 `evidence`；有它时，提示词在「验收命令」一节之后多一节「R2 的取证结果」，写法照 SPEC 16.30 里那个代码块（每条验收命令一行，另四行各一行）。输入里没有它时，提示词与现在逐字节相同。
2. `src/run.ts`：拉起 reviewer 时把 R2 的取证结果传进去。reviewer 的结论没有 `evidence` 时照常解析、照常仲裁（仲裁本来就用 R2 自己的证据），`verdict.md` 原样落盘。仲裁、门禁、事件与它们的字段都不变。
3. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/reviewer-isolation.test.ts` 的 `accepts exactly the SPEC 4.2 allow-list of input fields`（类型清单里加 `'evidence'`）。
   R1 查过：现有的假 reviewer 回的结论都带 `evidence`，改成可选不影响它们；`test/reviewer.test.ts` 里断言提示词内容的用例，输入都不带 `evidence`，提示词不变。reviewer 仍然拿不到 worker 的汇报：`evidence` 是 R2 实测的，不含 `claims`。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/schema/index.ts`、`src/roles/reviewer.ts`、`src/run.ts`、`src/evidence.ts`（仅限类型来源跟着挪）、`test/reviewer-isolation.test.ts`（仅条目 3 点名的那一处）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b46` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-reviewer.md`：手册由 R1 之后改）；改动 `src/arbiter.ts`、`src/gate.ts`、`src/view.ts`、`src/runner/`、`src/roles/worker.ts`、`src/roles/tester.ts`
- 把 worker 的汇报、`claims` 或它们的任何一部分放进 reviewer 的输入或提示词；让 R2 读 reviewer 结论里的 `evidence`
- 改任何一条规则的判定、门禁的条件、事件与它们的字段；改提示词里别的小节
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b47 reviewer 的提示词：拿到取证结果时不再要求重跑验收命令（带情形）

优先级：111　依赖：v046-b46

v046-b46 之后 reviewer 的提示词里有了「R2 的取证结果」一节，可「验收命令」一节仍写着「逐条原样实跑」，它照样把 R2 已经跑过的命令再跑一遍（SPEC 14.44）。
这一批只改提示词里的两处说明文字。手册由 R1 之后改。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b47/`；你只写实现，不能改那个目录。

情形：
- S1 [新] `buildReviewerPrompt` 的输入带 `evidence`（各字段填合法的值）：返回的提示词里没有「逐条原样实跑」，有一行恰好是 `以下命令 R2 已经实跑过，结果在下面「R2 的取证结果」一节，不用重跑。`
- S2 [新] 同样的输入：提示词里有「JSON 块里不要写」
- S3 [新] 沙箱默认配置，假 worker 如实，假 reviewer 判 PASS，单批次跑一次：假运行器第 2 次被调用（角色是 reviewer）时拿到的提示词里没有「逐条原样实跑」
- K1 [保持] `buildReviewerPrompt` 的输入不带 `evidence`：提示词里有「逐条原样实跑」，没有「R2 已经实跑过」，没有「JSON 块里不要写」
- K2 [保持] 输入带 `evidence`，`acceptance` 里有一条 `cmd` 为 `npm test -- test/x.test.ts` 的命令：提示词里有这条命令的原文，有一行恰好是 `## 验收命令`，有一行恰好是 `## R2 的取证结果`
- K3 [保持] S3 那一次运行：退出码 0；假运行器被调用的先后是 worker、reviewer

接口：
- `src/roles/reviewer.ts` 已有的导出 `buildReviewerPrompt(input)` 与类型 `ReviewerInput`（`batch_id`、`base_sha`、`head_sha`、`items`、`acceptance`、`spec_paths`，以及可选的 `evidence`）；各项怎么填合法的值，照 `test/acceptance/v046-b46/new.test.ts`
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`workerScene`、`fooledReviewerScene`、`honestClaims`；假运行器 `FakeRunner` 的 `calls` 每项有 `role` 与 `prompt`

条目：
1. 读 SPEC 16.31 的「提示词（v046-b47）」一段。`src/roles/reviewer.ts` 的 `buildReviewerPrompt`：输入带 `evidence` 时，「验收命令」一节标题下面那两行说明换成 SPEC 16.31 代码块里的两行，「输出」一节末尾多一行 ``JSON 块里不要写 `evidence`：证据以 R2 的取证结果为准。``
   命令清单与别的小节不变。输入不带 `evidence` 时，提示词与现在逐字节相同。
2. 不改别的文件。R1 查过：没有现有测试（含各批次的验收测试）断言「逐条原样实跑」这几个字；`test/acceptance/v046-b46/` 断言的是「R2 的取证结果」一节，不受影响。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/roles/reviewer.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b47` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-reviewer.md`）；改动 `src/roles/reviewer.ts` 之外的 `src/` 文件
- 把 worker 的汇报、`claims` 或它们的任何一部分放进提示词；改提示词里别的小节或命令清单的写法
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b48 reviewer 的结论多一栏 test_gaps：通过但有测试缺口时队列停下（需求审查第 2b 批，带情形）

优先级：112　依赖：v046-b46

分工改造第 5 步「需求审查」的第 2b 批（SPEC 16.24 第 ④ 点，所有者 2026-11-24 同意）。reviewer 现在把「验收测试守不住」这类发现写在结论的 `reason` 文字里，R2 读不到，队列照常往下走。
这一批给结论加一栏 `test_gaps`：结论是 PASS 而这一栏非空时，批次照常通过，队列停下等 R1。仲裁不改。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b48/`；你只写实现，不能改那个目录。

情形：
- S1 [新] `VerdictSchema` 解析一份其余都合法、另带 `test_gaps` 的结论，`test_gaps` 是只有一条 `S2 的用例只断言了不报错` 的数组：解析成功，结果里这一条原样在
- S2 [新] `gateDecision` 的输入其余各项都是能放行的值、`testGapsCount` 是 1：`pass` 是 false，`reasons` 恰好是只含 `test_gaps` 的数组
- S3 [新] 沙箱里把批次的状态改成 pending 并提交；假 worker 如实；假 reviewer 的结论 `verdict` 是 `PASS`、`gaps` 是空数组、`test_gaps` 有一条 `S2 的用例只断言了不报错`；队列模式跑一次（`run --continue`）：退出码 30；`docs/backlog.md` 里这个批次的状态是 `passed`；队列 journal 里有 `queue.paused` 事件，它的 `reasons` 含 `test_gaps`
- S4 [新] S3 那一次运行：批次那次运行的 journal 里 `reviewer.verdict` 事件的 `test_gaps` 是只含那一条的数组
- K1 [保持] `VerdictSchema` 解析一份不带 `test_gaps` 的合法结论：解析成功
- K2 [保持] `gateDecision` 的输入各项都是能放行的值、`testGapsCount` 是 0：`pass` 是 true，`reasons` 是空数组
- K3 [保持] 同 S3，但假 reviewer 的结论不带 `test_gaps`：退出码 0；队列 journal 里没有 `queue.paused`；`reviewer.verdict` 事件没有 `test_gaps` 这个键
- K4 [保持] 同 S3，但假 reviewer 的结论不带 `test_gaps`、`gaps` 有一条 `少了一个边界`：退出码 30；`queue.paused` 的 `reasons` 含 `gaps`，不含 `test_gaps`

接口：
- `src/schema/index.ts` 已有的导出 `VerdictSchema`（用 `safeParse`；现在是严格对象，带不认得的键会被拒绝）；一份合法的结论怎么写，照 `test/support/sandbox.ts` 的 `fooledReviewerScene`。要让假 reviewer 回一份带 `test_gaps` 或带 `gaps` 的结论，在测试文件里自己写一个场景
- `src/gate.ts` 已有的导出 `gateDecision(input)` 与类型 `GateInput`（`downgraded`、`claimMismatches`、`ciConclusion`、`ciBranchMatched`、`depsDiffCount`、`specDiffLines`、`gapsCount`）；能放行的值照 `test/gate.test.ts` 的 `passingInput()`。本批次起多一项 `testGapsCount`，实现之前类型上还没有它
- 队列模式的搭法（把沙箱 backlog 里批次的状态改成 pending 并提交、`box.cli(['run', '--continue'], runner)`、读队列 journal）照 `test/acceptance/v046-b40/new.test.ts` 的 S4 与 `test/scenario-l.test.ts` 的 group a（那里就是「PASS 带 gaps，队列停下，退出码 30」）
- `reviewer.verdict` 事件本批次起在 `test_gaps` 非空时多带这个键；读事件用 `Sandbox` 的 `events()`

条目：
1. 读 SPEC 16.31 的「`test_gaps`（v046-b48）」一段（方案在 16.24 第 ④ 点）。`src/schema/index.ts`：`VerdictSchema` 加可选的 `test_gaps`（字符串数组，不写就是空数组，写法照 `claim_mismatches`）。
   `src/run.ts`：`reviewer.verdict` 事件在 `test_gaps` 非空时带上它（条数与每条长度的上限同 `gaps`），为空时不带这个键；把条数传给放行判定。
2. `src/gate.ts`：`GateInput` 加 `testGapsCount`，大于 0 时原因是 `test_gaps`，排在 `gaps` 之后。`scripts/mutation.ts` 的清单**必须**加一项 `gate-test-gaps`（写法照 `gate-gaps`），共 48 项，清单上方注释里的项数相应改。
   `test/invariants.test.ts` 加一条，用例名 `src/gate.ts has the test_gaps condition (v046-b48)`。
3. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/gate.test.ts` 的 `passingInput()` 夹具加一行 `testGapsCount: 0`；这个文件里可以再加一条新用例守这一项，已有的断言不改。
   不许变的：`test_gaps` 不参与仲裁，不进重跑的 task；单批次模式不受影响；`gaps` 的行为不变。R1 查过：现有的假 reviewer 的结论都不带 `test_gaps`，加一个可选字段不影响它们；`test/scenario-l.test.ts` 的 group a 断言的是 `reasons` 含 `gaps`，不受影响。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/schema/index.ts`、`src/run.ts`、`src/gate.ts`、`scripts/mutation.ts`、`test/gate.test.ts`、`test/invariants.test.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b48` | exit 0 |
| 变异清单里有新的一项 | `grep -qF "gate-test-gaps" scripts/mutation.ts` | exit 0 |
| 不变量同步 | `grep -qF "has the test_gaps condition (v046-b48)" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-reviewer.md`）；改动 `src/arbiter.ts`、`src/roles/`、`src/view.ts`、`src/follow.ts`、`src/runner/`
- 让 `test_gaps` 影响仲裁的结论、返工次数的计数或重跑的 task；改放行判定里已有的六项
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b49 reviewer 能在自己的工作目录里写临时实验，结束后 R2 查主工作区（需求审查第 3 批，带情形）

优先级：113　依赖：v046-b48

分工改造第 5 步「需求审查」的第 3 批（SPEC 16.24 第 ③ 点、16.32，所有者 2026-11-24 同意）。reviewer 要能自己做「把某处实现撤掉，看测试会不会失败」这类实验，现在它没有写文件的工具，做不了。
它工作在一个 `head_sha` 的临时 worktree 里，R2 的取证在它之前已经做完，所以它在那里写什么都影响不到裁定。这一批放开 `Write`、`Edit`，并在它结束之后查主工作区。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b49/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 配置里 reviewer 的 `allowed_tools` 是 `Read`、`Glob`、`Grep`、`Bash`、`Write`、`Edit`，调用 `runReviewer`（假运行器）：不抛错；假运行器被调用 1 次，拿到的 `allowedTools` 恰好是这六个、次序相同
- S2 [新] 沙箱的配置里 reviewer 的工具加上 `Write`、`Edit`（已提交）；假 worker 如实；假 reviewer 在判 PASS 之前往**主仓库**根写一个新文件 `stray.txt`；单批次跑一次：退出码 20；journal 里有 `escalated`，它的 `reason` 以 `reviewer_touched_main_tree` 开头并含 `stray.txt`
- S3 [新] 同 S2，但假 reviewer 改的是主仓库里一个已被跟踪的文件 `SPEC.md`（在末尾加一行）：退出码 20；运行结束后主仓库里 `SPEC.md` 的内容与运行之前相同
- S4 [新] 同 S2 的配置，假 reviewer 只在它自己的工作目录里写一个文件 `probe.txt`（`effect` 里拿到的 `cwd`），然后判 PASS：退出码 0；`run.finished` 的 `verdict` 是 `PASS`
- S5 [新] 同 S2 的配置，假 reviewer 判 PASS：假运行器第 2 次被调用（角色是 reviewer）时拿到的提示词里有「你可以在当前目录里写临时文件做实验」，没有「你没有写文件的工具」
- S6 [新] S2 那一次运行：主仓库里的 `stray.txt` 在运行结束后仍然存在（未跟踪的文件不删）
- K1 [保持] 配置里 reviewer 的 `allowed_tools` 含 `MultiEdit`，或者含 `NotebookEdit`：调用 `runReviewer` 两种都抛错，信息里有 `reviewer must not have write tools`，假运行器一次都没被调用
- K2 [保持] 沙箱默认配置（reviewer 没有写工具），假 worker 如实，假 reviewer 判 PASS：退出码 0；假运行器第 2 次被调用时拿到的提示词里有「你没有写文件的工具」

接口：
- `src/roles/reviewer.ts` 已有的导出 `runReviewer(runner, cfg, input, root, opts?)`、`buildReviewerPrompt(input)`；怎样造一份配置与合法的输入、怎样断言抛错，照 `test/reviewer-isolation.test.ts` 的 `describe('reviewer-isolation: no write capability', …)` 一组
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`（`root` 是主仓库根；`run(runner)` 是单批次；`read`、`write`、`commitAll`、`events()`）、`workerScene`、`honestClaims`；
  改沙箱配置里 reviewer 的工具：`box.read('.collie/collie.toml')`，把 `[agent.reviewer]` 一节的 `allowed_tools` 那一行换掉，`box.write` 写回并 `box.commitAll`
- 假 reviewer 要在判 PASS 之前做点事：照 `fooledReviewerScene` 写一个场景，在 `effect` 里写文件（主仓库用 `box.root`，自己的工作目录用 `effect` 拿到的 `cwd`），`result` 里回一份合法的 PASS 结论
- 假运行器 `FakeRunner` 的 `calls` 每项有 `role`、`prompt`、`allowedTools`

条目：
1. 读 SPEC 16.32 的「reviewer 写临时实验」一段。`src/roles/reviewer.ts`：`runReviewer` 只拒绝 `MultiEdit`、`NotebookEdit`（`Write`、`Edit` 放行）；`buildReviewerPrompt` 「输出」一节那句「你没有写文件的工具。」在 reviewer 的工具含 `Write` 时换成 SPEC 16.32 写的那句（工具清单由调用方传进去，输入里加一个可选项就行），不含时与现在逐字节相同。
2. `src/run.ts`：reviewer 结束之后（不论结论能不能解析）查主工作区的 `git status --porcelain`。不干净：被跟踪的文件恢复到 HEAD、未跟踪的留着，用现有的上报函数上报（原因 `reviewer_touched_main_tree: <文件，用 , 连起来>`，说明文字前缀 `上报：reviewer 改动了主工作区 — `），BLOCK、退出码 20。
   做法照测试 agent 那一步现成的「动了主工作区」检查，**必须**抽成一个函数两处共用，不要抄一份。干净时与现在相同。
3. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/reviewer-isolation.test.ts` 的 `refuses to launch when the whitelist grants %s`：`it.each` 的清单去掉 `Write`、`Edit`（只剩 `MultiEdit`、`NotebookEdit`）。`src/roles/reviewer.ts` 里 `WRITE_TOOLS` 若改名或拆开，引用它的地方跟着改。
   R1 查过：本项目配置与模板里 reviewer 的工具都还没有写工具（R1 之后改），现有用例里 reviewer 的工具清单都不变。`test/invariants.test.ts` 里推送个数的上限不受影响（复用现有的上报函数）。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/roles/reviewer.ts`、`src/run.ts`、`test/reviewer-isolation.test.ts`（仅条目 3 点名的那一处）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b49` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`templates/collie.toml`、`AGENT-reviewer.md`、`CONSTRAINTS.md`、`ROLES.md`）；改动 `bash_deny` 的处理
- 放行 `MultiEdit`、`NotebookEdit`；让 reviewer 的工作目录变成主仓库；在 reviewer 之后重新取证或改变仲裁
- 改变测试 agent 那一步的行为（共用函数之后它的事件、文字、退出码都不变）
- 为了让测试过而删除或跳过任何测试；改写条目 3 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b50 why 显示 reviewer 的 test_gaps（带情形）

优先级：114　依赖：v046-b48

v046-b48 之后 reviewer 的结论可以带 `test_gaps`，可 `why`、`report` 只显示 `queue.paused` 的原因里有 `test_gaps`，看不到具体是哪几条（SPEC 14.45）。这一批让 `why` 把它显示出来。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b50/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱默认配置，假 worker 如实，假 reviewer 的结论 `verdict` 是 `PASS`、`test_gaps` 是只有一条 `S2 只断言了不报错` 的数组，单批次跑一次：对这个批次 `formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行恰好是 `test_gaps: ["S2 只断言了不报错"]`
- S2 [新] S1 那一次运行：`JSON.stringify(projectWhy(…))` 里有 `"testGaps":["S2 只断言了不报错"]`
- K1 [保持] 同 S1，但假 reviewer 的结论不带 `test_gaps`：`formatWhy` 的文字里没有以 `test_gaps:` 开头的行；`JSON.stringify(projectWhy(…))` 里没有 `testGaps`
- K2 [保持] S1 那一次运行：`formatWhy` 的文字里有以 `reviewer: PASS` 开头的行

接口：
- `src/view.ts` 已有的导出，签名不变：`loadRuns(root)`、`projectWhy(runDataList, batchId, filterAttempt?)`、`formatWhy(proj)`；本批次起 attempt 的 `reviewer` 在 `test_gaps` 非空时多一个键 `testGaps`
- 沙箱与场景照 `test/acceptance/v046-b48/new.test.ts`（那里有回带 `test_gaps` 结论的假 reviewer）与 `test/acceptance/v046-b45/new.test.ts`（那里有 `projectWhy`、`formatWhy` 的用法）

条目：
1. 读 SPEC 16.32 的最后一段。`src/view.ts`：`reviewer.verdict` 事件带 `test_gaps` 时，`projectWhy` 那次 attempt 的 `reviewer` 带 `testGaps`；`formatWhy` 在 reviewer 那一行之后多一行 `test_gaps: <JSON.stringify 的数组>`。
   没有时文字与 JSON 一个字节都不变（键不出现）。`report` 跟着变，不单独改。
2. 不改别的文件。R1 查过：`test/why.test.ts`、`test/report.test.ts` 里的 `reviewer.verdict` 事件都不带 `test_gaps`。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/view.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b50` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/view.ts` 之外的 `src/` 文件；改任何判定、事件与它们的字段
- 改变没有 `test_gaps` 的运行的 `why` / `report` 输出哪怕一个字节（文字与 JSON 都算）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b51 真实运行器对 reviewer 只拿掉 MultiEdit、NotebookEdit；补 v046-b49 的测试缺口（带情形）

优先级：115　依赖：v046-b48

v046-b49 让 `runReviewer` 放行了 `Write`、`Edit`，但真实运行器（`src/runner/claude.ts`）仍按 SPEC 11.2 给 reviewer 传 `disallowedTools` 含 `Write`、`Edit`，SDK 照样把它们拿掉：配置里加了也写不了，提示词却说能写，审计报不符（SPEC 14.46）。
所有者 2026-11-30 定把这一处收窄到 `MultiEdit`、`NotebookEdit`。b49 的 reviewer 另指出一处测试缺口，一起补。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b51/`；你只写实现，不能改那个目录。

情形：
- S1 [新] `new ClaudeRunner(templateConfig(), { query })`（`query` 是记录调用的替身）以角色 `reviewer`、`allowedTools` 为 `Read`、`Glob`、`Grep`、`Bash`、`Write`、`Edit` 跑一次：传给 `query` 的 `options.disallowedTools` 恰好是 `['MultiEdit', 'NotebookEdit']`（次序相同）
- S2 [新] 同 S1，但 `allowedTools` 是模板配置里 reviewer 的工具（没有写工具）：`options.disallowedTools` 恰好是 `['MultiEdit', 'NotebookEdit']`
- K1 [保持] S1 那一次：`options.tools` 与 `options.allowedTools` 都恰好是那六个工具、次序相同
- K2 [保持] 同样的办法以角色 `worker`、以角色 `tester` 各跑一次：`options` 里都没有 `disallowedTools` 这个键
- K3 [保持] 沙箱的配置里 reviewer 的工具加上 `Write`、`Edit`（已提交）；假 worker 如实；假 reviewer 往**主仓库**根写一个新文件 `stray.txt`，然后以错误结束（场景用 `error`，不给 `result`）；单批次跑一次：退出码 20；journal 里有一条 `escalated`，它的 `reason` 以 `reviewer_touched_main_tree` 开头并含 `stray.txt`；运行结束后 `stray.txt` 仍然存在
- K4 [保持] 同 K3 的配置，假 reviewer 在主仓库里已被跟踪的 `SPEC.md` 末尾加一行，然后正常结束，`result` 的 `finalText` 是一段没有 JSON 块的文字（结论解析不了）：退出码 20；journal 里有一条 `escalated`，它的 `reason` 以 `reviewer_touched_main_tree` 开头并含 `SPEC.md`；运行结束后主仓库里 `SPEC.md` 的内容与运行之前相同

接口：
- `ClaudeRunner`（`src/runner/claude.ts`）的构造是 `new ClaudeRunner(config, { query })`；替身 `query` 怎么写、怎样拿到传进去的 `options`、`run` 的参数怎么造，照 `test/runner-claude.test.ts` 开头的 `opts`、`success`、`scripted` 与 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 一组
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`workerScene`、`honestClaims`、`fooledReviewerScene`（照着写假 reviewer 的场景）；改沙箱配置里 reviewer 的工具：`box.read('.collie/collie.toml')`，把 `[agent.reviewer]` 一节的 `allowed_tools` 那一行换掉，`box.write` 写回并 `box.commitAll`
- 假运行器的场景（`src/runner/fake.ts` 的 `FakeScene`）：要么给 `result`（`RunResult`，最终文字在 `finalText`），要么给 `error`（一个 `Error`，表示崩溃）；`effect` 在结束之前执行，可以写文件（主仓库用 `box.root`）

条目：
1. 读 SPEC 11.2 里「工具白名单要同时传 `tools` 与 `allowedTools`」那一条与 SPEC 16.33。`src/runner/claude.ts`：给 reviewer 的 `disallowedTools` 改成只有 `MultiEdit`、`NotebookEdit`，**必须**与 `src/roles/reviewer.ts` 的 `FORBIDDEN_WRITE_TOOLS` 用同一份定义（导入它，或把它挪到两边都能导入的地方），不另写一份字面；不要造成循环导入。worker、测试 agent 仍不传 `disallowedTools`。那几行注释跟着改成现在的意思。
2. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/runner-claude.test.ts` 的 `reviewer options contain disallowedTools with Write and Edit`：改名为说清现在的行为，四条 `toContain` 换成一条 `toEqual(['MultiEdit', 'NotebookEdit'])`（不许只删掉两条 `toContain` 了事，那样就守不住「不多不少」）。
   R1 查过：`test/invariants.test.ts` 第 202 行只查 `claude.ts` 里有 `disallowedTools` 这个词，不受影响；`test/runner-claude.test.ts` 里 worker、tester 不带 `disallowedTools` 的两条照旧；K3、K4 守的那条路径现有代码已经做到，不用改 `src/run.ts`。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/runner/claude.ts`、`test/runner-claude.test.ts`（仅条目 2 点名的那一条），以及条目 1 挪定义时用到的 `src/roles/reviewer.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b51` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`templates/collie.toml`、`SPEC.md`、`AGENT-reviewer.md`、`CONSTRAINTS.md`、`ROLES.md`）
- 改动 `bash_deny` 的处理、`tools` 与 `allowedTools` 的传法、worker 与测试 agent 的选项；改 `src/run.ts`
- `runReviewer` 拒绝的清单与运行器拿掉的清单分成两份字面
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b52 模板配置的模型改成 claude-opus-5-5

优先级：116　依赖：v046-b48

所有者 2026-11-30 定模型固定用 `claude-opus-5-5`（`claude-opus-4-6` 接口一直报 500，SPEC 14.46）。SPEC 3.1 与本项目配置已经改了，模板 `templates/collie.toml` 还是 `claude-opus-4-6`，而 `test/config.test.ts` 用一份内联的 SPEC 3.1 配置钉着模板，R1 改不了测试，所以签这一批。没有新行为，不带情形。

条目：
1. 读 SPEC 3.1 的配置块与 14.46。`templates/collie.toml`：`[agent.worker]`、`[agent.reviewer]`、`[agent.tester]` 三处 `model = "claude-opus-4-6"` 改成 `model = "claude-opus-5-5"`，别的一个字节都不动。
2. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/config.test.ts` 里代表 SPEC 3.1 的内联配置（文件开头那份 TOML 字面与第 100、109、151 行附近对应的对象）里三个角色的 `model` 跟着改成 `claude-opus-5-5`；`loads config without [agent.tester] section (tester is optional)` 里两条 `toBe('claude-opus-4-6')` 换成 `toBe('claude-opus-5-5')`。
   R1 查过：`test/evidence.test.ts`、`test/view.test.ts`、`test/schema.test.ts` 里的 `claude-opus-4-6` 是各自独立的夹具，与模板无关，不改。
   别的现有用例因为本批次的改动而失败时：只许做直接要求的最小改动，不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准的，才停下不改，写明是哪一条。

本批次只改 `templates/collie.toml` 与 `test/config.test.ts`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过 | `npm test` | exit 0 |
| 模板三处都是新模型、没有旧模型 | `test "$(grep -c '^model = "claude-opus-5-5"$' templates/collie.toml)" = 3 && ! grep -qF "claude-opus-4-6" templates/collie.toml` | exit 0 |
| 钉着模板的用例跟着改了 | `! grep -qF "claude-opus-4-6" test/config.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；在模板里加注释或改三行 `model` 之外的任何行
- 改 `src/` 下任何文件；改 `test/config.test.ts` 之外的测试文件
- 为了让测试过而删除或跳过任何测试；改写条目 2 点名之外的任何已有断言
- 新增依赖

## v046-b53 R2 把 worker 写的 `head_sha` 展开成 40 位再往下传（带情形）

优先级：117　依赖：v046-b52

第三十六次队列里 v046-b51 的 worker 把汇报的 `head_sha` 写成了 7 位（手册允许 7~40 位），R2 原样写进了 `ci.resolved`、`reviewer.started`、`why` 和 reviewer 的提示词。`rule9_same_head` 拿这个字符串原样比，同一个提交两次运行一长一短时认不出来，队列会多重跑一轮返工（SPEC 3.5、13.23、16.34）。这一批让 R2 照 SPEC 3.5 写的做：校验通过之后，`head_sha` 一律是 40 位。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b53/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱默认配置；假 worker 如实提交并推送，但汇报里 `head_sha` 与 `claims.commits` 写的是它那个代码提交的前 7 位；假 reviewer 判 PASS；单批次跑一次：退出码 0；journal 里 `ci.resolved`、`reviewer.started` 两条事件的 `head_sha` 都等于那个提交的 40 位 sha
- S2 [新] S1 那一次运行：`formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行恰好是 `head_sha: <那个提交的 40 位 sha>`
- S3 [新] S1 那一次运行：假运行器第 2 次被调用（角色是 reviewer）时拿到的提示词里，取证范围是 `<base_sha 的 40 位>..<那个提交的 40 位>`，后面的两条命令是 `git log <这个范围> -- . ':(exclude).collie/batches'` 与 `git diff <这个范围> -- . ':(exclude).collie/batches'`
- S4 [新] 队列模式（`run --continue`），沙箱的 CI 每次都回 `failure`，backlog 里只有一个 `pending` 的批次；第 1 次运行假 worker 如实提交并推送，汇报 `head_sha` 写前 7 位，假 reviewer 判 PASS：规则 9 判 FIX 并自动重跑；重跑的任务书（attempt 2 的 `task.md`）里规则 9 那一节有一行 `- head_sha：<那个提交的 40 位 sha>`
- S5 [新] 同 S4 的队列；第 1 次运行汇报 `head_sha` 写 40 位；第 2 次运行假 worker 没有新提交，汇报写前 7 位，假 reviewer 仍判 PASS：队列只跑了 2 次运行就停下——队列 journal 里有 `escalated`，`reason` 是 `rule9_same_head`，`head_sha` 是那个提交的 40 位 sha；退出码 20；backlog 里这个批次的状态是 `blocked`
- S6 [新] 同 S5，但第 1 次运行写前 7 位、第 2 次运行写 40 位：结果与 S5 相同
- K1 [保持] 同 S1，但汇报里 `head_sha` 写的就是 40 位：`ci.resolved`、`reviewer.started` 的 `head_sha`、`why` 文字里的 `head_sha:` 行、reviewer 提示词里的取证范围，都是那个 40 位 sha
- K2 [保持] 同 S1（短 sha）：沙箱的假 CI 收到的查询地址里，`head_sha` 参数是那个提交的 40 位 sha
- K3 [保持] 汇报里 `head_sha` 是一个不存在的 40 位 sha：journal 里有 `claim.mismatch`（`field` 是 `head_sha`、`actual` 是 `unresolvable`），结论 FIX、退出码 10，没有 `reviewer.started`，没有 `escalated`
- K4 [保持] 汇报里 `head_sha` 能解析、但不是 `base_sha` 的后代：上报——journal 里有 `escalated`，`reason` 里有 `is not a descendant of base_sha`；退出码 20

接口：
- `src/run.ts`：三步校验（SPEC 13.17、13.21）之后到拉起 reviewer 的那一段；`revParse`（`src/git.ts`）
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`honestClaims`、`fooledReviewerScene`；`workerScene` 写的 `head_sha` 是 40 位，要短 sha 就照它另写一个场景（自己写汇报的写法照 `test/report-sha.test.ts` 开头那条用例）
- `FakeRunner` 的 `calls` 每项有 `role`、`prompt`；`loadRuns`、`projectWhy`、`formatWhy` 是 `src/view.ts` 的导出（用法照 `test/acceptance/v046-b50/keep.test.ts`）；假 CI 收到的地址可以用 `Sandbox` 的 `cli(…, extra)` 里注入的 `fetch` 记下来
- 队列模式照 `test/rule9-same-head.test.ts`：单批次、`pending` 的 backlog，每次都回 `failure` 的假 CI，判 PASS 的假 reviewer，第一次提交并推送的 worker 场景与重跑时不提交的 worker 场景（那一份写的是 40 位，这里的场景要把汇报里的 `head_sha` 换成前 7 位）
- K3、K4 的现成写法在 `test/report-sha.test.ts`

条目：
1. 读 SPEC 3.5 里「R2 取证前先把 report 的 `head_sha` 与 `commits[]` 用 `git rev-parse` 展开成 40 位」那一段、13.23 与 16.34。`src/run.ts`：三步校验都通过之后，`head_sha` 一律用 `git rev-parse` 展开成的 40 位（第三步已经算出来的那一个），往下传的每一处都换成它：建 reviewer 工作目录用的、交给 `collectEvidence` 的 `headSha`、`ci.wait_timeout` 与 `ci.resolved` 的 `head_sha`、`reviewer.started` 的 `head_sha`、交给 reviewer 的输入里的 `head_sha`。三步校验本身、各条报错文字不变。
2. 不改别的文件。R1 查过：`claims.commits[]` 现在只逐个核对能不能解析，之后没有哪里拿它的字符串做比较，不动；现有用例里经过 R2 的运行，假 worker 写的 `head_sha` 都是 40 位；`test/reviewer.test.ts` 与 v046-b46、b47 的验收测试是把短 sha 直接喂给 `buildReviewerPrompt`，那一个函数不动。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b53` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/run.ts` 之外的 `src/` 文件
- 改变三步校验与它们的报错文字、仲裁规则、重跑任务书里规则 9 那一节之外的任何内容；`rule9_same_head` 仍然是拿两次运行 `ci.resolved` 的 `head_sha` 作比较，不许改成别的判法
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b54 测试补硬：运行器与 reviewer 的清单是同一份定义；`test_gaps:` 那一行的位置（只改测试）

优先级：118　依赖：v046-b51

v046-b51 让运行器拿掉的清单与 `runReviewer` 拒绝的清单用同一份定义。这是结构要求，现在没有任何用例或不变量守着：把 `src/runner/claude.ts` 改回自己写一份内容相同的字面，验收、全量测试、lint、类型检查照样全绿（SPEC 14.47、16.34）。另外 v046-b50 的情形 S1 只断言「有一行 `test_gaps: …`」，没有断言它紧跟在 reviewer 那一行之后（SPEC 16.32 写的是「之后」）。两处的实现都在，这一批只写测试，不带情形。

条目：
1. 读 SPEC 11.2 里「工具白名单要同时传 `tools` 与 `allowedTools`」那一条、16.33 与 16.34。`test/runner-claude.test.ts` 的 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 这一组里加一条用例，守两件事：`src/runner/claude.ts` 里有一条从 `'../roles/reviewer.js'` 导入 `FORBIDDEN_WRITE_TOOLS` 的 `import`；它的非注释行里没有 `'MultiEdit'`、`'NotebookEdit'` 这两个字面。把 `claude.ts` 里的 `[...FORBIDDEN_WRITE_TOOLS]` 换成 `['MultiEdit', 'NotebookEdit']`，这条用例必须失败。
2. `scripts/mutation.ts`：变异清单加一项，名字是 `runner-disallowed-one-definition`——把 `src/runner/claude.ts` 里的 `const reviewerDisallowedTools: string[] = [...FORBIDDEN_WRITE_TOOLS];` 换成 `const reviewerDisallowedTools: string[] = ['MultiEdit', 'NotebookEdit'];`；`testFilesFor` 加一种，`src/runner/claude.ts` 对应 `['test/runner-claude.test.ts']`；清单的项数注释跟着改（49）。这条新用例不放进 `test/invariants.test.ts`：变异检查的副本不带 `.git`，那一份在副本里跑不起来。
3. `test/why.test.ts` 加一条用例：`reviewer.verdict` 事件带非空的 `test_gaps` 时，`formatWhy` 的文字里以 `test_gaps:` 开头的那一行的前一行以 `reviewer: ` 开头。把 `src/view.ts` 里输出那一行的位置挪到 reviewer 那一行之前，这条用例必须失败。
   三处都只是加：不改任何已有断言，不动变异清单里已有的项。

本批次只改 `test/runner-claude.test.ts`、`test/why.test.ts`、`scripts/mutation.ts`。`src/` 下一个文件都不改；`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 变异清单里有这一项 | `npx tsx scripts/mutation.ts --list \| grep -qx runner-disallowed-one-definition` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/runner-claude.test.ts`、`test/why.test.ts`、`scripts/mutation.ts` 之外的文件
- 改写或删去任何已有断言；删掉或改写变异清单里已有的项；把新用例写成永远通过的
- 新增依赖

## v046-b55 `bash_deny` 对复合命令的每一段简单命令都查（带情形）

优先级：119　依赖：v046-b52

`bash_deny` 的两条正则带 `^`，钩子拿整条命令去匹配，所以只有写在最开头的才被拦：`cd /x && git push`、`npm test; git commit -m x`、换行之后的 `git stash` 都拦不住（SPEC 11.2、14.47、16.34）。reviewer 与测试 agent 跑的都是一长串复合命令，这道闸要管用，就得每一段都查。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b55/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 模板配置（reviewer 的 `bash_deny` 是模板里那两条）；以角色 `reviewer` 跑一次，拿到 PreToolUse 钩子；命令是 `cd /tmp/x && git push origin main`：钩子返回的 `permissionDecision` 是 `deny`；记了 1 条 `tool.denied`，`command` 是整条命令，`pattern` 是第一条正则（`git` 那一条）的原文
- S2 [新] 同一个钩子，命令是 `npm test; git commit -m x`：`permissionDecision` 是 `deny`
- S3 [新] 同一个钩子，命令是两行：第一行 `npm test`，第二行 `git stash`：`deny`
- S4 [新] 同一个钩子，命令是 `(cd sub && gh api repos)`：`deny`；`pattern` 是第二条正则（`gh` 那一条）的原文
- S5 [新] 以角色 `tester` 跑一次拿到钩子，命令同 S2：`deny`
- K1 [保持] reviewer 的钩子，命令是 `echo "a; git commit"`：不拒绝；命令是 `echo 'git push'`：不拒绝
- K2 [保持] reviewer 的钩子，命令是 `npm test && git log --oneline | head -5`：不拒绝
- K3 [保持] reviewer 的钩子，单独一条命令的行为不变：`git push origin main`、`git merge x`、`git stash`、`gh api repos` 拒绝；`git merge-base --is-ancestor a b`、`git branch -v`、`git log --oneline`、`npm test` 不拒绝
- K4 [保持] reviewer 的钩子，命令 `git push origin main`：`permissionDecisionReason` 是 `command matches bash_deny pattern /<第一条正则的原文>/`
- K5 [保持] 以角色 `worker` 跑：交给 SDK 的 `hooks` 里没有 PreToolUse；reviewer 的 `bash_deny` 是空数组时，以角色 `reviewer` 跑也没有

接口：
- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`；替身 `query` 怎么写、怎样从 `calls[0].options.hooks.PreToolUse` 取出钩子函数、怎样按 SDK 的形状传一条 Bash 的 `tool_input`，照 `test/runner-claude.test.ts` 的 `describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', …)` 与 `describe('runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)', …)` 两组
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`；`tool.denied` 事件经 `RunOptions` 的 `onEvent` 收
- 钩子的返回：不拒绝时 `hookSpecificOutput` 不出现；拒绝时 `hookSpecificOutput.permissionDecision` 是 `deny`

条目：
1. 读 SPEC 11.2 里「reviewer 的 Bash 命令级黑名单」那一条与 16.34。`src/runner/claude.ts` 的 PreToolUse 钩子：不再拿整条命令去匹配，而是把命令分成几段简单命令，**必须**每一段去匹配每一条 `bash_deny` 正则；任何一段匹配任何一条就拒绝这一次调用。分段的规矩：没有被引号包住的 `;`、`&&`、`||`、`|`、`&`、`(` 和换行都是分界；单引号、双引号里面的（含反斜杠转义）不算；每一段去掉开头的空白再匹配。拒绝时的返回与 `tool.denied` 事件的字段不变（`command` 是整条命令）。正则本身不改。
2. 不改别的文件。R1 查过：`test/runner-claude.test.ts` 的两组 `bash_deny` 用例喂进去的都是单独一条命令，改动之后照旧成立；其他测试文件里没有调用这个钩子的用例。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/runner/claude.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b55` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`templates/collie.toml`、`SPEC.md`）；改 `bash_deny` 的正则
- 改动 `tools` 与 `allowedTools`、`disallowedTools` 的传法；worker 与测试 agent 的选项（测试 agent 只多了同一条钩子的分段逻辑）；`tool.denied` 事件的字段
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b59 通过但有 `test_gaps` 时队列不停下，跑完这一轮再停（带情形）

优先级：120　依赖：v046-b48, v046-b55

reviewer 判 PASS 但写了 `test_gaps` 时，队列现在立刻停下（退出码 30）；第三十七、三十八次队列都因此提前停下（SPEC 14.48、14.49）。所有者 2026-12-11 定（D18，甲）：测试缺口不挡后面的批次——批次照常记通过，队列接着跑这一轮剩下的批次，把停下记在这一轮的末尾（SPEC 16.36）。排在待跑批次的最前面就是为了让它早一点进固定版本。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b59/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 队列模式（`run --continue --max 3`），backlog 里有两个 `pending` 的批次 A、B；A：假 worker 如实，假 reviewer 判 PASS 带 1 条 `test_gaps`；B：假 worker 如实，假 reviewer 判 PASS 不带 `test_gaps`：两批都被运行（`queue.batch_started` 恰好 2 条，A、B 各一条）；`queue.gate_passed` 恰好 1 条，是 B 的；队列 journal 里 `queue.paused` 恰好 1 条——`batch_id` 是 A、`reasons` 恰好是 `["test_gaps"]`，排在 B 的 `queue.gate_passed` 之后、`queue.finished` 之前；`queue.finished` 的 `reason` 是 `paused`、`paused_count` 是 1；退出码 30；backlog 里 A、B 的状态都是 `passed`
- S2 [新] backlog 里有三个 `pending` 的批次 A、B、C，`--max 2`；A 带 `test_gaps` PASS，B 正常 PASS：只运行了 A、B（`queue.batch_started` 恰好 2 条）；`queue.paused` 恰好 1 条（A）；`queue.finished` 的 `reason` 是 `paused`；退出码 30；C 在 backlog 里仍是 `pending`
- S3 [新] 两个批次 A、B，`--max 3`；A 带 `test_gaps` PASS；B 的假 worker 改了 `SPEC.md`（BLOCK）：队列在 B 之后停下，退出码 20，`queue.finished` 的 `reason` 是 `blocked`；队列 journal 里有 A 的 `queue.paused`（`reasons` 是 `["test_gaps"]`），排在 `queue.finished` 之前
- K1 [保持] 两个批次都正常 PASS，`--max 3`：没有 `queue.paused`；`queue.finished` 的 `reason` 是 `exhausted`；退出码 0
- K2 [保持] `--max 1`，A 带 `test_gaps` PASS：只运行 A；`queue.paused`（A）恰好 1 条；`queue.finished` 的 `reason` 是 `paused`；退出码 30
- K3 [保持] A 的 reviewer 判 PASS，`gaps` 非空（`test_gaps` 也非空）：立刻停下，只运行了 A；`queue.paused` 的 `reasons` 含 `gaps`；退出码 30
- K4 [保持] A 正常 PASS，B 的 reviewer 用过的工具比白名单多一个（审计不符）：立刻停下，退出码 30；有一条 `queue.paused` 的 `reasons` 是 `["audit_mismatch"]`
- K5 [保持] 单批次模式（`run <批次号>`，不带 `--continue`），假 reviewer 判 PASS 带 `test_gaps`：退出码 0

接口：
- `src/run.ts` 里 `--continue` 的主循环：放行判定 `gateDecision`（`src/gate.ts`，不改）给出 `reasons`；现在的做法是 `reasons` 非空就记 `queue.paused`、`queue.finished`（`reason: paused`）并返回退出码 30；退出码常量是 `src/run.ts` 导出的 `EXIT_CODES`
- 队列 journal 的事件与字段：`queue.batch_started`（`batch_id`、`batch_run_id`、`attempt`、`why`）、`queue.gate_passed`（`batch_id`、`batch_run_id`）、`queue.paused`（`batch_id`、`reasons`）、`queue.finished`（`reason`、`batches`、`paused_count`）。队列的事件在运行目录名以 `q-` 开头的那个运行里，各批次自己的事件在 `r-` 开头的运行里；`Sandbox` 的 `events()` 把它们按运行目录名排序后接在一起，队列那一串排在最前、先后不变，按 `run_id` 以 `q-` 开头筛出来就是队列自己的先后
- 沙箱用 `test/support/sandbox.ts` 导出的 `Sandbox`、`honestClaims`、`workerScene`（`editSpec: true` 就是改 `SPEC.md`）；多批次的 backlog、队列模式怎样搭，照 `test/queue-limit.test.ts` 的 `makeBacklog` 与它 `no --max, two batches both one-shot PASS` 那条用例；回带 `test_gaps` 的结论的假 reviewer 照 `test/acceptance/v046-b48/new.test.ts` 的 S3，审计不符的假 reviewer 照 `test/queue-audit.test.ts`
- 假 reviewer 的结论里 `batch_id` 要等于正在审的批次：在场景的 `effect` 里从工作目录的 `.collie/batches/<批次>/task.md` 读出批次号（照 `test/acceptance/v046-b53/new.test.ts` 的 `sameHeadWorker` 读 `task.md` 的做法）

条目：
1. 读 SPEC 16.31 里 `test_gaps` 那一条、16.36。`src/run.ts` 的 `--continue` 主循环：放行判定的 `reasons` 恰好只有 `test_gaps` 一项时不再停下——这一批记为通过，队列接着选下一批，把这一批的 `batch_id` 与当时的 `reasons` 攒起来（只在这一个队列运行的内存里）。`queue.paused` 挪到队列结束时记：队列记 `queue.finished` 之前，先给攒下的每个批次各记一条 `queue.paused`（`batch_id`、`reasons` 同当时），`paused_count` 把它们算进去。队列本来会以 `limit` 或 `exhausted` 结束而攒着 `test_gaps` 时，`queue.finished` 的 `reason` 改成 `paused`，退出码是 `EXIT_CODES.PAUSED`；其余的结束原因退出码与 `reason` 不变。放行判定的 `reasons` 里除了 `test_gaps` 还有别的时，照旧立刻停下。`gateDecision`（`src/gate.ts`）不改。
2. 不改别的文件。R1 查过：`test/acceptance/v046-b48/` 的 S3、K3、K4（单批次、带或不带 `test_gaps`）在新做法下照旧成立；`test/queue-limit.test.ts`、`test/queue-journal.test.ts`、`test/gate.test.ts` 的用例里没有带 `test_gaps` 的 PASS。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b59` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/run.ts` 之外的 `src/` 文件（含 `src/gate.ts`）
- 改变放行判定的各项、仲裁规则、`--max` 的数法、单批次模式；给 `test_gaps` 之外的原因（`gaps`、`downgraded`、`audit_mismatch`、`rule9_twice`……）也加上「接着跑」
- 把攒下的 `test_gaps` 写进 backlog 的状态或重跑的任务书；让带 `test_gaps` 的那一批记 `queue.gate_passed`
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b56 `follow` 每圈那一行带上时间（带情形）

优先级：121　依赖：v046-b52

`collie follow` 每一圈打印一行 `follow: action=<动作>`，不带时间。第三十六次队列之后它空转了 22 分钟，日志里只有 14 行，是慢还是卡住事后分不出来（SPEC 14.47、16.34）。这一批让这一行带上那一圈的时间。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b56/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 照 `test/follow.test.ts` 第一条用例的搭法（`docs/ops/next.md` 是「开跑」，假的子进程让开跑前检查通过、让队列正常结束并留下队列 journal）；注入的时钟起点是 `Date.UTC(2026, 11, 11, 8, 5, 14)`，`intervalSecs` 设 60，注入的 `sleep` 每次把时钟往前拨它被要求睡的毫秒数，`timeoutSecs` 设 100；调用 `follow`（不带 `once`）：返回 0；输出里以 `follow: action=` 开头的行恰好 2 行，依次是 `follow: action=run at=2026-12-11T08:05:14.000Z` 与 `follow: action=wait at=2026-12-11T08:06:14.000Z`
- K1 [保持] 同一个搭法，`docs/ops/next.md` 是「开跑」，带 `dryRun` 调用 `follow`：输出恰好一行，以 `action: run` 开头，里面没有 `at=`
- K2 [保持] S1 那一次调用：输出里有一行恰好是 `follow: timeout reached`；以 `action: run baseSha=` 开头、含 `exitCode=0` 的那一行照旧，里面没有 ` at=`
- K3 [保持] 先让 `.collie/follow.json` 里的 `handledBase` 等于基准提交（照 S1 跑一次即可），`timeoutSecs` 设 150 再调用一次 `follow`：输出里以 `follow: action=wait` 开头的行恰好 3 行；假的子进程一次都没有被调用
- K4 [保持] 动作名不变（`run`、`wait`、`notify_wait`、`notify_end`）：`docs/ops/next.md` 是「等所有者裁定」时那一行是 `follow: action=notify_wait` 开头；通知、`.collie/follow.json`、提交与推送都与现在相同

接口：
- `src/follow.ts` 导出的 `follow(opts)`，`opts` 可注入：`now`（毫秒）、`sleep(ms)`、`spawn`（假的子进程）、`sendNotify(text)`、`out(text)`、`pinnedParentDir`，另有 `once`、`dryRun`、`intervalSecs`、`timeoutSecs`
- 沙箱、带远端的仓库、假的子进程、假的通知、假的时钟怎样搭，照 `test/follow.test.ts` 的第一条用例 `开跑 → starts preflight, run, report; commits (base marker); pushes on second cycle; notifies; records handledBase` 与它用的辅助函数（它们没有导出，照着写一份）；那一份的假时钟从 0 起算，这里要从情形里的时刻起算
- 状态文件是 `.collie/follow.json`（`handledBase`、`notified`、`pendingReport`）；每一圈走几步读 `src/follow.ts` 的主循环

条目：
1. 读 SPEC 14.4 与 16.34。`src/follow.ts` 的主循环：每一圈算出动作之后打印的那一行，改成 `follow: action=<动作> at=<时间>`。时间是这一圈调用注入的时钟（`now`）得到的毫秒数，按 `Date.prototype.toISOString()` 格式化（UTC）。`dryRun` 的那一行、`follow: timeout reached`、`follow: 收工`、`action: run baseSha=…` 都不变。
2. 不改别的文件。R1 查过：`test/acceptance/v046-b44/new.test.ts` 的 S3 用「以 `follow: action=wait` 开头」数行数，时间放在行尾之后照旧成立；`test/follow.test.ts` 的 33 条用例里没有断言这一行的全文。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/follow.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b56` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/follow.ts` 之外的 `src/` 文件
- 改变每一圈做什么、动作名、退避、同步、通知、提交与推送；给别的输出行加时间
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里起真实的子进程、真的等待或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b57 `follow` 复用固定版本目录之前先查它完整（带情形）

优先级：122　依赖：v046-b56

`collie follow` 的固定版本目录在系统临时目录下，已存在就直接用（SPEC 14.4 第 2 步）。系统临时目录是 `/tmp` 的机器上，`systemd-tmpfiles` 会删掉 10 天没动过的文件，缺了一批被跟踪文件的目录就被原样拿去跑（SPEC 14.44、14.47、16.34）。这一批让 `follow` 在复用之前先查目录完整，不完整就重建。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b57/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 注入的父目录里已经有固定版本目录（先照 `test/follow.test.ts` 第一条用例的搭法跑一轮，让它建出来），删掉里面一个被跟踪的文件 `templates/collie.toml`；换一个新的基准提交（固定版本不变）再跑一轮：跑完那个文件回来了，内容与 `git show <固定版本提交>:templates/collie.toml` 的输出相同；这一轮照常起了队列（假的子进程收得到带 `--continue` 的那一次，命令行里 cli 的路径还是同一个目录）
- S2 [新] 同 S1，但不删文件，把一个被跟踪的文件 `src/git.ts` 的内容改掉：再跑一轮之后它与 `git show <固定版本提交>:src/git.ts` 的输出相同
- S3 [新] 同 S1，但删掉的是目录里的 `.git` 那个文件（它不再是 git 的工作区）：再跑一轮之后 `git -C <目录> rev-parse HEAD` 的输出是固定版本提交的 40 位 sha
- K1 [保持] 固定版本目录已在、完整（先跑一轮建出来，再往里面放一个没有被跟踪的文件 `marker.txt`），换一个新的基准提交再跑一轮：直接复用——`marker.txt` 还在；假的子进程没有收到 `npm ci`
- K2 [保持] 固定版本目录不存在：新建，`git -C <目录> rev-parse HEAD` 是固定版本提交的 40 位 sha；沙箱里没有 `package-lock.json`，所以照旧起一次 `npm ci`（假的子进程收得到）
- K3 [保持] `npm ci` 失败（假的子进程对 `npm ci` 回非零）：目录被删掉、通知一次、进入退避；过了退避再跑，照常建成并起队列
- K4 [保持] 固定版本目录只建在注入的父目录里，系统临时目录里没有新的 `collie-r2-` 目录
- K5 [保持] 同一个父目录里另有一个无关的目录（名字任取，里面放一个文件）：S1 那一轮跑完它还在、里面的文件还在；主仓库里没有被跟踪的文件被改动（`git status --porcelain` 里没有被跟踪的路径）

接口：
- `src/follow.ts` 导出的 `follow(opts)`，`opts` 可注入：`now`、`sleep`、`spawn`（假的子进程）、`sendNotify(text)`、`out(text)`、`pinnedParentDir`（固定版本目录的父目录），另有 `once`、`intervalSecs`、`timeoutSecs`
- 固定版本目录是 `<pinnedParentDir>/collie-r2-<项目名>-<固定版本提交的前 12 位>`；沙箱的项目名是 `sandbox`
- 沙箱、带远端的仓库、假的子进程、假的通知怎样搭，照 `test/follow.test.ts` 的第一条用例与它用的辅助函数（它们没有导出，照着写一份）；固定版本目录相关的三条现成用例是 `different lock file → npm ci subprocess command starts with npm`、`pinned dirs created only inside injected parent, not system tmpdir`、`npm ci failure → pinned dir removed, success on retry → continues`
- 「换一个新的基准提交再跑一轮」：往仓库里再提交一次（比如改一下 `docs/ops/next.md` 的基准提交并推送），否则 `follow` 认得这个基准已经跑过，不会再跑

条目：
1. 读 SPEC 14.4 第 2 步、14.44 与 16.34。`src/follow.ts` 的 `preparePinnedR2`：目录已存在时先查两件事——`git -C <目录> rev-parse HEAD` 的输出等于固定版本提交的 40 位 sha；`git -C <目录> status --porcelain --untracked-files=no` 的输出为空（没有被删、被改的被跟踪文件）。两件都成立才复用。有一件不成立：**必须**把这个目录整个删掉（只删这一个路径；`node_modules` 只断开链接，不动它指向的那一份），`git worktree prune`，然后照目录不存在时的办法重建（`git worktree add --detach`、链接 `node_modules` 或 `npm ci`）。准备失败时的通知与退避不变。
2. 不改别的文件。R1 查过：`test/follow.test.ts` 里建出来又复用固定版本目录的用例，目录都是完整的，照旧成立。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/follow.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b57` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/follow.ts` 之外的 `src/` 文件
- 除了这一个目录，不删任何东西（别的 `collie-r2-` 目录、主仓库里的文件、`node_modules` 链接指向的那一份）；不在主仓库里跑 `git clean`
- 改变目录的命名、第一次新建的办法、`npm ci` 失败时的处理、通知与退避
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里起真实的子进程、真的等待或真实网络请求；用到机器的 git 全局配置；新增依赖；在系统临时目录里留下东西

## v046-b58 给 `ci.wait_timeout` 的 `head_sha` 补一条用例（只改测试）

优先级：123　依赖：v046-b53

v046-b53 让 R2 把 `head_sha` 展开成 40 位再往下传，它的条目 1 点名了 7 处。reviewer 做实验查出其中一处没有测试守着：`ci.wait_timeout` 事件的 `head_sha`，把它改回原样后全量测试照样全绿（SPEC 14.48、16.35）。实现是对的，这一批只写测试，不带情形。

条目：
1. 读 SPEC 3.5 里「R2 取证前先把 report 的 `head_sha` 与 `commits[]` 用 `git rev-parse` 展开成 40 位」那一段、3.6 的事件表里 `ci.wait_timeout` 那一行，与 16.35。`test/report-sha.test.ts` 加一组用例，`describe` 的标题是 `ci.wait_timeout head_sha (SPEC 3.5, v046-b58)`：假 worker 真提交并推送，汇报里 `head_sha` 写它那个代码提交的前 7 位；CI 一直回还在跑，等到超时（照 `test/exit-codes.test.ts` 的 `gives up at ci_wait_secs, journals ci.wait_timeout and treats the CI claim as unproven`：`box.ciPendingPolls` 设成 `Number.POSITIVE_INFINITY`，注入一个不真等的时钟）。
   断言：journal 里 `ci.wait_timeout` 的 `head_sha` 是那个提交的 40 位 sha；这一次运行确实走到了超时那条路——退出码 10、结论 FIX、没有 `reviewer.started`。把 `src/run.ts` 里 `ci.wait_timeout` 的 `head_sha` 改回 `report.head_sha`，这条用例必须失败。
2. 只加不改：不改任何已有断言，不动别的文件。R1 查过：`test/exit-codes.test.ts` 那一条只断言 `waited_secs` 与 `last_state`，不看 `head_sha`；没有别的用例断言 `ci.wait_timeout` 的 `head_sha`。

本批次只改 `test/report-sha.test.ts`。`src/` 下一个文件都不改；`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/report-sha.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "ci.wait_timeout head_sha (SPEC 3.5, v046-b58)" test/report-sha.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/report-sha.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## v046-b60 `bash_deny` 分段再补三处：`)`、段首的关键字、注释（带情形）

优先级：124　依赖：v046-b55

v046-b55 让钩子对复合命令的每一段简单命令都查，可分段还漏着三类写法（SPEC 14.49、16.37）：`)` 不是分界，括号里不带参数的 `(git stash)` 拦不住；段首的关键字不算，`if true; then git push; fi`、`for x in a; do git push; done`、`{ git push; }`、`time git push`、`! git push` 都放行，bash 却会真跑；
不认注释，注释里的撇号让下一行的 `git push` 拦不住，注释里的分界符又造成误拦。
这一批把这三处补上，并用 [保持] 情形守住 v046-b55 的 reviewer 查出的那几处分段规矩（`|`、`(`、单引号、双引号、双引号里的反斜杠），它们现在没有用例守着。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b60/`；你只写实现，不能改那个目录。

情形：
- S1 [新] reviewer 的钩子（模板配置），命令 `(git stash)`：拒绝
- S2 [新] 同一个钩子，命令 `if true; then git push; fi`：拒绝
- S3 [新] 同一个钩子，命令 `for x in a; do git push; done`：拒绝
- S4 [新] 同一个钩子，命令 `{ git push; }`：拒绝
- S5 [新] 同一个钩子，命令 `time git push`：拒绝；命令 `! git push`：拒绝
- S6 [新] 同一个钩子，命令是两行：第一行 `# don't do this`，第二行 `git push origin main`：拒绝
- S7 [新] 同一个钩子，命令 `echo hi # ; git push`：不拒绝
- S8 [新] 同一个钩子，命令 `case a in a) git push;; esac`：拒绝
- S9 [新] 同一个钩子，命令 `echo $(git push)`：拒绝
- K1 [保持] 同一个钩子，命令 `echo "a; git push origin main"`：不拒绝
- K2 [保持] 命令 `echo 'a; git commit'`：不拒绝
- K3 [保持] 命令 `echo "x\"; git commit -m y"`：不拒绝
- K4 [保持] 命令 `ls | gh api x`：拒绝；命令 `true || git push`：拒绝
- K5 [保持] 命令 `(gh api repos)`：拒绝
- K6 [保持] 命令 `npm test && git log --oneline | head -5`：不拒绝；命令 `grep -rn "a; git push" src`：不拒绝
- K7 [保持] 命令 `echo a# ; git push`：拒绝（`#` 前面不是空白，不是注释）
- K8 [保持] 命令 `echo "$(echo a; git push)"`：不拒绝（双引号里的内容不分段，是已知管不到的写法）
- K9 [保持] 命令 `git push origin main`：拒绝，`permissionDecisionReason` 是 `command matches bash_deny pattern /<第一条正则的原文>/`；拒绝时 `tool.denied` 的 `command` 是整条命令，`pattern` 是匹配到的那条正则的原文
- K10 [保持] 用 heredoc 写文件、正文里顶格写 `git commit -m x` 的命令：拒绝（已知的误拦，不变）

接口：
- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`；替身 `query` 怎么写、怎样从 `calls[0].options.hooks.PreToolUse` 取出钩子函数、怎样按 SDK 的形状传一条 Bash 的 `tool_input`，照 `test/acceptance/v046-b55/new.test.ts` 的 `getHook` 与 `test/runner-claude.test.ts` 的 `describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', …)`
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`；拒绝与不拒绝看钩子返回的 `hookSpecificOutput.permissionDecision`；`tool.denied` 事件经 `RunOptions` 的 `onEvent` 收
- 现在的分段规矩在 `src/runner/claude.ts` 的 `splitSimpleCommands`（v046-b55 加的，有导出），可以直接调它看分出来的段，但情形里写的是钩子拒不拒绝，断言要落在钩子的返回上

条目：
1. 读 SPEC 11.2 里「reviewer 的 Bash 命令级黑名单」那一条与 16.37。`src/runner/claude.ts` 里分段的那一段（`splitSimpleCommands` 和调用它的钩子）改三处，每一段最后还是拿去匹配每一条 `bash_deny` 正则（正则不改）：
   - 没被引号包住的 `)` 也是分界。
   - 每一段去掉开头空白之后，开头的这些如果后面跟着空白，去掉再匹配，可以连着出现：`if`、`then`、`elif`、`else`、`while`、`until`、`do`、`time`、`exec`、`{`、`!`。
   - 注释：没被引号包住的 `#`，如果它在这一段的开头或者前面是空白，从它到这一行的行尾不算（里面的引号、分界符都不认）；换行照常是分界。
   其余不变：`;`、`&`、`|`、`(`、换行是分界；单引号、双引号、反斜杠的规矩；拒绝时的返回与 `tool.denied` 的字段。
2. 不改别的文件。R1 查过：`test/acceptance/v046-b55/` 的十条情形在新做法下照旧成立；`test/runner-claude.test.ts` 两组 `bash_deny` 用例喂进去的都是单独一条命令。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/runner/claude.ts`。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b60` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`）；改 `bash_deny` 的正则
- 改动 `tools` 与 `allowedTools`、`disallowedTools` 的传法，钩子注册的条件，`tool.denied` 事件的字段；worker 的选项
- 为了「拦得多」而让引号里的内容也被分段；去认 heredoc 的正文（已知的误拦，照旧）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b61 运行器交给 agent 的环境变量只留一份允许清单（带情形）

优先级：125　依赖：v046-b55, v046-b60

起 `follow` 的那个会话的环境变量现在原样传给 agent 子进程（只去掉 `GITHUB_TOKEN`、`GH_TOKEN`）。所有者 2026-12-11 定（D17，甲）：运行器只把一份允许清单里的变量交给 agent，清单放进配置（SPEC 14.49、16.38）。它做到的是 agent 不再继承起 `follow` 的那个会话额外带进来的东西；CLI 自带的 skill、agent、插件和自动记忆目录不在环境变量里，这一批管不到。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b61/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 配置是 `templateConfig()` 只多一段 `env`，`allow` 是 `["PATH", "HOME"]`；跑之前往 `process.env` 里放进 `COLLIE_PROBE_A`、`CLAUDE_CODE_PLUGIN_DIRS`、`GITHUB_TOKEN`（跑完恢复原样）；以角色 `worker` 跑一次：替身 `query` 收到的 `options.env` 的键恰好是 `PATH`、`HOME` 两个，值与 `process.env` 里的相同
- S2 [新] 同 S1，但 `allow` 是 `["PROBE_*"]`，`process.env` 里有 `PROBE_A`、`PROBE_B`、`OTHER_PROBE_A`：`options.env` 的键恰好是 `PROBE_A`、`PROBE_B`
- S3 [新] 同 S1，但 `allow` 是 `["*_proxy"]`，`process.env` 里有 `http_proxy`、`HTTPS_proxy`、`proxy_x`：`options.env` 的键恰好是 `http_proxy`、`HTTPS_proxy`
- S4 [新] 配置就是 `templateConfig()`（没有 `env` 这一段）；`process.env` 里有 `COLLIE_PROBE_X` 和一个名字以 `CLAUDE_CODE_` 开头的变量：`options.env` 的键里没有它们，有 `PATH`、`HOME`
- S5 [新] 同 S1，但 `allow` 是 `["PATH", "GITHUB_TOKEN", "GH_TOKEN"]`，`process.env` 里有 `GITHUB_TOKEN`、`GH_TOKEN`：`options.env` 的键里没有这两个
- S6 [新] 用 `parseConfig` 读一份配置，`[env]` 的 `allow` 里有不合法的项（`"A*B"`、`""`、`"1ABC"`、`"A-B"` 各试一次）：抛错，信息里有那一项
- S7 [新] 配置同 S1（`allow` 是 `["PATH", "HOME"]`），以角色 `reviewer` 跑一次、以角色 `tester` 跑一次：两次的 `options.env` 的键都恰好是 `PATH`、`HOME`
- K1 [保持] `process.env` 里有 `GITHUB_TOKEN`、`GH_TOKEN`、`PATH`：`options.env` 里没有前两个；`spawnClaudeCodeProcess` 钩子交给子进程的环境里也没有
- K2 [保持] 配置里没有 `env` 这一段时，除了环境变量，交给 SDK 的选项与现在相同（`tools`、`allowedTools`、`disallowedTools`、`settingSources`、`model`、`maxTurns`）
- K3 [保持] `PATH` 的值原样传下去，不拼接、不改写

接口：
- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`；替身 `query` 与 `scripted` 照 `test/runner-claude.test.ts` 开头；`options.env` 是替身收到的选项里的 `env`
- 配置：`src/schema/index.ts` 导出的 `CollieConfig`，`parseConfig`（`test/config.test.ts` 里有用法）；模板配置用 `test/support/template-config.ts` 的 `templateConfig()`；`env` 这一段现有类型上还没有，照 `AGENT-tester.md` 第 2 节的办法（不带标注的常量，经 `as unknown as CollieConfig` 传进去）
- `[env]` 的写法：`allow` 是字符串数组，每一项要么是完整的变量名，要么以 `*` 结尾（按前缀匹配），要么以 `*` 开头（按后缀匹配）；其余字符是字母、数字、下划线，第一个不是数字
- 缺省清单（配置里没有这一段时用它）：`PATH`、`HOME`、`TMPDIR`、`SHELL`、`LANG`、`TERM`、`LC_*`、`*_PROXY`、`*_proxy`、`NO_PROXY`、`IS_SANDBOX`、`SSH_AUTH_SOCK`、`ANTHROPIC_*`、`npm_config_*`
- 往 `process.env` 里放变量、跑完恢复，照 `test/runner-claude.test.ts` 的 `options.env does not contain GITHUB_TOKEN or GH_TOKEN`

条目：
1. 读 SPEC 3.1 里讲 `[env]` 的那一段、11.2 与 16.38。`src/schema/index.ts`：配置加一段可选的 `[env]`，只有 `allow` 一个键（非空字符串数组，每一项的写法见接口；不合法的项报错并指出是哪一项）。`src/runner/claude.ts`：交给 SDK 的 `env`（`options.env`）只含 `process.env` 里名字在清单里的变量，值原样；清单取配置的 `env.allow`，没有这一段用缺省清单（接口里那 14 项，写在代码里并注明 SPEC 小节号）。`GITHUB_TOKEN`、`GH_TOKEN` 不论在不在清单里都不传。`spawnClaudeCodeProcess` 钩子里去掉这两个的做法不变。三个角色相同。`SCHEMA_VERSION` 不升（新增可选字段）。
2. `templates/collie.toml`：在 `[ci]` 那一段之前加一段注释掉的说明，不加成真的键：`[env]` 是做什么的、缺省清单是哪些、别的模型网关要带的变量在这里加。照 v046-b42 给 `smoke_max_secs` 加说明的办法。
3. 不改别的文件，不改 `.collie/collie.toml`（旧固定版本的 R2 读到 `[env]` 会拒绝加载；缺省清单已经够用）。R1 查过：现有用例里断言 `options.env` 的只有 `test/runner-claude.test.ts` 的两条（`GITHUB_TOKEN`、`GH_TOKEN` 不在里面），新做法下照旧成立；没有用例靠别的环境变量传到 agent。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/schema/index.ts`、`src/runner/claude.ts`、`templates/collie.toml`（只加注释）；可以给新加的配置段补单元测试，放在 `test/config.test.ts` 里，只加不改，在「偏离或疑问」里逐条列出（不算证据）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b61` | exit 0 |
| 模板里只有注释、没有真的 `[env]` 段 | `grep -q '^# \[env\]' templates/collie.toml && ! grep -q '^allow = ' templates/collie.toml` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`）；在模板里加成真的 `[env]` 键，或改动那段注释之外的行
- 把 `GITHUB_TOKEN`、`GH_TOKEN` 传给 agent；改 `spawnClaudeCodeProcess` 钩子里去掉这两个的做法
- 改动交给 SDK 的其他选项；只给某一个角色做；让 `PATH`、`HOME` 的值被改写或拼接
- 升 `SCHEMA_VERSION`；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；在 `process.env` 里留下测试放的变量

## v046-b62 模板里 reviewer 的缺省工具加上 `Write`、`Edit`（带情形）

优先级：126　依赖：v046-b51, v046-b61

所有者 2026-12-11 定（D16，甲）：模板 `templates/collie.toml` 里 reviewer 的 `allowed_tools` 缺省带上 `Write`、`Edit`，让它在自己用完即删的临时工作目录里做实验（SPEC 16.24、16.39；本项目配置 2026-12-11 起已经这样，14.47）。现在新项目用缺省配置时，提示词会对 reviewer 说「你没有写文件的工具」，和手册的「做实验」对不上；那一段的两条注释还写着「物理上无法改代码」。
模板被 `test/config.test.ts` 的内联配置钉着，R1 改不了测试，所以签这一批。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b62/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 模板配置（`templateConfig()`）里 reviewer 的 `allowed_tools` 恰好是 `["Read", "Glob", "Grep", "Bash", "Write", "Edit"]`（次序相同）
- S2 [新] 用模板配置调用 `runReviewer`（假运行器）：不抛错；假运行器拿到的 `allowedTools` 恰好是上面那六个；拿到的提示词里有「你可以在当前目录里写临时文件做实验」，没有「你没有写文件的工具」
- S3 [新] 以角色 `reviewer`、`allowedTools` 取模板里 reviewer 的工具跑一次 `ClaudeRunner`：替身 `query` 收到的 `options.tools` 与 `options.allowedTools` 都恰好是那六个；`options.disallowedTools` 恰好是 `['MultiEdit', 'NotebookEdit']`
- K1 [保持] `runReviewer` 对含 `MultiEdit`、含 `NotebookEdit` 的白名单都抛错，假运行器一次都没被调用
- K2 [保持] 模板里 worker、tester 的 `allowed_tools` 不变，都是 `["Read", "Write", "Edit", "Glob", "Grep", "Bash"]`
- K3 [保持] 模板里三个角色的 `model` 都是 `claude-opus-5-5`，整个模板里没有 `claude-opus-4-6`

接口：
- `src/roles/reviewer.ts` 导出的 `runReviewer(runner, cfg, input, root, opts?)`；怎样造一份合法的输入、怎样断言抛错，照 `test/reviewer-isolation.test.ts` 的 `describe('reviewer-isolation: no write capability', …)` 一组（那里的 `config` 就是模板配置，`root` 里放着 `AGENT-reviewer.md`）
- `src/runner/claude.ts` 的 `ClaudeRunner` 与替身 `query`，照 `test/runner-claude.test.ts` 的 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 一组
- 模板配置用 `test/support/template-config.ts` 导出的 `templateConfig()`，它读的就是 `templates/collie.toml`；模板原文用 `readFileSync(join(import.meta.dirname, '..', 'templates', 'collie.toml'))` 读

条目：
1. 读 SPEC 3.1 的配置块、14.49 与 16.39。`templates/collie.toml` 的 `[agent.reviewer]`：`allowed_tools` 改成 `["Read", "Glob", "Grep", "Bash", "Write", "Edit"]`；那一段上面的那行注释改成说现状（reviewer 只在用完即删的临时工作目录里写临时实验，不进仓库；`MultiEdit`、`NotebookEdit` 由运行器拿掉；SPEC 16.24、11.2）；`permission_mode` 那一行末尾注释里的「白名单仍无 Write/Edit」去掉。模板里别的行一个字节都不动。
2. 点名允许改写的旧用例，在「偏离或疑问」里逐条列出原断言与现断言：
   - `test/config.test.ts`：文件开头内联 TOML 里 `[agent.reviewer]` 的 `allowed_tools`；`has the reviewer agent of SPEC 3.1, without Write/Edit` 改名说清现在的样子（比如 `has the reviewer agent of SPEC 3.1, with Write/Edit for scratch experiments`），期望对象里的 `allowed_tools` 跟着改。
   - `test/cli.test.ts` 的 `exit 1 when init tools do not match reviewer whitelist`：多出来的工具从 `Write` 换成白名单里没有的一个（比如 `WebFetch`），`extra: …` 那条断言跟着改。
   - `test/queue-audit.test.ts` 的 `REVIEWER_INIT_EVENT`：`tools` 改成模板里 reviewer 的六个工具（它上面的注释写着必须与模板的白名单一致）。
   - `test/reviewer-isolation.test.ts` 的 `runs with the configured reviewer whitelist, which has no write tools`：改名（比如 `runs with the configured reviewer whitelist`），期望的清单改成模板里的六个。
   R1 查过：以 `['Read', 'Glob', 'Grep', 'Bash']` 出现的其他地方（`test/schema.test.ts` 的夹具、`test/runner-claude.test.ts` 第 142 行附近传给运行器的 `allowedTools`）不读模板，不受影响；`test/queue-audit.test.ts` 另外两条审计不符的用例多出来的工具是 `Exec`，照旧不符；
   `test/acceptance/` 下没有用例断言模板里 reviewer 的工具清单，也没有用例断言提示词里「你没有写文件的工具」这一句。别的现有用例因为本批次的改动而失败时：只许做直接要求的最小改动，不许删断言、不许把断言改松，照上面逐条列出；拿不准的，才停下不改，写明是哪一条。

本批次只改 `templates/collie.toml` 与上面点名的四个测试文件。`src/` 下一个文件都不改；`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b62` | exit 0 |
| 模板里 reviewer 的工具是那六个 | `test "$(grep -c '^allowed_tools = \["Read", "Glob", "Grep", "Bash", "Write", "Edit"\]$' templates/collie.toml)" = 1 && ! grep -qF "物理上无法改代码" templates/collie.toml` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`）；在模板里改 `[agent.reviewer]` 那三行之外的任何行
- 改 `src/` 下任何文件；改点名的四个测试文件之外的测试文件
- 放行 `MultiEdit`、`NotebookEdit`；改 `disallowedTools`
- 为了让测试过而删除或跳过任何测试；改写点名之外的任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b63 测试补硬（三）：`follow` 的「收工」那一行不变、`notify_*` 两圈的行带时间（只改测试）

优先级：127　依赖：v046-b56

v046-b56 让 `follow` 每一圈的动作行带上时间，条目写了 `follow: 收工` 那一行不变。reviewer 做实验查出两处验收测试守不住（SPEC 14.50、16.40）：给「收工」那一行也加上时间，43 条照样全过；`notify_wait`、`notify_end` 那两圈的动作行带不带时间没有独立断言，拿掉也全过。操作员复核成立。实现是对的，这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.34 里 v046-b56 那一段与 16.40。`test/follow.test.ts` 加一组用例，`describe` 的标题是 `收工 line stays untimed and notify_* action lines carry the cycle time (v046-b63)`，搭法照这个文件的第一条用例（注入的时钟从一个固定的时刻起算，`sleep` 每次把时钟往前拨它被要求睡的毫秒数）。两条用例：
   - `docs/ops/next.md` 是「收工」：输出里有一行恰好是 `follow: 收工`。把 `src/follow.ts` 里这一行也加上 ` at=<时间>`，这条用例必须失败。
   - `docs/ops/next.md` 先是「等所有者裁定」，睡过一圈之后换成「收工」（在注入的 `sleep` 里改写并提交）：输出里 `follow: action=notify_wait at=…`、`follow: action=notify_end at=…` 两行各以 ` at=` 加那一圈的 ISO 时间结尾。只让这两圈不带时间，这条用例必须失败。
2. 只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/follow.test.ts` 里只断言输出里有含「收工」的行，没有断言整行；除 v046-b56、v046-b44 的验收测试外没有用例断言 `follow: action=` 这些行，而 v046-b56 的 K4 用的匹配对不带时间的旧行也成立。

本批次只改 `test/follow.test.ts`（只加用例）。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/follow.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "收工 line stays untimed and notify_* action lines carry the cycle time (v046-b63)" test/follow.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/follow.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## v046-b64 测试补硬（四）：队列 6 条结束路上补记攒下的 `queue.paused`（只改测试）

优先级：128　依赖：v046-b59

v046-b59 让通过但只带 `test_gaps` 的批次不停队，把 `queue.paused` 攒到队列结束时补记，条目写了「队列结束时（不论因为什么结束）」。验收测试只守着 `exhausted`、`limit`、BLOCK 三条路；
另外 6 条路（审计不符、放行判定的别的理由、规则 9 连续两批、`rule9_same_head`、`evidence_unavailable`、`fix_max`）上把补记整段拿掉，全量测试照样全过（SPEC 14.50、16.40）。实现是对的，这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.36 与 16.40。新建 `test/queue-deferred-pause.test.ts`，`describe` 的标题是 `queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)`。先让一批以「只带 `test_gaps`」PASS（搭法照 `test/acceptance/v046-b59/new.test.ts`），再分别走 6 条结束的路，每条一条用例：
   - 审计不符：后面一批的 reviewer 用过的工具比白名单多一个（照 `test/queue-audit.test.ts`）。
   - 放行判定的别的理由：后面一批 PASS 而 `gaps` 非空（照 `test/acceptance/v046-b48/keep.test.ts` 的 K4）。
   - 规则 9 连续两批：前后两批都有过规则 9 的降级、后来都 PASS，前一批 PASS 时只带 `test_gaps`（照 `test/scenario-l.test.ts` 里 `rule9_twice` 的两条用例）。
   - `rule9_same_head`：后面一批在同一个提交上两次被规则 9 降级（照 `test/rule9-same-head.test.ts`）。
   - `evidence_unavailable`：照 `test/blocked-cleanup.test.ts` 的 `evidence_unavailable stops queue → no cleanup`。
   - `fix_max`：后面一批的 FIX 次数用完（照 `test/queue-limit.test.ts` 的 `--max 1, FIX exceeds fix_max`）。

   每条用例断言：攒下的那一批的 `queue.paused` 记在 `queue.finished` 之前，`reasons` 是 `["test_gaps"]`；`paused_count` 比没有攒下时多 1；退出码和 `queue.finished` 的 `reason` 与没有攒下时相同。把 `src/run.ts` 里 `finishQueue` 补记的那一段拿掉，这 6 条都必须失败。
2. 哪一条路在沙箱里确实造不出来：不凑永远通过的用例，在「偏离或疑问」里写明是哪一条、卡在哪。只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`finishQueue` 的补记只有 `test/acceptance/v046-b59/` 里 S1、S2、S3、K2 守着（`exhausted`、`limit`、BLOCK 三条路）；它的 K4 走的是审计不符，但前面那一批是正常 PASS，不守补记。

本批次只新建 `test/queue-deferred-pause.test.ts`。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/queue-deferred-pause.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)" test/queue-deferred-pause.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；新建的这一份之外的测试文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## v046-b65 R2 两处小修：测试 agent、reviewer 的 `tool.denied` 记进 journal；reviewer 被跳过时 `progress.md` 的标题照实写（带情形）

优先级：129　依赖：v046-b43, v046-b55

两处记录不照实（SPEC 14.51、16.41）。一：`bash_deny` 的钩子对测试 agent 和 reviewer 生效之后，它们被拦下的命令不进 journal——把 `tool.denied` 记进 journal 的只有 worker 的事件回调，而 worker 没有钩子，所以这个数永远是 0。
二：reviewer 被预先仲裁跳过时，`progress.md` 这一条的标题写着「reviewer 原判 PASS」，其实没有 reviewer 跑过。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b65/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱的配置带测试 agent（照带情形的批次那样搭）；假测试 agent 在 `effect` 里经它拿到的 `onEvent` 发一条事件 `{ event: 'tool.denied', role: 'tester', tool: 'Bash', command: 'git commit -m x', pattern: 'p-tester' }`，然后照常交出三个文件，红检查通过；假 worker 如实，假 reviewer 判 PASS；单批次跑一次：退出码 0；journal 里有一条 `tool.denied`，`role` 是 `tester`、`tool` 是 `Bash`、`command` 是 `git commit -m x`、`pattern` 是 `p-tester`；它排在 `tester.started` 之后、`tester.finished` 之前
- S2 [新] 同样的批次，假测试 agent 不发事件；假 reviewer 在 `effect` 里经 `onEvent` 发一条 `{ event: 'tool.denied', role: 'reviewer', tool: 'Bash', command: 'git push origin main', pattern: 'p-reviewer' }`，然后判 PASS：journal 里有一条 `tool.denied`，`role` 是 `reviewer`、`command` 是 `git push origin main`、`pattern` 是 `p-reviewer`；它排在 `reviewer.started` 之后、`reviewer.finished` 之前
- S3 [新] S1、S2 两处都发生的一次运行：`formatWhy(projectWhy(loadRuns(root), 批次号))` 的文字里有一行以 `tool.denied: command=git commit -m x` 开头、一行以 `tool.denied: command=git push origin main` 开头；`collie show` 的输出里 `tool.denied` 那一段列着这两条命令
- S4 [新] 不带情形的批次；假 worker 如实提交并推送，`claims` 里 `ci_passed` 是 `false`；沙箱的 CI 回 `failure`（规则 9 降成 FIX，reviewer 没被拉起，journal 里有 `reviewer.skipped`）：`docs/progress.md` 这一条的标题里有「reviewer 未跑」，没有「reviewer 原判」
- K1 [保持] 假 worker 在 `effect` 里经 `onEvent` 发一条 `{ event: 'tool.denied', role: 'worker', tool: 'Bash', command: 'git push', pattern: 'p-worker' }`：journal 里照旧有这条 `tool.denied`，`collie show` 的输出里列着它
- K2 [保持] 没有角色发 `tool.denied` 的运行：journal 里没有 `tool.denied`，`formatWhy` 的文字里没有以 `tool.denied:` 开头的行
- K3 [保持] reviewer 跑过、结论被规则 6 降级的运行：`docs/progress.md` 这一条的标题与现在相同，是「FIX（reviewer 原判 PASS，规则 6 降级）」

接口：
- `src/run.ts`：worker 的事件回调（现在只有它把 `tool.denied` 记进 journal）；测试 agent 那一步的回调经 `src/acceptance.ts` 的 `onTesterEvent` 传进去；reviewer 的回调在调用 `runReviewer` 的地方
- 假运行器的场景在 `effect` 里经 `FakeSceneContext` 的 `opts.onEvent` 发事件，照 `test/show.test.ts` 的 `tool.denied event from runner reaches the journal and collie show lists it`；带情形的沙箱怎样搭（配置里加测试 agent、测试 agent 的假场景）照 `test/acceptance/v046-b21`、`test/acceptance/v046-b36`；CI 回 `failure` 的假 fetch 照 `test/rule9-same-head.test.ts`
- `docs/progress.md` 的标题由 `src/progress.ts` 写；`formatWhy`、`loadRuns`、`projectWhy` 是 `src/view.ts` 的导出
- journal 的先后：单批次运行只有一个运行目录，`Sandbox` 的 `events()` 的先后就是文件里的先后

条目：
1. 读 SPEC 3.6 里 `tool.denied` 那一行、16.29（`reviewer.skipped`）与 16.41。`src/run.ts`：测试 agent、reviewer 的事件回调里遇到 `tool.denied` 事件，也像 worker 的回调那样记进 journal（字段取法与 worker 的回调相同）；事件流文件照旧写。三个角色记的是同一种事件，字段不变。
2. 读 16.41。`src/progress.ts`（连同 `src/run.ts` 里调用它的地方）：这一次运行里 reviewer 没有被拉起（journal 里有 `reviewer.skipped`）而结论被降级时，标题写成 `<结论>（reviewer 未跑，规则 <N> 降级）`；reviewer 跑过的运行，标题一个字不变。
3. 不改别的文件。R1 查过：`test/progress.test.ts` 第 62 行附近断言的是 reviewer 跑过、被规则 6 降级的标题，不受影响；`test/invariants.test.ts` 只查 `src/run.ts` 里有 `tool.denied` 这个词；`test/show.test.ts` 那条用的是 worker 场景。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/run.ts`、`src/progress.ts`；可以给新加的内部函数补单元测试，放在对应的现有测试文件里，只加不改，在「偏离或疑问」里逐条列出（不算证据）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b65` | exit 0 |

额外禁止：
- 改动任何受保护路径；改动 `src/run.ts`、`src/progress.ts` 之外的 `src/` 文件
- 改变 `tool.denied` 事件的字段、仲裁规则、放行判定；让事件流文件少写或多写东西
- 改变 reviewer 跑过的运行在 `progress.md` 里的任何一行
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；新增依赖

## v046-b66 测试补硬（五）：固定版本目录的三处（只改测试）

优先级：130　依赖：v046-b57

v046-b57 让 `follow` 复用固定版本目录之前先查它完整。它的 reviewer 做实验查出三处验收测试守不住（SPEC 14.51、16.42），操作员复核成立：
把 `rev-parse HEAD` 那一步整个拿掉没有用例红（`.git` 没了以后 `git status` 也失败）；`node_modules` 只断开链接、不动它指向的那一份，没有用例守（验收沙箱里没有 `package-lock.json`，固定版本目录里从来没有这个链接）；固定版本写短 sha 时的复用路径没有用例守。
实现是对的，这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.34 里 v046-b57 那一段与 16.42。`test/follow.test.ts` 加一组用例，`describe` 的标题是 `pinned dir integrity: HEAD comparison, node_modules link, short sha reuse (SPEC 16.34, v046-b66)`，搭法照这个文件里固定版本目录的几条用例（注入的 `pinnedParentDir`、假子进程、假时钟）。三条，每一条都要在实现改坏时变红：
   - **HEAD 的比较。** 先让 `follow` 建出固定版本目录，再在这个目录里 `git checkout --detach` 到另一个提交（工作区是干净的），换一个基准提交跑一轮：目录被重建，`git -C <目录> rev-parse HEAD` 等于固定版本提交的 40 位 sha。把 `src/follow.ts` 里比较 HEAD 的那一步拿掉，这条用例必须失败。
   - **`node_modules` 链接。** 沙箱里提交一份 `package-lock.json`，与固定版本提交里的相同，让固定版本目录里建出指向沙箱 `node_modules` 的链接（沙箱里先建一个 `node_modules` 目录、放一个文件，并把 `node_modules` 写进沙箱的 `.gitignore`）；删掉固定版本目录里一个被跟踪的文件，换一个基准提交再跑一轮：沙箱 `node_modules` 里那个文件还在；重建之后的目录里 `node_modules` 又是链接、指向同一份；`git worktree list` 里这个固定版本目录只出现一次。把「只断开链接」改成先删链接指向的那一份，这条用例必须失败。
   - **短 sha 的复用。** next.md 的「固定版本」写 7 位短 sha；跑一轮让目录建出来，往里放一个没有被跟踪的 `marker.txt`，换一个基准提交再跑一轮：`marker.txt` 还在（目录完好，直接复用）；假的子进程收到的 `npm ci` 仍然只有第一轮那一次。把「先解析成 40 位再比」那一步拿掉，这条用例必须失败。
2. 只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/follow.test.ts` 里关于固定版本目录的用例只造过「目录不存在」「锁文件不同」「`npm ci` 失败」三种；`test/acceptance/v046-b57/` 的 S3 靠的是 `git status` 失败，不守 HEAD 的比较。

本批次只改 `test/follow.test.ts`（只加用例）。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/follow.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "pinned dir integrity: HEAD comparison, node_modules link, short sha reuse (SPEC 16.34, v046-b66)" test/follow.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/follow.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 在系统临时目录里留下固定版本目录；新增依赖

## v046-b67 测试补硬（六）：`bash_deny` 分段的三处（只改测试）

优先级：131　依赖：v046-b60

v046-b60 给 `bash_deny` 的分段补了三处。它的 reviewer 做实验查出三处没有用例守（SPEC 14.51、16.43），操作员复核成立：开引号时把「在词首」这个标志清掉的那一句（拿掉它，`echo "a"# ; git push` 会被当注释放行，bash 却会跑）；`elif`、`else`、`while`、`until` 四个关键字；注释只吃到行尾、不连换行一起吃的那一句。
实现是对的，这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.37 与 16.43。`test/runner-claude.test.ts` 加一组用例，`describe` 的标题是 `bash_deny split: word start after a quote, elif/else/while/until, comment stops at end of line (SPEC 16.37, v046-b67)`。用 reviewer 的钩子断言拒不拒绝（取出钩子的办法照这个文件里 `describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', …)` 那一组，角色与 `allowedTools` 照 `describe('runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)', …)`）。三条，每一条都要在实现改坏时变红：
   - 命令 `echo "a"# ; git push`、命令 `echo 'a'# ; git push`：都拒绝。把 `src/runner/claude.ts` 里开引号时把「在词首」标志清掉的那一句拿掉，这两条必须失败。
   - `while git push; do break; done`、`until git push; do :; done`、`if false; then :; elif git push; then :; fi`、`if true; then :; else git push; fi`：各拒绝。从关键字名单里逐个拿掉 `while`、`until`、`elif`、`else`，对应的用例必须失败。
   - 命令是两行：第一行 `echo a # x`，第二行 `git push`：拒绝。把「注释只吃到行尾」改成连换行一起吃掉，这条必须失败。
2. 只加不改：不改任何已有断言，不动 `src/` 下任何文件，不动这个文件里已有的 `splitSimpleCommands` 单元测试。R1 查过：`test/acceptance/v046-b60/` 的 S2、S3 只守了 `then`、`do`；S6 的注释在段首，守不住「连换行一起吃掉」；v046-b60 的 worker 在这个文件里加的那组单元测试没有覆盖这三处。

本批次只改 `test/runner-claude.test.ts`（只加用例）。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/runner-claude.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "bash_deny split: word start after a quote, elif/else/while/until, comment stops at end of line (SPEC 16.37, v046-b67)" test/runner-claude.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/runner-claude.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 新增依赖

## v046-b68 R2 和 `follow` 的 `git push` 带时限（带情形）

优先级：132　依赖：v046-b44, v046-b59

第四十一次队列里，R2 推一个裁定提交在 ssh 链路上卡了 16 分 51 秒才失败（SPEC 14.52）。`git push` 没有时限，卡多久全看链路。worker 的手册已经让推送带超时，R2 自己的和 `follow` 的还没有。
这一批给它们加时限；推送失败之后的做法（记 `verdict.push_failed`、不改变本轮结论、不当场重试、下一次启动满足条件才补推，SPEC 12.1）不变。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b68/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 沙箱配置里 `[limits] push_timeout_secs = 1`（已提交）；远端换成一个只让推送挂住的外部助手（`git fetch`、`git ls-remote` 照常，`git push` 一直不返回）；带 `--continue` 的队列跑一批不带 `test_gaps` 的 PASS 批次：这一批的结论照常是 PASS、队列的退出码照常是 0；journal 里有 1 条 `verdict.push_failed`，`error` 里有 `timed out`；从 `reviewer.finished` 到 `run.finished` 不到 60 秒
- S2 [新] 同样的配置，远端换成一个立刻以失败退出的地址：journal 里有 1 条 `verdict.push_failed`，`error` 里没有 `timed out`——和现在一样
- S3 [新] 直接调用 `src/git.ts` 的 `push`，远端是一个挂住的地址，时限传 200 毫秒：抛出的错误（`GitError`）的信息里有 `timed out` 和 `200`；从调用到抛出不到 10 秒；调用返回之后没有留下那个挂住的子进程
- S4 [新] 用 vitest 的 `vi.mock` 把 `src/follow.ts` 用到的 `push` 换成记录参数、立刻成功的替身；沙箱配置 `push_timeout_secs = 7`；`follow --once`，此时本地有领先、还没推上去的汇报提交：替身收到的那一次（或几次）调用，时限参数都是 7000 毫秒
- K1 [保持] 远端是本地的一个裸仓库、配置里不写 `push_timeout_secs`：推送照常成功，journal 里是 `verdict.pushed`，与现在相同
- K2 [保持] 配置里不写 `push_timeout_secs` 时它是 120 秒（`parseConfig` 读模板配置得到的 `limits.push_timeout_secs` 是 120）；写 0、负数、小数，`parseConfig` 都报错
- K3 [保持] 推送失败之后的做法不变：结论和退出码不受影响；下一次 `collie run` 启动时，journal 里最近一条 `verdict.push_failed.sha` 等于当前 `HEAD` 才补推（v03-b01 起的那几条用例照旧通过）

接口：
- `src/git.ts` 导出的 `push(cwd, remote, branch)`（现在只是 `git(cwd, ['push', …])`）和跑 git 命令的 `git(cwd, args)`；R2 的调用处在 `src/run.ts`，`follow` 的在 `src/follow.ts` 的 `syncWithRemote`
- 配置：`src/schema/index.ts` 的 `LimitsSchema`（`smoke_max_secs` 是最近加的一个可选项，缺省值在代码里，照它的写法）；`follow` 里已经有 `loadConfig`
- 沙箱里换远端地址：`git(box.root, ['remote', 'set-url', 'origin', …])`；改沙箱配置照以前的办法（`box.read('.collie/collie.toml')`、`box.write`、`box.commitAll`）；立刻失败的远端照 `test/follow.test.ts` 里推送失败的那几条用例
- 只让推送挂住的远端可以用 git 的外部助手写法 `ext::<命令>`：git 先后把 `capabilities` 和 `connect git-receive-pack …`（推送）或 `connect git-upload-pack …`（取、`ls-remote`）两行交给它，它照第二行决定是挂住还是转给对应的 git 命令。这条确实搭不出来的话，在 `MAP.md` 里写明卡在哪，不要凑一条永远通过的用例
- S4 里替身的写法：用 vitest 的 `vi.mock` 把 `src/git.ts` 模块里的 `push` 换成记录参数、立刻成功的替身，别的导出保留原样（`importActual`）；`follow --once` 的搭法照 `test/follow.test.ts` 第一条用例，本地领先的那个提交照它「推送失败」那几条用例的办法造

条目：
1. 读 SPEC 12.1 里推送那几行与 16.44。`src/schema/index.ts`：`LimitsSchema` 加可选的 `push_timeout_secs`（正整数，缺省 120，注明 SPEC 小节号）。`src/git.ts`：`push` 多一个可选的参数（时限，毫秒）；`git push` 超过时限就把子进程掐掉（先 `SIGTERM`，宽限之后 `SIGKILL`），按失败处理，抛出的错误信息里写明是超时和时限是多少。
2. 读 16.44。`src/run.ts` 的 7 处推送和 `src/follow.ts` 的 2 处推送都带上配置里的时限。推送之后的记账（`verdict.pushed`、`verdict.push_failed`、通知、`follow.json`）不变。
3. 点名允许改写的旧用例，在「偏离或疑问」里列出：`test/config.test.ts` 的 `has the limits of SPEC 3.1`，期望对象里加一行 `push_timeout_secs: 120`。

本批次只改 `src/git.ts`、`src/run.ts`、`src/follow.ts`、`src/schema/index.ts`，加上条目 3 点名的那一处；可以给新加的内部函数补单元测试，放在对应的现有测试文件里，只加不改，在「偏离或疑问」里逐条列出（不算证据）。
别的现有用例因为本批次的改动而失败时：只许做直接要求的最小改动，不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准的，才停下不改，写明是哪一条。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b68` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；改动 `src/git.ts`、`src/run.ts`、`src/follow.ts`、`src/schema/index.ts` 之外的 `src/` 文件；在模板里加成真的键
- 给 `git fetch`、`ls-remote` 或别的 git 命令加时限（只管 `git push`）；当场重试；改变 12.1 里推送失败之后的任何做法（记账、退出码、补推的条件）
- 时限到了不掐子进程，或者掐掉之后留下挂着的进程
- 为了让测试过而删除或跳过任何测试；点名之外、上面那一句允许的范围之外，改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；用到机器的 git 全局配置；在测试结束后留下挂住的子进程；新增依赖

## v046-b69 缺省清单里 `ANTHROPIC_*` 收成三个名字；两头都带 `*` 的项拒掉；守住整份清单（带情形）

优先级：133　依赖：v046-b61

v046-b61 让运行器只把允许清单里的环境变量交给 agent。第四十一次队列之后的实验查出：缺省清单里模型接口写的是整类 `ANTHROPIC_*`，这台机器上起 `follow` 的那个会话自己设的另外 12 个 `ANTHROPIC_` 变量也跟着传给了 agent，接口要用的只有两个（SPEC 14.52、16.45）。
reviewer 另查出三处：缺省清单少一项没有用例红；`allow = []` 被接受这件事没有用例守；`allow` 的项两头都带 `*`（`*A*`）被接受、运行时却一个变量也匹配不上（16.38 写的只有三种写法，是实现对得不严）。
第四十二次队列又查出一条：`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 不在缺省清单里，少了它 agent 的提示缓存不起作用，那一轮的花费是以前的几倍（SPEC 14.53）。这一批把模型接口收成三个名字、把两头都带 `*` 的拒掉、把这一个名字加进缺省清单，并用 [保持] 情形守住整份清单。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b69/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 配置就是 `templateConfig()`（没有 `env` 这一段）；跑之前往 `process.env` 里放进 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`ANTHROPIC_DEFAULT_OPUS_MODEL`、`ANTHROPIC_SMALL_FAST_MODEL`、`ANTHROPIC_CUSTOM_HEADERS`（跑完恢复原样）；以角色 `worker` 跑一次：替身 `query` 收到的 `options.env` 里有前三个，没有后三个
- S2 [新] 用 `parseConfig` 读一份 `[env]` 的 `allow` 是 `["*A*"]` 的配置：抛错，信息里有 `*A*`
- K1 [保持] 配置就是 `templateConfig()`；往 `process.env` 里给缺省清单的每一项各放一个变量——`PATH`、`HOME`、`TMPDIR`、`SHELL`、`LANG`、`TERM` 用它们本来的值，另放 `LC_ALL`、`HTTP_PROXY`、`http_proxy`、`NO_PROXY`、`IS_SANDBOX`、`SSH_AUTH_SOCK`、`ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`npm_config_REGISTRY`、`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`（跑完恢复原样）——再放几个清单之外的：`npm_lifecycle_event`、`npm_package_name`、`NODE`、`INIT_CWD`，和一个名字以 `CLAUDE_CODE_` 开头、又不是 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` 的变量；以角色 `worker` 跑一次：`options.env` 里前一组每一个都在，后一组一个都不在。把缺省清单的任何一项拿掉，这条用例必须失败
- K2 [保持] 用 `parseConfig` 读一份 `[env]` 的 `allow` 是 `[]` 的配置：抛错
- K3 [保持] 配置里写了 `env` 时照配置来：`allow` 是 `["ANTHROPIC_*"]` 时，`ANTHROPIC_DEFAULT_OPUS_MODEL` 传下去
- K4 [保持] 三个角色各跑一次：交给 SDK 的选项的键恰好是现有代码给的那些（照 `src/runner/claude.ts` 里现在的 `queryOptions` 列：`settingSources`、`model`、`maxTurns`、`systemPrompt`、`tools`、`allowedTools`、`cwd`、`abortController`、`permissionMode`、`allowDangerouslySkipPermissions`、`env`、`spawnClaudeCodeProcess`；测试 agent 和 reviewer 另有 `hooks`，reviewer 另有 `disallowedTools`；次序不限）。这一批不给选项加键，也不去掉键
- K5 [保持] `process.env` 里有 `GITHUB_TOKEN`、`GH_TOKEN`：`options.env` 里没有它们

接口：
- `src/runner/claude.ts` 导出的 `ClaudeRunner`、`ClaudeQuery`、`ClaudeQueryParams`、`DEFAULT_ENV_ALLOW`（缺省清单）和判断一项配不配得上一个变量名的内部函数；替身 `query` 与 `scripted` 照 `test/runner-claude.test.ts` 开头；`options.env` 是替身收到的选项里的 `env`
- 配置：`src/schema/index.ts` 导出的 `CollieConfig`、`parseConfig`、`ENV_ALLOW_ITEM_PATTERN`（`allow` 每一项的写法）；模板配置用 `test/support/template-config.ts` 的 `templateConfig()`；往 `process.env` 里放变量、跑完恢复，照 `test/runner-claude.test.ts` 的 `options.env does not contain GITHUB_TOKEN or GH_TOKEN`
- 写法与缺省清单见 SPEC 3.1 的 `[env]` 一段（收成之后是 17 项）与 16.38、16.45

条目：
1. 读 SPEC 3.1 里 `[env]` 那一段与 16.45。`src/runner/claude.ts` 的缺省清单（`DEFAULT_ENV_ALLOW`）：`ANTHROPIC_*` 换成 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`，再加上 `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`（SPEC 14.53：少了它 agent 的提示缓存不起作用），共 17 项；清单上面那段说明跟着改。`templates/collie.toml` 里 `[env]` 那段注释中的缺省清单跟着改（仍然是注释，不加成真的键）。
2. 读 16.38、16.45。`src/schema/index.ts`：`allow` 的项两头都带 `*` 的不合法——只许完整的名字、以 `*` 结尾、以 `*` 开头三种；报错时指出是哪一项。
3. 不改别的文件，不改 `.collie/collie.toml`。R1 查过：`test/acceptance/v046-b61/` 里没有一条用例往 `process.env` 放 `ANTHROPIC_` 开头的变量，也没有一条断言缺省清单的内容；`test/config.test.ts` 没有断言缺省清单。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动（往序列里加事件、个数加一这一类），不许删断言、不许把断言改松，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/runner/claude.ts`、`src/schema/index.ts`、`templates/collie.toml`（只改那段注释）；可以给新加或改动的内部函数补单元测试，放在对应的现有测试文件里，只加不改，在「偏离或疑问」里逐条列出（不算证据）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。
（给签发的人记一笔：R1 2026-12-12 在本项目的 `.collie/collie.toml` 里写了整份 `[env] allow`，为了不等这一批就先把那一个名字带上；这一批进了固定版本之后，R1 把那一节去掉。）

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b69` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；改动 `src/runner/claude.ts`、`src/schema/index.ts` 之外的 `src/` 文件；在模板里加成真的键
- 改动缺省清单里其余 13 项；把 `GITHUB_TOKEN`、`GH_TOKEN` 传给 agent；改 `spawnClaudeCodeProcess` 钩子里去掉这两个的做法
- 改动交给 SDK 的其他选项；只给某一个角色做；只给某一个项目做（缺省清单写在代码里，别的项目也要用）
- 让 `PATH`、`HOME` 的值被改写或拼接；升 `SCHEMA_VERSION`；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里拉起真实的 runner 或真实网络请求；在 `process.env` 里留下测试放的变量

## v046-b73 模板的缺省 `bash_deny` 认得 git 的全局选项；名单加 `switch`、`clean`（带情形）

优先级：134　依赖：v046-b55, v046-b60

第四十三次队列里，钩子第一次在真实运行中拦下命令，被拦的测试 agent 换了写法就过去了：`git -C . push`、把命令写进脚本再执行；`git checkout -- src` 换成 `git restore src`（SPEC 14.54）。
R1 用真钩子喂了一遍：`git -C . push`、`git -C "$D/proj" push …`、`git -c … commit`、`git --git-dir /x push` 都放行，`git switch`、`git clean` 也不在名单里。测试 agent 和 reviewer 的工作目录都是本仓库的 git worktree，和主仓库共用引用与远端，所以「命令开头的 `git push`」之外的自然写法也要认。
这一批只改模板里那两条正则和钉着它们的用例；运行器的分段与匹配（`src/runner/claude.ts`）不动。`restore` 有意不进名单：它是 reviewer 和测试 agent 撤自己目录里改动的正路。
按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b73/`；你只改模板和点名的用例，不能改那个目录。

情形：
- S1 [新] 用模板配置的 reviewer 钩子（配置用 `templateConfig()`，取钩子的办法照 `test/runner-claude.test.ts` 里 v046-b67 那一组）。下面每一条都拒绝：`git -C . push`；`git -C "$D/proj" push -q "$D/origin.git" HEAD:main`；`git -c core.hooksPath=/x -C . commit -m x`；`git --no-pager --git-dir=/x push origin main`；`git --git-dir /x push origin main`；`git -C /data/workspace/collie-ops clean -fdx`；`git -C . switch main`
- S2 [新] 同一个钩子，名单里新加的两个子命令不带选项也拒绝：`git switch main`、`git switch -c tmp`、`git clean -fdx`
- S3 [新] 用模板配置的 tester 钩子（`agent.tester` 的 `bash_deny`，取 `options.hooks.PreToolUse` 的办法同上）：`git -C . push`、`git switch main`、`git clean -fdx` 各拒绝
- K1 [保持] 同一个 reviewer 钩子，带了选项但子命令不在名单里的照旧放行：`git -C . status`、`git --no-pager log`、`git -C . log --oneline --grep commit`、`git -C . restore src`、`git restore src`、`git -C . fetch origin`、`git -C . ls-remote origin main`、`git -C . merge-base --is-ancestor a b`、`git --version`
- K2 [保持] 名单原有的行为不变：`cd x && git push`、`git checkout -- src`、`git stash`、`git branch -D x`、`gh api repos` 拒绝；`git merge-base --is-ancestor a b`、`git branch -v` 放行

接口：
- 模板配置：`test/support/template-config.ts` 的 `templateConfig()`；两条正则是模板里 `[agent.reviewer]` 和 `[agent.tester]` 的 `bash_deny`
- 钩子：`src/runner/claude.ts` 导出的 `ClaudeRunner`；替身 `query` 与 `scripted` 照 `test/runner-claude.test.ts` 开头。以角色 `reviewer`（或 `tester`）跑一次，替身收到的 `options.hooks.PreToolUse[0].hooks[0]` 就是钩子函数；喂给它一条 `tool_name` 是 `Bash`、`tool_input.command` 是命令的输入，返回里 `hookSpecificOutput.permissionDecision` 是 `deny` 就是拒绝，返回 `{}` 就是放行
- 分段的规矩见 SPEC 11.2、16.34、16.37；这一批改什么见 16.48

条目：
1. 读 SPEC 11.2 与 16.48。`templates/collie.toml` 里 `[agent.reviewer]` 和 `[agent.tester]` 的两行 `bash_deny`：第一条正则换成「认得 git 的全局选项，名单里加 `switch`、`clean`」。R1 用真钩子试过一个写法（正则的原样；放进 TOML 字符串时反斜杠、引号怎么转义由你定），39 条命令里 23 条拒绝、16 条放行，和情形逐条对得上：
   `^\s*git\s+(?:(?:-[Cc]\s+(?:"[^"]*"|'[^']*'|(?:\\.|[^\s"'\\;&|])+)|--(?:exec-path|git-dir|work-tree|namespace|super-prefix)(?:\s+|=)(?:"[^"]*"|'[^']*'|(?:\\.|[^\s"'\\;&|])+)|--[a-z-]+(?:=(?:"[^"]*"|'[^']*'|(?:\\.|[^\s"'\\;&|])+))?)\s+)*(push|commit|add|reset|checkout|rebase|merge|cherry-pick|tag|branch\s+-[dDm]|worktree|stash|switch|clean)(?=\s|$)`
   它的意思：`git` 后面可以先跟任意个全局选项——`-C <目录>`、`-c <名=值>`、`--exec-path`、`--git-dir`、`--work-tree`、`--namespace`、`--super-prefix` 各带一个值（值可以带单引号、双引号，可以带反斜杠转义）；别的不带值的长选项，或者写成 `--选项=值`——然后是名单里的子命令。你可以用它，也可以写得更好，以情形为准。`gh` 那一条不变。两行后面的注释照旧。
2. `test/config.test.ts` 里钉着模板那两条正则的四处跟着换：`VALID_TOML` 里 `[agent.reviewer]`、`[agent.tester]` 的 `bash_deny` 两行；`has the reviewer agent of SPEC 3.1, with Write/Edit for scratch experiments`、`has the tester agent of SPEC 16.10` 两条用例里 `toEqual` 的 `bash_deny`。只换正则那一个字符串，其余每一项不动。
3. 不改别的文件。R1 查过：不动 `src/`（分段在 `src/runner/claude.ts`，这一批不碰它）；`test/runner-claude.test.ts` 里用模板配置的钩子做断言的两组（`runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)` 和 v046-b67 那一组）拒绝和放行的命令都不带全局选项，也不是 `switch`、`clean`，照旧成立。已有断言除第 2 条点名的四处外一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `templates/collie.toml`、`test/config.test.ts`。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改；这一批没有新函数，不加单元测试。`.collie/collie.toml` 你不能改（本项目配置里的那两行由 R1 在这一批通过之后照模板改）。
你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b73` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`）；改 `src/` 下任何文件
- 把 `restore`、`fetch`、`pull`、`ls-remote`、`log`、`status` 加进名单；去掉名单里原有的任何一个子命令；改 `gh` 那一条
- 为了让测试过而删除或跳过任何测试；改写第 2 条点名之外的任何断言
- 新增依赖

## v046-b74 `git push` 的时限不能漏传；宽限之后的 `SIGKILL` 有用例守（带情形）

优先级：137　依赖：v046-b68

v046-b68 的 reviewer 做实验查出三处验收测试守不住的地方（SPEC 14.54）：宽限之后发 `SIGKILL` 的那一段拿掉，验收测试照旧全过；`src/run.ts` 里裁定推送之外的 6 处、`src/follow.ts` 里分叉之后再推的那一处，拿掉时限实参也没有用例红。
后两处不逐处补用例，改成让漏传编译不过：`push` 的时限参数从可选改成必填，少传一处就是类型错误。第一处由这一批的 [保持] 情形守住。
按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b74/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 在 `src/git.ts` 导出的 `push` 上少传时限的一次调用（只有 `cwd`、`remote`、`branch` 三个实参）：这一处调用类型检查报错；带上了第 4 个实参的同一次调用没有错误。用 `typescript` 包的 API 在测试里对 `src/git.ts` 加这样一段调用做一次类型检查，断言诊断里指向这一处调用的错误至少有一条，指向带时限那一次的错误一条都没有
- K1 [保持] 远端助手忽略 `SIGTERM`（`ext::` 外部助手在 `git-receive-pack` 那一支 `trap '' TERM` 之后一直循环不返回）：`push(工作目录, 'origin', 'main', 200)` 很快带着写明超时的错误返回；返回之后几秒内（宽限是 `src/git.ts` 里的常量，2000 毫秒；等待按它另加余量），命令行里带这个助手路径的进程一个都不剩。把宽限之后发 `SIGKILL` 的那一段拿掉，这条用例必须失败

接口：
- `src/git.ts` 导出的 `push`、`GitError`；宽限的时长是 `src/git.ts` 里的常量 `PUSH_KILL_GRACE_MS`（2000 毫秒），测试里的等待按它另加余量，不要写死成比它短的数
- 搭本地裸仓库和让推送挂住的外部助手：照 `test/acceptance/v046-b68/` 里 S1、S3 的搭法（它的 `MAP.md` 里写了）；找残留进程照那一条 S3 的办法（在 `/proc` 里找命令行带沙箱目录的进程）
- 类型检查用 `typescript` 包的 API（已经是开发依赖，不新增）

条目：
1. 读 SPEC 16.44 与 16.49。`src/git.ts` 的 `push`：第 4 个参数 `timeoutMs` 从可选改成必填（`timeoutMs: number`）；「没给时限就直接推」的那一支删掉。`src/` 里现有的 9 处调用（`src/run.ts` 7 处、`src/follow.ts` 2 处）都已经带了实参，一处都不用动，也不许改。
2. 超时之后的做法不变（12.1、16.44）：对子进程的进程组先发 `SIGTERM`，宽限之后发 `SIGKILL`；错误信息写明是超时和时限；推送失败的记账、补推、`follow` 的两处都不变。
3. 不改别的文件，不改 `push` 返回与抛出的错误的形状。R1 查过：`test/`、`scripts/` 里没有用例直接调用 `push`；`test/acceptance/v046-b68/` 里 S1、S3、S4 和 `keep.test.ts` 的 7 条走的是 `collie run`、`follow`，或者直接调 `push(…, 200)`，照旧成立。已有断言一条都不改。
   别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/git.ts`。`src/` 下别的文件一个都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。可以给改动的内部函数补单元测试，放在对应的现有测试文件里，只加不改，在「偏离或疑问」里逐条列出（不算证据）。
你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b74` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/git.ts` 之外的 `src/` 文件
- 改宽限的时长、信号的次序、`push_timeout_secs` 的缺省值；改推送失败之后的记账与补推
- 让任何一处调用回到不带时限；新增依赖（`typescript` 已经是开发依赖）
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 测试里访问网络、用真实远端；在系统临时目录里留下仓库、助手脚本和进程

## v046-b70 测试补硬（七）：`follow` 的 `end` 那一行；`reviewer-isolation` 的组名（只改测试）

优先级：135　依赖：v046-b63, v046-b62

两处小的（SPEC 14.52、16.46）。v046-b63 给「收工」那一行和 `notify_*` 两圈的行补了用例，`end` 那一圈的动作行（`follow: action=end at=…`）还是没有用例守：拿掉时间、甚至整行不打印，全量测试照样全过。
v046-b62 之后模板里 reviewer 的工具带 `Write`、`Edit`，`test/reviewer-isolation.test.ts` 的组名 `reviewer-isolation: no write capability` 已经不对了。这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.46。`test/follow.test.ts` 加一条用例，`describe` 的标题是 `follow end action line is printed and timed before 收工 (v046-b70)`：`docs/ops/next.md` 是「收工」（`handledBase` 已经等于基准提交，所以这一圈的动作是 `end`），注入的时钟从一个固定的时刻起算；输出里有一行以 `follow: action=end at=` 开头、后面是那一刻的 ISO 时间，它的下一行恰好是 `follow: 收工`。把 `src/follow.ts` 里打印动作行那一句拿掉、或者只让 `end` 那一圈不打印，这条用例必须失败。
2. `test/reviewer-isolation.test.ts`：`describe('reviewer-isolation: no write capability', …)` 的组名改成说清现在的样子（比如 `reviewer-isolation: write tools only for the scratch worktree`）；组里的用例和断言一条不动。
3. 只加不改（第 2 条只改一个组名）：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/follow.test.ts` 里没有用例断言 `action=end`；那个组名在别的测试文件里没有被引用。

本批次只改 `test/follow.test.ts`、`test/reviewer-isolation.test.ts`。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/follow.test.ts test/reviewer-isolation.test.ts` | exit 0 |
| 新的一条用例在 | `grep -qF "follow end action line is printed and timed before 收工 (v046-b70)" test/follow.test.ts` | exit 0 |
| 旧的组名不在了 | `! grep -qF "reviewer-isolation: no write capability" test/reviewer-isolation.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改这两个文件之外的文件
- 改写或删去任何已有断言（改一个 `describe` 的组名不算）；把新用例写成永远通过的
- 新增依赖

## v046-b71 测试补硬（八）：`progress.md` 的完整标题；固定版本目录的两处（只改测试）

优先级：136　依赖：v046-b65, v046-b66

三处小的（SPEC 14.53、16.47），都是 reviewer 做实验查出来的。v046-b65 的 S4 只断言 `progress.md` 的标题里有「reviewer 未跑」、没有「reviewer 原判」，把规则号去掉也不红。
v046-b66 没有守住「固定版本解析不了时当不完整」那一句，`git worktree list` 那条断言单独逼不红。实现都对，这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.41 与 16.47。`test/progress.test.ts` 加一条用例，`describe` 的标题是 `progress title for a skipped reviewer is exact (SPEC 16.41, v046-b71)`：`renderEntry` 渲染一个 `reviewerSkipped: true`、结论被规则 9 降成 FIX 的条目，标题恰好是 `### <批次> · <运行> · FIX（reviewer 未跑，规则 9 降级）`（整行相等；条目的搭法照这个文件里已有的那条「reviewer 原判 PASS，规则 6 降级」的用例）。把 `src/progress.ts` 里的规则号去掉、或者改回「reviewer 原判」，这条用例必须失败。
2. 读 SPEC 16.34 里 v046-b57 那一段与 16.47。`test/follow.test.ts` 加两条用例，`describe` 的标题是 `pinned dir: unresolvable sha is not intact; worktree list has one entry (SPEC 16.34, v046-b71)`，搭法照 v046-b66 加的那一组：
   - 先让 `follow` 建出固定版本目录；把 next.md 的「固定版本」换成一个解析不出来的字符串（比如 `deadbee`），换一个基准提交跑一轮：`follow` 没有复用它——那个目录被删掉了，重建失败，走「固定版本目录准备失败」的通知与退避。把 `src/follow.ts` 里「解析不了」那一支改成直接复用，这条用例必须失败。
   - 目录完好的一轮（不重建）跑完之后，`git worktree list --porcelain` 里固定版本目录只登记一次，同一个前缀（`collie-r2-<项目名>-<sha12>`）下没有别的条目。
3. 只加不改：不改任何已有断言（v046-b66 加的那三条也不改），不动 `src/` 下任何文件。R1 查过：`test/progress.test.ts` 里没有带 `reviewerSkipped` 的条目；`test/follow.test.ts` 里没有「固定版本解析不了」的用例。

本批次只改 `test/progress.test.ts`、`test/follow.test.ts`（只加用例）。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/progress.test.ts test/follow.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "progress title for a skipped reviewer is exact (SPEC 16.41, v046-b71)" test/progress.test.ts && grep -qF "pinned dir: unresolvable sha is not intact; worktree list has one entry (SPEC 16.34, v046-b71)" test/follow.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件；改这两个文件之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 在系统临时目录里留下固定版本目录；新增依赖

## v046-b77 eslint 对验收测试不查「多余的断言」（不带情形）

优先级：138　依赖：v046-b31, v046-b68

第四十五次队列里 v046-b74 被拦，主分支的 `npm run lint` 从 `77c989f` 起是红的：`push` 的时限参数改成必填之后，`test/acceptance/v046-b68/new.test.ts` 里一处 `as unknown as PushWithTimeout` 成了「多余的断言」，`@typescript-eslint/no-unnecessary-type-assertion` 报错（SPEC 14.56、16.52）。
验收测试写在实现之前，红检查的静态检查在实现之前的树上跑，那时这样的断言是必要的；实现之后它变多余，而验收测试进了受保护的目录，测试 agent 不能回来改。这一条规则对 `test/acceptance/` 下的验收测试关掉。
基线的 lint 红着的时候带情形的批次过不了测试 agent 那一步（静态检查在只多了验收测试的树上跑），所以这一批不带情形、排在待跑批次的最前面。

条目：
1. 读 SPEC 16.52。`eslint.config.js` 里加一段覆盖：`files` 是 `test/acceptance/**/*.test.ts`，`rules` 里 `@typescript-eslint/no-unnecessary-type-assertion` 设成 `'off'`；别的规则、别的段都不动。那一段上面写两行注释说明原因（实现之后断言变多余；验收测试受保护，测试 agent 不能回来改；SPEC 16.52）。它放在文件里对 `test/**/*.ts` 的那一段之后（后写的覆盖先写的）。
2. `test/invariants.test.ts` 加一条用例守着这段覆盖，标题是 `eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)`：对 `test/acceptance/v046-b68/new.test.ts` 这样的路径，这条规则算出来是关的；对 `test/git.test.ts`，这条规则是开的。实现办法由你定（ESLint 的 API，或者读 `eslint.config.js` 的文本）。把那一段覆盖删掉，或者把它的 `files` 改成别的，这条用例必须失败。
3. 不改别的文件，不改别的规则。R1 查过：`eslint.config.js` 里对 `test/**/*.ts` 已有一段只关两条规则（`no-magic-numbers`、`no-restricted-syntax`），照旧；`test/invariants.test.ts` 里提到 `eslint.config.js` 的用例只查它列在受保护清单里，不受影响；`test/backlog.test.ts`、`test/batch-authorisation.test.ts`、`test/evidence.test.ts` 里的 `eslint.config.js` 只是受保护路径的字面量，不读它的内容。已有断言一条都不改。

本批次只改 `eslint.config.js`、`test/invariants.test.ts`（只加一条用例）。`src/` 下一个文件都不改；`vitest.config.ts`、别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这条覆盖在 | `grep -qF "test/acceptance/**/*.test.ts" eslint.config.js && grep -qF "no-unnecessary-type-assertion" eslint.config.js` | exit 0 |
| 新的一条用例在 | `grep -qF "eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)" test/invariants.test.ts` | exit 0 |

可改的受保护路径：
- eslint.config.js

额外禁止：
- 关掉 `test/acceptance/` 以外任何文件的这条规则；关掉别的任何规则；删改已有的段
- 改动点名的 `eslint.config.js` 之外的受保护路径；改 `src/` 下任何文件；改 `vitest.config.ts`
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 新增依赖

## v046-b76 测试补硬（九）：给 v046-b74 已在主分支上的做法补两处测试（只改测试）

优先级：139　依赖：v046-b68

v046-b74 的代码已在主分支上（`push` 的时限参数必填，`77c989f`），批次被拦，它的验收测试随收尾拿掉了（SPEC 14.56）。它本来要守的两处现在没有用例：宽限之后发 `SIGKILL` 的那一段；`timeoutMs` 必填。实现都对，这一批只写测试，不带情形（情形会全是 [保持]）。依赖写 v046-b68 而不是 v046-b74：被拦的批次是 `blocked`，依赖它的批次选不中。

条目：
1. 读 SPEC 16.44 与 16.49。`test/git.test.ts` 加一条用例，标题是 `push: a helper that ignores SIGTERM is gone shortly after the grace (SPEC 16.49, v046-b74)`：搭一个本地裸仓库和一个 `ext::` 外部助手，助手在 `git-receive-pack` 那一支 `trap '' TERM` 之后一直循环不返回（搭法照 `test/acceptance/v046-b68/` 的 S1、S3 和它的 `MAP.md`）；`push(工作目录, 'origin', 'main', 200)` 很快带着写明超时的错误返回；返回之后几秒内（宽限是 `src/git.ts` 里的常量 `PUSH_KILL_GRACE_MS`，2000 毫秒；等待按它另加余量），在 `/proc` 里找命令行带这个助手路径的进程，一个都不剩。用例结束时把可能残留的进程杀掉、临时目录删掉。把 `src/git.ts` 里宽限之后发 `SIGKILL` 的那一段拿掉，这条用例必须失败。
2. `test/invariants.test.ts` 加一条用例，标题是 `src/git.ts push takes a required time limit (SPEC 16.49, v046-b74)`：读 `src/git.ts` 的文本，`export async function push(` 的参数表里 `timeoutMs` 是必填的（有 `timeoutMs: number`，没有 `timeoutMs?`），函数体里没有 `timeoutMs === undefined` 那一支。把 `timeoutMs` 改回可选，这条用例必须失败。
3. 只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/git.test.ts` 没有引入 `push`，也没有带 `SIGTERM`、`SIGKILL` 的用例；`test/invariants.test.ts` 里读 `src/git.ts` 的两条只查 `push` 有没有导出和 `GIT_OPTIONAL_LOCKS`，没有查参数表。

本批次只改 `test/git.test.ts`、`test/invariants.test.ts`（只加用例）。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/git.test.ts test/invariants.test.ts` | exit 0 |
| 新的两条用例在 | `grep -qF "a helper that ignores SIGTERM is gone shortly after the grace" test/git.test.ts && grep -qF "src/git.ts push takes a required time limit" test/invariants.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 让助手的进程或临时目录留在机器上；依赖真实远端、访问网络
- 新增依赖
## v046-b75 `collie init` 把三份手册带过去（带情形）

优先级：140　依赖：v046-b73

到现在 `collie init` 只生成 `.collie/collie.toml`、`.collie/batches/` 和 `.gitignore` 的几行，不生成三份手册；三个角色运行时把仓库里的 `AGENT-worker.md`、`AGENT-tester.md`、`AGENT-reviewer.md` 当系统提示词读（`src/roles/` 下三个角色各自的 `*_MANUAL` 常量），别的项目要用 Collie，得有人把手册带过去（SPEC 14.47、16.50）。
这一批让 `collie init` 从运行它的那份 Collie 的仓库根目录把三份手册抄到目标仓库的根目录，为拿一个外部项目试跑做准备。手册本身是 R1 的文档，这一批不动它们。
按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b75/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 一个新建的 git 仓库（没有 remote），根目录没有 `AGENT-*.md`：`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 0；根目录下多了 `AGENT-worker.md`、`AGENT-tester.md`、`AGENT-reviewer.md` 三个文件，和运行这份 cli 的 Collie 仓库根目录下的同名文件逐字节相同；`.collie/collie.toml`、`.collie/batches/`、`.gitignore` 照旧生成；输出里 `created .collie/collie.toml for widgets (https://github.com/acme/widgets)` 那一行不变，后面每个手册各一行 `created AGENT-<角色>.md`
- S2 [新] 根目录原来就有 `AGENT-worker.md`、内容是自己写的：`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 0，那个文件的内容一个字节不变，输出里有一行 `left AGENT-worker.md (already exists)`，另外两份生成；之后带上 `--force` 再跑一次（配置已存在），那个文件还是不变
- S3 [新] 手册目录里缺一份（只有 `AGENT-worker.md`、`AGENT-tester.md`；手册目录由 `CliDeps` 的 `manualsDir` 指定）：`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 1，输出里写着缺的是 `AGENT-reviewer.md`；`.collie/`、`.gitignore` 都没有被写，根目录也没有多出手册
- K1 [保持] 配置那一段的做法不变：`.collie/collie.toml` 已存在又没带 `--force`，退出码 1、输出里有 `already exists`，什么都不写（手册也不写）；origin 不是 GitHub 的地址又没给 `--repo`，退出码 1、输出里有 `pass --repo <url>`，什么都不写；origin 是 GitHub 的 ssh 地址时转成 https 地址；`.gitignore` 里已有的行不重复

接口：
- `src/cli.ts` 导出的 `main` 和 `CliDeps`；`manualsDir?: string` 是这一批新加的可选字段（测试钩子），现在 `CliDeps` 上还没有：测试里把它放进不带标注的常量，经 `as unknown as Partial<CliDeps>` 交给 `extra`（手册第 2 节的办法）。缺省的手册目录是 `src/cli.ts` 所在目录的上两级，和 `src/cli.ts` 里 `TEMPLATE` 的取法同一个根
- 调用的办法照 `test/cli.test.ts` 里 `init` 的三条用例：`Sandbox` 的 `box.cli(['init', …], undefined, extra)`，`extra` 就是往 `CliDeps` 里加字段（`Sandbox` 在 `test/support/sandbox.ts`）
- 三个文件名和角色的对应关系见 `src/roles/worker.ts`、`src/roles/tester.ts`、`src/roles/reviewer.ts` 里各自的 `*_MANUAL` 常量；这一批要什么见 16.50

条目：
1. 读 SPEC 16.50。`src/cli.ts` 的 `init`：动手写任何东西之前，必须先确认手册目录里三份手册都在（文件名用 `src/roles/` 里那三个 `*_MANUAL` 常量，不要另写一遍字面量）；缺哪一份就往 `deps.err` 输出一行、写明缺的是哪一份，以退出码 1 结束，配置、`.gitignore`、手册一样都不写。手册目录缺省是运行这份 cli 的 Collie 仓库的根目录；`CliDeps` 加一个可选的 `manualsDir?: string`，给了就用它。
2. 写完配置和 `.gitignore` 之后，把三份手册逐个抄到目标仓库的根目录（`deps.cwd`）：那里已经有同名文件的，一个字节不动（带不带 `--force` 都一样，`--force` 只管配置）；没有的才写，内容和源文件逐字节相同。输出：`created .collie/collie.toml for …` 那一行不变，每个手册后面各占一行：`created AGENT-worker.md` 或 `left AGENT-tester.md (already exists)`（文件名用常量拼）。
3. 不改别的：不动 `templates/collie.toml`、三份手册本身、`.gitignore` 的规则、别的命令。R1 查过：`test/cli.test.ts` 里 `init` 的三条用例断言的是退出码、配置内容、`.gitignore` 的行和输出里的片段，这一批之后照旧成立；别的测试文件里没有调用 `collie init` 的用例（其余的 `init` 都是 `git init`）。
   已有断言一条都不改。别的现有用例因为本批次的新行为而失败时：只许做新行为直接要求的最小改动，在「偏离或疑问」里逐条列出原断言与现断言；拿不准是不是新行为直接要求的，才停下不改，写明是哪一条。

本批次只改 `src/cli.ts`。`src/` 下别的文件一个都不改；`templates/`、三份手册（受保护路径）你不能改；别的测试文件、`test/acceptance/` 下的文件你不能改。可以给改动的内部函数补单元测试，放在 `test/cli.test.ts`，只加不改，在「偏离或疑问」里逐条列出（不算证据）。
你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b75` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `AGENT-*.md`）；改 `templates/collie.toml`；改 `src/cli.ts` 之外的 `src/` 文件
- 覆盖目标仓库里已有的手册（`--force` 也不许）；在缺手册时照样生成配置
- 改动配置、`.gitignore` 的现有做法；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 测试里访问网络；把生成的文件留在仓库里

## v046-b78 测试补硬（十）：`push` 的时限没有默认值；`collie init` 的复制源、缺多份、不写的路上没有手册（只改测试）

优先级：141　依赖：v046-b76, v046-b75

第四十六次队列里 reviewer 写了 4 条 `test_gaps`（SPEC 14.57）。v046-b76 加的那条「时限必填」只查参数表里有没有 `timeoutMs: number`：写成带默认值的 `timeoutMs: number = 120000,`，或者写成 `timeoutMs: number | undefined`，用例照过、类型检查也照过，真有一处调用漏传实参就没人守。
v046-b75 的验收测试没有把「从 `manualsDir` 抄」和「从 Collie 根抄」区分开；缺两份以上手册时每份各报一行，没有用例；「什么都不写」的两条路上只拿一份手册当证物。
实现都对，这一批只写测试，不带情形（情形会全是 [保持]）。

条目：
1. 读 SPEC 16.49。`test/invariants.test.ts` 加一条用例，标题是 `src/git.ts push: the time limit is exactly number, with no default (SPEC 16.49, v046-b78)`：读 `src/git.ts` 的文本，`export async function push(` 的参数表里 `timeoutMs` 这一个参数的类型就是 `number`——没有问号、没有默认值、没有并上别的类型、参数名就是 `timeoutMs`。做法由你定；一种做法是取参数表里从 `timeoutMs` 到下一个逗号（或参数表末尾）的那一段，去掉空白之后必须等于 `timeoutMs:number`。
   把 `src/git.ts` 的那一个参数改成下面四种写法，这条用例都必须失败：`timeoutMs?: number,`；`timeoutMs: number = 120000,`；`timeoutMs: number | undefined,`；换一个参数名。现在的写法（`timeoutMs: number,`）必须通过。
   v046-b76 加的那条用例（`src/git.ts push takes a required time limit (SPEC 16.49, v046-b74)`）不动，它的断言一条不改。
2. 读 SPEC 16.50。`test/cli.test.ts` 加两条用例，各测 `collie init` 抄手册的一处：
   - 标题 `init copies the manuals from manualsDir, not from the Collie root (SPEC 16.50, v046-b78)`：`manualsDir` 里三份手册都是自己写的内容（不要抄 Collie 根下的），`collie init --repo https://github.com/acme/widgets --name widgets` 退出码 0，目标仓库里三份手册和 `manualsDir` 里的逐字节相同。把 `src/cli.ts` 里复制手册的来源从 `manualsDir` 换成 Collie 的根目录，这条用例必须失败。
   - 标题 `init names every missing manual, one line each, and writes nothing (SPEC 16.50, v046-b78)`：`manualsDir` 里只有 `AGENT-worker.md`，同一个命令退出码 1；输出里报缺手册的行正好两行，一行写着 `AGENT-tester.md`，一行写着 `AGENT-reviewer.md`；`.collie/`、`.gitignore`、三份手册都没有被写。把 `src/cli.ts` 改成只报缺的第一份，这条用例必须失败。
3. 读 SPEC 16.50。`test/cli.test.ts` 加一条用例，标题 `init writes no manual on the paths that write nothing (SPEC 16.50, v046-b78)`：`collie init` 什么都不写就退出的两条路上，三份手册也都没有写——目标仓库里 `.collie/collie.toml` 已存在又没带 `--force`（退出码 1，输出里有 `already exists`）；origin 不是 GitHub 的地址又没给 `--repo`（退出码 1，输出里有 `pass --repo <url>`）。
   第一条路上那个已有的 `.collie/collie.toml` 内容没有变；两条路上根目录都没有多出 `AGENT-` 开头的文件。把 `src/cli.ts` 里抄手册的那一段挪到这两项检查之前，这条用例必须失败。
   只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/` 下（`test/acceptance/` 除外）提到 `manualsDir` 的用例没有；`test/cli.test.ts` 里 `init` 的三条用例不断言手册；读 `src/git.ts` 参数表的用例只有 v046-b76 加的那一条。
   目标仓库：`Sandbox` 的 `box.root` 里本来就带着 `AGENT-worker.md`、`AGENT-reviewer.md`（`test/support/sandbox.ts` 放进去给角色读的），不能拿它断言手册。照 `test/acceptance/v046-b75/new.test.ts` 的 `freshRepo`，在 `box.dir` 下另 `git init` 一个目录，经 `extra.cwd` 交给 `main`；`manualsDir` 直接写进 `extra`。

本批次只改 `test/invariants.test.ts`、`test/cli.test.ts`（只加用例）。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/invariants.test.ts test/cli.test.ts` | exit 0 |
| 新的四条用例在 | `grep -qF "the time limit is exactly number, with no default (SPEC 16.49, v046-b78)" test/invariants.test.ts && grep -qF "init copies the manuals from manualsDir, not from the Collie root" test/cli.test.ts && grep -qF "init names every missing manual, one line each, and writes nothing" test/cli.test.ts && grep -qF "init writes no manual on the paths that write nothing" test/cli.test.ts` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 测试里访问网络；把生成的文件留在仓库里
- 新增依赖

## v046-b79 测试补硬（十一）：`push` 等的是传进来的时限；`test/notify.test.ts` 不往系统临时目录留目录（只改测试）

优先级：142　依赖：v046-b76, v046-b78

第四十七次队列之后操作员查出的两处（SPEC 14.58），不是 v046-b78 的缺口，是测试套件自己的。
`push` 的参数写法从 v046-b78 起有用例守了，可「传进来的时限是多少就等多少」只有很松的界：把 `src/git.ts` 里 `setTimeout` 的时长改成 `Math.max(timeoutMs, 5000)`，全量测试照样过。
`test/notify.test.ts` 每条用例都新建一个 `notify-test-*` 临时目录，从来不删，每跑一遍全量多 7 个。实现都不动，这一批只写测试，不带情形。

条目：
1. 读 SPEC 16.44。`test/git.test.ts` 加一条用例，标题是 `push: the time limit given is the limit used (SPEC 16.44, v046-b79)`：挂一个忽略 `SIGTERM` 的助手（搭法照同一个文件里 v046-b76 加的那条用例；助手脚本、找进程和杀进程的函数用文件里现成的，那一条已经给仓库加过 `origin`，注意别重复加），
   调用 `push(工作目录, 'origin', 'main', 300)`，记下从调用到它带着写明超时的错误返回过了多少毫秒。这段等待必须不少于 200 毫秒、不超过 3000 毫秒。用例结束时把可能残留的进程杀掉。
   把 `src/git.ts` 里 `setTimeout` 的时长改成 `Math.max(timeoutMs, 5000)`，这条用例必须失败；改成 `timeoutMs / 1000`，也必须失败。现在的写法必须通过（R1 量过：时限 300 毫秒，303 毫秒返回）。
2. 读 `test/config.test.ts` 第 338～348 行的做法，照它改 `test/notify.test.ts`：每条用例新建的临时目录（`mkdtempSync(join(tmpdir(), 'notify-test-'))`）必须记下来，在 `afterEach` 里删掉，用例失败时也删。已有的断言一条不改。跑完这一个文件，系统临时目录里不许多出 `notify-test-*` 目录。
3. 只加不改：不改任何已有断言（第 2 条只许加清理），不动 `src/` 下任何文件。R1 查过：`test/git.test.ts` 里带 `SIGTERM` 的用例只有 v046-b76 加的那一条，它只看错误信息和助手进程最后没了没有，不看等了多久；`test/` 下提到 `notify-test-` 的只有 `test/notify.test.ts` 自己；没有用例或不变量守着「测试不往系统临时目录留东西」。

本批次只改 `test/git.test.ts`、`test/notify.test.ts`。`src/` 下一个文件都不改；别的测试文件、`test/acceptance/` 下的文件你不能改。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/git.test.ts test/notify.test.ts` | exit 0 |
| 新的一条用例在 | `grep -qF "push: the time limit given is the limit used (SPEC 16.44, v046-b79)" test/git.test.ts` | exit 0 |
| 跑完 `test/notify.test.ts`，系统临时目录里没有新留下的目录 | `npm test -- test/notify.test.ts && [ -z "$(find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'notify-test-*' -newer package.json -print -quit)" ]` | exit 0 |

额外禁止：
- 改动任何受保护路径；改 `src/` 下任何文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 测试里访问网络；把生成的文件留在仓库里、系统临时目录里
- 新增依赖

## v046-b80 批次授权的范围加上别的批次的旧验收测试文件（带情形）

优先级：143　依赖：v046-b34

「可改的受保护路径」现在只认 `.github`、`.github/` 下的路径、`eslint.config.js`、`vitest.config.ts`（SPEC 16.21）。所有者 2026-12-14 定（D22，甲）：再加一类，别的批次的旧验收测试文件。起因是 D20 的批次要给运行器的选项加一个键，v046-b69 的一条验收测试把键钉死了，而那个文件在受保护目录里，没有哪个角色能改（SPEC 14.60）。做法：R1 在条目里点名那个文件，由 worker 只改条目点名的断言，R2 按授权记行数，reviewer 核对；批次不能点名自己那一批的验收测试（16.56）。按新流程走：下面的「情形」先由测试 agent 写成验收测试，放在 `test/acceptance/v046-b80/`；你只写实现，不能改那个目录。

情形：
- S1 [新] 一个批次（id 是 `v99-b01`）的「可改的受保护路径」写着两项：`test/acceptance/v046-b69/keep.test.ts`、`eslint.config.js`：`parseBacklog` 读得出来，这一批的 `allowed_protected` 恰好是这两项，次序照写的。换成只写 `test/acceptance/v046-b69/new.test.ts`：同样读得出来，`allowed_protected` 恰好是它
- S2 [新] 批次的 id 是 `v99-b01`，它的「可改的受保护路径」写着 `test/acceptance/v99-b01/keep.test.ts`（试一次）或 `test/acceptance/v99-b01/new.test.ts`（再试一次）：`parseBacklog` 抛 `BacklogError`，信息里有这个路径，也有 `a batch cannot authorise its own acceptance tests`
- K1 [保持] 「可改的受保护路径」写着 `.github`、`.github/workflows/ci.yml`、`eslint.config.js`、`vitest.config.ts`：这一批的 `allowed_protected` 恰好是这四项，次序照写的
- K2 [保持] 「可改的受保护路径」写着下面这些，各试一次：`parseBacklog` 抛 `BacklogError`，信息里有那一项——`SPEC.md`；`test/acceptance`；`test/acceptance/v046-b69`；`test/acceptance/v046-b69/MAP.md`；`test/acceptance/v046-b69/other.test.ts`；`test/acceptance/x.test.ts`；`test/acceptance/../v046-b69/keep.test.ts`
- K3 [保持] 一个小仓库的基准提交里有 `test/acceptance/v046-b69/keep.test.ts`（三行）和 `SPEC.md`，之后的一个提交只给前者加了一行：`collectEvidence` 的输入里 `allowedProtected` 是这个文件时，返回值里 `evidence.spec_diff_lines` 是 0，返回值顶层的 `authorizedDiffLines` 是 1
- K4 [保持] 同 K3，但那一个提交还给 `SPEC.md` 加了一行：`evidence.spec_diff_lines` 是 1，顶层的 `authorizedDiffLines` 是 1

接口：
- `src/backlog.ts` 导出的 `parseBacklog`、`BacklogError`；带「可改的受保护路径」那一小节的最小 backlog，照 `test/backlog.test.ts` 里 `backlogAllowedProtected` 的写法（`test/acceptance/v046-b34/new.test.ts` 里也有一份）
- 可以点名的旧验收测试文件只有两种写法：`test/acceptance/<批次>/new.test.ts`、`test/acceptance/<批次>/keep.test.ts`；`<批次>` 是由字母、数字、连字符组成的批次的 id，不是本批次的 id
- `src/evidence.ts` 导出的 `collectEvidence`，输入里可以带 `allowedProtected: string[]`；小仓库、git 身份、配置、`fetch` 替身和调用照 `test/evidence.test.ts` 的 `collect`（`templateConfig()` 的配置、回空 CI 列表的 `fetch`）。`evidence` 在返回值里叫 `evidence`，`authorizedDiffLines` 在返回值的顶层

条目：
1. 读 SPEC 16.21、16.56。`src/backlog.ts`：`isAllowablePath` 多认一类——`test/acceptance/<批次>/new.test.ts` 和 `test/acceptance/<批次>/keep.test.ts`，`<批次>` 由字母、数字、连字符组成；已有的三类不变；带 `..`、以 `/` 开头、带 `*` 或 `?` 的照旧一律先拒掉。
   `validateAllowedProtected` 对每一项先查它是不是本批次自己的验收测试文件（`<批次>` 等于这个批次的 id）：是就抛 `BacklogError`，信息里有那个路径和 `a batch cannot authorise its own acceptance tests`；不是，再照 `isAllowablePath` 查，不行照旧抛 `BacklogError`，信息里有那个路径，并且仍然含 `only .github, paths under .github/, eslint.config.js, vitest.config.ts`（这一段之后可以补上新的一类）。报错里 source、行号、批次号的做法不变。
2. 不改别的文件。`collectEvidence` 不用改：点名的路径本来就从受保护行数里扣掉（16.21），换成验收测试的文件也一样。
   R1 查过：`test/backlog.test.ts` 里被拒的那几个路径（`SPEC.md`、`docs/backlog.md`、`test/acceptance/x.test.ts`、`.collie/collie.toml`、`../x`、`/etc/x`、`.github/*`）新做法下照旧被拒；`test/acceptance/v046-b34/`、`test/batch-authorisation.test.ts`、`test/task-envelope.test.ts` 里没有断言写死了报错信息的后半段——R1 把这个改动打进副本跑过，全量 1909 条全过。已有断言一条都不改。

本批次只改 `src/backlog.ts`。可以补单元测试，放在 `test/backlog.test.ts` 里，只加不改，在「偏离或疑问」里逐条列出（不算证据）。`test/acceptance/` 下的文件你不能改：你认为某条验收测试写错了，停下，照 `AGENT-worker.md` 第 5 节在汇报里写明并列进 `disputed_tests`。

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 本批次的验收测试通过 | `npm test -- test/acceptance/v046-b80` | exit 0 |

额外禁止：
- 改动任何受保护路径（含 `.collie/collie.toml`、`SPEC.md`、`AGENT-*.md`、`test/acceptance/` 下已有的文件）
- 放宽别的路径：`test/acceptance` 或它下面某一批的目录、`MAP.md`、`new.test.ts` 和 `keep.test.ts` 之外的文件名、带 `..` 的写法
- 允许批次点名自己那一批的验收测试；把 `only .github, paths under .github/, eslint.config.js, vitest.config.ts` 这一段拿掉或改写
- 升 `SCHEMA_VERSION`；新增依赖
- 为了让测试过而删除或跳过任何测试；改写任何已有断言
- 为了让验收命令通过而改注释或字面（铁律 26）
- 测试里访问网络；把生成的文件留在仓库里、系统临时目录里
