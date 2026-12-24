# 版本记录

## 未发布

### 蕾米埃尔卡片羽翼升级为四层细节版 + 卡片质感规范

- 蕾米埃尔 `wings` 升级为优化版：写实羽翼轮廓矢量化 + 四层亮度分离（暗部羽面 / 主羽 / 亮面 / 羽缘高光），共 4 层、约 85 个独立轮廓组件，逐片羽毛独立描边并叠色，左右用同一组路径严格镜像。
- 框架 `wingSvg` 改为按 `colHex` + `colA` 比例输出四层 SVG，36×58 单侧画布；框架升至 **1.36.0**，vendor 同步；`out/card.remielle.css` 与插件 hub `.easy-packcard-rm::before`、`lib/client.remielle.js` 已同步。
- 在 `FRAMEWORK.md`、Skill `SKILL.md` 与 `references/卡片设计.md` 固化后续卡片装饰的质量要求：复杂题材先写实参考再矢量化，禁止直线/尖刺/单层剪影草率拼凑；需分层绘制、每片羽毛/花瓣独立轮廓、严格镜像、2× 与实际尺寸预览后再落盘。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过；`probe-cardart` / `probe-cards` 通过；插件静态检查 1654 项 0 失败。

### 蕾米埃尔卡片羽翼重绘（写实柔和翼形，矢量化）

- 放弃硬朗几何羽片方案，改为按写实柔和羽翼插图提取轮廓并矢量化：36×58 单侧画布、翼形约 34×40 居中，6 段羽缘扇贝 + 顺滑弧形翼面，左右严格镜像对称。
- 框架 `wingSvg` 更新，版本 **1.35.0**；重新生成 `out/card.remielle.css` / `out/card-remielle.png`，同步插件 hub `.easy-packcard-rm::before` 与 `lib/client.remielle.js`。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过。

### 蕾米埃尔卡片左右翅膀优化

- 卡片 motif `wings` 由 18×58 窄羽片（4 根）升级为 **30×58 展翼**：6 根逐根外展的主羽 + 3 根叠层覆羽 + 翼膜，左右镜像锚定在卡片两侧，存在感更足、展翼扇形更明显。
- 框架 `lib/motifs.js` 的 `wingSvg` 重绘，版本升至 **1.34.0**；已重新生成 `out/card.remielle.css` / `out/card-remielle.png`，并同步到插件 hub `lib/client.js` 的 `.easy-packcard-rm::before` 与 `lib/client.remielle.js`。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 风格包卡片中文名称按字数自适应排版

- 所有风格包卡片按中文名称字符数打 `data-name-len` 标记（风格页卡片、修改选包页、参考选包页与框架卡片预览同步）。
- 以四字名称为基准：1/2/3 字名称统一锁定四字相同的 10.144927536cqw（14px）/ 行高 11.594202899cqw（16px）。
- 字距优化：2 字名称 `letter-spacing: 0.18em`，3 字名称 `letter-spacing: 0.12em`，并同步等量 `padding-left` 抵消尾随字距，保持视觉与几何居中；单字字距不变，四字沿用各包原字距。
- 框架卡片预览 `tools/card-preview.mjs` 同步 `data-name-len` 与长度规则；框架升至 **1.33.0** 并同步 vendor。
- 验证：`probe-cardart` 通过（全字号 14px；2 字实测 tracking 2.527px、4 字 0.562px，居中一致）；`probe-cards` 通过；插件静态检查 1654 项 0 失败；框架 `selfcheck` 通过。

### 曳尔沐侧栏 Logo 全息扫频降强度（柔光轻扫）

- 框架 `holosweep` 调整为柔光轻扫：扫描带宽度 26% → 16%，峰值透明度与光晕明显降低，移除重外发光、`mix-blend-mode: screen` 与放大效果；Logo 仅轻微提亮。
- 框架升级至 **1.32.1**；`describeSlot` 同步为「淡青紫全息扫描线柔扫而过、轻轻提亮、极淡余辉」；曳尔沐重新生成并同步到插件 `lib/client.yermu.js`，vendor 同版。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 曳尔沐侧栏 Logo 重设计：全息扫频

- 通过框架弹窗与预览确认，曳尔沐侧栏 Logo 由「全息对焦（focus）」改为「全息扫频（holosweep）」：一道青紫全息扫描线自左向右扫过 Logo，扫过时提亮，扫过后留存淡淡紫青余辉。
- 框架升级至 **1.32.0**：新增 `logoMotion=holosweep`，同步 `spec.js`、`generate.js`、`describe.js`、设计轴文档与 `FRAMEWORK.md`；vendor 与插件 chunk 已同步。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 曳尔沐卡片个性图标改为信号格（方案 A 上移 6px）

- 曳尔沐卡片 motif `signal` 由旧「中心光点 + 信号弧」改为「极简四格信号格」：四根圆角竖条递增，最后一格高亮，整体上移 6px，底边距卡片底部约 10px。
- 框架 `lib/motifs.js` 的 `signalSvg` 已更新，版本升至 **1.31.1**；重新生成曳尔沐卡片 CSS 与预览 `out/card-yermu.png`，并同步到插件 hub `lib/client.js` 的 `.easy-packcard-ym::before`。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 曳尔沐 Logo 优化：全息对焦

- 通过框架弹窗确认，曳尔沐左侧栏 Logo 由「信道共振（channel）」改为「全息对焦（focus）」：先出现青紫错位与扫描闪动，随后归位并亮起清晰光晕，像全息投影完成对焦。
- 框架升级至 **1.31.0**，新增 `logoMotion=focus` 并同步 `spec.js`、`generate.js`、`describe.js`、设计轴文档与 `FRAMEWORK.md`；vendor 与插件 chunk 已同步。
- 曳尔沐确认清单：Logo 差异化、工作态 HUD 保持「信号锁定（signal）」、其余 21 项保留原有，整体批准后生成。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 曳尔沐「信号锁定」彻底去掉残留 pending 圆圈

- 根因：宿主 OngoingLoader 的 DOM 中除 spinnerMotion/spinnerArc 外还有 spinnerTrack（整圆轨道）与 spinnerRotor/spinnerClip 等子元素，上一版只隐藏了部分子元素，spinnerTrack 仍显示淡色小圆圈。
- 修复：`spin=signal` 隐藏 spinner 的全部直接子元素（`> *`）并额外隐藏 `spinnerTrack`、`spinnerMotion`、`spinnerArc` 与 svg，同时清除 spinner 自身背景/边框/阴影；`::after` 信号格保持不变。
- 框架升至 **1.30.1**；曳尔沐重新生成并同步插件与 vendor。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 曳尔沐「信号锁定」去掉 pending 圆圈

- 保留 `spin=signal` 的逐格亮起信号格；隐藏宿主 pending 圆环：隐藏 `spinnerMotion`、`spinnerArc` 与 `svg`，并清除 spinner 自身背景/边框/阴影。
- 框架升级至 **1.30.0**；曳尔沐重新生成并更新插件；vendor 同步。
- 验证：`forge` 55 项契约、`accept` 通过、`mutate` 10/10、框架 `selfcheck` 通过、插件静态检查 1654 项 0 失败。

### 青丘 / 曳尔沐 / 残虹 / 隧铠 个性化制作模式修改

- 使用框架默认「个性化制作模式」逐个完成四包自定义修改，参考风格为自由创作；每包确认清单 23 项：21 项保留原有、2 项差异化并整体批准。
- **青丘**：Logo `foxfire`「狐火吐息」（双拍明灭、尾焰上浮）；工作态 HUD `petal`「灵火双瓣」（两瓣交替明灭、向内合拢）。
- **曳尔沐**：Logo `channel`「信道共振」（三次急促共振后接通）；工作态 HUD `signal`「信号锁定」（逐格亮起的信号格）。
- **残虹**：Logo `blade`「刀光残影」（横向刀光拖残影）；工作态 HUD `eye`「赤瞳凝视」（缓缓睁开又闭上的赤瞳）。
- **隧铠**：Logo `ignite`「炉心点火」（先暗后猛地亮起、能量光晕）；工作态 HUD `charge`「炉心充能」（循环蓄满并闪亮的环形能量槽）。
- 框架 1.29.0 新增上述 8 个取值并同步生成器、`describeSlot`、设计轴表与框架文档；四包 spec、生成 chunk 与插件 vendor 已同步。
- 验证：四包均完成 `forge` 55 项契约、`accept` 通过、`mutate` 10/10；插件静态检查 1654 项 0 失败；框架 `selfcheck` 通过。

### 爱弥斯个性化制作模式修改（跃迁星轨 / 星环跃迁）

- 使用框架默认「个性化制作模式」完成爱弥斯（aemeath）自定义修改，参考风格为自由创作；按确认门禁记录 23 项：21 项保留原有，2 项差异化并整体批准。
- **顶部光带（topEdge）**：新增并启用 `warp`「跃迁星轨」——应用外框顶部一道明亮星轨拖着星尾快速掠过，模拟星航跃迁；标签同步为「跃迁星轨 / WARP STAR TRAIL」。
- **工作态 HUD（spin）**：新增并启用 `orbit`「星环跃迁」——生成态圆点换成带尾迹的旋转星环，沿轨道跃迁旋转并保留等宽状态标签；标签同步为「星环跃迁 HUD / ORBIT HUD」。
- **框架 1.28.0**：`topEdge=warp` 与 `spin=orbit` 加入取值表、生成器、`describeSlot` 与设计轴/框架文档；vendor 已同步到插件。
- **验证**：`forge` 55 项契约通过；`accept` 通过；`mutate` 10/10；插件静态检查 1654 项 0 失败；框架 `selfcheck` 通过。

### 明音个性化制作模式修改（聚光心跳 / 灯球频闪）

- 使用框架默认「个性化制作模式」完成明音（mingyin）自定义修改，参考风格为自由创作；按框架确认门禁对 23 项逐项记录：21 项保留原有，2 项差异化并整体批准。
- **Logo（logoMotion）**：新增并启用 `heartbeat`「聚光心跳」——Logo 转个性主色，双拍明暗心跳，一下亮起一回落，如被追光点亮；标签同步为「Logo 聚光心跳 / LOGO HEARTBEAT」。
- **工作态 HUD（spin）**：新增并启用 `strobe`「灯球频闪」——生成态圆点换成随舞台节拍双闪的舞台灯球，并保留等宽状态标签；标签同步为「灯球频闪 HUD / STROBE HUD」。
- **框架 1.27.0**：`lib/spec.js` 新增 `logoMotion: heartbeat` 与 `spin: strobe` 取值；`lib/generate.js` 实现对应动画；`lib/describe.js` 补充说明文案；`references/设计轴.md` 更新；vendor 已同步到插件。
- **验证**：确认清单与整体批准记录落地；`forge` 55 项契约通过；`accept` 通过；`mutate` 10/10；插件静态检查 1654 项 0 失败；框架 `selfcheck` 通过。

### 自定义修改新增制作模式三级选择（含框架 1.26.0「保留原有」选项）

- **插件三级界面**：在「自定义修改」的「选择要修改的风格包」页点击「确认选择」后，进入第三级「选择制作模式」页，必须从「快速制作」/「个性化制作」中选择其一（未选时确认按钮禁用）；确认后按所选模式生成并复制提示词。返回按钮可回到风格包选择页并保留已选包。
- **自定义修改提示词**：首句按所选模式写入「快速制作模式」或「个性化制作模式（框架默认制作模式）」，其余修改目标、参考风格、素材收集根目录与「更新 easy-style 插件内对应风格包」约束不变。
- **框架 1.26.0「保留原有」**：使用自定义修改处理已有风格包时，每个功能项/设计轴弹窗在「都不满意」上方新增一项「保留原有：<该风格包该项当前效果简述>」；CLI 新增 `--original "..."`，确认决策新增 `original` 类型（必须带原有效果说明；参考模式与自由创作模式均可用，自由创作仍禁用 `keep`）。`FRAMEWORK.md`、`SKILL.md`、`references/确认门禁.md` 与版本记录同步更新。
- **验证**：`node scripts/check.mjs` 1654 项 0 失败；mock-hooks 覆盖三级模式页选择/禁用/返回/模式重置及两套提示词首句；`interview --original` 记录、缺说明拒绝与 `--approve` 通过；框架 `selfcheck` 通过。

### 明音风格包自由创作修改（不参考任何风格包）

- 改用框架自由创作模式（`references: []`、`freeCreation: true`；`quick --reference none`）重新确认明音包，保留原有配色、motif、符号与 copy 身份。
- 设计轴调整：`edges` 四角括号 → 切角（`chamfer`），`surface` 暗角 → 暮金渐变（`twilight`）；标签同步为「切角乐谱块 / 暮金舞台行色」。
- 验证：自由创作快速自查通过（与所有现有风格包最小差异 ≥6 条设计轴），生成契约 55 项通过，`accept` 通过，`mutate` 10/10；静态检查 1654 项 0 失败。

### 风格包个性化升级（明音、爱弥斯、青丘、卡提希娅）

- 使用框架快速制作模式逐个重新确认并生成，参考风格统一为 `真红 / 挽昼 / 清宵`；保留四包原有配色、motif、个性符号、copy 身份，只升级设计轴、槽位标签与附加效果；清宵包不改。
- **明音**：`topEdge` 追光双翼 → 舞台幕布（`curtain`），`reveal` 追光扫过 → 聚光骤闪（`quake`），`extras` 追加 `glance`（聚焦/进度扫描）；标签改为「舞台幕启 / 聚光骤闪 / 麦克风输入框 / 谢幕通知 / 走音告警」等舞台语义。
- **爱弥斯**：`topEdge` 故障饰带 → 星辉长轨（`hairline`），`logoMotion` 故障 → 星辉闪映（`sheen`），`extras` 追加 `glance`；标签改为「星辉长轨 / 星辉闪映 / 星图滚动条 / 舷窗侧栏 / 偏航告警」等星航语义。
- **青丘**：`buttonMotion` 呼吸 → 狐火明灭（`pulse`），`light` 锐利冷光 → 暖光晕（`glow`），`extras` 追加 `crack`（进度裂焰）；标签改为「狐火明灭 / 狐火标题光 / 狐火叠燃 / 狐尾滚动条 / 妖灵告警」等狐火语义。
- **卡提希娅**：`buttonMotion` 呼吸 → 风刃主按钮（`blade`），`logoMotion` 呼吸 → 风辉（`sheen`），`extras` 追加 `cloud`（顶部流云）；标签改为「风刃主按钮 / 风辉 Logo / 潮线滚动条 / 骑士侧栏 / 逆潮告警」等骑士风潮语义。
- **框架校验**：四包 `quick` 自查全部通过（含与每个参考包 ≥6 条设计轴差异），`forge` 生成通过 55 项契约检查；`accept` 通过、`mutate` 10/10 变异捕获；`DEVELOPMENT.md` 断言计数保持 1654。需完整重启 DSH 后看效果。

### 「风格包」新增「创作」区块

- **位置**：`设置 → 简单风格 → 创作` 独立页签，位于「风格包」页签右侧。
- **功能**：创作目标输入（右侧带「清空」按钮，空值时禁用，清空后聚焦输入框；支持顿号/逗号/分号/空白多目标切分，去重保序）；一键收集（生成素材收集提示词、自动复制）；默认素材收集文件夹路径（原生目录选择器选择 / 手动输入 / 清空）；快速制作、个性化制作、自定义修改三模式提示词生成与下方文案栏；点击「自定义修改」进入风格包二级选择页（可单选或多选，`aria-pressed` 切换、已选计数、确认按钮 0 选时禁用），确认后按所选风格包目标名（`中文名（id）`，多选按列表顺序）生成提示词；两处文案栏均可直接编辑、复制、清空。
- **校验与持久化**：四个按钮共用默认素材收集文件夹校验（`hasConfirmedCollectDir` 与路径同步，路径为空时先引导选择并自动续做当前动作，无“仍继续”）；持久化键 `easy-create`（目标、路径、确认标记、两段文案）；「全部重置」清空创作区，「恢复默认」不影响创作区。
- **模板口径**：一键收集使用「请使用素材收集 Skill 的框架调用模式，按现行规则为下列目标收集图片与文案素材：」+ 目标清单 + 素材收集根目录；快速制作/个性化制作只写模式、目标清单、素材收集根目录与「直接加入 easy-style 插件」；自定义修改只写目标、根目录与「更新插件内对应风格包」。Skill 已有规则（模式简介、素材不足调用素材收集、视频/表情包限制、验收与说明文案同步）不在模板中重复。
- **验证**：`node scripts/check.mjs` 1654 条断言 0 失败，`npm run check` 全量门禁通过；组件级 mock-hooks 冒烟覆盖空目标拦截、空路径引导与选目录自动续做、自动复制与三模式模板输出。

### 创作：参考风格选择与提示词注入

- **参考风格按钮**：位于「快速制作」左侧，显示 `参考风格`（已选时显示 `参考风格（N）`）；点击进入与「选择要修改的风格包」同构的二级卡片选择页，使用当前「风格」页卡片与排列顺序，过滤隐藏包，可单选、多选或不选；0 选可确认并保存为空。
- **持久化**：参考风格 id 存入 `easy-create.refPacks`；隐藏/删除的风格包自动从有效参考中过滤；「全部重置」随 `easy-create` 一并清空。
- **提醒流程**：点击快速制作/个性化制作/自定义修改时，若当前没有有效参考风格，先弹出插件提醒「未选择参考风格」：「去选择参考风格」或「不选参考，继续」。选择后自动续做原操作；已有参考风格时不弹窗。
- **提示词**：三套模板均插入参考风格行。已选时写为 `参考风格（已选定，无需再询问参考包）：` + 按风格页顺序的 `名称（id）— tagline` 列表；未选时写为 `- 参考风格：自由创作（不参考任何风格包）`。
- **框架 1.25.0 配套**：新增自由创作（无参考）模式——`confirmation.references: []` + `freeCreation: true`，槽位表改读插件实时结构与 `SLOT_NAMES`，禁用 `keep`；`interview` / `quick` 支持 `--reference none`；`quick` 差异化自查改为「与所有现有风格包最小差异 ≥6 条设计轴」，并保留 motif/符号/主色独占检查；`forge` 支持无参考 spec。

### 风格包卡片排序、删除隐藏与修改选择页卡片化

- **风格页卡片顺序**：新增持久化键 `easy-pack-layout`（`{ v, order, hidden }`）；默认卡固定第一格且不可拖拽；其他风格卡可拖拽重排（pointer 事件、7px 移动阈值、拖放前后指示线；释放后落盘并 `emitCfg()` 刷新）。未记录的包按 roster 顺序补充，隐藏包从「风格」页与修改选择页排除。
- **删除隐藏**：非默认卡片右上角新增圆圈 `×` 图标，默认不显示；「风格」标题行右侧新增「编辑」按钮，点击后各卡片删除图标显现（提示语同步变为「点卡片右上角 × 隐藏」，按钮变为「取消」，再点退出编辑）。点击 × 弹出二次确认「是否删除{风格包名称}风格包？」+「取消 / 删除」；确认后把该包写入 `hidden` 并在风格页隐藏。若删除的是当前激活风格包，先 `selectPack("none")` 切回默认（等待切换完成，必要时短暂重试）再隐藏。`全部重置` 同时清除 `easy-pack-layout`。
- **选择要修改的风格包**：二级选择页改用与「风格」页相同的 `.easy-packs-grid` 布局和 `.easy-packcard` 卡片（含各包贴图底板/卡片类），按 `visiblePackEntries()` 的当前风格页排列顺序展示并过滤隐藏包；选中卡片带 `is-picked` 边框环与 `✓` 标记；确认后按可见顺序生成多目标编号清单。
- **验证**：mock-hooks 覆盖拖拽重排、默认卡不可拖、删除取消/确认/隐藏、删除当前使用包先切默认再隐藏、选择页卡片顺序/隐藏过滤/多选提示词顺序；静态检查 1654 条 0 失败。

## 0.37.1

### 风格包标签页标题在切换会话后保持生效

- **根因**：宿主 `DocumentTitle` 在切换左侧栏会话/主面板或会话标题更新时会重写 `document.title`；风格包只在 mount、working 状态和设置变更时重绘标题，因此切会话后宿主标题会覆盖风格包标题，直到下一次包广播。
- **修复**：hub 增加标题守卫：监听 `document.head` 中 `<title>` 变化，220ms 稳定窗口后按当前激活包的 `tabTitleText` / `tabTitleWorking` 与 `WORKING` 状态重算并让包重绘标题（若重绘仍未对齐则回写期望标题）。220ms > 赛博朋克 160ms 标题字形动画，不会打断其抽字效果。`tabTitle` 关闭时不再接管标题；切会话后记录的宿主标题会同步回 `mounted.identity.title`，供切换风格包或撤销风格包时恢复，避免卸载时把旧会话标题写回。
- **默认文案迁移补齐**：`PACK_FIELD_LEGACY` 补充历史版本遗留的默认值（清宵 `◆ 清宵 · DSH` / `DSH // 尘外客`，冰皇 `❄ 冰之女皇 · DSH` / `DSH // 至冬` + 旧生成前缀，蕾米埃尔旧标题与 `生成中 // `，真红旧标题与 `龙炎中 // `），旧默认值不会继续作为用户覆盖值遮住当前默认文案。
- **验证**：`check.mjs` 新增 5 条断言（标题挂载默认、宿主覆盖修复、守卫安装、历史默认值覆盖、所有已安装包 `TITLE_BASE` 与 `tabTitleText` 默认一致），总数 1654；新增断言全部通过。

### 真红个性副色加深（B 方案 `#633cbe`）

- 副色色相保持 258°，HSL 明度由 57% 降到 49%；主色 `#e02040`、tertiary `#836ac0`、代码文字 `#c2b5e0` 与空状态文案 `#e75770` 不变。
- 同步更新 `spec/zhenhong.spec.json` 的 `palette.accent3`、`roles.secondary`、`swatches[1]`；生成产物与插件包内 `--easy-secondary` / `--easy-accent-3`、全部 `rgba(122,88,201,…)` 光晕/渐变改为 `#633cbe` / `rgba(99,60,190,…)`；由副色派生的 `--easy-secondary-dk` 更新为 `#190f30`。
- 同步更新 hub `PACK_ROSTER` 色板与卡片底板副色、hub 内嵌真红卡片英文色，以及 `out/card.zhenhong.css`；未改框架代码与其他风格包。
- 验证：框架 `forge --regenerate` 55 项契约通过，`selfcheck` 71 项通过；`out/client.zhenhong.js` 与插件 `lib/client.zhenhong.js` 的 `accept` 均 55 项通过；插件 `check.mjs` 1627 条断言全部通过，生产文件旧副色零残留。

### 费用明细按钮、费用弹窗与回溯预览卡片材质

- **费用明细按钮**：`button.cm-btn.cm-stat-entry.cm-stat-header[data-cm-display="session-header"]` 自带宿主不透明按钮底，通用表面扫描在 `surfaceAlpha > 0.05` 时提前跳过，导致它即使带 `aria-haspopup="dialog"` 也拿不到 `data-easy-trigger` 的界面不透明度着色。现 trigger 豁免背景透明度门槛（`!trigger && surfaceAlpha(...)`），`aria-haspopup="dialog"` 触发按钮统一按 `--easy-ui-a` 着色，圆角与 `data-easy-trigger` 释放逻辑不变。
- **费用明细二级/三级弹窗**：`dialog.cm-stat-dialog` 与 `dialog.cm-fee-dialog` 作为原生弹窗被清底规则豁免，且自身用宿主不透明底。现两者统一使用 `--easy-surface-base` + `--easy-surface-plate` 的固定 100% 包底板（不引用界面不透明度或底板不透明度），并重映射 `--dsw-alias-bg-base`、`--dsw-alias-bg-layer-1/2/3`；内部 `.cm-stat` 根背景清空，让弹窗内面板透出包材质。
- **用户历史发言预览卡片**：dsh-rewind 的 `.dsh-rewind-popover` 直接 append 到 `body`，使用宿主菜单色与 backdrop-filter，未被任何包底板规则命中。现使用 `--easy-surface-base` + `--easy-surface-menu-plate` 固定 100% 菜单底板，并关闭 `backdrop-filter`。
- **验证**：`check.mjs` 新增 2 条材质断言 + 1 条不透明 dialog trigger 行为断言（原有透明 trigger 测试保留），总数 1627；新增静态/运行时测试全部通过。

### 左侧栏插件页底板：上下文洞察与会话管理

- **上下文洞察**：该插件从左侧栏进入时，主栏 `main` 页的根节点是 `.lc-ov-page`，并非对话区 `_viewArea` 下的 `.lc-root`。其 `background: var(--lc-canvas, var(--dsw-alias-bg-base))` 为不透明底；同时 `lc-` 前缀被总清底规则整体豁免，原有 dsh-context 材质规则也只匹配 `[class*='_viewArea'] .lc-root`，因此左侧栏入口的整页与卡片仍使用宿主原生不透明填充。现新增 `[data-global-panel] .lc-ov-page` 规则：清空根背景，重映射 `--dsw-alias-bg-layer-1/2`、`--lc-subpanel-bg`、`--lc-control-track` 为包底板材质，卡片按深色 18% / 浅色 82% 上色，并将该子树排除在通用表面扫描之外。
- **会话管理**：页面根 `.dms_panelPage` 本身透明，但会话卡片是 `<div role="button" class="dmss_row">`。在插件页上，通用扫描会先调用 `actionControlKind()`，未命中任何语义的按钮被归为 `ghost` 并直接跳过；清底后卡片背景被清掉却没有得到 `[data-easy-surface]`，于是只剩边框、壁纸直接透出。现新增 `cardLikeButton()`：仅当 button / `role="button"` 具有至少 2 个内容块、宽 ≥160px 且高 ≥40px、且类名未命中 ghost 语义时，让该卡片型按钮继续走通用表面扫描；小按钮、图标按钮、标签页和短动作按钮保持原分类。
- **验证**：`check.mjs` 新增 3 条断言（上下文主栏材质、lc-ov-page 子树免除通用扫描、卡片型按钮重新进入通用扫描），总数 1624；需完整重启宿主后实测两页。

### 对话区选中页签的主色名称与下划线

- 宿主对话区页签（`[data-conversation-tabs]` 下的 `[role='tab']`）选中时，用 `--dsw-alias-state-business-primary` 同时给页签名称和 `::after` 横杠上色。现改为使用当前风格包的 `var(--easy-accent)`，选中名称与下方横杠同色；未选中页签保持宿主样式，无风格包时保持原生蓝色。
- 规则按激活包变量取色，不写死包名或数量，所有已安装及以后新增的风格包自动生效；未改框架或包分片。
- 验证：`check.mjs` 新增 1 条断言，总数 1621。

### 误报「会话行」：结构检查把条件元素当成常驻元素

- **含义**：这是构建结构探针的警告：主题会按带哈希前缀的类名定位宿主组件，探针找不到时提示选择器可能需要随 DSH 升级同步。
- **实际原因**：不是当前 DSH 构建失效；此版本宿主仍使用 `wnFoaW_sessionRow`。但会话行只在工作区列表实际渲染出会话时存在，启动瞬间、侧栏收起或列表被筛选为空时都可能不在 DOM 中；原探针把它当作常驻结构，一次查不到就把「会话行」永久记入缺失列表，产生误报。
- **修复**：把 `_sessionRow` 从 `SHELL_PROBES` 移到 `CONDITIONAL_ANCHORS`（与 `_notice` / `_toast` 同类），不再参与一次性结构告警；会话行的选中、悬停、底纹样式规则保持不变，仍针对 `[class*='_sessionRow']`。
- **验证**：`check.mjs` 增加断言确认 `_sessionRow` 不再出现在常驻探针中且被登记为条件锚点；总数 1618。

### 左上角小鲸鱼上的小方框

- **根因**：方框是宿主 Windows 标题栏的「收起侧边栏」按钮图标（`[data-sidebar-toggle]`，panel-left 图标），被宿主固定在 `left:12px`，恰好叠在 Logo 行的鲸鱼上；风格包的 `sidebarChrome` 把 `[class*='_sidebarCol'] svg` 全部染成主色，赛博朋克为黄、真红为红，于是原本不显眼的原生控件成了显眼小方框。
- **修复**：hub 新增规则——激活任意风格包且侧栏展开时，把该按钮改为 `position: static` 并放到 Logo 行右端（`margin-left:auto`）；收起态（`_collapsed`）保持宿主原来的固定位置；不改包配色与开关。
- **图标原生风格**：`[data-sidebar-toggle] svg` 单独锁定宿主原生墨色（`color: inherit`，即展开态宿主次要色、收起态宿主主色）并去掉滤镜；不再被各包 `sidebarChrome` 的侧栏 SVG 染色影响。
- **验证**：`check.mjs` 新增 1 条断言，总数 1614；仅改 hub 共享 CSS 与文档，未改框架及包分片；需完整重启宿主后目检。

### 「新会话」按钮的主色发光亮边

- 展开态侧栏 Logo 下方的 `新会话` 按钮新增风格包主色亮边：以当前包的 `--easy-accent` 给 0.5px 边框、1px 内描边、12px 内发光与 14px 外光晕着色；悬停时提亮边框并增强外发光。
- 收起态的侧栏图标按钮不由该规则处理；无风格包时保持宿主原生样式，不新增开关。规则只按激活状态与 `--easy-accent` 取色，不写死包名或数量，当前 5 个已安装风格包（清宵、赛博朋克、冰皇、蕾米埃尔、真红）及以后新增包自动生效。
- 验证：`check.mjs` 从 `lib/client.*.js` 已安装分片动态枚举风格包（排除壁纸分片），校验每个包都定义 `--easy-accent` 且已登记 `PACK_ROSTER`；新增 2 条断言，总数 1617。

### 任务栏标签页：可自定义的「生成中」前缀

- 五个风格包（清宵、赛博朋克、冰皇、蕾米埃尔、真红）的 `FIELDS` 新增 `tabTitleWorking`（生成中标签文字），位于「任务栏标签页 → 标签页标题」下方；默认值分别为 `运功中 // `、`▶ NC-JOB // `、`加护中 // `、`生成中 // `、`龙炎中 // `，maxLength 48。
- 各包 `mount()` 的 `paintTitle()` 与定时器标题路径统一改为 `titleWorking()`，读取 `api.value("tabTitleWorking")`；保留末尾空格作为标题分隔符，空白输入不显示前缀，思考中修改立即重绘。移除硬编码 `TITLE_WORKING` / 字面量前缀。
- 标签页标题开关的说明更新为提示可在下方自定义「生成中标签文字」。

### 切换风格包后标题默认文案不更新

- **根因**：`PackFieldRow` 的文本输入是非受控 input（`defaultValue`），切包时整个风格设置 section 的 key 固定为 `"pack"`、字段行 key 固定为 `spec.key`，React 复用旧 DOM 节点而不更新 `defaultValue`，所以输入框仍显示上一个包的标题文字；各包实际默认值本身是正确的。
- **修复**：激活包 section 的 key 改为 `"pack-" + activePackId`，`PackFieldRow` 行 key 改为 `packId + ":" + spec.key`，切包时重新挂载输入框并显示对应包的默认文案；「恢复默认」按钮同时把默认值写回非受控 input 节点。
- 运行时每个包各自从 `api.value("tabTitleText")` / `api.value("tabTitleWorking")` 读取本包配置，不共享全局值。
- 断言 1606→1613；`DEVELOPMENT.md` 文本框数量更新为 2 并加入生成中标签文字说明。
- 同步到 `easy-style-pack-forge` 1.13.1：生成包同样输出 `tabTitleWorking` 并按包读取；`spec.copy.tabWorking` 增加 48 字符上限，`from-image` 模板和 `FRAMEWORK.md` 补上逐包个性化要求，validate 增加两条标题字段契约。


### 新增风格包：真红（ZHENHONG · 月夜红龙 · 光属性）

- 新增 `lib/client.zhenhong.js`：主色 `#e02040`、副色 `#633cbe`，身份符号 `✦`，卡片 motif 为龙牙 `fang`；标签页默认 `✦ 真红 · 桀骜斗志`，生成中前缀 `威慑凝视 `，空状态 `— 月夜红龙·外冷内热 —`。
- 设计轴：topEdge curtain、hover single、buttonMotion pulse、logoMotion aura、edges chamfer、type display、spin diamond、tempo fast、rowMark outline、light glow、reveal pupil、focusFx halo、blockMark cap、surface slant、extras glance。
- 注册进 hub `PACK_ROSTER`、`PACK_CARD_CLASS` 与卡片 CSS，插件 `check.mjs` 更新断言总数与各包列表，CJK 清单同步。

### 新增风格包：挽昼（SUNBRINGER · 长夜破晓）

- 新增 `lib/client.wanzhou.js`：主色 `#ecc46a`、副色 `#6fb8ca`，身份符号 `☀`，三曜 motif `tristar`，展示字体思源黑体 600（`displayWeight: 600`）；标签页默认 `☀ 挽昼 · 长夜破晓`，生成中前缀 `破晓中 `，空状态 `— 以「挽昼」之名，照见黎明 —`。
- 设计轴：topEdge curtain、hover loop、buttonMotion breath、logoMotion aura、edges horizon、type serif、spin sunrise、tempo dawn、rowMark rise、light rim、reveal blush、focusFx trail（呼吸流光晕）、blockMark diagonal、surface twilight、extras skylight。
- 焦点外框呼吸流光晕覆盖 `:focus-visible` 与宿主输入框 `[data-composer-seat] [class*='_card']:has([contenteditable]:focus-visible)`；hover 循环改为行背景扫描线，避免覆盖 sessionTint 色条。
- 同步写入 `easy-style-pack-forge` 新取值与 `tristar` motif。

### 清宵风格包重设计

- 15 条设计轴全部重选：topEdge `thread`（游光剑丝）、hover `slash`（横向剑光）、buttonMotion `blade`（呼吸外环 + 悬停寒光）、logoMotion `sheen`（寒光）、edges `micro`（微切角）、type `kaiti`（本地楷体）、spin `array`（八道剑芒旋转剑阵）、tempo `blade`、rowMark `unsheathe`（出鞘剑光）、light `sharp`（锐利冷光）、reveal `quake`（震闪 + 青边）、focusFx `ring`（扩散剑环）、blockMark `spine`（剑脊光柱）、surface `moon`（月华行底）、extras `cloud`（流云）。
- 生成器新增对应分支与 `TEMPO_MS.blade`；修复进度条 `@keyframes` 落在 spin 分支内导致非旋转 spin 缺 keyframes 的问题；spin array 改为原地旋转（去掉重复的 translate）。
- 清宵卡片重做：新 motif `inkblade`（水墨剑痕 + 墨点飞溅 + 方印「宵」），卡片名改用楷体并叠 4 层墨色描边，hub 卡片 CSS 段与 `PACK_ROSTER` 底板同步替换。
- 个性符号改为 `☾⸸`（月下竖剑）；标签页默认 `☾⸸ 清宵 · 尘外客`，生成中前缀 `运功中 `（去掉 `//`）。
- 说明文案全部同步：`lib/describe.js` 补齐新取值分支，`spec.labels` 更名（楷体标题、剑丝游光、Logo 寒光、月华行色、主按钮剑鸣、剑环焦点），重 forge 后装回插件；CJK 清单更新至 823。

### Logo 本体使用个性主色

- `easy-style-pack-forge` 的 `logo()` 将 Logo 本体颜色由 `V.highlight` 改为 `V.primary`；清宵 `logoRow` 与 `svg/path` 现用 `var(--easy-cyan)`。其他风格包在下次 forge 后生效。

### 框架 1.18.3：改包必同步说明文案

- 新增硬规则并写入 `FRAMEWORK.md`、`SKILL.md`、`确认门禁.md`：任何风格包修改或优化后必须同步更新 `lib/describe.js` 与 `spec.labels`，再 forge，不得手改生成后的 chunk。

## 0.37.0

### 插件市场预览截图

- 新增三张插件市场预览图，按 `01 → 02 → 03` 顺序声明于 `screenshots.json`：`01` 替换原 `docs/cards.png` 并同步为 README 截图，`02`、`03` 存放于 `docs/screenshots/`。

### 会话栏 HoverCard 使用风格包底板（固定 100% 不透明）

- **根因**：会话栏悬浮说明卡片是宿主 `dsh-client-ui-workspace` 的 `HoverCard` compact 变体，portal 到 `body`；卡片是 `div`，内容区类名后缀为 `_hoverContent`，不是 `[role="tooltip"][data-side]`。此前只有 Tooltip 规则命中，左侧边栏插件挂件的说明卡片随之改变，但会话栏 HoverCard 仍使用宿主原生背景。
- **修复**：新增 `body[data-easy-pack]:not([data-easy-pack="none"]) > span > div:has(> [class*='_hoverContent'])` 规则，背景使用当前风格包的 `--easy-surface-base` 不透明底色 + `--easy-surface-menu-plate` 紧凑菜单底板；`background-repeat/size/position/attachment` 一并固定。规则不引用 `--easy-ui-a`、`--easy-plate-layer` 或 `data-easy-plate-active`，界面不透明度与底板不透明度均不会影响该卡片，始终保持 100% 不透明。
- 该选择器同时覆盖 Session 行与 Workspace 行的 HoverCard，不匹配普通 Tooltip、代码预览及其他 portal 卡片；圆角、宽度、padding、定位、阴影与文字颜色保持宿主原样。
- 无头浏览器按宿主真实 DOM 结构验证：Session 卡片与空白卡片命中（计算背景为 `rgb(13, 10, 22)` + 菜单底板 radial-gradient），其他 portal 卡片不命中。
- 离线契约增至 1605 条；3 条定向变异（去掉背景色、混入界面不透明度、加底板开关门控）均被拦截。

## 0.36.36

### 插话行、用户气泡、悬浮代码区与标题栏底板

- **插话行与用户气泡（跟随界面不透明度）**：QueueDock 面板与所有用户发送气泡（普通 user、steering、pending、submission echo）统一使用 `color-mix(in srgb, var(--easy-surface-base) var(--easy-ui-a, 100%), transparent)` 的包底色，跟随「界面不透明度」设定值；不再锁 100%，并移除底纹图与对应的 generic surface tint。
- **悬浮代码区（100% 锁定）**：鼠标悬停代码文件路径触发的 HoverCard 预览（`[data-changes-hover-preview]`）外层使用固定 `--easy-surface-base` + `--easy-surface-plate` 包底板、包色描边与投影；内层透明避免双叠。文档预览和聊天代码块正文不改。
- **标题栏**：悬浮代码区路径栏 `[data-changes-hover-preview] > [class*='_header']` 与聊天代码块标题栏 `[data-code-block-banner]` / `bannerWrap` 背景色改用 `--easy-surface-base`，继续用 `var(--easy-ui-a)` 走既有界面不透明度规则（`color-mix`），不锁定 100%。
- **清底/扫描豁免**：hub 与壁纸 chunk 的清底规则豁免 queue dock、steering 子树、code-block banner、bannerWrap；`surfaceYields` 跳过 queue dock、steering 子树与代码标题栏相关节点；代码正文的旧清底豁免已回退。检查 1601→1604。

### 修复清底误伤文字 + 回到底部按钮与 Tooltip 包材质

- **清底规则收窄**：hub 与壁纸 chunk 的外壳清底规则内联同一份豁免字面量，不再清主按钮 `[class*='_primary']`、回到底部 `[class*='_toBottom']`、状态标签与 `[role='tooltip']` 的背景，只清布局表面；保留原有控件层对 ghost/输入框的透明度控制。修复发送按钮回车箭头、宿主主按钮（如「全部更新」）和状态标签的发黑/低对比问题。
- **主按钮作用域**：框架生成器与四包 `primaryButton` 改为止命中 `[data-composer-seat] button[class*='_primary']`，不再波及 `O0EOaW_primary` 等宿主/插件主按钮。
- **回到底部按钮（方案 A）**：清底规则豁免 `[class*='_toBottom']`；激活风格包时使用 90% 固定 `--easy-surface-base` + `--easy-surface-menu-plate` 光晕 + 包主色描边 + 深色投影 + `--easy-paper` 图标，动态壁纸/透明界面下保持清晰。
- **Tooltip 包底板**：`[role="tooltip"][data-side]` 全宿主宿主 Tooltip（含 portal）固定使用不透明 `--easy-surface-base` + `--easy-surface-menu-plate`、`--easy-paper` 文字、细边与投影，不受界面不透明度、底板不透明度影响。
- **检查**：插件断言 1597→1601（4 条新增回归）；框架 1.10.0，selfcheck 53 项，forge/accept 50 项；vendor 同步。

### 风格包忽略减弱动态 + 蕾米埃尔顶部双翼

- **减弱动态**：按用户决定，套用风格包时无视 `prefers-reduced-motion`，不再准备降级方案，所有效果始终展示。四包与框架生成器、hub 通用降级块已移除该媒体查询；壁纸自己的 reduce 播放策略保持不变。
- **蕾米埃尔顶部光带**：用户选定方案 B「左右双翼」；框架 `topEdge` 新增 `wings`，左右各 32% 镜像短带贴上角，外侧起点对称呼吸、中心留空。`spec/remielle.spec.json` 改为 `wings` 并重新生成同步插件分片。
- **框架**：1.8.0→1.9.0；selfcheck 49→52 项（wings 双半幅、对称原点、无 reduced-motion 输出）；forge/accept 契约 52→50 项（删 3 条降级断言、加 1 条忽略断言）；能力矩阵将蕾米埃尔多出的“顶边幕布”更新为用户确认的“顶边双翼”；Skill vendor 已同步。
- **插件检查**：`check.mjs` 1602→1597 条断言（移除旧 reduced-motion 断言组与 cyberpunk 旧 squash 断言，新增四包无 reduced-motion 断言与 wings 断言）；完整 `npm run check` 通过。

### 蕾米埃尔回退 cut 前的 rail 样式

- 用户确认不要切角，回退到之前样式：`spec/remielle.spec.json` 恢复 `design.blockMark: "rail"`，恢复 `emptyLine` 文案为 `— 保持神秘感，是为了给下一场重逢预留余地 —`，移除未再使用的 `identity.glyphs.alt`（◇）与 `identity.shapes`（cut）。
- 重新生成 `out/client.remielle.js` 并同步到插件 `lib/client.remielle.js`：代码块恢复 `pre::before` 左侧渐变竖线与 `pre::after` 极淡 45° 斜纹，10px 右上切角与切角内描边已移除。
- 框架 `blockMark: "shape"` 能力仍保留为可选，但当前四包均未使用；`out` 与插件分片回到旧样式，框架自检 49 项与 remielle 契约 52 项通过。

### 冰皇字体：极夜无衬线（方案 B）

- 原字体栈首选项（Source Han Serif SC / Noto Serif CJK SC）在 Windows 上缺失，实际回退为 SimSun；从三套候选方案（A 霜冕御诏 / B 极夜锋刃 / C 圣咏古卷）中选定 B。
- 冰皇字体开关改为「极夜无衬线 / POLAR SANS」，`--easy-display` 改为 `'Candara', 'Noto Sans SC', 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif`：完全本地字体，不联网、不加载字体文件；中文用系统已装的 Noto Sans SC，缺失时回退微软雅黑。
- `easy-style-pack-forge` 的 `spec/frostcrown.spec.json` 的 `palette.displayStack` 与 `labels.fonts` 同步更新并用 `forge --regenerate` 重新生成 out 产物；插件 chunk 只改字体栈与开关名称，保留手工设定的 `--easy-surface-base:#060b1e` 材质。新增静态断言（清宵/冰皇字体栈），`check.mjs` 1600→1601。

### 对话区 tab 材质修复：四包不再依赖底板层（0.36.36 修订）

- **根因**：赛博朋克与蕾米埃尔当前存储的 `plateOpacity` 为 `0`，不生成 `#easy-plate-layer`，而对话区 `.lc-root`/`.lc-card` 的材质规则原来只在 `data-easy-plate-active="on"` 时命中，于是退回宿主原生灰底。清宵看起来正常是因为 [lib/client.qingxiao.js](lib/client.qingxiao.js) 误读 `paperOpacity`（实际滑块键为 `plateOpacity`），`NaN` 落入 100% 分支、底板一直存在；冰皇此前实测为 80%，调到 0% 同样会暴露问题。
- **修复**：`lib/client.js` 的对话区 tab 规则统一改用门禁 `body[data-easy-ui="on"][data-easy-pack]:not([data-easy-pack="none"])`（不再引用常量，便于抽取 CSS 的探针直接求值）；对话区 tab 直接子节点透明、`.lc-root` 透明并重映射 `--dsw-alias-bg-layer-1/2`、`--lc-subpanel-bg`、`--lc-control-track` 到固定 18/24/24/20%（浅色 82/86/86/84%），`.lc-card`/`.lc-pulse-header`/`.lc-pulse-inspector` 使用 18%（浅色 82%）——底板 0% 与 >0% 都保持风格包材质；frame 底板让位、默认包、`uiAlpha=100` 的宿主原生边界不变。
- **清宵底板键修复**：`syncPaper` 改读 `api.value("plateOpacity")`，并在 hub `LEGACY_KEYS.qingxiao` 增加 `paperOpacity → plateOpacity` 兼容迁移。
- **探针/断言/变异**：`scripts/probe-pack-coverage.mjs` 扩为四包（清宵/赛博朋克/冰皇/蕾米埃尔）并移除已不存在的浅色包复用，断言 0/30/60/100 底板下 tab 与 lc 材质；`check.mjs` 1598→1600；新增 `scripts/mutate-tab-material.mjs` 4/4 CAUGHT（门禁回退 plate-active、移除 tab 根清底、清宵读回 paperOpacity、删迁移）。`npm run check` 已接入四包探针与变异脚本；用户真机确认修复成功后，经验已同步到 `easy-style-pack-forge` 1.6.0（accept 48→52 项、selfcheck 35 项、read-rendered 输出 surface 变量、验收取证新增第 10 层真机 tab 材质检查）。

### 设置页全分页面材质覆盖 + 上下文/编队剩余原生底色

#### 1. 对话区 tab（仅 `_viewArea .lc-root`）内部子表面

- 之前只覆盖 `.lc-card` / `.lc-pulse-header` / `.lc-pulse-inspector` 和 `.lc-root`，dsh-context 内大量子面板仍保留原生宿主填充：`.lc-agent-card`（`--lc-subpanel-bg`）、`.lc-stat` / `.lc-searchbox input` / `.lc-tip`（`--dsw-alias-bg-layer-2`）、`.lc-core-kv` / `.lc-gran,.lc-kinds`（`--lc-control-track`）、`.lc-comms-event` / `.lc-core-kv` 等派生变量在 body 上已求值，面板内改 `--dsw-alias-bg-layer-*` 也影响不到它们。
- 修改：在 `body[data-easy-ui="on"][data-easy-plate-active="on"] [class*='_viewArea'] .lc-root` 上直接重映射 `--dsw-alias-bg-layer-1` 18%、`--dsw-alias-bg-layer-2` 24%、`--lc-subpanel-bg` 24%、`--lc-control-track` 20%（深色，基于 `--easy-surface-base`；浅色对应 82/86/86/84%）；`.lc-card` / `.lc-pulse-header` / `.lc-pulse-inspector` 改用 `--easy-surface-base` 18%（浅色 82%）明确覆盖。全部限定在对话区 `_viewArea` 的 `.lc-root` 且仅在底板层激活/UI 开启时命中；0% 回宿主原生不透明星空；图表标记、tooltip、`lc-` 清底豁免不动。工具栏/事件行/agent 卡片等内部原生底色统一透出风格包底板。

#### 2. 设置页所有分页面/顶部 tab/卡片首块统一固定半透明材质

- 之前在设置面板作用域只覆盖 `--dsw-alias-settings-card-fill` 和 `--dsw-alias-bg-module-platform`，但各插件分页面（接入 Agnes、Trae、费用、WorkBuddy、千问办公、记忆等）大量直接用 `--dsw-alias-bg-layer-1/2/3`、`--dsw-alias-bg-base`，有的还在 `:root`/body 预先派生了自己的变量（如 dsh-prime-memory 的 `--dsh-mem-bg-card`/`--dsh-mem-bg-inset`），导致分页面顶部 tab 标签、卡片内第一小区块仍是原生不透明底色。
- 修改：在 `body[data-easy-pack]:not([data-easy-pack="none"]) [data-shortcut-modal="settings"]` 一次性重映射全部设置材料变量（固定半透明、与底板不透明度/UI 滑块无关）：`--dsw-alias-settings-card-fill` 46%、`--dsw-alias-bg-base` 58%、`--dsw-alias-bg-layer-1` 46%、`--dsw-alias-bg-layer-2` 54%、`--dsw-alias-bg-layer-3` 64%、`--dsw-alias-bg-module-platform` 62%、`--dsh-mem-bg-card` 46%、`--dsh-mem-bg-inset` 52%，并覆盖 qwenwork-connect 在 `:where(body,:host)` 上派生的 `--dpui-base` 58%、`--dpui-surface` 46%、`--dpui-overlay` 54%、`--dpui-card` 46%、`--dpui-plate` 46%、`--dpui-plate-hover` 54%、`--dpui-selected` 58%（均基于 `--easy-surface-base`）。仅作用于 `[data-shortcut-modal="settings"]` 及其内部，按钮文字/边框/状态色仍走宿主；默认包、其它弹窗和设置页外区域不受影响。
- `费用` 分页面：dsh-cost-meter 的 `.cm-section` 根用 `rgb(from var(--dsw-alias-bg-layer-2,...) r g b / 1)` 强制 alpha=1，改了 token 仍是不透明；新增仅命中 `[data-shortcut-modal="settings"] .cm-section` 的规则清掉它的背景色/图，让固定面板底板透出；`.cm-card` / `.cm-budget` 仍由 layer-1 固定材质覆盖。
- `可视化` 卡片风格里的第一个「鲸蓝」预览是沙箱 `srcdoc` iframe，主题色在 `document.body` 上读一次，面板 CSS 变量无法传入 iframe。新增 `patchVisualizePreviews()`：仅在设置弹窗内查找 `iframe[srcdoc]` 且 `var STYLE = "whale"` 的预览，把 46% 固定 pack 材质注入其 `.card` / `--dsh-viz-card`，其余风格预览、聊天卡片、其它 iframe 不动；未开设置、默认包、`uiAlpha=100` 时不改。

#### 发布流程

- GitHub Release 正文改由 `CHANGELOG.md` 当前版本段落提取生成（`RELEASE_NOTES-<version>.md` + `--notes-file`），不再使用只会生成 compare 链接的 `--generate-notes`；已有 Release 重跑工作流时同步刷新正文，让插件市场“更新内容”显示完整清单。段落提取已移到 `npm publish` 之前，缺少或空段落会直接阻止发版。
- 发布凭据收敛为 **OIDC Trusted Publishing 单一路径**：移除 `NPM_TOKEN`/token 发布步骤，固定 npm `11.5.1`；增加 `environment: release` 与发布并发锁；Actions 固定到 commit SHA。
- CI 扩展为 Ubuntu 静态检查 + Windows 完整 `npm run check` 探针任务，`workflow_dispatch` 可手动跑 `npm run check:mutate`；Release 门禁改为完整 `npm run check`。`package.json` 增加 `prepublishOnly` 与 `test` 兜底。
- 修正市场元数据漂移：`package.json`、中英文 locale 描述与 README 从“两套风格包”更新为清宵、赛博朋克、冰皇三套。

#### 验证

- `probe-pack-coverage.mjs` 新增断言：hostControl（layer3）64%、hostTab（bg-base）58%、hostLayer2 54%、memCard 46%、memInset 52%；dpuiTab（selected）58%、dpuiCard 46%；cost-meter `.cm-section` 透明；lcAgent 24%、lcStat 24%、lcCore 20%（dark，light 对应）；whale 预览 iframe 在设置内被注入 pack 材质、默认包/`uiAlpha=100` 不被注入；面板 host、frame、plate 等原有场景保持。
- `check.mjs` 1587→1588：更新设置材质断言覆盖 base/layer1/2/3/module/settings-card/mem/dpui 变量与 `.cm-section` 规则；更新 dsh-context 根变量重映射和卡片基于 `--easy-surface-base` 的断言；新增 `visualize whale previews inherit the fixed pack material inside settings only`（作用域、whale 标记、注入标记、`paintSurfaces()` 调用、`srcdoc` 观察器）。变异 M623–M625 继续覆盖；新增 M626–M634 全部 CAUGHT（删/改设置 token 映射、删 dsh-context 派生变量映射、改 lc 根/卡片 alpha、去掉鲸蓝预览作用域/标记/注入调用/观察器、删 qwenwork selected 映射）。
- `probe-pack-surfaces`、`probe-ui-cascade`、`probe-controls` 通过；CJK 清单保持 770 字；本地版本 0.36.35→0.36.36；未提交/推送/发布。真机重载后请重点复看：上下文/编队的内部小卡片与事件行、设置页各插件分页面顶部 tab、可视化鲸蓝预览块、记忆卡片；本轮因避免抢占用户前台，未再对设置页做前台自动化点击。
- 发布流程验证：`npm run check` 完整通过（含 approval/warning-orange/controls 探针）；`scripts/mutate-0252.mjs` 14/14 CAUGHT；`check.mjs` 1600 条断言 0 失败；两个 workflow YAML 解析通过并确认 CHANGELOG 说明步骤位于 `npm publish` 之前。

## 0.36.35

### 上下文/编队卡片材质仍过实，继续让位给底板

- **真机复看后的剩余问题**：`0.36.34` 修掉宿主 `[data-dsh-panel-host]` 误标后，`上下文`、`编队` 的底板已不再被全屏 30% 洗色遮住；但 dsh-context 的大卡片仍使用 52% 宿主灰黑填充，且其内部多个透明描边元素仍被通用 surface 扫描写入 `data-easy-surface` 30% 内联底色，叠起来仍把底板压得几乎看不见，所以视觉上还是“不对”。
- **调整**：
  - 深色主题下 `.lc-card` / `.lc-pulse-header` / `.lc-pulse-inspector` 的宿主半透明填充从 **52% 降到 18%**，风格包底板/壁纸透出率从 48% 提高到 82%，卡片边界、文字、图表色和交互保持；浅色主题继续用 82% 保证可读性；底板不透明度 0% 或界面不透明度 100% 时规则不命中，仍回原生不透明卡片。
  - `surfaceYields()` 与 `markSurface()` 同时拒绝 `[class*='_viewArea'] .lc-root` 及其所有后代，避免通用 surface 扫描给 dsh-context 内部透明描边块（如 `.lc-detail`、`.cm-plan-host`）叠加 UI 不透明度 tint；`lc-` 图表标记依旧不被清底。
- **验证**：
  - 真机后台重载（不抢焦点/鼠标）后截图：`上下文` 与 `编队` 的卡片壳变轻，透出底下的冬季背景和风格包底板，与 `轨迹` 观感一致；输入区/列表仍可读。
  - `probe-pack-coverage.mjs` 新增 lc-root 内嵌透明描边块 `#lc-inner` 断言：不得被通用 surface 扫描标记或写入内联背景；深色卡片半透明预期同步改为 18%，浅色 82%；三包 × 深/浅 × 0/30/60/100 与默认包、uiAlpha100 全绿。
  - `check.mjs` 1586→1587：更新深色半透明材质断言为 18%，新增 dsh-context 子树免通用 tint 断言（`surfaceYields` + `markSurface` 双守卫）；M623、M624、M625 变异全部 CAUGHT。
  - 本地版本 0.36.34→0.36.35；未提交/推送/发布。

## 0.36.34

### 宿主全屏 panel host 被误标为表面，压住上下文/编队底板

- **真机证据**：重载 `0.36.33` 后继续排查，实时扫描全屏 fixed/absolute 层发现在 `上下文`、`编队`（以及其它页）上方存在一个 `[data-dsh-panel-host="true"]` 容器：position `fixed`、z-index `25`、宽高覆盖整个窗口，内部是隐藏的 `data-dsh-bottom-panel`。该容器被 `paintLooseSurfaces()` 误判为“无填充浮动表面”并调用 `markSurface()`，写入了 `data-easy-surface="on"` 和内联 `background-color: color-mix(bg-base var(--easy-ui-a), transparent) !important`；实测 `uiAlpha=30%` 时为 `color(srgb 0.0823529 0.0823529 0.0901961 / 0.3)`。它位于 frame 之上，形成全屏 30% 洗色层，直接盖住风格包底板；所以 `0.36.33` 的 frame 透明和 `lc-card` 半透明虽然都已生效，用户仍看不到 `上下文`、`编队` 的底板（`轨迹` 受影响较小）。
- **修复**：`surfaceYields()` 检测到节点或祖先带 `data-dsh-panel-host` 时直接返回 true，`paintLooseSurfaces()` 不再把它/子树纳入表面扫描；`markSurface()` 同时拒绝 `data-dsh-panel-host` 节点作为第二道守卫。宿主面板内容保持自己的原生背景/交互，不做透明化或着色。
- **验证**：
  - 真机重载后 Console 查询：`[data-dsh-panel-host]` 的计算 `backgroundColor` 为 `rgba(0, 0, 0, 0)`、`data-easy-surface=null`、`style=null`；`上下文`/`编队` 页底板透出明显（`lc-card` 仍为 52% 宿主半透明）；frame 与 `lc-root` 保持透明。
  - `scripts/probe-pack-coverage.mjs` 新增与真实宿主一致的 fixture：body 下 `[data-dsh-panel-host="true"]`（fixed、inset0、z25、透明，含隐藏 bottom panel 文本），断言所有 pack/主题/透明度与默认包、`uiAlpha=100` 下该节点及其子节点都不带 `data-easy-surface`、无内联背景且计算透明；同时把 `surfaceYields` 与 `markSurface` 两处守卫同时移除做探针变异，探针在 `qingxiao/dark/0` 等场景红灯（host panel mount 被染成 15%）。
  - `check.mjs` 1585→1586：新增 “host floating-panel mount containers never become loose surfaces”，断言两处守卫存在；M621/M622 全部 CAUGHT。
  - 原有 `probe-pack-surfaces`、`probe-ui-cascade`、`probe-controls` 均通过；CJK 清单保持 770 字；本地版本 0.36.33→0.36.34；未提交/推送/发布。

## 0.36.33

### 对话区 tab 底板真正的遮挡源修复

- **真机重载反馈**：设置页各分页面正常，但对话区 `轨迹`、`上下文`、`编队` 仍看不到底板。用 DevTools 实测真实 DSH DOM：
  - `body[data-easy-ui="on"]`、`data-easy-pack="frostcrown"`、`data-easy-plate-active` 0.36.32 尚无该属性、`#easy-plate-layer` 存在（`plateOpacity:80`、`uiAlpha:30`）。
  - frame `.mP3x-q_frame` 自身 `background-color` 为 `color(srgb 0.082… / 0.3)`——界面不透明度规则把 frame 本身也染了 30%，而 `0.36.32` 的清底规则只清 frame 后代，frame 色块压在底板之上，透明 tab 根看到的是这层洗色而不是底板。
  - `dsh-context` 的 `上下文`/`编队` 通过 `conversation.view` 注册（id `context` order20 / `fleet` order30），根 `.lc-root` 及 `.lc-card` / `.lc-pulse-header` / `.lc-pulse-inspector` 带不透明宿主填充；全局清底为保护该包图表标记（`lc-` 前缀）刻意跳过所有 `lc-`，所以大卡片继续盖住底板。`轨迹` 的透明根已经正确，唯一遮挡也是 frame 自身洗色。
- **修复 1：底板存在时 frame 自身让位**：新增 body 属性 `data-easy-plate-active="on"`，由 hub 在 plate layer 的 `paint`/`remove`/`sweepPlateLayers` 与 DOM 节点同步增删（不依赖可能滞后重算的 `:has`）。CSS 改为：
  - `body[data-easy-ui="on"]:not([data-easy-plate-active="on"]) SHELL_FRAME_SELECTOR` 保留原 UI-alpha 混合底色（底板 0% 时仍按界面不透明度工作）；
  - `body[data-easy-ui="on"][data-easy-plate-active="on"] SHELL_FRAME_SELECTOR` 设 `background-color: transparent !important; background-image: none !important;`；
  - `lib/client.wallpaper.js` 的 frame 规则同步加同一门控，避免壁纸 chunk 后加载把 frame 重新染色；
  - 全局清底规则与 `0.36.32` 新增规则全部迁移到 `data-easy-plate-active` 属性选择器，行为更确定。
- **修复 2：dsh-context 的上下文/编队大表面随底板透出**：新增仅在 `data-easy-plate-active="on"` 且 `data-easy-ui="on"` 时命中的规则：
  - `[class*='_viewArea'] .lc-root` 透明；
  - `.lc-card`、`.lc-pulse-header`、`.lc-pulse-inspector` 使用固定半透明宿主材质 `color-mix(in srgb, var(--dsw-alias-bg-layer-1) 52%, transparent)`（浅色主题 82% 以保可读性）；不透明卡片底色透出底板，随 `plateOpacity` 0→100 实时变化；0% 时 `#easy-plate-layer` 不存在、规则不命中，卡片回到原生不透明宿主填充；图表标记、tooltip、滚动/悬浮层保持宿主语义；
  - `lc-` 清底豁免仍保留，只改大容器/卡片背景，避免破坏图表填充。
- **探针与验证**：`scripts/probe-pack-coverage.mjs` 扩展为同时断言：pack plate 存在时 frame 必须透明、0% 时 frame 保留 UI-alpha 染色；`.lc-root` 透明、`.lc-card/.lc-pulse-header/.lc-pulse-inspector` 在深色 52% / 浅色 82% 半透明、0% 回宿主不透明星空；并保留设置页固定 46%/62%、三包 30<60<100 底板 alpha 单调、默认包原生、`uiAlpha=100` 边界。`check.mjs` 1583→1585，0 失败；变异 M610–M620 全部 CAUGHT（去 frame 门控/透明、换回 `:has`、改属性同步、删同步调用、改 lc 根/卡片透明度/页头选择器、壁纸 chunk 门控/透明）。真实 DSH 重载后 DevTools 实测：`编队` frame `rgba(0,0,0,0)`、`lc-root rgba(0,0,0,0)`、`lc-card/lc-pulse-header/lc-pulse-inspector color(srgb 0.137255 0.137255 0.141176 / 0.52)`；`轨迹` frame `rgba(0,0,0,0)` 且 viewArea 内无 ≥240×100 的不透明背景；`上下文` frame/root 透明、`lc-card` 52% 半透明。本地版本 0.36.32→0.36.33；未提交/推送/发布。

## 0.36.32

### 设置页内部分页面统一使用固定半透明材质

- **根因**：`0.36.31` 只给 `[data-shortcut-modal="settings"]` 面板本体铺了固定 pack 底板；通用设置、账号与余额、模型等宿主页面里的卡片仍使用 `--dsw-alias-settings-card-fill`（在 body 上解析为不透明的 `--dsw-alias-bg-layer-2`），会整块盖住底板，而简单风格自有分区用半透明的 `--easy-panel`，所以看起来正确。
- **通用规则**：在设置面板作用域 `[data-shortcut-modal="settings"]` 上重映射宿主材质别名：`--dsw-alias-settings-card-fill` → `color-mix(in srgb, var(--easy-surface-base) 46%, transparent)`，`--dsw-alias-bg-module-platform` → `62%` 同源半透明材质。两者都只由当前包的固定 `--easy-surface-base` 派生，不引用 `paperOpacity`/`plateOpacity`，也不引用 `--easy-ui-a`；覆盖通用设置、账号与余额、模型及后续沿用这些标准材质的页面。按钮、输入框、边框、文字与状态色仍走宿主自己的 token；设置页外围 overlay/mask 保持透明。

### 对话区 tab 页透出风格包底板并跟随底板不透明度

- **根因**：`paintViewArea(frame)` 把 `[class*='_viewArea']` 的直接子节点交给 `markSurface()`，写入基于界面不透明度 `--easy-ui-a` 的内联底色，盖在风格包全屏底板之上，所以既不跟风格包配色也不跟各包底板不透明度。
- **改动**：`paintViewArea` 不再调用 `markSurface`，改为把这些 tab 页根节点加入 `SURFACE_CHECKED` 并清理历史 `data-easy-surface`/内联底色；`markSurface` 显式拒绝 `[class*='_viewArea']` 及其直接子节点，防止通用组件扫描重新涂色或加强制圆角。底板不透明度 >0 时全屏 `#easy-plate-layer` 存在，现有清底规则让 tab 页根节点保持透明，直接显示当前包的底板并按 `paperOpacity`/`plateOpacity` 实时变化；底板不透明度 0% 时 `#easy-plate-layer` 被风格包移除、清底规则不命中，tab 页回到宿主背景；默认包保持宿主原生。按用户确认，界面不透明度 100% 时继续退出插件覆盖、由宿主不透明界面遮住底板的边界不变。
- **验证**：新增 `scripts/probe-pack-coverage.mjs`（真实 hub + 真实三个 pack chunk，通过 `require.async` 挂载，使用宿主材质别名与 `_viewArea` 结构）。断言：三包深/浅（浅色释放 `darkLock`）在 pack 底板不透明度 0% 与 30/60/100% 下，设置页 host card/module 分别保持 46%/62% 固定材质、与底板不透明度无关；对话 tab 页根节点在 0% 回到宿主 `bg-layer-2`，>0% 为透明（`rgba(0,0,0,0)` / `background-image:none`）且无 `data-easy-surface` 或内联底色；三包底板层 alpha 随 30<60<100 单调增大；默认包保持宿主原样；`uiAlpha=100` 时 `data-easy-ui` 退出、宿主不透明背景遮住底板。`check.mjs` 1581→1583 条，0 失败；变异 M600–M608 全部 CAUGHT（删改 card/module 映射与百分比、把 UI 变量混入材质、tab 根节点重新 markSurface、删 viewArea 守卫、去掉后代保护、删旧标记清理）。真机重载后的视觉验收仍待用户确认。

## 0.36.31

### 风格包底板延伸到 AccountMenu 与设置页面板

- **范围与拍板**：用户确认两处目标都是面板本体 —— AccountMenu 弹出菜单卡片（`[data-easy-account-menu]` 下的菜单材质层，不是侧栏触发按钮）与设置页 `[data-shortcut-modal="settings"]` 的 `panel`；采用方案 A，即只要当前风格包是清宵 / 赛博朋克 / 冰皇，这两个表面就使用固定强度的风格底板，不跟随全屏「底板开关 / 不透明度」联动；设置页外围 overlay/mask 继续保持透明，默认包保持宿主原样。
- **底板配方**：三个风格包在各自 `body[data-easy-pack="…"]` 作用域发布 `--easy-surface-base`、`--easy-surface-plate`（设置页/通用，沿用原全屏底板的三层渐变和配色）与 `--easy-surface-menu-plate`（AccountMenu 小卡片紧凑版，光晕略收紧并提高可见度）；同时增加 `:not([data-ds-dark-theme])` 浅色兜底，避免用户关闭「锁定墨色」后深色底板配深色文字。清宵：墨青底 + 青蓝/玉青光晕；赛博朋克：近黑底 + 青/红光晕；冰皇：极夜蓝底 + 冰蓝/暖金光晕。
- **Hub 规则**：新增两条只针对上述面板的规则，按 `cover`、`scroll`、居中铺满，保留宿主圆角、阴影与内部布局；读取 `--easy-surface-*` 并带宿主回退。`markSurface` 显式跳过 `[data-easy-account-menu]` 与 `[data-shortcut-modal="settings"]`，避免通用 loose-surface 扫描给 AccountMenu 根节点强加 10px 圆角和通用底色。无新增定时器/observer，无新增设置项。
- **验证**：新增 `scripts/probe-pack-surfaces.mjs`（真实 hub + 真实三个 pack chunk 通过 `require.async` 挂载、真实宿主 token 与稳定属性），覆盖三包 × 深/浅（浅色释放 `darkLock`）× 设置页 / AccountMenu，以及默认包 `none`；验证固定底板在 `plateOpacity=0` 时仍显示、全局底板层不存在、overlay/mask 计算透明、触发按钮裸样式和宿主圆角保留。`check.mjs` 1577 → 1581 条（4 条 surface 规则/三包配方/差异化兜底/markSurface 保护断言），0 失败；变异 M500–M508 全部 CAUGHT（设置/菜单规则改写、包色值/浅色兜底/光晕改错、删除 markSurface 守卫、attachment 误改、默认包作用域丢失）。真机重载后的实际观感仍待用户验收。

## 0.36.30

### 冰皇进度光条中段改高亮白

- 第 16 项「进度光条」的中段从圣金（`--easy-gold`）改为 **`#ffffff` 高亮白**。两端仍是冰霜蓝，中间一道白光——读起来是"冰面裂开透出光"，而不是双色渐变。
- 落地位置：`crack` 分支的 `linear-gradient(90deg, var(--easy-frost), #ffffff 50%, var(--easy-frost))`。

### 顺带修了预览工具的三个缺陷

改这一项时发现预览工具本身有问题，都不是包的问题，但会误导判断：

1. **`--anim-phase` 覆盖不到伪元素。** 原来只作用于 `*` 和 `#root::before`，而进度条、发送提示、错误条纹都在 `::before`/`::after` 上，所以相位参数对它们无效。现在显式列出 `*::before` / `*::after`。
2. **预览页没有 working 态。** 进度条、HUD 标签、spinner 只在 `body.easy-working` 下存在，而预览页从不加这个 class，那三个开关等于没有可看的对象。新增 `--working` 参数。
3. **`--window-size` 截图与 CDP 测量的坐标系不一致。** 用 `getBoundingClientRect` 量到光条在 y=880，但同一页面的 `--screenshot` 截图在 y=880 只有背景——因为两者是不同的布局。新增 `tools/shot-cdp.mjs`：通过 CDP 截图，与测量共享同一视口。

### 验证

- 计算值：`linear-gradient(90deg, rgb(143,208,238), rgb(255,255,255) 50%, rgb(143,208,238))`
- 像素实测（CDP 截图，y=957）：`94d2ee → a8daf1 → bee3f5 → d3ecf8 → e9f5fb → **fdfefe** → ebf6fc → d6edf8 → c0e5f5 → abdbf2 → 96d3ef`，中段确为纯白
- `check.mjs` 1577 条，0 失败
- 真机验收待你重启 DSH 后确认

## 0.36.29

### 冰皇按 23 项逐项确认重做

用户在 23 项逐条问批后给出的方向是**保留结构、把质感做成冰霜**，而不是继续堆结构差异。据此：

**改回清宵做法的 4 项**（放弃结构差异，改为冰霜质感）：
- 第 6 项 顶部光带：警示斜纹 → **回到 hairline 扫光**（8s 平滑），去掉四角括号
- 第 7 项 标题辉光：紧凑冷光 → **回到 12px+28px 宽柔双层**
- 第 11 项 悬停：静态内描边 → **回到扫光一次**（0.9s）
- 第 22 项 错误告警：警示斜纹 → **回到 2px 渐变扫光**

**新增的 6 项冰霜专属效果**（框架新增能力）：
- 第 10 项 **`freeze` 冻结晶格**：选中行叠 `repeating-conic-gradient` 棱面 + 内发光，读起来像被冰封。实测标题对比度 **7.59:1**
- 第 16 项 **`crack` 冰裂扩散**：进度光条改为从中点向两端 `scaleX` 展开后淡出，不再单向扫动
- 第 13 项 **聚焦四角括号 + 冰面内阴影**：输入框聚焦时亮四角，并有 `inset` 凹陷感
- 第 15 项 **逆时针旋转**：`spin: counter`，`rotate(-360deg)`
- 第 18 项 **`lattice` 代码冰晶纹理**：±60° 双 `repeating-linear-gradient` 织成六边形，alpha 仅 0.035。实测代码对比度 **15.27:1**
- 第 19/21 项 **顶部冰霜线**：目标栏与通知各加 1px 渐变顶边

**其他**：
- 第 1 项标题字体改 `type: display`（无衬线展示体）
- 第 8 项 Logo 呼吸改回 7s
- 第 17 项空状态改无衬线 + 冰霜光晕

### 框架新增能力

`easy-style-pack-forge` 的 `DESIGN_AXES` 新增：
- `spin: counter`（逆时针）
- `extras: ["freeze", "crack", "corner", "lattice"]`（四个可选项，默认全关，所以既有三包字节不变）

### 验证

| 项目 | 结果 |
|---|---|
| 四包 `forge` 结构契约 | 各 47 项全过 |
| 四包 `accept` | 全部 ACCEPTED |
| `check.mjs` | 1577 条，0 失败，exit 0 |
| 15 个探针 | 全部 exit 0 |
| 变异 | 8/8 与 3/3 全部拦住 |
| 代码块对比度 | **15.27:1**（纹理未损伤可读性） |
| 冻结选中行对比度 | **7.59:1** |
| CJK 字库 | 无需变动（新文案复用已有字） |
| 差异量化 | 12 / 23（低于上轮 13，因为 4 项按你的选择改回了清宵做法） |
| 真机验收 | **待你重启 DSH 后确认** |

## 0.36.28

### 卡片顺序：赛博朋克与清宵对调

- `PACK_ROSTER` 顺序改为 **默认 → 赛博朋克 → 清宵 → 冰皇**。固定三列栅格下第一行是前三张，冰皇仍在第二行第一列、正对默认卡片。

### 冰皇与清宵拉开差异（差异项 0/23 → 13/23）

- **根因**：两包的八个设计轴此前**完全相同**，`tools/diff-packs.mjs` 量出 23/23 项结构一致、差异 0 —— 只换配色等于克隆。前八个轴只够区分「清宵 vs 赛博朋克」这种跨类差异，两个同属「暗色古典慢速」时必然撞车。
- **框架新增三条正交轴**（`easy-style-pack-forge`）：
  - `rowMark`（wash / spine / outline）—— 选中会话行怎么宣告自己
  - `light`（glow / frost / flat）—— 光的质感：彩色宽光晕 / 紧凑镜面高光 / 完全无光
  - `reveal`（sweep / scan / bevel）—— 悬停揭示什么：光带掠过 / 扫描线 / 静态内边缘
- **冰皇新轴组合**：`tape / single / pulse / aura / bracket / serif / steps / medium` + `spine / frost / bevel`。与清宵的观感差异：
  - 窗口顶边：扫过的光 → **静态黄黑 45° 警示斜纹 + 四角括号**
  - 标题辉光：12px+28px 宽柔外扩 → **2px+1px 紧凑冷光（镌刻感）**
  - 选中行：左侧渐隐柔光 → **硬边 2px 竖条 + 平铺底色，无光晕**
  - 会话行冰穗：带 6px 同色光晕 → **实心无光**
  - 悬停：光带扫过一次 → **静态内描边 + 3px 左缘，无动画**
  - 生成态旋转：平滑 → **八帧卡顿**
  - 代码块 / 通知 / 目标栏：切角 → **直角**
  - 错误告警：渐变扫光 → **3px 警示斜纹**
- 保留相同的 10 项是**有意**的：字体锁定、滚动条、底板、焦点环、侧栏细节、输入框、空状态、发送提示、标签页接管属于「机制」而非「风格」，共用实现才不会有噪音。

### 框架文档

- `FRAMEWORK.md` 新增第六节「风格包卡片的设计逻辑」：两种卡片排版与能力表、七个固定尺寸、装饰如何从设计轴推导、三个必须避开的坑（`clip-path` 裁 `border` / 裁 `box-shadow` / 文案真相在 chunk 导出层）、探针必须复刻真实 DOM。
- 新增 `tools/diff-packs.mjs`（量化两包的结构差异）与 `tools/compare-table.mjs`（生成逐项对照表）。

### 验证

| 项目 | 结果 |
|---|---|
| `forge` 结构契约 | 四包各 47 项全过 |
| `accept` / `mutate` | ACCEPTED / 10-10 拦住 |
| `check.mjs` | 1577 条，0 失败，exit 0 |
| 探针 | 全部 exit 0 |
| 差异量化 | **13 / 23**（改造前 0 / 23） |
| 真机验收 | **待用户重启 DSH 后确认** |

## 0.36.27

### 修复：卡片文案改的是 roster，生效的是 chunk

- **现象**：`PACK_ROSTER` 已改为「冰皇 / ANASTASYA」，真机卡片仍显示「霜冕 / FROSTCROWN」。
- **根因**：`SettingsSection` 解析卡片三行用的是
  `def === undefined ? entry.name : (def.name || entry.name)` —— **加载后的 chunk 导出优先于 roster**。只改 roster，chunk 一加载就被覆盖。
- **修法**：改 spec 源数据（`spec/frostcrown.spec.json` 的 `name` / `en`）再 `forge` 重新生成，不手改产物。现在 `client.frostcrown.js` 导出 `冰皇` / `ANASTASYA`，与 roster 一致。
- **新增断言**「each roster row matches the name and en its chunk exports」：逐个包比对 roster 行与 chunk 的 `exports.name/en`，任一处不一致即红。这条断言能直接拦住本次这个错误。
- 连带发现：真机卡片此前**没有冰晶底板、只有两行**，正是 0.36.26 修掉的「落进赛博朋克分支」缺陷——说明当时运行的 chunk 是旧版。本次重新生成后 `PACK_CARD_LAYOUT` 的 `stacked` 分支才真正生效。

### 验证

| 项目 | 结果 |
|---|---|
| `node scripts/check.mjs` | 1577 条，0 失败，exit 0 |
| chunk 导出 | `exports.name = "冰皇"`、`exports.en = "ANASTASYA"` |
| roster 与 chunk 一致性 | 断言通过（三包逐项比对） |
| 真机重载验收 | **待用户执行** |

## 0.36.26

### 冰皇卡片：改名 + 按清宵排版重做

- **卡片名改为「冰皇」，英文名 `ANASTASYA`**（`PACK_ROSTER` 的 `name` / `en`）。包 id `frostcrown` 与文件名不变；tagline「霜冕昭苏 · 慈爱与冷酷并存」与包内文案按用户要求保持原样。
- **卡片排版改为清宵同款**：`padding: 0` + 内层 `body`（`10px 12px`）+ 三行堆叠（16px 衬线标题 / 11px 副标题 / 10px 等宽英文名，`.16em` 与 `.2em` 字距）。四张卡实测均 **79px 等高**，同一栅格行不会错位。
- **装饰换成冰晶棱面**：`plate` 的 `::before` 画大六边形、`::after` 画小金晶体，用 `conic-gradient` 让每个棱面不同色，呼应立绘里的冰晶。左侧 3px 竖栏改为霜蓝渐变并带 hover / active 三档透明度。

### 修复：卡片渲染分支写死 id

- 渲染分支原本是 `entry.id === "qingxiao"`，所以**冰皇静默落进了赛博朋克那条紧凑分支**——它的 CSS 依赖 `.easy-packcard-body` 与 `.easy-packcard-plate`，而这两个元素根本没渲染。卡片看起来「差不多对」，实际丢了底板、内层 padding 与英文行。
- 改为能力表 `PACK_CARD_LAYOUT`（`stacked` / `inline`），在 roster 旁显式声明。加第五个包时不会再静默掉错分支。
- `probe-cardart.mjs` 抓不到这个缺陷，因为它手写卡片 DOM——它证明的是「CSS 对它拿到的 DOM 是对的」，不是「hub 真的产出那个 DOM」。这一点已写进断言注释。

### 断言与变异

- `check.mjs` 1574 → **1577**，新增三条：
  - 「the stacked card layout is chosen from a capability table, not a literal id」
  - 「every card that styles `.easy-packcard-body` is registered stacked」——把卡片类映射回包 id 再查表，漏登记即红。
- 「each roster row matches the name and en its chunk exports」——见下方修复记录。\n- `probe-cardart.mjs` 的冰皇断言改为**对齐清宵的实测值**（字距 / 字号 / 行高 / 内层 padding 逐项相等），而不是校验它自己的数字；另加六边形 `clip-path` 与霜色渐变竖栏。
- 新增 `scripts/mutate-card-layout.mjs`：三条变异（改回字面 id、冰皇取消 stacked 登记、整张能力表改名）**3/3 CAUGHT**。第三条会让渲染路径直接抛错，套件在打印 FAIL 前就崩——同样算拦住，变异脚本按「红即拦」判定并在注释里说明。

### 验证

| 项目 | 结果 |
|---|---|
| `node scripts/check.mjs` | 1577 条，0 失败，exit 0 |
| 15 个探针 | 全部 exit 0 |
| `mutate-0240.mjs` | 8/8 CAUGHT |
| `mutate-card-layout.mjs` | 3/3 CAUGHT |
| 卡片实测 | 四张 79px 等高；冰皇衬线 16px、字距 2.56px（与清宵一致）、六边形棱面 |
| 真机重载验收 | **待用户执行** |

## 0.36.25

### 第三个风格包 · 霜冕（原神冰皇）

- **新增 `lib/client.frostcrown.js`**：23 个开关、6 个分组、1 个滑杆、1 个文本框，与另两包同一骨架。配色取自原神 7.3「霜冕昭苏」安娜丝塔夏的官方立绘——深至冬蓝 `#080e26`、霜蓝 `#8fd0ee`、圣金 `#e8c87a`、雪白 `#c8e8fb`；正文对比度 16.21:1。
- **设计语汇**：`edges: chamfer`（冰晶切角）、`hover: single`（霜刃滑过一次）、`buttonMotion: breath`（单色呼吸）、`logoMotion: aura`（霜息明暗）、`type: serif`（宋体标题）、`spin: linear`、`tempo: slow`。与清宵的剑气、赛博朋克的故障抖动都不同，是第三个方向。
- **文案**：极光掠顶 / 霜冕选中 / 苍星圣裁 / 圣谕目标栏 / 加护中 HUD / 誓文空状态；标签页默认标题 `DSH // 至冬`，生成中前缀「加护中 // 」。
- **`PACK_ROSTER` 与 `PACK_CARD_CLASS` 各加一行**；卡片 CSS 追加 `.easy-packcard-fc`（切角 + 霜色栏 + 衬线名），沿用赛博朋克那条「clip-path 会裁掉外发光，所以激活态用内环」的处理。卡片栅格是 `auto-fill minmax(150px,1fr)`，三列时第四张自动换行，落在默认卡片正下方。

### 全部开关默认开启

- **三个包的所有开关现在都 `def: true`**。此前清宵的「出剑提示」与赛博朋克的「MiSans 字体」默认关闭；按用户要求一并打开——风格包应当开箱即完整，一个默认关掉的开关读起来像「这个包缺了这个功能」。
- **新增断言**「every switch in every pack defaults to on」：遍历三个包的全部开关，任何 `def: false` 直接红。它当场抓到了霜冕包里残留的 `verdictHint: false`。
- 赛博朋克的字体验证方向随之反转：挂载即应注入 CDN 节点，关掉才移除，再打开要恢复。`mutate-0240.mjs` 的变异锚点同步改为「默认回退成 off」。

### 断言与文档

- `check.mjs` 1571 → **1574**：新增 1 条全包默认值断言、1 条三列栅格断言与 1 条窄面板不溢出断言。
- 三处包清单补入 `client.frostcrown.js`：`check.mjs` 的 manifest id 校验、CJK 字库扫描的 BUNDLES、以及「不得使用宿主从不发出的类名」那条断言的 packSrcs。`scripts/cjk-inventory.mjs` 的 FILES 同步——漏掉它时字库扫描会漏掉整个新包。
- 设置页排版豁免正则从 `.easy-packcard-(qx|cp)` 扩到 `(qx|cp|fc)`：卡片本来就该带自己风格的字距与切角，控制台其余部分仍必须保持宿主排版。
- `probe-cardart.mjs` 加入霜冕卡片的渲染断言（切角、霜色栏、衬线名、字距）与四卡等高；同时修掉它的区块截取锚点——原来以赛博朋克最后一条声明结尾，追加第三张卡后会把新卡静默截掉，而探针照样通过。
- `probe-cardart.mjs` 新增 `EASY_KEEP_HTML` 环境变量，可保留带样式的渲染页用于目检。

### 验证

| 项目 | 结果 |
|---|---|
| `node scripts/check.mjs` | 1574 条，0 失败，exit 0 |
| 15 个探针 | 全部 exit 0 |
| `mutate-0240.mjs` | 8/8 CAUGHT |
| 卡片实测 | 四张均 174×79，等高；霜冕切角 + 霜色栏 + 衬线名 |
| 真机重载验收 | **待用户执行** |

## 0.36.24

### 对话确认按钮 · 警示橙字（方案 B · 信号橙）

- **范围**：只处理对话接管类确认按钮：`QuestionComposer` 的主按钮（文案按流程为「提交」/「提交中…」/「下一题」，共享同一 primary Button，根节点 `[data-question-key]`）、`PlanReviewPanel` 的「同意执行」（根节点 `[data-plan-review-key]`）、`ApprovalCard` 的「允许」（根节点 `[data-approval-key]`，CUA 应用授权复用同一审批卡片插槽）。其他弹窗暂不改：`RiskConfirmation`、`BuildApproval`、`TeamDisableConfirmation`、插件管理、连接器、退出登录、桌面通道解锁等弹窗的主按钮仍保持原 `action-accent` 或宿主原生样式；`QuestionComposer` 的「跳过」与 `PlanReviewPanel` 的「要求修改」保持中性次级样式。
- **识别与门控**：`actionControlKind()` 对 `ACTION_ACCENT_PATTERN` 命中且位于 `[data-approval-key]` 的按钮返回 `approval-allow`；位于 `[data-question-key], [data-plan-review-key]` 的返回 `warning-primary`。扫描器门控改为 `work.pluginPage === true || inConfirmDialog`，`inConfirmDialog` 同时检查三个稳定请求根节点；因此无论 composer input 是否已卸载，三处按钮都能被命中，而弹窗外的普通主按钮在有 composer input 时保持不动。
- **方案 B 字色**：新增主题感知警示橙 `CONTROL_WARN_FG_DARK = "#ff9c55"`（深色）与 `CONTROL_WARN_FG_LIGHT = "#9a3412"`（浅色），由 `applyUiAlpha()` 写入 `--easy-ctl-warn-fg`。`warning-primary` 使用 `color: var(--easy-ctl-warn-fg)`，保留现有 15% 品牌填充、1px keyline 与 **5px** 品牌光晕；`approval-allow` 改为同一橙字 + **8px** 橙色光晕。
- **填充上限与可读性**：为让橙字在所有滑块值下都保持 ≥4.5:1，`warning-primary` 的填充 alpha 取 `min(17%, round(uiAlpha))`（`--easy-ctl-warning-fill-a`）；`approval-allow` 改为同色系暖橙半透明底（深色 `round(uiAlpha×1.07)`、浅色 `round(uiAlpha×0.67)`，上限 `24%`，`--easy-ctl-approval-warm-a`），15% 时为深色 16% / 浅色 10%。`--easy-ctl-ink-a` 的描边/光晕仍随原始滑块升到 96%，不新增 timer/observer/listener，不新增通用 `--easy-ctl-boost`。审批卡/警告条继续沿用 72% 半透底、宿主圆角与 14.28% 警告条；旧方案 A 的 `--easy-ctl-approval-a` / `--easy-ctl-approval-fg` 与 `CONTROL_APPROVAL_GAIN` 已移除。
- **探针**：新增 `scripts/probe-warning-orange.mjs`（真实 bundle + 宿主请求根节点），验证 Question「提交」与隐藏的「下一题」同为主按钮、Plan「同意执行」、中性次级、其他弹窗主按钮在默认与 composer input 存在两种情况下保持 `action-accent`/不标记、0/15/20/30/60/100 的填充上限与橙字保持、100% 原生恢复。`scripts/probe-approval.mjs` 同步改为 B 方案：15% 深/浅填充、16%/10%、20/30/35 暖橙 alpha 递增与 24% 上限、卡/条/拒绝/100% 原生恢复。
- **验证**：`check.mjs` 1568→1571 条断言，0 失败；`probe-warning-orange.mjs` 与 `probe-approval.mjs` 均通过，`probe-controls.mjs` 回归通过。新增/改写断言覆盖范围、字色常量、填充上限、旧 A token 移除与 8px/5px 光晕；变异 M400–M410 全部 CAUGHT（M407/M410 在 warning 规则块内唯一定位）。隔离夹具截图为真实 bundle + 真实主题 token 渲染，非真机。

### 多语言 README · npm 打包同步

- `README.md` 加入语言切换栏，新增 `README.en.md`、`README.ja.md`、`README.ko.md`、`README.ru.md`、`README.ar.md`；六个版本统一使用版权署名 `© 2025-2026 @ArstraOBY`。
- `package.json` 的 `files` 白名单加入五份译文，使 npm 发布包与 GitHub 仓库同时包含六种语言 README。
- 同步更新 `scripts/mutate-0150.mjs`、`scripts/mutate-01510.mjs` 与 `scripts/mutate-0242.mjs` 中已过期的变异锚点，覆盖新用户内置鲸鱼娘默认项、首次启动默认种子先于 `applyPersonal()`，以及单视频无后继时维持循环/重播的当前契约。

## 0.36.23

修赛博朋克包发送按钮的呼吸光圈看不清的问题。清宵包一直正常，两包的功能项是同一件东西（`primaryBreath` / `primaryPulse`），差别在实现机制。

### 根因

清宵用 `box-shadow`，赛博用 `filter: drop-shadow`。`drop-shadow` 的模糊从元素边缘就开始衰减，**没有「零模糊实心环」这一档**；`box-shadow` 的 `0 0 0 Npx`（spread）能画出一圈边界锐利的实心环。

隔离实例 + 无头 Chromium 读真实 `_primary` 计算值确认两者都在跑动画，问题不在「没生效」而在「画出来没有边界」。

像素证据（同一 32px 圆角按钮、同一近黑底，测按钮上缘外侧每像素相对背景的亮度提升）：

| 距边缘 | 清宵 box-shadow | 赛博 drop-shadow |
|---|---|---|
| 0–2px | 41–45 | 27–31 |
| 3px | **12.0**（台阶） | 24.7 |
| 8px | 4.0 | 15.3 |
| 16px | 0.0 | 4.0 |

清宵在 3px 处从 41 骤降到 12，那道台阶就是肉眼读到的「一圈光边」；赛博从 31 平滑衰减到 1，全程无台阶，且 3px 以内比清宵暗约 30%。所以观感是「一团糊」，不是「一圈光」。

顺带排除一项：赛博包已无 `chamfer` / `clip-path` 规则（0.36.18 移除），不存在 `clip-path` 裁掉阴影的问题。

### 改动

`lib/client.cyberpunk.js` 的 `cpPulse` 换成 `box-shadow` 双层，保留夜之城配色：

```css
@keyframes cpPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(252,227,0,0), 0 0 0 rgba(0,240,255,0); }
  50% { box-shadow: 0 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(0,240,255,0.28); }
}
```

内圈黄色实心环给出清晰边界，外圈青色柔光保留两包区分度（清宵是单色玉青，夜之城是内黄外青）。开关描述同步改为「内圈黄色实心环，外圈青色柔光」。

### 验证

- `scripts/check.mjs` 1562 条断言，0 失败（新增 6 条守卫：机制必须是 `box-shadow`、必须有零模糊 spread 台阶、外圈必须是青色、主按钮规则自身不得再用 drop-shadow）。
- `scripts/mutate-03622.mjs` 5/5 CAUGHT：改回 drop-shadow、去掉 spread 台阶、外圈改黄、主按钮规则加 drop-shadow、删掉 keyframes，全部被拦。
- CJK 清单新增 1 字（柔），已按流程核对出处后写回。

### 审批面板「允许」按钮：方案 A · 审批确认档

- **背景与核对**：宿主 `dsh-client-ui-approval` 的 `ApprovalCard` 用 `data-approval-key` 标记根节点，「允许」是 primitives `Button variant="primary"`，「拒绝」是 `variant="outline"`；审批面板注册在 `conversation.composer` 槽位并接管输入区，原 `[data-composer-input]` 被卸载。因此 0.36.21 原有 P1-1 控件层实际已把「允许」染成普通 `action-accent` 15%，但用户在真实审批面板仍觉得不够醒目。本版按用户选定的方案 A 为审批主确认键建立独立层级，本地版本 0.36.23，尚未发布。
- **识别（结构契约，不认哈希类名）**：新增 `approvalSurfaceKind(el)`：`[data-approval-key] > :first-child` → `approval-card`，其 `> :first-child` → `approval-strip`；`actionControlKind()` 对位于 `[data-approval-key]` 内的 `primary` 按钮返回 `approval-allow`，`outline` 的「拒绝」仍落普通中性 `action`。扫描器在 `getComputedStyle` 之前识别审批卡/警告条/按钮；动作分类门控扩展为 `work.pluginPage === true || inApproval`，因此即使 DOM 中仍有 composer input，审批控件也生效，而审批卡外的普通聊天按钮在非插件页保持不碰。`markSurface` 拒绝审批卡/警告条，避免通用卡片重染及 12px 圆角；释放仍走既有 `CONTROL_ATTR` 清理。
- **方案 A 数值**：`applyUiAlpha()` 新增 `CONTROL_APPROVAL_GAIN = 3.3`、`CONTROL_APPROVAL_CARD_GAIN = 4.8`，发布 `--easy-ctl-approval-a = min(100%, round(uiAlpha × 3.3))%`（15%→50%、20%→66%、30%→99%、35%→100%、0%→0）、`--easy-ctl-approval-card-a`（15%→72%、20%→96%、25%起封顶100%）、`--easy-ctl-approval-fg`（按**有效** approvalA 比较 accent 阈值：深色 ≥45 用 `label-primary-foreground`、浅色 ≥60 用 `label-primary-foreground`，15% 时深色为反相深字、浅色仍主文字深字；20% 时浅色也切反相白字）。未新增通用 boost 开关。
- **样式**：`[data-easy-control="approval-allow"]`：`brand-primary` 有效 50% 填充 + 1px 品牌 keyline + **8px** 品牌柔光，文字取 `--easy-ctl-approval-fg`，保留宿主圆角/高度/disabled/hover 规则；`approval-card`：`--dsw-specific-input-major` 72% 半透底 + `backdrop-filter: blur(8px)`，不写圆角（宿主 `--dsw-radius-xl` 18px 原样保留）；`approval-strip`：`state-warn-primary` 在 `calc(var(--easy-ctl-ink-a,0%) * 0.34)`（15%→42%×0.34≈14.28%）的半透警告底色，不写圆角。不新增任何 timer/observer/listener。
- **运行态探针**：新增 `scripts/probe-approval.mjs`（真实 hub bundle + 真实宿主 ApprovalCard DOM + 真实深/浅 token）。15% 实测：深色 allow `brand #f9fafb / 0.50`、文字 `rgb(15,17,21)`、内描边 + 8px halo；浅色 allow `brand #0f1115 / 0.50`、文字 `rgb(15,17,21)`；深浅主题拒绝均 `action` 中性 15% + hairline；卡底 72% 半透、圆角 18px、blur 8px；条带 warn 0.1428 alpha。另验证：存在 `[data-composer-input]` 时 allow/reject/card 仍被命中而审批卡外普通 primary 按钮 `control=null`；0% allow/reject/card/strip alpha 全 0；20% dark/light 文字分别反相深字/白字；30% approvalA=99%、cardA=100%，light card 完全不透明；35% approvalA/cardA 均夹到 100%；100% 标记/内联清理，宿主原生不透明 allow、卡片 radius18/blur none、条带原色回归。`--shot-dark/--shot-light` 可重出两张 15% 截图。
- **契约与变异**：1562 → 1568 条（新增 6 条覆盖规则/token/结构识别/扫描顺序/无 boost 无圆角）。变异 M300–M307 全部被对应断言拦下：allow 退回 `--easy-ui-a`、allow 改回 `action-accent`、gain 改错、approval-fg 误用原始滑块值、删 `markSurface` 审批守卫、删 `inApproval` 门控、卡规则加 12px 圆角、strip 系数改错。以上为隔离夹具/计算值，真实 DSH 审批弹窗仍待用户 disable→enable 后验收。

## 0.36.21

### P0 控件层：插件页开关恢复可见度，透明度仍跟随界面不透明度

- **根因（隔离实测）**：宿主共享开关 `button[role="switch"]`、WorkBuddy/Trae 的 `label.sw > input + span.sw-track`、Wallpaper Engine 的 `input + span.we-picker__switch-track` 轨道高度只有 20–22px，低于表面扫描器的 24px 门槛；全框清底把轨道与 thumb 的 `background-color` 全部清成透明，却从未重染，于是开关只剩文字或白点（WorkBuddy 的 `::after` 伪元素侥幸幸存）。本版修正了方案阶段「被通用表面重染成同色并改圆角」的假设——实测基线是 `rgba(0,0,0,0)` 与原生 999px 圆角。
- **控件层**：新增 `data-easy-control="switch"` / `switch-thumb` 标记。`paintFrameComponents` 在读取 `getComputedStyle` **之前**识别开关并入队；`markSurface` 拒绝控件；`releaseSurfaces` 同时移除控件标记与内联背景；表面观察器忽略控件自身的内联样式写入，避免自我触发。识别范围为 `[role="switch"]` 与 `input[type="checkbox"] + span[class*="track"]`，弹窗与 `lc-` 子树豁免。
- **配色**：底色 alpha 严格取 `var(--easy-ui-a)`（15% 即 0.15，不新增 `--easy-ctl-boost`，也不写死透明度）。关态轨道用 `--dsw-alias-label-secondary`，开态用 `--dsw-alias-brand-primary`（`[aria-checked="true"]` 与 `:checked` 两条选择器）；轨道、thumb 由 CSS 变量随状态即时切换，不触发重扫。轮廓/发光与开态 thumb 使用同一滑块派生的 `--easy-ctl-ink-a = min(96%, round(uiAlpha × 2.8))`（15% → 42%），不改变填充透明度；控件不再被套 12px 卡片圆角。
- **开/关圆点明暗翻转（用户选定方案 A）**：初版开/关 thumb 都是 42% 浅灰，状态只靠位置与蓝/灰轨道，区分不够。现在关态 thumb 改为深墨芯 `#08101c`，alpha 取同一墨层 × 1.9 并夹在 100%：15% 时 `42% × 1.9 = 79.8%`，30% 时 `84% × 1.9 → 100%`，0% 仍归零；开态 thumb 保持 `label-primary` 的 42% 浅点。轨道填充与描边/发光不变；关态深点、开态浅点形成显著明暗差异，全部三类开关一致（宿主 `aria-checked`、原生复选框 `:checked`、伪元素 thumb 都随状态切换）。
- **运行态验证**：新增 `scripts/probe-controls.mjs`，在无头 Chromium 中用真实 hub bundle 驱动三类开关夹具。15%：8 个夹具开关全部 `data-easy-control="switch"`、无 `data-easy-surface`、圆角保持 999px；关态底色 `rgb(184,190,201)/0.15`，开态 `rgb(86,134,254)/0.15`；关态 thumb 为 `#08101c` 79.8%，开态 thumb 为 42% 浅点，开态多出 6px 品牌色外发光；WorkBuddy/Trae 的伪元素 thumb 与 Wallpaper Engine 的子节点 thumb 均被恢复。0% 填充与两种 thumb 都归零；30% 填充 0.30、墨层 0.84、关态 thumb 夹到 100%、开态 thumb 84%；100% 门控撤销、标记与内联全部清理、宿主不透明原色与原始 thumb 回归；切换 `aria-checked` / `:checked` 后底色与 thumb（深→浅）即时更新。
- **离线契约**：1534 → 1547 条（新增 13 条，覆盖控件层三规则、填充/状态/墨层、关态深墨芯与开态浅点、thumb、几何、识别词表、扫描顺序、释放与观察器忽略）。变异 M80–M94 全部被对应断言拦下。此批仅开关专项（P0-2）；通用按钮/分段/筛选胶囊等留给 P1，截图仅作 15% 阶段预览。

### P1-1 控件层：插件页按钮、状态控件与输入框

- **范围**：只在插件页生效（`paintFrameComponents` 的工作项记录 `pluginPage = frame.querySelector("[data-composer-input]") === null`）；聊天页有输入台时不分类任何 action/field。弹窗与 `lc-` 子树继续豁免，识别发生在读取 `getComputedStyle` 之前、写入集中在同一时间片末尾，没有新增定时器、观察器或监听器。
- **语义分类**：`button` / `[role=button]` / `role=tab|radio|checkbox` 与可编辑字段按标签、ARIA 与类名稳定词缀识别：`primary|accent|cta` → `action-accent`；`danger|destructive` → `action-danger`；`secondary|outline|toolbar|pill|registryToggle|addButton…` → `action`；`aria-pressed`、带 `aria-selected` 的 tab、带 `aria-checked` 的 radio/checkbox → `action-state`；文本类 `input` / `select` / `textarea` → `field`（按钮型 input、checkbox/radio/range/color/file/hidden 不染）。`ghost|icon|text|link|bare|details|guide|versionSummary|close|copy` 等幽灵/图标/文字按钮返回 `ghost`：不写标记、不写内联，并且**不再落入通用表面层**（此前 `.dsm-btn` 因 1px transparent border 被 `markSurface` 当成卡片，染上 bg-base 15% 并强加 12px 圆角；现在保持 `rgba(0,0,0,0)`、`box-shadow:none`）。
- **样式**：沿用控件层同一 `--easy-ui-a` 与 `--easy-ctl-ink-a`（15% → 墨层 42%），无 boost、无写死透明度、无圆角覆写。
  - 中性 `action` / `field`：`label-secondary` 15% 填充 + 1px 墨色内描边；
  - 主按钮 `action-accent`：`brand-primary` 15% 填充 + 品牌色描边 + 5px 柔和光环；`aria-expanded=true`、激活类（`_active`/`-active`/`active`/`data-state=active|on`）同样切到强调态；
  - 危险 `action-danger`：`var(--easy-danger)` 15% 填充 + 同色描边；
  - 状态控件 `action-state`：未选中 `transparent`、`box-shadow:none`，命中 `aria-pressed=true` / `aria-selected=true` / `aria-checked=true` 时由纯 CSS 切到强调态，无重扫。
- **隔离夹具实测**（真实 hub + 宿主 primitives Button、WorkBuddy `dsm-btn-*` 原始样式；P2 起改用 DSH 真实深/浅主题 token）：15% 下宿主 `_primary` 与 WorkBuddy `dsm-btn-primary` 均为 `brand-primary` 15% 填充 + 品牌描边/柔光，文字为当前主题 `label-primary`；`_outline`、`dsm-btn-outline`、未选中胶囊、输入框为 `label-secondary` 15% + 墨色 hairline；`dsm-btn-danger` 为 `--easy-danger` 15% + 同色描边；`_ghost` 与裸 `.dsm-btn` 保持透明无阴影且无 `data-easy-surface`；`_pill` 激活项与 `aria-pressed=true` 为品牌强调，未选中分段项透明；切换 `aria-pressed` 与胶囊 active 类后强调即时迁移。开启 `[data-composer-input]` 模拟对话页时所有 action/field 标记保持缺席。0% 全部控件 alpha 归零；30% 主按钮填充 0.30；100% 标记与内联清理、宿主不透明按钮/输入框原色回归。深色主题下 brand=`#f9fafb`、label-secondary=`#cfd3d6`、danger=`#f25a5a`；浅色主题下分别为 `#0f1115`、`#61666b`、`#ec1313`。
- **离线契约**：1547 → 1555 条（新增 8 条覆盖 action 规则分支、填充/墨层、状态切换、幽灵排除、插件页门控、字段与写入）。变异 M100–M108 全部被对应断言拦下。此批只到 P1-1 的通用按钮/状态控件/字段，未新增功能开关；截图仍为隔离夹具，真实插件页视觉待用户重载验收。

### P2 主题矩阵与文字对比度

- **夹具改用真实 DSH 主题 token**：核对宿主 `dsh-client-ui-theme` 后确认，DSH 默认 `brand-primary` 是单色的（深色 `#f9fafb`、浅色 `#0f1115`），并非 P0/P1 截图里的示意蓝；`label-primary-foreground` 也会随主题翻转（深色 `#0f1115`、浅色 `#ffffff`）。P0/P1 的示意蓝夹具因此掩盖了真实主题下的文字对比度风险，P2 全部改为真实深/浅 token 并重测。
- **修复（深/浅主题实测发现）**：主按钮原为实色反相（浅底深字或深底浅字），改成 15% 等半透填充后原前景色会在中高不透明度下与填充同极性；WorkBuddy outline 的 `label-secondary` 文字在浅色主题 20% 起也低于 4.5:1。现在 `applyUiAlpha()` 额外发布三个主题感知的文字 token（按 `body[data-ds-dark-theme]` 选择阈值）：
  - `--easy-ctl-accent-fg`：深色滑块 ≥45%、浅色 ≥60% 时由 `label-primary` 切到宿主反相前景 `label-primary-foreground`；覆盖 accent 按钮与激活/选中状态。
  - `--easy-ctl-neutral-fg`：深色 ≥55%、浅色 ≥90% 时切换；覆盖中性按钮、未选中胶囊、输入框文本。
  - `--easy-ctl-danger-fg`：仅深色 ≥85% 时切到反相前景；浅色全程保留 `label-primary`。15% 时三类均沿用主题 `label-primary`，不改变已验收的 15% 观感（仅 WorkBuddy outline 的偏灰次要文字提升为同主题主文字色）。
- **理论文字对比度**（按真实 token 在纯色页面底 `#151517` / `#ffffff` 上线性混色计算，不含壁纸；非像素实测）：15% 时深色 accent 11.3:1、neutral 12.4:1、danger 14.6:1；浅色 accent 13.7:1、neutral 15.4:1、danger 14.7:1。跨越切换阈值后 accent 全档最低 ≈4.5:1；neutral 深色 ≈4.5:1、浅色 ≈4.6:1；danger 深色最低 ≈4.4:1（80%）、浅色最低 ≈4.3:1（95% 极值）。危险色在高不透明端接近 AA 边界，属有意按宿主真实红/反相 token 取舍。
- **P2 运行态矩阵**：`probe-controls.mjs` 现用真实深色与浅色 token 分别渲染。验证 0%（填充/墨层/两种 thumb 全归零）、15%（填充 alpha 0.15、墨层 42%、OFF thumb 深墨 79.8% vs ON 浅点 42%，深/浅主题均能区分）、30%（填充 0.30、墨层 84%、off thumb 夹到 100%、on thumb 0.84）、40/45（深色 accent 文字在 45% 翻转为深色反相，neutral/danger 仍浅色主文字）、55（浅色 accent 仍深主文字、neutral/danger 同）、60（深色 accent+neutral 反相、danger 仍浅主文字；浅色 accent 反白、neutral/danger 仍深主文字；填充 alpha 0.60、on thumb 0.96）、85（深色 danger 也翻反相）、90（浅色 neutral 翻白、danger 仍深主文字）、100%（标记/内联清理、宿主原按钮/输入框/开关原色恢复；宿主 OFF 轨道原生 `#ffffff29` 保持半透而非不透明）。聊天页门控、幽灵排除、实时状态切换均保持通过。
- **契约与变异**：1555 → 1556 条（前景阈值断言替换原 P1 单色文字断言并扩展为三通道 + 5 个阈值常量 + 深色属性探测；两处旧 `applyUiAlpha` 切片由 900 字节扩到 1800 字节以覆盖新增代码）。变异 M200–M204 全部打红：accent/neutral 规则退回固定前景、交换高低前景、去掉深色主题探测、改错 danger 阈值。截图与探针均为隔离夹具/计算值，真机重载验收仍未完成。

## 0.36.20

### 壁纸库单张移除

- 壁纸库每张资源的右上角新增半透明圆形 X 删除按钮；点击只从库中隐藏，不删除磁盘文件。
- 新增 `easy-wallpaper-hidden` 记录，按服务端 path token 分别保存文件夹与 Wallpaper Engine 来源的移除项；重新扫描不会让已移除资源复活。
- 面板与运行时 `configOf()` 共用同一过滤，轮播不会选中已移除资源；删除当前壁纸会清空 `current/currentName`、停止播放并复位光标。
- 从所有自建轮播列表移除对应条目；列表被删空时自动删除，若为活动列表则回退到「全部壁纸」。
- 壁纸库显示「已移除 N 张」与「恢复已移除」；清空某一来源只清该来源的移除记录，「全部重置」清除全部隐藏记录。
- 离线契约增至 1534 条。

### 壁纸重启后单个视频卡在放大模糊的预览图

- 单个视频条目且没有可选后继时，即使保存着 `rotate=true` 与「播完就换」也保持循环；提前收到 `ended` 会重播，不再停在末帧。
- 原生视频冷启动的 `play()` 若在挂载阶段被中断，`loadedmetadata/loadeddata/canplay/seeked` 就绪后会重新启动；每个元素最多一次自动重试，手动暂停、隐藏、失焦与睡眠暂停保持优先。
- 真实帧开始播放后清除低分辨率海报，避免 Wallpaper Engine 预览图（如 1024×1024）被当作 4K 全屏壁纸持续放大显示。
- 卸载旧视频时解除其错误监听并校验节点归属，迟到的错误不再污染同 token 的新元素或反复触发重扫描。
- 真机诊断确认 `error=4` 时宿主路由仍能返回正确 H.264 字节：跨重启稳定的 token URL 会重放启动早期缓存的坏响应。每个运行会话与每次视频挂载现在附加独立 `wall=` 查询参数，重试使用全新 URL；宿主继续按 pathname 提供同一文件。真机重启后已确认 `readyState=4 / error=null / paused=false / videoSize=3840x2160` 且播放时间前进。
- 离线契约增至 1534 条，壁纸运行时探针增加单条目循环、拒绝启动重试、手动暂停优先、海报清理、迟到错误隔离和重试 URL 必须不同等场景。

## 0.36.19

### 自定义思考默认与减动效

- 新增内置只读包「鲸鱼娘思考」（单张打包 GIF）与「鲸鱼娘个性文案」（十条）；全新安装首次启动默认选中两者，宿主路由提供图片字节并随 npm 包分发。
- 老用户兼容：已有思考图案/文案记录（包括显式选择系统原生）或旧思考方案迁移记录时，不改写任何既有选择；缺失的另一半维持原行为。
- 内置包不可直接编辑或删除，可复制为普通自定义包后修改；「恢复默认」选回内置鲸鱼娘两包，并保留用户自建包。
- 「忽略系统减动效」固定为开启并从个性化面板移除整行；旧记录里的 `false` 不再生效。
- 壁纸的「始终播放动态壁纸」（`ignoreReducedMotion`）同样改为内置默认开启，播放页整行开关移除；所有配置读取入口把旧记录中的 `false` 归一化为 `true`，底层壁纸运行时仍保留显式参数能力。
- 「个性化」页把「自定义思考」整块（含思考图案、思考文案与文案效果）移到「界面自定义」上方；页脚恢复默认仍在最下方。
- 离线契约增至 1518 条；新增宿主图片路由的真实 HTTP 字节校验。

## 0.36.18

两包对齐的两项，都不新增开关（21 / 31 / 6 / 7 的基线不变），只增检查断言。

### 费用明细按钮恢复界面不透明度

- 将“弹窗表面”与“弹窗触发按钮”拆开：`dialog`、`role=dialog`、`alertdialog`、`aria-modal`、`popover`、`data-shortcut-modal` 及子树继续豁免清底；`aria-haspopup="dialog"` 只用于识别触发按钮，不再让按钮本身逃过清底。
- 被清底且可见的弹窗触发按钮由扫描写入 `data-easy-trigger` 与内联 `color-mix(... var(--easy-ui-a))` 染色；不套用卡片 `[data-easy-surface]` 的 12px 圆角，保留按钮自己的圆角、字号、边框与交互行为。
- 弹窗内的触发按钮不染色；属性变化监听补上 `aria-haspopup`，关闭或 100% 时同时清除触发按钮的标记与内联背景。
- 离线契约增至 1506 条。

### P1 交互卡顿热修：表面染色分片

- 运行态 CPU Profile 定位到 `paintFrameComponents`：设置页打开一次约 114ms，滚动历史时超过 1 秒；原因是每个 DOM 变更都重新对全部后代读取计算样式和几何。
- 未入选节点以 WeakSet 记忆，类名/隐藏状态变化仅失效对应子树，窗口缩放或重新启用才全量失效；计算样式只读一次并复用于透明度判断。
- 扫描改为 `requestIdleCallback` 驱动的 4ms 时间片，从 `querySelectorAll` 快照继续游标；样式写入集中在本片末尾，避免读写交错。设置点击的该函数耗时降到约 0.6ms，滚动时约 56ms 且分散到空闲片。
- 离线契约增至 1503 条。

### P1 主线程与后台减载

- 自定义思考观察器按需启用：无运行行时不挂 1 秒时钟、不装文档级观察器；有运行行才启动，时钟随行/可见性启停，自定义文案只观察当前运行行及其父级子节点变化。
- 工作态由空闲 DOM 观察加 rAF 合并发现，生成中才用 1 秒兜底采样；隐藏时卸载观察器与定时器。
- 宿主动画简写按样式表对象、禁用状态和规则数缓存，样式表替换或规则数变化即失效；个性化拖动不再每帧遍历全部规则。
- 壁纸轮播在人工/失焦/隐藏/睡眠/冻结保持时冻结剩余时间并撤掉定时器，恢复按余额续时；`rotate=false` 与关闭对应暂停开关的语义保留。
- 宿主壁纸目录、Wallpaper Engine、网页资源与缩略图改异步 I/O；列表 2 秒 TTL、single-flight、缩略图同键合并、队列 2+64 有界、清理 60 秒节流，媒体/目录注册表采用有界 LRU。
- 离线契约增至 1501 条。

### P0 稳态减载

- 表面染色不再靠 1.2 秒全量扫描和思考轮询里的每秒浮层扫描；改由 DOM 变更、尺寸变化与可见性唤醒，最多 800ms 一次，隐藏或关闭时停表，卸载清定时器、观察器和监听器并释放染色。
- 壁纸关闭时不加载运行块；启用或打开相关设置时才单飞加载。状态面板只在快照变化时发布，隐藏时停表；去掉每次配置写入的诊断日志和布局读取。
- 壁纸画布：静态图只在加载、配置、尺寸或恢复时补画；视频优先按呈现帧回调并按 fps 限流，暂停、失焦、隐藏或页面冻结时取消上传；睡眠探测由永久 rAF 改为 4 秒低频心跳，唤醒后无条件释放睡眠保持。
- 宿主 `/easy/system`：快捷方式目录与 PowerShell 改为异步读取，按目录及候选文件指纹缓存并合并并发请求；写操作串行、写后重新回读，删除仍取新鲜索引；自动最大化单飞，只在失败时补跑一次。
- 离线契约增至 1491 条，新增 4 场景 65 项壁纸调度回归探针，并修复 `probe-tokens` 的常量求值桩。

### 赛博朋克：选中会话的标题有了自己的配色

清宵的 `selectedInk` 会把选中行的标题压成玉色；赛博的 `selectedGlow` 一直只改行的底色和左边线，标题字色不动，选中态只有两层标识。现在补上标题着色，并按这个包自己的语汇设计，而不是照搬玉色：

- 字色 `var(--easy-yellow)`，与品牌黄一致；
- 1px 红青分离（`-1px rgba(255,0,60,.35) / 1px rgba(0,240,255,.35)`），与 Logo 故障抖动、EXECUTE 提示同一套画法，但透明度是它们的三分之一——那两处只闪一瞬，这里要常驻可读；
- 10px 黄色文字辉光，与 Logo 同族（那里是 14px）。

规则复用 `selectedGlow` 开关：标题是「这一行被选中」的一部分，独立开关会允许只画半个状态。

规则只认包本身，不挂配色条件。原先挂在 `body[data-ds-dark-theme]` 上，宿主处于浅色且用户解锁了墨色锁时，着色整个不出现——看起来就像这个开关失效。调色板是这个包自己的主张：它自带墨色锁，用户主动解锁配色就是选择接受角色的颜色，所以条件收紧成「包开启 + 开关打开」。代价写在明处：`#fce300` 落在白底约 1.2:1，浅色下这行标题会偏淡，这是有意取舍而不是疏漏。

### 清宵：补齐 `prefers-reduced-motion`

清宵此前 0 条 `@media`：用户开启系统「减弱动态效果」后，剑气横扫、Logo 呼吸、主按钮呼吸、剑气条、生成态 spinner 照旧循环。中心那条共享护栏只对带 `data-easy-motion` / `data-easy-overlay` 属性的节点生效，而这些效果画在伪元素和宿主元素上，属性挂不上——所以护栏必须包内自带。

它没有照抄赛博的 `animation-duration: 0.001s` 一刀切，因为清宵有三处装饰的冻结态本身可见：

| 动画 | 冻结后会留下 | 处置 |
|---|---|---|
| `qxSweep`（`#root::before`） | 窗口顶部一条常亮 2px 横线 | `display: none` |
| `qxQi`（`[data-composer-seat]::before`） | 输入框上方常驻 108×2 光条 | `display: none` |
| `qxBladeHover`（会话行 `:hover::after`） | hover 时一层渐变蒙版 | `display: none` |
| `qxLogoBreath` / `qxBreath` / `qxToastIn` | 无，静态即正常外观 | `animation: none` |
| `qxSpin`（生成态状态点） | 会读成「卡死」 | 保留旋转 |

整块写在媒体查询里，系统未开启时连匹配都不参与，五处动画与改动前完全一致。

### 清宵：选中行标题同样只认开关

清宵的 `selectedInk` 一直把选中行标题压成玉色 `#c8ecdf`，但没有配色前提，浅色下同样偏淡。与赛博那条保持一致：条件为「包开启 + 开关打开」，不再读 `body[data-ds-dark-theme]`。两个包的选中行标题从此行为相同、断言也相同（每分支查包作用域、查开关门控、并**禁止**出现配色条件）。

### 赛博朋克：切角与发送键提示——两个「写了但看不见」的开关

这两项源码一直是对的，屏幕上却是原生样子。用户反馈后查出的共同点：规则命中了，但几何上不可能被看到。

**切角**原来挂在每个 `button` 上。宿主的按钮是圆形／胶囊：发送键实测 `width:32px; height:32px; border-radius:999px`。7px 的切角三角落在圆外——圆心到三角最近点约 17.7px，大于半径 16px，`border-radius` 早已把那里裁掉了，`clip-path` 没有像素可切。一般判据：切角要大于约 `0.586r` 才露得出来，r=16 时需要 9.4px 以上。

现在这一个开关管全界面的切角，尺寸由单个 `--cp-cut: 7px` 派生（`--cp-cut-sm/-lg/-xl/-2xl`），改一个数就是改整套：

| 面 | 尺寸 | 说明 |
|---|---|---|
| 按钮 | `--cp-cut` 7px | **先改成 `border-radius: 2px !important` 再切**——圆按钮没有角，这是让它看得见的前提；按下时下沉 1px（原插件的按压反馈，移植时丢了） |
| 目标栏 / dock | 7px | — |
| 通知与 Toast | 8px | — |
| 确认弹窗 `[role='alertdialog']` | 8px | 只切 alertdialog，避免与设置面板重复切 |
| 代码块 `pre` | 9px | — |
| 设置面板 | 10px | 只切面板本身 |

设置台内部（分组卡片、开关轨道、滑杆）仍然不切：那里的控件尺寸小，7px 会削掉大半个面。按钮规则因此保留 `:not([data-shortcut-modal='settings'] button)` 例外。

**发送键提示**原来挂在按钮 `::after` 的 `bottom: calc(100% + 8px)`，而这里正是宿主自带 tooltip 落下的位置（`side: top`、`delayMs: 500`）：浮标淡入约 120ms 后就被「发送」的 tooltip 盖住，用户看到的一直是宿主提示。现在挪到按钮**左侧**（`right: 48px; top: 50%`），并用 `:has(button[class*='_primary']:hover)` 把触发收窄到「悬停那颗按钮」——否则应用里所有 `_row`（设置行、任务行、日程行）都会弹浮标。

### 赛博朋克：删掉八项开关

按用户要求分两批整体移除：**全局切角（`chamfer`）、统计条（`statsHud`）、夜之城 TIP（`tips`）、NC 时钟与数据流（`clock`）、标签页图标（`favicon`）、CRT 扫描线（`scan`）、状态标语（`chip`）、Relic 干扰（`relic`）**。开关从 31 项降到 **23 项**，额外增强组从 9 项降到 2 项（焦点环、发送键提示）。

删的不只是开关，连同它们的一切：

- CSS：切角六条规则（五个矩形面 + 按钮方形化与按压下沉）与 `--cp-cut` 系列变量、统计条三条、HUD 两条、扫描线一条、chip 五条与 `cpChipIn` 关键帧、relic 两条与 `cpRelic` 关键帧；
- 脚本：TIP 的 8 条文案与 6 秒轮换定时器、HUD 节点的创建/定位/两个 interval/resize 与 click 监听、favicon 的 SVG 与还原逻辑（`CP_FAVICON`）、`flashChip` 与 1.7 秒计时器、relic 的闪烁链与两条 timeout；
- 中心：`STRUCTURAL_IDS` 里的 `easy-cp-hud` 与 `easy-cp-chip` 去重项；
- 断言：切角、HUD、chip、relic、扫描线的旧断言一律翻成「必须不存在」，并同时盯住**中心侧**不再提名这些 id——只查包源码的断言会漏掉中心残留。

`reduced-motion` 块里原本隐藏 chip 与 relic 的那一行随之删除，只留下「宿主状态点除外」的一刀切规则。保留的 `focusRing`、`executeHint`、`hazard`、`headingGlow` 等未受影响。

### 清宵：回补焦点环与出剑提示（改写，非照抄）

赛博朋克保留下来的两项，按清宵自己的语汇重写后回补。两项在清宵 v0.5.1 都被删过，且理由都还成立，所以是**改形态**而不是复刻：

**玉色焦点环（`focusRing`，新开关，默认开）** —— 当年删除的理由是「与宿主焦点环叠成两层，看起来像 bug」。这次是**替换**而不是叠加：`:focus-visible` 上写 `outline: none !important`，改用 1px 青玉细线加 4px 玉晕。`[aria-invalid]` 的控件留给宿主——红色的错误环是信息，不是装饰。

**出剑提示（`qiHint`，新开关，默认关）** —— 当年删除的理由是「看懂一次后再无信息量」。所以它默认关闭，且做成两件事共用同一个伪元素：按钮左侧浮出宋体「出剑 ⏎」小牌，牌面里有一道青金剑光自左掠向右侧（复用剑气条与剑光的渐变）。剑光是牌面内部的一层背景，**不新增任何节点**，因此不会与宿主 tooltip 抢位置，也不会和按钮上方那个槽位冲突。触发用 `:has(button[class*='_primary']:hover)` 收窄，否则应用里所有 `_row`（设置行、任务行、日程行）都会闪。

两处都进了 reduced-motion 的 `animation: none` 列表。清宵开关 21 → **23**，分组数不变（底座层 5、对话区 8）。

新增 25 条断言（1434 → 1459），全部按结构切分规则块判断，并逐条做了变异验证：

- 清宵：媒体块唯一、每个分支都带包作用域、三处伪元素走 `display:none`（不是 `animation:none`）、三处元素走 `animation:none`、块内不碰 spinner、块外五条 `animation:` 仍在；选中行标题规则的每个分支都带包作用域 + `selectedInk` 门控 + **不得**带配色条件，颜色取自 token 且无硬编码色值；
- 赛博：标题规则存在、作用域 + `selectedGlow` 门控 + **不得**带配色条件、颜色取自 token 且带 `!important`、无硬编码色值、红青分离与黄光数值、规则顺序在行规则之后；切角覆盖五个矩形面、按钮必须先方形化再切、按钮切角必须排除设置台、每条切角都必须从 `--cp-cut` 派生、按压下沉存在；浮标必须挂在含主按钮的 `_row` 上、**不得**用 `bottom: 100%` 定位、只在按钮自身 hover 时 `opacity: 1`；
- 前提：中心与壁纸 chunk 都不定义 `#root::before`。

### DSH 设置页外围遮罩：真正上色的两处，与把它染回来的那一处

往返了两次才找到根因。第二次诊断显示 `parent`（`AnXs9G_overlay`）的计算背景仍是 `color(srgb … / 0.15)`，`backdrop-filter` 为 `none`——滤镜不是主因，那层 15% 底色来自**本插件自己的** `paintLooseSurfaces()`：它把整屏固定定位、初始透明、又含文字的 `AnXs9G_overlay` 当成了「浮在 body 下的松面板」，调用 `markSurface()` 写入了内联 `background-color: color-mix(… var(--easy-ui-a, 15%), transparent) !important`。内联 `!important` 压过了样式表里的 `!important`，所以上一版清底色的规则看似生效、实际赢不了。

另外宿主在 `overlay` 里还有一个**兄弟节点**遮罩 `AnXs9G_mask`（`aria-hidden="true"`），它自带 `background: var(--dsw-alias-bg-mask-1)`（暗色主题下 `#00000080`）；只清 overlay、不碰它，仍会留下一块暗色。它的 `backdrop-filter: var(--dsw-mask-blur)` 解析为 `none`，没有模糊需要关。

两处一起修：

1. `paintLooseSurfaces()` 的 `consider()` 先跳过弹窗宿主——元素本身匹配或包含弹窗即不再被 `markSurface` 染色。
2. 遮罩 CSS 规则扩成两个分支：`div:has(> [data-shortcut-modal='settings'])`（overlay 自身）与 `div:has(> [data-shortcut-modal='settings']) > [aria-hidden='true']`（其遮罩子节点）。两者只清 `background-color` 与 `background-image`。面板本体保留宿主底色。

整理一轮（同一版内）：此前误以为模糊是原因而加的 `-webkit-backdrop-filter` / `backdrop-filter` 两行声明已删，过长的说明注释压成一段准确记录；弹窗选择器收成 hub 级常量 `POPUP_HOST_MATCH`（七项，补回了此前 JS 侧漏掉的 `[aria-haspopup='dialog']`），由它生成 `POPUP_HOST_EXEMPT` 供 frame 清空规则使用，同时供 `consider()` 跳过判断，hub 内不再有两份手写清单。壁纸 chunk 独立加载，`POPUP_MATCH` 保留副本并加注释要求与 hub 同步。

断言数保持 1472：原来检查 `backdrop-filter` 的断言改为「遮罩规则只许清背景」，其余断言扩展为核对共享常量、七项选择器、`POPUP_HOST_EXEMPT` 被 CSS 行引用、旧局部变量 `popupHost` 不再存在。变异 M64–M67 全部被拦：去掉 JS 跳过、只判直接匹配不判后代、删掉遮罩子分支、把子分支放宽成 `> *`。清理相关断言也经变异验证：M68 去掉 `[aria-haspopup='dialog']` 一项、M69 断掉 CSS 行对 `POPUP_HOST_EXEMPT` 的复用、M70b 把 `backdrop-filter` 声明塞回遮罩块，均被拦；M71 把子树豁免收窄为仅节点，被既有两条清单断言拦下。

## 0.36.17

修一个几何缺陷：赛博朋克包下反复切换左侧栏会话后，整个界面会向左移出屏幕一点，而且不会自己回来。

### 根因

右栏那两个角标是 16px 的绝对定位盒子，锚在 `_rightbarCol` 的 `left: 10px`。右栏关闭时它的轨道宽度是 0，两个盒子就向外伸出应用外框右缘 28px。外框是 `overflow: hidden`，但 `scrollWidth` 大于 `clientWidth` 时 Chromium 仍然允许程序化滚动——这 28px 余量就是「整个外壳能往左滑、滑了不回位」的机制。

实测（2460×1350 CSS 视口、125% DPI、`zoomSide` 130、右栏关闭）：

```
frame.scrollWidth - frame.clientWidth = 28
frame.scrollLeft = 28  →  _sidebarCol.getBoundingClientRect().left = -28
之后点击会话、等 900ms 再测：scrollLeft 仍是 28，侧栏仍在 -28
```

把插件的两张样式表移除后，同一帧的溢出立刻变成 0，确认来源是插件 CSS 而不是宿主。再按规则块二分，81 个块里只有 `_rightbarCol::before` 这一块单独就能复现 28px。

### 改动

`lib/client.cyberpunk.js`：两个角标规则改为只在外框不带 `data-rightbar-collapsed` 时绘制。

```css
body[data-easy-pack="cyberpunk"]:not(.easy-off-hazard) [class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::before { … }
body[data-easy-pack="cyberpunk"]:not(.easy-off-hazard) [class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::after { … }
```

`data-rightbar-collapsed` 是宿主自己在 `AppFrame.tsx` 里按 `cols.rightbar === 0` 打的标记，不是新增的状态。右栏打开时角标照常绘制，外观不变。

### 验证

- 隔离 profile + 无头 Chromium 走 CDP 实测：修复后 `frameOver = 0`，强制写 `scrollLeft = 28` 后读回仍是 0，侧栏恒为 `left: 0`；连续 6 次切换会话无位移。
- 右栏打开（360px）时 `::before` / `::after` 的 `content` 仍为 `""`，角标正常。
- `scripts/check.mjs` 1434 条断言，0 失败（新增 3 条守卫）。
- `scripts/mutate-03617.mjs` 5/5 CAUGHT：任一角标去掉 gate、gate 取反、gate 写错标记、直接删掉角标，都会被断言拦住。

## 0.36.16

按「残留审查」的汇报做清理，不改运行时行为。

### 源码清理

- `lib/client.js` 的 `paintLooseSurfaces()`：删掉 0.36.4 移除 `dialSurface` 后遗留的过期注释（「full-screen floating layer ... gets 15 points」「settings-style page is opaque itself ...」）和无用变量 `const share`；上方函数说明改回当前实际行为。
- `lib/client.wallpaper.js`：`::before` 已改为清空，对应注释不再说它「carries the tint rule」。

### 文档修正

- `README.md`：当前版本与安装命令由 `0.25.0` 更正为 `0.36.16`。
- `DEVELOPMENT.md`：`applyUiAlpha()` 挂 `data-easy-ui` 的宿主由 `<html>` 更正为 `body`；`::before`/`::after` 的着色描述改为「`::after` 保留 `color-mix`，`::before` 已清空」。

### 旧探针与变异脚本

- `scripts/probe-ui-layout.mjs`：默认值期望 30% / 0.3 更新为 15% / 0.15，frame 默认着色断言范围同步改为约 15%。
- `scripts/probe-ui-cascade.mjs`：标题栏带 `::before` 在 30% 时的断言由「应有 tint」改为「必须透明」。
- `scripts/mutate-0250.mjs`、`scripts/mutate-0251.mjs`：锚点同步到当前源码（默认值、兜底百分比、壁纸清空规则、标题栏清空、plate 规则等）；`mutate-0251` 中原「把标题栏带加回清空列表」的过时变异，替换为「让标题栏带恢复 tint」。
- 实跑结果：`mutate-0250.mjs` 11/11 CAUGHT；`mutate-0251.mjs` 8/8 CAUGHT；两个 UI 探针均输出 OK。

### 删除的调试产物

根目录 `diagnose-ui.txt`、`diagnose-plugin-page.txt`，以及未引用的 `*-compare.png`（`card-alpha-compare.png`、`card-bg-compare.png`、`glow-compare.png`、`sweep-band-compare.png`、`sweep-color-compare.png`）。

### 验证

`scripts/check.mjs` 1431 条断言，0 失败；运行时行为与 0.36.15 相同。

## 0.36.15

两项配置调整。

### 1 · 界面不透明度默认值改为 15%

`UI_ALPHA.def` 从 30 改为 15，连带同步 CSS 里 `--easy-ui-a` / `--easy-ui-frac` 的兜底值（30% / 0.3 → 15% / 0.15），这样变量缺失时的默认也与设置项一致。

实测（全新配置、`easy-cfg` 无 `uiAlpha` 的探针环境）：`--easy-ui-a` 为 `15%`、`--easy-ui-frac` 为 `0.15`。已经手动保存过 `uiAlpha` 的配置不受影响，仍按存储值显示。

### 2 · AccountMenu / 设置页的 +15% 设置已不存在

0.36.0 曾给设置页和账号菜单加过「设定值 +15%」的 `dialSurface`；它已在 0.36.4 取消移除。当前版本里 `dialSurface`、`SURFACE_OVERLAY_EXTRA/SHARE`、`data-easy-panel-alpha` 均已不存在，但 `surfaceTint(extra)` / `markSurface(el, extra)` 还留着没人使用的 `extra` 分支。本次把那两个未使用的参数及旧注释一并删掉，现在只有按设定值着色这一条路径。

### 断言

1431 条，0 失败。原有默认值断言同步改为 15%；新增「the tint has no extra-alpha path left」守卫。

变异验证 2/2：
- 把 def 改回 30 → 「界面不透明度 ships at 15%…」断言拦住
- 把 `surfaceTint()` 改回带 `extra` 参数 → 新守卫拦住

## 0.36.14

小鲸鱼计费插件（`dsh-whale-widget`）右下角挂件的底板是我们自己加的，已修。

### 原因

`paintLooseSurfaces()` 会扫描 `body` 下的透明定位浮层，给它们补界面不透明度的底色。小鲸鱼挂件的根节点 `dshwv-root` 正好符合条件（`body` 直接子级、`position: fixed`、透明、有文字），于是被 `markSurface` 标成 `data-easy-surface="on"`，连带内层 `dshwv-body` 也被标上——两者都因此带上了圆角和 `color(srgb … / --easy-ui-a)` 底色。

实测（真实配置副本探针，壁纸开启、界面不透明度 30%）：

- `dshwv-root` 250×250 `mark=on` `bg=color(srgb … / 0.15 或 0.3)`
- `dshwv-body` 同样 `mark=on`
- 该 widget 子树里共 2 个被标记节点

### 改动

把小鲸鱼插件自己的 `dshwv-` 类前缀加入 `SURFACE_YIELD_MATCH` 让路名单，并在 `paintLooseSurfaces()` 的 `consider` 开头加 `if (surfaceYields(top)) return;`。`dshwv-` 是该插件固定命名（`dshwv-root` / `dshwv-body` / `dshwv-pop` 等），不是哈希类名。

### 验证

重启探针后，uiAlpha 30%：

```
dshwv-root  250x250  bg=rgba(0, 0, 0, 0)  mark=-  inline=-
dshwv-body  250x250  bg=rgba(0, 0, 0, 0)  mark=-  inline=-
dshwv-pop   250x171  bg=rgba(0, 0, 0, 0)  mark=-
marked nodes in dshwv subtree: 0
其余标记节点 62 个（余额卡、footArea 等仍正常着色）
```

### 断言

1430 条，0 失败。新增两条守卫（让路名单包含 `dshwv-`、`paintLooseSurfaces` 调用 `surfaceYields`），两条变异验证均被拦住。

## 0.36.13

根因找到并已验证：插件页顶部那块黑底是 **`[data-plugin-bar]::before` 伪元素**画出来的，不是任何一个真实元素的背景。

### 证据

用你真实 Local Storage 的副本起了一个独立探针（`uiAlpha` 0% 和 30%、壁纸开启），打开「插件」页后：

- `getComputedStyle(bar, "::before")` → `content:""`、`background-color: rgb(21, 21, 23)`、`size: 1996px × 163px`、`position: absolute`
- 页面里**没有任何真实元素**在顶部 300px 内有非透明背景（只有 frame 的 0% 混色和壁纸 scrim）
- 该元素带稳定属性 `data-plugin-bar="true"`

之前所有清空规则都只命中真实元素（`frame *`），伪元素不属于元素选择器，**所以一直是透明规则外的漏网之鱼**——无论换命名规则、颜色判据、几何判据，都触不到它。此前怀疑的 `Z7igRG_pane` 是另一层（dsh-better-sidebar 的底部工作台面板），不是顶部黑块的来源。

### 改动

在 hub 样式表里新增（`lib/client.js`）：

```css
body[data-easy-ui="on"] [data-plugin-bar]::before,
body[data-easy-ui="on"] [data-plugin-bar]::after {
  background-color: transparent !important;
  background-image: none !important;
}
```

只点名带 `data-plugin-bar` 的宿主组件，不碰其他伪元素（如主题包会话行指示条、费用进度点等）。

### 验证

在真实配置副本的探针里（壁纸开启）：

| 界面不透明度 | `[data-plugin-bar]::before` 背景 | frame 背景 |
|---|---|---|
| 0% | `rgba(0, 0, 0, 0)` | `color(srgb 0 0 0 / 0)` |
| 30% | `rgba(0, 0, 0, 0)` | `color(srgb … / 0.3)` |

截图确认黑块消失，标题与「已安装 / 插件市场」直接透出壁纸。

### 断言

1428 条，0 失败。新增一条守卫锁住 `::before`/`::after` 的清空规则；变异验证：把选择器改坏 → 断言拦住。

## 0.36.6

方案 A：四处区域改为全透明。实测数据先行——它们此前**全部**是 `mark=on` + `alpha 0.30`，都是被「有边框/圆角就加底」那条判据盖上去的。

### 1 · 顶部标题栏

`_frame::before` 是一个 40px 高的带。它此前**故意**带 tint（源码注释写明是保留的），现在改为清空。

两条规则都要改，因为它们分别管两种模式：
- `lib/client.js`（底板模式）
- `lib/client.wallpaper.js`（壁纸模式）

`::after` 是尾部边缘，不是标题栏，**保留 tint**。

实测：`::before bg = rgba(0, 0, 0, 0)`，而 `frame` 本身仍是 `color(srgb … / 0.3)`——滑块继续有效。

### 2 · 左上「新会话」

加了让路名单 `SURFACE_YIELD_MATCH = ["newSession", "pageBar", "panelEntry"]`：元素若在名单容器内，`markSurface` 直接跳过。

实测：`wtg9ga_newSessionRow  bg=rgba(0,0,0,0)  mark=-`。

### 3 · 插件页顶部

`V7pFBG_pageBar`（2792×130，含刷新按钮、标题、已安装/插件市场两个 tab）。

实测：**`painted inside pageBar: 0`**。

### 4 · 余额卡保持不变

`cm-bbox  bg=color(srgb … / 0.3)  mark=on` —— 仍按设定值上色。让路名单只影响那三处，没有波及数据卡片。

### 断言

1427 条，0 失败。新增两条守卫（让路名单的内容、组件流程必须真的调用它），并把「标题栏必须带 tint」的旧断言反转为「标题栏必须清空、尾部边缘必须保留 tint」。

### 盲区

壁纸模式（`data-easy-wall`）的规则也改了，但我在探针里没能成功切过去——`localStorage` 里壁纸记录的结构和我写的不一致，门控始终是 off。**壁纸模式下的四处未逐个验证。**

## 0.36.5

柱状条：这次改对了文件。

### 之前十几轮改错了对象

我一直在改 `lib/client.js` 里那条依赖 `:has(#easy-plate-layer)` 的清空规则——那是**底板**模式的。

壁纸模式有**自己的一条**整树清空，在 `lib/client.wallpaper.js:356`，门控是 `body[data-easy-wall][data-easy-ui="on"]`。两条互不相干。

你的「点掉壁纸就看见了」直接指认了这条：关掉壁纸门控消失，柱子回来。

### 改法

壁纸那条清空同样豁免 `[class*='lc-']`——context 包自己的命名前缀，不是宿主哈希。

**验证**（壁纸开启下，合成元素）：

| | 容器背景 | 柱子保留 |
|---|---|---|
| 带 `lc-` class | `rgb(30,30,34)` 保留 | **8 / 8** |
| 不带（对照） | `rgba(0,0,0,0)` 被清 | 0 / 4 |

规则本身按预期工作。

### 盲区

合成的柱子我给了 `lc-bar`。**真实的柱状条是否也用 `lc-` 前缀，我没有证据**——那个挂件在我的探针里始终不出现。如果重启后柱子还是不见，说明它不用这个前缀，那就需要一次真实抓取（诊断脚本里那一节）。

### 断言

1425 条，0 失败。两条新守卫：壁纸清空必须带这个豁免，且**只允许一个**包被豁免。

## 0.36.4

三条验收反馈。

### 1 · 取消设置页与账号菜单的额外不透明度

`dialSurface` 整套删掉了：`SURFACE_OVERLAY_SHARE`、`SURFACE_OVERLAY_EXTRA`、`releasePanels`、以及 `data-easy-panel-alpha` 属性都不再存在。这两处现在是**普通表面**——清空规则让它们透明，`markSurface` 给它们设定值的 alpha，没有 +15。

### 2 · 插件列表页顶部

上一版为了救柱状条，把清空规则改成了 `*:not(:empty)`——只清有子元素或文字的元素。这豁免了**空 div**，而插件列表页的 tab 指示器正是个空 div（`_095geW_indicator`，120×30，`rgb(53,54,56)`），于是它留着不透明背景。**这就是你说的「顶部一大块」。**

`:not(:empty)` 已回退。实测该元素现在 `color(srgb … / 0.3)`、`mark=on`。

### 3 · 柱状条

`:not(:empty)` 没救回来（说明柱子不是空 div，我判断错了）。改用**按包前缀豁免**：清空规则不再命中 `[class*="lc-"]`。

`lc-` 是 context 插件自己的命名（`lc-card`、`lc-pulse`、`lc-cmd-card`、`lc-ov-*`），不是宿主的哈希，所以这条豁免是稳定的。断言里加了一条：这个豁免**只允许有一个**，且必须是 `lc-`。

**未真机验证**——那个挂件在我的探针里始终不出现，我造不出它。

### 断言

1423 条，0 失败。

## 0.36.3

修插话那一行。

### 插话行没有跟随界面不透明度

那一行是 `QueueDock` 组件，长在 composer 卡片里。清空规则把它清成透明，而它周围都跟着设定值,所以显得它没生效。

从安装的客户端源码里确认了它的稳定属性——`data-queue-dock`，以及排队回显的 `data-submission-echo`。两者都直接标记，不需要猜哈希类名；内层那个真正绘制背景的 `.panel` 也一并标记。

**验证**：这一行只在真有排队消息时出现，探针里造不出来。用同属性的合成元素验证了规则路径——外层 dock 与内层面板都拿到 `color(srgb … / 0.3)`、`data-easy-surface="on"`。

### 断言

1424 条，0 失败。新增一条守住这两个属性名和「外层 + 内层都标记」。

### 仍未做

- **侧边栏 → 插件 顶部一大块**：没定位到。
- **AccountMenu**：仍未查明。

## 0.36.2

修 context 挂件的柱状条。另外两项未做（见末）。

### 柱状条消失

清空规则是整树 `frame *`，把每个元素的 `background-color` 都清成透明。而 context 挂件的柱状条就是**空的 `<div>` 用自己的背景色画的**——没有子元素、没有文字，所以没有任何东西替它兜底，清完就整片消失，只剩标签文字。截图里正是这个症状：文字在、柱子没了。

改成 `*:not(:empty)`：只有**持有子元素或文字**的元素让路，完全空的元素保留自己的填充。

- 需要透明的都是容器，容器必然有子元素 → 仍然透明
- 柱状条、图标、装饰条是空元素 → 保住了

**副作用验证**（底板开启、uiAlpha 30%、窗口最大化）：frame 内 36 个仍有背景的元素**全部是我们主动标记的组件**（代码块、余额卡、输入框、气泡），`empty=n`；没有一个空元素偷偷留下背景。

### 断言

1423 条，0 失败。新增一条守住 `:not(:empty)`，并反向断言旧的整树写法不得回来。

### 未做

- **侧边栏 → 插件 顶部一大块区域**：没定位到。探针里该页面顶部只有两张 `lc-card`（318×251，带边框圆角，属于应覆盖的子界面）。
- **AccountMenu 仍不透明**：仍未查明。它打开时是透明的、有文字、`position: fixed`、在 `body.children` 里，按 `paintLooseSurfaces` 的判据应当被标记，实际没有。

## 0.36.1

回退 0.37.0 / 0.38.0 的全部改动，只保留设置页覆盖的那一半。

### 去掉的（就是回退掉的部分）

- **MutationObserver + 60ms 防抖**（0.37.0）——它监听 `attributes`，而扫描自己就在写 `style` 和 `data-easy-*`，观察到了自己的写入，无限自我触发。屏幕上表现为疯狂闪烁。
- **expando 记账 + 零写入保护**（0.38.0）——是为了压制上面那个循环才加的，循环本身没了就不需要。
- **300ms 浮层专门轮询**（0.38.0）——同上。

回到 0.36.0 的单一定时器（1200ms），它从来没有闪过。

### 保留的（设置页覆盖）

**面板本身不透明，往后面叠色是看不见的**——这是「设置页没变化」的真正原因。实测设置面板 `AnXs9G_panel` 是 `alpha=1.00`、824×702。

所以 `dialSurface()` 保留：把面板**自己的颜色**按目标 alpha 重新表达（`color-mix` 包住 computed 值，不解析颜色字符串，因为这个 build 有的报 `color(srgb …)` 有的报 `rgba(…)`）。源色只取第一遍的值——取当前值会在每轮扫描里再乘一次 alpha。

页内统一也保留：overlay 内所有不透明元素调到同一 alpha，否则整页是深浅不一的补丁。

### 实测（底板开启，uiAlpha 30%）

```
空闲 4 秒属性变更   0 次          ← 无闪烁
设置面板            color(srgb 0.1725 … / 0.45)
页内不透明残留      0
```

（另有两个元素看似不透明，实际是遮罩 `rgba(0,0,0,0.5)` 和头像 `rgba(255,255,255,0.08)`，属于检测正则没解析 `rgba()` 格式。）

### 未解决

账号菜单（左下角用户名点开，`i9XceG_list` 144×110）仍未覆盖。它打开时是透明的、有文字、`position: fixed`、就在 `body.children` 里，按判据应当被标记，实际没有。原因未查明。

### 断言

1422 条，0 失败。

## 0.36.0

按四条反馈修正着色范围。

### 1 · tab 内的子界面现在逐个覆盖

之前有一条「内部已有标记就跳过」的规则：父卡片被标记后，里面所有带边框/圆角的子卡片都被跳过。实测每个 tab 因此漏 3–11 个：

| tab | 有边框/圆角 | 修前漏 | 修后漏 |
|---|---|---|---|
| 对话 | 10 | 3 | **1**（`centerCol`，74% 外壳，正确排除） |
| 轨迹 | 10 | 3 | **1** |
| 上下文 | 35 | 10 | **1** |
| 编队 | 56 | 11 | **1** |

规则去掉了，每个满足「边框 > 0 或 圆角 ≥ 16px」的表面各自上色。

### 2 · 插件整页不再覆盖

删掉了 `paintPluginPage()`。实测：插件页内容根 `lc-ov-page` 现在**透明且未标记**，内部 29 个带边框/圆角的子界面有 28 个已标记。

### 3 · 设置页 +15%

账号/系统设置页实测是 `AnXs9G_overlay`：`position: fixed`、`z-index: 1000`、100% 视口、透明、`body > div > .overlay` —— **比 `body.children` 深一层**，原来的扫描看不到。

- 判据：`fixed` + 面积 ≥ 85% + 自身透明 + 有文字 → 视为设置类浮层，加 `设定值 + 15`
- 扫描改为走 `body` 下**两层**
- 另两个 100% 的 fixed 盒子（z=25、z=-1）没有文字，被文字闸挡掉

实测：

| 界面不透明度 | 设置页 | 普通组件 |
|---|---|---|
| 30% | **0.45** | 0.3 |
| 0% | **0.15** | 0 |

### 4 · 插件入口行保持透明

`wtg9ga_panelEntry` 是 `border-radius: 12px` + `border-width: 0`，本来就不满足判据，未受影响。

### 验证

- 离线契约 1420 条断言，0 失败。
- 四条变异全部被拦：恢复后代跳过、设置页丢掉 +15、只走 body 一层、给插件页根加底。

## 0.35.0

给「界面不透明度」补三条判据，把底板清空规则误伤掉的卡片、弹层、插件页和 tab 内容重新填回底色。

### 误伤范围（实测）

底板开启 + uiAlpha 30% 时，清空规则 `frame *` 打透了 15 个元素：5 个大块容器（21–74%，让路是对的）+ 10 个组件（输入框卡片、新会话按钮、三张余额卡、三个徽章、选中会话行）。另外还打透了两类界面：

| 界面 | 内容容器 | 圆角 | 边框 | 清空前 | 清空后 |
|---|---|---|---|---|---|
| 上下文 tab | `lc-card lc-cmd-card` | 10px | 0.8px | 有底 | 透明 |
| 编队 tab | `lc-card lc-pulse-events` | 10px | 0.8px | 有底 | 透明 |
| 轨迹 tab | `eciBTa_root` | 0 | 0 | 有底 | 透明 |
| `/co` 弹层 | `_4xPJAW_surface` | 16px | 0 | 透明 | 透明 |

### 三条判据

**A · 组件与卡片**（frame 内）
```
border-width > 0                                   ← 不限面积
或 (border-radius ≥ 16px 且 面积 < 30%)
且 内部没有已标记的后代
```
- 边框分支**不限面积**：`lc-card` 占到 52–57%，但它确实是张卡
- 圆角分支要限面积：外壳列也有 16px 圆角，但占 74%
- 按面积**升序**标记，子先于父；父看到内部已有标记就跳过 —— 一套嵌套只上一层色，不会叠暗

**B · 插件整页**
`frame` 内没有 `[data-composer-input]` → 给内容根加底。实测：插件页只有 `O0EOaW`/`dqzJAG`，对话页有 `GRgSLq` 输入框。

**B' · 带 view area 的 tab**
`_viewArea` 出现即非对话 tab（实测只在轨迹 tab 有），给它的直接子元素加底。

### 位置与定时器

整个表面着色块**移到了 `applyUiAlpha()` 之前**。0.33.0/0.34.0 把它放在调用者之后，`const` 还在 TDZ 时第一次调用就抛错 —— 0.34.0 因此整场零标记。现在另有独立定时器（1200ms、单例、try/catch），插件面板挂载/卸载不需要谁通知。

### 验证

- 离线契约 1417 条断言，0 失败。
- 五条变异全部被拦：边框分支被面积限制、候选反序（父先标记）、composer 判据取反、B' 用错容器、定时器消失。
- 真机（底板开启 + uiAlpha 30%）：
  - 对话页标记 24 处，含新会话按钮、三张余额卡、新版本标记、记忆徽章、输入框卡片
  - `/co` 弹层 `marked=on`、`bg=color(srgb … / 0.3)`；继续输入到 `/context` 仍保持标记（同一元素更新内容，不是重建）
  - 上下文 / 编队 / 轨迹三个 tab 的内容容器都被标记
  - 对话区、侧栏列表行（35 个，r=12 bd=0）、顶部栏全部保持透明

### 已知行为

标记是持久的，元素在切换 tab 后若变成 0×0，标记仍在（不可见所以无影响），切回即恢复。侧栏底部容器 `wtg9ga_footArea` 有边框，靠「内部已有标记」被跳过；如果它的三张余额卡没能渲染，它会自己补上底。

## 0.33.0

「界面不透明度」现在也管得住挂在 `body` 下的浮层——插件面板、悬浮小组件这类。

### 之前管不到什么

样式表只能作用于外壳 frame 及其后代：给 frame 上色、把 frame 内的后代清空让路。**任何挂载在 `body` 下的东西都在范围外**，而多数插件正是那么渲染的。

真机测量（壁纸开启、uiAlpha=30%）：

```
dshwv-root   position: fixed   z-index: 9999
             background-color: rgba(0,0,0,0)
             parent: BODY
```

这类容器的文字直接浮在壁纸上。全页扫描确认这是唯一的一类：原生界面、插件市场、WorkBuddy、记忆库、上下文洞察、`/` 命令菜单，文字背后的覆盖率都在 60% 以上。

### 做法

CSS 问不出「这个元素背后有没有东西」，所以改成运行时问。`paintLooseSurfaces()` 遍历 `body.children`，只标记同时满足以下条件的层：

- `position` 是 `fixed` 或 `absolute`
- 尺寸至少 120×60
- **自身**既无背景色也无背景图
- 里面确实有文字（≥4 字符）
- 不是插件自己的层（`id` 以 `easy-` 开头）

标记后直接写内联 `background-color: color-mix(… var(--easy-ui-a) …, transparent) !important`。关闭设置或 100% 时逐个 `removeProperty` 撤回。

### 两个实测发现

1. **不能看祖先链**。第一版要求「祖先也没有背景」，结果一个都没标上——`html` 带着浏览器的默认不透明背景，这个条件永远为假。真正决定可读性的是这一层自己画不画。
2. **class 选择器赢不了**。第一版用 `[data-easy-surface] { … !important }`，实测连 `rgb(255,0,0) !important` 都被插件的 `#id` 规则压掉。内联 `!important` 是唯一能赢的层级，所以改成内联写入。

### 验证

- 离线契约 1413 条断言，0 失败。
- 三条变异全部被拦：tick 不再扫描、不判断是否已绘制、关闭时不撤回。
- 真机：

```
uiAlpha 30%   dshwv-root  attr=on   bg=color(srgb 0.082 0.082 0.090 / 0.3)
uiAlpha 100%  dshwv-root  attr=-    bg=rgba(0, 0, 0, 0)
```

## 0.32.0

新增开关「忽略系统减动效」，让用户决定思考行的扫光和小鲸鱼摆动要不要跟着系统的「减少动态效果」走。

### 位置

设置 → 简单风格 → 个性化 → 自定义思考 → 思考文案效果增强 下方。

```
忽略系统减动效
系统开启「减少动态效果」时，思考行的扫光与小鲸鱼摆动照常播放。关掉则尊重系统设置。
```

默认**开**。

### 为什么现在才加

0.29.0–0.31.0 的修复是硬编码生效的：只要系统要求减动效，插件就把扫光和鲸鱼重新打开。这对「我装这个插件就是要看效果」是合理的默认，但**关不掉**——所以它必须成为一个可见的开关。

### 顺带删掉一个会打架的旧迁移

0.17.1 删掉「始终播放状态动画」这一行之后，加过一段迁移：每次启动把存着的 `motion: false` 改写成 `true`，理由是「没有控件能让用户改回来」。

开关回来后，这段迁移就变成了敌人：用户关掉、重启、又被改回 `true`。第一次验证时正是这样——写入 `false` 后读回来仍是 `on`。**整段删除**，并补一条断言禁止它回来。

### 双向

开关不是一个「只在打开时加规则」的东西：恢复扫光写的是内联 `!important`，所以关掉时必须**把内联声明撤掉**，否则宿主仍然被压着。

- 打开：写内联 `!important`（宿主简写来自 `hostShorthandOnce()`）
- 关掉：`removeProperty` 交还宿主
- 鲸鱼**可见性**不受开关影响——`runningWhaleAnimated` 是空壳，still 必须始终显示；只有摆动跟随开关
- 系统要求减动效且开关关闭时，摆动停（纯 CSS 媒体查询）

### 验证

- 离线契约 1410 条断言，0 失败。
- 三条变异全部被拦：关掉时不撤销内联、写入不看开关、摆动不看开关。
- 真机（CDP 模拟 `reduce: true`）：

```
开关 ON    motion=on    sweep ANIM   whale ANIM   rotate -3.33 → -4.99 → -3.52 → 0.58
开关 OFF   motion=null  sweep none   whale none   rotate none → none → none → none
```

关掉后扫光和摆动都真的停了，鲸鱼图标仍在。

## 0.31.0

小鲸鱼能看到了，但不动。查下去发现两件事：我之前一直找错了节点，而且这个宿主根本没在动鲸鱼。

### 实测事实

```
runningWhaleAnimated
  innerHTML        = (空)
  background-image = none
  mask-image       = url(dsh-app://…/a…)
  → 只有遮罩、没有背景，什么都画不出来

runningWhaleStill
  innerHTML        = <path d="M8.844 13.742C8.967 12.328 …"/>
  animation        = none（两种偏好下都是）
```

**能画出鲸鱼的是 `runningWhaleStill` 里的 SVG path**，`runningWhaleAnimated` 是个空壳。0.30.0 让空壳显示、把真鲸鱼藏了 —— 方向反了。

而且两种偏好状态下 `animation` 都是 `none`：**这个宿主没有给鲸鱼加任何动画**。之前记忆里「原生鲸鱼本来就会摆动」，在这台机器的这一版上不成立。

### 改法

- **`runningWhaleStill` 在两种偏好下都强制可见**（`display: initial`），`runningWhaleAnimated` 隐藏。这对规则原先只写在减动效媒体块里，而且写反了；现在移到媒体块外，因为「哪个变体看得见」与系统偏好无关。
- **摆动由插件提供**，作用在 still 的 `svg` 上：`@keyframes easyWhaleSway`（±5°，低支点，2s 循环）。这一次有实测依据——宿主不动它，不是重复实现。

### 验证

- 离线契约 1408 条断言，0 失败。
- 三条变异全部被拦：still 不再强制可见、摆动挂到空壳上、恢复规则去掉开关门控。
- 真机（同一实例，CDP 模拟两种偏好）：

```
reduce=false   still 19×19  anim=easyWhaleSway   rotate 4.55 → 1.68 → -2.69 → -3.71
reduce=true    still 19×19  anim=easyWhaleSway   rotate 3.12 → 2.68 → -3.71 → -4.31
```

两种状态下鲸鱼都可见、都在摆。

### 附带修正

记录里「宿主自己会摆放鲸鱼」这条结论不成立：它是 `runningWhaleStill`（静态 SVG）+ 插件 `easyWhaleSway` 的组合。所以 0.27.0 删掉摆动是删错了依据，这次的摆动是有实测支撑的。

## 0.30.0

修复 0.29.0 之后「扫光回来了、小鲸鱼却完全看不见」。

### 原因

两个问题叠在一起：

1. **0.28.0 加过一条 `runningWhaleStill { display: none }`。** 宿主在减动效下本来是「藏动画鲸鱼、显示静态鲸鱼」，这条规则又把静态鲸鱼也藏了 —— 两个都没了。
2. **0.29.0 的运行时恢复要求「动画鲸鱼被藏 **且** 静态鲸鱼显示」才动手。** 当两个都被藏时，这个条件永远不成立，于是什么都不做，图标一直是空的。

第一条是我自己加的规则，第二条是我自己的判断条件。两者单独都不致命，叠在一起就是「完全看不到鲸鱼，也无从判断有没有摆动」。

### 改法

- 删掉 `runningWhaleStill { display: none }` 那条规则，媒体查询里只保留「把动画鲸鱼显示出来」。
- 恢复条件改成只看动画鲸鱼：**它是 `none` 就把它打开、同时关掉静态那只**，不再要求静态那只当前是显示的。

用 `display` 判断是安全的：自定义图案走的是 `visibility: hidden`，不会误触发。

### 验证

- 离线契约 1407 条断言，0 失败。
- 两条新守卫：`no rule hides the static whale`（按规则块而不是按行检查，跨行规则也能拦住）、`the whale restore keys on the animated variant alone`。
- 两条变异全部被拦：把静态鲸鱼的隐藏规则加回去、把恢复条件退回「要求静态那只显示」。
- 真机（窗口移到前台，`document.hidden=false`，否则 watch tick 会整体跳过）：

```
1 正常       animated block 18×18  |  still block 18×18
2 手动双藏   animated none  0×0    |  still none  0×0
3 两个 tick  animated block 18×18  |  still none  0×0     ← 恢复
```

## 0.29.0

扫光与鲸鱼的恢复方式改成**观察式**：不再预测宿主什么时候关掉它们，而是每个 watch tick 看一眼真实的行，只把确实关掉的那部分打开。

### 为什么改

0.28.0 用「在 `prefers-reduced-motion: reduce` 媒体查询里、按 `data-easy-ignore-motion` 门控」来恢复。探针里能跑，用户的实例里不跑——同一份代码、同一台机器，探针读到 `reduce: true` 且动画正常，用户重启后仍然既无扫光也无鲸鱼。

宿主关掉这三样东西的触发条件（系统偏好、DSH 构建、行自身状态）在插件这一侧读不准，继续猜只会再来一轮。所以改为不猜。

### 做法

`ensureRowMotion()` 挂在 `startThinkWatch()` 的 tick 上（`paintThinkCopy()` 之后），每次只做检查与被动的修复：

| 观察到的状态 | 动作 |
|---|---|
| `_decoration_` 的 `display` 是 `none` | 写回 `display: block` |
| `_sweep_` 的 `animationName` 是 `none` | 写回宿主自己的动画简写 |
| `_highlight` 的 `animationName` 是 `none` | 同上 |
| `runningWhaleAnimated` 是 `none` 且 `runningWhaleStill` 不是 | 两者互换 |

- 动画值来自 `hostShorthandOnce()`，即从**宿主自己的样式表**读回来的简写（`_0KdI3W_dsh-row-shimmer-sweep 1.5s linear infinite`），首次读到即缓存。
- 写入用内联 `!important`，因为宿主的抑制本身也是 `!important`。
- **宿主本来就正常时一行都不写**——这是它与 0.28.0 的关键区别，也是零误伤的前提。
- 鲸鱼部分只交换宿主自己的两个节点，`:not([data-easy-think="on"])` 的等价保护由「只在 animated 被藏、still 显示时才动」体现，自定义图案路径不受影响。

### 验证

- 离线契约 1405 条断言，0 失败。三条守卫生效：写入必须各自带计算值判断、动画必须走宿主简写变量、tick 必须调用。
- 三条变异全部被拦：无条件写入、改写字面量动画、从 tick 里删掉调用。
- 真机（同一实例，用 CDP 模拟媒体查询，不改系统设置）：

```
reduce=false        sweep[block|…shimmer-sweep|-]        ← 宿主正常，插件不写内联
强制 reduce=true    sweep[block|none|-]                  ← 宿主抑制生效
两个 tick 之后      sweep[block|…shimmer-sweep|
                         animation: 1.5s linear 0s infinite normal none running
                         _0KdI3W_dsh-row-shimmer-sweep !important;]
transform 连采五次  -42 → 30 → 103 → 182 → 182          ← 确实在扫
```

同一实例里 `reduce=false` 的那一行内联样式为空，证明它不会在宿主正常时误写。

## 0.28.0

让「始终播放状态动画」这个既有开关覆盖思考行的扫光与小鲸鱼摆动。

### 问题

系统开着「减少动态效果」时（Windows：辅助功能 → 视觉效果 → 动画效果 关闭），宿主会自己关掉三样东西：

```css
runningWhaleAnimated  → display: none    /* 动画鲸鱼换下 */
runningWhaleStill     → display: block   /* 静态鲸鱼顶替，所以「鲸鱼不动」 */
_decoration_          → display: none    /* 扫光层整个藏掉，所以「没有扫光」 */
._sweep_, ._highlight { animation: none }
```

这是宿主的既定行为，不是插件在搞破坏。0.27.0 把插件重复实现的鲸鱼摆动删掉之后，插件在这个场景下就完全交还宿主——于是减动效一开，思考行既不动也没有扫光。

### 改法

不重做效果，**把宿主自己那套重新打开**，并且只在减动效的媒体查询里、只在「始终播放状态动画」打开时生效：

```css
@media (prefers-reduced-motion: reduce) {
  body[data-easy-ignore-motion="on"] … [class*="_decoration"] { display: block }
  body[data-easy-ignore-motion="on"] … [class*="_sweep"]      { animation: var(--easy-host-sweep-anim) }
  body[data-easy-ignore-motion="on"] … [class*="_highlight"]  { animation: var(--easy-host-highlight-anim) }
  body[data-easy-ignore-motion="on"]:not([data-easy-think="on"]) … [class*="runningWhaleAnimated"] { display: block }
  body[data-easy-ignore-motion="on"]:not([data-easy-think="on"]) … [class*="runningWhaleStill"]    { display: none }
}
```

宿主的动画名是内容哈希（`_0KdI3W_dsh-row-shimmer-sweep`），源码里写不出来，所以新增 `hostAnimationShorthand()` 在运行时**从宿主自己的样式表里读回来**，发布为 `--easy-host-sweep-anim` / `--easy-host-highlight-anim`。读取时跳过 `@media (prefers-reduced-motion: reduce)` 那一组——那里正是要撤销的 `animation: none`；同时会递归进 `@layer` / `@supports`，因为高亮规则就藏在里面。

鲸鱼部分用的是宿主自己的 `runningWhaleAnimated` 节点，不是插件画的 SVG。`:not([data-easy-think="on"])` 保证「思考图案」自定义图标那条路径不受影响。

### 与系统设置的关系

开关打开 = 用户明确要求动画继续，这与它原本对状态小圆点的语义一致（decision C.9）。关掉这个开关，宿主该静止就静止，插件不加任何规则。

### 验证

- 离线契约 1402 条断言，0 失败。
- 四条变异全部被拦：给某条规则去掉门控、把扫光换成本地字面动画、读取器不再跳过抑制规则、把样式规则当成规则组。
- 真机实测（`prefers-reduced-motion: true`，「始终播放状态动画」开）：

```
--easy-host-sweep-anim : _0KdI3W_dsh-row-shimmer-sweep 1.5s linear infinite
runningWhaleAnimated   : display=block 18×18      runningWhaleStill: display=none
_decoration_           : display=block
_sweep_                : animation=_0KdI3W_dsh-row-shimmer-sweep  play=running
_highlight_            : animation=_0KdI3W_dsh-row-shimmer-highlight  play=running
transform 连采五次     : -115 → -36 → 42 → 121 → 182    ← 确实在扫
```

截图确认：文字压在壁纸视频上仍然清晰，文案与计时器连续无错位。

## 0.27.0

把思考区两样东西交还宿主：鲸鱼动画和扫光。两处都是插件**重复实现**了宿主已有的效果，导致「插件开着」与「插件关掉」观感不同。

### 删除「鲸鱼摆动」

宿主本来就有 `runningWhaleAnimated`（自带摆动）。插件此前做了三件事，等于把它换掉了：

```css
body:not([data-easy-think="on"]) … [class*="runningWhaleStill"]   { display: initial }
body:not([data-easy-think="on"]) … [class*="runningWhaleAnimated"] { display: none }
body[data-easy-whale-sway="on"] … [class*="runningWhaleStill"]    { animation: easyWhaleSway … }
```

藏掉宿主的动画鲸鱼、显示静态 SVG、再自己加一个摆动动画。现在整块删除，宿主自己的鲸鱼回来。

连带清理：`@keyframes easyWhaleSway`、sway 规则、reduced-motion 块、`WHALE_SWAY` 规格、`whaleSway` 默认值 / 归一化 / `data-easy-whale-sway` 发布项、设置页开关、相关断言。

### 修复：自定义文案没有扫光

宿主的扫光靠 `_decoration_` 层里的一份文字副本，由遮罩裁成光带扫过。插件的自定义文案规则是：

```css
body[data-easy-think-copy="on"] … [class*="runningText"] > * { display: none }
```

`runningText > *` 同时命中 `_content_`（普通层）**和 `_decoration_`（扫光层）**——副本被隐藏，光带就没有内容可扫。这就是自定义文案下「扫光失效」的确切原因。

改为只隐藏普通层，并让扫光层画自定义文案：

```css
/* 只藏普通层 */
body[data-easy-think-copy="on"] … runningText > [class*="_content"]:not([class*="_highlight"]) { display: none }

/* 扫光层保留：隐去宿主原文，改画自定义文案 + 计时器 */
body[data-easy-think-copy="on"] … [class*="_decoration"] [class*="_text"] { visibility: hidden }
body[data-easy-think-copy="on"] … [class*="_decoration"] [class*="_text"]::before {
  content: var(--easy-copy) var(--easy-clock);
  visibility: visible;
}
```

宿主自己的遮罩、自己 1.5s 的 sweep/highlight 动画、自己的配色照常工作——插件只提供文字，不重做效果。

### 验证

- 离线契约 1399 条断言，0 失败。
- 四条变异全部被拦：规则退回 `> *`、扫光层不画自定义文案、扫光层文案仍不可见、宿主鲸鱼被重新隐藏。
- 真机实测（`prefers-reduced-motion: false`，自定义文案「岁月迢迢，便携思维长剑破题」）：
  - `runningWhaleAnimated` `display=block` `18×18`，插件静态 SVG `display=none` —— 鲸鱼回到宿主。
  - `_decoration_` `display=block` `310×26`、`_sweep_` `mask=yes` `animation=…shimmer-sweep 1.5s`、`animation-play-state=running`；连采五次 transform 依次为 −289 → −176 → −100 → +25 → +125，确实在扫。
  - 扫光层 `_text_::before` 内容为「岁月迢迢，便携思维长剑破题，用时 1秒 ⋯」，`visibility=visible`、`font-size=16px`，与普通层一致；渲染截图确认文案与计时器连续、无错位。

## 0.26.0

三处修复：新建轮播列表立即播放、删除「扫光」、让「思考文案效果增强 → 关闭」真正回到原生。三项互相独立，可按小节单独回退。

### 壁纸 · 轮播

- 新建轮播列表后**立即播放该列表的第一张**。此前 `editRotations` 只把新列表记为「当前列表」，壁纸配置（`easy-wallpaper`）仍指向旧列表和旧画面，所以按下「保存」后屏幕要等到下一次轮播才变——最长要等一个轮播间隔。现在同一次点击会一并改写壁纸配置：切换列表、打开壁纸开关、跳到该列表的第一项。
- 第一项用 `resolveRotation()` 解析，与运行时的 `configOf()` 同源，因此「第一张」就是运行时真正会播的那一张。
- 列表为空时不改当前画面（新建时列表不允许为空，这条是兜底）。

### 个性化 · 思考文案效果增强

- **删除「扫光」整项**：带宽（宽/中/窄）、扫光颜色（淡金/金/浅青）、周期滑块全部移除，连同 `COPY_FX_BANDS` / `COPY_FX_COLORS` / `COPY_FX_SPEED_*` 三张表、对应 CSS 与 `data-easy-copy-band` / `data-easy-copy-color` / `--easy-copy-fx-duration` 三个发布项。
- 保留三种字形方案：关闭 / 提亮 / 提亮加粗 / 提亮描边。它们改的是颜色、字重、描边——宿主自己做不了的部分。
- 已存的 `copyFxBand` / `copyFxSpeed` / `copyFxColor` 不再被读取，会在下次写入记录时自然消失，不影响行为。

### 修复：选择「关闭」后文案仍未回到原生

根因是**一组没有门控的几何规则**（原 `body:not([data-easy-think="on"]) … runningContent` 与两条裸 `[data-chat-running] …`）。它们本是为「自定义长文案不要把行撑宽」而存在，却也作用在宿主自己的文案上。

实测（插件开启、所有开关关闭 vs 移除插件样式表）：

| 属性 | 原生 | 修复前 | 修复后 |
|---|---|---|---|
| `white-space` | `normal` | `nowrap` | `normal` ✓ |
| `overflow` | `visible` | `hidden` | `visible` ✓ |
| `text-overflow` | `clip` | `ellipsis` | `clip` ✓ |
| `runningContent` `max-height` | `none` | `32px` | `none` ✓ |
| `runningContent` `overflow` | `visible` | `hidden` | `visible` ✓ |

颜色、字重、字号、行高、字间距、描边、阴影本来就一致——这五项是全部差异。

改法：整组规则收进 `body[data-easy-think-copy="on"]`。只有配置了自定义文案时才需要它们；用的是宿主自己的文案时完全交还宿主。

### 验证

- 离线契约 1405 条断言，0 失败。
- 三条新增/改写的断言各做反向变异，六条变异全部被拦（含一条「只查导出、不查源码」的漏洞，已补）。
- 真机实测：插件开启且全部开关关闭时，运行态文案的五项几何属性与移除插件样式表后**逐项相等**；`body` 上无 `data-easy-copy-band` / `data-easy-copy-color`，样式表内无对应选择器。

## 0.25.0

六项设置调整：两处透明度默认值归零、删掉一项难以理解的滑杆、新增两个布局滑杆，并把「留白高度」的范围放开。每项改动互相独立，可按小节单独回退。

### 全局布局

- 新增「对话高度」（0–1000px，每 10px 一档，默认 0）：对话文本区与输入框之间的留白。它与「消息自动贴底」同时生效——贴底会把输入框上方正好留出这段距离；空白会话的居中布局不受影响。行位于「留白高度」之上。
- 新增「界面不透明度」（0–100%，5% 一档，默认 30%）：界面外框底色的不透明比例，也就是界面之下有多少东西透出来。放在「留白高度」之下。0% 时外框完全透明，壁纸或风格包底板原样透出；100% 时界面不透明并挡住壁纸，等同于关掉这一项。
- 修复「界面不透明度」滑杆在壁纸开启或使用风格包底板时拖动无变化：壁纸样式表的让路规则改为只在低于 100% 时生效且不再清掉外框着色与标题栏带；底板层移到界面之下，无壁纸时只要底板存在，界面内部表面也会按界面不透明度让路；100% 时原生不透明界面完整挡住壁纸与底板。
- 「留白高度」范围由 0–240px（4px 一档）放开到 0–1000px（10px 一档）。语义不变，仍是贴底时最新消息与底边之间的空白。

### 壁纸

- 「壁纸外观 → 暗化」默认值由 30% 改为 0%：新装用户的壁纸不再默认蒙一层黑色遮罩。已有设置里保存过的数值不受影响。

### 风格包

- 清宵「底纹不透明度」与赛博朋克「底板不透明度」默认值由 30% 改为 0%：默认不画底纹/底板，壁纸和原生背景原样可见；拖到 100% 仍是原来的不透明效果。

### 个性化

- 删除「浮层卡片可见度」滑杆及其五档节点。它作用于本插件自己的浮层卡片，与界面整体透明度没有关系，语义长期被误解；需要调整界面通透程度时请用「全局布局 → 界面不透明度」。

### 测试

- 新增 `scripts/probe-ui-layout.mjs`：在无头浏览器里搭出宿主真实的 frame 与输入座结构，实测外框着色比例、对话高度边距、留白高度变量与 100% 时的门开关。
- 新增 `scripts/mutate-0250.mjs`（11 条变异）：逐条回退本版六个决定，确认断言能拦下。变异脚本新增锚点歧义检测，锚点命中多处时直接判死，不再静默改错位置。
- 新增 `scripts/probe-ui-cascade.mjs`（真实 Edge 无头里依次加载宿主布局规则、中心样式表与壁纸样式表）：实测 0/30/100 下外框、标题栏带与内部表面的计算透明度，以及底板层的 `z-index` 与让路规则；修复前快照上 9 项失败，修复后全绿。
- 新增 `scripts/mutate-0251.mjs`（8 条变异）：逐条回退界面不透明度修复的每一处（外框回清除列表、`::before` 被清、兜底回 100%、门丢失、底板回 `z-index: 0`、让路规则丢门/丢豁免/清外框），确认断言能拦下。
- 断言总数 1401 → 1407。

## 0.24.2

壁纸视频在关闭自动轮播后播完一遍就停住的问题，以及设置页与对话界面的持续卡顿。

本版三项性能修复彼此独立，可按小节单独回退。

### 壁纸

- 视频是否循环不再只看推进方式，还看自动轮播开关：选过「播完就换」又把自动轮播关掉时，画面没有下一张可换，此前会在播完一遍后停在最后一帧，看起来像卡住或自动暂停。现在这种组合会一直循环播放。
- 切换自动轮播开关会立即作用到正在播放的视频，无需重新选择壁纸。
- 兜底：视频确实播完而没有任何后继画面时，从头重播，而不是把最后一帧留在屏幕上。
- 「轮播已关闭」的摘要在这一步显示「单张循环」而不是「播完就换」，与画面实际行为一致。

### 对话界面（A：流式输出热路径）

- 宿主每次输出一个字都会触发一次全文档观察回调，此前每一帧都要重新查找运行中的那一行、重读三份存储并把整段文案重绘一遍。现在一个绘制帧内只查找一次行与文案节点，并对缓存节点做存活与标记校验，宿主换行后立即失效。
- 读取思考图案、思考文案与个性化记录改为带失效的缓存：写入、删除、其他窗口改动与窗口重新获得焦点时自动失效，跨窗口同步行为不变。
- 重绘前先比较绘制签名（节点、文本、文案序号、缓存版本、图案版本、门标记与切分位置），签名未变则整帧跳过；宿主重建标签但文本相同的情况也能识别，不会漏出原生文案。

### 设置页（B：周期采样）

- 思考诊断不再每 10 秒读取一次计算样式与布局盒：删除了每次采样里的 `getComputedStyle` 与 `getBoundingClientRect`，只保留运行行出现时的一次采样与手动触发。
- 观察循环由 500ms 改为 1000ms，页面隐藏时直接跳过；删除了计数器式的周期快照。

### 设置页（C：拖动滑杆）

- 拖动滑杆不再每个 `input` 事件写一次存储并重渲染整页。拖动期间值先进入内存草稿，按帧合并后只写一次样式与读数；松手、键盘结束、窗口失焦、切换标签页或离开分页时提交一次。
- 提交后的重渲染由配置订阅驱动，去掉了每次事件额外的状态自增。开关、下拉与数字输入仍为立即写入。

### 测试

- 新增读缓存、帧内节点记忆、绘制签名、草稿提交与周期采样移除的断言，并把三条 0.24.2 修复的运行时行为直接驱动一遍。
- 新增变异测试 `scripts/mutate-0243.mjs`，逐条破坏上述修复并确认套件能拦下。
- 新增对应静态断言与探针用例。

### 风格包重载（P1 底板归属 / P2 挂载代际 / P3 泄漏收口）

- 切换到另一个风格包、或让同一个风格包重新加载时，上一块全屏底板有可能不被回收，每重载一次就多留一层。这些层都是铺满窗口的深色渐变，叠得越多界面越暗；它们还各自带着观察器与定时器，所以界面也会越用越卡。
- 底板层改为带归属的单实例：后创建的包句柄拿到的是同一个节点，旧句柄既不再往上绘制，也不会把别人正在用的层删掉。
- 卸载统一清空所有底板层，不论它们是被谁创建的。
- 安装流程加入代际号：一次安装如果在等待风格包加载的途中被新的安装顶替，就自行退出；已经执行过的挂载、事件与定时器会一并撤销。
- 激活时对结构性节点（底板、赛博朋克 HUD 与胶囊、动态壁纸层）与风格包样式做一次去重，同一个 id 只保留第一个。
- 赛博朋克 HUD 改为复用按 id 找到的既有节点，不再叠加。
- 风格包句柄销毁时清空广播监听表，被拆掉的包不会再收到消息。
- 新增浏览器级探针 `scripts/probe-remount.mjs`：在真实 Edge 无头环境里驱动「迟到的安装」与「两次重叠的重新加载」，断言页面上始终只有一层底板，收尾后一层不剩。

## 0.24.1

设置界面的可用性与无障碍修正。

- 页签条成为标准的 WAI-ARIA tabs：每个页签有独立 id，面板用 `aria-labelledby` 指回自己的页签；Tab 只落在当前页签上，左右方向键、Home、End 可切换并移动焦点。
- 键盘焦点重新可见：所有可聚焦控件补上 `:focus-visible` 焦点环，鼠标点击不残留边框。
- 搜索时页签条不再看似可点：整条标记 `aria-disabled` 并停用指针事件，搜索态下页签不进入 Tab 顺序。
- 设置页页脚改为面向用户的说明，不再暴露 localStorage 键名等实现细节。
- 副标题与「全部重置」的确认文案由「四个分页签」更正为「五个分页签」，与实际页签数量一致。
- 风格包加载失败时卡片与面板只显示固定提示，原始错误改写入控制台，不再拼进界面。
- 移除已无用的占位页签圆点样式与 `pending` 分支。
- 名称排序不再硬编码 `zh` 区域，改用宿主默认区域。
- 全量界面文案迁移到宿主 locale 服务仍列为后续版本项；本版先修正可见文案本身。

## 0.24.0

首个公开发布版本，面向 GitHub 与 DSH 插件市场整理。

- 新增 `engines.dsh` 兼容性声明与完整发布元数据；`assets/icon.png` 作为插件市场图标。
- 赛博朋克风格包的 MiSans 字体改为默认关闭，开启后才从 jsDelivr 加载，关闭即移除。
- 设置页页脚与思考诊断中的插件版本改由宿主从 `package.json` 读取，不再硬编码。
- 加固动态壁纸 Web 工程路由：解析真实路径并在允许目录内校验，阻止符号链接越界；媒体与缩略图响应补充 `nosniff` 与同源资源策略响应头。
- 重写公开 README 与本地化说明；开发契约迁移到 DEVELOPMENT.md。
- 扩展自动化测试：发布元数据、字体开关行为、系统插件版本、壁纸路由边界与响应头、自启快捷方式清理变异测试。
- 保持包名 `dsh-easy-style`、插件 id `ui-easy-style`、存储键与状态文件格式不变。

## 0.23.0

- 开机自启动开关改为扫描启动文件夹中属于 DSH 的 `.lnk`，关闭时真正删除并复核；新增「清理启动项」与启动时自愈；创建快捷方式后校验目标路径。

## 0.22.0

- 浮层卡片可见度滑杆与五档节点，壁纸下卡片保持可读。

## 0.21.0

- 调整扫光颜色，提高可辨识度。

## 0.20.0 – 0.17.0

- 扫光带宽与周期可调；效果增强改为字形方案并与可读性增强叠加。

## 0.16.0 – 0.15.0

- 拆分为宿主与风格包两半；修复思考图案、贴底、留白、长文案截断与闪回等显示问题，加入状态诊断与快照工具。

## 0.14.0 及更早

- 建立清宵风格包、主题中心、分栏缩放、动态壁纸与个性化功能；详细历史保留在 Git 提交记录中。
