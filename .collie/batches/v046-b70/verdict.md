# 批次 v046-b70 审核

## 读了什么
- `.collie/batches/v046-b70/task.md`：全文。
- 提交：`git log cc0f7c3..5d238a3` 里有两个提交，`8c5341f docs: issue` 是信封，`5d238a3 test: …` 是 worker 的提交。
- `git diff cc0f7c3..5d238a3 -- . ':(exclude).collie/batches'`：全部读了。只有 `test/follow.test.ts`（+62）和 `test/reviewer-isolation.test.ts`（+1/−1）两个文件有改动。`scripts/mutation.ts`、`test/invariants.test.ts` 的 diff 都是空的。
- `SPEC.md`：读了 3952–3957 行（16.46）；另外 grep 了 2964、3897 行。
- `src/follow.ts`：读了 925–980 行，并 grep 了 877、944、972 行。
- `test/reviewer-isolation.test.ts`：读了 120–135 行。
- `test/follow.test.ts`：grep 到第 50 行（`nextDoneMd`）和第 58 行（`createFakeClock`）。
- 跑了 `grep -rn "no write capability"`，看旧组名还有没有被引用。
- 实验时跑了 `npx vitest run test/follow.test.ts -t "v046-b70"`；还原后又跑了 `npx vitest run test/follow.test.ts test/reviewer-isolation.test.ts`。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 新增 describe，标题是 `follow end action line is printed and timed before 收工 (v046-b70)` | 条目 1 | test/follow.test.ts 新增段：`describe(\n  'follow end action line is printed and timed before 收工 (v046-b70)'` | ✓ |
| next.md 是「收工」；handledBase 已经等于基准提交，所以动作是 `end` | 条目 1 | 新用例里有 `box.write('docs/ops/next.md', nextDoneMd(baseSha, 'all done'), …)` 和 `const state: FollowJson = { handledBase: baseSha, notified: [\`done:${baseSha}\`] }`。用例还断言了 `notifications` 为空、`calls` 为空、`code` 为 0，所以这一圈走的就是 `end`（如果走的是 `notify_end`，会发出通知，也不会打印「收工」）。 | ✓ |
| 注入的时钟从一个固定时刻起算 | 条目 1 | `const start = Date.UTC(2026, 11, 12, 7, 30, 15, 250); const clock = createFakeClock(start);`，并且有 `now: clock.now` | ✓ |
| 动作行是 `follow: action=end at=<那一刻的 ISO>`，下一行恰好是 `follow: 收工` | 条目 1 | `expect(lines[endIdx - 1]).toBe('follow: action=end at=2026-12-12T07:30:15.250Z')`，`endIdx = lines.indexOf('follow: 收工')`，并有 `expect(endIdx).toBeGreaterThan(0)` | ✓ |
| 拿掉打印那一句、或者只让 `end` 不打印时，用例必须失败 | 条目 1 | 实验 1、2 都失败了（见下） | ✓ |
| 组名改成说清现状，组里的用例和断言不动 | 条目 2 | test/reviewer-isolation.test.ts:126 现在是 `describe('reviewer-isolation: write tools only for the scratch worktree, checked afterwards', () => {`。diff 只改了这一行。新组名符合 SPEC 16.46 的要求（白名单里有写工具，隔离靠临时目录和事后检查）。 | ✓ |
| 旧组名没有在别的测试文件里被引用 | 条目 3 | grep 只在 SPEC.md、docs/ops/*、docs/backlog.md 里找到，都是历史记录，没有测试文件引用它 | ✓ |
| 不动 `src/`、不改受保护路径、只改这两个文件 | 额外禁止 | diff --stat 里只有这两个文件；`test/acceptance` 没有改动 | ✓ |
| 不改写已有断言；新用例不能写成永远通过 | 额外禁止 | 已有用例没有改动；实验 1–4 都让新用例失败 | ✓ |
| 不新增依赖 | 额外禁止 | diff 里没有 package*.json | ✓ |
| 不变量数值变化 | — | 无 | ✓ |
| 被改写或删去的断言 | — | 无（只改了一个 describe 的组名，条目 2 明确允许） | ✓ |

## 情形与验收测试
本批次不带情形（SPEC 16.46 写明「只加不改，不带情形」），所以没有这张表。我核对了 worker 新加的用例，它确实造出了标题里说的情形：next.md 是收工、done 通知已经发过、时钟是固定时刻，动作就是 `end`。

## 做过的实验
每次实验前都先用备份 `.scratch/follow.ts.bak` 把 `src/follow.ts` 拷回去，再用 `git diff --stat` 确认是干净的。
1. **去掉打印动作行那一句**：把 `src/follow.ts:944` 换成注释，跑 `npx vitest run test/follow.test.ts -t "v046-b70"`，得到 `× prints …`、`AssertionError: expected 0 to be greater than 0`、`Tests 1 failed`。
2. **只让 `end` 那一圈不打印**：在 `src/follow.ts:944` 前面加上 `if (action.action !== "end")`，得到 `AssertionError: expected 0 to be greater than 0`，`1 failed`。
3. **时间不用注入的时钟**：把 `src/follow.ts:944` 里的 `nowFn()` 换成 `Date.now()`，得到 `AssertionError: expected 'follow: action=end at=2026-12-12T07:4…' to be 'follow: action=end at=2026-12-12T07:3…'`，`1 failed`。
4. **顺序颠倒**：`end` 那一圈先打 `follow: 收工`，再打动作行（改了 944 行和 972 行附近），得到 `expected 0 to be greater than 0`，`1 failed`。
5. **还原后的原样**：`npx vitest run test/follow.test.ts test/reviewer-isolation.test.ts` 的结果是 `Tests 56 passed (56)`。`git status --short` 只剩 `.scratch/` 和 `node_modules`，`src/` 已经全部还原。

## 结论与理由
三个条目都做到了：
- 新用例造出了 `end` 那一圈，按整行断言了动作行和注入时钟给出的 ISO 时间，也断言了它正好在「收工」的前一行。
- 条目点名的两种改坏（拿掉打印那一句、只让 `end` 不打印）都会让它失败。时间来源用错、顺序颠倒也同样会失败。
- 组名只改了这一行，用例和断言都没有动。

diff 只涉及这两个文件，没有改已有断言，也没有动 `src/`。没有查出缺口，结论是 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b70",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "新用例造出了 end 那一圈，按整行断言动作行带注入时钟的 ISO 时间且正好在「收工」前一行；拿掉打印那一句、只让 end 不打印、时间改用 Date.now()、顺序颠倒，四个实验都让它失败；组名只改一行，用例和断言没动；diff 只涉及这两个文件，不动 src/、不改已有断言。"
}
```
