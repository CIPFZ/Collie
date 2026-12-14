# v046-b80 情形对照表

| 情形 | 类别 | 文件 | 用例 |
| --- | --- | --- | --- |
| S1 | 新 | new.test.ts | `S1: keep.test.ts of another batch plus eslint.config.js are read in order`；`S1: new.test.ts of another batch alone is read` |
| S2 | 新 | new.test.ts | `S2: a batch naming its own %s is rejected`（keep.test.ts、new.test.ts 各一条） |
| K1 | 保持 | keep.test.ts | `K1: .github, ci.yml, eslint.config.js, vitest.config.ts are read in order` |
| K2 | 保持 | keep.test.ts | `K2: %s is rejected`（七项各一条） |
| K3 | 保持 | keep.test.ts | `K3: one added line in the authorised keep.test.ts is authorised, not spec diff` |
| K4 | 保持 | keep.test.ts | `K4: SPEC.md line still counts while the keep.test.ts line is authorised` |

无写不成测试的情形。
