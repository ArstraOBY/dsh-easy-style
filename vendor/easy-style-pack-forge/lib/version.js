// The framework's own identity.
//
// The plugin has a version; the framework that generates packs for it did not,
// for a dozen rounds of changes. That is how a release like "the gate now rejects
// every plugin version bump" can ship without anyone noticing what moved — there
// was nothing to compare against.
//
// ── what counts as which bump ──────────────────────────────────────────
//
// The judgement is mechanical, not a feeling. For each change, ask the two
// questions below; the first "yes" decides the level.
//
//   MAJOR  does an existing spec or the installed plugin have to change to keep
//          working? Concretely, any of:
//            · a spec field is renamed, removed, or its meaning narrows
//            · a spec must gain a new required field
//            · the confirmation block's version changes (CONFIRMATION_VERSION)
//            · a stored fingerprint stops matching for a reason other than the
//              plugin's slot set changing
//          → an old spec may need migration, so the major number moves.
//
//   MINOR  does anything new appear without breaking the old? Concretely, any of:
//            · a new design axis value, or a new `extras` treatment
//            · a new CLI flag or tool
//            · a new check that can fail where it previously passed for a
//              legitimate reason (a stricter gate)
//            · a new output field
//          → existing specs keep working, so the minor number moves.
//
//   PATCH  none of the above: a wrong comparison, a crash on a partial input, a
//          message that omits information, a doc fix.
//          → behaviour that was always intended, now actually delivered.
//
// The one case that is deliberately PATCH and looks like MINOR: relaxing a check
// that was over-strict (e.g. the version-in-fingerprint bug). It does not add
// capability; it removes a false positive. Bumping MINOR there would imply the
// framework got more capable, which it did not.
export const FORGE_VERSION = "1.36.0";

// What changed, newest first. Kept short: one line per user-visible change, with
// the reason it mattered. The full reasoning lives in the code comments.
export const FORGE_HISTORY = [
	{
		version: "1.36.0",
		date: "2026-12-24",
		changes: [
			"蕾米埃尔 motif=wings 升级为优化版：写实羽翼轮廓 + 四层亮度分离（暗部/主羽/亮面/高光），每片羽毛独立轮廓并叠色；同步在框架与卡片设计规范中固化细节、层次、质感要求"
		]
	},
	{
		version: "1.35.0",
		date: "2026-12-24",
		changes: [
			"蕾米埃尔 motif=wings 重绘为柔和展开的写实羽翼轮廓（AI 绘制的翅形矢量化，36×58 单侧，翼形 34×40 居中），左右严格镜像，替换 30×58 硬朗羽片版本"
		]
	},
	{
		version: "1.34.0",
		date: "2026-12-24",
		changes: [
			"蕾米埃尔卡片 motif=wings 重绘为 30×58 展翼：6 根外展主羽 + 3 根叠层覆羽 + 翼膜，替代 18×58 的窄小羽片"
		]
	},
	{
		version: "1.33.0",
		date: "2026-12-24",
		changes: [
			"风格包卡片中文名称新增字符数自适应排版：以四字名称 14px 基准锁定 1/2/3 字同字号，2 字字距 0.18em、3 字字距 0.12em 并做居中补偿；card-preview 同步 data-name-len 与样式"
		]
	},
	{
		version: "1.32.1",
		date: "2026-12-24",
		changes: [
			"holosweep 降强度优化（柔光轻扫）：扫描带收窄至 16%、峰值亮度约减半、去除重外发光与 screen 混合，Logo 仅轻微提亮"
		]
	},
	{
		version: "1.32.0",
		date: "2026-12-23",
		changes: [
			"新增 logoMotion=holosweep（全息扫频：青紫全息扫描线自左向右扫过 Logo，扫过时提亮、扫过后留紫青余辉）；同步 spec 取值表、生成器、describeSlot 与设计轴文档"
		]
	},
	{
		version: "1.31.1",
		date: "2026-12-23",
		changes: [
			"曳尔沐 signal motif 改为极简四格信号格（整体上移 6px，最后一格高亮）；signalSvg 更新"
		]
	},
	{
		version: "1.31.0",
		date: "2026-12-23",
		changes: [
			"新增 logoMotion=focus（全息对焦：青紫错位与扫描闪动后归位并亮起清晰光晕）；同步 spec 取值表、生成器、describeSlot 与设计轴文档"
		]
	},
	{
		version: "1.30.1",
		date: "2026-12-23",
		changes: [
			"spin=signal 进一步隐藏宿主 loader 的全部子元素（含 spinnerTrack 整圆、spinnerRotor/spinnerClip），修复信号格背景残留小圆圈"
		]
	},
	{
		version: "1.30.0",
		date: "2026-12-23",
		changes: [
			"spin=signal（信号锁定）隐藏宿主 pending 圆环：隐藏 spinnerMotion / spinnerArc / svg 并移除 spinner 自身背景与边框，仅保留逐格亮起的信号格"
		]
	},
	{
		version: "1.29.0",
		date: "2026-12-23",
		changes: [
			"新增 logoMotion=foxfire/channel/blade/ignite（狐火吐息、信道共振、刀光残影、炉心点火）与 spin=petal/signal/eye/charge（灵火双瓣、信号格、赤瞳、充能环）；同步 spec 取值表、生成器、describeSlot 与设计轴文档"
		]
	},
	{
		version: "1.28.0",
		date: "2026-12-23",
		changes: [
			"新增 topEdge=warp（跃迁星轨：明亮星轨带星尾快速掠过顶部）与 spin=orbit（星环跃迁：带尾迹的旋转星环）；同步 spec 取值表、生成器、describeSlot 与设计轴文档"
		]
	},
	{
		version: "1.27.0",
		date: "2026-12-23",
		changes: [
			"新增 logoMotion=heartbeat（聚光心跳：Logo 双拍明暗心跳）与 spin=strobe（灯球频闪：生成态灯球按舞台节拍双闪）；同步 spec 取值表、生成器与 describeSlot 文案"
		]
	},
	{
		version: "1.26.0",
		date: "2026-12-23",
		changes: [
			"自定义修改已有风格包时，每个功能项/设计轴弹窗在「都不满意」上方新增「保留原有：<该包该项原有效果简述>」选项；新增 original 决策类型与 interview --original 支持；自由创作模式下同样允许 original（仍禁用 keep）"
		]
	},
	{
		version: "1.25.0",
		date: "2026-12-23",
		changes: [
			"新增自由创作（无参考）模式：confirmation.references 为空且 freeCreation: true 时，slotTable 改读插件实时槽位结构与 SLOT_NAMES 语义表（不再绑定参考包）；自由创作禁用 keep；interview/quick 支持 --reference none；quick 差异自查改为与所有现有风格包最小差异 ≥6 轴，保留 motif/符号/主色独占检查；forge 输出适配自由创作"
		]
	},
	{
		version: "1.24.0",
		date: "2026-12-23",
		changes: [
			"停止维护独立 Skill 包：同步目标只保留 easy-style 插件内置 vendor/easy-style-pack-forge；Skill 文档直接维护在插件 skills/easy-style-pack-forge 并随插件 GitHub 仓库（ArstraOBY/dsh-easy-style）提交；移除插件独立副本的镜像同步"
		]
	},
	{
		version: "1.23.0",
		date: "2026-12-23",
		changes: [
			"框架同步升级支持 easy-style 插件：syncVendor 默认同时更新独立 Skill 包与插件内 vendor/easy-style-pack-forge；syncSkillDocs 把 SKILL.md 与 references 镜像到插件 skills/easy-style-pack-forge；selfcheck 校验插件内框架快照版本/文件数与 Skill 文档存在"
		]
	},
	{
		version: "1.22.0",
		date: "2026-12-23",
		changes: [
			"框架内嵌 material-collector 素材收集 Skill 同步副本（integrations/material-collector），注入框架调用模式：不收集视频、不询问视频、只收集图片与文案素材",
			"新增 tools/sync-material-skill.mjs 从源 Skill 同步并更新 VENDOR.json；selfcheck 比对内嵌版本与源版本；vendor-manifest 将 integrations 纳入框架快照"
		]
	},
	{
		version: "1.21.0",
		date: "2026-12-23",
		changes: [
			"卡片长宽比锁定 2.41:1（140:58）：hub 基础卡片改为 aspect-ratio + 容器查询单位 cqw 等比缩放名/英文/装饰，全局缩放与面板宽度变化时比例与视觉一致；card-preview 同步新排版并覆盖所有已安装及未安装风格包；蕾米埃尔卡片以插件现有版本为准与框架对齐"
		]
	},
	{
		version: "1.20.0",
		date: "2026-12-23",
		changes: [
			"新增功能项生成原则：槽位功能优先；可读性红线（不得生成严重干扰可读性的效果，对话区不叠加过多遮挡特效）；其余功能项突出目标风格个性、动态+显眼（特殊声明除外）",
			"新增 tools/card-preview.mjs 生成风格包卡片预览（HTML+PNG）；快速制作模式产出完成后不再生成逐项功能预览 HTML，改为只出卡片预览；更新 FRAMEWORK.md / SKILL.md / 确认门禁.md"
		]
	},
	{
		version: "1.19.0",
		date: "2026-12-23",
		changes: [
			"新增快速制作模式（fast mode）：开始制作时问一次是否开启；开启后自动选推荐项、tools/quick.mjs 自动记录槽位并自查（目标风格关联 / 个性化程度 / 用户创作习惯）通过后自动批准，forge 自动制作；新增 tools/gallery.mjs 生成逐项 HTML 预览，是否安装插件由用户手动确认",
			"FRAMEWORK.md、SKILL.md、确认门禁.md 写入快速制作模式流程"
		]
	},
	{
		version: "1.18.3",
		date: "2026-12-23",
		changes: [
			"新增硬规则：每个风格包修改或优化后必须同步更新说明文案（lib/describe.js 与 spec.labels），再 forge；写入 FRAMEWORK.md、SKILL.md、确认门禁.md",
			"describe.js 补齐新设计取值的说明分支（kaiti/thread/slash/quake/blade/sheen/micro/array/unsheathe/sharp/ring/spine/moon/cloud 等）",
			"logo() 的 Logo 本体颜色由 V.highlight 改为 V.primary（个性主色）"
		]
	},
	{
		version: "1.18.2",
		date: "2026-12-22",
		changes: [
			"修复 spin=array 剑阵偏移：::after 已用 left/top 50% + 负 margin 居中，keyframes 里不再叠加 translate(-50%,-50%)，只做 rotate(360deg)，剑阵固定在 spin 中心原地旋转"
		]
	},
	{
		version: "1.18.1",
		date: "2026-12-22",
		changes: [
			"修复进度条流动 keyframes 放在 spin 分支内的老问题：@keyframes F.bar 移出 spin 判断，diamond/sunrise/array 等非旋转 spin 也会输出（否则进度条 animation 引用未定义 keyframes）",
			"capability-baseline 移除清宵旧的 hover:single「悬停纵向扫光」（已改 hover=slash）"
		]
	},
	{
		version: "1.18.0",
		date: "2026-12-22",
		changes: [
			"为清宵重设新增设计轴取值：topEdge=thread、hover=slash、buttonMotion=blade、logoMotion=sheen、edges=micro、type=kaiti、spin=array、tempo=blade、rowMark=unsheathe、light=sharp、reveal=quake、focusFx=ring、blockMark=spine、surface=moon、extras=cloud，并配生成器分支与楷体默认字体栈"
		]
	},
	{
		version: "1.17.3",
		date: "2026-12-22",
		changes: [
			"修复 focusFx=trail 在 DSH 新版内容可编辑输入框上不可见的问题：编辑器被 .scroll{overflow-y:auto} 裁剪，box-shadow 外层光晕消失；同一呼吸光晕改挂到 [data-composer-seat] [class*='_card']:has([contenteditable]:focus-visible) 的可见卡片上"
		]
	},
	{
		version: "1.17.2",
		date: "2026-12-22",
		changes: [
			"按用户反馈重做 focusFx=trail：删掉旋转 conic-gradient 亮弧（@property/::after），改为 1px 金细环 + 外晕在 金→象牙白→青 之间 2.4s 缓呼吸",
			"describe.js 的 focusRing/trail 文案同步"
		]
	},
	{
		version: "1.17.1",
		date: "2026-12-22",
		changes: [
			"修正 focusFx=trail：改为 @property 角度动画驱动 conic-gradient，亮弧沿边框走、不再旋转整个框体（矩形焦点框不再抖动）",
			"修正 hover=loop：扫描线改用行的 background-image 动画并只作用于未选中行，不再占用 ::before（sessionTint 四色竖线恢复）",
			"新增可选 spec.displayWeight（100-900）：fonts 开关写入 font-weight 到 h1-h4/button/logoRow；wanzhou 用思源黑体 600"
		]
	},
	{
		version: "1.17.0",
		date: "2026-12-22",
		changes: [
			"设计轴新增取值：edges=horizon、spin=sunrise、tempo=dawn、rowMark=rise、light=rim、reveal=blush、focusFx=trail、blockMark=diagonal、surface=twilight、extras=skylight，均带生成器实现与 describe 文案",
			"motif 新增 tristar（三曜）；MOTIFS、motifs.js、motif-contract.js 同步",
			"新包 挽昼（wanzhou）为第一使用者"
		]
	},
	{
		version: "1.16.7",
		date: "2026-12-22",
		changes: [
			"推荐标记的方式改为：在推荐选项的 label 末尾加醒目的蓝色「🔵推荐」（字号同选项说明），不再在题干里写「推荐：X」"
		]
	},
	{
		version: "1.16.6",
		date: "2026-12-22",
		changes: [
			"弹窗交互协议：每个问题的前三个预设里必须按目标风格标明最推荐的一项（题干写「推荐：X」）"
		]
	},
	{
		version: "1.16.5",
		date: "2026-12-22",
		changes: [
			"弹窗选项顺序：设计轴/效果类题 选项1、2 为框架内没有的全新效果（2 参照 1 的方向），选项3 为框架已有最匹配目标风格的一条，选项4 固定「D 都不满意」",
			"选项标签不加括号注释；选项说明不再复述题干已写的位置；选了「D 都不满意」后续默认按目标风格再出新方案"
		]
	},
	{
		version: "1.16.4",
		date: "2026-12-22",
		changes: [
			"弹窗交互协议：D 选项固定文案显示为「D 都不满意（新出几个更匹配目标风格的新方案给你选）」",
			"新增一条：每个问题必须简要说明该槽位/轴在界面上大概的位置、出现时机与效果；协议条数六条→七条"
		]
	},
	{
		version: "1.16.3",
		date: "2026-12-22",
		changes: [
			"弹窗交互协议：设计方案轴/槽位的选项构成固定为 A、B（取自框架已有取值、优先匹配目标风格的两条不同路线）+ C（框架内没有的全新效果，兼顾目标风格）+ D（固定：都不满意 新出几个更匹配目标风格的新效果给你选）",
			"FRAMEWORK.md / SKILL.md / references/确认门禁.md 三处同步"
		]
	},
	{
		version: "1.16.2",
		date: "2026-12-22",
		changes: [
			"弹窗交互协议：第 4 个选项固定文案改为「D 都不满意 新出几个更匹配目标风格的新效果给你选」（原「D 自定义：都先不选，你另有想法」）",
			"FRAMEWORK.md、Skill 的 SKILL.md 与 references/确认门禁.md 三处同步"
		]
	},
	{
		version: "1.16.1",
		date: "2026-12-22",
		changes: [
			"撤回 1.16.0 的 copy.tabPulse：标签页标题保持静态，不再做任何定时换字（该字段未被任何已发布 spec 使用，按 PATCH 处理）",
			"保留 1.16.0 的方案 1 部分：Blink 关键帧只在 spin=steps 时生成、fcBlink/rmBlink 死关键帧已清、乱码回归契约仍生效"
		]
	},
	{
		version: "1.16.0",
		date: "2026-12-22",
		changes: [
			"标签页新增非乱码轻动效 copy.tabPulse（默认 false）：每 10 秒把分隔点「·」加粗为「•」1.2 秒，不清洗任何字符；四个不含乱码的包已开启，赛博朋克保持其 tabScramble",
			"Blink 关键帧只在 spin=steps 时输出：冰之女皇 fcBlink、蕾米埃尔 rmBlink 两条从未被引用的死关键帧随生成器修正消失",
			"forge 契约新增一条：未声明 copy.tabScramble 的包不得在 document.title 上做字符替换（把「乱码从赛博传到所有包」固化为回归防线）"
		]
	},
	{
		version: "1.15.0",
		date: "2026-12-22",
		changes: [
			"标签页标题乱码（定时替换一个字符）改为可选：新增 spec.copy.tabScramble，默认 false——生成的包不再带任何乱码效果；赛博朋克 spec 显式 tabScramble: true 保留其终端故障感",
			"生成器不再无条件输出 GLITCH_CHARS / GLYPH_DELAY / GLYPH_HEAD 与 titleTimer，只有 tabScramble 为真时才生成",
			"默认标题再调整：清宵 ◆ 清宵 · 尘外客、冰之女皇 ❄ 冰之女皇 · 至冬、蕾米埃尔 ❖ 蕾米埃尔 · 虚狩、真红 ✦ 真红 · 桀骜斗志"
		]
	},
	{
		version: "1.14.3",
		date: "2026-12-22",
		changes: [
			"标签页标题默认格式改为「[个性符号] 中文名 · DSH」：清宵 ◆ 清宵 · DSH、冰之女皇 ❄ 冰之女皇 · DSH、蕾米埃尔 ❖ 蕾米埃尔 · DSH、真红 ✦ 真红 · DSH；赛博朋克保持 DSH // NC-TERMINAL",
			"蕾米埃尔默认生成中标签文字 生成中 // → 片羽新生 （末尾保留一个空格）；真红 龙炎中 // → 威慑凝视 （末尾保留一个空格）",
			"spec 的 tabBase 统一改用 {{identity.glyphs.main}} 前缀，符号跟随 identity 而不是手写；插件 check.mjs 的逐包前缀期望同步"
		]
	},
	{
		version: "1.14.2",
		date: "2026-12-22",
		changes: [
			"emptyLine 排版统一：字号 11px→13px、字重 400→500、字距统一 0.34em（衬线包不再单独用 0.34em、其余不再用 0.30em）",
			"五个已装包的 emptyLine 规则同步改为 500 13px / 0.34em，字体族仍是各包自己的（清宵宋体栈，其余等宽栈）"
		]
	},
	{
		version: "1.14.1",
		date: "2026-12-22",
		changes: [
			"亮度目标下调：代码文字由 L=0.80 降到 L=0.50，空状态文案由 L=0.40 降到 L=0.25（色相与饱和度不变，只改明度）",
			"五个已装包同步改 token 取值：qingxiao #71cdac/#1397a8、cyberpunk #cbbf02/#0098a1、frostcrown #75c4f6/#1e92c8、remielle #0cd0d5/#e95284、zhenhong #c9b2eb/#e75770"
		]
	},
	{
		version: "1.14.0",
		date: "2026-12-22",
		changes: [
			"代码文字与空状态文案改为固定相对亮度：codeBlock 的 code / 行内 code 为 WCAG L=0.80，emptyLine 为 L=0.40（不透明实色，实际显示即 0.40）；色相与饱和度沿用各包原配色",
			"palette.js 新增 withLuminance(hex, target)：保持 HSL 色相与饱和度，只调明度使其相对亮度落在目标值",
			"生成包在调色板里声明 --easy-code-ink 与 --easy-empty-ink，codeBlock 与 emptyLine 引用这两个 token，不再用角色色 var(--easy-tertiary) 或 rgba(primary,0.55)",
			"spin: diamond 的生成中 HUD 标签补 text-shadow: 0 0 8px（与 steps 同款发光，但保持脉动菱形不闪烁）"
		]
	},
	{
		version: "1.13.1",
		date: "2026-12-22",
		changes: [
			"生成包新增可编辑字段 tabTitleWorking（生成中标签文字），默认值取该包 spec.copy.tabWorking，与 tabTitleText 一起归入 motion 组",
			"生成包的标题运行时改为读取 api.value(\"tabTitleWorking\")，保留末尾空格；移除了硬编码 TITLE_WORKING，思考中的前缀可即时自定义",
			"spec.copy.tabWorking 增加 48 字符上限校验；from-image 生成的副本加入 tabWorking 占位文案，文档要求每包单独填写 tabBase 与 tabWorking",
			"validate/forge 新增两条结构契约：两个标题文本框同时存在且默认值来自本包 copy；运行时读取 tabTitleWorking 而不是常量",
			"spec/remielle 补上显式 tabWorking；FRAMEWORK 1.11.1 的 HoverCard 材质契约一并保留在 vendor 快照"
		]
	},
	{
		version: "1.13.0",
		date: "2026-12-21",
		changes: [
			"interview 新增 --prev：撤销最近一条槽位决定，让该槽位回到未决以便「上一项」重选",
			"FRAMEWORK.md 与 Skill 的确认门禁新增「弹窗交互协议」六条：一问一弹、中文名在前、三预设 + D 自定义、整体方案不给自定义、非首项必有「上一项」、选中 + 提交才前进"
		]
	},
	{
		version: "1.12.0",
		date: "2026-12-21",
		changes: [
			"motif 新增 fang（龙牙）：左右各三颗三角牙，18/28 宽 box，用于真红",
			"spin 新增 diamond：工作态不再旋转，改为一枚呼吸的菱形（脉动菱形 HUD）",
			"reveal 新增 pupil：悬停时行左缘 3px 竖缝张开→停顿→收窄→定格（竖瞳）",
			"extras 新增 glance：进度条横瞳扫光（一次性从左到右掠过）+ 输入框聚焦扫描线",
			"capabilities 新增 进度条横瞳 / 悬停竖瞳 / 脉动菱形 三个形状匹配",
			"真红 spec：curtain + chamfer + display + outline + cap + slant + fast，surfaceGlow 0.10，glow 主红 #e02040 / 紫红 #d02060 / 紫 #8f5fd4 / 金 #c5a35f"
		]
	},
	{
		version: "1.11.1",
		date: "2026-12-21",
		changes: [
			"同步 hub 的 HoverCard 材质契约：Session/Workspace 行悬浮说明卡片由 hub 统一使用 --easy-surface-base + --easy-surface-menu-plate，固定 100% 不透明；生成包继续只负责暴露三个 surface 变量，无需逐包 HoverCard 规则",
			"validate/accept/forge 新增两条结构断言：--easy-surface-base 必须是不透明 #rrggbb，--easy-surface-menu-plate 必须同时含 radial-gradient 与 linear-gradient",
			"selfcheck 同步新增两条生成结果断言（当前 68 项），vendor 快照同步"
		]
	},
	{
		version: "1.11.0",
		date: "2026-12-21",
		changes: [
			"motif 新增 xiangyun（祥云）/ snowflake（六角雪花）/ wings（双翼）；chevron 改为真正的双箭头相向 SVG",
			"motif 接口新增三种画法：stretch（拉伸）/ anchored（贴单边）/ paired（两侧各一层）。返回类型不变，data-URI 仍是字符串，card.js 无需分支",
			"定尺图层必须给 SVG 根节点写 width/height 且不加 preserveAspectRatio=none——缺前者会被拉伸铺满、缺纵横比，缺后者两层背景会跑到卡片中间（本轮实际踩到）",
			"卡片标记按真实卡宽定尺：宿主人格面板 706px / 五列 → 132px，文字带占 64px，两侧各剩 34px 是装饰的全部预算",
			"新增 lib/motif-contract.js：12 项 motif 契约断言（三种画法、定尺要求、封闭列表一致性、card.js 传参完整）；selfcheck 53 → 65 项",
			"新增 tools/mutate-motif.mjs：三处变异全部被断言抓到，证明契约断言不是空转",
			"新增 tools/check-clearance.mjs + measure_bands.py：文字带用 DOM 几何量、装饰用无文字页像素量，逐行连通墨迹段比对；任一块无墨迹即拒绝出结论",
			"清理 26 个一次性候选预览脚本到 .tmp，保留 cards-widths / check-clearance / mutate-motif 三个可复用工具",
			"FRAMEWORK.md 六、个性层 motif 章节重写：十种 motif、三种画法、定尺两条硬要求、与文字共存的规则与反模式"
		]
	},
	{
		version: "1.10.0",
		date: "2026-12-21",
		changes: [
			"primaryButton 选择器从宽泛的 [class*='_primary'] 收窄为 [data-composer-seat] button[class*='_primary']，只作用于对话发送按钮，不再命中插件市场 O0EOaW_primary 等宿主主按钮",
			"四个包产物已重新生成；selfcheck 新增一条作用域检查（52→53 项）；插件侧同步收窄四个分片"
		]
	},
	{
		version: "1.9.0",
		date: "2026-12-21",
		changes: [
			"风格包忽略 prefers-reduced-motion：生成器不再产出降级块，validate/accept 改为要求不存在该块；四个既有包同步移除，所有效果始终展示",
			"topEdge 新增 wings：左右各 32% 的镜像短光带贴着上角，从外侧做对称呼吸；中心留空，不再使用中心相接的 curtain",
			"蕾米埃尔 topEdge 改为 wings（用户方案 B）；四个包产物与插件分片同步；底层 curtain 的 reduce 半幅漏隐藏问题随降级块移除而消失",
			"selfcheck 增至 52 项（新增 wings 双半幅/对称原点/无 reduced-motion 生成检查）；accept/forge 契约 52→50（3 条降级断言合并为 1 条忽略断言）",
			"FRAMEWORK.md、验收取证.md、SKILL.md 更新：不再准备减弱动态方案；验证工具仍强制 no-preference 以完整测量宿主动画"
		]
	},
	{
		version: "1.8.0",
		date: "2026-12-21",
		changes: [
			"blockMark 新增 shape 取值：读取 identity.shapes.accent，用 lib/shapes.js 生成代码块轮廓（cut / hexagon / round / chevron）",
			"design.blockMark=shape 与 identity.shapes.accent 双向校验：缺 shape 或声明 shape 但不画都会拒绝",
			"shape 分支保留原 rail 的极淡 45° 斜纹，能力矩阵不丢“代码块纹理”；蕾米埃尔最终未采用 cut，已回退 rail（左侧竖线 + 斜纹）",
			"selfcheck 增至 49 项：新增 shape 双向门禁、四种几何输出与未知形状拒绝；forge 契约仍为 52 项",
			"FRAMEWORK.md / 设计轴.md 补充 blockMark: shape 规则；shape 仍为可选能力，当前四包均未使用"
		]
	},
	{
		version: "1.7.0",
		date: "2026-12-21",
		changes: [
			"新增个性层（identity）：包必须声明具名标记，copy 用 {{identity.<路径>}} 引用，一处定义多处使用",
			"identity 为必选字段——唯一必选的新能力；缺声明直接拒绝，浅色 ink 式报错说明原因与修法",
			"新增 lib/identity.js：解析、引用展开、未引用检查；glyphs.main 豁免（它是 dockGlyph 默认值）",
			"新增 lib/motifs.js：卡片装饰从 if/else 链改为查表，motif 与 design.edges 解耦",
			"motif 七种：bracket / chamfer / moon / crystal / chevron / rule / none，列表封闭，写错报错",
			"四包迁移：清宵 moon、赛博 chevron、冰皇 crystal、蕾米埃尔 bracket；前三个产物字节不变",
			"forge 契约 52 项不变；selfcheck 增至 41 项（个性层 7 条断言，含正负向变异）",
			"FRAMEWORK.md 新增第十一节，记录为什么必选、结构与三条门禁"
		]
	},	{
		version: "1.6.0",
		date: "2026-12-21",
		changes: [
			"对话区 tab 材质事故固化：hub 按 active pack + UI 门禁提供 tab 材质，不再依赖底板层；包只负责暴露 --easy-surface-* 变量",
			"accept/forge 契约新增 4 项（48 → 52）：三个 --easy-surface-* 变量必须存在；底板滑杆唯一为 plateOpacity；mount() 必须读取 plateOpacity 且不得自行接管 .lc-* tab 材质",
			"selfcheck 新增 3 项：生成分片必须读取 plateOpacity、必须暴露 surface 变量；validatePack 必须拒绝读回 paperOpacity 的包（selfcheck 35 项）",
			"read-rendered 输出 --easy-surface-base/plate/menu-plate 计算值；验收流程新增第 10 层真机检查（底板 0% 与 >0% 的轨迹/上下文/编队）",
			"FRAMEWORK.md 与验收取证.md 记录根因：赛博/蕾米埃尔 plateOpacity=0 无底板层时旧门禁失效；清宵误读 paperOpacity 导致底板永远 100%"
		]
	},
	{
		version: "1.5.0",
		date: "2026-12-21",
		changes: [
			"修复 curtain 分支的 S.pop() 误删 @keyframes 闭合括号——曾导致浏览器丢弃 124 条规则、幕布顶光及之后全部失效",
			"forge 契约新增 CSS 括号平衡检查（47 → 48 项），未闭合块在生成时就拦下",
			"selfcheck 新增两项：每个 CDP 工具必须覆盖 prefers-reduced-motion、禁止依赖 Edge 159 忽略的启动参数",
			"新增 lib/css-balance.js：braceBalance / countBlocks / checkPreviewCss",
			"新增 tools/verify-switches.mjs：逐开关对比开/关渲染计算值，CSS 驱动开关必须全部 ACTIVE",
			"新增 tools/read-rendered.mjs：直接读包的特征属性计算值，作为「包是否真的生效」的分水岭",
			"所有 CDP 工具改用 Emulation.setEmulatedMedia 覆盖降级媒体特性（启动参数在 Edge 159 无效）",
			"FRAMEWORK.md 新增第〇节两条铁律与九层验证流程",
			"selfcheck 增至 31 项"
		]
	},
	{
		version: "1.4.0",
		date: "2026-12-21",
		changes: [
			"新增 reveal: slide —— 悬停时从左侧滑入并落定为左边缘，补上「滑入」这类效果",
			"默认槽位键名中性化：10 个赛博朋克私有词汇（kiroshi/stamina/hazard 等）改为槽位名，新包不再继承别人的梗",
			"新增能力矩阵自检：按 CSS 形状识别每个包实际具备的能力，覆盖插件已装与只产出未装两类",
			"新增 capability-baseline.json 与 tools/capability-baseline.mjs：包丢了原本有的能力即报错",
			"selfcheck 增至 29 项"
		]
	},
	{
		version: "1.3.0",
		date: "2026-12-21",
		changes: [
			"强制锁定深色：每个包 enabled.darkLock 恒为 true，spec 无法关闭",
			"浅色 palette.ink 直接报错，不再静默关掉墨色锁",
			"generate.js 产出三个 --easy-surface-* 面板底板变量，设置页与账号菜单不再回退宿主灰底",
			"新增 surfaceGlow 字段（0.02-0.40，默认 0.16）：面板光晕强度按包声明，几何固定不变",
			"底板滑杆统一命名：键名恒为 plateOpacity，显示名恒为「底板不透明度」/ PLATE OPACITY",
			"移除三个既有包里的浅色块——深色锁定后 :not([data-ds-dark-theme]) 永不匹配，属死代码",
			"selfcheck 增至 20 项：surface 变量、darkLock 强制、浅 ink 拒绝、底板命名与 surfaceGlow 边界"
		]
	},
	{
		version: "1.2.0",
		date: "2026-12-20",
		changes: [
			"forge 成功后自动同步 Skill 包内的 vendor 快照，不再依赖记得手动跑命令",
			"同步改为增量：只写变化的文件、删除上游已移除的文件，不再整目录重建",
			"同步只在生成成功后发生，且失败不改变 forge 退出码——半成品框架不会覆盖可用快照"
		]
	},
	{
		version: "1.1.2",
		date: "2026-12-20",
		changes: [
			"selfcheck 增加 vendor 快照对账：Skill 包内的框架副本与本仓库不一致时直接报错",
			"vendor 统计逻辑抽到 lib/vendor-manifest.js，同步与对账共用同一套算法",
			"框架可整包分发：Skill 包自带 vendor 快照，未装框架的用户开箱可用"
		]
	},
	{
		version: "1.1.1",
		date: "2026-12-20",
		changes: [
			"结构指纹不再包含插件版本号：版本升级而槽位未变时不再误拦（此前 0.36.32→0.36.35 就阻塞了冰皇）",
			"取消万能后门 --skip-confirmation，拆成 --regenerate（须有批准记录）与 --transcribe（须标记 transcription）",
			"框架自有版本号与变更记录",
			"SLOT_NAMES 与 describeSlot 覆盖集一致性断言；describeSlot 在半成品 spec 上不再崩溃"
		]
	},
	{
		version: "1.1.0",
		date: "2026-12-19",
		changes: [
			"槽位语义名保持人工维护，未命名槽位的报错带上插件自带的 label / en / group / def",
			"确认门禁 v2：槽位从插件实时读，参考包必选，每槽位记 against"
		]
	},
	{
		version: "1.0.0",
		date: "2026-12-19",
		changes: [
			"确认门禁落地为 forge 硬门禁：逐项决定、汇总批准、设计指纹",
			"设计轴扩到 12 条，新增 extras 可选项（freeze / crack / corner / lattice）",
			"卡片设计逻辑编入框架第六节"
		]
	}
];

export function forgeVersionLine() {
	return "forge " + FORGE_VERSION;
}
