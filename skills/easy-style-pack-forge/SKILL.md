# 风格包创作框架（easy-style-pack-forge）

> **源码仓库**：本 Skill 与创作框架内置于 easy-style 插件仓库 `https://github.com/ArstraOBY/dsh-easy-style`（Skill：`skills/easy-style-pack-forge/`；框架快照：`vendor/easy-style-pack-forge/`）。单独更新本 Skill 时直接修改插件仓库内对应文件，并随插件仓库提交/推送到该 GitHub 仓库。

从一张图或一段文字，产出**能装进 easy-style 插件、通过全部架构契约的真风格包**。

产出物是 `client.<id>.js`（23 个开关、6 分组、1 滑杆、1 文本框、`mount()` 运行时）加卡片轮廓 CSS。

**这不是配色生成器。** 核心判据：只换颜色不算新风格。一个只改了 palette 的包，结构上和参考包完全相同，会被门禁和差异工具如实指出。

## 前置依赖：easy-style 插件（必须有）

创作框架**随本 Skill 自带**（包内 `vendor/`，开箱可用，无需配置）。但它服务的对象——**easy-style 插件**——是外部依赖，必须先装好。

为什么是硬前置，不是可选项：

- 框架要读插件里**真实的开关列表**（槽位数与键名），没有插件就没有槽位可确认；
- 生成的风格包要装进插件的 `lib/` 才能用，没有插件就没有落点。

**如果加载本 Skill 时看到「还缺 easy-style 插件」**，说明插件没找到。此时不要开始任何创作，先让用户从下面三种方式里选一种：

| 方式 | 适用 | 做法 |
|---|---|---|
| **一、插件市场** | 只想用现成风格包 | 在 DSH 插件页面搜索 `easy-style` 安装 |
| **二、源码 clone** | **要做新风格包就必须走这条** | clone 一份**可写的**插件仓库，因为要改它的 `lib/client.js` 注册新包，并以 link 方式加载 |
| **三、已装但路径没识别** | 装过了，只是没找到 | 问用户插件目录，写进配置 |

配置位置：

```
%USERPROFILE%\.dsh\easy-style-pack-forge\config.json
{"pluginDir":"<插件仓库绝对路径>","forgeDir":"<可选，想用自己改的框架时填>"}
```

`forgeDir` 留空即用包内自带的框架；只有你在迭代框架本身时才需要指向工作副本。

## 何时使用

- 用户想为 easy-style 插件新建风格包
- 用户给了一个角色、立绘、配色或一段设定，要做成主题
- 用户觉得某个包「和另一个太像」，要拉开差异
- 用户排查风格包不生效、卡片不显示、切换后没变化

## 开工顺序

1. **先读 `references/确认门禁.md`** —— 这是硬门禁，流程走错会白做一整轮。
2. 明确要做的是哪一类：
   - 新建包 → 读 `references/设计轴.md` 选轴，再读 `references/确认门禁.md`
   - 拉开差异 → 读 `references/设计轴.md` 与 `references/验收取证.md` 的差异量化部分
   - 卡片不对 → 读 `references/卡片设计.md`
3. 素材到手后**先指定参考包**（或选择自由创作、不参考任何风格包），不要先动手写 spec。
4. 全部 23 项确认完、汇总批准后，才允许 `forge` 生成。

## 八条硬规则（全部由代码强制，不是建议）

前六条管**生成前**，后两条管**生成后**。

| 规则 | 行为 |
|---|---|
| **参考包或自由创作二选一** | 未声明参考包时 `--ask` 与 `forge` 都拒绝；`--reference none` 进入自由创作（`references: []`, `freeCreation: true`），槽位结构改读插件实时结构与 `SLOT_NAMES` |
| **自由创作禁用 keep** | 无参考包时只允许 `custom` / `diff` / `original`（`original` 需附原有效果说明），`--keep` 会直接报错 |
| **槽位数由插件决定** | 从安装的插件实时读，不写死。插件增删开关，要求随之变化 |
| **每个 `keep` 指明对齐对象** | 多参考包时必须 `--against`；单参考包自动推断 |
| **`custom` / `diff` 必须带说明** | 只写「自定义」而不说做什么，视为未答 |
| **必须整体批准** | 逐项合理的选择加起来仍可能是错的包 |
| **决策改动才失效** | 改设计轴或某槽位决定 → 门禁重关；**只改配色或文案 → 放行** |
| **样式表必须括号平衡** | `forge` 契约之一。未闭合块会让浏览器丢弃其后的全部规则，而文本匹配的检查全绿 |
| **必须验证渲染，不能只看源码** | 第 8 层读真实计算值、第 9 层逐开关对比。静态检查通过不代表浏览器应用了它 |
| **改包必同步说明文案** | 改设计轴、效果、字体、motif 或文案后，必须同步更新 `lib/describe.js` 与 `spec.labels`，再 `forge`；不得只手改生成后的 chunk |

没有万能后门：`--regenerate` 只对已批准的包有效，`--transcribe` 只对标记了 `"transcription": true` 的转写 spec 有效。新设计两者都不适用。

**弹窗交互协议**（逐项确认时的七条，见 `references/确认门禁.md`）：一问一弹；问题写「中文名（英文槽位）」；每条设计轴 / 槽位的选项构成：设计轴/效果类选择题的选项顺序：1、2 都是框架内没有的全新效果（2 参照 1 的方向），3 是框架已有取值里最匹配目标风格的一条；**自定义修改已有风格包时**，在「都不满意」上方新增一项「保留原有：<该风格包该项原有效果简述>」（记录为 `--original`）；最后固定「都不满意」（选了即默认按目标风格再出新方案）；推荐标记放在选项字母之前（如「🔷推荐🔷 A 文字」），题干里不再写推荐；文案类选项说明要写清文案与角色背景的渊源；标签不加括号注释；**整体方案**那一问不给自定义、说明用中文简述不列英文轴值；问题题干要说明该槽位在界面上的大概位置与效果，选项里不重复复述位置；同一轮里非首项必须有「上一项」按钮；**选中选项（或写下自定义内容）+ 点提交**才算通过，只选不提交不前进。「上一项」在 CLI 对应 `--prev`。

## 关键命令

共十层验收，前一层不过不要进下一层。**第 8 层是分水岭**——它读真实计算值，前面全绿也可能在这里露馅；第 10 层是 DSH 真机 tab 材质检查，离线工具不能替代。

`<FRAMEWORK>` 是框架目录（默认就是本 Skill 包内的 `vendor/easy-style-pack-forge`，加载时顶部会打印实际路径），`<PLUGIN>` 是 easy-style 插件仓库目录。所有命令都在 `<FRAMEWORK>` 下执行。

```bash
# 0. 框架自检（改过框架之后跑）
node tools/selfcheck.mjs

# 1. 从图片起草 spec（也可手写 spec，最小五个字段）
python tools/from-image.py <参考图> --id <id> --name <名字> \
  --tagline "<一句设定>" --design "type=serif,edges=chamfer,hover=single"

# 2. 看插件当前真实槽位（诊断用；框架内部会自动读）
node tools/read-slots.mjs <PLUGIN>

# 3. 指定参考包，或自由创作（不参考任何风格包）
node tools/interview.mjs spec/<id>.spec.json --reference qingxiao
node tools/interview.mjs spec/<id>.spec.json --reference none

# 4. 逐槽位确认
node tools/interview.mjs spec/<id>.spec.json
node tools/interview.mjs spec/<id>.spec.json --ask darkLock --keep
node tools/interview.mjs spec/<id>.spec.json --ask topEdge --custom "改回光带，色改冰霜"
node tools/interview.mjs spec/<id>.spec.json --ask topEdge --original "原有效果：追光双翼"
node tools/interview.mjs spec/<id>.spec.json --prev      # 弹窗「上一项」：撤销最近一条决定重选

# 5. 汇总清单 → 二次确认 → 批准
node tools/interview.mjs spec/<id>.spec.json --summary
node tools/interview.mjs spec/<id>.spec.json --approve

# 6. 生成（50 项结构契约不过不写盘；含 CSS 括号平衡）
node tools/forge.mjs spec/<id>.spec.json

# 7. 多层验收
node tools/accept.mjs out/client.<id>.js spec/<id>.spec.json
node tools/probe-mount.mjs <插件副本> <id>
node tools/mutate.mjs out/client.<id>.js spec/<id>.spec.json
node tools/diff-packs.mjs out/client.<id>.js out/client.qingxiao.js
node tools/selfcheck.mjs                       # 能力矩阵

# 8. 渲染值（分水岭：全绿也可能在这里露馅）
node tools/render-preview.mjs out/client.<id>.js --plate 100 --working
node tools/read-rendered.mjs out/preview-<id>.html

# 9. 逐开关
node tools/verify-switches.mjs out/preview-<id>.html

# 10. DSH 真机：重载或完整重启后检查新包
# 底板 0% 与 >0% 都查看 轨迹 / 上下文 / 编队：
# tab 根应透明、卡片使用当前包材质；0% 不应退回宿主原生深灰，
# >0% 不应双重变灰；切到参考包不丢失材质。

# 截图（给人看的，不替代 8、9 和 10）
node tools/shot-cdp.mjs out/preview-<id>.html out/shot.png 1440 1100
```

### 第 8 层怎么看

`read-rendered.mjs` 打印 `getComputedStyle` 的真实值。**带包的颜色和动画名才算过**：

```
"h1 text-shadow": "rgba(240, 140, 174, 0.28) 0px 0px 12px, ..."
"#root::before anim": "rmSweepCurtainL"
"primary bg": "linear-gradient(rgb(242, 152, 182), rgb(240, 140, 174))"
```

全是 `none` / `auto` / `system-ui` 就是**没生效**，不要往下走。

### 第 9 层的预期边界

会报 6 项 INERT，**是探针边界不是缺陷**：`fonts` / `darkLock` / `tabTitle`（JS 驱动）、`focusRing`（需真实键盘聚焦）、`rowHover`（需真实鼠标悬停）、`plate`（该开关只清除背景）。

判断标准：**CSS 驱动的开关必须全部 ACTIVE**。

## 装进插件（三步）

1. 把 `out/client.<id>.js` 复制到 `<PLUGIN>/lib/`
2. `<PLUGIN>/lib/client.js` 的 `PACK_ROSTER` 加一行，`PACK_CARD_CLASS` 按需加
3. 把 `out/card.<id>.css` 粘进 `injectStyles()`

**卡片文案的真相在 chunk 的 `exports.name` / `exports.en`，不在 `PACK_ROSTER`。** 改文案要改 spec 再重新 forge，手改产物会被覆盖。

装完必须**完全退出并重启 DSH**——chunk 有进程级缓存，刷新与 disable→enable 都不会重新读盘。

## 最容易踩的八个坑

1. **只换配色就交付**。差异工具会量出 0/23，等于重做一遍。
2. **把参考包的键名当身份**。清宵的 `swordLight`、赛博的 `hazard`、冰皇的 `aurora` 是同一个槽位 `topEdge`；框架按位置对齐，不按键名。
3. **手改生成的产物**。改 spec 再 forge，否则下次生成就覆盖。
4. **在 spec 里写死 23 项**。槽位数从插件读，插件升级就会变。
5. **以为 disable→enable 能刷新 chunk**。必须完整重启进程。
6. **拿静态检查当功能验证**。契约只匹配 CSS 文本。一个未闭合的 `@keyframes` 让浏览器丢弃了 124 条规则、幕布顶光及之后全部失效，而 47 项契约全绿。**必须跑第 8、9、10 层。**
7. **在无头降级环境截图**。风格包本身已忽略 `prefers-reduced-motion`（不产出降级块，所有效果始终展示），但无头浏览器默认 reduce 仍可能降低宿主动画/系统样式。验证工具仍须覆盖 `prefers-reduced-motion: no-preference`，否则可能量到宿主降级态。注意 `--force-prefers-reduced-motion` 启动参数 **Edge 159 忽略它**，必须用 `Emulation.setEmulatedMedia`。
8. **以为底板 0% 就没有角色材质，或自己接管对话区 tab 背景**。底板材质与对话区 tab 材质是两层：tab 材质由 easy-style hub 按「active pack + UI 不透明度开启」统一提供，不依赖 `#easy-plate-layer` 是否存在。包必须暴露 `--easy-surface-base` / `--easy-surface-plate` / `--easy-surface-menu-plate`；底板滑杆键唯一为 `plateOpacity`，且 `mount()` 必须读同一个键（旧清宵误读 `paperOpacity` 导致 0% 仍画 100% 底板）。不要在包里写 `.lc-root` / `.lc-card` / `--lc-*` 来修 tab；真机必须按第 10 层在底板 0% 与 >0% 都验收。

## 参考文档

| 文档 | 内容 |
|---|---|
| `references/确认门禁.md` | 逐项确认的完整流程、四种答法、指纹与漂移、例外 |
| `references/设计轴.md` | 12 条正交轴的含义与取值，`extras` 四个可选特效 |
| `references/卡片设计.md` | 两种卡片排版、七个固定尺寸、装饰从轴推导 |
| `references/验收取证.md` | 十层验收、tab 材质真机检查、差异量化、对比度门槛、截图三证 |

框架的完整说明在 `<FRAMEWORK>/FRAMEWORK.md`；变更历史在 `<FRAMEWORK>/lib/version.js` 的 `FORGE_HISTORY`。


## 快速制作模式（fast mode）

开始制作风格包时先问用户一次「是否开启快速制作」：

- 开启后：所有设计轴与槽位自动选推荐项（不再逐项弹窗）→ `node tools/quick.mjs spec/<id>.spec.json --reference <refs> --target "..."`（无参考时 `--reference none`）自动记录全部槽位并自查（目标风格关联 / 个性化程度 / 用户创作习惯；自由创作时与所有现有风格包最小差异 ≥6 轴），全部通过自动批准 → `forge --regenerate` 自动制作 → 用 `node tools/card-preview.mjs spec/<id>.spec.json` 只生成风格包卡片预览（`out/card-<id>.png`）交给用户（不再生成逐项功能预览 HTML） → **是否加入插件由用户手动确认**（未确认不改插件）。
- 未开启：走原有确认门禁的逐项提问流程。

## 功能项生成原则（所有模式适用）

1. **槽位功能优先**：每个功能项先确保满足槽位原本的功能（如生成态标签要读起来像进行中状态、focusRing 要清晰指示焦点、进度条要看得出来在走、sendHint 悬停才出现等），在满足功能的前提下再贴合目标风格。候选方案按这个顺序筛选：功能不对直接淘汰，再比较风格贴合度。
2. **可读性红线**：不得生成会严重干扰可读性的效果；对话区（输入框、进度条、工作态 HUD、代码块、通知、空状态、发送提示）不要叠加过多遮挡性的特效。
3. **个性与动态**：除可读性红线与用户有特殊声明的项之外，其余功能项（侧栏、行选中/悬停、顶边、Logo、主按钮、焦点环等）的方案要重点突出目标风格的个性，槽位效果要动态且显眼（有特殊声明的项除外）。
4. **卡片细节、层次与质感**：卡片装饰涉及羽翼、花瓣、龙鳞、雪花、云纹等复杂题材时，禁止用几根直线、尖刺、三角形或单层平涂剪影草率拼凑；必须先有写实参考图，再提取轮廓并矢量化，按明暗/结构分层绘制（如羽翼至少区分暗部羽面、主羽、亮面、羽缘高光），保证每片羽毛/花瓣有独立轮廓与叠色。成对装饰必须同一组几何严格镜像；必须同时出 2× 放大与 140×58 实际尺寸预览，确认不糊、不压字后才写入插件。详见 `references/卡片设计.md`。


## 素材收集（内嵌 material-collector Skill）

框架内嵌素材收集 Skill 副本：`integrations/material-collector/`（入口 `SKILL.md`，版本见 `VENDOR.json`，覆盖说明见 `FRAMEWORK_MODE.md`）。制作 / 优化风格包需要目标素材时调用它。

**框架调用模式（强制覆盖）**：默认**不收集视频、也不询问用户是否收集视频**；只收集目标**图片 + 文案素材**（官方/同人图与 `<目标名>_资料卡.md`），不收集视频、不收集表情包、不建 `_视频` 目录。

素材收集 Skill 源版本更新后运行 `node tools/sync-material-skill.mjs` 重新同步（重拷贝并注入覆盖说明）；`node tools/selfcheck.mjs` 会比对内嵌版本与源版本，不一致即失败。
