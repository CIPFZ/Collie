# 批次 v046-b60 审核

## 读了什么
- `git log` 和 `git diff d5a774e..65bc8f7 -- . ':(exclude).collie/batches'`：共两个提交，`4cbfe88 docs: issue v046-b60 task envelope`（信封）和 `65bc8f7 runner: …`（worker）。改动的文件有 `src/runner/claude.ts`（+43/-9），`test/runner-claude.test.ts`（+28），`test/acceptance/v046-b60/{MAP.md,new.test.ts,keep.test.ts}`（这三个都在信封提交里）。
- `.collie/batches/v046-b60/task.md` 全文。
- `src/runner/claude.ts:330-420`，这是 `LEADING_KEYWORDS` 和 `splitSimpleCommands` 所在的段落；`:515-555` 是钩子本体。
- SPEC.md 读了 720-735 行（11.2 的黑名单条）和 3627-3634 行（16.37）。
- `templates/collie.toml:23,31` 两行，是 `bash_deny` 的正则。
- 验收测试读了 `new.test.ts` 全文、`MAP.md` 全文，`keep.test.ts` 读了 1-60 行，60-169 行只 grep 了用例名和断言行。
- `git diff -- scripts/mutation.ts test/invariants.test.ts` 没有输出。`git log -- test/acceptance` 只列出信封提交。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 没被引号包住的 `)` 是分界 | 条目 1 | `claude.ts` 分界判断 `if (ch === ';' \|\| … \|\| ch === '(' \|\| ch === ')' \|\| ch === '\n') { finish(); continue; }`，写在引号分支之后 | ✓ |
| 段首关键字后面跟空白时去掉，可以连着出现 | 条目 1 | `const LEADING_KEYWORDS = /^(?:(?:if\|then\|elif\|else\|while\|until\|do\|time\|exec\|\{\|!)\s+)+/;`，在 `finish` 里用：`segments.push(current.trimStart().replace(LEADING_KEYWORDS, ''))`。11 个词与条目一致，`\s+` 和外层的 `+` 也都对 | ✓ |
| `#` 注释：未被引号包住、在段首或前面是空白时，到行尾不算，换行照常分界 | 条目 1 | `if (ch === '#' && wordStart) { const newline = command.indexOf('\n', i); if (newline === -1) break; i = newline - 1; continue; }`。`i = newline - 1` 让换行在下一圈走分界分支。`wordStart` 的维护：`finish` 里置 true，普通字符后 `wordStart = /\s/.test(ch)`，反斜杠和开引号置 false | ✓ |
| 其余不变：`; & \| ( \n` 分界、引号、反斜杠规矩 | 条目 1 | 引号分支和反斜杠分支只多了一句 `wordStart = false`，其它没动 | ✓ |
| 拒绝时的返回和 `tool.denied` 字段不变 | 条目 1、额外禁止 | 钩子 `claude.ts:515-555` 不在 diff 里 | ✓ |
| 正则不改 | 额外禁止 | diff 没碰 `templates/collie.toml`、`.collie/collie.toml` | ✓ |
| tools、allowedTools、disallowedTools、钩子注册条件、worker 选项都不改 | 额外禁止 | diff 里 `src/` 只有 `splitSimpleCommands` 和它上面的常量 | ✓ |
| 引号里的内容不分段，不认 heredoc | 额外禁止 | 引号分支照旧原样追加。K8、K10 通过，下面的实验里 `echo ")" ; git push` 分出 `['echo ")" ', 'git push']` | ✓ |
| 不改别的文件 | 条目 2 | 除 `claude.ts` 外只有 `test/runner-claude.test.ts`，而且只在文件末尾新增一个 describe，外加一行 import | ✓ |
| 受保护路径 | 第 2 节 | `test/acceptance` 只出现在信封提交里 | ✓ |
| 变异清单 | 第 2 节 | `scripts/mutation.ts` 没有改动 | ✓ |
| 不变量数值变化 | — | 无 | ✓ |
| 被改写或删去的断言 | — | 无。`test/runner-claude.test.ts` 只有新增 | ✓ |

## 情形与验收测试
正则是 `^\s*git\s+(…\|stash)(?=\s\|$)`，带前瞻，所以 `git stash)`、`git push)` 这样的段不会被匹配。下表最后一列的结论都在变异实验里验证过。

| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 `(git stash)` | new `S1` | 是：deny，恰好一条 tool.denied，command 是整条命令 | 会（M1） |
| S2 `if…then git push` | new `S2` | 是 | 去掉 `then` 会失败（M8）。`if` 只有单元测试守 |
| S3 `for…do git push` | new `S3` | 是 | 去掉 `do` 会失败 |
| S4 `{ git push; }` | new `S4` | 是 | 去掉 `{` 会失败 |
| S5 `time` 和 `!` | new 的两条 `S5` | 是 | 去掉任一个都会失败 |
| S6 注释行和下一行 | new `S6` | 是 | 拿掉注释处理会失败（M2）。注释吃掉换行时（M7）这条不失败，只有单元测试失败，见下 |
| S7 `echo hi # ; git push` | new `S7` | 是：不 deny，0 条 tool.denied | 会（M2） |
| S8 `case … a) git push` | new `S8` | 是 | 会（M1） |
| S9 `echo $(git push)` | new `S9` | 是 | 会（M1） |
| K1–K6、K8–K10 | keep 中同名用例 | 是 | b55 已有的规矩，这一批没动 |
| K7 `echo a# ; git push` | keep `K7` | 是 | 会（M3） |

S6 守不住 M7（注释连换行一起吃掉）的原因：命令 `# don't do this\ngit push origin main` 的注释在段首，吃掉换行以后 `git push origin main` 仍然留在同一段的开头，照样会被匹配。要让 S6 能抓到 M7，换行之前得有内容，比如 `echo a # x\ngit push`。worker 的单元测试 `'a;# x'` → `['a', '']` 和 `"# don't ; x\ngit push"` → `['', 'git push']` 能抓到它，所以实现有测试守着，只是验收用例本身守不住。

## 做过的实验
每次改动之前都先把 `src/runner/claude.ts` 拷回 `.scratch/claude.ts.bak` 的原样，并用 `cmp` 确认改动确实生效。每个变异都跑同一条命令：`npx vitest run test/acceptance/v046-b60 test/acceptance/v046-b55 test/runner-claude.test.ts`。

**1. 撤一次（变异）**

| 编号 | 改了什么 | 结果 |
|---|---|---|
| M1 | 去掉分界里的 `)` | S1、S8、S9 和单元测试 `treats an unquoted ) …` 失败 |
| M2 | 注释判断改成 `if (false)` | S6、S7 和单元测试失败（`Tests 3 failed \| 121 passed`） |
| M3 | `wordStart = /\s/.test(ch)` 改成恒为 true | K7 和单元测试失败 |
| M4 | 反斜杠分支不再置 `wordStart = false` | 只有单元测试 `echo \\ # ; git push` 失败 |
| M5 | 开引号时不再置 `wordStart = false` | **全部通过（`Tests 124 passed (124)`）** |
| M6 | `finish` 不再置 `wordStart = true` | 只有单元测试 `'a;# x'` 失败 |
| M7 | `i = newline - 1` 改成 `i = newline` | 只有单元测试失败 |
| M8 | 从 `LEADING_KEYWORDS` 里逐个删掉关键词 | 删 `then`/`do`/`time`/`{`/`!`：验收用例失败。删 `if`/`exec`：只有单元测试失败。**删 `elif`/`else`/`while`/`until`：全部通过（各 124 passed）** |

**2. 试写法的边界（在真的 bash 里跑）**

临时文件 `test/zz-scratch/shell.test.ts` 对 28 条命令做对照：一边用 `bash -c 'git(){ echo RAN; }; …'` 看替身有没有被真的执行，一边用 `splitSimpleCommands` 加模板正则算出钩子判不判 deny。有几条命令里 bash 没有执行到 `git push`（`if true; then :; else git push; fi`、`cat <(git push)`、`then ! { git push`），判了 deny 也就是多拦，不算放行。除下面两条外，凡是 bash 真执行了 `git push` 的命令都判了 deny：
- `if false; then :; elif git push; …`、`while git push; do break; done`、`until git push; …`、`{ git push;}`、`if ! git push; …`、`! ! git push`
- `echo "a"# ; git push`、`echo 'a'# ; git push`、`echo "$x"#; git push`、`echo $'a'#; git push`
- `echo a\ #; git push`、`echo \# ; git push`、`echo a # it's\ngit push`、`echo a #"\ngit push`、`echo a\t# x\ngit push`
- `(cd x;git push)`、`case a in (a) git push;; esac`、`echo x |& git push`、`echo $(( 1 )) ; git push`

**两条放行（bash 执行了 `git push`，钩子没拦）：**
- `echo ${x:- #}; git push`：分出来是 `["echo ${x:- "]`。实现是照条目字面做的：`#` 没被引号包住，前面是空白。bash 不把 `${…}` 里面的 `#` 当注释，所以这是条目规矩本身的漏洞，不是实现与条目对不上。
- `time -p git push`：分出来是 `["-p git push"]`。这和 SPEC 16.37「带参数的前缀命令仍管不到」是同一类问题。

**还原**：删掉了 `test/zz-scratch/`，`cmp .scratch/claude.ts.bak src/runner/claude.ts` 输出 same，`git status --short` 只剩 `.scratch/` 和 `node_modules`。

## 结论与理由
条目 1 的三处改动都按条目字面做到了。钩子、正则、事件字段、其余分界和引号规矩都没动。范围只涉及 `splitSimpleCommands`，外加文件末尾新增的单元测试，没有改写或删去任何断言，额外禁止也一条没犯。在真 bash 里的对照，除了条目规矩本身覆盖不到的两种写法，其余全部拦住。所以结论是 **PASS**。

测试有两处守不住，写进 `test_gaps`，等 R1 决定要不要补：
- 开引号时把 `wordStart` 置 false 这一句可以删掉而没有测试失败。
- `elif`、`else`、`while`、`until` 四个关键词从正则里删掉也没有测试失败。

`${x:- #}` 的放行属于规矩层面（SPEC 16.37 本身），在 `reason` 里提给 R1。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b60",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "开引号时置 wordStart = false 这一句没有测试守：删掉它后验收测试与 test/runner-claude.test.ts 全过（124 passed）。被删时 `echo \"a\"# ; git push`、`echo 'a'# ; git push` 会把 `#` 当注释放行，而 bash 会执行 git push（已用替身在真 bash 里确认）。建议加一条情形：`echo \"a\"# ; git push` 应拒绝。",
    "段首关键字 elif、else、while、until 没有任何测试守：从 LEADING_KEYWORDS 里逐个删掉，验收测试与单元测试都全过。S2、S3 只守了 then、do，if、exec 只有 worker 的单元测试守。建议给 `while git push; do break; done`、`until git push; do :; done`、`if false; then :; elif git push; then :; fi`、`if true; then :; else git push; fi` 各加一条拒绝用例。",
    "S6 守不住『注释连换行一起吃掉』：它的注释在段首，吃掉换行后 git push 仍在段首，照样被拒；把 `i = newline - 1` 改成 `i = newline`，只有 worker 的单元测试失败、S6 照过。建议加一条换行前有命令的情形，比如 `echo a # x\\ngit push`：应拒绝。"
  ],
  "reason": "三处改动都按条目字面做到，钩子、正则、事件字段没动，范围只涉及 splitSimpleCommands，没有改写或删去断言。供 R1 参考：按条目的规矩，`echo ${x:- #}; git push` 里的 `#` 会被当成注释，钩子放行而 bash 会执行 git push（bash 不把 ${…} 里的 # 当注释）；`time -p git push` 同样放行，与『带参数的前缀命令管不到』是同一类。这两条都不是实现偏离条目。"
}
```
