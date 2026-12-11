# 批次 v046-b59 审核

## 读了什么
- `task.md`（本批次）全文。
- `SPEC.md` 16.36 全节，以及第 3494 行 16.31 的附注（`grep` 到的那一行）。
- 本批次 diff `9c0e1dc..bc91af9`（不含 `.collie/batches`），用 `--stat` 看了改动的文件：`src/run.ts`（+55/−80），另有 `test/acceptance/v046-b59/` 下的 3 个文件。`git log -- test/acceptance` 显示，这 3 个文件只出现在信封提交 `4bcec8e docs: issue v046-b59 task envelope` 里。
- `src/run.ts`：读了 3150–3300 行，以及 diff 里各个 hunk 的上下文（3340–3415、3495–3510、3552–3600）。用 `grep` 查过：整个 `src/` 里写 `queue.finished` 的地方，只有 run.ts 3231（preflight 失败，这时还没有跑任何批次）和 `finishQueue` 两处；`runQueue` 只有 `src/cli.ts:256` 一个调用方。
- `src/gate.ts` 第 29、50、73–74 行（用 `grep` 查到）：只有 `test_gaps` 一项时 `reasons=['test_gaps']`。
- `test/acceptance/v046-b59/MAP.md`、`new.test.ts` 全文，`keep.test.ts` 150–366 行。
- `git diff --stat -- scripts test/invariants.test.ts` 的输出为空。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| reasons 恰好只有 `test_gaps` 时不停，接着选下一批 | 条目1 | run.ts:3368 `const onlyTestGaps = gate.reasons.length === 1 && gate.reasons[0] === 'test_gaps';`，命中后不 return，往下走到 `--max` 判断，再 `continue` | ✓ |
| 攒下 batch_id 和当时的 reasons，只放在这个队列运行的内存里 | 条目1 | run.ts:3248 是 `runQueue` 里的局部变量 `pendingTestGaps`；3370 `pendingTestGaps.push({ batch_id: currentBatchId, reasons: [...gate.reasons] })` | ✓ |
| 写 `queue.finished` 之前，给每个攒下的批次各记一条 `queue.paused`，并计入 `paused_count` | 条目1、SPEC 16.36「不论因为什么结束」 | run.ts:3254–3266 `finishQueue`：先循环写 `queue.paused` 并 `pausedCount++`，再写 `queue.finished`。原来 limit/exhausted/paused(gate)/audit/rule9_twice/blocked/evidence_unavailable/rule9_same_head/fix_max 这 9 处 return 都改成走 `finishQueue` | ✓ |
| 本来以 limit 或 exhausted 结束、又攒着 `test_gaps` 时，reason 改为 `paused`、退出码 30 | 条目1 | run.ts:3298 和 3408：`if (pendingTestGaps.length > 0) return finishQueue('paused', EXIT_CODES.PAUSED)` | ✓ |
| 其余结束原因的退出码和 reason 不变 | 条目1 | 各处 `finishQueue('blocked', EXIT_CODES.BLOCK)` 等的参数和原来的字面量一致（diff 里逐个比对过） | ✓ |
| reasons 里除了 test_gaps 还有别的时，照旧立刻停 | 条目1 | run.ts:3371 `} else if (!gate.pass) {` → 记 paused，然后 `finishQueue('paused', …)` | ✓ |
| 带 test_gaps 的那一批不记 `queue.gate_passed` | 额外禁止 | run.ts:3380 `if (!onlyTestGaps) {` 包住了 gate_passed | ✓ |
| `gateDecision` 和 run.ts 以外的 src 文件不改 | 条目1、额外禁止 | diff 的 src 部分只有 `src/run.ts` | ✓ |
| 不把 test_gaps 写进 backlog 状态或重跑任务书 | 额外禁止 | 改动里没有动 backlog 或 task 的写入；实验 X1 里 backlog 显示 `passed` | ✓ |
| `--max` 的数法不变 | 额外禁止 | run.ts:3405 `passedCount` 的算法没改 | ✓ |
| 不改别的文件，不改已有测试 | 条目2 | diff 的范围只有 run.ts 和信封里的验收测试 | ✓ |
| 不变量数值变化 | — | 无（`test/invariants.test.ts` 没有改动） | — |
| 被改写或删去的断言 | — | 无（已有测试文件没有改动） | — |
| 变异检查的清单 | — | `scripts/mutation.ts` 没有改动 | — |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new: S1 | 是。逐项断言了：started 有 2 条且含 A、B；gate_passed 只有 1 条且属于 B；paused 只有 1 条，属于 A，reasons 为 `['test_gaps']`；先后顺序 gate_passed < paused < finished；reason 为 paused，paused_count 为 1；退出码 30；backlog 里两批都是 passed | 会。实验 1、2、4 都让它失败 |
| S2 | new: S2 | 基本是。reasons 用的是 `toContain('test_gaps')`，没有断言 paused_count（情形本身也没要求） | 会。实验 3、4 让它失败 |
| S3 | new: S3 | 是。断言了退出码 20、reason 为 blocked、A 的 paused 记录 reasons 为 `['test_gaps']`、paused 在 finished 之前 | 会。实验 4 让它失败 |
| K1 | keep: K1 | 是 | — |
| K2 | keep: K2 | 是 | 会。实验 3、4 让它失败 |
| K3 | keep: K3 | 是 | 会。实验 5 让它失败（退出码变成 20） |
| K4 | keep: K4 | 是 | — |
| K5 | keep: K5 | 是 | — |

没有发现明显守不住的用例。

## 做过的实验
每次实验前先 `cp src/run.ts .scratch/run.ts.bak`；每次实验后拷回去，并用 `git diff --stat` 确认为空。
1. 把 run.ts:3380 的 `if (!onlyTestGaps)` 改成 `if (true)`，跑本批次的 new.test.ts。结果：`× S1 … AssertionError: expected [ { …(5) }, { …(5) } ] to have a length of 1 but got 2`。
2. 删掉 3298 行 exhausted 分支里转成 paused 的那段，跑本批次全部验收测试。结果：`× S1 … expected +0 to be 30`，`Tests 1 failed | 7 passed`。
3. 删掉 3408 行 limit 分支里转成 paused 的那段。结果：`× S2`、`× K2`，都是 `expected +0 to be 30`。
4. 让 `finishQueue` 遍历一个空数组，也就是不把攒下的批次写出来。结果：S1、S2、S3、K2 都失败，`expected [] to have a length of 1 but got +0`。
5. 把 3368 行的判定放宽成 `gate.reasons.includes('test_gaps')`。结果：`× K3 … expected 20 to be 30`。
6. 试边界。临时写了 `scratch.test.ts`，复用 new.test.ts 里的辅助函数，跑完已删除：
   - X1：A、B 都带 test_gaps，不加 `--max`。结果是退出码 30；两条 paused 先 A 后 B，reasons 都是 `["test_gaps"]`；finished 为 `paused`，paused_count 为 2；backlog 里两批都是 passed。
   - X2：A 带 test_gaps，B 带 gaps。结果是退出码 30；先记 B 的 `["gaps"]`，再记 A 的 `["test_gaps"]`；finished 为 paused，paused_count 为 2。
   - X3：A 带 test_gaps，B 审计不符。结果是退出码 30；先记 B 的 `["audit_mismatch"]`，再记 A 的；paused_count 为 2。
   
   三种都符合 SPEC 16.36：结束时补记攒下的批次，其余结束原因不变。

最后 `cmp src/run.ts .scratch/run.ts.bak` 结果一致，`git status --short` 只剩 `.scratch/` 和 `node_modules`。

## 结论与理由
结论是 PASS。改动只在 `src/run.ts`，两条条目和额外禁止都逐条对过，一条没犯。所有结束路径都改成走 `finishQueue`，所以「不论因为什么结束都先补记 paused」这一点成立。拿掉或改坏关键的几处实现，都有验收用例失败；边界实验的结果也和 SPEC 16.36 一致。没有发现需要补的测试缺口。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b59",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "src/run.ts 按 SPEC 16.36 落地：只有 test_gaps 时继续跑，攒下的 queue.paused 统一在 queue.finished 前补记，limit/exhausted 转为 paused；其余路径不变。五个撤一次的实验都有验收用例失败，边界实验结果正确。"
}
```
