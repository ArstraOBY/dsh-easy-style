# 通用创作框架：从「清宵 / 赛博朋克」的设计逻辑到新风格包

这套框架解决一件事：**你给我一张图或一段文字，我据此产出一个能装进 easy-style 的真风格包。**

不是「生成一堆配色」，而是产出符合插件全部契约的 `client.<id>.js`：23 个开关、6 个分组、1 滑杆、1 文本框、`mount()` 的运行时行为、卸载对称性、忽略 `prefers-reduced-motion`（所有效果始终展示）。产出物能被插件的 `check.mjs` 认作一个真包。

---

## 〇、两条铁律（先读这个）

这两条是踩过事故之后加的，不是理论。

### 铁律一：静态检查通过 ≠ 功能生效

`forge` 的 50 项契约**只匹配 CSS 文本**。它能证明「源码里有这段规则」，不能证明「浏览器应用了它」。

事故记录：`curtain` 分支一句多余的 `S.pop()` 删掉了 `@keyframes` 的闭合括号。浏览器遇到未闭合块后**丢弃该样式表剩余全部规则**——138 条里只解析了 14 条，幕布顶光及之后的一切全部失效。而 47 项契约全绿。

所以：**出包后必须做渲染验证**，见下。

### 铁律二：风格包忽略减弱动态，但无头浏览器仍会降低宿主画面

用户已拍板：**套用风格包时无视 `prefers-reduced-motion`，也不准备减弱动态时的降级方案，所有效果始终展示**。生成器不再产出 `@media (prefers-reduced-motion: reduce)` 块，四个既有包也已移除。

但 Chromium/Edge 无头模式仍报告 `prefers-reduced-motion: reduce`，可能降低宿主自身动画或系统样式；验证工具仍必须覆盖该媒体特性，才能量到完整界面。**不覆盖它，仍可能量到宿主降级态，得出「功能全没生效」的错误结论。**

事故记录：五张截图全在降级分支拍的，每张都灰扑扑，包被冤枉了一轮。

注意：`--force-prefers-reduced-motion` 这个启动参数 **Edge 159 忽略它**。必须用 CDP 调用：

```js
await cdp.send("Emulation.setEmulatedMedia", {
  features: [{ name: "prefers-reduced-motion", value: "no-preference" }]
});
```

`selfcheck` 现在会检查每个 CDP 工具是否都做了这件事。

### 验证流程（出包后必跑）

按顺序，前一层不过不要进下一层：

| 层 | 命令 | 证明什么 | 不证明什么 |
|---|---|---|---|
| **1 结构契约** | `forge spec/<id>.spec.json` | 50 项：生成物符合架构 | 浏览器是否应用 |
| **2 独立验收** | `accept.mjs out/client.<id>.js spec/<id>.spec.json` | 任意包结构等价 | 同上 |
| **3 真实挂载** | `probe-mount.mjs <插件副本> <id>` | 走中心 `require.async` 能加载/卸载 | 每个开关是否生效 |
| **4 变异** | `mutate.mjs out/client.<id>.js spec/<id>.spec.json` | 验证器真能拦住缺陷 | 同上 |
| **5 差异** | `diff-packs.mjs` | 与邻居拉开多少项 | 观感好坏 |
| **6 能力** | `selfcheck.mjs` 的矩阵 | 每个包实际具备哪些能力 | 渲染是否正确 |
| **7 括号** | 已并入 `forge`（50 项之一） | 样式表结构完整 | 规则是否匹配 |
| **8 渲染值** | `read-rendered.mjs out/preview-<id>.html` | **计算值是否带包的颜色/动画** | 逐开关 |
| **9 逐开关** | `verify-switches.mjs out/preview-<id>.html` | **每个 CSS 开关是否真的改变渲染** | JS 驱动的开关 |
| **10 真机 tab** | 重载/完整重启 DSH；新包与现有四包分别切到底板 0% 与 >0%，查看 轨迹/上下文/编队 | **对话区 tab 材质由 active pack 提供，不依赖底板层** | 自动替代真机 |

**第 8 层是分水岭。** 它读 `getComputedStyle` 的真实值。看到这样的输出才算过：

```
"h1 text-shadow": "rgba(240, 140, 174, 0.28) 0px 0px 12px, ..."
"#root::before content": "\"\""
"#root::before anim": "rmSweepWing"
"primary bg": "linear-gradient(rgb(242, 152, 182), rgb(140, 174))"
```

如果全是 `none` / `auto` / `system-ui`，**包没生效**，不要往下走。

### 第 9 层的预期边界

`verify-switches.mjs` 会报告 6 项 INERT，**这些是探针能力边界，不是包缺陷**：

| 开关 | 为什么探针测不到 |
|---|---|
| `fonts` / `darkLock` / `tabTitle` | **JS 驱动**——由 `mount()` 读写，不产生 CSS 规则 |
| `focusRing` | 需要真实键盘聚焦（`:focus-visible`），CDP 的 `.focus()` 不触发 |
| `rowHover` | 需要真实鼠标悬停 |
| `plate` | 该开关的作用是**清除**背景，本来就空 |

判断标准：**CSS 驱动的开关必须全部 ACTIVE**；JS 驱动的靠 `probe-mount` 覆盖。

---

## 一、先看清：这两个风格包到底「差」在哪
把颜色抽掉之后，清宵和赛博朋克的差别只有八个轴。这八个轴才是「风格」，颜色只是它们的载体。

| 轴 | 取值 | 清宵 | 赛博朋克 | 观感后果 |
|---|---|---|---|---|
| `topEdge` | hairline / tape / curtain / wings / none / thread / warp | hairline | tape / curtain | 窗口顶边：扫光 / 静态胶带 / 中线向两侧幕布 / 左右双翼光带 / 无；`warp` 为跃迁星轨 |
| `hover` | single / loop / none | single | loop | 悬停会话行时，光**扫一次**，还是**反复扫** |
| `buttonMotion` | breath / pulse / none | breath | pulse | 主按钮**单色呼吸**，还是**内黄外青双色脉冲** |
| `logoMotion` | glitch / aura / sheen / none / heartbeat / foxfire / channel / blade / ignite / focus / holosweep | aura | glitch | Logo 动效轴；`foxfire` 狐火吐息、`channel` 信道共振、`blade` 刀光残影、`ignite` 炉心点火、`focus` 全息对焦、`holosweep` 全息扫频 |
| `edges` | chamfer / bracket / rule / horizon / none | chamfer | bracket | 切角（clip-path），还是四角括号 |
| `type` | serif / mono / display / inherit | serif | display | 宋体，还是 MiSans 终端感 |
| `spin` | linear / steps / counter / dual / diamond / sunrise / array / strobe / orbit / petal / signal / eye / charge | linear | steps | 生成态旋转轴；`petal` 灵火双瓣、`signal` 信号格、`eye` 赤瞳、`charge` 充能环 |
| `tempo` | slow / medium / fast / dawn | slow | fast | 全部动效的整体速度 |

### 第二批轴（v2）：为什么需要它们

第一轮做冰皇时，八个轴照抄了清宵，只换配色。结果 `tools/diff-packs.mjs` 量出来 **23/23 项结构完全相同，差异 0** —— 这是「同一个包换颜色」，不是新风格。

原因很直接：前八个轴能区分「清宵 vs 赛博朋克」，因为这两者的差异足够大（宋体 vs 终端、慢 vs 快、切角 vs 括号）。但当两个包都属于「暗色、古典、慢速」这一类时，八个轴就不够用了。于是补了三条：

| 轴 | 取值 | 影响什么 |
|---|---|---|
| `rowMark` | wash / spine / outline / frame / rise | **选中会话行怎么宣告自己**：左侧渐隐的柔光 / 硬边 2px 竖条 + 平铺底色 / 只有 1px 内描边不填色 |
| `light` | glow / frost / flat / rim | **光的质感**：彩色宽光晕 / 紧凑镜面高光无外扩 / 完全无光晕只用色块与线 |
| `reveal` | sweep / scan / bevel / slide / pupil / blush | **悬停揭示什么**：光带掠过 / 重复扫描线 / 静态内边缘（无动画） / 从左滑入并落定 |

这三条是**纯视觉可感知**的差异，而且互相正交：`light: frost` + `rowMark: spine` + `reveal: bevel` 得到的是「冷硬、克制、无动画」；`light: glow` + `rowMark: wash` + `reveal: sweep` 得到的是「柔和、流动、有呼吸」。两者共用一个调色板也依然一眼能分。

冰皇最终取 `tape / single / pulse / aura / bracket / serif / steps / medium` + `spine / frost / bevel`，与清宵的差异从 **0/23 提升到 13/23**。

剩下 10 项相同是**有意的**：字体锁定、滚动条、焦点环、底板、标签页接管这些是「机制」而不是「风格」，共用同一套实现才不会出现「这个包的焦点环和那个包不一样」这种噪音。

---

## 二、两条创作路径

> **动手前必读：这套框架有一道强制门禁。** 拿到图片或文案后，**不能直接出包**。必须先逐项确认 23 个功能项，再输出汇总清单做二次确认，两次都过了 `forge` 才肯生成。这是代码强制的，不是建议——见第二节末尾「确认门禁」。

> **另一条铁律：静态检查通过 ≠ 功能生效。** 出包后必须做**渲染验证**（第 0 节的验证流程）。`forge` 的 50 项契约只匹配 CSS 文本，不证明浏览器真的应用了它。这个区别已经造成过一次事故：一个未闭合的 `@keyframes` 让浏览器丢弃了 124 条规则，而 47 项检查全绿。

### 路径 A：从图片

```bash
# 1. 读图，拿到调色板 + 对比度报告，落一份 spec 草稿
python tools/from-image.py 参考图.png --id <id> --name <名字> \
  --tagline "离火 · 长夜未央" \
  --design "type=serif,edges=chamfer,hover=single,logoMotion=aura,buttonMotion=breath,topEdge=hairline,spin=linear,tempo=slow"

# 2. 打开 spec，写文案（tagline / emptyLine / tabBase / tabWorking / workingLabel）
# 3. 出包
node tools/forge.mjs spec/<id>.spec.json

# 4. 看可读性
node tools/forge.mjs spec/<id>.spec.json --audit
```

取色器会自己判断「这张图有没有可用主色」。UI 截图、纯灰照片会被**如实拒绝**而不是给你一个灰色当主色——那种情况下用 `--accent '#e2563f'` 自己指定。

### 路径 B：从文字

跳过取色，直接写 spec。最小可用 spec 只有五个字段：

```json
{
  "id": "<id>",
  "name": "<名字>",
  "en": "<EN>",
  "tagline": "<一句设定>",
  "palette": { "ink": "#120e16", "accent": "#e2563f" }
}
```

其余全部有默认值。`node tools/forge.mjs spec/<id>.spec.json` 直接出包。

### 确认门禁（强制，不可跳过）

**这是框架的底层逻辑，不是可选步骤。** 用户给了图片或文案之后，流程必须是：

```
素材 → 指定参考包（或选择自由创作、不参考任何风格包） → 逐项提问 → 汇总清单 → 二次确认 → 才允许生成
```

为什么做成硬门禁：冰皇第一版是直接从取色加八轴猜测做出来的，结果 `diff-packs` 量出 **23/23 项与清宵完全相同**，整个包重做了一遍。事后问一遍的代价是一次对话，事后返工的代价是全部重来。

#### 槽位：身份不是键名

**槽位（slot）才是功能项的身份，不是键名。** 三个包对同一个能力各叫各的：

| 槽位 | 清宵 | 赛博朋克 | 冰皇 |
|---|---|---|---|
| `plate` | `inkPaper` | `plate` | `polarPlate` |
| `topEdge` | `swordLight` | `hazard` | `aurora` |
| `logo` | `logoAura` | `logoGlitch` | `frostAura` |
| `progressBar` | `qiBar` | `stamina` | `starcall` |

按键名跨包对齐，找到的关系是零；按位置对齐才有意义。**槽位清单从已安装的插件实时读**（`lib/slots.js` 的 `slotTable()`），不写死数字——插件升到 24 项，门禁自动要求 24 项。

这条是踩过坑才改的：门禁原先硬编码「23 项缺一不可」，而插件在我们对话期间就从 0.36.29 走到了 0.36.32。硬编码的数字在发布那一刻就开始过时。

#### 三步操作

```bash
# 1. 显式指定参考包（1 个或多个），或选择自由创作（不参考任何风格包）——没有默认值
node tools/interview.mjs spec/<id>.spec.json --reference qingxiao
node tools/interview.mjs spec/<id>.spec.json --reference qingxiao,cyberpunk
node tools/interview.mjs spec/<id>.spec.json --reference none   # 自由创作（references: [], freeCreation: true）

# 2. 看还差哪些槽位没定
node tools/interview.mjs spec/<id>.spec.json

# 3. 逐项记录（四种答法）
node tools/interview.mjs spec/<id>.spec.json --ask darkLock --keep
node tools/interview.mjs spec/<id>.spec.json --ask topEdge --custom "改回光带，色改冰霜"
node tools/interview.mjs spec/<id>.spec.json --ask progressBar --diff "中点向两端展开"
node tools/interview.mjs spec/<id>.spec.json --ask progressBar --original "原有效果简述"

# 多个参考包时，keep 必须说明跟谁对齐
node tools/interview.mjs spec/<id>.spec.json --ask darkLock --keep --against qingxiao

# 4. 汇总清单，整体确认
node tools/interview.mjs spec/<id>.spec.json --summary
node tools/interview.mjs spec/<id>.spec.json --approve

# 5. 现在才能生成
node tools/forge.mjs spec/<id>.spec.json
```

#### 门禁的六条硬规则

| 规则 | 行为 |
|---|---|
| **参考包或自由创作必选其一** | 未声明参考包时 `--ask` 与 `forge` 都拒绝；`--reference none` 进入自由创作（`references: []`, `freeCreation: true`），槽位结构改读插件实时结构与 `SLOT_NAMES` |
| **自由创作禁用 keep** | 无参考包时 `keep` 没有对齐对象，只允许 `custom` / `diff` / `original`（`original` 需附原有效果说明），`--keep` 会直接报错 |
| **槽位数由插件决定** | 从安装的插件读，不写死。插件增删开关，要求随之变化 |
| **每个 `keep` 指明对齐对象** | 多参考包时必须 `--against`；单参考包自动推断 |
| **`custom` / `diff` / `original` 必须带说明** | 只写「自定义」「保留原有」或「差异化」而不说做什么，视为未答 |
| **自定义修改的「保留原有」** | 处理已有风格包时，每个功能项/设计轴弹窗在「都不满意」上方新增「保留原有：<该风格包该项当前效果简述>」；记录为 `original`，简述原有效果 |
| **必须整体批准** | 逐项合理的选择加起来仍可能是错的包 |
| **决策改动才失效** | 改设计轴或某槽位的决定 → 门禁重关；**只改配色或文案 → 放行** |

#### 没有万能后门

早期有一个 `--skip-confirmation`，能绕过全部检查——等于门禁形同虚设。现在拆成两个各管一种情况、且都要校验的参数：

| 参数 | 用途 | 拒绝条件 |
|---|---|---|
| `--regenerate` | 重新生成**已批准**的包 | spec 里没有批准记录 |
| `--transcribe` | 生成**转写**既有包的 spec | 未标记 `"transcription": true` |

新设计两者都不适用。这是刻意的：绕过必须是一次明确的、有据可查的选择，而不是一个随手加的 flag。

#### 版本号不参与结构比较

结构指纹只含**槽位数与全部键名**，不含插件版本号。

这是实测修出来的：插件从 0.36.32 升到 0.36.35，`count` 与 `keys` 逐字节相同，但旧指纹把版本号也算进去，于是判定漂移、拒绝出包——一个从未改动的包被版本升级卡住。版本是元数据，不是结构。它单独记在 `pluginVersionAtApproval` 里，供报告追溯，不参与判定。

#### 为什么配色不触发补确认

按你的判断：重新上色不是设计决定，而槽位增删是。所以指纹只覆盖设计轴与逐槽位决定，不覆盖 palette 与 copy。

同时存一份**结构指纹**（插件版本 + 全部键名有序列表）：插件发版导致槽位增删时，即使 spec 一个字没动，门禁也会重新关闭，并列出新增/移除了哪些键。

#### 槽位语义名是人工维护的

`lib/slots.js` 的 `SLOT_NAMES` 是一张手写的标签表，**不从插件自动生成**。这是有意的：槽位语义名是框架的词汇表，不该由插件的措辞单方面决定。

插件新增开关时，表会短一项，门禁拒绝并要求补名。为了让补名不用翻源码，**报错会带上插件自己的写法**：

```
需要补语义名的槽位（插件新增，SLOT_NAMES 尚未覆盖）:
  · 第 24 项  `probeExtra`  插件里叫 「探针新增项」 / PROBE EXTRA / 分组 notice

  在 lib/slots.js 的 SLOT_NAMES 第 24 位补上名字，再逐项确认。

  ✗ slot 24 (probeExtra) has no semantic name yet
    — 插件里叫 「探针新增项」 / PROBE EXTRA / 分组 notice / 默认关
    — add it to SLOT_NAMES in lib/slots.js, then decide it
```

四样信息一次给全：位置、键名、插件的中文标签与英文名、所属分组与默认状态。补完名字再逐项确认，流程继续。

#### 弹窗交互协议

逐项确认的弹窗本身就是交互契约，下面七条没有例外：

| 规则 | 行为 |
|---|---|
| **一问一弹** | 每个弹窗只放一个槽位的问题，不把多个槽位堆进同一个弹窗——否则「进入下一项」无从谈起。 |
| **中文名在前** | 问题里写「中文名（英文槽位）」，如「输入框（composer）」「标签页标题（tabTitle）」。只写英文槽位名，用户会把它误当选项之一。 |
| **选项构成** | 设计轴/效果类选择题：选项 1、2 都是框架内没有的全新效果（选项 2 参照选项 1 的方向再给一个）；选项 3 取框架已有取值里最匹配目标风格的一条；**使用「自定义修改」处理已有风格包时**，在「都不满意」上方新增一项「保留原有：<该风格包该项当前效果简述>」（记录为 `--original`）；最后固定为「都不满意」——选了它就默认按目标风格再出几个新方案。推荐的那一项在选项 label 的最前面加醒目标记（形如「🔷推荐🔷 A 文字」），题干里不再写推荐。选项标签不加括号注释。文案类问题（tagline/emptyLine/sendHint 等）每个选项的说明里要写清该文案与角色背景的渊源。 |
| **整体方案不给自定义** | 第一轮选整体路线的弹窗**不加**自定义选项——必须先选一条路线；选项说明用中文简述，不列英文轴值（`topEdge=curtain` 之类）。 |
| **说明位置与效果** | 问题题干先简要说明该槽位/轴在界面上大概的位置、什么时候出现、有什么效果；选项说明只写该选项会造成什么不同，不重复复述位置。 |
| **非首项必有「上一项」** | 同一轮里只要不是第一个问题，选项里必须加一个「上一项」按钮；点它回到上一题重选。 |
| **选中 + 提交才前进** | 选中一个选项、或在输入框写下自定义内容，只是「待提交」；必须再点一次「提交」才进入下一项或下一步。只选中就跳下一项不算。 |

「上一项」在 CLI 侧对应 `--prev`：撤销最近一条决定，让该槽位回到未决再重新弹。

```bash
node tools/interview.mjs spec/<id>.spec.json --prev            # 撤销最近一条决定（回到上一项重选）
node tools/interview.mjs spec/<id>.spec.json --ask <slot> ...  # 重选后重新记录
```

#### 例外

`--regenerate` 只用于批准已记录的包（内部校验），`--transcribe` 只用于标记了 `"transcription": true` 的转写 spec（清宵、赛博朋克两份参照 spec 已标记）。新包一律走完整流程。

---

## 改包必同步说明文案

任何风格包在修改或优化（设计轴、效果、字体、motif、文案等）之后，必须同步更新设置页的说明文案：

1. `lib/describe.js` 的 `describeSlot` —— 按 `spec.design` 的新取值分支更新对应槽位的 `desc`；
2. `spec.labels` —— 每个槽位的 `label` / `en`（设置页里的功能项名称）；
3. 相关 `copy` 字段（如 `sendHint`、`tabBase`）。

然后重新 `forge`（生成器会把 `describeSlot` 写进 chunk 的 `desc`），不得只手改生成后的 chunk。校验：forge 契约 + `selfcheck` + 插件 `check.mjs`。

## 功能项生成原则（所有模式适用）

1. **槽位功能优先**：每个功能项先确保满足槽位原本的功能（如生成态标签要读起来像进行中状态、focusRing 要清晰指示焦点、进度条要看得出来在走、sendHint 悬停才出现等），在满足功能的前提下再贴合目标风格。候选方案按这个顺序筛选：功能不对直接淘汰，再比较风格贴合度。
2. **可读性红线**：不得生成会严重干扰可读性的效果；对话区（输入框、进度条、工作态 HUD、代码块、通知、空状态、发送提示）不要叠加过多遮挡性的特效。
3. **个性与动态**：除可读性红线与用户有特殊声明的项之外，其余功能项（侧栏、行选中/悬停、顶边、Logo、主按钮、焦点环等）的方案要重点突出目标风格的个性，槽位效果要动态且显眼（有特殊声明的项除外）。

## 快速制作模式（fast mode）

**在开始制作风格包时先问用户一次「是否开启快速制作」，只问这一句。** 开启后本轮不再逐槽位弹窗，框架按下面五步一口气走完：

1. **所有选项自动选推荐项**：框架站在用户角度，按目标风格为 15 条设计轴与 23 个槽位直接选推荐项并写入 spec。
2. **最终清单自查**：`node tools/quick.mjs spec/<id>.spec.json --reference <refs> --target "<目标风格>"`（无参考时 `--reference none`）。它会自动记录所有未决槽位（note = describeSlot），并逐项自查：目标风格关联（名称/标语/设计轴/说明齐全）、个性化程度（与每个参考包 ≥6 条设计轴不同，motif / 个性符号 / 主色不与其他包重复，功能项名称 ≥10 项按本包改写）、用户创作习惯（文案齐全、生成中前缀末尾留空格、标签页默认文案含个性符号、带 extras、配色完整）。全部通过才写入 fingerprint 并自动批准（`confirmation.fast = { enabled, target, at, audit }`）；有失败项则不批准、退出 1。
3. **自动制作**：直接 `node tools/forge.mjs spec/<id>.spec.json --regenerate`，照常跑 `accept`、`probe-mount`、`mutate`、`selfcheck`。
4. **只出卡片预览**：制作完成后不再生成逐项功能预览 HTML；只运行 `node tools/card-preview.mjs spec/<id>.spec.json`（读 `out/card.<id>.css`，输出 `out/card-<id>.html` 与 `out/card-<id>.png`），把风格包卡片截图交给用户预览。
5. **是否加入插件由用户手动确认**：预览后由用户拍板；未确认前不改插件 lib/、不登记 `PACK_ROSTER`、不发布。

## 素材收集 Skill（内嵌 material-collector）

框架内嵌一份 material-collector 素材收集 Skill 的同步副本：`integrations/material-collector/`（入口 `SKILL.md`，版本见 `VENDOR.json`，覆盖说明见 `FRAMEWORK_MODE.md`）。制作 / 优化风格包需要为目标收集素材时调用它。

**框架调用模式（强制覆盖上游规则）**：
- 默认**不收集视频、也不询问用户是否收集视频**：视为用户已明确「不要视频」，禁止弹 `ask_user_question` 问视频，不派 `video-scout`，不建 `_视频` 目录。
- **只收集图片与文案素材**：官方图 / 同人图（沿用素材收集 Skill 现行图片配额 15/8/30 与验收规范）以及 `<目标名>_资料卡.md`；不收集视频，不收集表情包。

**版本同步**：素材收集 Skill 源（`ArstraOBY-Studio-Skills/skills/material-collector` 的 `package.json` 版本）更新后，运行 `node tools/sync-material-skill.mjs`。脚本会重拷贝上游文件、重新注入框架调用模式并更新 `VENDOR.json`；`node tools/selfcheck.mjs` 会比对内嵌版本与源版本，不一致即失败并提示该命令。

## 内嵌到 easy-style 插件与同步

本框架不再有独立 Skill 包：Skill 文档与框架快照都内嵌在 easy-style 插件仓库（GitHub：`https://github.com/ArstraOBY/dsh-easy-style`）的 `skills/easy-style-pack-forge/` 与 `vendor/easy-style-pack-forge/`。更新框架后运行 `node tools/sync-vendor.mjs`（以及 `forge` 成功后的自动同步）只更新插件内 `vendor/easy-style-pack-forge/`；`selfcheck.mjs` 核对插件内 `VENDOR.json` 版本/文件数与框架一致，不一致即失败。Skill 文档（`SKILL.md` + `references/`）直接维护在插件仓库的 `skills/easy-style-pack-forge/`，随插件仓库提交/推送到 GitHub，不再由外部独立副本覆盖。

## 三、spec 全貌

```
id          必填  slug，小写字母/数字/连字符，2-31 字符。会成为 CSS 作用域和样式表 id
name        必填  中文名
en          必填  英文名（自动大写）
tagline     必填  一句设定
prefix      可选  1-4 小写字母，@keyframes 前缀。默认取 id 前两位

palette     必填  ink（底色）、accent（主色）；text / textDim / paper / danger / mono / displayStack 可选
roles       可选  primary / secondary / tertiary / quaternary / highlight 五个槽位
                 每个 { name, hex }：name 是 token 名（如 cyan / jade），hex 是值
                 不写则从 accent / accent3 推导
swatches    可选  正好 4 个色值（卡片色板）。不写则从 roles 推导
fontImports 可选  https 字体 URL 数组。断网时静默回退本地栈

design      可选  八个轴，见上表
keys        可选  按槽位改名，如 { "topEdge": "swordLight" }
labels      可选  按槽位改中英标题
groups      可选  按分组改 label / en / note
enabled     可选  按槽位改默认开关状态
copy        可选  tabBase / tabWorking / emptyLine / workingLabel / dockGlyph / sendHint / tabScramble / tabGlyphs
slider      可选  key / label / en / def（0-100，5% 网格）
```

`copy.tabBase` 与 `copy.tabWorking` 会分别生成该风格包自己的两个可编辑文本框：**标签页标题文字**（默认 `tabBase`）与**生成中标签文字**（默认 `tabWorking`，包含末尾分隔符/空格）。两者都是 pack 自身设置，切换风格包时各自读取自己的

`copy.tabScramble` 默认 `false`：生成的包**不带**「每隔一段时间把一个字符换成乱码」的标签页标题效果。只有显式写 `"tabScramble": true` 才会生成该效果，并用到 `copy.tabGlyphs`（替换字符集）与 `copy.tabGlyphDelay`（间隔毫秒，≥3000）；赛博朋克是唯一开启的包。文案；不要复用其它包的文案，也不要改成全局共享默认值。

### 五个角色槽位是怎么用的

生成器只认**槽位**，不认颜色名。所以清宵可以把 primary 叫 `cyan`、赛博朋克把 primary 叫 `yellow`，生成出来的规则一模一样：

| 槽位 | 用在哪 |
|---|---|
| primary | 焦点环、光标、输入框描边、主按钮底、选中行、进度条、滚动条 |
| secondary | 标题辉光外圈、警示条纹、目标栏、发送提示、脉冲外晕 |
| tertiary | 行内代码、红青分离的"红"侧 |
| quaternary | 会话行配色循环第四色 |
| highlight | Logo、顶边光带高光 |

---

## 四、产出的东西

`forge` 写两个文件：

| 文件 | 用途 |
|---|---|
| `out/client.<id>.js` | 风格包本体，放进插件的 `lib/` |
| `out/card.<id>.css` | 风格卡片轮廓，粘进中心 `injectStyles()` |

### 接进插件（三步）

1. 复制 `client.<id>.js` 到 `D:\My AI\Plugin\dsh-easy-style\lib\`
2. 在 `lib/client.js` 的 `PACK_ROSTER` 加一行：

```js
{
  id: "<id>",
  name: "<名字>",
  en: "<EN>",
  tagline: "<一句设定>",
  swatches: ["<c1>", "<c2>", "<c3>", "<c4>"],
  chunk: "./client.<id>.js"
}
```

3. 同文件 `PACK_CARD_CLASS` 加一行，并把 `card.<id>.css` 粘进 `injectStyles()`：

```js
const PACK_CARD_CLASS = {
  none: "easy-packcard-none",
  qingxiao: "easy-packcard-qx",
  cyberpunk: "easy-packcard-cp",
  <id>: "easy-packcard-<pf>"       // ← 新增
};
```

`package.json` 的 `files` 已经包含 `lib`，新分片自动进包，不用改清单。

### 加包时容易漏的四处清单

插件里有四处硬编码的包清单，漏掉任何一处都会让断言或探针「通过但没覆盖」：

| 位置 | 作用 | 漏掉的后果 |
|---|---|---|
| `check.mjs` 的 manifest id 校验数组 | 校验 chunk 以包名注册 | 新包的 id 拼错不会红 |
| `check.mjs` 的 CJK `BUNDLES` | 乱码扫描范围 | 新包的乱码不会被发现 |
| `check.mjs` 的 `packSrcs` | 「不得用宿主不发出的类名」 | 新包可能带上死选择器 |
| `scripts/cjk-inventory.mjs` 的 `FILES` | 字库清单来源 | 报错指向新包，根因却在扫描清单 |
| `check.mjs` 的 `cardRule` 正则 | 设置页排版豁免 | 卡片的字距/切角被当成控制台污染 |

`probe-cardart.mjs` 的 `packCardBlock()` 也有个陷阱：它原本以赛博朋克最后一条声明为区块终点，追加第三张卡后会把新卡**静默截掉**而探针照样通过。现在以「plate layer」注释为终点，多少张卡都能取全——改卡片 CSS 时别把那条注释挪走。

### 栅格：三列固定，不是 auto-fill

卡片栅格是 `repeat(3, minmax(0, 1fr))`。用 `auto-fill minmax(150px,1fr)` 时，宽面板能挤下四列，第四张卡会跟前三张并排——布局于是取决于窗口宽度，而名单位置不该有这种含义。固定三列后第一行永远是前三张，后续每张换行落在第一列。`minmax(0, 1fr)` 保证窄面板下是收缩而不是溢出，768px 以下仍整体折叠成单列。

---

## 六、风格包卡片的设计逻辑

卡片是用户看到的第一眼，它必须和包内的观感同源。这一节把「卡片怎么设计」写成可复用的规则。

### 6.1 两种卡片排版，由能力表决定

中心渲染卡片有三条分支，由 `PACK_CARD_LAYOUT` 决定，**不能按 id 硬编码**：

```js
const PACK_CARD_LAYOUT = {
  qingxiao: "stacked",
  frostcrown: "stacked"
  // 未登记的包走 "inline"
};
```

| 排版 | 结构 | 适用 |
|---|---|---|
| `stacked` | `plate` 底层 + `body` 内层 + **三行**（16px 衬线名 / 11px 副标题 / 10px 等宽英文名） | 有「角色设定集」气质的包 |
| `inline` | 无 plate、无 body，**两行**（名字与英文名同行 / 副标题） | 紧凑、终端感、不想占高的包 |

**陷阱**：这条分支原本写死 `entry.id === "qingxiao"`，于是冰皇静默落进 `inline`，而它的 CSS 却在找 `.easy-packcard-body` 与 `.easy-packcard-plate` —— 两个元素根本没渲染。卡片「看起来差不多对」，实际丢了底板、内层 padding 和英文行。`probe-cardart` 抓不到，因为它手写 DOM。

### 6.2 尺寸必须从邻居抄，不能自己发明

`stacked` 卡的七个数字是固定契约，四张卡靠它等高：

| 项 | 值 |
|---|---|
| 卡片 | `padding: 0`、`overflow: hidden`、`border-radius: 10px` |
| 内层 `body` | `padding: 10px 12px`、`flex column`、`gap: 2px` |
| `top` 行 | `min-height: 20px`、`gap: 6px` |
| `name` | 16px / 行高 22px / 字距 `.16em` |
| `tagline` | 11px / 行高 16px |
| `en` | 10px / 行高 14px / 字距 `.2em` / `margin-top: 1px` |
| 实测结果 | **四张均 79px 高** |

自创 padding 或行高会立刻破功：上一版冰皇就是因为少了内层 `body` 与 `line-height`，卡片只有 61px，矮在三个 79px 旁边。

### 6.3 装饰从设计轴推导，不另起炉灶

卡片的装饰应该能追溯到包的轴，这样卡片和包内观感才同源：

| 包内轴 | 卡片上的体现 |
|---|---|
| `edges` | `chamfer` → 卡片切角；`bracket` → 四角括号；`rule` → 左侧竖线 |
| `type` | `serif` → 名字用衬线；`mono`/`display` → 名字用等宽 |
| `light` | `frost` → 装饰用 `conic-gradient` 棱面（分面受光）；`glow` → 装饰用径向柔光 |
| `rowMark` | `spine` → 左侧 3px 实心竖条；`wash` → 渐变竖条 |

各包的底板图形：清宵是**月轮 + 云纹**（偏移圆环 + 两团扁椭圆），赛博朋克是**警示条纹**，冰皇是**双冰晶**（大六边形 + 小金晶体）。

### 6.4 三个必须避开的坑

1. **`clip-path` 会连 `border` 一起裁。** 给六边形加 1px 描边，裁完只剩几段断线，看起来像乱码。要棱面感就用 `conic-gradient` 分面填充，不要描边。
2. **`clip-path` 也会裁掉 `box-shadow`。** 切角卡的激活态要用 `inset` 内环，外发光根本不会渲染。
3. **卡片文案的真相在 chunk 导出层。** `SettingsSection` 解析顺序是
   `def === undefined ? entry.name : (def.name || entry.name)` —— **chunk 的 `exports.name/en` 优先于 `PACK_ROSTER`**。改名必须改 spec 再 `forge` 重生成，只改 roster 会被 chunk 覆盖。`check.mjs` 有一条断言逐包比对两处，任一处不一致即红。

### 6.5 探针要复刻真实 DOM

`probe-cardart.mjs` 手写卡片标记。它能证明「CSS 对它拿到的 DOM 是对的」，**不能**证明「hub 真的产出那个 DOM」。所以：

- 卡片的 DOM 结构改动，要在 `client.js` 的 `PACK_CARD_LAYOUT` 与三分支里核对，不能只看探针绿；
- 探针里的卡片标记必须与中心渲染的分支一致（`stacked` 卡要有 `plate` + `body` 两层）；
- 断言比对的是**实测渲染值**（`getComputedStyle` 拿到的字距、字号、行高、padding），不是源码字符串。

### 6.6 卡片装饰的细节、层次与质感（硬性）

后续制作风格包卡片的装饰图形必须注重细节、层次和质感，禁止粗制滥造。

- 复杂题材（羽翼、花瓣、龙鳞、雪花、云纹等）不允许用几根直线、三角形或单层平涂剪影草率拼凑。先准备写实参考图（AI 绘制或人工绘制），提取轮廓并矢量化；需要层次时按明暗/结构分层（例如羽翼：暗部羽面 → 主羽 → 亮面 → 羽缘高光），让每片羽毛/花瓣/鳞片有独立轮廓并叠色。
- 左右成对装饰必须用同一组几何严格镜像（同一路径加 `translate(w 0) scale(-1 1)` 或等价翻转），禁止左右各画一次造成一边大一边小。
- 预览必须同时给出 2× 放大与实际尺寸（如 140×58），确认细节在实际卡片上仍可读、不糊、不压名称；未出预览不得写入插件。
- 验收至少运行 `node tools/card-preview.mjs spec/<id>.spec.json` 目视卡片、`probe-cardart` 与 `selfcheck`；不得用「有背景图 / 有 motif」代替质感检查。

---

## 五、验收

```bash
node tools/forge.mjs spec/<id>.spec.json        # 生成时自检 50 项，不过不写盘
node tools/accept.mjs out/client.<id>.js spec/<id>.spec.json   # 独立验收
node tools/probe-mount.mjs <插件副本> <id>       # 走中心真实加载路径
node tools/render-preview.mjs out/client.<id>.js --plate 100 --anim-phase 3.6   # 出可看的效果页
node tools/classify.mjs <插件副本路径>              # 用插件自己的 check.mjs 分类结果
node tools/mutate.mjs out/client.<id>.js spec/<id>.spec.json  # 变异测试验证器本身
```

四个层次的验收，缺一层都不算完成：

| 工具 | 验证什么 | 不能替代什么 |
|---|---|---|
| `forge` 自检 | 生成物的结构契约（50 项） | 真实加载 |
| `accept` | 任意包的独立契约 | 中心的加载路径 |
| `probe-mount` | 中心的 `require.async`、roster、挂载、卸载 | 真机视觉 |
| `render-preview` + 截图 | 实际渲染出的像素 | DSH 真机 |

`render-preview` 有两个截图参数，都不是装饰：

- `--plate N`：底板滑杆默认 0%，产品上是对的（壁纸要原样透出），但预览时 0% 等于屏幕上没有角色色。`--plate 100` 按运行时的方式画上底板。
- `--anim-phase N`：顶边光带的动画首末帧是 `opacity: 0`，无头截图落在 t=0 会拍到空白，看起来像"功能没做"。这个参数把动画偏移到可见相位。

`forge` 每次出包都跑一遍 50 项结构契约，任何一项不过就不写盘。这些契约是插件架构的硬要求，不是我的偏好：

- 每个选择器都经过 `api.guard`（开关才能即时生效，两个包才不会撞类名）
- 顶边画在 `#root`，**不能**画在 `.frame::before`（Windows 宿主用它画标题栏）
- 底板走 `api.plate()`，**不能**用 `body` 背景（有壁纸时会被盖到壁纸后面）
- 三个 `--easy-surface-*` 变量必须存在；底板滑杆键唯一为 `plateOpacity` 且 `mount()` 读同一个键；不得自行接管 `.lc-*` tab 材质
- 不覆盖任何 `--dsw-alias-*`（那是主题跟别的插件打架的方式）
- 滚动条限定在外框，不能用 `*`（否则连设置弹窗一起染）
- 规则里不出现角色色字面量（只走 `var(--easy-*)`）
- **不得包含 `prefers-reduced-motion` 降级块**：风格包无视该媒体特性，所有效果始终展示（`validate` 的 50 项契约之一）

### 关于插件自带的 `check.mjs`

它是**两个已发布风格包的回归网**，不是新包的准入门禁。它按名字找 `easy-pack-qingxiao-style`、按字面值断言 `var(--easy-amber)`、断言某条规则必须排在另一条之后。新包不该为了通过它去复制那些字面值。

`tools/classify.mjs` 会把失败分成两类：

- **PORTABLE** — 任何包都该满足的性质。生成包在这里失败 = 框架有 bug。
- **PINNED** — 锁定清宵/赛博朋克具体写法的断言。新包可以不同。

用生成的分片替换掉插件里两个包后，实测结果：**PORTABLE 0 项，PINNED 16 项**。也就是说框架产出的包在结构契约上是干净的，剩下全是"它不是原来那个文件"。

---

## 六、这个框架刻意不做的事

**不替你做审美判断。** 取色器能读出主色，读不出"这个世界该不该有故障抖动"。八个轴必须你定——这是框架唯一不肯自动化的一步，因为它就是风格本身。

**不替你写文案。** `tagline`、`emptyLine`、`workingLabel` 这些是会显示给用户看的字，`forge` 只给占位，你改。

**不碰插件的中心逻辑。** 产出的包只做外观；缩放、贴底、壁纸、设置页外壳全部归中心。这是插件本来的架构，框架只是遵守它。

---

## 七、文件清单

```
lib/spec.js       spec 的规范化与校验（默认值、枚举、唯一性）
lib/palette.js    色彩计算：派生、WCAG 对比度、角色槽位
lib/generate.js   设计轴 → 身份层 CSS（分段表示，可渲染成源码或 CSS）
lib/assemble.js   spec + CSS → 完整 client.<id>.js（含 mount() 运行时）
lib/describe.js   槽位的人话描述（装配与提问共用，防止两处口径漂移）
lib/slots.js      槽位表：从已安装插件读真实开关、跨包按位置对齐、结构指纹
lib/confirm.js    确认门禁：逐槽校验、参考包与 against、设计/结构双重漂移检测
lib/card.js       风格卡片轮廓 CSS
lib/validate.js   50 项结构契约检查（静态 + 驱动 mount）

tools/interview.mjs      确认门禁入口：指定参考包 → 逐项记录 → 汇总 → 批准
tools/forge.mjs          主 CLI：spec → 包（未通过门禁一律拒绝）
tools/read-slots.mjs     从已安装插件读槽位与跨包差异（诊断用）
tools/from-image.py      图片 → spec 草稿（含透明通道处理与对比度报告）
tools/accept.mjs         独立验收任意包
tools/probe-mount.mjs    走插件中心的真实加载路径验证挂载/卸载
tools/render-preview.mjs 出可截图的效果页（真实 CSS，非 mock）
tools/shot-cdp.mjs       CDP 截图，与测量共享同一视口（避免坐标系错位）
tools/probe-bar.mjs      读伪元素的计算值，验证动画与渐变
tools/diff-packs.mjs     量化两包的结构差异（排除配色）
tools/compare-table.mjs  生成逐项对照表
tools/slot-dump.mjs      逐槽位导出实际 CSS 声明（取证用）
tools/mutate.mjs         变异测试：证明验证器真能拦住缺陷
tools/classify.mjs       用插件 check.mjs 的结果做可移植/锁定分类
tools/inspect.mjs        调试：看某个 spec 渲染出的具体规则

spec/qingxiao.spec.json    从源码反推的清宵 spec（参照包）
spec/cyberpunk.spec.json   从源码反推的赛博朋克 spec（参照包）
spec/qingxiao.spec.json    从源码反推的清宵 spec（参照包）
spec/frostcrown.spec.json  冰皇 spec（v2 确认记录：参考包、23 槽决定、双重指纹）
```

**回退**：整个框架在独立目录 `easy-style-pack-forge`，不依赖插件、不修改插件。删掉这个目录即完全回退；产出的包只有在你手动复制进 `lib/` 时才生效。

## 八、强制锁定深色
**每个风格包都锁定深色主题，且 spec 不能关闭这个开关。**

```js
spec.enabled.darkLock = true;   // 无条件
```

浅色的 `palette.ink` 会直接报错：

```
palette.ink #f0f4f8 is too light: every pack locks the colour scheme,
so the ink must be dark enough to carry the pack's text colours.
```

### 为什么

风格包是一个**主题**，它拥有自己的 ink。放宿主的浅色主题进来会同时坏两件事：

1. 包的正文色是照着**自己的 ink** 选的，落到宿主 ink 上对比度不足；
2. 面板底板回退成宿主灰底，与包的配色脱节。

所以浅 ink 是**错误**，不是静默关开关。早点报错，作者才知道要改什么。

### 运行时怎么锁

`darkLock` 不是 CSS 规则，是 JS 驱动：`mount()` 里写 `html{color-scheme}` 并回写 `body[data-ds-dark-theme]`。

关键约束：**这是一次「借用」，不是「接管」**。

DSH 每次 `theme/change` 都会把用户的配色重新投影到 `html{color-scheme}` 和 `body[data-ds-dark-theme]`。所以：

- **卸载时**必须把用户原本的配色**放回去**，而不是清空——清空等于删掉应用自己的调色板，整个窗口会停在浅色直到别的东西触发重绘；
- **挂载时**先快照宿主原本的配色，再从主题服务读权威值；
- **监听** `data-ds-dark-theme` 的变化并重新断言，否则窗口会半转换（深色调色板 + 浅色原生边框）。

### 三处登记点

| 位置 | 内容 |
|---|---|
| `spec.js` | `enabled.darkLock = true` 无条件；浅 ink 抛错 |
| `assemble.js` | `mount()` 里 `paintScheme` / `syncDarkLock` / MutationObserver / 卸载归还 |
| `selfcheck.mjs` | 三条断言：默认锁定、spec 显式关闭无效、浅 ink 被拒绝 |

三条断言都做过变异验证：允许 spec 关闭 → 拦住；不拒绝浅 ink → 拦住。

### 浅色版已经移除

三个既有包原本各有一份 `body[data-easy-pack]:not([data-ds-dark-theme])` 块，给设置页与账号菜单一块浅色底板。**已全部删除**。

理由：既然 `darkLock` 恒为真，`:not([data-ds-dark-theme])` **永远不可能匹配**——那是死代码。它是在「浅 ink 可以关掉墨色锁」那个年代写的，那条路径已经不存在。

对应的两条插件断言也改写了：原来要求「必须有浅色版」，现在只要求「各包的面板底板配方互不相同」——后者才是那两条断言真正要防的东西（生成器停止产出变量、或两个包被复制粘贴）。

## 九、分发给别人：vendor 快照

框架可以整包打进 DSH Skill（`easy-style-pack-forge`），让别人装完即用，不需要先有这份仓库。

**同步是自动的**：`forge` 每成功生成一个包，就会顺手把快照更新到最新。

```
$ node tools/forge.mjs spec/frostcrown.spec.json
       generated by forge 1.2.0
       synced Skill bundle vendor: wrote 1, removed 0  (37 files)
```

三条设计约束：

| 约束 | 理由 |
|---|---|
| **只在生成成功后同步** | 半成品框架（语法错、契约不过）绝不能覆盖一个能用的快照 |
| **不改 forge 退出码** | 包已经生成并验证通过；复制失败是 Skill 包的问题，不是包的问题 |
| **增量** | 只写变化的文件、删除上游已移除的文件。整目录重建会在 DSH 正读取时短暂抽走框架 |

手动命令仍保留，覆盖 forge 管不到的情况（只改文档没生成包）：

```bash
node tools/sync-vendor.mjs            # 立即同步
node tools/sync-vendor.mjs --check    # 对账：版本号 + 文件数
```

**`vendor/` 是快照，不是链接。** 忘了同步的失败模式是静默的——Skill 照常工作，只是用上周的工具。所以 `selfcheck.mjs` 会兜底检查：

```
✗ the Skill bundle's vendor snapshot matches this framework
  — vendor has 1.1.2 / 37 files, framework is 1.2.0 / 37 files
  — run: node tools/sync-vendor.mjs
```

框架独立使用（没装 Skill）时这条放行，因为「没有 Skill 包」不等于「框架坏了」。

统计在 `lib/vendor-manifest.js`，写入在 `lib/vendor-sync.js`——CLI 与 forge 共用同一套实现，否则对账产出的会是噪音而不是结论。

## 九、底板：一个名字，一套几何

「底板」在四层意义上出现，规则各不相同。**统一的是名字和几何，不统一的是颜色。**

### 9.1 控件叫法：恒为「底板」

| 项 | 值 |
|---|---|
| 键名 | `plateOpacity`（**唯一**） |
| 中文名 | 底板不透明度 |
| 英文名 | PLATE OPACITY |

键名就是 localStorage 的存储键。允许各包自取名字（清宵曾叫 `paperOpacity`）有两个坏处：同一个控件在三个包里有三个名字；改名字等于**静默重置所有用户已存的滑杆值**。

所以 spec 里写别的键名会直接报错，不是被悄悄改名。

### 9.2 几何：固定，写在生成器里

实测三个既有包的面板底板**结构完全同构**：

| 参数 | 值 |
|---|---|
| plate 几何 | `radial-gradient(120% 70% at 12% 0%)` + `radial-gradient(90% 60% at 88% 100%)` |
| plate stop | `62%` / `60%` |
| menu 几何 | `radial-gradient(130% 90% at 10% 0%)` + `radial-gradient(105% 85% at 92% 100%)` |
| menu stop | `66%` / `64%` |
| 纵向渐变 | `0.97 / 0.99 / 1`（menu 为 `0.985 / 1`） |

这些不再逐包声明。几何是设计常量，不是可调项。

### 9.3 光晕强度：唯一可调项，叫 `surfaceGlow`

```json
{ "surfaceGlow": 0.06 }
```

- 默认 **0.16**（清宵、冰皇、蕾米埃尔用这个）
- 范围 **0.02–0.40**，越界报错
- 赛博朋克用 **0.06**——只有默认的三分之一，因为霓虹光晕在小字后面会糊成一片色雾

这个比例是**设计判断，不是公式能推出来的**。所以做成显式字段，而不是从配色亮度反算。

`menu-plate` 的 alpha 由 `glow` 按固定倍数推导（`glow × 1.5` 与 `glow`），小菜单需要更实的底。

### 9.4 不统一的部分

- **色值**：每个包用自己的 primary / secondary / ink，这是包的识别特征
- **`surface` 轴**（`flat` / `slant` / `vignette`）：控制会话行与代码块的底色纹理，与面板底板无关

### 9.5 三条断言

`selfcheck` 第 9 组：控件名恒为底板、spec 不能改名、`surfaceGlow` 默认与边界。三条都做过变异验证。

## 十、能力矩阵自检

框架会检查**每个包实际能做什么**，而不只是「能不能生成」。

### 为什么需要

两个失败模式，都发生过：

1. **轴设了但分支没跑**。蕾米埃尔的 spec 同时有 `hover: single` 和 `reveal: bevel`——`reveal` 在分支链里排在前面，直接接管，于是悬停完全没有动画。没有任何报错，规则就是不生成。
2. **包丢了它原本有的能力**。按名字比对看不出来，因为每个包都给 keyframe 加了自己的前缀（`qxSweep`、`fcQi`、`rmSweep`），「缺 qxSweep」毫无意义。

所以能力按 **CSS 形状**识别，不按名字：滑入是 `background-size: 0% 100%`，幕布是 `CurtainL|CurtainR`。

### 检查对象

两类来源，**都查**：

| 来源 | 含义 |
|---|---|
| `installed` | 插件 `lib/` 里的包——这是框架必须跟上的地面真相 |
| `generated` | 框架 `out/` 里有、但插件还没装的包——做完了没装也得过关，否则缺口只在安装时才暴露 |

同一个包两边都有时，以插件里的那份为准（那是用户在跑的）。

### 两条判据

| 判据 | 内容 |
|---|---|
| **必需能力** | 每个包必须带面板底板、滚动条、通知、错误告警——这四项不是风格选择 |
| **不能丢** | 与 `capability-baseline.json` 比对，丢任何一项即报错 |

基线是**每个包各自的快照**，不是包间横比。横比会把「赛博朋克选择不要光晕动画」这种正当取舍误判为缺陷。

```bash
node tools/capability-baseline.mjs           # 重写基线
node tools/capability-baseline.mjs --check   # 只比对，不写
```

变异验证：把 `slide` 分支改成 `if (false)` 再生成，自检报

```
✗ remielle did not lose a capability — lost: 悬停滑入
  — an axis is set but its branch no longer emits
```

### 自检会打印覆盖表

```
  capability coverage
                  cyberpun  frostcro  qingxiao  remielle
    顶边扫光            ·         ✓         ✓         ✓
    顶边幕布            ·         ·         ·         ✓
    悬停滑入            ·         ·         ·         ✓
    ...
```

只打印至少有一个包具备的行——没人用的能力是噪音，轴表已经记录了存在什么。

## 十二、对话区 tab 材质与底板解耦（0.36.36 事故）

**事故表现**：清宵和冰皇能透出底板，赛博朋克与新加的蕾米埃尔却回退成宿主原生深灰。根因不是某个包的配色，而是两层条件叠在一起：

1. 赛博朋克与蕾米埃尔当时的存储配置是 `plateOpacity: 0`（默认值），不会生成 `#easy-plate-layer`；旧 hub 的对话区 tab 规则只匹配 `data-easy-plate-active="on"`，于是不命中。
2. 清宵的 `syncPaper` 误读了已废弃的 `paperOpacity`（实际滑块键是 `plateOpacity`），`Number(undefined)=NaN` 落入 100% 分支，底板层永远存在，所以“看起来正常”；冰皇当时只是底值为 80%，调到 0% 同样会暴露。离线探针在 40% 时四包表现一致，在 0% 时赛博/冰皇/蕾米埃尔都会退回原生 `rgb(24,25,28)`/`rgb(35,35,36)`。

**修复后的契约**：

| 角色 | 责任 |
|---|---|
| hub / 插件 | 对话区 tab 规则门禁为 `body[data-easy-ui="on"][data-easy-pack]:not([data-easy-pack="none"])`，与底板层无关；`_viewArea` 直接子节点透明；`.lc-root` 透明；`.lc-card/.lc-pulse-header/.lc-pulse-inspector` 和 `--lc-*` 派生变量使用约 18/24/20% 的半透明包材质；默认包与 `uiAlpha=100` 保持宿主原生；frame 让位仍只在真底板层存在时发生。Session/Workspace 行悬浮说明卡片（原生 `HoverCard` compact，portal 到 `body`，内容区后缀 `_hoverContent`）由 hub 全局规则使用 `--easy-surface-base` + `--easy-surface-menu-plate`，固定 100% 不透明，不受 `--easy-ui-a`、底板层或 `plateOpacity` 影响 |
| 风格包 | `body[data-easy-pack="<id>"]` 根块必须暴露 `--easy-surface-base`、`--easy-surface-plate`、`--easy-surface-menu-plate`；底板滑杆键唯一为 `plateOpacity`，`mount()` 必须读取同一个键；0% 时调用 `clearPlate()`；不得写 `.lc-root/.lc-card/--lc-*` 等 tab 内部材质，也不要假设底板层一定存在 |

**框架强制点**：`accept/forge` 新增 4 项结构契约（48→52）：三个 surface 变量存在、唯一 `plateOpacity` 滑杆、`mount()` 读 `plateOpacity` 且不读 `paperOpacity`、不得接管 `.lc-*` tab 材质；`selfcheck` 新增 3 项（35 项）验证生成分片、变量和 `validatePack` 拒绝旧键；`read-rendered` 输出三个 `--easy-surface-*` 计算值。新包仍需按第 10 层真机检查：底板 0% 与 >0% 都看 `轨迹/上下文/编队`，并确认切到其它包不会丢材质。

**HoverCard 材质补充（框架 1.11.1）**：Session/Workspace 行的悬浮说明卡片由 hub 统一接管；生成的风格包无需也不要声明该卡片的专属选择器，只要保证根块暴露 `--easy-surface-base`（不透明颜色）与 `--easy-surface-menu-plate`（至少包含 radial-gradient 与 linear-gradient 两层），新包即自动获得与 Tooltip/AccountMenu 一致的固定 100% 不透明底板。`accept/forge` 的 surface 检查新增两项：base 必须是不透明 `#rrggbb`，menu plate 必须含两类渐变；`selfcheck` 同步加两条生成结果断言。

## 十一、个性层（identity）

**每个风格包必须声明个性元素。这是唯一必选的新能力。**

### 为什么必选

一个包的辨识度来自两样东西：配色，和「标记」。配色已经有了，标记此前是散落的字面量——蕾米埃尔的 `❖` 同时写在 `copy.tabBase` 和 `copy.dockGlyph` 里，靠人手抄，没有任何机制保证一致；另外三个包只有一个 `dockGlyph`，别处见不到。

个性层把标记变成**具名令牌**，一处定义、多处引用。

这违反了「新能力默认关闭」那条规则，是**刻意的例外**：那条规则的本意是保护既有产物，而个性层必选**不改变任何既有产物**（四个包迁移后三个字节不变）。而如果做成可选，它就和「每个包都要有辨识度」直接矛盾——可选等于可以不做。

### 结构

```json
{
  "identity": {
    "glyphs": { "main": "❖", "alt": "◇" },
    "motif": "bracket",
    "shapes": { "accent": "hexagon" }
  },
  "copy": {
    "tabBase": "{{identity.glyphs.main}} DSH · 蕾米埃尔",
    "emptyLine": "{{identity.glyphs.alt}} … {{identity.glyphs.alt}}"
  }
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `glyphs.main` | **是** | 主标记，`copy.dockGlyph` 的默认值 |
| `glyphs.<其他>` | 否 | 每个最多 4 个码位（一个标记，不是一个词） |
| `motif` | 否 | 卡片装饰，默认 `bracket`，取值见下 |
| `shapes` | 否 | 几何形状，供 `blockMark` / `extras` 使用 |

### 引用语法

`{{identity.<路径>}}`，在 `copy` 的任意字段里可用。

**三条门禁**（都有变异验证）：

| 断言 | 拦住什么 |
|---|---|
| 缺 `identity` 直接拒绝 | 没有标记的包 |
| 引用未定义的元素 → 报错 | 界面上出现字面量 `{{identity.glyphs.alt}}` |
| 定义了却没人引用 → 报错 | 看起来像功能、实际不画东西的配置 |

`glyphs.main` 豁免第三条——它是 `dockGlyph` 的默认值，永远不算死配置。

### motif：卡片装饰

`motif` 决定卡片上画什么。**它不由 `design.edges` 决定**——`edges` 管窗口外框，`motif` 管卡片标记。这两个概念此前是耦合的，导致三个 `edges: bracket` 的包卡片长得一模一样。

| motif | 画什么 | 画法 |
|---|---|---|
| `xiangyun` | 祥云深弧，托住英文名 | 拉伸 |
| `snowflake` | 六角雪花 | 贴右边缘 |
| `wings` | 左右双翼 | 两侧各一层 |
| `chevron` | 双箭头相向 | 两侧各一层 |
| `bracket` | 四角括号 | 纯 CSS |
| `chamfer` | 切角 + 左侧实心脊 | 纯 CSS |
| `moon` | 月牙 | 贴右边缘 |
| `crystal` | 六边形冰晶 | 贴右边缘 |
| `rule` | 左侧单线 | 纯 CSS |
| `none` | 不画（唯一允许为空的） | — |

列表是**封闭的**：写错名字会报错，不会静默退化成「不画」。

#### 三种画法，不能混用

`lib/motifs.js` 提供三个包装器，返回值都是 `{ self, before }` 两个 CSS 声明数组——**接口不变**，data-URI 只是一个字符串：

| 包装器 | 声明 | 用在哪 |
|---|---|---|
| `stretch` | `background-size: 100% 100%` | 横贯全宽的带子（祥云） |
| `anchored` | `background-size: auto 100%` + `background-position: left/right` | 单侧标记（雪花、月牙、冰晶） |
| `paired` | 两层，`auto 100%` + `left center, right center` | 需左右镜像的标记（双翼、双箭头） |

**为什么必须分开**：`100% 100%` 会让图形随卡片宽度横向拉伸。卡片宽度由宿主面板决定（`(内容宽 − 5×8) / 6`，实测 706px 面板 → 108.9px），同一个装饰在宽面板「零重叠」、在窄面板就压字。贴边锚定后，装饰的像素尺寸与卡宽无关，卡宽只决定露出多少。

#### 定尺图层的两条硬要求

1. **SVG 根节点必须写 `width` / `height`**，与 `viewBox` 一致。只给 `viewBox` 时，浏览器没有内在尺寸可以让 `background-size: auto` 参照，会把图形拉伸到整个定位区域——表现是「两层背景都跑到卡片中间」。
2. **不要加 `preserveAspectRatio="none"`**。那是给拉伸层用的；贴边图层加了它就会失去纵横比。

`box(body, w, h)` 负责这两条；定尺图层一律走 `box`，只有拉伸层走 `wrap`。`lib/motif-contract.js` 对这两条有断言，`tools/mutate-motif.mjs` 证明它们真会失败。

#### 与文字的共存

> **卡片长宽比锁定 2.41:1（140:58，1.21.0）**：卡片用 `aspect-ratio: 140 / 58` 定高度、不写死像素高度；名/英文两行字号与装饰尺寸用容器查询单位 `cqw`（按卡片内容宽度等比缩放）。插件「全局统一缩放」（CSS zoom）或面板宽度变化时，卡片保持 2.41:1，字号、间距和装饰的相对大小不变，避免文字溢出或装饰错位。新包与重排版卡片都按这个比例生成与预览。

卡片只有 58px 高、约 132px 宽（五列）。装饰与文字抢的是同一块地，所以：

- **装饰不得进入名字带**。名字带的左右边界用 DOM 的 `getBoundingClientRect` 量，装饰的墨迹用无文字页的像素量，两者比对（`tools/check-clearance.mjs`）。
- **让开的方式是整体外移、让外缘被卡框裁切**，不是缩小塞进文字旁——一只翼伸出画面边缘仍读作「翼」，缩小塞在文字旁读作「贴纸」。
- **文字带 P2 描边**：四层 `text-shadow`，`--ink` 取各包自己的 `surface-base`，不是纯黑，所以描边读作「底板透出来」而不是「画的边」。

> 反模式：把图形塌缩成一个 `[min, max]` 区间去比文字带。左右分离的标记（双翼、双箭头）在那种算法下必然「横跨全卡」，报出并不存在的重叠。要用**逐行连通墨迹段**。

### blockMark：shape（1.8.0）

`design.blockMark: "shape"` 让代码块轮廓由 `identity.shapes.accent` 决定，几何在 `lib/shapes.js`：

| shape | 用途 |
|---|---|
| `cut` | 右上角切角，`blockMark: shape` 当前用于蕾米埃尔 |
| `hexagon` | 六边形切角 |
| `round` | 圆角 |
| `chevron` | 右侧箭头缺口 |

`blockMark: "shape"` 与 `identity.shapes.accent` **必须成对出现**：前者无 shape 会被 spec 拒绝，后者有 shape 但 `blockMark` 不是 `shape` 也会被拒绝，避免声明了却不画的退化。`rail` / `cap` / `plain` 保持原行为。shape 分支的 `pre` 同时保留原先 `rail` 分支的极淡 45° 斜纹（`rgba(primary, 0.03)`、9px 周期），因此换成几何轮廓不会悄悄丢掉“代码块纹理”能力。蕾米埃尔最终未采用 `cut`，已回退到 `blockMark: "rail"`（左侧竖线 + 斜纹）；`shape` 能力保留为后续风格包的可选值，当前四个包均未使用。

### 四包现状

| 包 | glyph | motif |
|---|---|---|
| 清宵 | `◆` | `moon` |
| 赛博朋克 | `◈` | `chevron` |
| 冰皇 | `❄` | `crystal` |
| 蕾米埃尔 | `❖` / `◇` | `bracket` |

迁移结果：清宵、赛博、冰皇的产物**字节完全不变**；蕾米埃尔因为 `emptyLine` 加了 `◇` 而变，这是唯一预期的变化。

### 三处登记点

| 位置 | 内容 |
|---|---|
| `lib/identity.js` | 解析、引用解析、展开、未引用检查 |
| `lib/motifs.js` | 每个 motif 的绘制函数（查表，不是 if/else 链） |
| `spec.js` | 在 `copy` 之前解析 identity，`copy` 展开后检查未引用 |

## 十二、已知缺口### 面板底板的深色值与 ink 不完全相等

`--easy-surface-base` 生成时取 **ink**。三个既有包的手工值里，赛博等于 ink，清宵与冰皇比 ink 深约 25%。

这是**一致的近似，不是缺陷**：深 25% 在视觉上几乎不可见（`#08161f` vs `#061019`，都是近黑），且没有可归纳的公式——三个包是逐个手调的。

要精确复刻只能给 spec 加 `surfaceBase` 可选字段，而不是猜公式。目前不做：需求不成立。

### 标题不着主色

`headingGlow` 轴只生成 `text-shadow`，不生成 `color`。所以所有包的标题都不着主色，主色只落在细线条上。

这是既有行为（清宵、冰皇、蕾米埃尔一致），不是缺陷。但会让偏粉紫这类视觉重量轻的配色显得「偏灰」。改它会改变所有既有包的产物，需要单独评估。

### 已解决：浅色主题面板底板

曾记在这里的一条——「浅色主题下设置页回退灰底，框架不生成浅色块」——**不再成立**。

因为深色锁定变成强制（第八节），`:not([data-ds-dark-theme])` 永远不匹配，那三个包里的浅色块已全部删除。这不是「补上了」，而是「路径不存在了」。
