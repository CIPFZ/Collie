# 批次 v046-b70 汇报

## 做了什么

1. `test/follow.test.ts` 文件末尾新加一个 `describe`，标题是 `follow end action line is printed and timed before 收工 (v046-b70)`，组里只有一条用例，用独立的 Sandbox。
   - next.md 写「收工」，提交并推送到 sandbox 的 origin。
   - 先写好 `.collie/follow.json`：`handledBase` 等于基准提交，`notified` 里已经有 `done:<基准提交>`。`decide()` 判 `end` 要的是这个通知键，只有 `handledBase` 不够（见 src/handoff.ts 的「收工」分支），所以这一圈的动作是 `end`。
   - 注入的假时钟从固定时刻 `Date.UTC(2026, 11, 12, 7, 30, 15, 250)` 起算，调用 `follow({ once: true, ... })`。
   - 断言：
     - 退出码为 0；
     - 没有发通知，也没有起子进程；
     - 输出按行拆开后，`follow: 收工` 的上一行整行等于 `follow: action=end at=2026-12-12T07:30:15.250Z`；
     - 这两行各出现一次。
   - 在临时副本上手动做了两次变异，每次做完都把 `src/follow.ts` 恢复成原样：
     - 删掉 `src/follow.ts:944` 打印动作行的那一句：用例失败；
     - 改成 `if (action.action !== 'end') out(...)`：用例失败。
2. `test/reviewer-isolation.test.ts` 第 126 行：组名 `reviewer-isolation: no write capability` 改成 `reviewer-isolation: write tools only for the scratch worktree, checked afterwards`。组里的用例和断言都没动。
3. 只改了这两个测试文件，`src/` 没有改动，已有断言一条没改，也没有新增依赖。

## 测试结果

- `npm run lint`：exit 0（Prettier：All matched files use Prettier code style!）
- `npm run typecheck`：exit 0
- `npm test`：Test Files 127 passed (127)，Tests 1882 passed (1882)
- `npm test -- test/follow.test.ts test/reviewer-isolation.test.ts`：Test Files 2 passed，Tests 56 passed
- 验收表第 5、6 条的 grep 命令都通过
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`

## 偏离或疑问

- task 第 1 条写的是「`handledBase` 已经等于基准提交，所以这一圈的动作是 `end`」。实际上「收工」的 `end` 看的是 `notified` 里有没有 `done:<基准提交>`，`handledBase` 不参与判断。用例里两者都预先写好了，跟情形不冲突，只是说明一下判定依据。
- 新组名比 task 举的例子多了 `, checked afterwards`，用来对应 SPEC 16.46「隔离靠临时工作目录和事后检查」。

## 下一步建议

无。可以接着做 v046-b71。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b70",
  "head_sha": "5d238a30e8793ba87799ae901b2ed44f5df139c7",
  "claims": {
    "commits": ["5d238a30e8793ba87799ae901b2ed44f5df139c7"],
    "tests_passed": 1882,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
