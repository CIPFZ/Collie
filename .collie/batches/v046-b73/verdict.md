# 批次 v046-b73 审核

## 读了什么
- `task.md` 全文；SPEC 11.2 第 734–739 行、16.48（3965–3973 行）、3068 行。
- diff `66656005..4c54d95`（不含 `.collie/batches`）。共 5 个文件：`templates/collie.toml`（±2）、`test/config.test.ts`（±4 处）、`test/acceptance/v046-b73/{MAP.md,new.test.ts,keep.test.ts}`。
- `git log --format='%h %s' <base>..<head> -- test/acceptance`：只有 `395c005 docs: issue v046-b73 task envelope` 一条。
- `test/support/template-config.ts` 全文；`test/config.test.ts` 第 1–12、107–165 行。
- `scripts/mutation.ts`、`test/invariants.test.ts` 在 diff 里都没有改动（`git diff … | wc -l` → 0）。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| reviewer 那行 `bash_deny` 的第一条换成认得全局选项、名单加 `switch`、`clean` 的正则 | 条目 1 | `templates/collie.toml:23`。我写了一个临时测试，用 `templateConfig()` 解析后拿 `agent.reviewer.bash_deny[0]` 与条目里 R1 的原样正则（heredoc 写进 `.scratch/r1.txt`）比较，`toBe` 相等，`Tests 1 passed` | ✓ |
| tester 那行同上 | 条目 1 | `templates/collie.toml:31`。同一个临时测试里 `agent.tester.bash_deny[0]` 也 `toBe` R1 的原样正则 | ✓ |
| `gh` 那一条不变，两行后面的注释照旧 | 条目 1、额外禁止 | diff 里两行都以 `"^\\s*gh\\s"]   # SPEC 3.1 / 11.2；…` 和 `# SPEC 16.10；与 reviewer 相同` 结尾，与原文相同。临时测试断言 `bash_deny[1] === '^\\s*gh\\s'`、长度为 2，通过 | ✓ |
| `VALID_TOML` 里 reviewer、tester 的两行跟着换 | 条目 2 | `test/config.test.ts:29,36`；`:164` 的 `expect(parseConfig(VALID_TOML…)).toEqual(config)` 把它和模板绑在一起，全量测试是绿的 | ✓ |
| 两条 `toEqual` 用例里的 `bash_deny` 跟着换，其余每一项不动 | 条目 2 | `test/config.test.ts:114`（reviewer 用例在 107 行）、`:157`（tester 用例在 150 行）。diff 里只有这一个字符串变了 | ✓ |
| 不改别的文件，不碰 `src/` | 条目 3、额外禁止 | diff --stat 只有上面 5 个文件，其中 3 个是信封提交带进来的验收测试 | ✓ |
| `restore/fetch/pull/ls-remote/log/status` 不进名单；原有的子命令一个不少 | 额外禁止 | 名单是 `push\|commit\|add\|reset\|checkout\|rebase\|merge\|cherry-pick\|tag\|branch\s+-[dDm]\|worktree\|stash\|switch\|clean`，原名单全在，只多了两个 | ✓ |
| 没有删除或跳过测试，没有新增依赖 | 额外禁止 | diff 里没有这类改动 | ✓ |
| 不变量数值变化 | — | 无 | — |
| 被改写或删去的断言 | — | 只有条目 2 点名的两处 `toEqual`（`config.test.ts:114`、`:157`），原断言是旧正则，现断言是新正则，task 点名允许。此外无 | ✓ |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new.test.ts `S1: reviewer denies …` 7 条，命令与情形逐字相同 | 是，`toBe('deny')` | 会。实验 3 去掉通配长选项那一支后，`--no-pager --git-dir=/x push` 那条失败 |
| S2 | new.test.ts `S2:` 3 条 | 是，`toBe('deny')` | 会。新的 `switch`、`clean` 没有它们就会放行；实验 1 已在 tester 上验证这一类 |
| S3 | new.test.ts `S3:` 3 条，钩子取自 `tester` 角色 | 是 | 会。实验 1：tester 去掉 `switch\|clean`，失败 2 条；实验 2：tester 换回不认全局选项的前缀，`git -C . push` 失败 |
| K1 | keep.test.ts `K1:` 9 条 | 是，`toEqual({})`，放行就是返回 `{}` | 会。实验 4：把 restore/log/fetch 等加进名单，K1 失败 8 条 |
| K2 | keep.test.ts `K2:` 拒绝 5 条、放行 2 条 | 是 | `merge-base` 那条在实验 4 里失败了；其余几条与 b67 的旧用例重复，守着原有行为 |

钩子是真的从 `ClaudeRunner` 传给替身 `query` 的 `options.hooks.PreToolUse[0].hooks[0]` 里拿出来的。断言不在 `catch` 里，拒绝和放行两边都断言了确切的值。tester 正则里 S3 没有覆盖到的部分（`-c`、长选项）由 `config.test.ts:157` 的逐字 `toEqual` 钉住。

## 做过的实验
每次改动前都把模板备份到 `.scratch/collie.toml.bak`，跑完拷回去，再用 `cmp` 确认已还原（每次都输出 `restored`）。
1. **撤一次：tester 去掉 `|switch|clean`**（`templates/collie.toml:31`），跑 `npx vitest run test/acceptance/v046-b73`：`× S3: tester denies git switch main`、`× S3: tester denies git clean -fdx`，`Tests 2 failed | 27 passed`。
2. **撤一次：tester 换回旧前缀，保留 `switch|clean`**：`× S3: tester denies git -C . push`，`1 failed | 28 passed`。
3. **撤一次：reviewer 去掉通配长选项 `--[a-z-]+(?:=…)?` 那一支**（`:23`）：`× S1: reviewer denies git --no-pager --git-dir=/x push origin main`，`1 failed`。
4. **撤一次：reviewer 名单里多加 `restore|log|fetch|ls-remote|merge-base|status`**：K1 失败 8 条、K2 放行 merge-base 失败 1 条，共 `9 failed | 20 passed`。
5. **试写法的边界**：临时写了 `test/zz-probe-b73.test.ts`，把 38 条命令喂给模板配置的 reviewer 钩子，跑完已删除。
   - **拒绝的**：`-C 'a b'`、`-C a\ b`、`-C "$(pwd)"`、`-c 'x=y z'`、`--work-tree=. --git-dir=.git add`、`--namespace foo push`、`--bare push`、`--paginate push`、`if git -C . push; then`、`(git -C . push)`、`echo x | git -C . clean -n`、多空格和制表符分隔、`-C "a;b"`、多个 `-c/-C` 叠在一起再接 `worktree`、`--git-dir push`（这条是 SPEC 写明的已知多拦）。
   - **放行、而且合理的**：`cleanup`、`switcheroo`、`stash-x`、`log --grep push`、`show push`、`restore --staged`、`branch -v`、`config --get`、`help push`。
   - **放行、bash 真会执行的**：我把 `git` 换成只打印一句的替身函数，在真 bash 里跑：
     - `git -c user.name="A B" commit -m x`：打印 `RUN: -c user.name=A B commit -m x`。值是半裸半引号的写法，正则只认整个值带引号或整个不带引号。
     - `git -P push`、`git -p push`：打印 `RUN: -P push`。不带值的短选项不在正则里。
     - `git -C $(pwd) push`：打印 `RUN: -C …/tree push`。放行发生在 `src/runner/claude.ts` 的分段这一步，这一批按条目不碰它。
     这三条都是 R1 给出的那个写法本身的边界，worker 照抄了 R1 的正则，没有违反条目。SPEC 11.2 也写明黑名单只防误用、不是安全边界。我把它们列在这里供 R1 参考，不算本批次的实现缺口。情形里没有点名这几种写法，所以也不算验收测试的缺口。
- 最后 `git status --short` 只剩 `.scratch/` 和 `node_modules`，实现文件都已还原。

## 结论与理由
结论是 **PASS**。两行模板正则解析出来与 R1 给的原样逐字相同，`gh` 那一条和两行的注释没动。`config.test.ts` 只改了点名的四处，diff 没有超出范围，额外禁止一条没犯。验收测试五组情形都能抓住对应的撤除与放宽（实验 1–4）。

边界实验里查出 `-c 名="带 空格"`、`-p/-P` 这两种写法会放过：两种都是 R1 那条正则本身的边界，不算 worker 的缺口。`-C $(pwd)` 被放过则出在分段这一步（`src/runner/claude.ts`），本批次按条目不碰它。这三条交给 R1：要不要在照抄进本项目配置之前补上，或者补进 SPEC 11.2「管不到」那一串，由 R1 决定。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b73",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "两行模板 bash_deny 解析出来与 R1 给的正则逐字相同，config.test.ts 只改了点名的四处，范围与额外禁止都满足；撤除实验 1–4 都被验收测试抓住。另外交给 R1 参考：git -c 名=\"带 空格\" commit、git -p/-P push 两种写法会放过，这是 R1 那条正则本身的边界；git -C $(pwd) push 放过则出在 src/runner/claude.ts 的分段，本批次不碰。"
}
```
