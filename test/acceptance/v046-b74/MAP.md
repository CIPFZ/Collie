# v046-b74 验收测试对照表

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: the 3-argument push call has a type error, the 4-argument call has none` |
| K1 | 保持 | keep.test.ts | `K1: push(..., 200) rejects quickly with a timed-out GitError and no helper process is left after the grace` |

## 写法

- **S1**：用 `typescript` 包的 API，按仓库的 `tsconfig.json` 选项，对一个只在内存里的探针文件（`test/acceptance/v046-b74/__push_arity_probe__.ts`，不落盘，由自定义的 compiler host 提供）做类型检查。探针从 `../../../src/git.js` 导入 `push`，第 4 行是三个实参的调用，第 5 行是带时限 `1000` 的调用。断言：第 4 行的诊断至少一条，第 5 行一条都没有，其余行也没有（确认导入解析得到、探针本身没写错）。
  已试过：把 `src/git.ts` 里 `timeoutMs?: number` 改成必填，这条用例通过（试完用 `git restore` 撤掉了）。
- **K1**：照 v046-b68 S3 的搭法：沙箱仓库设 `protocol.ext.allow=always`，origin 换成 `ext::sh <box.dir>/stubborn-push-helper.sh %S <box.remote>`。助手收到 `git-upload-pack` 时转给真的裸仓库；收到 `git-receive-pack` 时先 `trap '' TERM`，再循环 `sleep 1`（最多 600 次）。
  断言：`push(box.root, 'origin', 'main', 200)` 以 `GitError` 拒绝，信息里有 `timed out`，用时少于宽限（2000 毫秒）；之后在「宽限 2000 + 余量 3000」毫秒内轮询 `/proc`，命令行里带助手路径的进程最后一个都不剩。afterEach 杀掉命令行带沙箱目录的全部进程，防止泄漏。
  已试过：把 `src/git.ts` 里宽限之后的 `signalGroup(child.pid, 'SIGKILL')` 拿掉，这条用例失败（`expected [ <pid> ] to deeply equal []`）；试完用 `git restore` 撤掉了。
- `PUSH_KILL_GRACE_MS` 在 `src/git.ts` 里没有导出，测试里按接口写的 2000 抄了一份常量，等待时另加 3000 余量。
- `push` 的第 4 个参数在 K1 里经 `as unknown as` 转成四个参数都必填的签名再调用，这样参数改成必填前后类型检查都过得了。

## 写不成测试的情形

无。
