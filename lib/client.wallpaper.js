// dsh-easy-style — wallpaper runtime (client half).
//
// Owns the whole wallpaper feature: the layer, the media element, the rotation
// timer and the audio gate. It is deliberately separate from the style packs —
// a wallpaper is *behind* every style, so switching 清宵 ↔ 赛博朋克 must not
// disturb it, and switching wallpapers must not repaint a style.
//
// **The file is a `__ModuleLoader__` chunk, not an ES module, AND its name must
// match `client.*.js`.** Two separate reasons the wallpaper never appeared:
//
//   1. `require.async("./x.js")` slices off `./` and tests the rest against
//      `CLIENT_CHUNK = /^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/`. A file named
//      `wallpaper-client.js` fails that test, and the call throws
//      `invalid relative chunk request` before any byte is fetched.
//   2. The chunk is evaluated as a classic script and its factory's
//      `module.exports` is what comes back. An `export` statement is a syntax
//      error there.
//
// Both failures were caught by `startWallpaper()`'s try/catch and only logged,
// so the symptom was a silent "no wallpaper" for every source at once.
//
// The four constraints that shaped the runtime itself:
//
//   1. **Bytes come from the host.** `GET /easy/wallpaper/list?dir=…` enumerates
//      a folder, `GET /easy/wallpaper/media/<token>` streams one file with
//      Range support. The page never names a file itself.
//   2. **Browsers only autoplay muted video.** Sound therefore needs a user
//      gesture: the play button (or the「开启声音」button) is that gesture, and
//      the choice is remembered for the session. A cold start is always silent
//      — that is the platform rule, not a limitation we can design away.
//   3. **The layer must be a normal element on `body` at z-index -2**, and every
//      opaque surface above it must be cleared. This is the constraint that
//      took three attempts to get right, because it is not one rule but four
//      independent ones, and *any single one left in place hides the wallpaper
//      completely* — measured, not guessed (see `applyLayerHost()`):
//
//        · `html` must be transparent, or its own colour paints over the layer;
//        · `body` must be transparent, or it propagates its colour to the canvas;
//        · the shell `_frame` paints `background: var(--dsw-alias-bg-base)`, and
//          `[data-windows-titlebar] ._frame` paints
//          `var(--dsw-specific-sidebar-fill)` on top of that;
//        · `_centerCol` / `_sidebarCol` / `_tabHost` each paint their own opaque
//          fill inside the frame.
//
//      Clearing only `html` (what the first version did) leaves the frame's
//      fill covering the layer pixel for pixel, which reads as "the wallpaper
//      never plays" — the layer is mounted, the video is decoding, the host is
//      serving 206s, and nothing is visible.
//   4. **Nothing here may fight a style pack.** The layer sits below everything
//      and is `pointer-events: none`; a pack's own plate is what dims it, and
//      that plate already has its own opacity slider.

window.__ModuleLoader__.load({
	id: "dsh-easy-style",
	chunk: "client.wallpaper.js",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

const LAYER_ID = "easy-wallpaper";
const STYLE_ID = "easy-wallpaper-style";
// Entries this session failed to mount. Declared at chunk scope, not inside
// `createWallpaper()`: a chunk is evaluated once per page, so a remount of the
// runtime must still remember which files are broken — and a file that comes
// back is retried, because `goTo()` clears an entry outright.
const deadTokens = new Set();

// The layer is NOT a style-pack node, so it must not carry `data-easy-fx`.
//
// That marker means "a node a pack appended, sweep it on unmount", and the hub
// enforces it with `document.querySelectorAll("[data-easy-fx]")` in both
// `unmountPack()` and the mount-failure rollback. The layer used to carry it
// too, so **every style switch deleted the wallpaper**: the element was gone,
// but the runtime's own bookkeeping (`currentToken`) still said a wallpaper was
// on screen, so `configure()` took its same-token branch, resumed a detached
// <video> and returned — the wallpaper never came back until a page reload.
//
// It gets its own marker instead, and `destroy()` is what removes it.
const LAYER_MARK = "data-easy-wall-layer";

function createWallpaper(host) {
	// host: { endpoint, doc, win, onMediaError? }
	const doc = host.doc;
	const win = host.win;
	const endpoint = host.endpoint;
	// Called once when the media element reports a load error. The hub uses it
	// to re-scan a cached wallpaper list whose tokens no longer resolve — a
	// restart used to leave the wallpaper blank with a `404 unknown media token`
	// that nothing on screen explained.
	const onMediaError = typeof host.onMediaError === "function" ? host.onMediaError : null;
	let mediaErrorReported = false;

	let layer = null;
	let media = null;
	let audioNode = null;
	// The entry currently mounted. `show()` needs it back later: a web project
	// has no `pause()`, so pausing one means tearing its frame out and
	// rebuilding it on resume, and that needs the entry that produced it.
	let currentEntryRef = null;
	// The poster <img> left behind when a web project is paused. See
	// `holdWebPause()`.
	let webStill = null;
	// A web project that has been paused. It is not in the document any more, so
	// `media` cannot describe it — this flag is what tells `resumeIfPaused()`
	// that there is something to rebuild rather than nothing to resume.
	let webPaused = false;
	let rotationTimer = 0;
	// The heartbeat that re-arms `rotationTimer` while the countdown is running.
	// See `armRotationTick()`: a 30-minute `setTimeout` does not survive a
	// minimized window, a display sleep or an occluded tab.
	let rotationTick = 0;
	// When the next rotation is due, as an absolute `nowMs()` value. Zero means
	// no timer is armed. The settings page reads it for the countdown.
	let rotationDeadline = 0;
	// `advance: "onEnd"` arms this on the video element. It is the real trigger;
	// the deadline above stays armed as a ceiling in case `ended` never comes.
	let endedHandler = null;
	let endedNode = null;
	// The element that is fading out. It is no longer `media` (the runtime owns
	// exactly one current element), but it is still in the document and still
	// painted, so `clearMedia()` has to know about it.
	let outgoing = null;
	// The running transition's animations, so `settleFx()` can cancel them and
	// jump to the end state instead of being ignored.
	let fxRuns = [];
	// The canvas snapshot taken at the start of a canvas-path transition; see
	// `freezeCanvas()`.
	let fxStill = null;
	// When the running transition's cleanup is due. Zero means none is armed.
	let fxTimer = 0;
	// The entry behind `outgoing`, needed to find a web project's poster.
	let outgoingEntry = null;
	let currentToken = "";
	let destroyed = false;
	// The session's audio intent. Cold start is always false; a click sets it.
	let audioWanted = false;
	let cfg = null;

	// ── canvas pipeline state ──
	//
	// `canvas` is the display surface, `glState` the WebGL2 context plus its
	// resources, and `canvasOk` answers "is a real context driving the picture
	// right now" — the settings page reads it through `pipeline()`.
	//
	// `canvasUnsupported` is sticky for the session: a machine without webgl2
	// stays without it, and retrying on every config write (the sliders fire
	// dozens) would only spam the console.
	let canvas = null;
	let canvasOk = false;
	let glState = null;
	let canvasUnsupported = false;
	// The shader's fitting numbers, recomputed by `refreshUv()`.
	let uvState = { sx: 1, sy: 1, ox: 0, oy: 0, qx: 1, qy: 1, qox: 0, qoy: 0 };

	// Why the media is currently held paused, tracked per signal so two of them
	// cannot cancel each other: the window regaining focus while the tab is still
	// hidden must not resume playback.
	//
	// `manual` is the fourth signal and the only one the user asks for directly.
	// It is deliberately NOT `media.paused`: that flag also flips on a blur
	// pause, on `prefers-reduced-motion`, and while the canvas path is decoding,
	// so a button bound to it would appear to click itself.
	//
	// `still` is the fifth. It used to be a derived value re-queried at each
	// call site, which made it only half-live: the panel polls `pauseState()`
	// once a second and saw the preference immediately, while the renderer was
	// only re-checked on a config write. The two disagreed for as long as
	// nobody touched a slider. As a hold it has one source of truth, and the
	// user's `ignoreReducedMotion` can release it like any other.
	const pausedBy = { hidden: false, blur: false, sleep: false, manual: false, still: false };
	// The pause reconciliation tick; see `reconcilePause()`. Zero means none.
	let pauseWatchdog = 0;
	// When the media element last reported that it was waiting for data. A
	// buffering stall looks exactly like a pause from the outside, so the two
	// are told apart here instead of being guessed at.
	let stallAt = 0;

	function ensureStyle() {
		if (doc.getElementById(STYLE_ID) !== null) return;
		const node = doc.createElement("style");
		node.id = STYLE_ID;
		node.textContent = [
			// The layer itself: a fixed, inert plane behind everything.
			"#" + LAYER_ID + " {",
			"  position: fixed; inset: 0; z-index: -2; overflow: hidden;",
			"  pointer-events: none; background: transparent;",
			"  transform: translateZ(0);",
			"}",
			// `object-fit` is the one control that changes how the media fills the
			// viewport, so it is a variable the settings page can drive.
			"#" + LAYER_ID + " > video, #" + LAYER_ID + " > img, #" + LAYER_ID + " > iframe {",
			"  position: absolute; inset: 0; width: 100%; height: 100%;",
			"  object-fit: var(--easy-wall-fit, cover);",
			"  object-position: var(--easy-wall-pos, 50% 50%);",
			"  opacity: var(--easy-wall-opacity, 1);",
			// brightness / contrast / saturate are ordinary CSS filters, so the
			// compositor applies them on every media type — including the framed
			// web projects, which no canvas can reach.
			"  filter: blur(var(--easy-wall-blur, 0px)) brightness(var(--easy-wall-brightness, 100%)) contrast(var(--easy-wall-contrast, 100%)) saturate(var(--easy-wall-saturate, 100%));",
			// The 1.02 is not decoration: it hides the blur fringe at the edges.
			// It is a multiplier rather than a replacement so the scale slider
			// composes with it instead of cancelling it. `calc()` with a unitless
			// `var()` is valid CSS.
			"  transform: scale(calc(var(--easy-wall-scale, 1) * 1.02));",
			"}",
			// The canvas is a display surface only. The source <video>/<img> stays
			// in the document (hidden, still decoding) and owns pause / volume /
			// playbackRate. The canvas takes the same filter and opacity, but NOT
			// `object-fit` (the shader does the fitting) and NOT the 1.02
			// transform (the shader owns `scale`; applying both would square it).
			"#" + LAYER_ID + " > canvas {",
			"  position: absolute; inset: 0; width: 100%; height: 100%;",
			"  opacity: var(--easy-wall-opacity, 1);",
			"  filter: blur(var(--easy-wall-blur, 0px)) brightness(var(--easy-wall-brightness, 100%)) contrast(var(--easy-wall-contrast, 100%)) saturate(var(--easy-wall-saturate, 100%));",
			"  pointer-events: none;",
			"}",
			// A framed Wallpaper Engine web project fills the viewport, so it has
			// no border and no background of its own; the project paints itself.
			"#" + LAYER_ID + " > iframe { border: 0; background: transparent; }",
			// The scrim sits ABOVE the media but still below the app (z-index -1 >
			// -2), so dimming never depends on the media element's opacity.
			"#" + LAYER_ID + " > .easy-wall-scrim {",
			"  position: absolute; inset: 0;",
			"  background: var(--easy-wall-scrim, transparent);",
			"  pointer-events: none;",
			"}",
			// `prefers-reduced-motion` must not delete the wallpaper.
			//
			// The previous rule hid the <video> outright (`display: none`) and
			// showed the <img> sibling instead. There is no <img> sibling — the
			// layer holds exactly one media element — so on a machine with
			// "reduce motion" enabled the wallpaper became a completely blank
			// layer with no explanation. Measured: `display: "none"`,
			// `box: "0x0"`, while the same element reported `readyState: 4` and
			// `videoSize: "2560x1440"` — fully decoded, invisible.
			//
			// Reducing motion means "do not animate", not "show nothing", so the
			// picture stays and only playback is stopped. `pause()` is applied
			// from `configure()` where the flag is readable, because a CSS
			// `animation-play-state` cannot pause a <video>.
			"@media (prefers-reduced-motion: reduce) {",
			"  #" + LAYER_ID + " > video { display: block; }",
			"}",
			// The yield rules, gated on `body[data-easy-wall]`. `html` cannot be
			// gated by an attribute on its own child, so it watches the body
			// attribute through `:has()`.
			// `:has(body[…])`, not `:has(> body[…])`: the direct-child form breaks
			// if the host ever wraps the body, and the descendant form costs nothing.
			//
			// **Every surface clears `background-color`, but `body` keeps its
			// `background-image`.**
			//
			// This distinction is the whole of the "底纹不透明度 / 底板不透明度 没生效"
			// bug. Both packs paint their plate as a `background-image` on `body`
			// (清宵's `--qx-paper-plate`, cyberpunk's `--cp-plate`), and the plate's
			// own opacity slider works by scaling the alpha inside that gradient.
			// Clearing `background-image` here therefore deleted the plate outright,
			// so the slider had nothing left to scale: it moved, the value saved,
			// and the page never changed. Measured — the stored config had
			// `paperOpacity: 30` and `plateOpacity: 30` while neither plate painted.
			//
			// `background-color` is still cleared, because that is the host's own
			// fill (`--dsw-alias-bg-base`) and nothing deliberate lives there. The
			// plate is the pack's, and it is supposed to sit *above* the wallpaper
			// at whatever strength the user chose — that is what makes it a plate
			// rather than a lid. At 100% it hides the wallpaper completely, which is
			// the pack's documented behaviour ("用壁纸时调到 0–30%").
			"html:has(body[" + HOST_ATTR + "]) {",
			"  background-color: transparent !important;",
			"  background-image: none !important;",
			"}",
			"body[" + HOST_ATTR + "] {",
			"  background-color: transparent !important;",
			"}",
			// Everything between `body` and the shell frame, at any depth.
			//
			// The previous version named `> #root` and `> #root > [data-slot='root']`
			// exactly. That is a guess about the host's DOM, and it is the wrong
			// kind of guess: a build that inserts one wrapper — or names the slot
			// differently — leaves an opaque surface in the chain, and a negative
			// z-index layer cannot paint through it. Naming the whole chain by
			// position is fragile; matching any element under `body` that is not
			// the frame is over-broad.
			//
			// So: the two known ids by name, plus any ancestor of the frame that
			// declares a background. The frame itself is handled below, which is
			// what keeps this from reaching into plugin panels.
			//
			// `#root` and the slot wrappers keep their `background-image` for the
			// same reason `body` does (see above): a pack may hang its plate on
			// `#root` instead of `body`, and clearing the image there would delete
			// a plate whose opacity slider is the control the user is reaching for.
			// The host's own fills are all `background-color`, so clearing only the
			// colour is what actually yields the shell.
			"body[" + HOST_ATTR + "] > #root {",
			"  background-color: transparent !important;",
			"}",
			"body[" + HOST_ATTR + "] #root > [data-slot='root'],",
			"body[" + HOST_ATTR + "] #root > [data-slot],",
			"body[" + HOST_ATTR + "] [data-slot='root'] {",
			"  background-color: transparent !important;",
			"}",
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + " {",
			"  background-color: transparent !important;",
			"  background-image: none !important;",
			"}",
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + "::before {",
			"  background-color: transparent !important;",
			"  background-image: none !important;",
			"}",
			// ── the structural rule ──
			//
			// Everything from the frame down to the content must yield, and the
			// list of names cannot be kept complete. DSH's container classes are
			// content-hashed (`wtg9ga_root`, `V4vHZW_scroll`): they change with
			// every build, and each one carries its own
			// `background: var(--dsw-specific-sidebar-fill)` or
			// `var(--dsw-alias-bg-base)`. Naming them one by one means the
			// wallpaper is covered again the next time a panel is added — which
			// is exactly what happened here: `_sidebarCol` was cleared, but the
			// sidebar's inner `wtg9ga_root` was not, so the sidebar stayed
			// opaque while the titlebar showed through.
			//
			// So the rule is structural instead: every descendant of the frame
			// loses its background paint. Two exclusions keep it honest:
			//
			//   · the style packs' own plates live on `body` / `#root`, which are
			//     ancestors of the frame, so they are untouched by a
			//     `frame *` selector — their opacity sliders keep working;
			//   · `[data-easy-fx]` and the media inside the layer are outside the
			//     frame too, so nothing here can reach the wallpaper itself.
			//
			// `!important` is required: the host's rules are ordinary class
			// selectors and some are more specific than a hashed class name.
			//
			// ── secondary popups are exempt ──
			//
			// The structural rule must not reach a dialog. A `<dialog>` opened
			// with `showModal()` — and every plugin's own popup — is rendered
			// *inside* the frame in this build, so a bare `frame *` blanked its
			// fill and the text sat directly on the wallpaper. Reported for
			// 「费用明细」 (dsh-cost-meter), whose popup is a native `<dialog>` with
			// its own `::backdrop`.
			//
			// The exemption is expressed as `:not()` on the clear rule rather
			// than as a repaint on the dialog, and that choice is deliberate: the
			// requirement is "restore these, but do not override a plugin that
			// already styles them". Excluding a node leaves its own CSS — and any
			// other plugin's CSS — completely untouched, so nothing is forced.
			// Repainting with `!important` would have won every conflict instead.
			//
			// `dialog *` and the other descendant forms matter: `*` matches
			// everything inside the popup too, so exempting only the root would
			// leave the popup's own children blank.
			//
			// ── 0.22.0: the blanket clear stays, the FIX is a repaint ──
			//
			// Plan B (narrowing this rule to shell containers only) was tried and
			// rejected: it left the wallpaper visible through surfaces that were
			// not on its stop list, which is worse than the original problem — the
			// list can never be complete because the class names are content-hashed.
			//
			// So the clear stays exactly as it was, and the secondary surfaces get
			// an explicit background instead (plan C, below). One rule keeps
			// painting the shell; the other puts the panels back.
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + ",",
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + " *" + POPUP_EXEMPT + " {",
			"  background-color: transparent !important;",
			"  background-image: none !important;",
			"}",
			// The frame's titlebar band is a pseudo-element, so the universal
			// selector above cannot reach it.
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + "::before,",
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + "::after {",
			"  background-color: transparent !important;",
			"  background-image: none !important;",
			"}",
			// Panels that paint a *border* also read as opaque edges once the fill
			// is gone; drop the hairlines that separate the shell's columns.
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + " [class*='_sidebarCol'],",
			"body[" + HOST_ATTR + "] " + SHELL_FRAME + " [class*='_centerCol'] {",
			"  border-right-color: transparent !important;",
			"  border-left-color: transparent !important;",
			"}",
			// ── 浮层卡片可见度 (0.22.0) ──
			//
			// A card inside a floating surface (插件市场, 上下文) has NO background
			// of its own — measured identical with the wallpaper on and off, because
			// the host gives `_card` no fill. With the wallpaper showing through,
			// the text sits on the picture and the toggle switches disappear.
			//
			// This supplies a fill, and ONLY on the cards: painting the overlay
			// itself (`_panelHost`) hid the wallpaper completely, which is the
			// version that was rejected. The gaps between cards stay transparent,
			// so the picture is still visible where it should be.
			//
			// The alpha comes from `--easy-card-alpha`, written by the hub's
			// `applyPersonal()`. That keeps a slider drag to one custom-property
			// write instead of rebuilding a stylesheet.
			//
			// The `:not()` chain is NOT decoration. The clear rule above is
			// `!important` at roughly (0,10,0); a plain selector is (0,3,0) and
			// loses. Repeating `[class]` does not help — a repeated attribute
			// selector counts once — so the specificity has to come from distinct
			// simple selectors, and this is the shape that was measured to win.
			//
			// ── three card names, because the market uses three (0.22.1) ──
			//
			// Measured per tab of 插件市场:
			//
			//   发现 / 收藏  `_card`        (and its `_cardShots` / `_cardShot`)
			//   主题         `themeCard`    — no underscore before `card`
			//   已安装       `_irow`        — "installed row", no "card" at all
			//
			// `[class*='_card']` matches none of `themeCard` (camelCase, no
			// underscore) and none of `_irow`, which is why those two tabs stayed
			// transparent. Adding `i` to the match does not help either: the
			// substring itself is absent.
			//
			// A structural selector was tried first and rejected — `_masonry > *`
			// only reaches the column wrapper, the 主题 tab has no `_masonry` at
			// all, and a "everything that is not the sidebar or the transcript"
			// rule hit 165 elements including toolbars and the head band. There is
			// no shared structure across the four tabs; the class names are the
			// only stable handle.
			"body[" + HOST_ATTR + "] [class*='_frame']",
			"  :not(dialog):not([role='dialog']):not([aria-modal='true'])",
			"  :not([popover]):not([data-shortcut-modal]):not([aria-haspopup='dialog'])",
			"  :not([role='alertdialog'])",
			"  :is([class*='_card'], [class*='themeCard'], [class*='_irow']) {",
			"  background-color: rgba(52, 52, 55, var(--easy-card-alpha, 0)) !important;",
			"}",
			// ── the native caption strip ──
			//
			// The minimize / maximize / close buttons are NOT DOM. On Windows the
			// window uses `titleBarStyle: "hidden"` with a `titleBarOverlay`, so
			// Electron paints a 40px strip itself, above all web content — no
			// selector can reach it.
			//
			// It is reachable anyway, through a variable. The preload creates a
			// hidden probe:
			//
			//   probe.style.cssText = "background-color:var(--dsw-specific-sidebar-fill); …"
			//
			// reads its computed colour, converts it to `rgba()`, and sends it to
			// the main process, which calls `setTitleBarOverlay({ color })`. A
			// MutationObserver on `document.body`'s `style` attribute re-runs that
			// whenever the attribute changes — so redefining the variable here is
			// what makes the strip transparent.
			//
			// The value must survive `nativeColor()`, which paints it into a 1×1
			// canvas: `transparent` resolves to rgba(0,0,0,0) and the main
			// process accepts it (its validator allows `rgba(…)`).
			//
			// Scoped to the gate, so switching the wallpaper off restores the
			// host's own caption colour without a reload.
			"body[" + HOST_ATTR + "] {",
			"  --dsw-specific-sidebar-fill: transparent !important;",
			"}"
		].join("\n");
		(doc.head || doc.documentElement).appendChild(node);
	}

	// Everything opaque between the layer and the first piece of content must
	// yield while a wallpaper is on.
	//
	// This is a stylesheet gated on `body[data-easy-wall]`, not inline styles,
	// because the shell is React-rendered: the frame and its columns are
	// re-created on navigation, and an inline declaration written once would be
	// gone by the next render. A gated rule re-applies to whatever exists.
	//
	// The surfaces are named individually rather than with one blanket
	// `* { background: transparent }`, for two reasons: a blanket rule would also
	// punch through the style packs' own plates (清宵's paper grain, cyberpunk's
	// 底板, both of which are deliberate layers *above* the wallpaper with their
	// own opacity sliders), and it would repaint every panel in the app.
	//
	// The chain, and what each part costs if left opaque:
	//
	//   html                — its colour paints over the layer outright
	//   body                — propagates its colour to the canvas
	//   _frame              — `background: var(--dsw-alias-bg-base)`
	//   _frame::before      — the titlebar band, painted separately
	//   _centerCol          — `background: var(--dsw-alias-bg-base)`
	//   _sidebarCol         — `background: var(--dsw-specific-sidebar-fill)`
	//   _tabHost/_mainPanel — the tab body's own fill
	//
	// `_frame` is pinned through `:has(> _sidebarCol)`: this build ships eleven
	// distinct `_frame` classes, and a bare substring match would rim every
	// nested panel. The columns are then scoped as descendants of that pinned
	// frame so a same-named class inside a plugin panel is not touched.
	//
	// `!important` is required here: the host's rules are ordinary class
	// selectors, and some of them (`[data-windows-titlebar] ._frame`) are more
	// specific than anything we can write against a hashed class name.
	const SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";

	// What the structural clear must leave alone: anything that is a popup.
	//
	// Written structurally, never by plugin class name. A plugin's own class
	// names are that plugin's business and may be renamed at any version; DSH's
	// own container classes are content-hashed and change on every build. What
	// is stable is the *role*:
	//
	//   dialog / [role='dialog'] / [aria-modal='true']  — a modal or modeless
	//     dialog. `dsh-cost-meter`'s 费用明细 is a native `<dialog>` with
	//     `role="dialog"`, so this covers it without knowing the plugin exists.
	//   [aria-haspopup='dialog']                        — a control that owns a
	//     dialog, kept for builds that wrap the popup in a labelled container.
	//   [popover]                                       — the native popover API,
	//     which floats above the page on its own top layer.
	//   [data-shortcut-modal]                           — DSH's own modal marker,
	//     already used by the cyberpunk pack for the same reason.
	//
	const POPUP_MATCH = [
		"dialog",
		"[role='dialog']",
		"[role='alertdialog']",
		"[aria-modal='true']",
		"[aria-haspopup='dialog']",
		"[popover]",
		"[data-shortcut-modal]"
	].join(", ");

	// `:not(X):not(X *)` — the node, and anything inside it.
	//
	// Written as one `:not()` per branch with the subtree form *inside* it:
	// `:not(dialog, dialog *)`. An earlier version chained them
	// (`:not(dialog):not(dialog *)`) which is NOT equivalent for the compound
	// branches: `*:not([role='dialog']):not([role='dialog'] *)` only exempts an
	// element that is neither a dialog nor inside one, but the same element then
	// still has to satisfy `:not(dialog)` — so a `[role='dialog']` div was
	// excluded from the exemption and stayed transparent. Measured in a real
	// engine: the `role=dialog` div came back `rgba(0,0,0,0)`.
	const POPUP_EXEMPT = POPUP_MATCH
		.split(", ")
		.map((sel) => ":not(" + sel + ", " + sel + " *)")
		.join("");


	// `data-easy-wall` on `body` is the gate. It is removed on switch-off, which
	// restores every surface in one step and leaves no inline residue behind —
	// the failure mode an imperative restore always risks.
	const HOST_ATTR = "data-easy-wall";

	function applyLayerHost(on) {
		const body = doc.body;
		if (body === null || body === undefined) return;
		if (on) body.setAttribute(HOST_ATTR, "");
		else body.removeAttribute(HOST_ATTR);
	}

	// Is the layer still in the page?
	//
	// `parentNode` is the reliable half: both a real `remove()` and our own
	// `removeChild()` null it, and a stub DOM that omits `isConnected` still
	// answers correctly. `isConnected` is consulted only when it is defined,
	// so a build that adds it is believed.
	function layerAlive() {
		if (layer === null) return false;
		if (layer.isConnected === false) return false;
		return layer.parentNode !== null && layer.parentNode !== undefined;
	}

	function ensureLayer() {
		if (layerAlive()) return layer;
		ensureStyle();
		// The previous layer was detached from the page, and its media went
		// with it. Reset the bookkeeping before rebuilding: leaving
		// `currentToken` set makes the caller's token comparison report
		// "already showing" for an element that is no longer in the document,
		// which is how a style switch used to leave the wallpaper permanently
		// blank while the runtime believed it was still playing.
		clearMedia();
		layer = doc.createElement("div");
		layer.id = LAYER_ID;
		layer.setAttribute(LAYER_MARK, "");
		layer.setAttribute("aria-hidden", "true");
		const scrim = doc.createElement("div");
		scrim.className = "easy-wall-scrim";
		layer.appendChild(scrim);
		(doc.body || doc.documentElement).appendChild(layer);
		return layer;
	}

	function dropNode(node) {
		if (node === null || node === undefined) return;
		try {
			if (typeof node.pause === "function") node.pause();
		} catch (error) { /* gone */ }
		try { node.removeAttribute("src"); } catch (error) { /* not an element */ }
		try { node.load(); } catch (error) { /* not a media element */ }
		if (node.parentNode !== null && node.parentNode !== undefined) node.parentNode.removeChild(node);
	}

	function clearMedia() {
		// The canvas holds a texture of the element that is about to go away,
		// so it goes first. Leaving it behind would paint a frozen frame of the
		// previous wallpaper over the next one.
		releaseCanvas();
		dropWebStill();
		settleFx();
		// The outgoing element is already detached from `media`, so it has to be
		// released explicitly. Without this every transition would leak one
		// <video> that keeps its decoder for the page's lifetime.
		dropNode(outgoing);
		outgoing = null;
		if (media === null) return;
		dropNode(media);
		media = null;
		currentToken = "";
		currentEntryRef = null;
		// A new element deserves its own error report; see `bindMediaError()`.
		mediaErrorReported = false;
		stallAt = 0;
	}

	// A web project is a sandboxed iframe: it has no `pause()`, and there is no
	// way to freeze its script from the outside. Pausing one therefore means
	// taking the frame out and leaving the author's poster in its place — the
	// picture stays, the movement stops, which is what "pause" means everywhere
	// else in this file.
	//
	// The still is rebuilt from `currentEntryRef`, so `resumeWeb()` can put the
	// real frame back. It is tagged `data-easy-wall-still` rather than
	// `data-easy-motion`: nothing in this runtime may carry the pack sweep tag.
	function holdWebPause() {
		if (media === null || media.tagName !== "IFRAME") return;
		if (webStill !== null || webPaused) return;
		const entry = currentEntryRef;
		const src = entry === null || entry === undefined
			? ""
			: entry.poster !== undefined && entry.poster !== null
				? endpoint + "/media/" + entry.poster
				: "";
		// No poster means no still to show. An empty frame behind the app is
		// still a valid "paused" state, so the frame goes either way.
		let node = null;
		if (src !== "") {
			node = doc.createElement("img");
			node.setAttribute("data-easy-wall-still", "");
			node.setAttribute("aria-hidden", "true");
			node.alt = "";
			node.src = src;
			if (layer !== null) insertBelowScrim(node);
			webStill = node;
		}
		if (media.parentNode !== null) media.parentNode.removeChild(media);
		// `media` must stop naming the detached frame. It is no longer in the
		// document, so every caller that consults it — `resumeIfPaused()`,
		// `setSourceHidden()`, `show()`'s same-token check — would otherwise be
		// answering about an element the user cannot see.
		media = null;
		webPaused = true;
	}

	function dropWebStill() {
		webPaused = false;
		if (webStill === null) return;
		if (webStill.parentNode !== null) webStill.parentNode.removeChild(webStill);
		webStill = null;
	}

	function resumeWeb() {
		dropWebStill();
		// Re-mounting the frame is the only way back: its script starts over,
		// which for a clock or an audio visualiser is the same thing the user
		// sees after any pause.
		if (currentEntryRef === null) return;
		if (media !== null && media.tagName === "IFRAME") return;
		const entry = currentEntryRef;
		currentToken = "";
		show(entry);
	}

	function paintVars() {
		if (layer === null) return;
		const s = layer.style;
		const fit = cfg.fit === "contain" || cfg.fit === "fill" || cfg.fit === "cover" ? cfg.fit : "cover";
		s.setProperty("--easy-wall-fit", fit);
		const posX = clampNumber(cfg.posX, 0, 100, 50);
		const posY = clampNumber(cfg.posY, 0, 100, 50);
		s.setProperty("--easy-wall-pos", posX + "% " + posY + "%");
		s.setProperty("--easy-wall-opacity", String(Math.max(0, Math.min(1, (cfg.opacity === undefined ? 100 : cfg.opacity) / 100))));
		s.setProperty("--easy-wall-blur", String(Math.max(0, cfg.blur === undefined ? 0 : cfg.blur)) + "px");
		// The three colour filters are percentages, so 100 is identity and the
		// compositor has nothing to undo. `scale` is a plain multiplier: the
		// stylesheet multiplies it by its own 1.02 blur-fringe margin.
		s.setProperty("--easy-wall-brightness", clampNumber(cfg.brightness, 0, 200, 100) + "%");
		s.setProperty("--easy-wall-contrast", clampNumber(cfg.contrast, 0, 200, 100) + "%");
		s.setProperty("--easy-wall-saturate", clampNumber(cfg.saturate, 0, 200, 100) + "%");
		s.setProperty("--easy-wall-scale", (clampNumber(cfg.scale, 50, 200, 100) / 100).toFixed(2));
		const dim = Math.max(0, Math.min(1, (cfg.dim === undefined ? 30 : cfg.dim) / 100));
		// Black scrim at the requested strength; a tint option would go here.
		s.setProperty("--easy-wall-scrim", "rgba(0,0,0," + dim.toFixed(3) + ")");
		refreshUv();
	}

	// The shader's fitting numbers. Recomputed on every config write and again
	// at the top of each frame, because a video reports its dimensions only
	// after the first frame has decoded — the fit is wrong until then, and the
	// element does not tell us when that happens.
	function refreshUv() {
		if (layer === null || cfg === null) return;
		const fit = cfg.fit === "contain" || cfg.fit === "fill" || cfg.fit === "cover" ? cfg.fit : "cover";
		const posX = clampNumber(cfg.posX, 0, 100, 50);
		const posY = clampNumber(cfg.posY, 0, 100, 50);
		uvState = computeFit(fit, posX, posY, clampNumber(cfg.scale, 50, 200, 100) / 100);
	}

	// Clamped numeric read of one config key. The hub validates its own writes,
	// but the runtime is also driven by a stale config file from a previous
	// version, where a key may be absent or a string.
	function clampNumber(value, low, high, fallback) {
		const n = typeof value === "number" && isFinite(value) ? value : Number(value);
		if (!isFinite(n)) return fallback;
		return Math.max(low, Math.min(high, n));
	}

	// Intrinsic aspect of whatever is decoding, and of the viewport.
	function sourceAspect() {
		if (media === null) return 0;
		if (media.tagName === "VIDEO") {
			const w = media.videoWidth;
			const h = media.videoHeight;
			if (w > 0 && h > 0) return w / h;
			// Before the first frame the dimensions are 0. The poster's own
			// aspect is the best guess available; otherwise the caller falls
			// back to "no cropping", which is visually identical to fill.
			return 0;
		}
		const nw = media.naturalWidth;
		const nh = media.naturalHeight;
		if (nw > 0 && nh > 0) return nw / nh;
		return 0;
	}

	function destAspect() {
		const w = layer === null ? 0 : layer.clientWidth;
		const h = layer === null ? 0 : layer.clientHeight;
		if (w > 0 && h > 0) return w / h;
		const ww = win.innerWidth;
		const wh = win.innerHeight;
		if (ww > 0 && wh > 0) return ww / wh;
		return 0;
	}

	// The shader's replacement for `object-fit`.
	//
	// `cover` and `fill` both draw a full-viewport quad and differ only in how
	// much of the texture it samples: cover narrows one axis, which crops. That
	// is exactly what `u_uvScale` / `u_uvOffset` express.
	//
	// `contain` cannot be expressed that way — it needs *empty* pixels beside
	// the picture, and sampling a smaller uv range would crop instead of
	// letterbox. So contain shrinks the quad (`u_quad`) and leaves the rest of
	// the canvas untouched, which is why the canvas itself is transparent.
	function computeFit(fit, posX, posY, userScale) {
		const src = sourceAspect();
		const dst = destAspect();
		// Unknown dimensions: no cropping at all, i.e. `fill`.
		const ratio = src > 0 && dst > 0 ? src / dst : 1;
		let qx = 1;
		let qy = 1;
		let sx = 1;
		let sy = 1;
		if (fit === "cover") {
			if (ratio > 1) sx = 1 / ratio;
			else sy = ratio;
		} else if (fit === "contain") {
			if (ratio > 1) qy = 1 / ratio;
			else qx = ratio;
			// The user's zoom applies to the quad here, since the picture has
			// no cropping axis to narrow.
			qx *= userScale;
			qy *= userScale;
		} else {
			// `fill` stretches the whole texture across the whole quad, so the
			// zoom has to narrow the sampling window or it would do nothing.
			sx = 1;
			sy = 1;
		}
		if (fit !== "contain") {
			// A larger scale means a smaller sampling window, i.e. a bigger
			// picture — the same direction as the CSS `scale()` transform.
			sx *= 1 / userScale;
			sy *= 1 / userScale;
		}
		// Position reveals the right/bottom edge at 100% and the left/top edge
		// at 0%: `(uvScale - 1)` is negative, so subtracting it slides the
		// window toward the end of the texture.
		//
		// The two axes are not symmetric. Texture rows are uploaded flipped
		// (UNPACK_FLIP_Y_WEBGL), so uv.y grows from the bottom of the picture
		// upward while the quad's v also grows upward — which means "top of the
		// picture" is uv.y = 1, the end of the range, and posY = 0 has to
		// anchor there rather than at zero.
		const ox = (sx - 1) * (posX / 100);
		const oy = (sy - 1) * (1 - posY / 100);
		// Quad placement, in NDC: a shrunk quad has to be pushed away from the
		// centre, and the same 0→100 direction applies.
		const qox = (1 - qx) * (posX / 100 - 0.5) * 2;
		const qoy = (1 - qy) * (0.5 - posY / 100) * 2;
		return { sx, sy, ox, oy, qx, qy, qox, qoy };
	}

	function mediaUrl(token) {
		return endpoint + "/media/" + token;
	}

	// One report per mounted media element, not per error event: a broken source
	// fires `error` more than once, and each report costs the hub a full folder
	// scan. `clearMedia()` resets the flag so the next element gets its own
	// chance.
	function bindMediaError(node) {
		if (onMediaError === null || node === null) return;
		const handler = () => {
			// A token that failed to load is skipped by the rotation for the rest
			// of the session. The file may come back, so this is not persisted,
			// and `goTo()` clears it — asking for that picture by hand must be
			// allowed to try again.
			if (currentToken !== "") deadTokens.add(currentToken);
			if (mediaErrorReported) return;
			mediaErrorReported = true;
			try { onMediaError(); } catch (error) { /* the hub logs its own */ }
		};
		if (typeof node.addEventListener === "function") {
			node.addEventListener("error", handler);
		} else {
			node.onerror = handler;
		}
	}

	// A buffering stall is indistinguishable from a pause on screen: the last
	// decoded frame stays up and nothing moves. The element knows the difference,
	// so its own events are the record — `waiting`/`stalled` mark the moment,
	// `playing` clears it, and `diagnose()` publishes the age. Without this a
	// 「播一会儿就停」 report can only be answered by guessing between a pause
	// hold and the disk.
	function bindStall(node) {
		stallAt = 0;
		if (typeof node.addEventListener !== "function") return;
		node.addEventListener("waiting", () => { stallAt = nowMs(); });
		node.addEventListener("stalled", () => { stallAt = nowMs(); });
		node.addEventListener("playing", () => { stallAt = 0; });
	}

	// "Reduce motion" is a preference about animation, not about presence: the
	// picture stays, the movement stops. Kept as a helper so both the first
	// `configure()` and a later media swap apply the same rule.
	function prefersStill() {
		if (typeof win.matchMedia !== "function") return false;
		try {
			const query = win.matchMedia("(prefers-reduced-motion: reduce)");
			return query !== null && query !== undefined && query.matches === true;
		} catch (error) {
			return false;
		}
	}

	// Does the system preference actually hold the picture, right now?
	//
	// The user's own switch wins. `ignoreReducedMotion` is checked here rather
	// than at the call sites for the same reason the pause guards live in
	// `resumeIfPaused()`: `applyStill()`, `show()` and the media-preference
	// listener all ask this one question, and three copies of the condition
	// would drift.
	function holdsStill() {
		if (cfg !== null && cfg.ignoreReducedMotion === true) return false;
		return prefersStill();
	}

	// A web project is an <iframe>: its script owns its own animation and
	// nothing here can pause it frame by frame. Freezing one means swapping in
	// its poster, which is a different, heavier behaviour — and the panel used
	// to announce "画面静止" for these while the project kept running. They are
	// treated as content rather than decoration, so the preference does not
	// reach them and the panel does not claim it did.
	function stillApplies(entry) {
		const target = entry === undefined ? currentEntryRef : entry;
		if (target === null || target === undefined) return false;
		return target.kind === "video";
	}

	// A video that is paused but present is the correct answer for a still
	// preference; an animated one is correct otherwise. Never `display: none`.
	//
	// **It has to be symmetric.** The first version only paused:
	//
	//     if (!prefersStill()) return;   // "not still" was a no-op
	//     media.pause();
	//
	// so a true preference stopped the video permanently — nothing else in this
	// file calls `play()` except `show()` and `resumeIfPaused()`, and
	// `configure()` runs on every slider tick, re-pausing each time. Measured on
	// the real entry: `paused: true`, `currentTime: 0`, `loop: true` — the first
	// frame sat still and read as "played once then stopped".
	//
	// Resuming goes through `resumeIfPaused()`, which already refuses while any
	// other pause hold is asserted or the document is hidden — so turning the
	// preference off cannot override "the tab is in the background".
	function applyStill() {
		const hold = holdsStill() && stillApplies();
		pausedBy.still = hold;
		if (hold) {
			if (media !== null && media.tagName === "VIDEO") {
				try { media.pause(); } catch (error) { /* gone */ }
			}
			// The canvas loop would otherwise keep uploading an unchanged frame
			// at `cfg.fps` forever. One frame is already on screen; the loop has
			// nothing to add.
			stopLoop();
			return;
		}
		resumeIfPaused();
	}

	// Re-selecting what is already on screen must still start it.
	//
	// The early return below is what keeps a settings tweak from tearing down
	// and rebuilding the element (which would restart a video from zero and
	// re-request a few hundred megabytes). But it also swallowed the commit:
	// after the tab had been hidden, or after any pause, pressing 「选择」 on the
	// entry that happened to be showing did nothing — the element was there,
	// paused, and `show()` returned before reaching `play()`.
	//
	// **The guards live here, not at the call sites.** `configure()` reaches
	// this through three different paths (the same-token branch, `applyStill()`
	// and `releaseStalePause()`), and each of them used to re-check a different
	// subset. The probe caught the consequence: with the document hidden,
	// `applyStill()` correctly refused to resume and then the same-token branch
	// resumed anyway. One gate, checked once, is the only version that cannot
	// disagree with itself.
	function resumeIfPaused() {
		if (cfg === null || cfg.enabled !== true) return;
		if (pausedBy.blur || pausedBy.hidden || pausedBy.sleep || pausedBy.manual || pausedBy.still) return;
		if (doc.hidden) return;
		// A web project cannot be resumed in place — it was removed outright.
		// Rebuilding it is the resume, and it has no `paused` flag to consult.
		if (webPaused) { resumeWeb(); return; }
		if (media === null || media.tagName !== "VIDEO") return;
		if (media.paused !== true) return;
		const attempt = typeof media.play === "function" ? media.play() : null;
		if (attempt !== null && typeof attempt.catch === "function") {
			attempt.catch(() => { /* refused without a gesture; the frame stays */ });
		}
	}

	// A one-entry rotation has nothing to advance TO, and `show()` refuses to
	// rebuild an element whose token is already mounted — so the tick used to
	// switch nothing, arm no countdown, and leave the feature looking dead.
	//
	// Re-mounting is not the answer either: `mountEntry()` inserts a fresh node
	// without releasing the one it replaces, so a single-image list grew one
	// <img> per interval for as long as the app stayed open. Restarting the
	// element that is already there is what a one-entry rotation means, and it
	// allocates nothing.
	function restartInPlace() {
		if (media === null) return;
		if (media.tagName === "VIDEO") {
			try { media.currentTime = 0; } catch (error) { /* not seekable yet */ }
			// `resumeIfPaused()` is the gate: a manual pause or a hidden window
			// must survive the tick, exactly as it does for a real switch.
			resumeIfPaused();
			return;
		}
		// An image has no clock, and a web project's frame animates on its own.
		// Nothing to restart; the countdown is the whole point.
	}

	// ── pause reconciliation ──
	//
	// Every automatic hold is released by an EVENT: `sleep` by the next frame,
	// `hidden` by `visibilitychange`, `blur` by `focus`, `still` by the
	// media-query listener. When one of those events never arrives the picture
	// stays paused and nothing on screen explains why. Measured in a stub DOM:
	// flipping `document.hidden` back to false without dispatching
	// `visibilitychange` leaves `pausedBy.hidden === true` for the rest of the
	// session, with `doc.hidden === false` the whole time — the
	// 「播一会儿就停住，而且不会自己恢复」 report.
	//
	// Chromium can also suspend a media element on its own (occluded or
	// backgrounded window, power saving) without touching `pausedBy` at all.
	//
	// This asks the only question that matters afterwards: which holds are still
	// RELEVANT right now? It runs on a wall-clock interval rather than an
	// animation frame on purpose — rAF is exactly what gets throttled when the
	// window is backgrounded, so a frame-driven check would be silent in the one
	// case it exists for.
	const RECONCILE_MS = 1000;

	function reconcilePause() {
		if (destroyed || cfg === null || cfg.enabled !== true) return;
		// The user's own pause is an instruction, not an inference. Nothing here
		// may override it — and `setPaused()` is the only writer of `manual`.
		if (pausedBy.manual) return;
		if (pausedBy.hidden && doc.hidden !== true) pausedBy.hidden = false;
		if (pausedBy.blur && cfg.pauseBlur !== true) pausedBy.blur = false;
		if (pausedBy.sleep && cfg.pauseSleep !== true) pausedBy.sleep = false;
		if (pausedBy.still && !holdsStill()) pausedBy.still = false;
		if (pausedBy.blur || pausedBy.hidden || pausedBy.sleep || pausedBy.still) return;
		if (doc.hidden === true) return;
		if (media === null || media.tagName !== "VIDEO") return;
		// A file that will never play is not made to play by asking again.
		if (media.error !== null && media.error !== undefined) return;
		// A finished video does not resume from `play()`; it has to be rewound.
		if (media.ended === true && media.loop === true) { restartInPlace(); return; }
		if (media.paused === true) resumeIfPaused();
	}

	function startPauseWatchdog() {
		if (pauseWatchdog !== 0) return;
		pauseWatchdog = setInterval(reconcilePause, RECONCILE_MS);
	}

	function stopPauseWatchdog() {
		if (pauseWatchdog === 0) return;
		clearInterval(pauseWatchdog);
		pauseWatchdog = 0;
	}

	// The 播放 / 暂停 button. `manual` is a real pause hold, so it composes with
	// the three automatic ones instead of overriding them: pressing play while
	// the window is minimised must not start decoding again.
	function setPaused(next) {
		pausedBy.manual = next === true;
		if (pausedBy.manual) {
			if (media !== null && media.tagName === "VIDEO") {
				try { media.pause(); } catch (error) { /* gone */ }
			} else if (media !== null && media.tagName === "IFRAME") {
				holdWebPause();
			}
			return;
		}
		resumeIfPaused();
	}

	// What the button should read. `manual` is the user's own intent; the three
	// automatic holds are reported separately so the panel can say *why* a
	// picture is not moving when the button itself says 「暂停」.
	function pauseState() {
		return {
			manual: pausedBy.manual,
			auto: pausedBy.blur || pausedBy.hidden || pausedBy.sleep,
			by: { ...pausedBy },
			hidden: doc.hidden,
			// `still` is what is actually holding the picture — it already
			// folds in the user's switch and the media kind. `prefers` is the
			// raw system answer, which the panel needs to offer the switch at
			// the right moment: a video held still, not an image that was never
			// going to move.
			still: pausedBy.still,
			prefers: prefersStill(),
			ignore: cfg !== null && cfg.ignoreReducedMotion === true
		};
	}

	// Does the mounted media have an audio track?
	//
	// Chromium exposes no `audioTracks` and no `mozHasAudio`, so the answer is
	// assembled from what is actually available and is honestly reported as
	// `"unknown"` until something is. The panel disables the mute button only on
	// a definite `"no"`/`"na"`, never on `"unknown"`.
	function audioState() {
		if (media === null) return "na";
		if (media.tagName !== "VIDEO") return "na";
		// Firefox.
		if (typeof media.mozHasAudio === "boolean") return media.mozHasAudio ? "yes" : "no";
		// Chromium's own track list, when present.
		const tracks = media.audioTracks;
		if (tracks !== null && tracks !== undefined && typeof tracks.length === "number") {
			return tracks.length > 0 ? "yes" : "no";
		}
		// Bytes the decoder produced for an audio stream. This is the only
		// signal Chromium gives, and it is cumulative, so it means "yes" and
		// never "no" — a zero before playback proves nothing.
		if (typeof media.webkitAudioDecodedByteCount === "number" && media.webkitAudioDecodedByteCount > 0) {
			return "yes";
		}
		// A video that has been running for a while without decoding a single
		// audio byte is silent. The 1.5 s floor keeps a just-mounted element
		// from being written off before its first frame.
		if (media.readyState >= 3 && media.currentTime > 1.5 && typeof media.webkitAudioDecodedByteCount === "number") {
			return "no";
		}
		return "unknown";
	}

	// ── playback speed ──
	//
	// `playbackRate` belongs to the element, so it is re-applied whenever a new
	// one is created and whenever the slider moves. Only <video> has it: on an
	// <img> or a framed project this is a no-op by construction, not a guard
	// the caller has to remember.
	function applySpeed() {
		if (cfg === null) return;
		const rate = Math.max(0.1, Math.min(2, (cfg.speed === undefined ? 100 : cfg.speed) / 100));
		if (media !== null && media.tagName === "VIDEO") {
			try { media.playbackRate = rate; } catch (error) { /* some builds refuse */ }
		}
	}

	// ── the canvas pipeline ──
	//
	// The native path is what the browser composites for free: an <img> or
	// <video> with object-fit. A canvas buys three things that path cannot
	// express — a frame-rate cap, MSAA, and a render scale — so it is only
	// switched on when the user actually asked for one of them. Default
	// settings therefore cost nothing.
	//
	// 0.11.3 removed the `perfMode` policy that used to sit here (a three-way
	// "pause / throttle / do nothing" for a covered window). What replaced it is
	// nothing: `pauseHidden` is once again the only thing that decides whether
	// another window holds the picture. Two of the removed values duplicated
	// that switch, and the throttling value needed a browser probe to verify
	// that nobody wrote — shipping an unverified frame-rate claim was worse than
	// shipping no option at all.
	//
	// A config written by an older build may still carry `perfMode`; the hub
	// drops it on read (`purgeRetired()`), so nothing here needs to know.

	// A config written by an older build has none of these keys, and an absent
	// key must mean "default", not "requested": otherwise every existing
	// installation would silently move to the canvas path on upgrade.
	function needsCanvas() {
		if (cfg === null) return false;
		const fps = cfg.fps === undefined ? 25 : cfg.fps;
		const aa = cfg.aa === undefined ? "none" : cfg.aa;
		const quality = cfg.quality === undefined ? 100 : cfg.quality;
		return fps !== 25 || aa !== "none" || quality !== 100;
	}

	const GL_VERTEX_SOURCE = [
		"attribute vec2 a_pos;",
		// A vec4, not two vec2s: `contain` shrinks the quad on one axis and
		// leaves the other at full size, and the vertex shader has to be able to
		// express that independently on each side.
		"uniform vec4 u_quad;",
		"varying vec2 v_uv;",
		"void main() {",
		// The quad's own corners always map the full texture; the fitting is
		// applied in the fragment shader, so `contain` only has to shrink the
		// quad while the uv range stays complete.
		"  v_uv = vec2(a_pos.x * 0.5 + 0.5, a_pos.y * 0.5 + 0.5);",
		"  gl_Position = vec4(a_pos * u_quad.xy + u_quad.zw, 0.0, 1.0);",
		"}"
	].join("\n");

	const GL_FRAGMENT_SOURCE = [
		"precision mediump float;",
		"uniform sampler2D u_tex;",
		"uniform vec2 u_uvScale;",
		"uniform vec2 u_uvOffset;",
		"varying vec2 v_uv;",
		"void main() {",
		// `u_uvOffset` is `(uvScale - 1) * pos`, i.e. negative once the window
		// is narrower than the texture, so it is subtracted: the window slides
		// toward the bottom-right as `pos` grows.
		"  vec2 uv = v_uv * u_uvScale - u_uvOffset;",
		"  gl_FragColor = texture2D(u_tex, uv);",
		"}"
	].join("\n");

	let frameRaf = 0;
	let lastDraw = 0;
	let sleepRaf = 0;
	let lastTick = 0;

	function nowMs() {
		if (typeof performance !== "undefined" && performance !== null && typeof performance.now === "function") {
			return performance.now();
		}
		return Date.now();
	}

	function hasRaf() {
		return typeof win.requestAnimationFrame === "function";
	}

	function rafRequest(fn) {
		if (!hasRaf()) return 0;
		return win.requestAnimationFrame(fn);
	}

	function rafCancel(id) {
		if (id === 0) return;
		if (typeof win.cancelAnimationFrame === "function") win.cancelAnimationFrame(id);
	}

	function aaSamples(aa) {
		if (aa === "msaa2") return 2;
		if (aa === "msaa4") return 4;
		if (aa === "msaa8") return 8;
		return 0;
	}

	function insertBelowScrim(node) {
		if (layer === null) return;
		let scrim = null;
		for (let i = 0; i < layer.children.length; i += 1) {
			if (layer.children[i].className === "easy-wall-scrim") { scrim = layer.children[i]; break; }
		}
		// The scrim must stay the last child so it dims the picture; the canvas
		// goes underneath it, like the media it replaces.
		if (scrim !== null) layer.insertBefore(node, scrim);
		else layer.appendChild(node);
	}

	// ── transitions ──
	//
	// Seven ways to swap one wallpaper for the next. Three facts shape all of
	// them:
	//
	//   · **Paint order is measured, not assumed.** `mountEntry()` inserts at
	//     `box.firstChild`, but the outgoing node is never removed, so it is
	//     still holding that slot and the new node lands AFTER it. The old
	//     picture therefore paints UNDER the new one, and "old fades out" is a
	//     clean crossfade: the app sees the new picture at full strength while
	//     the old one dissolves over it.
	//
	//     The reverse (new on top, fading in) stacks two half-transparent layers
	//     and produces a visible dark band at the midpoint — 0.5 + 0.5·0.5 = 0.75
	//     coverage, not 1.0. The probe pins the actual order so this cannot
	//     silently flip.
	//
	//   · **`scale` / `translate` are used as longhands, never `transform`.**
	//     The media elements already carry
	//     `transform: scale(calc(var(--easy-wall-scale) * 1.02))` — the 1.02 is
	//     the blur-fringe margin. Animating `transform` replaces that whole
	//     declaration, so mid-transition the margin vanishes and the blur
	//     fringe shows, then snaps back at the end. The independent properties
	//     compose on top of `transform` and leave it alone.
	//
	//   · **Never on a cold open.** A transition on first paint would play
	//     while the shell is still laying out; `show()` asks for one only when
	//     there is something to move away from.

	const FX_WARPS = { cut: 0, fade: 0, dip: 0, zoom: 1, slide: 1, wipe: 0, iris: 0 };

	function fxName() {
		const wanted = cfg === null ? "" : cfg.fx;
		const known = ["cut", "fade", "dip", "zoom", "slide", "wipe", "iris"];
		const name = known.indexOf(wanted) === -1 ? "fade" : wanted;
		// 「减少动态效果」 means do not animate. This is where that is enforced for
		// transitions — 0.9.2's lesson was that the preference must not delete
		// the picture, but it still governs whether anything moves.
		if (holdsStill()) return "cut";
		return name;
	}

	function fxDuration() {
		const n = Number(cfg === null ? 1500 : cfg.fxMs);
		if (!isFinite(n)) return 1500;
		return Math.max(500, Math.min(5000, Math.round(n / 100) * 100));
	}

	function fxPerfMode() {
		return cfg !== null && cfg.fxPerf === "quality" ? "quality" : "perf";
	}

	function fxBaseColor() {
		const which = cfg === null ? "black" : cfg.fxBase;
		if (which === "white") return "#ffffff";
		if (which === "page") return "transparent";
		return "#000000";
	}

	function canAnimate() {
		return layer !== null
			&& typeof layer.animate === "function";
	}

	// Where an effect can actually run. `null` means "no transition": a hard
	// cut, or an environment without the Web Animations API.
	function fxPlan() {
		const name = fxName();
		if (name === "cut") return null;
		if (!canAnimate()) return null;
		return { name, ms: fxDuration(), perf: fxPerfMode() };
	}

	function settleFx() {
		clearTimeout(fxTimer);
		fxTimer = 0;
		for (const anim of fxRuns) {
			try { anim.cancel(); } catch (error) { /* already finished */ }
		}
		fxRuns = [];
		if (fxStill !== null) {
			if (fxStill.parentNode !== null && fxStill.parentNode !== undefined) fxStill.parentNode.removeChild(fxStill);
			fxStill = null;
		}
		if (outgoing !== null) {
			dropNode(outgoing);
			outgoing = null;
		}
		outgoingEntry = null;
		clearFxStyles();
	}

	// Inline styles the effects write. They have to be cleared or the next
	// transition inherits them: a leftover `zIndex: 1` puts the *outgoing*
	// picture on top during a crossfade, and a leftover `translate` shifts the
	// picture that is supposed to be static.
	function clearFxStyles() {
		if (media === null) return;
		const s = media.style;
		if (s === null || s === undefined) return;
		try {
			s.zIndex = "";
			s.clipPath = "";
			s.translate = "";
			s.scale = "";
			s.opacity = "";
			s.maskImage = "";
			s.webkitMaskImage = "";
			s.maskSize = "";
			s.webkitMaskSize = "";
		} catch (error) { /* no style object */ }
	}

	// Remove the outgoing picture once its animation has played. Deliberately
	// NOT `settleFx()`: that cancels the animations, and a `fill: "both"`
	// animation snapped back to its base value for one frame before the node is
	// removed is exactly the flash this avoids.
	function finishFx() {
		clearTimeout(fxTimer);
		fxTimer = 0;
		fxRuns = [];
		if (fxStill !== null) {
			if (fxStill.parentNode !== null && fxStill.parentNode !== undefined) fxStill.parentNode.removeChild(fxStill);
			fxStill = null;
		}
		if (outgoing !== null) {
			dropNode(outgoing);
			outgoing = null;
		}
		outgoingEntry = null;
		clearFxStyles();
	}

	function runFx(node, frames, opts) {
		let anim = null;
		try {
			anim = node.animate(frames, opts);
		} catch (error) {
			return null;
		}
		if (anim === null || anim === undefined) return null;
		fxRuns.push(anim);
		return anim;
	}

	// Take the current canvas contents into a plain <img> so the shader loop can
	// stop while the old picture is still visible.
	//
	// A canvas-path wallpaper keeps its <video> at `visibility: hidden` and
	// paints through WebGL, so fading the media element out would fade
	// something nobody can see. The snapshot is the only way to keep the
	// picture on screen during the fade. Cost is one full-viewport blit
	// (about 33 MB at 4K) for the duration of the transition.
	function freezeCanvas() {
		if (canvas === null || canvasOk !== true) return false;
		let snap = null;
		try {
			snap = doc.createElement("canvas");
			snap.setAttribute("data-easy-wall-still", "");
			snap.setAttribute("aria-hidden", "true");
			snap.width = canvas.width;
			snap.height = canvas.height;
			snap.style.position = "absolute";
			snap.style.inset = "0";
			snap.style.width = "100%";
			snap.style.height = "100%";
			snap.style.opacity = "var(--easy-wall-opacity, 1)";
			snap.style.filter = "blur(var(--easy-wall-blur, 0px)) brightness(var(--easy-wall-brightness, 100%)) contrast(var(--easy-wall-contrast, 100%)) saturate(var(--easy-wall-saturate, 100%))";
			const ctx = snap.getContext("2d");
			if (ctx === null) return false;
			ctx.drawImage(canvas, 0, 0);
		} catch (error) {
			return false;
		}
		insertBelowScrim(snap);
		fxStill = snap;
		stopLoop();
		return true;
	}

	// Freeze the outgoing element for a `perf` transition: a paused video keeps
	// its last frame and decodes nothing, and a paused web project is its
	// poster (see `holdWebPause()`). Returns the node to animate.
	function freezeOutgoing() {
		const node = outgoing;
		if (node === null) return null;
		if (node.tagName === "VIDEO") {
			try { node.pause(); } catch (error) { /* gone */ }
			return node;
		}
		// An iframe cannot be frozen or captured from here: it is another
		// origin's document. Replace it with the author's poster.
		if (node.tagName === "IFRAME") {
			const entry = outgoingEntry;
			const src = entry === null || entry === undefined || entry.poster === undefined || entry.poster === null
				? ""
				: endpoint + "/media/" + entry.poster;
			if (src === "") return node;
			const still = doc.createElement("img");
			still.setAttribute("data-easy-wall-still", "");
			still.setAttribute("aria-hidden", "true");
			still.alt = "";
			still.src = src;
			if (node.parentNode !== null) node.parentNode.insertBefore(still, node);
			node.parentNode.removeChild(node);
			outgoing = still;
			return still;
		}
		return node;
	}

	// The transition's start. Called from `show()` after the new element is in
	// the document, with the old node already parked in `outgoing`.
	function beginFx(plan) {
		if (plan === null) return;
		if (outgoing === null && fxStill === null) return;
		// One cleanup for every effect, armed before the branches below: the
		// timer removes the outgoing node and the inline styles even for a path
		// whose `animate()` threw and produced no handle to wait on.
		//
		// Bare `setTimeout`, not `win.setTimeout`: the probe replaces the global
		// timer to control rotation, and the transition cleanup has to be
		// observable through the same seam.
		fxTimer = setTimeout(finishFx, plan.ms + 120);
		const ease = "cubic-bezier(0.4, 0, 0.2, 1)";
		const ms = plan.ms;
		const opts = { duration: ms, easing: ease, fill: "both" };
		const old = plan.perf === "perf" ? freezeOutgoing() : outgoing;
		// The element's *computed* opacity, not 1: a user who set 70% would see
		// one frame at full strength if the animation started from a literal 1.
		let baseOpacity = 1;
		try {
			const computed = win.getComputedStyle(old);
			const parsed = Number(computed === null ? NaN : computed.opacity);
			if (isFinite(parsed)) baseOpacity = parsed;
		} catch (error) { /* keep 1 */ }

		const fadeOut = (node, to, delay) => {
			if (node === null) return;
			runFx(node, [{ opacity: baseOpacity }, { opacity: to }], { ...opts, delay: delay || 0 });
		};

		if (plan.name === "fade") {
			fadeOut(old, 0, 0);
			return;
		}

		if (plan.name === "dip") {
			// Two beats, not an overlap: out to the base colour, then back. The
			// sheet sits above both pictures (it is re-inserted at the scrim, and
			// the scrim is always the last child), so the swap happens under a
			// solid colour and no two pictures are ever blended.
			const base = doc.createElement("div");
			base.setAttribute("data-easy-wall-still", "");
			base.setAttribute("aria-hidden", "true");
			base.style.position = "absolute";
			base.style.inset = "0";
			base.style.pointerEvents = "none";
			base.style.background = fxBaseColor();
			base.style.opacity = "0";
			insertBelowScrim(base);
			// `insertBelowScrim` puts it under the scrim but still above the
			// media inserted earlier — which is exactly what a dip sheet needs.
			fxStill = base;
			// Up over the first half, down over the second. `fill: both` keeps
			// the final frame at 0 instead of snapping to the element's own 0.
			runFx(base, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], {
				duration: ms,
				easing: "ease-in-out",
				fill: "both",
				// Two equal beats; the swap happens at the peak.
				offsets: undefined
			});
			// The old picture is already invisible behind an opaque sheet at the
			// midpoint, so a straight removal is enough — no second animation.
			return;
		}

		if (plan.name === "zoom") {
			if (old !== null) {
				runFx(old, [
					{ opacity: baseOpacity, scale: "1" },
					{ opacity: 0, scale: "1.04" }
				], opts);
			}
			if (media !== null) {
				runFx(media, [
					{ opacity: 0, scale: "1.06" },
					{ opacity: 1, scale: "1" }
				], opts);
			}
			return;
		}

		if (plan.name === "slide") {
			// The one effect where the new layer goes on top: sliding it in over
			// the old one is the whole gesture.
			if (media !== null) {
				try { media.style.zIndex = "1"; } catch (error) { /* no style */ }
				runFx(media, [
					{ translate: "100% 0" },
					{ translate: "0 0" }
				], opts);
			}
			if (old !== null) {
				runFx(old, [
					{ translate: "0 0" },
					{ translate: "-100% 0" }
				], opts);
			}
			return;
		}

		if (plan.name === "wipe") {
			if (media !== null) {
				try { media.style.zIndex = "1"; } catch (error) { /* no style */ }
				runFx(media, [
					{ clipPath: "inset(0 100% 0 0)" },
					{ clipPath: "inset(0 0 0 0)" }
				], opts);
			}
			return;
		}

		if (plan.name === "iris") {
			if (media !== null) {
				try { media.style.zIndex = "1"; } catch (error) { /* no style */ }
				// A radial mask grown from the centre. `mask-image` on the element
				// itself rather than a wrapper: the media node is already
				// `inset: 0`.
				const mask = "radial-gradient(circle at 50% 50%, #000 55%, transparent 70%)";
				runFx(media, [
					{ maskImage: mask, webkitMaskImage: mask, maskSize: "0% 0%", webkitMaskSize: "0% 0%", opacity: 0 },
					{ maskImage: mask, webkitMaskImage: mask, maskSize: "160% 160%", webkitMaskSize: "160% 160%", opacity: 1 }
				], opts);
			}
			return;
		}
	}

	function setSourceHidden(hidden) {
		// `visibility`, not `display: none`. A hidden-by-display media element
		// is still decoded by Chromium, but it also drops out of layout, and a
		// video that leaves layout can stop advancing its frames on some
		// builds — which would freeze the texture. Keeping the box (the element
		// is already `inset: 0`) and only making it invisible keeps the decoder
		// in exactly the state it was in on the native path.
		try { media.style.visibility = hidden ? "hidden" : ""; } catch (error) { /* no style object */ }
	}

	function compileShader(gl, type, source) {
		const shader = gl.createShader(type);
		if (shader === null) return null;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
			gl.deleteShader(shader);
			return null;
		}
		return shader;
	}

	function buildGl(gl, aa) {
		const vs = compileShader(gl, gl.VERTEX_SHADER, GL_VERTEX_SOURCE);
		const fs = compileShader(gl, gl.FRAGMENT_SHADER, GL_FRAGMENT_SOURCE);
		if (vs === null || fs === null) return null;
		const prog = gl.createProgram();
		if (prog === null) return null;
		gl.attachShader(prog, vs);
		gl.attachShader(prog, fs);
		gl.linkProgram(prog);
		gl.deleteShader(vs);
		gl.deleteShader(fs);
		if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
			gl.deleteProgram(prog);
			return null;
		}
		const vbo = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
		// A triangle strip that covers the viewport; `u_quad` shrinks it for
		// `contain`.
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		const tex = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
		return {
			gl,
			prog,
			vbo,
			tex,
			aa,
			aaSamples: aaSamples(aa),
			samples: 0,
			msFbo: null,
			msRbo: null,
			w: 0,
			h: 0,
			loc: {
				pos: gl.getAttribLocation(prog, "a_pos"),
				quad: gl.getUniformLocation(prog, "u_quad"),
				uvScale: gl.getUniformLocation(prog, "u_uvScale"),
				uvOffset: gl.getUniformLocation(prog, "u_uvOffset"),
				tex: gl.getUniformLocation(prog, "u_tex")
			}
		};
	}

	function releaseMsaa() {
		if (glState === null) return;
		const gl = glState.gl;
		try {
			if (glState.msFbo !== null) gl.deleteFramebuffer(glState.msFbo);
			if (glState.msRbo !== null) gl.deleteRenderbuffer(glState.msRbo);
		} catch (error) { /* context already lost */ }
		glState.msFbo = null;
		glState.msRbo = null;
		glState.samples = 0;
	}

	// A multisampled colour attachment has to match the backing store exactly,
	// so it is rebuilt whenever the size changes — and `MAX_SAMPLES` decides how
	// much of the request the hardware can honour.
	function buildMsaa() {
		if (glState === null) return;
		const gl = glState.gl;
		if (glState.aaSamples < 2) return;
		let max = 0;
		try { max = Number(gl.getParameter(gl.MAX_SAMPLES)) || 0; } catch (error) { max = 0; }
		const samples = Math.min(glState.aaSamples, max);
		// Below 2 there is nothing multisampled to ask for. The frame-rate cap
		// and the render scale stay on: only this one feature degrades.
		if (samples < 2) return;
		try {
			const rbo = gl.createRenderbuffer();
			gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
			gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, glState.w, glState.h);
			const fbo = gl.createFramebuffer();
			gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
			gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rbo);
			const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			if (!complete) {
				gl.deleteFramebuffer(fbo);
				gl.deleteRenderbuffer(rbo);
				return;
			}
			glState.msFbo = fbo;
			glState.msRbo = rbo;
			glState.samples = samples;
		} catch (error) {
			try { gl.bindFramebuffer(gl.FRAMEBUFFER, null); } catch (inner) { /* gone */ }
			glState.samples = 0;
		}
	}

	function viewportSize() {
		const cw = layer !== null && layer.clientWidth > 0 ? layer.clientWidth : (win.innerWidth > 0 ? win.innerWidth : 1280);
		const ch = layer !== null && layer.clientHeight > 0 ? layer.clientHeight : (win.innerHeight > 0 ? win.innerHeight : 720);
		const q = clampNumber(cfg === null ? 100 : cfg.quality, 50, 150, 100) / 100;
		// The CSS size stays 100%; only the backing store shrinks, which is
		// what makes `quality` cheap. Rounding to 0 would make the canvas
		// invalid, hence the floor of 1.
		return { w: Math.max(1, Math.round(cw * q)), h: Math.max(1, Math.round(ch * q)) };
	}

	function resizeCanvas(force) {
		if (glState === null || canvas === null) return;
		const size = viewportSize();
		if (!force && glState.w === size.w && glState.h === size.h) return;
		glState.w = size.w;
		glState.h = size.h;
		canvas.width = size.w;
		canvas.height = size.h;
		releaseMsaa();
		buildMsaa();
	}

	function drawFrame() {
		if (glState === null || canvasOk !== true || media === null) return;
		if (canvas === null || glState.w < 1 || glState.h < 1) return;
		// Ahead of the restore event: the old context answers every call with a
		// no-op, which would look like a frozen picture rather than an error.
		if (typeof glState.gl.isContextLost === "function" && glState.gl.isContextLost()) { canvasOk = false; return; }
		// A video only knows its dimensions after the first frame decodes, so
		// the fit is recomputed here rather than only on a config write.
		refreshUv();
		const gl = glState.gl;
		try {
			gl.bindTexture(gl.TEXTURE_2D, glState.tex);
			// The source element is the upload path: a <video> gives its current
			// frame, an <img> its decoded bitmap. An incomplete source throws,
			// and skipping the frame is the correct answer there.
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
		} catch (error) {
			return;
		}
		gl.bindFramebuffer(gl.FRAMEBUFFER, glState.msFbo);
		gl.viewport(0, 0, glState.w, glState.h);
		// Transparent, so `contain` letterboxes to nothing rather than to black.
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.useProgram(glState.prog);
		gl.uniform4f(glState.loc.quad, uvState.qx, uvState.qy, uvState.qox, uvState.qoy);
		gl.uniform2f(glState.loc.uvScale, uvState.sx, uvState.sy);
		gl.uniform2f(glState.loc.uvOffset, uvState.ox, uvState.oy);
		gl.uniform1i(glState.loc.tex, 0);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, glState.tex);
		gl.bindBuffer(gl.ARRAY_BUFFER, glState.vbo);
		gl.enableVertexAttribArray(glState.loc.pos);
		gl.vertexAttribPointer(glState.loc.pos, 2, gl.FLOAT, false, 0, 0);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		if (glState.msFbo !== null) {
			// Resolve: the multisampled buffer cannot be presented, so it is
			// blitted into the default framebuffer once per frame.
			gl.bindFramebuffer(gl.READ_FRAMEBUFFER, glState.msFbo);
			gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
			gl.blitFramebuffer(0, 0, glState.w, glState.h, 0, 0, glState.w, glState.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
		}
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	}

	// `requestAnimationFrame` throttled to `cfg.fps`. Not `setInterval`: an
	// interval keeps firing in a hidden or minimized window, which is exactly
	// the work this feature is supposed to avoid.
	function startLoop() {
		if (frameRaf !== 0 || !hasRaf()) return;
		const step = () => {
			frameRaf = 0;
			if (destroyed || glState === null) return;
			const fps = clampNumber(cfg === null ? 25 : cfg.fps, 10, 60, 25);
			const interval = 1000 / fps;
			const now = nowMs();
			// One millisecond of slack: rAF lands a hair early often enough that
			// a strict comparison would drop every other frame at 60 Hz.
			if (now - lastDraw >= interval - 1) {
				lastDraw = now;
				drawFrame();
			}
			frameRaf = rafRequest(step);
		};
		lastDraw = 0;
		frameRaf = rafRequest(step);
	}

	// Stops the upload loop without releasing the GL resources, so a still
	// frame stays on screen at zero cost. `drawFrame()` has already painted
	// whatever the source last showed, and a paused video's texture is stable.
	function stopLoop() {
		rafCancel(frameRaf);
		frameRaf = 0;
	}

	function releaseCanvas() {
		rafCancel(frameRaf);
		frameRaf = 0;
		if (glState !== null) {
			const gl = glState.gl;
			try {
				releaseMsaa();
				if (glState.tex !== null) gl.deleteTexture(glState.tex);
				if (glState.vbo !== null) gl.deleteBuffer(glState.vbo);
				if (glState.prog !== null) gl.deleteProgram(glState.prog);
				const lose = gl.getExtension("WEBGL_lose_context");
				if (lose !== null && lose !== undefined) lose.loseContext();
			} catch (error) { /* context already gone */ }
			glState = null;
		}
		canvasOk = false;
		if (canvas !== null) {
			if (canvas.parentNode !== null && canvas.parentNode !== undefined) canvas.parentNode.removeChild(canvas);
			canvas = null;
		}
		setSourceHidden(false);
	}

	function buildCanvas() {
		if (layer === null) return;
		const node = doc.createElement("canvas");
		node.setAttribute("data-easy-wall-canvas", "");
		node.setAttribute("aria-hidden", "true");
		node.style.position = "absolute";
		node.style.inset = "0";
		node.style.width = "100%";
		node.style.height = "100%";
		node.style.display = "block";
		insertBelowScrim(node);
		canvas = node;
		canvasOk = false;
		const gl = typeof node.getContext === "function"
			? node.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: false })
			: null;
		if (gl === null || gl === undefined) {
			// No context: an old GPU, or WebGL disabled. Remove the element and
			// let the native path keep painting — the other settings (filters,
			// speed, pause switches) are unaffected. Sticky for the session so a
			// slider drag does not retry it dozens of times.
			canvasUnsupported = true;
			if (canvas !== null && canvas.parentNode !== null) canvas.parentNode.removeChild(canvas);
			canvas = null;
			console.warn("dsh-easy-style: webgl2 unavailable — wallpaper falls back to the native path");
			return;
		}
		// A lost GL context is silent: the canvas keeps its last painted frame while
		// the video underneath keeps decoding, so the wallpaper reads as paused with
		// no error anywhere. Chromium only restores a context whose loss was
		// answered with `preventDefault()`, so the handler is mandatory, not polite.
		if (typeof node.addEventListener === "function") {
			node.addEventListener("webglcontextlost", (event) => {
				if (event !== null && event !== undefined && typeof event.preventDefault === "function") event.preventDefault();
				canvasOk = false;
				stopLoop();
			}, false);
			node.addEventListener("webglcontextrestored", () => {
				if (destroyed) return;
				// Everything in `glState` belonged to the dead context.
				releaseCanvas();
				syncPipeline();
			}, false);
		}
		const state = buildGl(gl, cfg === null || cfg.aa === undefined ? "none" : cfg.aa);
		if (state === null) {
			canvasUnsupported = true;
			if (canvas !== null && canvas.parentNode !== null) canvas.parentNode.removeChild(canvas);
			canvas = null;
			console.warn("dsh-easy-style: webgl2 shader setup failed — wallpaper falls back to the native path");
			return;
		}
		glState = state;
		canvasOk = true;
		resizeCanvas(true);
	}

	// Build or drop the canvas to match the config, and do nothing when the
	// answer has not changed: `configure()` runs on every slider tick, and
	// rebuilding the surface there would restart the video each time.
	function syncPipeline() {
		if (layer === null) return;
		const wants = needsCanvas()
			&& media !== null
			&& (media.tagName === "VIDEO" || media.tagName === "IMG");
		if (!wants) {
			// `web` projects are iframes: their pixels are on another origin and
			// cannot be uploaded to a texture, so they always stay native.
			if (canvas !== null || glState !== null) releaseCanvas();
			return;
		}
		if (canvasUnsupported) {
			setSourceHidden(false);
			return;
		}
		if (canvas === null) buildCanvas();
		if (canvas === null || canvasOk !== true) {
			setSourceHidden(false);
			return;
		}
		// The source keeps decoding — pause, volume, rotation and playbackRate
		// all live on it — but it no longer paints.
		setSourceHidden(true);
		const aa = cfg === null || cfg.aa === undefined ? "none" : cfg.aa;
		const aaChanged = glState.aa !== aa;
		if (aaChanged) {
			glState.aa = aa;
			glState.aaSamples = aaSamples(aa);
		}
		resizeCanvas(aaChanged);
		// A held frame does not need a loop: one upload puts the current picture
		// on the canvas and further frames would re-upload identical pixels.
		if (holdsStill() && stillApplies()) {
			stopLoop();
			drawFrame();
			return;
		}
		startLoop();
		// Without animation frames nothing would ever paint, so draw one frame
		// here. Real documents take the loop instead.
		if (!hasRaf()) drawFrame();
	}

	// Loads one entry. `poster` comes from the list when the host found a
	// sibling image; otherwise the first decoded frame is the poster.
	//
	// `show()` is now the transition-aware wrapper around `mountEntry()`. The
	// split exists because a transition needs the old element to stay in the
	// document after the new one is created, while `mountEntry()` is written to
	// build one element from a clean slate.
	function show(entry) {
		if (entry === undefined || entry === null) { clearMedia(); return; }
		ensureLayer();
		applyLayerHost(true);
		paintVars();

		if (media !== null && currentToken === entry.token) {
			currentEntryRef = entry;
			resumeIfPaused();
			return;
		}

		// Park the current element instead of destroying it. `settleFx()` first:
		// a second switch during a running transition would otherwise leave the
		// previous outgoing node and its animations behind.
		const hadPicture = media !== null || fxStill !== null;
		settleFx();
		const plan = hadPicture ? fxPlan() : null;
		if (plan !== null) {
			// Freezing the canvas has to happen before the shader loop is torn
			// down by `mountEntry()`; the snapshot *is* the outgoing picture.
			if (plan.perf === "perf") freezeCanvas();
			outgoing = media;
			outgoingEntry = currentEntryRef;
			media = null;
			currentToken = "";
		} else {
			clearMedia();
		}

		currentEntryRef = entry;
		mountEntry(entry);
		if (plan !== null) beginFx(plan);
	}

	function mountEntry(entry) {
		const box = ensureLayer();
		applyLayerHost(true);
		paintVars();

		// A Wallpaper Engine "web" project is an html page. It is framed with a
		// sandbox that withholds `allow-same-origin`, so the project runs on an
		// opaque origin: it cannot read our DOM, our cookies, or our storage,
		// and it cannot navigate the app. `allow-scripts` is what makes the
		// interactive ones (clock faces, audio visualisers) actually animate.
		if (entry.kind === "web") {
			const frame = doc.createElement("iframe");
			frame.setAttribute("data-easy-motion", "");
			frame.setAttribute("sandbox", "allow-scripts allow-pointer-lock");
			frame.setAttribute("allow", "autoplay; encrypted-media");
			frame.setAttribute("scrolling", "no");
			frame.setAttribute("tabindex", "-1");
			frame.setAttribute("aria-hidden", "true");
			frame.title = "";
			frame.src = endpoint + "/web/" + (entry.web || entry.token) + "/" + (entry.webFile || "index.html");
			box.insertBefore(frame, box.firstChild);
			media = frame;
			currentToken = entry.token;
			return;
		}

		if (entry.kind === "video") {
			const video = doc.createElement("video");
			video.setAttribute("data-easy-motion", "");
			video.muted = !audioWanted;
			// `advance: "onEnd"` needs a video that actually ends — but only while
			// 自动轮播 is on; see `loopsVideo()`. Everything else loops, which is
			// what a wallpaper should do by default.
			video.loop = loopsVideo();
			video.autoplay = true;
			video.playsInline = true;
			video.setAttribute("playsinline", "");
			video.preload = "auto";
			// A Workshop video can be a few hundred megabytes. The author's own
			// preview is a few dozen kilobytes and is already the frame they
			// chose, so it paints instantly while the real file buffers.
			if (entry.poster !== undefined && entry.poster !== null) {
				video.poster = endpoint + "/media/" + entry.poster;
			}
			video.src = mediaUrl(entry.token);
			bindMediaError(video);
			bindStall(video);
			box.insertBefore(video, box.firstChild);
			media = video;
			currentToken = entry.token;
			bindEnded(video);
			// A still preference has to be consulted at the moment the element
			// is created, not only from `configure()`. `show()` is reached by
			// `next()` and `goTo()`, which never pass through `configure()` — so
			// a rotating list used to start each new video for a moment and then
			// leave it running until some unrelated slider write stopped it.
			//
			// `pausedBy.still` is set here too: the element is new, so whatever
			// the previous one recorded says nothing about this one.
			const hold = holdsStill() && stillApplies(entry);
			pausedBy.still = hold;
			if (!hold) {
				// Autoplay can still be refused; a silent, muted element is the
				// one case Chromium never refuses, so this only fails for broken
				// files.
				const attempt = typeof video.play === "function" ? video.play() : null;
				if (attempt !== null && typeof attempt.catch === "function") {
					attempt.catch(() => { /* stays on the first frame; nothing to do */ });
				}
			}
			applyAudio();
			applySpeed();
			// A new element means the canvas is drawing a texture of the old
			// one; rebuild the pipeline around this element.
			syncPipeline();
			return;
		}

		const img = doc.createElement("img");
		img.setAttribute("data-easy-motion", "");
		img.alt = "";
		img.src = mediaUrl(entry.token);
		bindMediaError(img);
		box.insertBefore(img, box.firstChild);
		media = img;
		currentToken = entry.token;
		syncPipeline();
	}

	// `advance: "onEnd"` — the real trigger. The deadline stays armed as a
	// CEILING: `ended` is not guaranteed (a decode failure, a hold, an entry
	// whose file is half-broken), and without the fallback one such file would
	// pin the wallpaper forever.
	//
	// The handler is stored so `teardown()` can unbind it: a detached <video>
	// that still holds a closure over the runtime keeps the whole config alive.
	function bindEnded(video) {
		unbindEnded();
		if (!advancesOnEnd()) return;
		const handler = () => {
			if (destroyed || cfg === null) return;
			if (video !== media) return;
			// Rotation was switched off after this handler was bound. `configure()`
			// restores `loop` for exactly this case, but a binding that survived it
			// must not leave a finished video on screen either.
			if (cfg.rotate !== true) { restartInPlace(); return; }
			// The real switch happened, so the ceiling this deadline represents is
			// spent. `next()` re-arms both; leaving the old deadline behind made the
			// heartbeat fire a second advance right after the first.
			clearTimeout(rotationTimer);
			rotationTimer = 0;
			if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
			rotationDeadline = 0;
			next();
		};
		if (typeof video.addEventListener === "function") {
			video.addEventListener("ended", handler);
			endedHandler = handler;
			endedNode = video;
		}
	}

	function unbindEnded() {
		if (endedNode !== null && endedHandler !== null) {
			try { endedNode.removeEventListener("ended", endedHandler); } catch (error) { /* gone */ }
		}
		endedNode = null;
		endedHandler = null;
	}

	// Audio has two separate gates and both must be open:
	//
	//   `cfg.sound`    — the user's standing preference, persisted in config.
	//   `audioWanted`  — this session's gesture. Chromium refuses to start a
	//                    video with sound unless a gesture preceded it, and a
	//                    stored preference is not a gesture.
	//
	// The hub drives the second one through `setAudio()`. Wiring only the first
	// is the bug this comment exists to prevent: `applyAudio()` ANDs the two, so
	// a config flag with no gesture is silent forever, and the toggle appears
	// broken. Measured: before this was wired, clicking the toggle left
	// `video.muted === true`.
	function applyAudio() {
		if (cfg === null) return;
		const wanted = audioWanted && cfg.sound === true;
		// 0–100, and 100 is the ceiling: `HTMLMediaElement.volume` is specified
		// to clamp at 1.0, so anything above 100% would move the slider without
		// changing the sound. Amplifying past 100% needs a Web Audio graph
		// (`createMediaElementSource` + `GainNode`), which 0.14.0 deliberately
		// does not build — one `createMediaElementSource` per element, a
		// suspended context that needs a gesture, and a second failure point on
		// every wallpaper switch, all to gain headroom nobody asked for.
		const raw = cfg.volume === undefined || cfg.volume === null ? 0 : Number(cfg.volume);
		const percent = isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
		const vol = percent / 100;
		if (media !== null && media.tagName === "VIDEO") {
			media.muted = !wanted || vol === 0;
			try { media.volume = vol; } catch (error) { /* readonly on some builds */ }
		}
	}

	function setAudio(wanted) {
		audioWanted = wanted === true;
		applyAudio();
	}

	// ── rotation ──
	//
	// The list the rotation walks is `cfg.rotation` when the hub sent one, and
	// `cfg.entries` otherwise. That fallback is what makes this change safe for
	// an existing installation: a stored config from 0.9.3 has no `rotation`
	// key at all, and an absent key must mean "the whole list", not "nothing to
	// play".
	const INTERVAL_MIN = 5;
	const INTERVAL_MAX = 86400;

	function rotationList() {
		if (cfg === null) return [];
		const picked = Array.isArray(cfg.rotation) ? cfg.rotation : null;
		if (picked !== null && picked.length > 0) return picked;
		return Array.isArray(cfg.entries) ? cfg.entries : [];
	}

	// seq | shuffle. 单次 retired in 0.10.0 — the hub no longer writes it, and a
	// stored `mode: "once"` degrades to `seq` rather than to a half-state.
	function rotationMode() {
		const mode = cfg === null ? "" : cfg.play;
		if (mode === "shuffle") return "shuffle";
		if (mode === "seq") return "seq";
		// Pre-0.10 configs: `mode` then `shuffle`, in the order they were added.
		const legacy = cfg === null ? "" : cfg.mode;
		if (legacy === "shuffle") return "shuffle";
		return cfg !== null && cfg.shuffle === true ? "shuffle" : "seq";
	}

	// time | onEnd
	function advanceMode() {
		return cfg !== null && cfg.advance === "onEnd" ? "onEnd" : "time";
	}

	// 播完就换 is a ROTATION feature, and this is the pair of questions that
	// makes it one.
	//
	// It used to be decided from `advance` alone: `video.loop = advance !== "onEnd"`
	// at mount, and an `ended` handler that returned immediately unless
	// `cfg.rotate === true`. With 自动轮播 off — a single wallpaper — that is a
	// dead end on both sides: the element does not loop, and the only thing
	// that could restart it refuses to run. The video plays once, ends, and
	// sits on its last frame forever. Measured in a stub DOM: `loop: false`,
	// `ended: true`, `currentTime === duration`, `pausedBy` all false and the
	// rotation deadline disarmed — so this is not a pause, it is a finished
	// video with no way forward.
	//
	// There is nothing to advance TO when rotation is off, so the video must
	// keep looping; and `ended` is only worth listening for when it can act.
	function loopsVideo() {
		if (advanceMode() !== "onEnd") return true;
		return !(cfg !== null && cfg.rotate === true);
	}

	function advancesOnEnd() {
		return advanceMode() === "onEnd" && cfg !== null && cfg.rotate === true;
	}

	function intervalSeconds() {
		const n = Number(cfg === null ? 60 : cfg.interval);
		if (!isFinite(n) || n <= 0) return 60;
		return Math.max(INTERVAL_MIN, Math.min(INTERVAL_MAX, n));
	}

	// ── the shuffle bag ──
	//
	// A random index per tick is not a random walk, it is a random *sample*: it
	// repeats entries and, over one pass of N entries, leaves about N/e of them
	// unseen. Measured over 20 draws from 5 entries the naive version visited 4.
	//
	// The bag deals every entry once per round. Cross-round repeats are avoided
	// by swapping the first two positions rather than redrawing — redrawing on a
	// two-entry list can loop forever, and a swap is one operation.
	let bag = [];
	let bagKey = "";
	let lastOut = "";

	function liveTokens(list) {
		return list.map((e) => e.token).join("\u0001");
	}

	function refillBag(list) {
		const items = list.slice();
		for (let i = items.length - 1; i > 0; i -= 1) {
			const j = Math.floor(Math.random() * (i + 1));
			const swap = items[i];
			items[i] = items[j];
			items[j] = swap;
		}
		// The round boundary is the only place a repeat can happen, so it is the
		// only place it is handled.
		if (items.length > 1 && items[0].token === lastOut) {
			const swap = items[0];
			items[0] = items[1];
			items[1] = swap;
		}
		bag = items.map((e) => e.token);
		bagKey = liveTokens(list);
	}

	function drawShuffle(list) {
		// Rebuild when the list itself changed — a different active list, a
		// re-scan, or a member going dead. Reusing a stale bag would deal tokens
		// that are no longer in `list`.
		const key = liveTokens(list);
		if (bagKey !== key || bag.length === 0) refillBag(list);
		while (bag.length > 0) {
			const token = bag.shift();
			const hit = list.find((e) => e.token === token);
			// A member that died since the bag was dealt is dropped without a
			// refill: refilling here would deal the just-seen entries again.
			if (hit === undefined || deadTokens.has(token)) continue;
			lastOut = token;
			return hit;
		}
		// Every member was dead after all; nothing to show.
		return null;
	}

	// ── the rotation heartbeat ──
	//
	// A rotation used to be ONE `setTimeout` for the whole interval. Chromium
	// clamps and then withholds background timers (a hidden window, a minimised
	// window, an occluded one, a display that went to sleep, or the app in the
	// background for minutes), so a 30-minute interval either fired late or never
	// fired at all — and nothing re-armed it, because `scheduleRotation()` is only
	// reached from a config write. Measured: every interval above a few minutes
	// looked like 「轮播不动」, single entry or a list.
	//
	// The deadline is now authoritative and this tick only wakes up to check it.
	// A short tick is clamped far less than a long one, and a missed fire is
	// repaired on the next wake instead of being lost. Each wake also re-arms the
	// long timer, so a clock that is late by any amount still lands.
	const ROTATION_TICK_MS = 15000;

	function armRotationTick(remaining) {
		if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
		if (remaining <= 0) return;
		const sleep = Math.max(1000, Math.min(ROTATION_TICK_MS, remaining));
		rotationTick = setTimeout(onRotationTick, sleep);
	}

	function onRotationTick() {
		rotationTick = 0;
		if (destroyed) return;
		if (cfg === null || cfg.rotate !== true || rotationDeadline === 0) return;
		const remaining = rotationDeadline - nowMs();
		// Fired early, or the interval was retimed from another panel: wait out
		// whatever is left rather than switching on a tick that was only a probe.
		if (remaining > 0) { armRotationTick(remaining); return; }
		rotationDeadline = 0;
		if (rotationTimer !== 0) { clearTimeout(rotationTimer); rotationTimer = 0; }
		next();
	}

	function scheduleRotation() {
		clearTimeout(rotationTimer);
		rotationTimer = 0;
		rotationDeadline = 0;
		if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
		if (cfg === null || cfg.rotate !== true) return;
		if (rotationList().length === 0) return;
		const ms = intervalSeconds() * 1000;
		// An `onEnd` video switches on `ended`; this deadline is only the ceiling
		// for a file that never ends. Both paths have to agree on it, so it is set
		// here and read by `bindEnded()`.
		rotationDeadline = nowMs() + ms;
		rotationTimer = setTimeout(() => {
			rotationTimer = 0;
			rotationDeadline = 0;
			if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
			if (destroyed) return;
			next();
		}, ms);
		armRotationTick(Math.min(ROTATION_TICK_MS, ms));
	}

	// Rotation state lives in the runtime, not in the config: a reload should
	// start from the first entry, but an interval tick should advance.
	//
	// It is kept in step with whatever is actually on screen. Letting it drift
	// makes `next()` skip or repeat: after the user picks entry 3 by hand, the
	// first tick must go to 4, not to 1.
	let lastIndex = -1;

	function aliveIn(list) {
		const live = list.filter((e) => !deadTokens.has(e.token));
		return live.length > 0 ? live : [];
	}

	function stopRotation() {
		clearTimeout(rotationTimer);
		rotationTimer = 0;
		if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
		rotationDeadline = 0;
	}

	// Which entry comes after the one on screen. Pure apart from the bag, and
	// separated from `next()` so the transition path can switch entries without
	// re-entering the timer bookkeeping.
	function pickNext() {
		const full = rotationList();
		if (full.length === 0) return null;
		// A list whose every entry failed to mount would otherwise loop forever
		// showing nothing. Reporting the dead list and stopping is the honest
		// answer; the hub turns it into the 「失效项」 note.
		const list = aliveIn(full);
		if (list.length === 0) { stopRotation(); return null; }
		if (rotationMode() === "shuffle") return drawShuffle(list);
		// Anchor on the entry on screen, not on a stale counter: a manual
		// selection between ticks would otherwise be undone by the next one.
		const onScreen = list.findIndex((e) => e.token === currentToken);
		const from = onScreen === -1 ? lastIndex : onScreen;
		const index = (from + 1) % list.length;
		// A one-entry list has nowhere to advance to; re-showing it would
		// restart the video for no reason.
		if (list.length === 1 && onScreen === 0) return list[0];
		lastIndex = index;
		return list[index];
	}

	function next() {
		const entry = pickNext();
		if (entry === null) return;
		// `show()` early-returns for a token that is already mounted, so a list
		// with one live member used to switch nothing and arm no countdown: the
		// heartbeat stopped and even a later manual 播放 had to start it again.
		// Re-showing that entry is the honest answer — the video restarts from
		// its first frame, which is what a one-entry rotation means.
		if (media !== null && currentToken === entry.token) {
			restartInPlace();
		} else {
			show(entry);
		}
		scheduleRotation();
	}

	// Jump straight to one entry — the settings page's tile click, and the
	// 「播放」 button's way back from a cleared state.
	function goTo(token) {
		const wanted = String(token || "");
		if (wanted === "") return false;
		const list = rotationList();
		const entry = list.find((e) => e.token === wanted) || (cfg !== null && Array.isArray(cfg.entries)
			? cfg.entries.find((e) => e.token === wanted)
			: undefined);
		if (entry === undefined) return false;
		lastIndex = list.indexOf(entry);
		deadTokens.delete(entry.token);
		if (media !== null && currentToken === entry.token) resumeIfPaused();
		else show(entry);
		scheduleRotation();
		return true;
	}

	// Milliseconds until the next automatic switch, or 0 when none is armed.
	function rotationLeft() {
		if (rotationDeadline === 0) return 0;
		return Math.max(0, Math.round(rotationDeadline - nowMs()));
	}

	// A window that comes back into view, or regains focus, is the one moment the
	// user is certainly looking at the picture — and it is also the moment a
	// background-throttled timer is finally allowed to run. Re-check the deadline
	// here so a switch that fell due while the app was behind another window lands
	// immediately instead of waiting out another full interval.
	function wakeRotation() {
		if (destroyed || cfg === null || cfg.rotate !== true) return;
		if (rotationDeadline === 0) return;
		if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
		armRotationTick(rotationDeadline - nowMs());
	}

	// ── pause / resume ──
	//
	// Pausing is not the same as unloading: `pause()` keeps the frame, so
	// returning is instant.
	//
	// Four independent reasons to be paused, each with its own trigger:
	//
	//   blur    — the window lost focus (`window.blur` / `focus`)
	//   hidden  — another window is maximized or fullscreen, which this build
	//             reports as `document.hidden`; the original behaviour, and the
	//             reason it defaults to on
	//   sleep   — the display slept or the system suspended; no API announces
	//             it, so it is inferred from animation frames stalling
	//   manual  — the user pressed 暂停. The only one that is an instruction
	//             rather than an inference.
	//
	// They are tracked separately (`pausedBy`) rather than with one flag,
	// because two of them routinely overlap: alt-tabbing away fires `blur` and
	// `visibilitychange` together, and coming back fires `focus` while the
	// document is still hidden for a moment. A single flag would resume on the
	// first of the two recoveries.
	function holdPause(reason) {
		pausedBy[reason] = true;
		if (media === null) return;
		if (media.tagName === "VIDEO") {
			try { media.pause(); } catch (error) { /* gone */ }
			return;
		}
		if (media.tagName === "IFRAME") holdWebPause();
	}

	function pause(reason) {
		if (cfg === null) return;
		// Re-read the switch every time, never at bind time: the panel flips it
		// live, and binding conditionally would add and remove listeners on
		// every `configure()` call.
		if (reason === "blur" && cfg.pauseBlur !== true) return;
		// `pauseHidden` is the only condition for the cover signal again as of
		// 0.11.3: the `perfMode` policy that could override it was removed.
		if (reason === "hidden" && cfg.pauseHidden === false) return;
		if (reason === "sleep" && cfg.pauseSleep === false) return;
		holdPause(reason);
	}

	// Only resumes when no other signal still holds a pause. The old
	// `visibilitychange` handler had the same effect through one flag; with
	// four signals it has to be explicit.
	function resumeIfAllowed(reason) {
		pausedBy[reason] = false;
		if (cfg === null || cfg.enabled !== true) return;
		if (pausedBy.blur || pausedBy.hidden || pausedBy.sleep || pausedBy.manual) return;
		if (doc.hidden) return;
		resumeIfPaused();
	}

	// A switch turned off while its signal is still asserted must release the
	// hold it took. Without this, blurring the window and then turning
	// `pauseBlur` off in the panel would leave `pausedBy.blur` set, and the
	// video would never resume because no `focus` event is coming to clear it.
	//
	// `manual` is released here for the same reason at one remove: another panel
	// (or a reset) can write `paused: false` into the config without going
	// through `setPaused()`, and the hold would otherwise stick forever.
	function releaseStalePause() {
		if (cfg === null) return;
		let changed = false;
		if (cfg.pauseBlur !== true && pausedBy.blur) { pausedBy.blur = false; changed = true; }
		// Back to reading `pauseHidden` directly. This line MUST be edited in
		// step with the `pause("hidden")` guard above: they are the two halves
		// of one rule — taking the hold, and releasing it when the switch says
		// it should not be held. Changing only one leaves the picture frozen
		// with no event coming to wake it, which is the bug 0.9.x fixed.
		if (cfg.pauseHidden === false && pausedBy.hidden) { pausedBy.hidden = false; changed = true; }
		if (cfg.pauseSleep === false && pausedBy.sleep) { pausedBy.sleep = false; changed = true; }
		if (cfg.paused !== true && pausedBy.manual) { pausedBy.manual = false; changed = true; }
		if (!changed) return;
		if (pausedBy.blur || pausedBy.hidden || pausedBy.sleep || pausedBy.manual) return;
		if (doc.hidden) return;
		resumeIfPaused();
	}

	// A display that has gone to sleep stops delivering animation frames, and so
	// does a suspended system. Nothing in the DOM reports either, so the stall
	// is measured instead: a 2 s gap between frames while the document claims
	// to be visible means the screen was not being drawn, which is the one case
	// where pausing a wallpaper is both invisible to the user and free.
	//
	// The threshold is a heuristic, deliberately far above one frame interval
	// (16.7 ms at 60 Hz) so a garbage collection pause or a busy main thread
	// cannot trip it, and far below a real sleep. The probe re-arms itself on
	// every animation frame — the work per tick is one subtraction — and stops
	// entirely when no wallpaper is enabled.
	//
	// **A throttled frame is not a slept display.** Chromium throttles rAF to
	// about 1 Hz when the window is minimised, fully occluded, or has been
	// idle — all of which leave `document.hidden === false`. The old code read
	// any gap over 2 s as "the display slept", paused, and then waited for the
	// next frame to resume: the next frame is exactly what throttling withheld,
	// so the video stayed paused until the user touched the window. Measured:
	// a 1 Hz throttle gives a 1000 ms gap that is under the threshold, but a
	// 4 s idle throttle does not, and the pause then never lifts.
	//
	// Two changes make it safe:
	//
	//   · a gap only counts while the document is *and* has just been hidden —
	//     `doc.hidden` is checked both when the pause is taken and when it is
	//     released, and the release path is driven by `visibilitychange`
	//     (`resumeIfAllowed("hidden")`) rather than by a frame that may never
	//     arrive;
	//   · `resumeIfAllowed` clears `sleep` unconditionally on the way back, so
	//     there is always a non-frame path out of the paused state.
	const SLEEP_STALL_MS = 2000;

	function startSleepProbe() {
		if (sleepRaf !== 0 || !hasRaf()) return;
		lastTick = nowMs();
		const tick = () => {
			sleepRaf = 0;
			if (destroyed || cfg === null || cfg.enabled !== true) return;
			const now = nowMs();
			const gap = now - lastTick;
			lastTick = now;
			// A hidden document legitimately stops frames; that is `hidden`'s
			// business, not this one — and coming back from hidden produces one
			// huge gap that must not be read as a sleep.
			if (gap > SLEEP_STALL_MS && !doc.hidden) pause("sleep");
			else if (pausedBy.sleep) resumeIfAllowed("sleep");
			sleepRaf = rafRequest(tick);
		};
		sleepRaf = rafRequest(tick);
	}

	function stopSleepProbe() {
		rafCancel(sleepRaf);
		sleepRaf = 0;
	}

	// The listeners are permanent for the runtime's lifetime and every handler
	// re-reads `cfg`. Binding them conditionally would churn listeners on every
	// config write, since `configure()` runs on every slider tick.
	function bindVisibility() {
		const onVisibility = () => {
			if (cfg === null) return;
			if (doc.hidden) {
				pause("hidden");
			} else {
				// The first frame after a hidden period arrives with the whole
				// hidden span on its clock. Rebase the sleep probe's timestamp
				// so that span is not mistaken for a display that went to sleep.
				lastTick = nowMs();
				// Coming back into view is also the reliable way out of a
				// `sleep` hold: the frame that would have cleared it is the one
				// throttling withheld. Dropping it here means a throttled window
				// resumes as soon as it is looked at again, instead of staying
				// frozen until some later frame happens to arrive.
				pausedBy.sleep = false;
				resumeIfAllowed("hidden");
				wakeRotation();
			}
		};
		const onBlur = () => { pause("blur"); };
		const onFocus = () => {
			// Same reasoning as the visibility handler: focus is a real event
			// and arrives even while frames are throttled, so it is the other
			// dependable way out of a `sleep` hold.
			lastTick = nowMs();
			pausedBy.sleep = false;
			resumeIfAllowed("blur");
			wakeRotation();
		};
		doc.addEventListener("visibilitychange", onVisibility);
		if (typeof win.addEventListener === "function") {
			win.addEventListener("blur", onBlur);
			win.addEventListener("focus", onFocus);
		}
		startSleepProbe();
		return () => {
			doc.removeEventListener("visibilitychange", onVisibility);
			if (typeof win.removeEventListener === "function") {
				win.removeEventListener("blur", onBlur);
				win.removeEventListener("focus", onFocus);
			}
			stopSleepProbe();
		};
	}

	// The media query is the live source for the still preference.
	//
	// Without this listener the setting was only half-live: `pauseState()` is
	// polled by the panel every second, so the wording changed the moment the
	// OS setting flipped, while the renderer only re-checked on the next config
	// write. Flipping the preference off therefore left the video paused with
	// nothing on screen explaining why — the sentence had already gone.
	//
	// `addListener` is the pre-2019 spelling and still the only one in some
	// embedded Chromium builds; both are tried, and a query object that has
	// neither simply falls back to the per-`configure()` check.
	function bindMotionPreference() {
		if (typeof win.matchMedia !== "function") return null;
		let query = null;
		try {
			query = win.matchMedia("(prefers-reduced-motion: reduce)");
		} catch (error) {
			return null;
		}
		if (query === null || query === undefined) return null;
		const onChange = () => {
			if (cfg === null) return;
			// `applyStill()` reads the query itself; the event is only a
			// trigger, so a stale `event.matches` cannot disagree with it.
			applyStill();
			syncPipeline();
		};
		if (typeof query.addEventListener === "function") {
			query.addEventListener("change", onChange);
			return () => {
				try { query.removeEventListener("change", onChange); } catch (error) { /* gone */ }
			};
		}
		if (typeof query.addListener === "function") {
			query.addListener(onChange);
			return () => {
				try { query.removeListener(onChange); } catch (error) { /* gone */ }
			};
		}
		return null;
	}

	// The backing store is sized from the layer, so both a window resize and a
	// layout change inside the shell have to rebuild it. `ResizeObserver` sees
	// the second kind; it is optional, so the window event is the fallback.
	function bindResize() {
		const onResize = () => {
			if (glState === null) return;
			resizeCanvas(true);
			refreshUv();
		};
		if (typeof win.addEventListener === "function") win.addEventListener("resize", onResize);
		let observer = null;
		if (typeof win.ResizeObserver === "function" && layer !== null) {
			try {
				observer = new win.ResizeObserver(onResize);
				observer.observe(layer);
			} catch (error) { observer = null; }
		}
		return () => {
			if (typeof win.removeEventListener === "function") win.removeEventListener("resize", onResize);
			if (observer !== null) {
				try { observer.disconnect(); } catch (error) { /* gone */ }
			}
		};
	}

	let unbindVisibility = null;
	let unbindResize = null;
	let unbindMotion = null;

	function configure(next) {
		const previous = cfg;
		cfg = next;
		if (cfg.enabled !== true) {
			teardown();
			return;
		}
		// `destroy()` is the permanent uninstall path; turning the switch off
		// uses `teardown()`, which leaves the runtime reusable. Without this
		// split, switching the wallpaper off once would disable the feature
		// until the page reloaded.
		destroyed = false;
		applyLayerHost(true);
		paintVars();
		const list = Array.isArray(cfg.entries) ? cfg.entries : [];
		// 「清除」 leaves the config intact and asks for no picture at all. It is
		// distinct from `enabled: false`: the switch means "I do not use this
		// feature", while clearing means "not right now, keep my list". The
		// layer is removed outright rather than emptied, because a mounted
		// empty layer still holds the shell's transparency open and reads as a
		// broken page.
		if (cfg.stopped === true) {
			teardown();
			return;
		}
		if (list.length === 0) {
			clearMedia();
			return;
		}
		// Turning the sound preference on IS the gesture: the click that flipped
		// the switch is the user activation Chromium wants. Nothing else in the
		// hub calls `setAudio`, so without this the toggle is dead.
		//
		// Only a real *change* counts. On the first `configure()` there is no
		// previous value, and a stored `sound: true` is a preference from a past
		// session — not a gesture in this one. Treating it as one would unmute
		// on page load, which the autoplay policy forbids and which would make
		// the cold-start guarantee a lie.
		if (previous !== null && previous.sound !== cfg.sound) {
			audioWanted = cfg.sound === true;
		}
		// 0 → 100 on the rising edge, decided in the HUB (which owns the store)
		// and not here, because the runtime only ever receives a snapshot. The
		// runtime still has to cope with a 0 it is handed, which `applyAudio()`
		// does by muting.
		const wanted = cfg.current === undefined || cfg.current === null
			? list[0]
			: (list.find((e) => e.token === cfg.current) || list[0]);
		// The layer can be torn out from under the runtime by the hub's pack
		// sweep (see LAYER_MARK). `currentToken` would still name the entry that
		// used to be on screen, so the comparison below would take the
		// same-token branch and resume a <video> that is no longer in the
		// document — the wallpaper stayed blank through every style switch.
		//
		// A dead layer means there is nothing to preserve, so go straight to
		// `show()`: it rebuilds the layer through `ensureLayer()`, which resets
		// `currentToken` and therefore its own early return too.
		if (!layerAlive() || wanted.token !== currentToken) {
			show(wanted);
		} else {
			// Same entry as last time: do not rebuild the element (that would
			// restart a video from zero and re-request the whole file), but do
			// make sure it is running. Selecting the wallpaper that happens to
			// be showing must still start it — that is the commit gesture.
			paintVars();
			applyAudio();
			resumeIfPaused();
			// Speed and the canvas come after the resume: `playbackRate` is a
			// property of the element, not of a playback state, so it applies
			// to a video that is already running.
			applySpeed();
			syncPipeline();
		}
		applyAudio();
		applySpeed();
		applyStill();
		syncPipeline();
		releaseStalePause();
		// The rotation timer is only restarted when something it depends on
		// changed. Every setting write runs `configure()`, so restarting
		// unconditionally means dragging the blur slider resets the countdown:
		// with a 30 s interval, a user adjusting anything never sees a change.
		const rotationChanged = previous === null
			|| previous.rotate !== cfg.rotate
			|| previous.interval !== cfg.interval
			|| previous.play !== cfg.play
			|| previous.advance !== cfg.advance
			|| previous.rotList !== cfg.rotList
			// `mode` and `shuffle` are only read when `play` is absent. Comparing
			// them unconditionally made an unrelated write look like a rotation
			// change on the FIRST configure, because `previous.mode` is undefined
			// there while `cfg.mode` is "".
			|| (cfg.play === undefined && previous.mode !== cfg.mode)
			|| (cfg.play === undefined && previous.shuffle !== cfg.shuffle)
			|| (Array.isArray(previous.entries) ? previous.entries.length : -1) !== list.length
			|| (Array.isArray(previous.rotation) ? previous.rotation.length : -1)
				!== (Array.isArray(cfg.rotation) ? cfg.rotation.length : -1);
		if (rotationChanged) {
			lastIndex = -1;
			// The list may have changed under the walk; a bag dealt from the old
			// membership would keep serving tokens that are no longer in it.
			bag = [];
			bagKey = "";
			scheduleRotation();
		}
		// `advance` is baked into `video.loop` at mount time, so a switch between
		// 按时间 and 播完就换 has to reach the element that is already playing —
		// otherwise the panel says "waits for the end" while the video loops and
		// never ends.
		// `rotate` belongs in this condition, not only `advance`: switching 自动轮播
		// OFF while 播完就换 is set must put the loop back, or the video that is
		// already on screen ends and stays ended — the same freeze as a cold start.
		if (previous !== null && (previous.advance !== cfg.advance || previous.rotate !== cfg.rotate)) {
			if (media !== null && media.tagName === "VIDEO") {
				// A video that already finished does not resume from `loop` alone;
				// it has to be sent back to the start as well.
				const finished = media.ended === true;
				media.loop = loopsVideo();
				bindEnded(media);
				if (finished && media.loop === true) restartInPlace();
			}
		}
		if (unbindVisibility === null) unbindVisibility = bindVisibility();
		if (unbindResize === null) unbindResize = bindResize();
		// Bound once, like the listeners above: `configure()` runs on every slider
		// tick and a second interval would double the work for no benefit.
		startPauseWatchdog();
		// Bound once, not per config write: `configure()` runs on every slider
		// tick and re-adding a media-query listener each time would leak them.
		if (unbindMotion === null) unbindMotion = bindMotionPreference();
	}

	// Reversible switch-off: stop everything, remove the layer, but keep the
	// runtime object usable.
	function teardown() {
		clearTimeout(rotationTimer);
		rotationTimer = 0;
		if (rotationTick !== 0) { clearTimeout(rotationTick); rotationTick = 0; }
		rotationDeadline = 0;
		stopPauseWatchdog();
		// `clearMedia()` settles the transition, and settling needs the layer's
		// nodes to still be reachable — so the unbinds that only touch listeners
		// go first, but the timers and the `ended` handler are released here
		// regardless of whether a layer exists.
		unbindEnded();
		clearTimeout(fxTimer);
		fxTimer = 0;
		if (unbindVisibility !== null) {
			try { unbindVisibility(); } catch (error) { /* gone */ }
			unbindVisibility = null;
		}
		if (unbindResize !== null) {
			try { unbindResize(); } catch (error) { /* gone */ }
			unbindResize = null;
		}
		if (unbindMotion !== null) {
			try { unbindMotion(); } catch (error) { /* gone */ }
			unbindMotion = null;
		}
		clearMedia();
		// `clearMedia()` releases the canvas too, but the layer may already be
		// gone while a canvas node survives — belt and braces, since a leaked
		// canvas keeps its GL context alive.
		releaseCanvas();
		stopSleepProbe();
		pausedBy.blur = false;
		pausedBy.hidden = false;
		pausedBy.sleep = false;
		// `manual` goes with the picture. Leaving it set would make the next
		// 「播放」 a no-op that had to be pressed twice.
		pausedBy.manual = false;
		// `still` too: it describes a mounted element, and the next `show()`
		// recomputes it. A stale `true` here would make the first frame of the
		// next wallpaper refuse to start.
		pausedBy.still = false;
		webPaused = false;
		unbindEnded();
		bag = [];
		bagKey = "";
		lastOut = "";
		lastIndex = -1;
		if (layer !== null && layer.parentNode !== null) layer.parentNode.removeChild(layer);
		layer = null;
		applyLayerHost(false);
	}

	// Permanent: used when the plugin unmounts.
	function destroy() {
		destroyed = true;
		teardown();
		const style = doc.getElementById(STYLE_ID);
		if (style !== null) style.remove();
	}

	// A one-object snapshot of what is actually on screen, for the console.
	//
	// This exists because the feature has now reported "nothing visible" twice
	// while every offline probe was green, and both times the deciding fact was
	// unreachable from outside the desktop shell: not the config (that is
	// readable from storage), but what the runtime *mounted*. The fields are
	// chosen to separate the four ways a mounted wallpaper still shows nothing:
	//
	//   · `layer`      absent        → configure() never reached show()
	//   · `video`      absent        → the entry never became an element
	//   · `display`    `none`        → a stylesheet is hiding it
	//   · `box`        `0x0`         → the layer has no size to paint into
	//   · `readyState` < 2           → the bytes never arrived
	//   · `gate`       false         → the shell never yielded
	function diagnose() {
		const out = {
			enabled: cfg === null ? null : cfg.enabled === true,
			entries: cfg === null || !Array.isArray(cfg.entries) ? 0 : cfg.entries.length,
			wanted: cfg === null ? null : (cfg.current === undefined ? "" : cfg.current),
			current: currentToken,
			layer: layer !== null && layer.isConnected === true,
			gate: doc.body !== null && doc.body !== undefined && doc.body.hasAttribute(HOST_ATTR),
			pipeline: needsCanvas() ? (canvasOk ? "canvas" : "canvas-fallback") : "native",
			pausedBy: { ...pausedBy },
			// The two halves of the still decision, reported apart so a future
			// "it will not move" report can tell "the OS says reduce" from "the
			// user's switch is holding it".
			prefersStill: prefersStill(),
			ignoreReducedMotion: cfg === null ? null : cfg.ignoreReducedMotion === true,
			kind: currentEntryRef === null || currentEntryRef === undefined ? null : currentEntryRef.kind,
			// Transition state, reported so a "stuck half-faded" report can be
			// told apart from "the effect never started".
			fx: {
				plan: fxPlan() === null ? "cut" : fxName(),
				running: outgoing !== null || fxStill !== null,
				outgoing: outgoing === null ? null : outgoing.tagName,
				still: fxStill === null ? null : fxStill.tagName
			},
			advance: advanceMode(),
			// What the element will do at its own end: `loop`, or hand over to the
			// next entry. A 「播一遍就定住」 report is answered by these two together
			// with `media.ended`.
			videoLoop: media !== null && media.tagName === "VIDEO" ? media.loop === true : null,
			videoEnded: media !== null && media.tagName === "VIDEO" ? media.ended === true : null,
			// How long the element has been waiting for data. Non-zero here with
			// `paused: false` means the picture stopped because of the file or the
			// disk, not because anything paused it.
			stallMs: stallAt === 0 ? 0 : Math.round(nowMs() - stallAt),
			play: rotationMode(),
			// The rotation half, reported so a 「轮播不动」 report can be answered
			// without guessing: `rotate` is the switch, `list` the active length,
			// `left` the countdown, `armed` whether either timer is live.
			rotation: {
				rotate: cfg === null ? null : cfg.rotate === true,
				list: rotationList().length,
				left: rotationLeft(),
				armed: rotationTimer !== 0 || rotationTick !== 0,
				interval: cfg === null ? null : cfg.interval
			}
		};
		if (layer !== null && layer.isConnected === true) {
			const box = layer.getBoundingClientRect();
			out.layerBox = Math.round(box.width) + "x" + Math.round(box.height);
			out.layerZ = win.getComputedStyle(layer).zIndex;
		}
		if (media !== null) {
			const cs = win.getComputedStyle(media);
			const box = media.getBoundingClientRect();
			out.media = media.tagName;
			out.display = cs.display;
			out.visibility = cs.visibility;
			out.opacity = cs.opacity;
			out.box = Math.round(box.width) + "x" + Math.round(box.height);
			if (media.tagName === "VIDEO") {
				out.paused = media.paused;
				out.readyState = media.readyState;
				out.networkState = media.networkState;
				out.videoSize = media.videoWidth + "x" + media.videoHeight;
				out.error = media.error === null ? null : media.error.code;
				out.src = String(media.currentSrc || media.src || "").slice(-40);
			}
		}
		return out;
	}

	// Re-mount the entry that failed, once the reason it failed is gone.
	//
	// The host's token registry is a per-process Map and tokens are derived
	// from the absolute path, so after a DSH restart the client's cached list
	// holds tokens the new host process has never registered: every media
	// request answers 404 until something re-lists the folder. Measured — 404
	// before a list call, 200 after, same token.
	//
	// The old random tokens hid this: a re-scan minted a DIFFERENT token, so
	// `configure()`'s `wanted.token !== currentToken` check fired and `show()`
	// rebuilt the element by itself. With path-derived tokens the comparison
	// says "already showing" and only `resumeIfPaused()` runs — which calls
	// `play()` on a <video> whose source already failed, and is refused. So
	// the picture stayed blank until the rotation happened to advance to a
	// different entry, which is the 「等几十秒」 the user reported.
	//
	// Nothing else in this file can rebuild it: `show()`'s early return is
	// what makes an ordinary settings write cheap, and it must stay.
	function retry() {
		if (cfg === null || cfg.enabled !== true) return false;
		const entry = currentEntryRef;
		if (entry === null || entry === undefined) return false;
		// Only a token that actually failed. A blanket remount would restart a
		// healthy video and re-request the whole file.
		if (!deadTokens.has(entry.token)) return false;
		deadTokens.delete(entry.token);
		// `clearMedia()` resets `currentToken`, which is what defeats the early
		// return, and `mediaErrorReported`, which gives the new element its own
		// chance to report a genuine failure.
		clearMedia();
		show(entry);
		return true;
	}

	return {
		configure,
		destroy,
		retry,
		setAudio,
		next,
		goTo,
		// For the settings page: what is playing right now.
		current: () => currentToken,
		// The entry behind the element, name and origin included. The status
		// card needs the name; `current()` is only a token, and a token says
		// nothing to a reader.
		entry: () => currentEntryRef,
		audioOn: () => audioWanted,
		// 「静音」 and 「播放视频声音」 are one field seen twice, but the answer to
		// "can the user hear it right now" is not that field: it is the field
		// AND this session's gesture AND whether the file has a track at all.
		audioState,
		setPaused,
		pauseState,
		rotationLeft,
		// Which transition would run right now, and whether one is in flight.
		// The panel shows 「切换过渡」 from the config; this answers what the
		// runtime will actually do — which differs when reduce-motion forces a
		// hard cut, or when the browser has no Web Animations API.
		fxState: () => ({
			plan: fxPlan() === null ? "cut" : fxName(),
			ms: fxDuration(),
			perf: fxPerfMode(),
			running: outgoing !== null || fxStill !== null,
			animated: canAnimate()
		}),
		// How many members of the active list failed to mount this session. The
		// hub turns this into the 「失效项」 note; it is not persisted.
		missing: () => deadTokens.size,
		// For the settings page: which render path is live. `native` is the
		// browser's own compositing (zero cost, no fps/aa/quality control),
		// `canvas` means webgl2 is drawing, `canvas-fallback` means the user
		// asked for the canvas path but this machine could not provide a
		// context — the picture is still correct, only the three canvas-only
		// settings are inert.
		pipeline: () => (needsCanvas() ? (canvasOk ? "canvas" : "canvas-fallback") : "native"),
		// For the console: what is actually mounted. See `diagnose()`.
		diagnose,
		// Test seam: run the transition cleanup now instead of waiting for the
		// timer. The probe cannot sleep for `fxMs + 120`, and asserting that the
		// outgoing node is released is the whole reason the split exists.
		settleFx
	};
}

		exports.createWallpaper = createWallpaper;
		return module.exports;
	}
});
