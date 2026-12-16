window.__ModuleLoader__.load({
	id: "dsh-easy-style",
	chunk: "client.cyberpunk.js",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		// ════════════════════════════════════════════════════════════════
		// 赛博朋克 · 夜之城 —— the second Easy character pack.
		//
		// Ported from the standalone `dsh-cyberpunk-style` plugin. What moved
		// here is the identity layer only: the yellow/cyan palette, the CRT
		// wash, the chamfered chrome, the ambient relic flicker. Everything
		// structural that plugin used to implement itself — five panel zooms, the global
		// zoom knob, the zoom readout badges, pin-to-bottom, auto-start and
		// window maximise — already belongs to the theme centre, so none of it
		// is duplicated here.
		//
		// Two contracts the hub relies on:
		//   · every rule is built with `api.guard(key, selector)`, so the
		//     switch for that key turns the rule off with a body class and two
		//     packs can never collide on a class name;
		//   · anything this pack appends to the page carries `data-easy-fx` and
		//     any stylesheet it appends carries `data-easy-pack-style`, so the
		//     hub can sweep both on unmount.
		//
		// Three deliberate differences from the original plugin, all forced by
		// the pack architecture:
		//   · working state comes from `api.working()` — the hub owns the one
		//     `_pending` observer and publishes `body.easy-working`, so this
		//     pack must not poll for it;
		//   · the dark lock borrows and restores the host scheme instead of
		//     blanking it (blanking leaves the window stuck in light mode,
		//     because DSH never re-asserts a scheme it already projected);
		//   · chamfer skips the settings dialog. The hub keeps its console in
		//     the host's own type and shape on purpose; a 7px notch on every
		//     switch track and slider thumb reads as damage, not as style.
		// ════════════════════════════════════════════════════════════════

		const PACK_ID = "cyberpunk";
		const STYLE_ID = "easy-pack-cyberpunk-style";
		const FONT_STYLE_ID = "easy-pack-cyberpunk-fonts";
		// The application frame, not "any element with `_frame` in its class" —
		// same reasoning as 清宵: this build ships eleven `_frame` classes.
		const SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";
		// The settings dialog is portalled to <body> and carries this attribute
		// from its own JSX, so it is a stable handle across DSH rebuilds.
		const SETTINGS_MODAL = "[data-shortcut-modal='settings']";

		const GROUPS = [
			{ id: "base", label: "底座层", en: "BASE LAYER",
				note: "字体、深色锁定与交互色。关掉这一组，夜之城的底子就没了。" },
			{ id: "overlay", label: "叠层与氛围", en: "OVERLAYS",
				note: "盖在所有内容之上的扫描线、警示条纹与辉光。" },
			{ id: "sidebar", label: "左侧栏", en: "SIDEBAR",
				note: "会话列表的碎片稀有度、琥珀选中与 Kiroshi 锁定。" },
			{ id: "chat", label: "对话区", en: "COMPOSER & CHAT",
				note: "输入框、主按钮、生成态 HUD、代码块与目标栏。" },
			{ id: "notice", label: "通知与弹窗", en: "NOTICES",
				note: "Toast、错误告警、确认弹窗的外观。" },
			{ id: "motion", label: "任务栏标签页", en: "TASKBAR TAB",
				note: "对浏览器标签页标题的接管。" },
			{ id: "extra", label: "额外增强", en: "EXTRA",
				note: "清宵包里没有对应项的一组：切角、焦点环、发送键提示、统计条、Relic 干扰与标签页图标。想安静就把这一组整体关掉，其余风格不受影响。" }
		];

		// 28 switches. The first 21 mirror 清宵 one-for-one; `pinBottom` is not
		// here because the centre owns it as a global behaviour; the rest live
		// in `extra`.
		const TOGGLES = [
			// ── base ───────────────────────────────────────────────────
			{ key: "fonts", group: "base", label: "MiSans 字体", en: "MISANS FONTS", def: false,
			  desc: "默认关闭。开启后从 jsDelivr 拉 4 个 MiSans 字重接管界面字体；代码仍用本地等宽栈。断网时自动回退系统字体，功能不受影响。" },
			{ key: "darkLock", group: "base", label: "锁定墨色", en: "LOCK INK DARK", def: true,
			  desc: "写死 color-scheme: dark 并回写 data-ds-dark-theme。夜之城是一套近黑底色，浅色模式下黄字会发灰，所以默认锁定。" },
			{ key: "scrollbar", group: "base", label: "滚动条与选区", en: "SCROLLBAR & SELECTION", def: true,
			  desc: "黄色半透明滚动条、黄底文本选区、复选框与单选框的黄强调色。" },
			{ key: "plate", group: "base", label: "夜之城底板", en: "BASE PLATE", def: true,
			  desc: "在应用根节点铺一层近黑底色，让黄字对比更足。用动态壁纸时关掉它，壁纸就能透出来——这层底会盖在壁纸之上，关掉比调低不透明度更彻底。" },

			// ── overlay ────────────────────────────────────────────────
			{ key: "scan", group: "overlay", label: "CRT 扫描线", en: "CRT SCANLINES", def: true,
			  desc: "全屏 1px 扫描线加 84px 网格与两团霓虹雾。在 125%/150% 缩放下容易出摩尔纹、字发灰，看着不舒服就关掉这一项。" },
			{ key: "hazard", group: "overlay", label: "警示条纹", en: "HAZARD TAPE", def: true,
			  desc: "只画在应用外框顶部的那条 3px 黄黑 45° 警示条纹，右上与左下再各一对瞄准括号。" },
			{ key: "headingGlow", group: "overlay", label: "标题辉光", en: "HEADING GLOW", def: true,
			  desc: "一级与二级标题的青色 12px 加黄色 30px 双层文字辉光。" },
			{ key: "logoGlitch", group: "overlay", label: "Logo 故障抖动", en: "LOGO GLITCH", def: true,
			  desc: "侧栏 Logo 变黄发光，每 5.5 秒做一次红青分离抖动。" },

			// ── sidebar ────────────────────────────────────────────────
			{ key: "sessionRarity", group: "sidebar", label: "会话稀有度配色", en: "RARITY COLORS", def: true,
			  desc: "会话行左侧 2px 竖线按位置循环绿、青、紫、橙。与语义无关，置顶或分组后会跳色。" },
			{ key: "selectedGlow", group: "sidebar", label: "选中会话强化", en: "SELECTED ROW", def: true,
			  desc: "选中会话行：琥珀左边加黄色渐变底，内外两层黄光。" },
			{ key: "kiroshi", group: "sidebar", label: "Kiroshi 悬停", en: "KIROSHI HOVER", def: true,
			  desc: "悬停未选中的会话行时，一条青色扫描线自上而下扫过，四角出现瞄准括号。" },
			{ key: "sidebarChrome", group: "sidebar", label: "侧栏细节", en: "SIDEBAR CHROME", def: true,
			  desc: "侧栏青色内阴影、底部黄线，Logo 与图标全部染黄。" },

			// ── chat ───────────────────────────────────────────────────
			{ key: "composer", group: "chat", label: "输入框", en: "COMPOSER", def: true,
			  desc: "输入框透明底加黄光标；聚焦时黄色 1px 描边与 18px 黄光。" },
			{ key: "primaryPulse", group: "chat", label: "主按钮脉冲", en: "BUTTON PULSE", def: true,
			  desc: "主按钮改成黄底黑字，并每 2.8 秒呼吸一次黄光。" },
			{ key: "workingHud", group: "chat", label: "生成态 HUD", en: "WORKING HUD", def: true,
			  desc: "生成时把 pending 圆点换成青黄锥形旋转，并追加 PROCESSING_ 闪烁标签。" },
			{ key: "stamina", group: "chat", label: "体力条", en: "STAMINA BAR", def: true,
			  desc: "生成时在输入框上方加一条 108×2px 的青黄流光。" },
			{ key: "flavorLine", group: "chat", label: "空状态风味文本", en: "FLAVOR LINE", def: true,
			  desc: "空状态下那行「— NIGHT CITY LOCAL // 2077 —」的界面文案。" },
			{ key: "codeStyle", group: "chat", label: "代码块造型", en: "CODE BLOCKS", def: true,
			  desc: "代码块切角加左侧青边、行内代码黄字、引用块黄边。" },
			{ key: "missionDock", group: "chat", label: "目标栏", en: "MISSION DOCK", def: true,
			  desc: "目标栏黄色渐变底、菱形前缀与 0.14em 字距。" },

			// ── notice ─────────────────────────────────────────────────
			{ key: "notices", group: "notice", label: "通知与 Toast", en: "NOTICES", def: true,
			  desc: "通知与 Toast 换黄框切角、黄到深蓝渐变底，并从左侧滑入。" },
			{ key: "errorAlert", group: "notice", label: "错误告警", en: "ERROR ALERT", def: true,
			  desc: "错误通知改红边红纹，与普通通知一眼分得开。" },

			// ── motion ─────────────────────────────────────────────────
			{ key: "tabTitle", group: "motion", label: "标签页标题", en: "TAB TITLE", def: true,
			  desc: "接管浏览器标签页的标题文字，并在生成中自动加「▶ NC-JOB // 」前缀。" },

			// ── extra ──────────────────────────────────────────────────
			{ key: "chamfer", group: "extra", label: "全局切角", en: "CHAMFER", def: true,
			  desc: "按钮 7px 斜切、通知 8px、代码块 9px——夜之城的那一刀。设置页除外：中心的控制台刻意保持宿主造型，切角会把开关轨道和滑杆圆点一起削掉。" },
			{ key: "focusRing", group: "extra", label: "焦点环", en: "FOCUS RING", def: true,
			  desc: "键盘导航时青色 1px 描边加 3px 光环。可能与宿主自带的焦点环叠成两层。" },
			{ key: "executeHint", group: "extra", label: "发送键提示", en: "EXECUTE HINT", def: true,
			  desc: "发送键悬停浮出「EXECUTE ⏎」小标签，同时做红青 RGB 分离。" },
			{ key: "statsHud", group: "extra", label: "统计条", en: "STATS STRIP", def: true,
			  desc: "统计条改等宽字体、灰蓝色，并在两端加尖括号 ⟨ ⟩。" },
			// Restored in 0.9.2. These three were removed in 0.9.0 along with the
			// boot intro and the two sound groups; the user asked for the visual
			// ones back and left 开机转场 / 打字音效 / 消息与提示音 out. The sound
			// engine they shared is gone, so nothing here plays audio.
			{ key: "chip", group: "extra", label: "状态标语", en: "SLANG CHIP", def: true,
			  desc: "顶部居中的 GIG UP、PREEM.、FLATLINE 小标签。它是浮层，会短暂压在标题栏上方 1.7 秒。" },
			{ key: "tips", group: "extra", label: "夜之城 TIP", en: "NC TIPS", def: true,
			  desc: "生成中每 6 秒轮换一条夜之城风味提示，复用上面那块标语牌，所以关掉标语时它也不会出现。" },
			{ key: "clock", group: "extra", label: "NC 时钟与数据流", en: "NC CLOCK", def: true,
			  desc: "左下角 HH:MM NC-TIME 与 0x 十六进制流，停靠在设置按钮右侧的空位。靠测量按钮位置定位，侧栏折叠时会自动隐藏。" },
			{ key: "relic", group: "extra", label: "Relic 干扰", en: "RELIC GLITCH", def: true,
			  desc: "首次 25 到 45 秒后，每 40 到 70 秒一次 220ms 的全屏色偏与抖动。" },
			{ key: "favicon", group: "extra", label: "标签页图标", en: "FAVICON", def: true,
			  desc: "把浏览器标签页图标换成黄底切角加青色小方块。切走风格时会还原。" }
		];

		// Continuous settings the hub renders as sliders inside their group.
		// 清宵 has「底纹不透明度」; 赛博朋克 gets the analogous knob for its own
		// plate. The default is 0% since 0.25.0 — on the 5% grid, so the slider
		// can hold it exactly — which draws no plate at all and leaves the host
		// background (or the wallpaper) untouched. 100% is still reachable for
		// maximum contrast.
		const SLIDERS = [
			{ key: "plateOpacity", group: "base", label: "底板不透明度", en: "PLATE OPACITY",
			  def: 0, min: 0, max: 100, step: 5, unit: "%",
			  format: (value) => value + "%",
			  desc: "夜之城底板压住壁纸的程度。默认 0%，不画底板；要黄字对比最强就拖到 100%。" }
		];

		const FIELDS = [
			{ key: "tabTitleText", group: "motion", label: "标签页标题文字", en: "TAB TITLE TEXT",
			  def: "DSH // NC-TERMINAL", maxLength: 48, placeholder: "DSH // NC-TERMINAL",
			  desc: "标签页显示的标题。留空则恢复默认。" }
		];

		const TITLE_BASE = "DSH // NC-TERMINAL";
		const GLITCH_CHARS = "▓▒░#%@&$";

		// The 夜之城 TIP rotation. Restored with the `tips` switch in 0.9.2.
		const NC_TIPS = [
			"TIP：NCPD 的扫描仪分不清义体人和原装人——但账单分得清。",
			"TIP：在夜之城，「免费」的东西最贵。",
			"TIP：超梦看多了，现实会开始像盗版。",
			"TIP：荒坂的合同用小字杀人。",
			"TIP：接单前先问一句：谁吃亏？",
			"TIP：义体不是装得多就强，是装得对才强。",
			"TIP：中间人永远抽成——包括你以为是朋友的那位。",
			"TIP：别在市中心堵车的时候接急单。"
		];

		// ── the identity stylesheet ────────────────────────────────────
		function identityCss(g) {
			return [
				// palette — the hub's token skeleton, re-inked for Night City
				'body[data-easy-pack="' + PACK_ID + '"] {',
				"  --easy-ink: #05070d;",
				"  --easy-cyan: #00f0ff; --easy-yellow: #fce300; --easy-magenta: #ff003c;",
				"  --easy-amber: #ffb300; --easy-green: #3dffbe; --easy-slate: #8fa3c8;",
				"  --easy-text: #e8f1ff; --easy-text-dim: #8fa3c8; --easy-paper: #f2f4f8;",
				"  --easy-line: rgba(252,227,0,0.20); --easy-line-strong: rgba(252,227,0,0.38);",
				"  --easy-accent: #fce300; --easy-accent-3: #00f0ff;",
				"  --easy-panel: rgba(10,14,24,0.72); --easy-panel-2: rgba(13,19,34,0.86);",
				// The skeleton defaults the rest to DSH's semantic colours; a pack
				// that left them alone would mix a neutral fill and a stock error
				// red into an otherwise night-city console, so they are stated.
				"  --easy-fill-1: rgba(0,240,255,0.05); --easy-fill-2: rgba(0,240,255,0.13);",
				"  --easy-danger: #ff003c;",
				"  --easy-mono: 'SF Mono', 'JetBrains Mono', Consolas, 'Liberation Mono', Menlo, 'PingFang SC', 'Microsoft YaHei';",
				// Pack-private: the display face the MiSans switch installs.
				"  --easy-display: 'MiSans', 'PingFang SC', 'Microsoft YaHei', -apple-system, 'Segoe UI', sans-serif;",
				"}",

				// signature: a cyan rim on the shell frame only. A substring match
				// would draw a rim around every nested panel.
				'body[data-easy-pack="' + PACK_ID + '"] ' + SHELL_FRAME + ' {',
				"  box-shadow: inset 0 0 0 1px rgba(0,240,255,0.10);",
				"}",

				// ── base plate ──────────────────────────────────────────
				// Same shape as 清宵's paper plate, and the same warning applies:
				// the wallpaper plugin paints a normal element on `body` at
				// z-index -2, and a body background-image renders ON TOP of it,
				// so an ungated plate hides a live wallpaper outright. The plate
				// is therefore gated on its own switch and driven by a variable,
				// with alpha scaled by the opacity slider — at 0% the variable is
				// removed rather than drawn transparent, so the wallpaper is
				// pixel-for-pixel untouched.
				// ── base plate ──────────────────────────────────────────
				// The plate is NOT `body { background-image }`. When `<html>` has no
				// background — which the wallpaper plugin requires — a body
				// background propagates to the canvas and paints BEHIND the
				// wallpaper element, so the plate is invisible while a wallpaper is
				// on. Measured: magenta plate + cyan wallpaper came out cyan.
				//
				// The pack therefore paints `api.plate(css)`, which is a fixed
				// element at z-index 0: above the wallpaper (-2), below the panels.
				g("plate", "#root") + " { background: transparent !important; }",

				// ── scrollbar / selection ───────────────────────────────
				// Scoped to the app shell, NOT `*`: a universal scrollbar rule also
				// reaches DSH's own dialogs, where an 8px thumb in a narrow nav
				// reads as a stray dot at the panel edge.
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar") + " { width: 8px; height: 8px; }",
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar-track") + " { background: transparent; }",
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar-thumb") + " { background: rgba(252,227,0,0.28); border-radius: 0; }",
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar-thumb:hover") + " { background: rgba(252,227,0,0.50); }",
				g("scrollbar", "::selection") + " { background: rgba(252,227,0,0.30); color: #ffffff; }",
				g("scrollbar", "input[type='checkbox'], input[type='radio']") + " { accent-color: var(--easy-yellow); }",

				// ── CRT: scanlines + city grid + neon haze ──────────────
				// Painted on #root::after, not on the frame: on Windows the host
				// owns .frame::before for its caption row, and a second ::before
				// on the same element replaces it.
				g("scan", "#root::after") + " {",
				'  content: ""; position: fixed; inset: 0; z-index: 9999; pointer-events: none;',
				"  background:",
				"    repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0 1px, transparent 1px 3px),",
				"    repeating-linear-gradient(90deg, rgba(0,240,255,0.022) 0 1px, transparent 1px 84px),",
				"    repeating-linear-gradient(0deg, rgba(0,240,255,0.018) 0 1px, transparent 1px 84px),",
				"    radial-gradient(1100px 520px at 92% -6%, rgba(255,0,127,0.075), transparent 62%),",
				"    radial-gradient(950px 480px at -6% 106%, rgba(0,240,255,0.065), transparent 62%);",
				"}",

				// ── hazard tape along the window's top edge ─────────────
				// Same reasoning as 清宵's sweep: the paint lives on #root so the
				// host's caption row keeps its own ::before. The corner brackets
				// hang off the right panel (this build has no `_detailsCol`).
				g("hazard", "#root") + " { position: relative; }",
				g("hazard", "#root::before") + " {",
				'  content: ""; position: fixed; top: 0; left: 0; right: 0; height: 3px;',
				"  z-index: 90; pointer-events: none; opacity: 0.55;",
				"  background: repeating-linear-gradient(-45deg, rgba(252,227,0,0.85) 0 7px, transparent 7px 14px);",
				"}",
				g("hazard", "[class*='_rightbarCol']") + " { position: relative; }",
				g("hazard", "[class*='_rightbarCol']::after") + " {",
				'  content: ""; position: absolute; top: 10px; right: 10px;',
				"  width: 16px; height: 16px; pointer-events: none;",
				"  border-top: 2px solid rgba(252,227,0,0.60);",
				"  border-right: 2px solid rgba(252,227,0,0.60);",
				"}",
				g("hazard", "[class*='_rightbarCol']::before") + " {",
				'  content: ""; position: absolute; bottom: 10px; left: 10px;',
				"  width: 16px; height: 16px; pointer-events: none;",
				"  border-bottom: 2px solid rgba(0,240,255,0.45);",
				"  border-left: 2px solid rgba(0,240,255,0.45);",
				"}",

				// ── headings ────────────────────────────────────────────
				g("headingGlow", "h1, h2") + " {",
				"  text-shadow: 0 0 12px rgba(0,240,255,0.30), 0 0 30px rgba(252,227,0,0.15);",
				"}",

				// ── logo ────────────────────────────────────────────────
				"@keyframes cpLogoGlitch {",
				"  0%, 86%, 100% { text-shadow: none; transform: none; }",
				"  88% { text-shadow: -2px 0 #ff003c, 2px 0 #00f0ff; transform: translateX(1px); }",
				"  90% { text-shadow: 2px 0 #ff003c, -2px 0 #00f0ff; transform: translateX(-1px); }",
				"  92% { text-shadow: none; transform: none; }",
				"  94% { text-shadow: -1px 0 #ff003c, 1px 0 #00f0ff; }",
				"  96% { text-shadow: none; }",
				"}",
				g("logoGlitch", "[class*='logoRow']") + " {",
				"  font-family: var(--easy-display);",
				"  color: var(--easy-yellow) !important;",
				"  letter-spacing: 0.04em;",
				"  text-shadow: 0 0 14px rgba(252,227,0,0.35);",
				"  animation: cpLogoGlitch 5.5s infinite steps(1);",
				"}",
				g("logoGlitch", "[class*='logoRow'] svg, [class*='logoRow'] path") + " { color: var(--easy-yellow); }",

				// ── sidebar rows ────────────────────────────────────────
				g("sessionRarity", "[class*='_sessionRow']") + " {",
				"  position: relative; border-radius: 2px !important;",
				"  border-left: 2px solid rgba(143,163,200,0.25);",
				"  transition: border-color .15s, filter .15s;",
				"}",
				g("sessionRarity", "[class*='_sessionRow']:nth-child(5n+2)") + " { border-left-color: rgba(61,255,190,0.40); }",
				g("sessionRarity", "[class*='_sessionRow']:nth-child(5n+3)") + " { border-left-color: rgba(0,240,255,0.40); }",
				g("sessionRarity", "[class*='_sessionRow']:nth-child(5n+4)") + " { border-left-color: rgba(190,80,255,0.40); }",
				g("sessionRarity", "[class*='_sessionRow']:nth-child(5n+5)") + " { border-left-color: rgba(255,140,0,0.45); }",
				g("sessionRarity", "[class*='_sessionRow']:hover") + " { filter: drop-shadow(0 0 4px rgba(0,240,255,0.25)); }",

				// The selected row is matched on `aria-selected` and `.is-active`,
				// the two markers this build actually sets — the original plugin
				// looked for a `_selected` class that only exists on one of them.
				g("selectedGlow", "[class*='_sessionRow'][aria-selected='true'], [class*='_sessionRow'].is-active") + " {",
				"  border-left: 2px solid var(--easy-amber) !important;",
				"  background: linear-gradient(90deg, rgba(252,227,0,0.10), rgba(252,227,0,0.02)) !important;",
				"  box-shadow: inset 0 0 12px rgba(252,227,0,0.06), 0 0 10px rgba(252,227,0,0.18);",
				"}",

				"@keyframes cpKiroshi { 0% { top: 0; opacity: 0; } 10% { opacity: 1; } 90% { opacity: 1; } 100% { top: 100%; opacity: 0; } }",
				g("kiroshi", "[class*='_sessionRow']::before") + " {",
				'  content: ""; position: absolute; left: 0; right: 0; top: 0; height: 1px; z-index: 6;',
				"  pointer-events: none; opacity: 0;",
				"  background: linear-gradient(90deg, transparent, rgba(0,240,255,0.85), transparent);",
				"}",
				g("kiroshi", "[class*='_sessionRow']:hover::before") + " { animation: cpKiroshi 1.5s linear infinite; }",
				g("kiroshi", "[class*='_sessionRow']:not([aria-selected='true']):not(.is-active):hover") + " {",
				"  background-image:",
				"    linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)), linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)),",
				"    linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)), linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)),",
				"    linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)), linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)),",
				"    linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)), linear-gradient(rgba(0,240,255,0.75), rgba(0,240,255,0.75)) !important;",
				"  background-repeat: no-repeat;",
				"  background-size: 12px 2px, 2px 12px, 12px 2px, 2px 12px, 12px 2px, 2px 12px, 12px 2px, 2px 12px;",
				"  background-position: 0 0, 0 0, 100% 0, 100% 0, 0 100%, 0 100%, 100% 100%, 100% 100%;",
				"}",

				// ── composer ────────────────────────────────────────────
				// `[data-composer-seat]` is the real attribute; `_composerSeat`
				// is only a function name in the host's source.
				g("composer", "[data-composer-seat] textarea, [class*='_centerCol'] textarea") + " {",
				"  background: transparent !important;",
				"  caret-color: var(--easy-yellow) !important;",
				"  color: var(--easy-text);",
				"}",
				g("composer", "[data-composer-seat] [class*='_card']") + " {",
				"  transition: border-color .18s, box-shadow .18s;",
				"}",
				g("composer", "[data-composer-seat] [class*='_card']:focus-within") + " {",
				"  border-color: rgba(252,227,0,0.62) !important;",
				"  box-shadow: 0 0 0 1px rgba(252,227,0,0.35), 0 0 18px rgba(252,227,0,0.12);",
				"}",
				g("composer", "[data-composer-seat] textarea::placeholder") + " { color: rgba(143,163,200,0.72); }",

				// ── primary button ──────────────────────────────────────
				"@keyframes cpPulse {",
				"  0%, 100% { filter: drop-shadow(0 0 3px rgba(252,227,0,0.25)); }",
				"  50% { filter: drop-shadow(0 0 12px rgba(252,227,0,0.55)); }",
				"}",
				g("primaryPulse", "[class*='_primary']") + " {",
				"  background: linear-gradient(180deg, #fce300, #e0c800) !important;",
				"  color: #05070d !important;",
				"  animation: cpPulse 2.8s ease-in-out infinite;",
				"}",

				// ── working state ───────────────────────────────────────
				// `body.easy-working` is published by the hub; this pack never
				// polls the DOM itself.
				//
				// `_pending` was never a host class — see the note in
				// client.qingxiao.js. The real markup is
				// `<svg class="…_spinner_…" data-state="ongoing">`.
				"@keyframes cpSpin { to { transform: rotate(360deg); } }",
				"@keyframes cpBlink { 50% { opacity: 0.45; } }",
				"@keyframes cpStamina { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }",
				g("workingHud", "[data-state='ongoing'][class*='spinner']") + " {",
				"  color: var(--easy-cyan) !important;",
				"  filter: drop-shadow(0 0 5px rgba(0,240,255,0.6));",
				"}",
				g("workingHud", "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']") + " {",
				"  animation: cpSpin 1.1s steps(8) infinite !important;",
				"}",
				g("workingHud", "body.easy-working [data-has-accessory]::after") + " {",
				"  content: 'PROCESSING_'; margin-left: 6px;",
				"  font: 600 10px var(--easy-mono); letter-spacing: 0.22em;",
				"  color: var(--easy-cyan); text-shadow: 0 0 8px rgba(0,240,255,0.5);",
				"  animation: cpBlink 1.2s steps(2) infinite;",
				"}",
				g("stamina", "body.easy-working [data-composer-seat]::before") + " {",
				'  content: ""; position: absolute; left: 50%; top: 2px; width: 108px; height: 2px;',
				"  transform: translateX(-50%); pointer-events: none;",
				"  background: linear-gradient(90deg, transparent, var(--easy-cyan) 30%, var(--easy-yellow) 50%, var(--easy-cyan) 70%, transparent);",
				"  background-size: 200% 100%; animation: cpStamina 1.6s linear infinite;",
				"}",

				// ── empty-state flavor line ─────────────────────────────
				g("flavorLine", "[class*='_composerHero']::after") + " {",
				"  content: '— NIGHT CITY LOCAL // 2077 —';",
				"  display: block; margin-top: 10px;",
				"  font: 400 11px var(--easy-mono); letter-spacing: 0.30em;",
				"  color: rgba(0,240,255,0.55);",
				"}",

				// ── code / quote ────────────────────────────────────────
				g("codeStyle", "pre") + " {",
				"  border-left: 2px solid rgba(0,240,255,0.50);",
				"  background: #060a12 !important;",
				"  font-family: var(--easy-mono) !important;",
				"}",
				g("codeStyle", "code") + " { font-family: var(--easy-mono); color: #fcee0a; }",
				g("codeStyle", ":not(pre) > code") + " {",
				"  background: rgba(252,227,0,0.08); color: #fcee0a; padding: 1px 5px;",
				"}",
				g("codeStyle", "blockquote") + " { border-left: 2px solid rgba(252,227,0,0.45); }",

				// ── mission dock ────────────────────────────────────────
				g("missionDock", "[class*='_dock']") + " {",
				"  border-left: 2px solid rgba(252,227,0,0.50) !important;",
				"  background: linear-gradient(90deg, rgba(252,227,0,0.05), transparent 65%) !important;",
				"}",
				g("missionDock", "[class*='_dock'] [class*='_label']") + " {",
				"  font-family: var(--easy-display) !important;",
				"  letter-spacing: 0.14em; color: var(--easy-yellow) !important;",
				"}",
				g("missionDock", "[class*='_dock'] [class*='_label']::before") + " {",
				"  content: '◈ '; color: var(--easy-amber);",
				"}",

				// ── notices ─────────────────────────────────────────────
				"@keyframes cpToastIn {",
				"  0% { opacity: 0; transform: translateX(-14px); }",
				"  100% { opacity: 1; transform: translateX(0); }",
				"}",
				g("notices", "[class*='_notice'], [class*='_toast']") + " {",
				"  position: relative;",
				"  border: 1px solid rgba(252,227,0,0.35) !important;",
				"  border-left: 3px solid var(--easy-yellow) !important;",
				"  background: linear-gradient(90deg, rgba(252,227,0,0.08), rgba(13,19,34,0.95)) !important;",
				"  animation: cpToastIn .28s cubic-bezier(0.2, 0.9, 0.3, 1.2);",
				"}",
				g("errorAlert", "[class*='_noticeError']") + " {",
				"  border-color: rgba(255,0,60,0.50) !important;",
				"  border-left: 3px solid var(--easy-magenta) !important;",
				"  background: linear-gradient(90deg, rgba(255,0,60,0.10), rgba(13,19,34,0.95)) !important;",
				"}",
				g("errorAlert", "[class*='_noticeError']::after") + " {",
				'  content: ""; position: absolute; top: 0; left: 0; right: 0; height: 3px; pointer-events: none;',
				"  background: repeating-linear-gradient(-45deg, rgba(255,0,60,0.85) 0 6px, transparent 6px 12px);",
				"}",
				g("errorAlert", "[class*='_turnErrorTitle']") + " {",
				"  color: #ff3b69 !important; font-family: var(--easy-display) !important; letter-spacing: 0.08em;",
				"}",

				// ── dialogs ─────────────────────────────────────────────
				// Removed, for the same reason as 清宵: `[role='dialog']` also
				// matches DSH's settings dialog (portalled to <body>), so a border
				// and a gradient landed on a wide panel this pack was never meant
				// to paint. The border showed as a stray mark along the panel
				// edge. DSH's own confirm dialogs already read correctly here.

				// ── extra: chamfered chrome ─────────────────────────────
				// The settings dialog is excluded on purpose: the centre keeps
				// its console in the host's own shape, and a notch on every
				// switch track and slider thumb reads as damage there.
				g("chamfer", "button:not(" + SETTINGS_MODAL + " button)") + " {",
				"  clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px);",
				"}",
				g("chamfer", "button:not(" + SETTINGS_MODAL + " button):hover") + " {",
				"  color: var(--easy-yellow); filter: drop-shadow(0 0 6px rgba(252,227,0,0.45));",
				"}",
				g("chamfer", "button:not(" + SETTINGS_MODAL + " button):disabled") + " { filter: none; }",

				// ── extra: focus ring ───────────────────────────────────
				g("focusRing", ":focus-visible") + " {",
				"  outline: 1px solid var(--easy-cyan); outline-offset: 1px;",
				"  box-shadow: 0 0 0 3px rgba(0,240,255,0.22);",
				"}",

				// ── sidebar: chrome ─────────────────────────────────────
				g("sidebarChrome", "[class*='_sidebarCol']") + " { box-shadow: inset -1px 0 0 rgba(0,240,255,0.10); }",
				g("sidebarChrome", "[class*='_sidebarCol'] [class*='footArea']") + " { border-top: 1px solid rgba(252,227,0,0.25); }",
				g("sidebarChrome", "[class*='_sidebarCol'] svg") + " { color: var(--easy-yellow); }",

				// ── extra: EXECUTE hint on the send button ──────────────
				g("executeHint", "[class*='_row'] button[class*='_primary']") + " { position: relative; }",
				g("executeHint", "[class*='_row'] button[class*='_primary']::after") + " {",
				"  content: 'EXECUTE ⏎';",
				"  position: absolute; right: 0; bottom: calc(100% + 8px);",
				"  padding: 2px 8px; white-space: nowrap;",
				"  font: 600 10px var(--easy-mono); letter-spacing: 0.18em;",
				"  color: var(--easy-yellow); background: rgba(6,10,18,0.92);",
				"  border: 1px solid rgba(252,227,0,0.35);",
				"  clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);",
				"  opacity: 0; transform: translateY(3px); transition: opacity .12s, transform .12s;",
				"  pointer-events: none; z-index: 30;",
				"}",
				g("executeHint", "[class*='_row'] button[class*='_primary']:hover::after") + " {",
				"  opacity: 1; transform: translateY(0);",
				"}",
				g("executeHint", "[class*='_row'] button[class*='_primary']:hover") + " {",
				"  text-shadow: -2px 0 rgba(255,0,60,0.90), 2px 0 rgba(0,240,255,0.90);",
				"}",

				// ── extra: stats strip ──────────────────────────────────
				g("statsHud", "[class*='_strip']") + " {",
				"  font-family: var(--easy-mono) !important;",
				"  letter-spacing: 0.08em; color: var(--easy-slate) !important;",
				"}",
				g("statsHud", "[class*='_strip']::before") + " { content: '⟨ '; color: rgba(252,227,0,0.50); }",
				g("statsHud", "[class*='_strip']::after") + " { content: ' ⟩'; color: rgba(252,227,0,0.50); }",

				// ── extra: overlays created by script ───────────────────
				// These are id-scoped rather than guarded: the node only exists
				// while this pack is mounted and its switch is on, which is a
				// tighter condition than a class could express.

				// Below the hub's readout badges (2147483645) so a zoom hint is
				// ── extra: overlays created by script ───────────────────
				// Restored in 0.9.2 with the chip / tips / clock switches. These
				// are id-scoped rather than guarded: the node only exists while
				// this pack is mounted and its switch is on, which is a tighter
				// condition than a class could express.
				"#easy-cp-chip { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 10052;",
				"  max-width: min(64vw, 560px); padding: 4px 12px; pointer-events: none; text-align: center;",
				"  font: 600 11px var(--easy-mono); letter-spacing: 0.16em; background: rgba(6,10,18,0.92);",
				"  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);",
				"  animation: cpChipIn .22s cubic-bezier(0.2, 0.9, 0.3, 1.2); }",
				"#easy-cp-chip.info { color: #00f0ff; box-shadow: inset 0 0 0 1px rgba(0,240,255,0.45), 0 0 12px rgba(0,240,255,0.18); }",
				"#easy-cp-chip.ok { color: #00f5a0; box-shadow: inset 0 0 0 1px rgba(0,245,160,0.45), 0 0 12px rgba(0,245,160,0.18); }",
				"#easy-cp-chip.err { color: #ff3b69; box-shadow: inset 0 0 0 1px rgba(255,0,60,0.50), 0 0 12px rgba(255,0,60,0.20); }",
				"@keyframes cpChipIn { 0% { opacity: 0; transform: translate(-50%, -6px); } 100% { opacity: 1; transform: translate(-50%, 0); } }",

				"#easy-cp-hud { position: fixed; z-index: 10048; pointer-events: none; user-select: none;",
				"  display: flex; align-items: center; gap: 10px; white-space: nowrap;",
				"  transform: translateX(-100%); font: 600 10px var(--easy-mono); }",
				"#easy-cp-hud #easy-cp-clock { color: rgba(0,240,255,0.60); letter-spacing: 0.20em; text-shadow: 0 0 8px rgba(0,240,255,0.35); }",
				"#easy-cp-hud #easy-cp-hex { color: rgba(0,240,255,0.30); letter-spacing: 0.18em; }",

				// Below the hub's readout badges (2147483645) so a zoom hint is
				// never hidden by an ambient effect.
				"#easy-cp-relic { position: fixed; inset: 0; z-index: 2147483640; pointer-events: none;",
				"  background: linear-gradient(0deg, rgba(255,0,60,0.05), transparent 30%, transparent 70%, rgba(0,240,255,0.05)),",
				"    repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0 2px, transparent 2px 9px);",
				"  mix-blend-mode: screen; animation: cpRelic .22s steps(3); }",
				"@keyframes cpRelic {",
				"  0% { transform: translateX(-3px) skewX(-0.4deg); filter: hue-rotate(25deg); }",
				"  50% { transform: translateX(3px) skewX(0.4deg); filter: hue-rotate(-30deg) saturate(1.6); }",
				"  100% { transform: none; filter: none; } }",

				// ── reduced motion ─────────────────────────────────────
				"@media (prefers-reduced-motion: reduce) {",
				"  #easy-cp-relic, #easy-cp-hud, #easy-cp-chip { display: none; }",
				// The status dot is EXCLUDED (decision C.10). This rule is a
				// blanket `*` with `!important`, and 0.001s × 1 iteration on the
				// host's own spinner reads as "frozen" — which is exactly the bug
				// the user reported. Whether the dot spins is the hub's decision
				// via `data-easy-ignore-motion`, not this pack's.
				"  body[data-easy-pack='" + PACK_ID + "'] *:not([data-state='ongoing'], [class*='spinner']) {",
				"    animation-duration: 0.001s !important; animation-iteration-count: 1 !important;",
				"  }",
				"}"
			].join("\n");
		}

		function mount(api, host) {
			const stops = [];
			const push = (disposer) => {
				if (typeof disposer === "function") stops.push(disposer);
			};
			const css = identityCss((key, selector) => api.guard(key, selector));

			const style = document.createElement("style");
			style.id = STYLE_ID;
			style.setAttribute("data-easy-pack-style", PACK_ID);
			style.textContent = css;
			(document.head || document.documentElement).appendChild(style);
			push(() => style.remove());

			const body = document.body;
			const root = document.documentElement;

			// ── dark lock ──────────────────────────────────────────────
			// Borrow, never take over. DSH projects the user's scheme onto
			// `html { color-scheme }` and `body[data-ds-dark-theme]` once per
			// `theme/change` and never re-asserts it, so clearing them on release
			// leaves the whole window in light mode. Releasing therefore means
			// putting the user's scheme back.
			const themeHost = host === null || host === undefined ? null : host.theme;
			const mountScheme = (() => {
				if (root !== null && root.style.colorScheme === "dark") return "dark";
				if (body !== null && body !== undefined && body.hasAttribute("data-ds-dark-theme")) return "dark";
				return "light";
			})();
			const hostScheme = () => {
				try {
					const snapshot = themeHost === null || typeof themeHost.getTheme !== "function"
						? null : themeHost.getTheme();
					const scheme = snapshot === null || snapshot.active === undefined ? null : snapshot.active.colorScheme;
					if (scheme === "light" || scheme === "dark") return scheme;
				} catch (error) { /* theme service unavailable */ }
				return mountScheme;
			};
			const paintScheme = (scheme) => {
				if (root === null || scheme === null) return;
				if (root.style.colorScheme !== scheme) root.style.colorScheme = scheme;
				if (body === null || body === undefined) return;
				const wants = scheme === "dark";
				if (body.hasAttribute("data-ds-dark-theme") === wants) return;
				if (wants) body.setAttribute("data-ds-dark-theme", "");
				else body.removeAttribute("data-ds-dark-theme");
			};
			const syncDarkLock = () => {
				paintScheme(api.get("darkLock") ? "dark" : hostScheme());
			};
			syncDarkLock();
			push(() => paintScheme(hostScheme()));
			if (body !== null && body !== undefined) {
				const observer = new MutationObserver(() => syncDarkLock());
				observer.observe(body, { attributes: true, attributeFilter: ["data-ds-dark-theme"] });
				push(() => observer.disconnect());
			}

			// ── base plate opacity ─────────────────────────────────────
			// One variable drives every stop of the plate so the slider is truly
			// continuous. Below 100% the plate becomes see-through, which is what
			// lets a live wallpaper show through; at 0 the plate is removed
			// entirely rather than drawn fully transparent, so it costs nothing
			// and the wallpaper is pixel-for-pixel untouched.
			function plateGradient(alpha) {
				// Each stop keeps its weight at alpha 1 and scales linearly.
				const fade = (base) => (base * alpha).toFixed(4);
				return [
					"radial-gradient(120% 70% at 12% 0%, rgba(0,240,255," + fade(0.06) + "), transparent 62%)",
					"radial-gradient(90% 60% at 88% 100%, rgba(255,0,60," + fade(0.05) + "), transparent 60%)",
					"linear-gradient(180deg, rgba(5,7,13," + fade(0.96) + "), rgba(8,11,19," + fade(0.98) + ") 70%, rgba(5,7,13," + fade(1) + "))"
				].join(", ");
			}

			const syncPlate = () => {
				// `api.plate` may be absent in a host older than 0.9.1; a pack must
				// degrade to "no plate" rather than throw out of `mount()`.
				const paint = typeof api.plate === "function" ? api.plate : null;
				const clear = typeof api.clearPlate === "function" ? api.clearPlate : () => {};
				if (paint === null) return;
				if (!api.get("plate")) {
					clear();
					return;
				}
				const percent = Number(api.value("plateOpacity"));
				const alpha = (isFinite(percent) ? percent : 100) / 100;
				if (alpha <= 0) {
					clear();
					return;
				}
				paint(plateGradient(alpha));
			};
			syncPlate();
			push(() => {
				if (typeof api.clearPlate === "function") api.clearPlate();
			});

			// ── MiSans ─────────────────────────────────────────────────
			// `@import` must lead its sheet and no selector can gate an at-rule,
			// so it lives in its own node. Offline it simply fails and the
			// fallback stack in --easy-display takes over.
			const syncFonts = () => {
				const existing = document.getElementById(FONT_STYLE_ID);
				if (!api.get("fonts")) {
					if (existing !== null) existing.remove();
					return;
				}
				if (existing !== null || document.head === null) return;
				const node = document.createElement("style");
				node.id = FONT_STYLE_ID;
				node.setAttribute("data-easy-pack-style", PACK_ID);
				node.textContent = [
					"@import url('https://cdn.jsdelivr.net/npm/misans@4.1.0/lib/Normal/MiSans-Regular.min.css');",
					"@import url('https://cdn.jsdelivr.net/npm/misans@4.1.0/lib/Normal/MiSans-Medium.min.css');",
					"@import url('https://cdn.jsdelivr.net/npm/misans@4.1.0/lib/Normal/MiSans-Semibold.min.css');",
					"@import url('https://cdn.jsdelivr.net/npm/misans@4.1.0/lib/Normal/MiSans-Bold.min.css');",
					"body { --dsw-font-family: var(--easy-display); }",
					"h1, h2, h3, h4, button, [class*='logoRow'] { font-family: var(--easy-display); }"
				].join("\n");
				document.head.appendChild(node);
			};
			syncFonts();
			push(() => {
				const node = document.getElementById(FONT_STYLE_ID);
				if (node !== null) node.remove();
			});

			// ── status chip ────────────────────────────────────────────
			// A one-line overlay pinned above the title bar. Restored in 0.9.2.
			// It carries its own `data-easy-fx` so the hub's unmount sweep removes
			// it even if this pack's disposers never run.
			let chipTimer = 0;
			function flashChip(text, tone) {
				if (!api.get("chip")) return;
				let chip = document.getElementById("easy-cp-chip");
				if (chip === null) {
					chip = document.createElement("div");
					chip.id = "easy-cp-chip";
					chip.setAttribute("data-easy-fx", "");
					chip.setAttribute("role", "status");
					(document.body || document.documentElement).appendChild(chip);
				}
				chip.className = tone;
				chip.textContent = text;
				// Restart the entrance animation on a repeat message.
				chip.style.animation = "none";
				void chip.offsetWidth;
				chip.style.animation = "";
				clearTimeout(chipTimer);
				chipTimer = setTimeout(() => {
					const node = document.getElementById("easy-cp-chip");
					if (node !== null) node.remove();
				}, 1700);
			}
			push(() => {
				clearTimeout(chipTimer);
				const node = document.getElementById("easy-cp-chip");
				if (node !== null) node.remove();
			});

			// ── NC TIP rotation ────────────────────────────────────────
			// Reuses the chip, so it needs both switches: `tips` alone would have
			// nothing to draw on.
			let tipTimer = null;
			function stopTips() {
				if (tipTimer === null) return;
				clearInterval(tipTimer);
				tipTimer = null;
			}
			function startTips() {
				if (tipTimer !== null) return;
				if (!api.get("tips") || !api.get("chip")) return;
				flashChip("GIG IN PROGRESS // " + NC_TIPS[0], "info");
				let i = 1;
				tipTimer = setInterval(() => {
					flashChip("GIG IN PROGRESS // " + NC_TIPS[i % NC_TIPS.length], "info");
					i += 1;
				}, 6000);
			}
			push(() => stopTips());

			// ── Night City HUD: clock + hex stream ─────────────────────
			// Docked into the empty right half of the settings bar so it never
			// fights the layout for a corner. Hidden when that bar is missing or
			// too narrow (collapsed sidebar).
			// Adopt a leftover HUD rather than adding a second one with the same
			// id: a remount that overlapped its predecessor would otherwise leave
			// two clocks in the bar. Its children are rebuilt below.
			const existingHud = document.getElementById("easy-cp-hud");
			const hud = existingHud === null ? document.createElement("div") : existingHud;
			if (existingHud !== null) hud.textContent = "";
			hud.id = "easy-cp-hud";
			hud.setAttribute("data-easy-fx", "");
			hud.setAttribute("aria-hidden", "true");
			const hexNode = document.createElement("span");
			hexNode.id = "easy-cp-hex";
			const clockNode = document.createElement("span");
			clockNode.id = "easy-cp-clock";
			hud.append(hexNode, clockNode);
			if (hud.parentNode === null) (document.body || document.documentElement).appendChild(hud);

			const rndByte = () => Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, "0");
			const hexBytes = [rndByte(), rndByte(), rndByte()];
			const paintHex = () => {
				hexNode.textContent = "0x" + hexBytes.join("");
				hexNode.hidden = !api.get("clock");
			};
			const paintClock = () => {
				const d = new Date();
				const p = (n) => String(n).padStart(2, "0");
				clockNode.textContent = p(d.getHours()) + ":" + p(d.getMinutes()) + " NC-TIME";
			};
			const findSettingsBar = () => {
				for (const b of document.querySelectorAll("button")) {
					const label = b.getAttribute("aria-label") || b.title || (b.textContent || "").trim();
					if (label === "设置" || label === "設定" || label.toLowerCase() === "settings") return b;
				}
				return null;
			};
			const dock = () => {
				if (!api.get("clock")) { hud.style.display = "none"; return; }
				const bar = findSettingsBar();
				if (bar === null) { hud.style.display = "none"; return; }
				const r = bar.getBoundingClientRect();
				if (r.width < 170 || r.height === 0) { hud.style.display = "none"; return; }
				hud.style.display = "none";
				hud.style.left = Math.round(r.right - 10) + "px";
				hud.style.bottom = Math.round(window.innerHeight - r.bottom + (r.height - 13) / 2) + "px";
				hud.style.display = "";
			};
			paintHex();
			paintClock();
			dock();
			let hexIdx = 0;
			const hexTimer = setInterval(() => {
				if (document.hidden) return;
				hexIdx = (hexIdx + 1) % hexBytes.length;
				hexBytes[hexIdx] = rndByte();
				paintHex();
			}, 400);
			const clockTimer = setInterval(() => {
				if (!document.hidden) paintClock();
				dock();
			}, 10000);
			const onHudResize = () => dock();
			window.addEventListener("resize", onHudResize);
			// A collapsed/expanded sidebar moves the bar without a window resize.
			const onHudClick = () => setTimeout(dock, 600);
			document.addEventListener("click", onHudClick, true);
			push(() => {
				clearInterval(hexTimer);
				clearInterval(clockTimer);
				window.removeEventListener("resize", onHudResize);
				document.removeEventListener("click", onHudClick, true);
				hud.remove();
			});

			// ── working state, driven by the hub ───────────────────────
			// The centre polls `_pending` once and broadcasts; this pack mirrors
			// that edge into the tab title, the TIP rotation and the chip.
			let workingNow = api.working();
			function syncWorking() {
				const is = api.working();
				if (is === workingNow) {
					if (is) startTips(); else stopTips();
					return;
				}
				workingNow = is;
				if (is) {
					startTips();
				} else {
					stopTips();
					if (api.get("chip")) flashChip("PREEM. // 任务完成", "ok");
				}
				paintTitle();
			}

			// ── tab identity: title + favicon ──────────────────────────
			const origTitle = document.title;
			let titlePinned = false;
			const origFavicon = (() => {
				const link = document.querySelector("link[rel*='icon']");
				return link === null ? null : (link.getAttribute("href") || "");
			})();
			let faviconPinned = false;
			let faviconNode = null;

			function titleBaseText() {
				const custom = String(api.value("tabTitleText") || "").trim();
				return custom === "" ? TITLE_BASE : custom;
			}
			function paintTitle() {
				if (!api.get("tabTitle")) return;
				titlePinned = true;
				document.title = (workingNow ? "▶ NC-JOB // " : "") + titleBaseText();
			}
			function restoreTitle() {
				if (!titlePinned) return;
				titlePinned = false;
				document.title = origTitle;
			}
			function paintFavicon() {
				if (!api.get("favicon")) {
					if (faviconPinned && faviconNode !== null) {
						faviconNode.href = origFavicon === null ? "" : origFavicon;
						faviconPinned = false;
					}
					return;
				}
				if (faviconNode === null) {
					faviconNode = document.querySelector("link[rel*='icon']");
					if (faviconNode === null) {
						faviconNode = document.createElement("link");
						faviconNode.rel = "icon";
						(document.head || document.documentElement).appendChild(faviconNode);
					}
				}
				faviconNode.href = CP_FAVICON;
				faviconPinned = true;
			}
			const syncTabIdentity = () => {
				if (api.get("tabTitle")) paintTitle();
				else restoreTitle();
				paintFavicon();
			};
			syncTabIdentity();
			push(() => {
				restoreTitle();
				if (faviconPinned && faviconNode !== null && origFavicon !== null) faviconNode.href = origFavicon;
			});

			// One character is swapped every 9s so the tab breathes without a
			// terminal glitch.
			const titleTimer = setInterval(() => {
				if (document.hidden) return;
				if (!api.get("tabTitle")) return;
				const base = (workingNow ? "▶ NC-JOB // " : "") + titleBaseText();
				const i = Math.floor(Math.random() * base.length);
				document.title = base.slice(0, i) + GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)] + base.slice(i + 1);
				setTimeout(paintTitle, 160);
			}, 9000);
			push(() => clearInterval(titleTimer));

			// ── ambient Relic interference ─────────────────────────────
			let relicStopped = false;
			let relicNode = null;
			const relicFlick = () => {
				if (relicStopped) return;
				if (api.get("relic") && !document.hidden) {
					if (relicNode === null) {
						relicNode = document.createElement("div");
						relicNode.id = "easy-cp-relic";
						relicNode.setAttribute("data-easy-fx", "");
						relicNode.setAttribute("aria-hidden", "true");
					}
					if (!relicNode.isConnected) (document.body || document.documentElement).appendChild(relicNode);
					setTimeout(() => {
						if (relicNode !== null && relicNode.isConnected) relicNode.remove();
					}, 220);
				}
				setTimeout(relicFlick, 40000 + Math.random() * 30000);
			};
			const relicFirst = setTimeout(relicFlick, 25000 + Math.random() * 20000);
			push(() => {
				relicStopped = true;
				clearTimeout(relicFirst);
				const node = document.getElementById("easy-cp-relic");
				if (node !== null) node.remove();
			});

			// ── live settings ──────────────────────────────────────────
			push(api.subscribe(() => {
				syncDarkLock();
				syncFonts();
				syncPlate();
				syncTabIdentity();
				syncWorking();
				// The clock/HUD and the chip are switch-driven at paint time, so a
				// toggle has to re-evaluate them rather than wait for the next tick.
				paintHex();
				dock();
				if (!api.get("clock")) {
					const node = document.getElementById("easy-cp-hud");
					if (node !== null) node.style.display = "none";
				}
				if (!api.get("chip")) {
					const node = document.getElementById("easy-cp-chip");
					if (node !== null) node.remove();
				}
				if (!api.get("relic")) {
					const node = document.getElementById("easy-cp-relic");
					if (node !== null) node.remove();
				}
			}));

			return () => {
				for (const stop of stops) {
					try { stop(); } catch (error) { /* already torn down */ }
				}
				stops.length = 0;
			};
		}

		const CP_FAVICON = (() => {
			const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>"
				+ "<rect width='32' height='32' fill='#05070d'/>"
				+ "<polygon points='6,3 26,3 29,6 29,26 26,29 3,29 3,6' fill='#fce300'/>"
				+ "<polygon points='10,8 22,8 24,10 24,22 22,24 8,24 8,10' fill='#05070d'/>"
				+ "<rect x='12' y='12' width='8' height='8' fill='#00f0ff'/></svg>";
			return "data:image/svg+xml," + encodeURIComponent(svg);
		})();

		exports.id = PACK_ID;
		exports.name = "赛博朋克";
		exports.en = "CYBERPUNK";
		exports.tagline = "夜之城 · 永不落幕";
		exports.swatches = ["#fce300", "#00f0ff", "#ff003c", "#8fa3c8"];
		exports.groups = GROUPS;
		exports.toggles = TOGGLES;
		exports.sliders = SLIDERS;
		exports.fields = FIELDS;
		exports.mount = mount;

		return module.exports;
	}
});
