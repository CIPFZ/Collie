## 读了什么

- `git log`/`git diff 665ffc6..0420d90 -- . ':(exclude).collie/batches'`：改动只有 `src/follow.ts` 的 1 处（+1/−1 行，另加一行注释）与新增的 `test/acceptance/v046-b56/{new,keep}.test.ts`、`MAP.md`；`git diff --stat` 确认没有别的文件。
- `src/follow.ts` 读了 780–950（主循环）、392–490（`nowFn` 注入与退避处）、1037–1048（`formatActionDetail`）；`grep` 定位 `out(` 的全部 5 处（577、832、863、869、897）与 `src/` 里唯一的 `follow: action=` 输出（869）。
- `test/follow.test.ts` 读了 405–450（「收工」用例），并 grep 了 `follow: `、`action=`；`test/acceptance/v046-b44/new.test.ts:241-242` 读了 S3 的数行方式。
- `SPEC.md` 14.4（1488–1517）、16.34 的「`follow` 每圈那一行带上时间（v046-b56）」一段（3541–3544）。
- 看了 `scripts/mutation.ts` 与 `test/invariants.test.ts` 在本批次范围内的改动：均为 0。
- 自己跑了：`npx vitest run test/acceptance/v046-b56`（基线 5 passed）、`test/acceptance/v046-b44`、`test/follow.test.ts`（38 passed），以及下面 7 个实验各自的运行。

## 条目要求与额外禁止

| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 每圈动作行改成 `follow: action=<动作> at=<时间>` | 条目 1 / SPEC 16.34（3542） | `src/follow.ts:869`：``out(`follow: action=${action.action} at=${new Date(nowFn()).toISOString()}\n`);`` | ✅ |
| 时间来自**这一圈**调用的注入时钟 `now` | 条目 1 / SPEC 16.34 | `src/follow.ts:802`：``const nowFn = opts.now ?? (() => Date.now());``；869 在这一圈 `decide()` 之后调用 `nowFn()` 一次。实验 2（换成 `startTime` 后 S1 失败）证明测试确实守着「这一圈」而不是「开跑时」 | ✅ |
| 时间在那一圈读到（不是别处的缓存值） | 条目 1 | 869 处调用点就在每次循环体内，紧接 `action` 算完之后；实验 2、实验 7 均失败 | ✅ |
| 按 `toISOString()` 格式化（UTC） | 条目 1 / SPEC 16.34 | `src/follow.ts:869` 用 `new Date(nowFn()).toISOString()`；实验 3（本地时间拼串）在 TZ=Asia/Shanghai 下输出 `T16:05:14.000Z`，S1 失败 | ✅ |
| `dryRun` 那一行不变 | 条目 1 / SPEC 16.34 | `src/follow.ts:863`：``out(`action: ${action.action}${formatActionDetail(action)}\n`);`` 一字未动；实验 6（给它加 `at=`）K1 失败 | ✅ |
| `follow: timeout reached` 不变 | 条目 1 / SPEC 16.34 | `src/follow.ts:832`：`out('follow: timeout reached\n');` 未动；实验 5（加 `at=`）K2 失败 | ✅ |
| `follow: 收工` 不变 | 条目 1 / SPEC 16.34 | `src/follow.ts:897`：`out('follow: 收工\n');` 未动（本批 diff 未触及） | ✅ 实现满足；**测试守不住**，见 `test_gaps`（实验 4） |
| `action: run baseSha=…` 不变 | 条目 1 / SPEC 16.34 | `src/follow.ts:577` 未动；K2 断言该行不含 ` at=`，实验 4/5/6 的变体下 K2 仍通过但这一行本身有断言守着 | ✅ |
| 给别的输出行加时间：没有 | 额外禁止 | 全文件 `out(` 共 5 处，只有 869 带 `at=`；diff 只改了 869 | ✅ |
| 每圈做什么、动作名、退避、同步、通知、提交与推送不变 | 额外禁止 | 869 前后逻辑与 `switch (action.action)`（872–935）无改动；`decide()` 未动；K4 守着动作名与通知/状态/提交/推送 | ✅ |
| 只改 `src/follow.ts`，不改别的 `src/` | 条目 2 / 额外禁止 | `git diff --stat 665ffc6..0420d90 -- . ':(exclude).collie/batches'`：`src/follow.ts | 3 +-`，其余全在 `test/acceptance/v046-b56/` | ✅ |
| 不改已有断言、不删/跳测试 | 条目 2 / 额外禁止 | diff 里没有任何已有测试文件的改动（`test/acceptance/v046-b44/new.test.ts`、`test/follow.test.ts` 均未出现在 diff 中） | ✅ |
| 验收测试由信封提交带入，worker 没改 | AGENT-reviewer 第 2 节 | `git log -- test/acceptance 665ffc6..0420d90` 只有 `b599deb docs: issue v046-b56 task envelope` | ✅ |
| **不变量数值变化** | — | `test/invariants.test.ts` 不在 diff 中；改动数值：无 | ✅ |
| **被改写或删去的断言** | — | 无（diff 中没有对已有测试文件的任何 `expect` 增删改） | ✅ |

一点旁注（不影响结论）：`test/acceptance/v046-b56/` 的两份用例注释与 `MAP.md` 用英文写，其它批次是中文。与条目无关，不计入。

## 情形与验收测试

| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 每圈行带本圈时间，恰好两行、顺序与取值精确 | `new.test.ts` → `S1: action lines carry at=<ISO time of the cycle>`（`:120-127`），用 `toEqual` 比两行全文 | 是：用 `Date.UTC(2026,11,11,8,5,14)` 起算、`intervalSecs 60`、假 sleep 拨钟，断言 `08:05:14.000Z` 与 `08:06:14.000Z` 两行完全相等；第二行的时间来自第二圈，能区分「本圈」与「开跑时」 | 会：实验 1（回到基线实现）S1 失败 |
| K1 `dryRun` 恰好一行、以 `action: run` 开头、不含 `at=` | `keep.test.ts` → `K1`（`:141-160`） | 是：非空行数 1、`startsWith('action: run')`、`not.toContain('at=')`，并断言没起子进程 | 会：实验 6 K1 失败 |
| K2 `follow: timeout reached` 恰好一行、`action: run baseSha=` 那行含 `exitCode=0` 且不含 ` at=` | `keep.test.ts` → `K2`（`:162-174`） | 是：`toContain('follow: timeout reached')` 全文；结果行用 `filter(startsWith(...))` 取到恰好 1 行后再断言 `exitCode=0`、`baseSha=<baseSha>`、不含 ` at=` | 会：实验 5 K2 失败（timeout 行变体）；结果行变体见第 5 节的观察 |
| K3 `handledBase` 已等于基准提交、`timeoutSecs 150`：以 `follow: action=wait` 开头的行恰好 3 行、子进程未调用 | `keep.test.ts` → `K3`（`:176-206`） | 是：先照 S1 跑一次并断言 `handledBase` 确实写入；再统计 `startsWith('follow: action=wait')` 恰为 3、`startsWith('follow: action=')` 恰为 3、`calls` 为 0 | 会：把 `at=` 加到行首（如 `follow: at=… action=`）会破坏前缀；时间行格式改错会被 S1 捕获 |
| K4 「等所有者裁定」→ 动作行以 `follow: action=notify_wait` 开头；通知、`follow.json`、提交与推送同现在 | `keep.test.ts` → `K4`（`:208-249`） | 是：`toMatch(/^follow: action=notify_wait( |$)/)`（新格式 `follow: action=notify_wait at=…` 仍匹配）；通知恰好 1 条且含裁定事项；`notified` 1 项、`handledBase` 为 `null`、`pendingReport` 为 undefined；本地 HEAD 与远端 main 不变；未起子进程 | 会：把动作名改掉、把 K4 改成非 `once` 会失败；这个正则同时兼容旧格式，所以它守的是「动作名与前缀」，不是「带时间」（那一部分由 S1 守） |

S1 的「时间在行尾」也间接被 `v046-b44` 的 S3（`startsWith('follow: action=wait')` 数行）守着，本次未改动那条用例，跑过 38 条全绿。

## 做过的实验

每个实验前都 `cmp` 确认 `src/follow.ts` 与备份一致；实验后 `git restore src/follow.ts`，最后 `diff .scratch/follow.ts.bak src/follow.ts` 为空。

1. **回退到基线实现**（用 `665ffc6:src/follow.ts` 覆盖）：`npx vitest run test/acceptance/v046-b56` → `Tests 1 failed | 4 passed (5)`，`S1` 失败：`AssertionError: expected [ 'follow: action=run', …(1) ] to deeply equal [ …(2) ]`。→ 新行为本身被一条用例守着。
2. **用 `startTime` 替掉本圈的 `nowFn()`**（`src/follow.ts:869`）：`S1` 失败（两行都是开跑时刻）。→ 「这一圈」的语义守着。
3. **本地时间拼串代替 `toISOString()`**（`src/follow.ts:869`，`TZ=Asia/Shanghai` 跑）：`S1` 失败，实际输出 `at=2026-12-11T16:05:14.000Z`，期望 `08:05:14.000Z`。→ UTC 要求守着。
4. **给 `follow: 收工` 加 ` at=`**（`src/follow.ts:897`）：`npx vitest run test/follow.test.ts test/acceptance/v046-b56 test/acceptance/v046-b44` → `Tests 43 passed (43)`，**没有一条失败**。→ 实现没坏，但「收工行不变」没有测试守着。
5. **给 `follow: timeout reached` 加 ` at=`**（`src/follow.ts:832`）：`K2` 失败（`1 failed | 37 passed`）。→ 守着。
6. **给 `dryRun` 的 `action: …` 行加 ` at=`**（`src/follow.ts:863`）：`K1` 失败（`1 failed | 37 passed`）。→ 守着。
7. **把注入时钟换成真的 `Date.now()`**（`src/follow.ts:869`）：`S1` 失败（12 passed 中的那条，`1 failed | 9 passed`，另含 b44 的用例）。→ 「来自注入的 `now`」守着。

另：`action: run baseSha=…` 那一行加 ` at=` 的变体我没有单独跑；它由 K2 的 `expect(resultLines[0]).not.toContain(' at=')` 直接断言，静态上就能判定会失败，因此没有重跑。

## 结论与理由

条目 1 做到了：唯一一行改动就是 `src/follow.ts:869`，时间取自本圈的注入时钟、按 `toISOString()` 输出，行尾追加，`dryRun`、`timeout reached`、`收工`、`action: run baseSha=` 四处一字未动（另外三处被 K1/K2 的断言直接守着）。条目 2 做到了：只改 `src/follow.ts`，已有断言一条未改，验收测试由信封提交带入。额外禁止一条没犯。七个实验中五个被测试及时抓住，唯一没抓住的是「给 `收工` 行加时间」——那是实现的旁支行为，批次没碰它，属于验收测试没有覆盖到该情形所写的「`follow: 收工` 都不变」，按第 3、4 节写进 `test_gaps`，不影响 PASS。不变量数值无改动、被改写的断言无。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b56",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "情形 K2 与其说明覆盖了 `follow: timeout reached` 与 `action: run baseSha=…` 两行不变，但条目 1 同时写明 `follow: 收工` 也不变，验收测试没有一条守着它。实测：在 src/follow.ts:897 把 `out('follow: 收工\\n')` 改成 `out(`follow: 收工 at=${new Date(nowFn()).toISOString()}\\n`)` 后，跑 test/follow.test.ts + test/acceptance/v046-b56 + test/acceptance/v046-b44 共 43 条全过（Tests 43 passed）。原因：test/follow.test.ts:446 只断言 `output.some((l) => l.includes('收工'))`，K4 的 `/^follow: action=notify_wait( |$)/` 也不涉及这一行。建议补一条用例：同一个 S1 搭法让下一圈走到 `end`，断言输出里有一行恰好等于 `follow: 收工`（或至少不以 ` at=` 结尾）。",
    "次要、非本批新增：S1 用 `toEqual` 比两行全文，能守住 `at=` 的取值与顺序；但它只走 `run`/`wait` 两种动作，K4 的 `notify_wait` 用的是 `toMatch(/^follow: action=notify_wait( |$)/)`，对旧格式（不带 `at=`）也成立，因此「`notify_wait`/`notify_end` 的动作行也带本圈时间」没有被独立断言。若要让四种动作名都覆盖到时间，K4 可以改成 `^follow: action=notify_wait at=\\d{4}-\\d{2}-\\d{2}T.*Z$`。"
  ],
  "reason": "条目 1 的单点改动在 src/follow.ts:869，时间来自本圈注入的 now 并以 toISOString 输出，dryRun/超时/收工/结果行四处均未动；条目 2 与额外禁止均满足，不变量无改动、已有断言无改写。七个实验里五个被验收测试抓住，只有「收工行不变」这一点没有测试守着，按手册写进 test_gaps，不影响 PASS。"
}
```
