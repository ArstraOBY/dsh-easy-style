# easy-style-pack-forge

从「清宵 / 赛博朋克」的设计逻辑出发，产出新的 easy-style 风格包。

**输入**：一张图，或一段文字说明。
**输出**：一个符合插件全部架构契约的 `client.<id>.js`，外加它在风格选择器里的卡片轮廓。

**框架版本**：`forge 1.2.0`（见 `lib/version.js` 的 `FORGE_VERSION` 与 `FORGE_HISTORY`；生成的包会打印这个版本号，便于追溯是哪个版本的框架产出的）

> **动手前必读**：这套框架有一道**强制确认门禁**。拿到素材后不能直接出包——必须先**显式指定参考包**（或选择自由创作 `--reference none`），再逐槽位确认，输出汇总清单做二次确认，两次都过了 `forge` 才肯生成。槽位清单从已安装的插件实时读，插件增删开关时要求随之变化。**没有万能后门**：`--regenerate` 只对已批准的包有效，`--transcribe` 只对标记了 `transcription` 的转写 spec 有效。

## 快速开始

```bash
# 1. 从图片或文字起草 spec（<id> 换成你的包 id，如 yefeng）
python tools/from-image.py 参考图.png --id <id> --name <名字> \
  --tagline "<一句设定>" --design "type=serif,edges=chamfer,hover=single"

# 2. 指定参考包（1 个或多个，无默认值），或自由创作（不参考任何风格包）
node tools/interview.mjs spec/<id>.spec.json --reference qingxiao
node tools/interview.mjs spec/<id>.spec.json --reference none

# 3. 逐槽位确认
node tools/interview.mjs spec/<id>.spec.json
node tools/interview.mjs spec/<id>.spec.json --ask darkLock --keep
node tools/interview.mjs spec/<id>.spec.json --ask topEdge --custom "改回光带，色改冰霜"

# 4. 汇总清单，二次确认后批准
node tools/interview.mjs spec/<id>.spec.json --summary
node tools/interview.mjs spec/<id>.spec.json --approve

# 5. 现在才能生成
node tools/forge.mjs spec/<id>.spec.json

# 6. 看可读性 / 独立验收
node tools/forge.mjs spec/<id>.spec.json --audit
node tools/accept.mjs out/client.<id>.js spec/<id>.spec.json

# 7. 框架自检（改过框架之后跑）
node tools/selfcheck.mjs
```

## 两种不走门禁的情况

| 场景 | 命令 | 前置条件 |
|---|---|---|
| 重新生成已批准的包 | `--regenerate` | spec 里必须有批准记录，否则拒绝 |
| 转写已发布的包 | `--transcribe` | spec 必须标记 `"transcription": true` |

新设计两者都不适用——没有批准记录就不能 `--regenerate`，没标记就不能 `--transcribe`。

## 完整文档

见 [FRAMEWORK.md](FRAMEWORK.md)：12 条设计轴、spec 全字段、确认门禁的六条规则、卡片设计逻辑、接进插件的步骤、验收方式，以及框架刻意不做的事。

## 现状

四份 spec，全部通过 50 项结构契约：

| spec | 来源 | 门禁状态 |
|---|---|---|
| `qingxiao` | 从插件源码反推（参照包） | 免（转写既有包） |
| `cyberpunk` | 从插件源码反推（参照包） | 免（转写既有包） |
| `frostcrown` | 从原神冰皇立绘生成 | **已批准，23/23 项有记录** |

`frostcrown` 是门禁机制的完整样例：它的 spec 里带着 23 项决定、批准时间与设计指纹，可以直接用 `node tools/interview.mjs spec/frostcrown.spec.json --summary` 查看当初的完整清单。

用生成的分片替换插件里两个包后跑插件自己的 `check.mjs`：**可移植缺陷 0 项**，剩余失败全部锁定在两个已发布包的字面写法上（见 `tools/classify.mjs`）。

## 回退

整个框架在独立目录，不依赖也不修改插件。删掉本目录即完全回退；产出的包只有手动复制进 `lib/` 才生效。
