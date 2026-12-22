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
		// here is the identity layer only: the yellow/cyan palette, the
		// hazard tape, the glow and hover vocabulary. Everything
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
		//     because DSH never re-asserts a scheme it already projected).
		//
		// Dropped on request (0.36.18): 全局切角, 统计条, 夜之城 TIP, NC 时钟与
		// 数据流, 标签页图标, CRT 扫描线, 状态标语, Relic 干扰. The switches,
		// their rules and their script nodes are gone; 焦点环 and 发送键提示 stay.
		// ════════════════════════════════════════════════════════════════

		const PACK_ID = "cyberpunk";
		const STYLE_ID = "easy-pack-cyberpunk-style";
		const FONT_STYLE_ID = "easy-pack-cyberpunk-fonts";
		// The application frame, not "any element with `_frame` in its class" —
		// same reasoning as 清宵: this build ships eleven `_frame` classes.
		const SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";

		const GROUPS = [
			{ id: "base", label: "底座层", en: "BASE LAYER",
				note: "字体、深色锁定、交互色与键盘焦点环。关掉这一组，夜之城的底子就没了。" },
			{ id: "overlay", label: "叠层与氛围", en: "OVERLAYS",
				note: "盖在所有内容之上的警示条纹、雾光与辉光。" },
			{ id: "sidebar", label: "左侧栏", en: "SIDEBAR",
				note: "会话列表的碎片稀有度、琥珀选中与 Kiroshi 锁定。" },
			{ id: "chat", label: "对话区", en: "COMPOSER & CHAT",
				note: "输入框、主按钮、生成态 HUD、代码块、目标栏与发送键提示。" },
			{ id: "notice", label: "通知与弹窗", en: "NOTICES",
				note: "Toast、错误告警、确认弹窗的外观。" },
			{ id: "motion", label: "任务栏标签页", en: "TASKBAR TAB",
				note: "对浏览器标签页标题的接管。" }
		];

		// 23 switches: the first 21 mirror 清宵 one-for-one, and two more —
		// 焦点环 and 发送键提示 — sit in the same groups 清宵 now keeps them in.
		// `pinBottom` is not here because the centre owns it as a global
		// behaviour.
		const TOGGLES = [
			// ── base ───────────────────────────────────────────────────
			{ key: "fonts", group: "base", label: "MiSans 字体", en: "MISANS FONTS", def: true,
			  desc: "开启后从 jsDelivr 拉 4 个 MiSans 字重接管界面字体；代码仍用本地等宽栈。断网时自动回退系统字体，功能不受影响。" },
			{ key: "darkLock", group: "base", label: "锁定墨色", en: "LOCK INK DARK", def: true,
			  desc: "写死 color-scheme: dark 并回写 data-ds-dark-theme。夜之城是一套近黑底色，浅色模式下黄字会发灰，所以默认锁定。" },
			{ key: "scrollbar", group: "base", label: "滚动条与选区", en: "SCROLLBAR & SELECTION", def: true,
			  desc: "黄色半透明滚动条、黄底文本选区、复选框与单选框的黄强调色。" },
			{ key: "plate", group: "base", label: "夜之城底板", en: "BASE PLATE", def: true,
			  desc: "在应用根节点铺一层近黑底色，让黄字对比更足。用动态壁纸时关掉它，壁纸就能透出来——这层底会盖在壁纸之上，关掉比调低不透明度更彻底。" },
			{ key: "focusRing", group: "base", label: "焦点环", en: "FOCUS RING", def: true,
			  desc: "键盘导航时青色 1px 描边加 3px 光环。可能与宿主自带的焦点环叠成两层。" },

			// ── overlay ────────────────────────────────────────────────
			{ key: "topEdge", group: "overlay", label: "警示条纹", en: "HAZARD TAPE", def: true,
			  desc: "只画在应用外框顶部的那条 3px 黄黑 45° 警示条纹，右上与左下再各一对瞄准括号。" },
			{ key: "headingGlow", group: "overlay", label: "标题辉光", en: "HEADING GLOW", def: true,
			  desc: "一级与二级标题的青色 12px 加黄色 30px 双层文字辉光。" },
			{ key: "logo", group: "overlay", label: "Logo 故障抖动", en: "LOGO GLITCH", def: true,
			  desc: "侧栏 Logo 变黄发光，每 5.5 秒做一次红青分离抖动。" },

			// ── sidebar ────────────────────────────────────────────────
			{ key: "sessionTint", group: "sidebar", label: "会话稀有度配色", en: "RARITY COLORS", def: true,
			  desc: "会话行左侧 2px 竖线按位置循环绿、青、紫、橙。与语义无关，置顶或分组后会跳色。" },
			{ key: "selectedRow", group: "sidebar", label: "选中会话强化", en: "SELECTED ROW", def: true,
			  desc: "选中会话行：琥珀左边加黄色渐变底，内外两层黄光。" },
			{ key: "rowHover", group: "sidebar", label: "Kiroshi 悬停", en: "KIROSHI HOVER", def: true,
			  desc: "悬停未选中的会话行时，一条青色扫描线自上而下扫过，四角出现瞄准括号。" },
			{ key: "sidebarChrome", group: "sidebar", label: "侧栏细节", en: "SIDEBAR CHROME", def: true,
			  desc: "侧栏青色内阴影、底部黄线，Logo 与图标全部染黄。" },

			// ── chat ───────────────────────────────────────────────────
			{ key: "composer", group: "chat", label: "输入框", en: "COMPOSER", def: true,
			  desc: "输入框透明底加黄光标；聚焦时黄色 1px 描边与 18px 黄光。" },
			{ key: "primaryButton", group: "chat", label: "主按钮脉冲", en: "BUTTON PULSE", def: true,
			  desc: "主按钮改成黄底黑字，并每 2.8 秒呼吸一次：内圈黄色实心环，外圈青色柔光。" },
			{ key: "workingHud", group: "chat", label: "生成态 HUD", en: "WORKING HUD", def: true,
			  desc: "生成时把 pending 圆点换成青黄锥形旋转，并追加 PROCESSING_ 闪烁标签。" },
			{ key: "progressBar", group: "chat", label: "体力条", en: "STAMINA BAR", def: true,
			  desc: "生成时在输入框上方加一条 108×2px 的青黄流光。" },
			{ key: "emptyLine", group: "chat", label: "空状态风味文本", en: "FLAVOR LINE", def: true,
			  desc: "空状态下那行「— NIGHT CITY LOCAL // 2077 —」的界面文案。" },
			{ key: "codeBlock", group: "chat", label: "代码块造型", en: "CODE BLOCKS", def: true,
			  desc: "代码块切角加左侧青边、行内代码黄字、引用块黄边。" },
			{ key: "missionDock", group: "chat", label: "目标栏", en: "MISSION DOCK", def: true,
			  desc: "目标栏黄色渐变底、菱形前缀与 0.14em 字距。" },
			{ key: "sendHint", group: "chat", label: "发送键提示", en: "EXECUTE HINT", def: true,
			  desc: "发送键悬停浮出「EXECUTE ⏎」小标签，同时做红青 RGB 分离。" },

			// ── notice ─────────────────────────────────────────────────
			{ key: "notices", group: "notice", label: "通知与 Toast", en: "NOTICES", def: true,
			  desc: "通知与 Toast 换黄框切角、黄到深蓝渐变底，并从左侧滑入。" },
			{ key: "errorAlert", group: "notice", label: "错误告警", en: "ERROR ALERT", def: true,
			  desc: "错误通知改红边红纹，与普通通知一眼分得开。" },

			// ── motion ─────────────────────────────────────────────────
			{ key: "tabTitle", group: "motion", label: "标签页标题", en: "TAB TITLE", def: true,
			  desc: "接管浏览器标签页的标题文字；模型思考时的前缀可在下方「生成中标签文字」自定义。" }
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
			  desc: "标签页显示的标题。留空则恢复默认。" },
			{ key: "tabTitleWorking", group: "motion", label: "生成中标签文字", en: "WORKING TITLE",
			  def: "▶ NC-JOB // ", maxLength: 48, placeholder: "▶ NC-JOB // ",
			  desc: "模型思考时在标签页标题前显示的文字，包含分隔符。留空则不加前缀。" }
		];

		const TITLE_BASE = "DSH // NC-TERMINAL";
		const GLITCH_CHARS = "▓▒░#%@&$";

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
				// Fixed-strength surface plates for AccountMenu and the settings panel:
				// same cyan/red corner glows and near-black base as the full-screen
				// plate, with a compact boost for the small menu. Light values keep the
				// same hue family when the dark lock is released.
				"  --easy-surface-base: #05070d;",
				"  --easy-surface-plate: radial-gradient(120% 70% at 12% 0%, rgba(0,240,255,0.06), transparent 62%), radial-gradient(90% 60% at 88% 100%, rgba(255,0,60,0.05), transparent 60%), linear-gradient(180deg, rgba(5,7,13,0.97), rgba(8,11,19,0.99) 70%, rgba(5,7,13,1));",
				"  --easy-surface-menu-plate: radial-gradient(130% 90% at 10% 0%, rgba(0,240,255,0.12), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(255,0,60,0.10), transparent 64%), linear-gradient(180deg, rgba(5,7,13,0.985), rgba(8,11,19,1) 80%);",
				// The skeleton defaults the rest to DSH's semantic colours; a pack
				// that left them alone would mix a neutral fill and a stock error
				// red into an otherwise night-city console, so they are stated.
				"  --easy-fill-1: rgba(0,240,255,0.05); --easy-fill-2: rgba(0,240,255,0.13);",
				"  --easy-danger: #ff003c;",
				"  --easy-mono: 'SF Mono', 'JetBrains Mono', Consolas, 'Liberation Mono', Menlo, 'PingFang SC', 'Microsoft YaHei';",
				// Code text and the empty-state line read at one fixed
				// luminance on every pack (0.5 / 0.25); hue stays this pack's own.
				"  --easy-code-ink: #cbbf02;",
				"  --easy-empty-ink: #0098a1;",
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

				// ── hazard tape along the window's top edge ─────────────
				// Same reasoning as 清宵's sweep: the paint lives on #root so the
				// host's caption row keeps its own ::before. The corner brackets
				// hang off the right panel (this build has no `_detailsCol`).
				g("topEdge", "#root") + " { position: relative; }",
				g("topEdge", "#root::before") + " {",
				'  content: ""; position: fixed; top: 0; left: 0; right: 0; height: 3px;',
				"  z-index: 90; pointer-events: none; opacity: 0.55;",
				"  background: repeating-linear-gradient(-45deg, rgba(252,227,0,0.85) 0 7px, transparent 7px 14px);",
				"}",
				g("topEdge", "[class*='_rightbarCol']") + " { position: relative; }",
				// The brackets paint only while the right column is open. Closed, the
				// column is a zero-width track and these two 16px boxes at `left: 10px`
				// hang 28px past the frame's right edge — and the frame is
				// `overflow: hidden`, which still scrolls programmatically, so that
				// overflow gave the shell 28px of horizontal slack. Any scrollLeft
				// written into it (focus, scrollIntoView) shifts every column left and
				// nothing resets it: measured, scrollLeft=28 put the sidebar at
				// left:-28px and it stayed there after switching sessions. Gating on
				// the frame's own `data-rightbar-collapsed` removes the slack without
				// changing what the open panel looks like.
				g("topEdge", "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::after") + " {",
				'  content: ""; position: absolute; top: 10px; right: 10px;',
				"  width: 16px; height: 16px; pointer-events: none;",
				"  border-top: 2px solid rgba(252,227,0,0.60);",
				"  border-right: 2px solid rgba(252,227,0,0.60);",
				"}",
				g("topEdge", "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::before") + " {",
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
				g("logo", "[class*='logoRow']") + " {",
				"  font-family: var(--easy-display);",
				"  color: var(--easy-yellow) !important;",
				"  letter-spacing: 0.04em;",
				"  text-shadow: 0 0 14px rgba(252,227,0,0.35);",
				"  animation: cpLogoGlitch 5.5s infinite steps(1);",
				"}",
				g("logo", "[class*='logoRow'] svg, [class*='logoRow'] path") + " { color: var(--easy-yellow); }",

				// ── sidebar rows ────────────────────────────────────────
				g("sessionTint", "[class*='_sessionRow']") + " {",
				"  position: relative; border-radius: 2px !important;",
				"  border-left: 2px solid rgba(143,163,200,0.25);",
				"  transition: border-color .15s, filter .15s;",
				"}",
				g("sessionTint", "[class*='_sessionRow']:nth-child(5n+2)") + " { border-left-color: rgba(61,255,190,0.40); }",
				g("sessionTint", "[class*='_sessionRow']:nth-child(5n+3)") + " { border-left-color: rgba(0,240,255,0.40); }",
				g("sessionTint", "[class*='_sessionRow']:nth-child(5n+4)") + " { border-left-color: rgba(190,80,255,0.40); }",
				g("sessionTint", "[class*='_sessionRow']:nth-child(5n+5)") + " { border-left-color: rgba(255,140,0,0.45); }",
				g("sessionTint", "[class*='_sessionRow']:hover") + " { filter: drop-shadow(0 0 4px rgba(0,240,255,0.25)); }",

				// The selected row is matched on `aria-selected` and `.is-active`,
				// the two markers this build actually sets — the original plugin
				// looked for a `_selected` class that only exists on one of them.
				g("selectedRow", "[class*='_sessionRow'][aria-selected='true'], [class*='_sessionRow'].is-active") + " {",
				"  border-left: 2px solid var(--easy-amber) !important;",
				"  background: linear-gradient(90deg, rgba(252,227,0,0.10), rgba(252,227,0,0.02)) !important;",
				"  box-shadow: inset 0 0 12px rgba(252,227,0,0.06), 0 0 10px rgba(252,227,0,0.18);",
				"}",

				// The selected row's *title*, in this pack's own vocabulary rather
				// than 清宵's jade tint: brand yellow for the word, plus the 1px
				// red/cyan split the logo glitch and the EXECUTE hint already use.
				// Their split runs at 0.90 alpha because it flashes for an instant;
				// this one is read continuously, so it is a third of that — enough
				// to register as chromatic aberration, not enough to blur a 12px
				// glyph. The yellow glow matches the logo's, stepped down from 14px
				// to 10px for the smaller type.
				//
				// Rides `selectedGlow`: the title is part of what "this row is
				// selected" looks like, and a second switch would let a user paint
				// half a state.
				//
				// The rule keys on the pack alone — no palette condition. A gate on
				// `body[data-ds-dark-theme]` left the colouring dormant whenever the
				// host sat in a light theme with 墨色锁 released, which read as "the
				// switch does nothing". The palette is this pack's own claim: it
				// ships a dark lock, and a user who unlocks the scheme is opting
				// into the character's colours anyway. #fce300 on white is about
				// 1.2:1, so that combination is a deliberate trade, not an oversight.
				g("selectedRow", "[class*='_sessionRow'][aria-selected='true'] [class*='_title'], [class*='_sessionRow'].is-active [class*='_title']") + " {",
				"  color: var(--easy-yellow) !important;",
				"  text-shadow: -1px 0 rgba(255,0,60,0.35), 1px 0 rgba(0,240,255,0.35), 0 0 10px rgba(252,227,0,0.30);",
				"}",

				"@keyframes cpKiroshi { 0% { top: 0; opacity: 0; } 10% { opacity: 1; } 90% { opacity: 1; } 100% { top: 100%; opacity: 0; } }",
				g("rowHover", "[class*='_sessionRow']::before") + " {",
				'  content: ""; position: absolute; left: 0; right: 0; top: 0; height: 1px; z-index: 6;',
				"  pointer-events: none; opacity: 0;",
				"  background: linear-gradient(90deg, transparent, rgba(0,240,255,0.85), transparent);",
				"}",
				g("rowHover", "[class*='_sessionRow']:hover::before") + " { animation: cpKiroshi 1.5s linear infinite; }",
				g("rowHover", "[class*='_sessionRow']:not([aria-selected='true']):not(.is-active):hover") + " {",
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
				// A box-shadow ring, not `filter: drop-shadow`. Measured on the
				// host's real 32px button over the pack's near-black plate:
				// drop-shadow has no zero-blur step, so its halo starts fading at
				// the very first pixel outside the edge (lift 31 → 25 → 21 → 15 …
				// with no break), which reads as a smudge rather than a ring, and
				// its 3px peak was ~30% dimmer than 清宵's. A `0 0 0 Npx` spread
				// gives a hard inner boundary — the lift drops 41 → 12 at 3px in
				// 清宵 — and that step is what the eye reads as a rim. Outer halo
				// is cyan so the two packs stay distinguishable: 清宵 breathes one
				// jade colour, Night City breathes yellow inside cyan.
				"@keyframes cpPulse {",
				"  0%, 100% { box-shadow: 0 0 0 0 rgba(252,227,0,0), 0 0 0 rgba(0,240,255,0); }",
				"  50% { box-shadow: 0 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(0,240,255,0.28); }",
				"}",
				g("primaryButton", "[data-composer-seat] button[class*='_primary']") + " {",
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
				g("progressBar", "body.easy-working [data-composer-seat]::before") + " {",
				'  content: ""; position: absolute; left: 50%; top: 2px; width: 108px; height: 2px;',
				"  transform: translateX(-50%); pointer-events: none;",
				"  background: linear-gradient(90deg, transparent, var(--easy-cyan) 30%, var(--easy-yellow) 50%, var(--easy-cyan) 70%, transparent);",
				"  background-size: 200% 100%; animation: cpStamina 1.6s linear infinite;",
				"}",

				// ── empty-state flavor line ─────────────────────────────
				g("emptyLine", "[class*='_composerHero']::after") + " {",
				"  content: '— NIGHT CITY LOCAL // 2077 —';",
				"  display: block; margin-top: 10px;",
				"  font: 500 13px var(--easy-mono); letter-spacing: 0.34em;",
				"  color: var(--easy-empty-ink);",
				"}",

				// ── code / quote ────────────────────────────────────────
				g("codeBlock", "pre") + " {",
				"  border-left: 2px solid rgba(0,240,255,0.50);",
				"  background: #060a12 !important;",
				"  font-family: var(--easy-mono) !important;",
				"}",
				g("codeBlock", "code") + " { font-family: var(--easy-mono); color: var(--easy-code-ink); }",
				g("codeBlock", ":not(pre) > code") + " {",
				"  background: rgba(252,227,0,0.08); color: var(--easy-code-ink); padding: 1px 5px;",
				"}",
				g("codeBlock", "blockquote") + " { border-left: 2px solid rgba(252,227,0,0.45); }",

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

				// ── extra: focus ring ───────────────────────────────────
				g("focusRing", ":focus-visible") + " {",
				"  outline: 1px solid var(--easy-cyan); outline-offset: 1px;",
				"  box-shadow: 0 0 0 3px rgba(0,240,255,0.22);",
				"}",

				// ── sidebar: chrome ─────────────────────────────────────
				g("sidebarChrome", "[class*='_sidebarCol']") + " { box-shadow: inset -1px 0 0 rgba(0,240,255,0.10); }",
				g("sidebarChrome", "[class*='_sidebarCol'] [class*='footArea']") + " { border-top: 1px solid rgba(252,227,0,0.25); }",
				g("sidebarChrome", "[class*='_sidebarCol'] svg") + " { color: var(--easy-yellow); }",

				// ── extra: EXECUTE hint beside the send button ──────────
				// It used to hang 8px above the button, which is exactly where
				// the host's own tooltip lands (`side: top`, `delayMs: 500`).
				// The bubble faded in for ~120ms, then the tooltip covered it,
				// so the feature read as broken. It now sits to the LEFT of the
				// button, vertically centred, and only while that button is
				// hovered — `:has()` keeps it off every other row in the app
				// (settings rows, job rows, schedule rows all carry `_row`).
				g("sendHint", "[class*='_row']:has(button[class*='_primary'])") + " { position: relative; }",
				g("sendHint", "[class*='_row']:has(button[class*='_primary'])::after") + " {",
				"  content: 'EXECUTE ⏎';",
				"  position: absolute; right: 48px; top: 50%;",
				"  padding: 2px 8px; white-space: nowrap;",
				"  font: 600 10px var(--easy-mono); letter-spacing: 0.18em;",
				"  color: var(--easy-yellow); background: rgba(6,10,18,0.92);",
				"  border: 1px solid rgba(252,227,0,0.35);",
				"  clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);",
				"  opacity: 0; transform: translate(6px, -50%); transition: opacity .12s, transform .12s;",
				"  pointer-events: none; z-index: 30;",
				"}",
				g("sendHint", "[class*='_row']:has(button[class*='_primary']:hover)::after") + " {",
				"  opacity: 1; transform: translate(0, -50%);",
				"}",
				g("sendHint", "[class*='_row'] button[class*='_primary']:hover") + " {",
				"  text-shadow: -2px 0 rgba(255,0,60,0.90), 2px 0 rgba(0,240,255,0.90);",
				"}",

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

			// ── working state, driven by the hub ───────────────────────
			// The centre polls `_pending` once and broadcasts; this pack mirrors
			// that edge into the tab title.
			let workingNow = api.working();
			function syncWorking() {
				const is = api.working();
				if (is === workingNow) return;
				workingNow = is;
				paintTitle();
			}

			// ── tab identity: title ────────────────────────────────────
			const origTitle = document.title;
			let titlePinned = false;

			function titleBaseText() {
				const custom = String(api.value("tabTitleText") || "").trim();
				return custom === "" ? TITLE_BASE : custom;
			}

			// The working prefix lives in this pack's own settings; preserve trailing
			// spaces because they are the separator between the prefix and the title.
			function titleWorking() {
				const custom = String(api.value("tabTitleWorking") || "");
				return custom.trim() === "" ? "" : custom;
			}
			function paintTitle() {
				if (!api.get("tabTitle")) return;
				titlePinned = true;
				document.title = (workingNow ? titleWorking() : "") + titleBaseText();
			}
			function restoreTitle() {
				if (!titlePinned) return;
				titlePinned = false;
				document.title = origTitle;
			}
			const syncTabIdentity = () => {
				if (api.get("tabTitle")) paintTitle();
				else restoreTitle();
			};
			syncTabIdentity();
			push(() => { restoreTitle(); });

			// One character is swapped every 9s so the tab breathes without a
			// terminal glitch.
			const titleTimer = setInterval(() => {
				if (document.hidden) return;
				if (!api.get("tabTitle")) return;
				const base = (workingNow ? titleWorking() : "") + titleBaseText();
				const i = Math.floor(Math.random() * base.length);
				document.title = base.slice(0, i) + GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)] + base.slice(i + 1);
				setTimeout(paintTitle, 160);
			}, 9000);
			push(() => clearInterval(titleTimer));

			// ── live settings ──────────────────────────────────────────
			push(api.subscribe(() => {
				syncDarkLock();
				syncFonts();
				syncPlate();
				syncTabIdentity();
				syncWorking();
			}));

			return () => {
				for (const stop of stops) {
					try { stop(); } catch (error) { /* already torn down */ }
				}
				stops.length = 0;
			};
		}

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
