# 批次 v046-b63 审核

## 读了什么
- `.collie/batches/v046-b63/task.md`：只读了这一份，本批次的其他信封文件都没读。
- `git log` 和 `git diff 391d7112..7b9c3434 -- . ':(exclude).collie/batches'`：只有一个提交 `7b9c343`，只改了一个文件 `test/follow.test.ts`，新增 123 行，没有删除。
- `test/follow.test.ts:40-70`：`nextWaitMd`、`nextDoneMd`、`createFakeClock` 这几个辅助函数。
- `test/follow.test.ts:150-200`：文件的第一条用例，用来对照新用例的写法。
- `src/follow.ts:880-965`：主循环，其中 `:928` 是动作行，`:956` 是 `follow: 收工`。
- `SPEC.md`：16.40 整节，以及 16.34 里 v046-b56 那段的 3664、3667 行。
- `git diff 391d7112..7b9c3434 -- scripts/mutation.ts test/invariants.test.ts`：输出为空。
- 实验命令见下文。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| describe 标题与条目一字不差 | 条目 1 | 新增段落：`'收工 line stays untimed and notify_* action lines carry the cycle time (v046-b63)'` | ✓ |
| 写法照第一条用例：注入时钟从固定时刻起算，`sleep` 按要求的毫秒数往前拨 | 条目 1 | 新增段落：`const T0 = Date.UTC(2026, 11, 12, 9, 30, 0)`、`createFakeClock(T0)`、`sleep: clock.sleep`。第二条用例的 `sleep` 包装最后一步是 `await clock.sleep(ms)`。`createFakeClock` 在 `test/follow.test.ts:56-65`，里面是 `t += ms`，没有用真实定时器 | ✓ |
| 用例一：next.md 是「收工」时，输出里有一行恰好是 `follow: 收工` | 条目 1 | 断言有 `expect(all).toContain('follow: 收工')` 和 `expect(all[all.length - 1]).toBe('follow: 收工')`。`lines()` 只去掉换行，按整行比较 | ✓（实验 1 证明给这一行加上 at= 会失败） |
| 用例二：先「等所有者裁定」，在注入的 `sleep` 里改写并提交成「收工」；两行动作行各以 ` at=` 加那一圈的 ISO 时间结尾 | 条目 1 | `sleep` 在第 1 次调用时执行 `box.write(... nextDoneMd ...)`、`commitAll`、`push`。断言有 `toBe(\`follow: action=notify_wait at=${cycle1}\`)` 和 `toBe(\`follow: action=notify_end at=${cycle2}\`)`，其中 cycle1 = T0，cycle2 = T0+60s；另外各有一条 `endsWith` | ✓（实验 2、3） |
| 不动 `src/`，只改 `test/follow.test.ts` | 条目 2 / 额外禁止 | diff --stat 里只有这一个文件 | ✓ |
| 不改已有断言 | 条目 2 / 额外禁止 | diff 只在文件末尾 `@@ -2095,3 +2095,126 @@` 处新增，没有 `-` 行 | ✓ |
| 不把用例写成永远通过 | 额外禁止 | 实验 1~3 都让它变红了 | ✓ |
| 不新增依赖 | 额外禁止 | R2 记录的依赖变化是 0 项；diff 里没有 package 文件 | ✓ |
| 变异检查清单 | §2 | `scripts/mutation.ts` 没有 diff | ✓ |
| 不变量数值变化 | — | 无 | — |
| 被改写或删去的断言 | — | 无 | — |

## 情形与验收测试
task 里没有「本批次情形」一节，所以不写这张表。新增的两条用例都确实造出了名字里说的情形：用例一直接是「收工」；用例二先「等所有者裁定」，到第二圈才换成「收工」。

## 做过的实验
动手前把实现备份到 `.scratch/follow.ts.bak`。每做完一个就拷回去，用 `cmp` 确认已还原，再做下一个。

1. **给「收工」那一行加上时间**：把 `src/follow.ts:956` 改成 `` out(`follow: 收工 at=${new Date(nowFn()).toISOString()}\n`) ``，然后运行 `npx vitest run test/follow.test.ts -t "v046-b63"`。
   - 两条用例都失败了，结果是 `Tests  2 failed | 33 skipped (35)`。
   - 失败信息分别是 `AssertionError: expected [ …(3) ] to include 'follow: 收工'` 和 `Received: "follow: 收工 at=2026-12-12T09:32:00.000Z"`。
2. **只让 notify_* 两圈不带时间**：把 `src/follow.ts:928` 改成「遇到 `notify_wait`/`notify_end` 时不输出 at=」，跑同一条命令。
   - 用例二失败，结果是 `Tests  1 failed | 1 passed`。
   - 失败信息是 `Expected: "follow: action=notify_wait at=2026-12-12T09:30:00.000Z" / Received: "follow: action=notify_wait"`。
3. **时间取错（边界）**：把 `src/follow.ts:928` 的 `nowFn()` 换成 `startTime`，也就是每一行都写开始时刻，不写这一圈的时刻。
   - 用例二失败。
   - 失败信息是 `Expected: "follow: action=notify_end at=2026-12-12T09:31:00.000Z" / Received: "...09:30:00.000Z"`。可见每一行断言的都是自己那一圈的时间。
4. **还原后的基线**：运行 `npx vitest run test/follow.test.ts`，结果是 `Tests  35 passed (35)`。`git status --short` 只显示 `.scratch/` 和 `node_modules`，实现文件已经还原。

## 结论与理由
两条用例都做到了条目要求。条目点名的两种改坏写法都能让它们失败（实验 1、2），把时间取成开始时刻同样会失败（实验 3）。diff 只在 `test/follow.test.ts` 末尾新增，没改 `src/`，也没改任何已有断言，额外禁止一条都没犯。本批次不带情形，实验也没有发现测试守不住的地方。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b63",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "新增两条用例都做到了条目要求：「收工」那一行加上时间、notify_* 两圈不带时间或时间取成开始时刻，实测都会让用例失败；diff 只在 test/follow.test.ts 末尾新增，没改 src/，也没改任何已有断言。"
}
```
