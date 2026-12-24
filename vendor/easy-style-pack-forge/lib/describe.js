// One description per slot, shared by the pack assembler (where it becomes the
// switch's help text) and the interview (where it tells the user what the slot
// does before they decide). Kept in its own module so the two cannot drift: a
// user deciding on a slot and a user reading its description afterwards must be
// looking at the same sentence.
//
// These are user-facing copy, so they say what the switch *does* rather than
// naming the CSS mechanism — and each one carries the caveat that made the
// shipped pack worth documenting.

export function describeSlot(slot, spec) {
	// The interview runs this against a spec that may be half written — a design
	// block that does not exist yet, a palette not chosen, no font imports. A throw
	// here would make the tool unusable exactly when it is needed most, so every
	// field is read defensively. `selfcheck.mjs` holds this line.
	const D = spec.design === undefined || spec.design === null ? {} : spec.design;
	const imports = Array.isArray(spec.fontImports) ? spec.fontImports : [];
	const glyph = spec && spec.copy && typeof spec.copy.dockGlyph === "string" ? spec.copy.dockGlyph : "◆";
	const extras = Array.isArray(D.extras) ? D.extras : [];
	switch (slot) {
		case "fonts":
			if (imports.length > 0) {
				return "标题、分组名与 Logo 换成这套风格的展示字体；字体从 CDN 拉取，断网时自动回退系统字体，功能不受影响。";
			}
			if (D.type === "kaiti") {
				return "标题、分组名与 Logo 换成本地楷体（KaiTi / STKaiti / Kaiti SC）。不联网、不加载字体文件；缺字体时回退衬线。";
			}
			return "标题、分组名与 Logo 换成本地字体栈。不联网、不加载任何字体文件；机器上没有对应字体时回退到默认无衬线。";
		case "darkLock":
			return "写死 color-scheme: dark 并回写 data-ds-dark-theme。这套风格是深色调，浅色模式下对比会偏低，所以默认锁定。";
		case "scrollbar":
			return "半透明滚动条、文本选区、复选框与单选框的强调色。作用域限定在应用外框，不碰全局。";
		case "plate":
			return "在应用根节点铺一层底色，让文字对比更足。用动态壁纸时关掉它，壁纸就能透出来——这层底会盖在壁纸之上，关掉比调低不透明度更彻底。";
		case "focusRing":
			return D.focusFx === "trail"
				? "键盘导航时，焦点元素外圈 1px 金细环，外晕在 金→象牙白→青 之间 2.4 秒缓呼吸。校验失败的控件仍归宿主。"
				: D.focusFx === "ring"
					? "键盘导航时，焦点元素外圈一道亮青细环，聚焦瞬间一圈光环向外扩散消散，之后留下细亮边。校验失败的控件仍归宿主。"
					: D.focusFx === "underline"
						? "键盘导航时，焦点元素底部一条亮带压脚。校验失败的控件仍归宿主。"
						: D.focusFx === "corner"
							? "键盘导航时，焦点元素四角亮起短线刻度。校验失败的控件仍归宿主。"
							: "键盘导航时用一圈细线加外晕替代宿主自带的焦点框。校验失败的控件（aria-invalid）仍归宿主，避免盖掉红色的错误提示。";
		case "topEdge":
			return D.topEdge === "warp"
				? "只画在应用外框顶部：一道明亮星轨拖着星尾快速掠过，像飞船进入跃迁。"
				: D.topEdge === "tape"
					? "只画在应用外框顶部的那条静态警示条纹，右上与左下再各一对瞄准括号。"
				: D.topEdge === "curtain"
					? "画在应用外框顶部的幕布：两半从中间向两侧拉开，像天光破幕。"
					: D.topEdge === "wings"
						? "只画在应用外框顶部：左右两段短光带从外侧向中心呼吸。"
						: D.topEdge === "thread"
							? "只画在应用外框顶部：一条青白剑丝自左向右划过，尾端拖着渐隐余光，约 3 秒一趟。"
								+ (extras.includes("cloud") ? "另在对话区顶部浮着一层缓慢漂移的流云淡光。" : "")
							: D.topEdge === "none"
								? "开关保留，但只画外框细边，不放顶部光带。"
								: "只画在应用外框顶部的那条细光带，自左向右扫过，像一道光掠过窗口边缘。";
		case "headingGlow":
			return D.light === "rim"
				? "一级与二级标题的边缘一层金到青的渐变光缕，只在边缘渗出。"
				: D.light === "sharp"
					? "一级与二级标题边缘一层锐利的青白冷光，外面只留极淡晕。"
					: D.light === "flat"
						? "标题不上辉光，只保留主体字的颜色。"
						: D.light === "frost"
							? "标题用紧致的高光勾边，没有彩色光晕。"
							: "一级与二级标题的双层文字辉光。";
		case "logo":
			return D.logoMotion === "glitch"
				? "侧栏 Logo 着色发光，并做一次红青分离抖动。"
				: D.logoMotion === "aura"
					? "侧栏 Logo 转为个性主色，并做一次极缓慢的明暗呼吸。"
					: D.logoMotion === "sheen"
						? "侧栏 Logo 转为个性主色，每隔数秒闪一下寒光。"
						: D.logoMotion === "heartbeat"
							? "侧栏 Logo 转为个性主色，并做双拍明暗心跳：一下亮起、一回落，像被追光点亮。"
							: D.logoMotion === "foxfire"
								? "侧栏 Logo 转为个性主色，像狐火一样双拍明灭，尾焰随光轻轻上浮。"
								: D.logoMotion === "channel"
									? "侧栏 Logo 转为个性主色，像载波信号一样做三次急促共振。"
									: D.logoMotion === "blade"
										? "侧栏 Logo 转为个性主色，亮起一道横向刀光并拖出残影。"
										: D.logoMotion === "ignite"
											? "侧栏 Logo 转为个性主色，先暗后猛地亮起，如炉心点火。"
											: D.logoMotion === "focus"
												? "侧栏 Logo 先出现青紫错位与扫描闪动，随后归位并亮起清晰光晕，像全息投影完成对焦。"
												: D.logoMotion === "holosweep"
													? "侧栏 Logo 转为个性主色，一道淡青紫全息扫描线自左向右柔扫而过；扫过时仅轻轻提亮，扫过后留存极淡紫青余辉。"
													: "侧栏 Logo 与图标统一着色。";
		case "sessionTint": {
			const base = "左侧 2px 竖线按位置循环四种角色色，带一层同色光晕。与语义无关，置顶或分组后会跳色。";
			const fill = D.surface === "moon"
				? "会话行底色顶部一抹柔白月光、向下过渡到深青；"
				: D.surface === "twilight"
					? "会话行底色自上而下由深蓝过渡到暖金；"
					: "";
			return fill + base;
		}
		case "selectedRow":
			return D.rowMark === "rise"
				? "选中会话行：底边一道金色亮线，金晕从底部向上溢出；行标题一并着色。"
				: D.rowMark === "unsheathe"
					? "选中会话行：左侧 3px 亮线，向右射出一道渐隐剑光，整行被照亮；行标题一并着色。"
					: D.rowMark === "outline"
						? "选中会话行：1px 内描边，无底色填充；行标题一并着色。"
						: D.rowMark === "spine"
							? "选中会话行：左侧 2px 实线加平铺浅底；行标题一并着色。"
							: D.rowMark === "frame"
								? "选中会话行：整圈 1.5px 边框加内发光；行标题一并着色。"
								: "选中会话行：左边线加渐变底与内外两层光；行标题一并着色。";
		case "rowHover":
			return D.reveal === "blush"
				? "悬停未选中的会话行时，行底先浮起一层青色，紧接着一层金色从下方叠上来，像天光由暗转明。"
				: D.reveal === "quake"
					? (D.hover === "slash"
						? "悬停未选中的会话行时，一道横向剑光扫过一次，整行随之闪亮一下（描边加浅底），最后定格为青色细边。"
						: "悬停未选中的会话行时，整行闪亮一下（描边加浅底）后定格为青色细边。")
					: D.reveal === "pupil"
						? "悬停未选中的会话行时，行左缘一条竖缝张开、停顿、收窄再定格。"
						: D.reveal === "slide"
							? "悬停未选中的会话行时，一道柔光从左滑进来，最后停在行左缘。"
							: D.reveal === "bevel"
								? "悬停未选中的会话行时，出现一道内嵌的斜面边缘（无动效）。"
								: D.hover === "single"
									? "悬停未选中的会话行时，一道光自上而下扫过一次。"
									: D.hover === "loop"
										? "悬停未选中的会话行时，一条扫描线自上而下反复扫过。"
										: "悬停未选中的会话行时，只有颜色变化，没有动效。";
		case "sidebarChrome":
			return "侧栏外框本身：右缘一道内阴影作分隔，底部区域上方压一条细线，栏内图标与 Logo 一并着色。";
		case "composer":
			return "输入框透明底加角色色光标；聚焦时 1px 描边与外晕。";
		case "primaryButton":
			return D.buttonMotion === "breath"
				? "主按钮改成角色色底配深色字，并做一次呼吸式外环。"
				: D.buttonMotion === "pulse"
					? "主按钮改成角色色底配深色字，并做一次双色脉冲：内圈实心环，外圈柔光。"
					: D.buttonMotion === "blade"
						? "主按钮角色色底配深色字，常驻呼吸外环；悬停时沿上缘掠过一道寒光。"
						: "主按钮改成角色色底配深色字，静态不着动画。";
		case "workingHud":
			return D.spin === "petal"
				? "生成时把 pending 圆点换成两瓣交替明灭、向内合拢的灵火，并追加等宽状态标签。"
				: D.spin === "signal"
					? "生成时把 pending 圆点换成逐格亮起的信号格，并追加等宽状态标签。"
					: D.spin === "eye"
						? "生成时把 pending 圆点换成缓缓睁开又闭上的赤瞳，并追加等宽状态标签。"
						: D.spin === "charge"
							? "生成时把 pending 圆点换成循环蓄满并闪亮的环形能量槽，并追加等宽状态标签。"
							: D.spin === "orbit"
								? "生成时把 pending 圆点换成一道带尾迹的旋转星环，像星航跃迁轨道，并追加等宽状态标签。"
				: D.spin === "strobe"
					? "生成时把 pending 圆点换成一枚随舞台节拍双闪的灯球，并追加等宽状态标签。"
				: D.spin === "sunrise"
					? "生成时把 pending 圆点换成一轮从地平线升起并淡出的日轮，并追加等宽状态标签。"
				: D.spin === "array"
					? "生成时把 pending 圆点换成八道放射剑芒组成的旋转剑阵，并追加等宽状态标签。"
					: D.spin === "diamond"
						? "生成时把 pending 圆点换成一枚呼吸的菱形，并追加等宽状态标签。"
						: D.spin === "steps"
							? "生成时把 pending 圆点换成角色色旋转符环，并追加等宽状态标签。"
							: "生成时把 pending 圆点换成角色色平滑旋转环，并追加等宽状态标签。";
		case "progressBar":
			return "生成时在输入框上方加一条 108×2px 的双色流光。";
		case "emptyLine":
			return "空状态下那行界面文案。";
		case "codeBlock":
			return D.edges === "horizon"
				? "代码块上下各一条渐隐细线（上金下青），加左侧边线、行内代码角色色、引用块次级色边。"
				: D.edges === "micro"
					? "代码块 3px 微切角、极细内描边" + (D.blockMark === "spine" ? "，左缘一道中间亮、两端渐隐的剑脊光柱" : "") + "；行内代码角色色、引用块次级色边。"
					: D.blockMark === "diagonal"
						? "代码块左上角一段金线、右下角一段青线，再加左侧边线、行内代码角色色。"
						: D.edges === "chamfer"
							? "代码块切角加左侧边线、行内代码角色色、引用块次级色边。"
							: "代码块加左侧边线、行内代码角色色、引用块次级色边。";
		case "missionDock":
			return D.edges === "horizon"
				? "目标栏上下各一条渐隐细线、渐变底、菱形前缀与放大的字距。"
				: D.edges === "micro"
					? "目标栏微切角、细边与渐变底，前缀 " + glyph + "，字距放大。"
					: D.edges === "chamfer"
						? "目标栏渐变底、菱形前缀、切角与放大的字距。"
						: "目标栏左边线加渐变底、菱形前缀与放大的字距。";
		case "sendHint":
			return "悬停发送键时，按钮左侧浮出提示小牌，牌面里有一道光自左掠向右侧。元素沿用同一条渐变，不新增任何节点。";
		case "notices":
			return D.edges === "horizon"
				? "通知与 Toast 换角色色边、上下渐隐细线与渐变底，并从左侧滑入。"
				: D.edges === "micro"
					? "通知与 Toast 微切角，换角色色边与渐变底，并从左侧滑入。"
					: D.edges === "chamfer"
						? "通知与 Toast 换角色色边、切角与渐变底，并从左侧滑入。"
						: "通知与 Toast 换角色色边与渐变底，并从左侧滑入。";
		case "errorAlert":
			return "错误通知改赤边赤纹，与普通通知一眼分得开。";
		case "tabTitle":
			return "接管浏览器标签页的标题文字，并在生成中自动加状态前缀。";
		default:
			return "这套风格的一项外观。";
	}
}