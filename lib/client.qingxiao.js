window.__ModuleLoader__.load({
	id: "dsh-easy-style",
	chunk: "client.qingxiao.js",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		// ════════════════════════════════════════════════════════════════
// 清宵 · 尘外客 —— the first Easy character pack.
		//
		// A pack owns exactly what makes a character *that character*: the
		// palette, the identity CSS layer, the motion, the sound and the
// switches a user might want to turn off. Everything structural — zoom, layout, readout badges, the settings shell, the system
// integration — belongs to the theme centre (`lib/client.js`).
		//
		// To add a character, copy this file, change the palette block, the
		// CSS body and the copy, then add one roster row in the centre. None
		// of the hub needs to change.
		//
		// Two contracts the hub relies on:
		//   · every rule is built with `api.guard(key, selector)`, so the
		//     switch for that key turns the rule off with a body class and two
		//     packs can never collide on a class name;
		//   · anything this pack appends to the page carries `data-easy-fx` so
		//     the hub can sweep it on unmount, and anything that animates also
		//     carries `data-easy-motion`, which the shared reduced-motion guard
		//     already covers. Since 0.5.5 the pack only appends stylesheets —
		//     the boot overlay that used to live here is gone — but the sweep
		//     contract stands for whatever comes next.
		// ════════════════════════════════════════════════════════════════

		const PACK_ID = "qingxiao";
		const STYLE_ID = "easy-pack-qingxiao-style";
		const FONT_STYLE_ID = "easy-pack-qingxiao-fonts";
		// The application frame, not "any element with `_frame` in its class".
		// `_sidebarCol` is unique to the shell frame's CSS module in this build,
		// and `:has()` pins the frame without depending on the hashed prefix
		// (`mP3x-q_`), which changes whenever the host rebuilds.
		const SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";

		const GROUPS = [
			{ id: "base", label: "底座层", en: "BASE LAYER",
				note: "字体、造型、底板与全局交互色。关掉这一组，清宵的底子就没了。" },
			{ id: "overlay", label: "叠层与氛围", en: "OVERLAYS",
				note: "盖在所有内容之上的宣纸纹理与剑光。" },
			{ id: "sidebar", label: "左侧栏", en: "SIDEBAR",
				note: "会话列表的剑穗配色、墨青选中与侧栏外框。" },
			{ id: "chat", label: "对话区", en: "COMPOSER & CHAT",
				note: "输入框、主按钮、运功态符文、代码卷轴与目标栏。" },
			{ id: "notice", label: "通知与弹窗", en: "NOTICES",
				note: "Toast、错误告警、确认弹窗的外观。" },
			{ id: "motion", label: "任务栏标签页", en: "TASKBAR TAB",
				note: "对浏览器标签页标题的接管。" }
		];

		const TOGGLES = [
			{ key: "fonts", group: "base", label: "标题宋体", en: "SERIF HEADINGS", def: true,
			  desc: "标题、分组名与 Logo 换成系统自带的宋体/思源宋体栈。不联网、不加载任何字体文件；机器上没有宋体时会回退到默认无衬线。" },
			{ key: "darkLock", group: "base", label: "锁定墨色", en: "LOCK INK DARK", def: true,
			  desc: "写死 color-scheme: dark 并回写 data-ds-dark-theme。清宵是一套墨色调，浅色模式下对比会偏低，所以默认锁定。" },
			{ key: "plate", group: "base", label: "宣纸底纹", en: "PAPER GRAIN", def: true,
			  desc: "在应用根节点叠一层极淡的宣纸纤维与两团青雾。下方的「底纹不透明度」控制它压住壁纸的程度，用着动态壁纸时可以调低甚至关掉。" },
			{ key: "scrollbar", group: "base", label: "滚动条与选区", en: "SCROLLBAR & SELECTION", def: true,
			  desc: "青玉半透明滚动条、玉色文本选区、复选框与单选框的青强调色。" },
			{ key: "focusRing", group: "base", label: "玉色焦点环", en: "JADE FOCUS RING", def: true,
			  desc: "键盘导航时用一圈青玉细线加 4px 玉晕替代宿主自带的焦点框。校验失败的控件（aria-invalid）仍归宿主，避免盖掉红色的错误提示。" },

			{ key: "topEdge", group: "overlay", label: "剑气横扫", en: "SWORD SWEEP", def: true,
			  desc: "只画在应用外框顶部的那条 2px 青白细线，每 8 秒自左向右扫过一次，像一柄剑掠过窗口边缘。" },
			{ key: "headingGlow", group: "overlay", label: "标题微光", en: "HEADING GLOW", def: true,
			  desc: "一级与二级标题的青玉 12px 微光加 28px 金辉。" },
			{ key: "logo", group: "overlay", label: "Logo 月相", en: "LOGO AURA", def: true,
			  desc: "侧栏 Logo 转为玉色，并以 7 秒周期做一次极缓慢的明暗呼吸。" },

			{ key: "sessionTint", group: "sidebar", label: "剑穗配色", en: "TASSEL COLORS", def: true,
			  desc: "会话行左侧 2px 竖线按位置循环青、玉、金、粉。与语义无关，置顶或分组后会跳色。" },
			{ key: "selectedRow", group: "sidebar", label: "选中会话强化", en: "SELECTED ROW", def: true,
			  desc: "选中会话行：金色左边加墨青渐变底，内外两层淡青光。" },
			{ key: "rowHover", group: "sidebar", label: "剑光锁定", en: "BLADE HOVER", def: true,
			  desc: "悬停未选中的会话行时，一条青色剑光自上而下扫过。" },
			{ key: "sidebarChrome", group: "sidebar", label: "侧栏细节", en: "SIDEBAR CHROME", def: true,
			  desc: "侧栏外框本身：右缘一道玉色内阴影作分隔，底部区域上方压一条金色细线，栏内图标与 Logo 一并染玉。" },

			{ key: "composer", group: "chat", label: "输入框（砚台）", en: "COMPOSER", def: true,
			  desc: "输入框透明底加玉色光标；聚焦时青玉 1px 描边与 18px 光晕。" },
			{ key: "primaryButton", group: "chat", label: "主按钮呼吸", en: "BUTTON BREATH", def: true,
			  desc: "主按钮改成玉底墨字，并每 3.2 秒呼吸一次青光。" },
			{ key: "workingHud", group: "chat", label: "运功态 HUD", en: "WORKING HUD", def: true,
			  desc: "生成时把 pending 圆点换成青铜色旋转符环，并追加「运功中」等宽标签。" },
			{ key: "progressBar", group: "chat", label: "剑气条", en: "QI BAR", def: true,
			  desc: "生成时在输入框上方加一条 108×2px 的青金流光。" },
			{ key: "emptyLine", group: "chat", label: "空状态诗句", en: "EMPTY VERSE", def: true,
			  desc: "空状态下那行「— 尘外客 · 剑心通明 —」的界面文案。" },
			{ key: "codeBlock", group: "chat", label: "代码卷轴", en: "CODE SCROLL", def: true,
			  desc: "代码块切角加左侧青边、行内代码玉色、引用块金边。" },
			{ key: "missionDock", group: "chat", label: "剑令目标栏", en: "MISSION DOCK", def: true,
			  desc: "目标栏金青渐变底、菱形前缀与 0.14em 字距。" },
			{ key: "sendHint", group: "chat", label: "出剑提示", en: "SEND HINT", def: true,
			  desc: "悬停发送键时，按钮左侧浮出「出剑 ⏎」小牌，牌面里有一道青金剑光自左掠向右侧。元素沿用剑气条与剑光的渐变，不新增任何节点。" },

			{ key: "notices", group: "notice", label: "通知与 Toast", en: "NOTICES", def: true,
			  desc: "通知与 Toast 换青边切角、青到深墨渐变底，并从左侧滑入。" },
			{ key: "errorAlert", group: "notice", label: "错误告警", en: "ERROR ALERT", def: true,
			  desc: "错误通知改赤边赤纹，与普通通知一眼分得开。" },

			{ key: "tabTitle", group: "motion", label: "标签页标题", en: "TAB TITLE", def: true,
			  desc: "接管浏览器标签页的标题文字，并在生成中自动加「运功中 // 」前缀。" }
		];

		// Continuous settings the hub renders as sliders inside their group.
		const SLIDERS = [
		// `def: 0` since 0.25.0, on the 5% grid so the slider can hold it
		// exactly — a default the control cannot reach would paint one value
		// and report another. 0 means the pack draws no paper at all: the
		// wallpaper, if any, is seen unmodified, and with no wallpaper the
		// stock background shows through. Raise it to bring the ink back.
			{ key: "plateOpacity", group: "base", label: "底板不透明度", en: "PLATE OPACITY",
			  def: 0, min: 0, max: 100, step: 5, unit: "%",
			  format: (value) => value + "%",
			  desc: "宣纸底纹压住壁纸的程度。默认 0%，不画底纹；拖到 100% 是不透明的原样。" }
		];

		// Free-text settings, also rendered by the hub.
		const FIELDS = [
			{ key: "tabTitleText", group: "motion", label: "标签页标题文字", en: "TAB TITLE TEXT",
			  def: "DSH // 尘外客", maxLength: 48, placeholder: "DSH // 尘外客",
			  desc: "标签页显示的标题。留空则恢复默认。" }
		];

		const TITLE_BASE = "DSH // 尘外客";

		// ── the identity stylesheet ────────────────────────────────────
		// Colour lives in the custom properties below; a new character should
		// be able to reach a convincing look by changing nothing else.
		function identityCss(g) {
			return [
				// palette — the hub's token skeleton, re-inked for this character
				'body[data-easy-pack="' + PACK_ID + '"] {',
				"  --easy-ink: #08161f;",
				"  --easy-cyan: #7fe3f0; --easy-jade: #c8ecdf; --easy-gold: #d9b46a;",
				"  --easy-gold-lt: #f0d79a; --easy-paper: #f2efe6; --easy-blossom: #f2b8c6;",
				"  --easy-text: #dfeaf5; --easy-text-dim: #8ba3bd;",
				"  --easy-line: rgba(127,227,240,0.20); --easy-line-strong: rgba(127,227,240,0.42);",
				"  --easy-accent: #7fe3f0; --easy-accent-3: #d9b46a;",
				"  --easy-panel: rgba(8,22,31,0.72); --easy-panel-2: rgba(6,16,25,0.94);",
				// Fixed-strength surface plates for the portalled AccountMenu card and
				// settings panel: same paper palette as the full-screen plate, tuned so
				// the small menu keeps visible corner glows. Independent of the global
				// plate opacity; the light pair below protects host-dark text when the
				// ink lock is released.
				"  --easy-surface-base: #061019;",
				"  --easy-surface-plate: radial-gradient(120% 70% at 12% 0%, rgba(30,111,168,0.16), transparent 62%), radial-gradient(90% 60% at 88% 100%, rgba(200,236,223,0.10), transparent 60%), linear-gradient(180deg, rgba(8,22,31,0.97), rgba(6,16,25,0.99) 70%, rgba(6,16,25,1));",
				"  --easy-surface-menu-plate: radial-gradient(130% 90% at 10% 0%, rgba(30,111,168,0.24), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(200,236,223,0.16), transparent 64%), linear-gradient(180deg, rgba(8,22,31,0.985), rgba(6,16,25,1) 80%);",
				// The remaining skeleton tokens default to DSH's semantic colours.
				// A character that left them alone would mix a neutral fill and a
				// red error state into an otherwise ink-coloured console, so 清宵
				// states them too — this is what makes a pack self-sufficient.
				"  --easy-fill-1: rgba(127,227,240,0.06); --easy-fill-2: rgba(127,227,240,0.14);",
				"  --easy-danger: #f0728d;",
				// 清宵's own display face. The hub no longer ships a serif token
				// (its console is sans now), so this is pack-private: a character
				// may bring its own typography without imposing it on the hub.
				"  --qx-serif: 'Source Han Serif SC', 'Noto Serif CJK SC', 'Songti SC', 'SimSun', 'STSong', Georgia, serif;",
				"  --easy-mono: 'SF Mono', 'JetBrains Mono', Consolas, 'Liberation Mono', Menlo, 'PingFang SC', 'Microsoft YaHei';",
				"}",
				// signature: a rim light that follows the character without painting
				// over the host's own colour tokens. Scoped to the shell frame for
				// the same reason as the sweep below — a substring match would draw
				// a rim around every nested panel.
				'body[data-easy-pack="' + PACK_ID + '"] ' + SHELL_FRAME + ' {',
				"  box-shadow: inset 0 0 0 1px rgba(127,227,240,0.10);",
				"}",

				// ── base plate ──────────────────────────────────────────
				// The plate is NOT `body { background-image }`. When `<html>` has no
				// background — which the wallpaper plugin requires — a body
				// background propagates to the canvas and paints BEHIND the
				// wallpaper element, so the plate is invisible while a wallpaper is
				// on. Measured: magenta plate + cyan wallpaper came out cyan.
				//
				// The pack therefore paints `api.plate(css)`, which is a fixed
				// element at z-index 0: above the wallpaper (-2), below the panels.
				// `#root` stays transparent so the host's own fill cannot cover it.
				g("plate", "#root") + " { background: transparent !important; }",

				// ── scrollbar / selection ───────────────────────────────
				// Scoped to the app shell, NOT `*`. A universal scrollbar rule also
				// reaches DSH's own dialogs, and an 8px thumb in a narrow settings
				// nav reads as a stray dot pinned to the panel's edge. The shell
				// frame is the only surface this pack is meant to paint.
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar") + " { width: 8px; height: 8px; }",
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar-track") + " { background: transparent; }",
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar-thumb") + " { background: rgba(127,227,240,0.22); border-radius: 0; }",
				g("scrollbar", "[class*='_frame'] ::-webkit-scrollbar-thumb:hover") + " { background: rgba(127,227,240,0.42); }",
				g("scrollbar", "::selection") + " { background: rgba(127,227,240,0.26); color: #ffffff; }",
				g("scrollbar", "input[type='checkbox'], input[type='radio']") + " { accent-color: var(--easy-cyan); }",

				// ── focus ring ──────────────────────────────────────────
				// A *replacement*, not a stack — that difference is why 清宵 can
				// carry this again at all: the feature was dropped in v0.5.1
				// because two rings on one control read as a bug. Here the host's
				// own outline is switched off and a jade ring takes its place.
				//
				// `[aria-invalid]` is left to the host: a red error ring is
				// information, and painting jade over it would hide the error.
				g("focusRing", ":focus-visible:not([aria-invalid])") + " {",
				"  outline: none !important;",
				"  box-shadow: 0 0 0 1px var(--easy-cyan), 0 0 0 4px rgba(127,227,240,0.16);",
				"}",

				// ── sword light sweep ───────────────────────────────────
				// Scope: the application frame ONLY — the top edge of the window,
				// not the top edge of every panel.
				//
				// `[class*='_frame']` is a substring match, and this DSH build
				// ships eleven distinct `_frame` classes: the shell frame plus
				// chat, attachment, subagent and document-preview frames. The
				// sweep used to paint on all of them, so it read as a stripe
				// across the conversation instead of a light along the window
				// rim. `_sidebarCol` exists exactly once in the whole build and
				// only inside the shell frame, so `:has()` pins it down.
				//
				// The paint goes on `#root`, not on the frame: on Windows the
				// host already owns `.frame::before` for its caption row, and a
				// second `::before` on the same element replaces it — the title
				// bar lost its background whenever this switch was on.
				"@keyframes qxSweep {",
				"  0% { transform: translateX(-60%) scaleX(0.06); opacity: 0; }",
				"  12% { opacity: 1; }",
				"  55% { transform: translateX(40%) scaleX(1); opacity: 1; }",
				"  100% { transform: translateX(120%) scaleX(0.06); opacity: 0; }",
				"}",
				// Only the shell frame carries a `_sidebarCol` child, so this is
				// one element on any DSH build that still has a shell. Guarded
				// like every other rule, so the switch removes it too.
				g("topEdge", SHELL_FRAME) + " { position: relative; }",
				g("topEdge", "#root") + " { position: relative; }",
				g("topEdge", "#root::before") + " {",
				'  content: ""; position: fixed; top: 0; left: 0; right: 0; height: 2px; z-index: 90;',
				"  pointer-events: none; transform-origin: 50% 50%;",
				"  background: linear-gradient(90deg, transparent, rgba(200,236,223,0.85) 24%, #ffffff 50%, rgba(127,227,240,0.85) 76%, transparent);",
				"  box-shadow: 0 0 18px 2px rgba(127,227,240,0.55);",
				"  animation: qxSweep 8s cubic-bezier(0.25, 0.6, 0.3, 1) infinite;",
				"}",

				// ── headings ────────────────────────────────────────────
				g("headingGlow", "h1, h2") + " {",
				"  text-shadow: 0 0 12px rgba(127,227,240,0.26), 0 0 28px rgba(217,180,106,0.14);",
				"}",

				// ── logo ────────────────────────────────────────────────
				"@keyframes qxLogoBreath {",
				"  0%, 100% { filter: drop-shadow(0 0 0 rgba(127,227,240,0)); opacity: 1; }",
				"  50% { filter: drop-shadow(0 0 10px rgba(127,227,240,0.55)); opacity: 0.86; }",
				"}",
				g("logo", "[class*='logoRow']") + " {",
				"  color: var(--easy-jade) !important;",
				"  letter-spacing: 0.06em;",
				"  animation: qxLogoBreath 7s ease-in-out infinite;",
				"}",
				g("logo", "[class*='logoRow'] svg, [class*='logoRow'] path") + " { color: var(--easy-jade); }",

				// ── sidebar rows ────────────────────────────────────────
				g("sessionTint", "[class*='_sessionRow']") + " { position: relative; }",
				g("sessionTint", "[class*='_sessionRow']::before") + " {",
				'  content: ""; position: absolute; left: 3px; top: 22%; bottom: 22%; width: 2px;',
				"  pointer-events: none; opacity: 0.5; transition: opacity .18s, box-shadow .18s;",
				"}",
				g("sessionTint", "[class*='_sessionRow']:nth-child(4n+1)::before") + " { background: #7fe3f0; box-shadow: 0 0 6px rgba(127,227,240,0.5); }",
				g("sessionTint", "[class*='_sessionRow']:nth-child(4n+2)::before") + " { background: #c8ecdf; box-shadow: 0 0 6px rgba(200,236,223,0.45); }",
				g("sessionTint", "[class*='_sessionRow']:nth-child(4n+3)::before") + " { background: #d9b46a; box-shadow: 0 0 6px rgba(217,180,106,0.45); }",
				g("sessionTint", "[class*='_sessionRow']:nth-child(4n+4)::before") + " { background: #f2b8c6; box-shadow: 0 0 6px rgba(242,184,198,0.4); }",

				g("selectedRow", "[class*='_sessionRow'][aria-selected='true'], [class*='_sessionRow'].is-active") + " {",
				"  background: linear-gradient(90deg, rgba(127,227,240,0.14), rgba(15,47,71,0.55) 55%, transparent) !important;",
				"  box-shadow: inset 2px 0 0 var(--easy-gold), inset 0 0 0 1px rgba(127,227,240,0.16), 0 0 14px rgba(127,227,240,0.10);",
				"}",
				// No palette condition here either: the row title is part of
				// `selectedInk`, and a gate on `body[data-ds-dark-theme]` made the
				// colouring disappear whenever the host sat in a light theme with
				// 墨色锁 released. 清宵 claims a墨 palette and ships the lock, so the
				// pack's own activation is the condition; a user who unlocks the
				// scheme accepts the character's colours with it (#c8ecdf on white
				// is about 1.2:1). Same contract as the 赛博朋克 pack's row title.
				g("selectedRow", "[class*='_sessionRow'][aria-selected='true'] [class*='_title'], [class*='_sessionRow'].is-active [class*='_title']") + " {",
				"  color: var(--easy-jade) !important;",
				"}",

				"@keyframes qxBladeHover {",
				"  0% { transform: translateY(-100%); opacity: 0; }",
				"  16% { opacity: 0.85; }",
				"  100% { transform: translateY(220%); opacity: 0; }",
				"}",
				g("rowHover", "[class*='_sessionRow']:not([aria-selected='true']):hover") + " {",
				"  position: relative; overflow: hidden;",
				"}",
				g("rowHover", "[class*='_sessionRow']:not([aria-selected='true']):hover::after") + " {",
				'  content: ""; position: absolute; inset: 0; pointer-events: none;',
				"  background: linear-gradient(180deg, transparent, rgba(127,227,240,0.22) 46%, rgba(255,255,255,0.30) 52%, transparent 66%);",
				"  animation: qxBladeHover 0.9s cubic-bezier(0.3, 0.7, 0.3, 1) 1;",
				"}",

				// ── sidebar chrome ──────────────────────────────────────
				// The column's own frame, not its rows: one hairline down the
				// right edge, a gold seam above the footer, and jade icons.
				g("sidebarChrome", "[class*='_sidebarCol']") + " { box-shadow: inset -1px 0 0 rgba(127,227,240,0.10); }",
				g("sidebarChrome", "[class*='_sidebarCol'] [class*='footArea']") + " { border-top: 1px solid var(--easy-gold); }",
				g("sidebarChrome", "[class*='_sidebarCol'] svg") + " { color: var(--easy-jade); }",

				// ── composer (the inkstone) ─────────────────────────────
				// `[data-composer-seat]` is the real attribute. `_composerSeat`
				// is only a function name inside the host's own source, so every
				// rule in this group matched nothing.
				g("composer", "[data-composer-seat] textarea, [class*='_centerCol'] textarea") + " {",
				"  background: transparent !important;",
				"  caret-color: var(--easy-cyan);",
				"  color: var(--easy-text);",
				"}",
				g("composer", "[data-composer-seat] [class*='_card']") + " {",
				"  transition: border-color .18s, box-shadow .18s;",
				"}",
				g("composer", "[data-composer-seat] [class*='_card']:focus-within") + " {",
				"  border-color: rgba(127,227,240,0.62) !important;",
				"  box-shadow: 0 0 0 1px rgba(127,227,240,0.30), 0 0 18px rgba(127,227,240,0.16);",
				"}",
				g("composer", "[data-composer-seat] textarea::placeholder") + " { color: rgba(139,163,189,0.72); }",

				// ── primary button ──────────────────────────────────────
				"@keyframes qxBreath {",
				"  0%, 100% { box-shadow: 0 0 0 0 rgba(127,227,240,0); }",
				"  50% { box-shadow: 0 0 0 3px rgba(127,227,240,0.16), 0 0 16px rgba(127,227,240,0.22); }",
				"}",
				g("primaryButton", "[class*='_primary']") + " {",
				"  background: linear-gradient(180deg, #c8ecdf, #9fd9cf) !important;",
				"  color: #08161f !important;",
				"  animation: qxBreath 3.2s ease-in-out infinite;",
				"}",

				// ── working state ───────────────────────────────────────
				// `body.easy-working` is published by the hub; this pack never
				// polls the DOM itself.
				//
				// The selector used to be `[class*='_pending']`, and that class
				// does not exist in the host — grepping the whole frontend bundle
				// finds only React's internal `pendingLanes`. So this rule never
				// matched anything, and the hub's probe (the same string) meant
				// `body.easy-working` was never added either. Two failures that
				// cancelled out into "looks implemented, does nothing".
				//
				// The real markup is `<svg class="…_spinner_…" data-state="ongoing">`
				// with a `_spinnerMotion_` group inside. Keying on the stable
				// `data-state` attribute keeps this working across a class hash
				// change, and `[class*='spinner']` narrows it to the spinner so a
				// `done` dot is untouched.
				"@keyframes qxSpin { to { transform: rotate(360deg); } }",
				g("workingHud", "[data-state='ongoing'][class*='spinner']") + " {",
				"  color: var(--easy-cyan) !important;",
				"}",
				g("workingHud", "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']") + " {",
				"  animation: qxSpin 1.5s linear infinite;",
				"}",
				// `data-has-accessory` is the host's own flag for "this header has
				// a trailing slot", which is the honest place to hang a label.
				g("workingHud", "body.easy-working [data-has-accessory]::after") + " {",
				"  content: '运功中'; margin-left: 6px;",
				"  font: 600 10px var(--easy-mono); letter-spacing: 0.26em; color: rgba(127,227,240,0.72);",
				"}",
				"@keyframes qxQi {",
				"  0% { background-position: -160px 0; }",
				"  100% { background-position: 160px 0; }",
				"}",
				// `[data-composer-seat]` is a real attribute; `_composerSeat` was
				// only ever a function name in the host's own source.
				g("progressBar", "body.easy-working [data-composer-seat]::before") + " {",
				'  content: ""; position: absolute; left: 50%; top: 2px; width: 108px; height: 2px;',
				"  transform: translateX(-50%); pointer-events: none;",
				"  background: linear-gradient(90deg, transparent, var(--easy-cyan) 30%, var(--easy-gold-lt) 50%, var(--easy-cyan) 70%, transparent);",
				"  background-size: 160px 2px; animation: qxQi 1.4s linear infinite;",
				"}",

				// ── send hint ───────────────────────────────────────────
				// The label and the glint share one pseudo-element: the sheen is a
				// background layer inside the plate, so nothing extra is appended
				// and there is no second box to collide with the tooltip slot.
				//
				// `:has()` is what keeps this off every other `_row` in the app —
				// settings rows, job rows and schedule rows all carry `_row`, and
				// a bare row selector would make them all flash a hint.
				"@keyframes qxHintSheen {",
				"  0% { background-position: 180% 0; }",
				"  100% { background-position: -80% 0; }",
				"}",
				g("sendHint", "[class*='_row']:has(button[class*='_primary'])") + " { position: relative; }",
				g("sendHint", "[class*='_row']:has(button[class*='_primary'])::after") + " {",
				"  content: '出剑 ⏎';",
				"  position: absolute; right: 48px; top: 50%;",
				"  padding: 3px 10px 3px 9px; white-space: nowrap;",
				"  font: 400 11px var(--qx-serif); letter-spacing: 0.22em;",
				"  color: var(--easy-jade); background-color: rgba(6,16,25,0.92);",
				"  background-image: linear-gradient(100deg, transparent 24%, rgba(127,227,240,0.30) 46%, rgba(240,215,154,0.55) 54%, transparent 76%);",
				"  background-size: 220% 100%; background-repeat: no-repeat;",
				"  border: 1px solid rgba(127,227,240,0.34);",
				"  clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);",
				"  opacity: 0; transform: translate(6px, -50%); transition: opacity .14s, transform .14s;",
				"  pointer-events: none; z-index: 30;",
				"}",
				g("sendHint", "[class*='_row']:has(button[class*='_primary']:hover)::after") + " {",
				"  opacity: 1; transform: translate(0, -50%);",
				"  animation: qxHintSheen 1.2s ease-out 1;",
				"}",

				// ── empty-state verse ───────────────────────────────────
				g("emptyLine", "[class*='_composerHero']::after") + " {",
				"  content: '— 尘外客 · 剑心通明 —';",
				"  display: block; margin-top: 10px;",
				"  font: 400 11px var(--qx-serif); letter-spacing: 0.34em;",
				"  color: rgba(127,227,240,0.55);",
				"}",

				// ── code / quote ────────────────────────────────────────
				g("codeBlock", "pre") + " {",
				"  border-left: 2px solid rgba(127,227,240,0.45);",
				"  background: #061019 !important;",
				"  font-family: var(--easy-mono) !important;",
				"}",
				g("codeBlock", "code") + " { font-family: var(--easy-mono); color: var(--easy-jade); }",
				g("codeBlock", ":not(pre) > code") + " {",
				"  background: rgba(127,227,240,0.10); color: var(--easy-jade); padding: 1px 5px;",
				"}",
				g("codeBlock", "blockquote") + " { border-left: 2px solid rgba(217,180,106,0.45); }",

				// ── mission dock ────────────────────────────────────────
				g("missionDock", "[class*='_dock']") + " {",
				"  background: linear-gradient(90deg, rgba(217,180,106,0.10), rgba(15,47,71,0.72)) !important;",
				"  border: 1px solid rgba(217,180,106,0.26) !important;",
				"  clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px);",
				"}",
				g("missionDock", "[class*='_dock'] [class*='_label']::before") + " {",
				"  content: '◆'; margin-right: 6px; color: var(--easy-gold); font-size: 9px;",
				"}",

				// ── notices ─────────────────────────────────────────────
				"@keyframes qxToastIn {",
				"  0% { opacity: 0; transform: translateX(-14px); }",
				"  100% { opacity: 1; transform: translateX(0); }",
				"}",
				g("notices", "[class*='_notice'], [class*='_toast']") + " {",
				"  position: relative;",
				"  border: 1px solid rgba(127,227,240,0.28) !important;",
				"  border-left: 3px solid var(--easy-cyan) !important;",
				"  background: linear-gradient(90deg, rgba(127,227,240,0.09), rgba(6,16,25,0.96)) !important;",
				"  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);",
				"  animation: qxToastIn .28s cubic-bezier(0.2, 0.9, 0.3, 1.15);",
				"}",
				g("errorAlert", "[class*='_noticeError']") + " {",
				"  border-color: rgba(240,114,141,0.45) !important;",
				"  border-left: 3px solid #f0728d !important;",
				"  background: linear-gradient(90deg, rgba(240,114,141,0.12), rgba(6,16,25,0.96)) !important;",
				"}",
				g("errorAlert", "[class*='_noticeError']::after") + " {",
				'  content: ""; position: absolute; top: 0; left: 0; right: 0; height: 2px; pointer-events: none;',
				"  background: linear-gradient(90deg, transparent, #f0728d 40%, #fff 52%, #f0728d 66%, transparent);",
				"}",
				g("errorAlert", "[class*='_turnErrorTitle']") + " {",
				"  color: #f0728d !important; letter-spacing: 0.08em;",
				"}",

				// ── dialogs ─────────────────────────────────────────────
				// Removed. `[role='dialog']` also matches DSH's settings dialog,
				// which is portalled to <body>. Painting a 1px border and a
				// gradient onto that wide panel put this pack's ink on a surface
				// it was never meant to touch, and the border showed up as a
				// stray mark along the panel edge. The confirm dialogs DSH ships
				// already read correctly against this pack's tokens, so there is
				// nothing here worth the risk.

				// ── reduced motion ──────────────────────────────────────
				// The hub's shared guard (`[data-easy-motion]` /
				// `[data-easy-overlay]` in the centre's stylesheet) cannot reach
				// any of this: these effects are painted on pseudo-elements and
				// on host nodes, and a pseudo-element cannot carry an attribute.
				// So the pack states its own block, and it is the only `@media`
				// in this file — outside it, not one rule below applies, which is
				// what keeps the ordinary rendering byte-for-byte what it was.
				//
				// It also cannot copy 赛博朋克's blanket squash
				// (`animation-duration: 0.001s`). Three of these are decorative
				// pseudo-elements whose *static* state is something you can see:
				// `#root::before` frozen is a permanent 2px line across the top of
				// the window, `[data-composer-seat]::before` frozen is a standing
				// 108×2 bar above the composer, and the row's hover `::after`
				// frozen is a gradient veil over the row. Those are removed
				// outright. The three that animate a real element are only
				// stopped, because their static state is the ordinary look.
				//
				// The working spinner is deliberately untouched: a frozen status
				// dot reads as "hung", which is worse than motion. Same decision
				// 赛博朋克 carries.
				"@media (prefers-reduced-motion: reduce) {",
				"  body[data-easy-pack='qingxiao'] #root::before,",
				"  body[data-easy-pack='qingxiao'].easy-working [data-composer-seat]::before,",
				"  body[data-easy-pack='qingxiao'] [class*='_sessionRow']:not([aria-selected='true']):hover::after {",
				"    display: none !important;",
				"  }",
				"  body[data-easy-pack='qingxiao'] [class*='logoRow'],",
				"  body[data-easy-pack='qingxiao'] [class*='_primary'],",
				"  body[data-easy-pack='qingxiao'] [class*='_notice'],",
				"  body[data-easy-pack='qingxiao'] [class*='_toast'],",
				"  body[data-easy-pack='qingxiao'] [class*='_row']:has(button[class*='_primary'])::after {",
				"    animation: none !important;",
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

			// ── dark lock ──────────────────────────────────────────────
			// The lock is a *borrow*, never a takeover. DSH projects the user's
			// chosen appearance onto `html { color-scheme }` and
			// `body[data-ds-dark-theme]` once per `theme/change`, so wiping them
			// here does not "release" the lock — it deletes the app's own palette
			// and leaves the whole window in the light theme until something else
			// triggers a repaint. Releasing the lock therefore means putting the
			// user's scheme back, which the theme service reports authoritatively.
			const root = document.documentElement;
			const themeHost = host === null || host === undefined ? null : host.theme;
			// Snapshot the scheme the app had painted *before* this pack touched
			// anything. The theme service is authoritative, but an older build
			// may not expose `getTheme()`, and this is what the document already
			// looked like — a better answer than guessing light.
			const mountScheme = (() => {
				if (root !== null && root.style.colorScheme === "dark") return "dark";
				if (body !== null && body !== undefined && body.hasAttribute("data-ds-dark-theme")) return "dark";
				return "light";
			})();
			// Read the live snapshot rather than the document: after this pack
			// writes the dark attribute, the document can no longer tell us what
			// the user actually picked.
			const hostScheme = () => {
				try {
					const snapshot = themeHost === null || typeof themeHost.getTheme !== "function"
						? null : themeHost.getTheme();
					const scheme = snapshot === null || snapshot.active === undefined ? null : snapshot.active.colorScheme;
					if (scheme === "light" || scheme === "dark") return scheme;
				} catch (error) { /* theme service unavailable */ }
				return mountScheme;
			};
			// Idempotent on purpose: the observer below reacts to this pack's own
			// writes, and an unconditional `setAttribute` would re-fire it forever.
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
			// The app repaints `color-scheme` and the palette attribute when the
			// OS or the user changes appearance. While the lock is on, both are
			// re-asserted — patching only the attribute would leave the window
			// half-converted (dark palette, light native chrome).
			if (body !== null && body !== undefined) {
				const observer = new MutationObserver(() => syncDarkLock());
				observer.observe(body, { attributes: true, attributeFilter: ["data-ds-dark-theme"] });
				push(() => observer.disconnect());
			}

			// ── serif headings ─────────────────────────────────────────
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
					'h1, h2, h3, h4, [class*="logoRow"], .easy-set-title, .easy-packs-title, .easy-sec-title {',
					"  font-family: var(--qx-serif); letter-spacing: 0.05em;",
					"}"
				].join("\n");
				document.head.appendChild(node);
			};
			syncFonts();

			// ── paper plate opacity ───────────────────────────────────
			// One variable drives every stop of the plate so the slider is truly
			// continuous. Below 100% the plate becomes see-through, which is what
			// lets a live wallpaper show through; at 0 the plate is removed
			// entirely rather than drawn fully transparent, so it costs nothing.
			function paperPlate(alpha) {
				// Each stop keeps its original weight at alpha 1 and scales linearly.
				const fade = (base) => (base * alpha).toFixed(4);
				return [
					"radial-gradient(120% 70% at 12% 0%, rgba(30,111,168," + fade(0.16) + "), transparent 62%)",
					"radial-gradient(90% 60% at 88% 100%, rgba(200,236,223," + fade(0.10) + "), transparent 60%)",
					"linear-gradient(180deg, rgba(8,22,31," + fade(0.97) + "), rgba(6,16,25," + fade(0.99) + ") 70%, rgba(6,16,25," + fade(1) + "))"
				].join(", ");
			}

			const syncPaper = () => {
				// `api.plate` may be absent in a host older than 0.9.1; a pack must
				// degrade to "no plate" rather than throw out of `mount()`.
				const paint = typeof api.plate === "function" ? api.plate : null;
				const clear = typeof api.clearPlate === "function" ? api.clearPlate : () => {};
				if (paint === null) return;
				if (!api.get("plate")) {
					clear();
					return;
				}
				const percent = Number(api.value("paperOpacity"));
				const alpha = (isFinite(percent) ? percent : 100) / 100;
				// At zero the layer is removed rather than drawn fully transparent,
				// so a live wallpaper behind it is pixel-for-pixel untouched.
				if (alpha <= 0) {
					clear();
					return;
				}
				paint(paperPlate(alpha));
			};
			syncPaper();
			push(() => {
				if (typeof api.clearPlate === "function") api.clearPlate();
			});

			// ── tab identity ───────────────────────────────────────────
			// The pack reads the hub's working state to prefix the title, so the
			// flag lives here rather than in the removed HUD block.
			let workingNow = false;
			const origTitle = document.title;
			let titlePinned = false;

			// The custom text lives in the pack's own settings, so changing it
			// repaints the tab immediately through the same path as the switch.
			function titleBase() {
				const custom = String(api.value("tabTitleText") || "").trim();
				return custom === "" ? TITLE_BASE : custom;
			}

			function paintTitle() {
				if (!api.get("tabTitle")) return;
				titlePinned = true;
				document.title = (workingNow ? "运功中 // " : "") + titleBase();
			}
			function restoreTitle() {
				if (!titlePinned) return;
				titlePinned = false;
				document.title = origTitle;
			}
			function syncTabIdentity() {
				if (api.get("tabTitle")) paintTitle();
				else restoreTitle();
			}
			syncTabIdentity();
			push(() => { restoreTitle(); });

			// One character at a time, every 11s, so the tab breathes without
			// a terminal glitch.
			const brush = "墨青玉白尘外";
			const titleTimer = setInterval(() => {
				if (document.hidden) return;
				if (!api.get("tabTitle")) return;
				const base = (workingNow ? "运功中 // " : "") + titleBase();
				const i = 6 + Math.floor(Math.random() * Math.max(1, base.length - 6));
				document.title = base.slice(0, i) + brush[Math.floor(Math.random() * brush.length)] + base.slice(i + 1);
				setTimeout(paintTitle, 420);
			}, 11000);
			push(() => clearInterval(titleTimer));

			// ── working state, driven by the hub ───────────────────────
			// The hub owns the observer and `body.easy-working`; the pack now only
			// mirrors that edge into the tab title, since the HUD is gone.
			const syncWorking = () => {
				const is = api.working();
				if (is === workingNow) return;
				workingNow = is;
				paintTitle();
			};
			syncWorking();

			// ── live settings ──────────────────────────────────────────
			// The hub broadcasts every hub-side change too, so the pack re-reads
			// its own switches and repaints whatever is derived rather than
			// toggled purely by CSS.
			push(api.subscribe(() => {
				syncWorking();
				syncDarkLock();
				syncFonts();
				syncPaper();
				syncTabIdentity();
			}));

			return () => {
				for (const stop of stops) {
					try { stop(); } catch (error) { /* already torn down */ }
				}
				stops.length = 0;
				const fontStyle = document.getElementById(FONT_STYLE_ID);
				if (fontStyle !== null) fontStyle.remove();
			};
		}

		exports.id = PACK_ID;
		exports.name = "清宵";
		exports.en = "QINGXIAO";
		exports.tagline = "尘外客 · 剑心通明";
		exports.swatches = ["#7fe3f0", "#c8ecdf", "#d9b46a", "#f2b8c6"];
		exports.groups = GROUPS;
		exports.toggles = TOGGLES;
		exports.sliders = SLIDERS;
		exports.fields = FIELDS;
		exports.mount = mount;

		return module.exports;
	}
});
