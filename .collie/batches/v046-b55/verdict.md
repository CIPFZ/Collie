# 批次 v046-b55 审核

## 读了什么
- `.collie/batches/v046-b55/task.md`（全文）
- `git log` / `git diff --stat` / `git diff d34391e6..4805a323 -- . ':(exclude).collie/batches'`：两次提交。`0cbf4d5 docs: issue v046-b55 task envelope` 放进了 task.md 和 `test/acceptance/v046-b55/` 的三个文件；`4805a32` 只改了 `src/runner/claude.ts`（+48/-1）
- `src/runner/claude.ts:340-383`（新增的 `splitSimpleCommands`）、`src/runner/claude.ts:470-540`（PreToolUse 钩子）
- `SPEC.md:715-726`（11.2 reviewer 的 Bash 命令级黑名单）、`SPEC.md:3463-3467`（16.34 v046-b55 那一段）。另外只 grep 到 `bash_deny` 的几行：`templates/collie.toml:23,31` 和 `.collie/collie.toml:24,32`
- `test/acceptance/v046-b55/MAP.md`、`new.test.ts`、`keep.test.ts`（全文）
- 实验用的命令见「做过的实验」

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 命令先分段，每一段去匹配每一条正则，任何一段匹配任何一条就拒绝 | 条目 1 | `claude.ts:505` `const segments = splitSimpleCommands(command);`；`:507` `if (segments.some((segment) => pattern.test(segment)))`，外层是 `for (const pattern of bashDeny)`。正则顺序在外层，所以 `pattern` 还是第一条匹配到的正则 | ✓ |
| 分界：未被引号包住的 `;`、`&&`、`||`、`|`、`&`、`(`、换行 | 条目 1 | `claude.ts:373` `if (ch === ';' \|\| ch === '&' \|\| ch === '\|' \|\| ch === '(' \|\| ch === '\n')`。`&&` 和 `||` 拆成两次分界，多出一个空段，空段匹配不到正则，不影响结果 | ✓ |
| 单引号、双引号里面的（含反斜杠转义）不算分界 | 条目 1 | `claude.ts:357-371`：单引号态下原样累加，碰到 `'` 才结束；双引号里 `\` 吃掉下一个字符；双引号态原样累加，碰到 `"` 才结束 | ✓（见「结论」里关于引号外反斜杠的说明） |
| 每段去掉开头的空白 | 条目 1 | `claude.ts:374,380` `segments.push(current.trimStart())` | ✓ |
| 拒绝时的返回与 `tool.denied` 字段不变，`command` 是整条命令 | 条目 1、额外禁止 | `claude.ts:509-522`：`event/role/tool/command/pattern` 五个字段和 `permissionDecisionReason` 模板都没动，`command` 还是整条命令那个变量 | ✓ |
| 正则不改 | 条目 1、额外禁止 | diff 没碰任何 toml，`new RegExp(p)` 那一行没改 | ✓ |
| 不改别的文件 | 条目 2 | worker 的提交只动了 `src/runner/claude.ts` | ✓ |
| 受保护路径 | 额外禁止 | `git log -- test/acceptance` 只有信封提交 `0cbf4d5`；toml、SPEC 都没改 | ✓ |
| `tools`/`allowedTools`/`disallowedTools` 的传法；worker 的选项不变 | 额外禁止 | 相关的 diff 只有 hunk `@@ -457,8 +501,10 @@` 里的两行，钩子是否注册的条件（`claude.ts:486-487`）没改 | ✓ |
| 不新增依赖、测试不起真实 runner | 额外禁止 | 没有 import 的变化；R2 记录的依赖变化是 0 | ✓ |
| 变异检查清单 | 第 2 节 | diff 里没有 `scripts/mutation.ts` | 无改动 |
| 不变量数值变化 | — | diff 里没有 `test/invariants.test.ts` | 无 |
| 被改写或删去的断言 | — | worker 没改任何测试文件 | 无 |

另外：worker 把 `splitSimpleCommands` 做成了 `export`。条目里没有要求导出这个函数，但它在同一个文件里，也没有违反任何额外禁止，不算超出范围。

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | `S1: "cd /tmp/x && git push origin main" …` | 是：deny；`tool.denied` 正好 1 条；`command` 是整条命令；`pattern === deny[0]` | 会。E3 去掉 `&` 后失败 |
| S2 | `S2: "npm test; git commit -m x" is denied` | 是 | 会：`;` 不分界时，整条命令开头是 npm，匹配不到 |
| S3 | `S3: two lines …` | 是 | 会：同上，靠换行分界 |
| S4 | `S4: "(cd sub && gh api repos)" …` | 是：deny，并且 `pattern === deny[1]` | **只部分守住。** E3 去掉 `&` 时失败；E2 去掉 `(` 时**照样通过**，因为 `&&` 已经把 `gh api repos)` 分成了单独一段 |
| S5 | `S5: tester hook denies …` | 是 | 会 |
| K1 | `K1: quoted git commands inside echo …` | 是：没有 `hookSpecificOutput` | 双引号那半条守得住。单引号那条 `echo 'git push'` 里没有分界符，E5 关掉单引号状态后照样通过 |
| K2 | `K2: "npm test && git log --oneline \| head -5"` | 是 | 守的是「不误拦」；E1 去掉 `\|` 后照样通过，这条用例本来就不检查 `\|` 是不是分界 |
| K3 | `K3: single commands keep their decisions` | 是：四条 deny，四条不拒绝 | 会 |
| K4 | `K4: deny reason names the first pattern` | 是：逐字比较 | 会 |
| K5 | `K5: worker has no PreToolUse; …` | 是 | 会 |

缺口：`|`（含 `||`）、`(`、单引号里的分界符、双引号里的反斜杠转义，这四处任何一处拿掉，验收测试都不失败（见 E1、E2、E4、E5）。`test/runner-claude.test.ts` 也没有补上这几处。

## 做过的实验
每次改之前先 `cp src/runner/claude.ts .scratch/claude.ts.bak`；每次跑完拷回去并 `cmp`，输出 `restored`。跑的是 `npx vitest run test/acceptance/v046-b55 test/runner-claude.test.ts`，共 98 条用例。

- **E1** `claude.ts:373` 去掉 `ch === '|'` → `Tests  98 passed (98)`。**没有测试失败。**
- **E2** `claude.ts:373` 去掉 `ch === '('` → `Tests  98 passed (98)`。**没有测试失败。**
- **E3** `claude.ts:373` 去掉 `ch === '&'` → `× S1 …`、`× S4 …`，`Tests  2 failed | 96 passed (98)`。守得住。
- **E4** `claude.ts:358` 让反斜杠分支永远不进（`if (false && …)`）→ `Tests  98 passed (98)`。**没有测试失败。**
- **E5** `claude.ts:368` 不再进入单引号状态（只认 `"`）→ `Tests  98 passed (98)`。**没有测试失败。**
- **E6** 去掉 `trimStart()` → `98 passed`。这是等价变异：两条正则都以 `^\s*` 开头，去不去开头空白结果一样，不算缺口。
- **E7 边界试验**，用的是没改过的实现。在 `test/zz-scratch/edge.test.ts` 里直接调 `splitSimpleCommands` 和模板正则，跑完已经删掉。结果：
  - `true || git push`、`ls | gh api x`、`sleep 1 & git stash`、`(gh api repos)`、`npm test\r\ngit stash`、`  \t git reset --hard` → 都是 DENY ✓
  - `echo 'a; git commit'` 分成 `["echo 'a; git commit'"]`，allow ✓
  - `echo "x\"; git commit -m y"` 是一整段，allow ✓（双引号里的转义生效）
  - `echo 'it\'; git push` 分成 `["echo 'it\\'","git push"]`，DENY ✓（单引号里的反斜杠是字面，和 bash 一致）
  - `x && git log | grep push` → allow ✓
  - `echo $(git push)` 分成 `["echo $","git push)"]`，allow。原因是 `)` 不是分界，而 git 那条正则末尾的 `(?=\s|$)` 不接受紧跟的 `)`。按同样的道理，`(cd x && git push)` 这种 push 后面没带参数的写法也拦不住。这是 SPEC 规定的分界表和不改的正则一起造成的，实现按 SPEC 逐字做了。SPEC 11.2 也写明了「只防误用，不是安全边界」，所以不算实现缺口。
- 最后 `git status --short` 只剩 `?? .scratch/` 和 `?? node_modules`，`src/runner/claude.ts` 和备份 `cmp` 一致。

## 结论与理由
条目 1 的每一项都在 `claude.ts:347-382` 和 `:505-507` 里做到了；条目 2 也满足：只改了这一个文件，没有改任何断言，额外禁止一条没犯。实验里没有查出实现和条目、情形对不上的地方。

有一点和 SPEC 字面略有出入：引号外面的反斜杠也会转义下一个字符，所以 `\;` 不算分界。这和 bash 的行为一致，被转义的 `;` 在 bash 里本来就不会再起一条命令，所以不会让该拦的漏过去。我不把它算作缺口。

验收测试有四处守不住：`|`、`(`、单引号里的分界符、双引号里的反斜杠转义，拿掉任何一处都没有测试失败。这些写进 `test_gaps`。结论 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b55",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "未被引号包住的 `|`（含 `||`）是分界：没有用例守着。K2 的 `npm test && git log --oneline | head -5` 里，`|` 后面那段本来就匹配不到；去掉 claude.ts:373 的 `ch === '|'` 后 98 条全过。需要加一条比如 `ls | gh api x` 或 `true || git push` 应当被拒绝",
    "S4 `(cd sub && gh api repos)` 守不住 `(` 是分界：`&&` 已经把 `gh api repos)` 分成单独一段；去掉 `ch === '('` 后 98 条全过。需要加一条不带 `&&` 的比如 `(gh api repos)` 应当被拒绝",
    "K1 的 `echo 'git push'` 里没有分界符，守不住单引号的处理：关掉单引号状态后 98 条全过。需要加一条比如 `echo 'a; git commit'` 不应被拒绝",
    "SPEC 16.34 写明双引号里的反斜杠转义不算分界，但没有用例：让 claude.ts:358 的反斜杠分支失效后 98 条全过。需要加一条比如 `echo \"x\\\"; git commit -m y\"` 不应被拒绝"
  ],
  "reason": "条目 1、2 都做到了，只改了 src/runner/claude.ts，没有违反额外禁止，实验没有查出实现缺口；验收测试有四处拿掉实现也不会失败，列在 test_gaps。另：因为 `)` 不是分界、git 正则末尾要求空白或结尾，`(cd x && git push)` 这种 push 不带参数的写法拦不住，这是 SPEC 16.34 的分界表和不改的正则造成的，供 R1 参考。"
}
```
