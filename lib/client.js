window.__ModuleLoader__.load({
	id: "dsh-easy-style",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		// ════════════════════
		// 简单风格 — the style-independent half of the theme family.
		//
		// Everything that would otherwise be copy-pasted into every new
		// style lives here exactly once:
		//   路 global + per-panel zoom, the drag-handle compensation, the
		//     Ctrl+wheel gesture and its readout badges
		//   路 the pin-to-bottom scroll guard
		//   路 the Windows system integration (auto-start, auto-maximize)
		//   路 the settings page skeleton, search and reset
		//   路 the shared palette contract (--easy-*) every pack overlays
		//   路 the performance and accessibility guards
		//
		// A character is a *pack*: a lazily loaded chunk exporting its own
		// palette, CSS identity layer and motion. Adding a character means
		// adding one file and one roster row —never touching this one.
		// ════════════════════

		const CFG_KEY = "easy-cfg";
		const PACK_KEY_PREFIX = "easy-pack-";
		// Which guide-bar tab the console was last left on. Its own key rather
		// than a field of `easy-cfg`: it is UI state, not a setting, and it must
		// not be reset by 「恢复默认」.
		const TAB_KEY = "easy-tab";

		// Wallpaper settings. Their own key rather than fields of `easy-cfg`:
		// the list of scanned entries can be large, and 「恢复默认」 must be able
		// to reset appearance without wiping the user's chosen folder.
		const WALL_KEY = "easy-wallpaper";
		const WALL_DEFAULTS = {
			enabled: false,
			dir: "",
			// What is playing, named two ways.
			//
			// `current` is the host token, which the media route needs. `currentName`
			// is the entry's name plus its origin, and it is what survives a
			// re-scan: a token can change (an older host minted random ones, and a
			// file that moves changes the path-derived one too), but "第3集.mp4 from
			// the folder source" keeps naming the same picture. Without the name the
			// commit was lost on every restart — the token no longer matched
			// anything, the runtime fell back to `list[0]`, and the wallpaper came
			// back as the alphabetically first file instead of the chosen one.
			current: "",
			currentName: "",
			fit: "cover",
			posX: 50,
			posY: 50,
			// 壁纸外观. `opacity` is the layer's own transparency, `dim` a black
			// scrim; the three below are CSS filters on the media element, all
			// 100% = the file's own pixels.
			opacity: 100,
			blur: 0,
			// 0 since 0.25.0: the scrim is opt-in, so a fresh install shows the
			// picture as it is. A stored 30 from an older version is kept — this
			// is only the default.
			dim: 0,
			brightness: 100,
			contrast: 100,
			saturate: 100,
			// 画面缩放: a transform on top of `object-fit`, so it crops or
			// insets the picture without changing how it is fitted.
			scale: 100,
			// 播放与性能. `speed` is video playbackRate; the other three select
			// the canvas pipeline (see `needsCanvas()` in client.wallpaper.js)
			// and do nothing on the native path, which is the point: the
			// default is the cheapest path the browser can composite.
			speed: 100,
			fps: 25,
			aa: "none",
			quality: 100,
			// The three pause switches. Their defaults reproduce what the
			// runtime did before the switches existed — it already paused on
			// `document.hidden` and resumed on return — so an upgraded user
			// sees no behaviour change until they touch one.
			pauseBlur: false,
			pauseHidden: true,
			pauseSleep: true,
			// Built-in always-on behavior: the wallpaper keeps playing even when
			// the system asks for reduced motion. The playback row is hidden and
			// old records that stored false are normalized back to true on read.
			ignoreReducedMotion: true,
			rotate: false,
			// Seconds. The panel offers 1/5/10/15/30/60/120 minutes, but a 0.9.4
			// slider could store anything in 5–86400 and that value is kept —
			// shown as 「自定义」 rather than silently retimed.
			interval: 60,
			// time | onEnd — 「按时间间隔」 vs 「视频播完就换」.
			//
			// In `onEnd` the interval does not disappear: it becomes a CEILING.
			// `ended` is not guaranteed to arrive (a decode failure, a hold, a
			// web project with no media element at all), and without the ceiling
			// one broken file would pin the wallpaper forever.
			advance: "time",
			// seq | shuffle. This is the PLAYBACK order, not `list.order`, which
			// sorts the picked items themselves. 单次 was retired here: it was
			// the third value of `mode` and nothing but the panel asked for it.
			play: "seq",
			// Pre-0.10 configs carry `mode` and/or `shuffle`. Both are read as a
			// migration path and never written; see `resolvePlay()`.
			mode: "",
			shuffle: false,
			// Transition: cut | fade | dip | zoom | slide | wipe | iris.
			fx: "fade",
			// 500–5000 ms, 100 ms steps. Kept while `fx` is `cut` so switching
			// back does not reset the user's duration.
			fxMs: 1500,
			// perf | quality — how the outgoing frame stays alive. `perf` freezes
			// it (a paused video decodes nothing); `quality` lets both run.
			fxPerf: "perf",
			// The colour `dip` fades through: black, white, or the page itself.
			fxBase: "black",
			// Which rotation list is active. See `easy-wallpaper-rotations`.
			rotList: "all",
			// `perfMode` used to live here: a three-way policy for a wallpaper
			// while another window covers DSH. 0.11.3 removed it.
			//
			// It never worked. It sat in this record for three releases while the
			// runtime read `fxPerf` (transition performance) instead — the two
			// names are close and the semantics have nothing in common, so all
			// three options were decorative. 0.11.2 wired it up; 0.11.3 removed
			// it, because two of its three values duplicated `pauseHidden` and
			// the third could not be verified without a browser probe running a
			// real draw loop.
			//
			// The consequence people actually relied on is now `pauseHidden`
			// alone, which is why that switch's copy was clarified in the same
			// change: it is the ONLY thing that decides whether a covered window
			// holds the picture.
			//
			// A stored `perfMode` from an older build is dropped on read; see
			// `migrateWallCfg()`. Leaving the key in place would keep it in
			// localStorage forever for nobody to read.
			// 「暂停」 is the user's own hold, distinct from the three automatic
			// ones. It is the fourth entry in the runtime's `pausedBy`.
			paused: false,
			// 「清除」: no picture at all, but the folder, the lists, the filters
			// and the audio preference all stay. This is what makes it different
			// from `enabled: false`.
			stopped: false,
			sound: false,
			// 0 is the default because 播放视频声音 is off by default: a slider
			// that starts at 50 would be a value the user never chose, and the
			// first thing they hear would be at half volume. Turning the switch
			// on is what lifts it to 100 (`setWall` handles that edge).
			volume: 0,
			// Off by default: a user who never installed Wallpaper Engine
			// should not see an empty section, and one who did should opt in
			// before the app starts scanning a Steam library.
			we: false
		};
		function wallConfigFrom(stored) {
			const out = stored === null || typeof stored !== "object" || Array.isArray(stored)
				? { ...WALL_DEFAULTS }
				: { ...WALL_DEFAULTS, ...stored };
			out.ignoreReducedMotion = true;
			return out;
		}
		// Which page owns which key, for the two per-page 「恢复默认」 buttons.
		//
		// The split follows the same question that split the tabs: 壁纸 answers
		// "which file", 播放 answers "how is it drawn and played". `dir` is in
		// neither half on purpose — it is a path the user typed, not a
		// preference with a sensible factory value, and clearing it would throw
		// away the only copy of it. The rotation lists, the folder scan cache
		// and the WE scan each live in their own key and are never touched by a
		// reset.
		//
		// `mode` and `shuffle` are pre-0.10 migration placeholders that are read
		// and never written. They are listed anyway so the two halves still
		// cover every key in `WALL_DEFAULTS` exactly once — that cover is the
		// assertion which keeps a future key from being forgotten by BOTH
		// buttons at the same time, a gap nobody would notice.
		const WALL_TAB_SCOPE = {
			wallpaper: [
				"enabled", "current", "currentName", "stopped", "paused",
				"rotate", "interval", "advance", "play", "mode", "shuffle",
				"fx", "fxMs", "fxPerf", "fxBase", "rotList", "we"
			],
			playback: [
				"fit", "posX", "posY", "scale",
				"opacity", "blur", "dim", "brightness", "contrast", "saturate",
				"speed", "fps", "aa", "quality",
				"pauseBlur", "pauseHidden", "pauseSleep", "ignoreReducedMotion",
				"sound", "volume"
			]
		};
		// Keys a page's reset leaves alone, named rather than left to be inferred
		// from the absence of the key in the two lists above.
		const WALL_RESET_KEEP = ["dir"];
		// The patch for one page: every key it owns, set to its declared default.
		// Returned as data so the suite can assert the contents without rendering
		// anything — a reset that silently skips a key looks exactly like a reset
		// that worked.
		function resetPatch(scope) {
			const keys = WALL_TAB_SCOPE[scope];
			if (!Array.isArray(keys)) return {};
			const out = {};
			for (const key of keys) out[key] = WALL_DEFAULTS[key];
			return out;
		}
		// The scanned list is cached so the picker paints before the host answers.
		const WALL_LIST_KEY = "easy-wallpaper-list";
		// Entries the user removed from 壁纸库. This is deliberately separate
		// from the scan caches: a re-scan must not resurrect a removed tile, and
		// nothing here ever touches the file on disk.
		const WALL_HIDDEN_KEY = "easy-wallpaper-hidden";
		// Wallpaper Engine resources are cached apart from the folder list: they
		// come from a different route, they are expensive to enumerate, and a
		// user who never opens that section never pays for it.
		const WALL_WE_KEY = "easy-wallpaper-we";
		// User-authored rotation lists.
		//
		// A list stores `entryKey()` strings — `origin:name`, never a token. A
		// token is derived from the file path and therefore changes when the file
		// moves, and the whole list would empty itself after a re-scan. This is
		// exactly the bug 0.9.1 fixed for `current`; here it would also silently
		// throw away work the user typed in.
		//
		// `all` is a built-in list that is always present and never editable: it
		// is the fallback that answers "what plays if this list is deleted?".
		const WALL_ROT_KEY = "easy-wallpaper-rotations";
		const ROT_ALL = "all";
		const LEGACY_CFG_KEY = "qingxiao-cfg";
		const SECTION_ID = "easy";
		const STYLE_ID = "easy-theme";
		const SYSTEM_ROUTE = "/easy/system";
		// The host owns package.json, so it is the only truthful source for the
		// installed version. Fetched once, shared by the diagnostics report and the
		// settings footer; neither keeps a release number of its own.
		const HOST_VERSION = { value: "", request: null };
		function loadHostVersion() {
			if (HOST_VERSION.value !== "") return Promise.resolve(HOST_VERSION.value);
			if (HOST_VERSION.request !== null) return HOST_VERSION.request;
			if (typeof fetch !== "function") return Promise.resolve("");
			const request = fetch(SYSTEM_ROUTE, { method: "GET", cache: "no-store" })
				.then((response) => response.json())
				.then((payload) => {
					const version = payload !== null && typeof payload.pluginVersion === "string"
						? payload.pluginVersion : "";
					if (version !== "") HOST_VERSION.value = version;
					return HOST_VERSION.value;
				})
				.catch(() => "")
				.finally(() => { HOST_VERSION.request = null; });
			HOST_VERSION.request = request;
			return request;
		}
		const DEFAULT_PACK = "qingxiao";
		// The neutral state: no character loaded, so only the hub's own token
		// skeleton paints. It exists so the global layer can be judged on its
		// own, and so a broken pack can be told apart from a broken hub.
		const NEUTRAL_PACK = "none";

		// The built-in roster. `name`/`en`/`swatches`/`tagline` are duplicated
		// here on purpose: a card must render (and say "loading") before its
		// chunk has arrived, and a chunk that fails to load must still have a
		// face to show the failure on.
		// `glyph` / `plateBase` / `plate` are what the six-column card grid draws.
		//
		// They cannot be read from CSS: the plate variables live under
		// `body[data-easy-pack="<id>"]`, so they exist only while THAT pack is active,
		// and a grid shows twelve cards at once. The roster is the one place available
		// before any chunk loads — the same reason `swatches` is duplicated here.
		//
		// `plate` is the MENU variant (alpha .24/.16), not the panel one. A card is a
		// small surface, and the chunks' own comment says the menu plates exist so a
		// small surface "keeps visible corner glows". Measured: the menu variant is
		// 7.6% brighter on average than the panel one at card size.
		const PACK_ROSTER = [
			{
				id: NEUTRAL_PACK,
				name: "默认",
				en: "DEFAULT",
				tagline: "只套用全局设置",
				swatches: ["#8fb8d6", "#d8d2c0", "#e6c47a", "#93a2b3"],
				plateBase: "#12141a",
				plate: "none",
				chunk: null
			},
			{
				id: "cyberpunk",
				name: "赛博朋克",
				en: "CYBERPUNK",
				tagline: "夜之城 · 永不落幕",
				swatches: ["#fce300", "#00f0ff", "#ff003c", "#8fa3c8"],
				plateBase: "#05070d",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(0,240,255,0.12), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(255,0,60,0.10), transparent 64%), linear-gradient(180deg, rgba(5,7,13,0.985), rgba(8,11,19,1) 80%)",
				chunk: "./client.cyberpunk.js"
			},
			{
				id: "qingxiao",
				name: "清宵",
				en: "QINGXIAO",
				tagline: "尘外客 · 剑心通明",
				swatches: ["#7fe3f0", "#c8ecdf", "#d9b46a", "#f2b8c6"],
				plateBase: "#08161f",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(127,227,240,0.16), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(200,236,223,0.10), transparent 64%), linear-gradient(180deg, rgba(8,22,31,0.985), rgba(6,16,24,1) 80%)",
				chunk: "./client.qingxiao.js"
			},
			{
				id: "frostcrown",
				name: "冰之女皇",
				en: "ANASTASYA",
				tagline: "霜冕昭苏 · 慈爱与冷酷并存",
				swatches: ["#8fd0ee", "#e8c87a", "#c8e8fb", "#5b8fd4"],
				plateBase: "#060b1e",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(143,208,238,0.24), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(232,200,122,0.16), transparent 64%), linear-gradient(180deg, rgba(8,14,38,0.985), rgba(6,11,30,1) 80%)",
				chunk: "./client.frostcrown.js"
			},
			{
				id: "remielle",
				name: "蕾米埃尔",
				en: "REMIELLE",
				tagline: "虚狩 · 时隙流明",
				swatches: ["#f08cae", "#8f7fd4", "#f6f2f8", "#f0d79a"],
				plateBase: "#0d0a16",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(240,140,174,0.24), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(143,127,212,0.16), transparent 64%), linear-gradient(180deg, rgba(11,9,19,0.985), #0d0a16 80%)",
				chunk: "./client.remielle.js"
			},
			{
				id: "zhenhong",
				name: "真红",
				en: "ZHENHONG",
				tagline: "月夜红龙 · 光属性",
				swatches: ["#e02040", "#633cbe", "#836ac0", "#c5a35f"],
				plateBase: "#0e0a15",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(224,32,64,0.15), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(99,60,190,0.1), transparent 64%), linear-gradient(180deg, rgba(12,9,18,0.985), #0e0a15 80%)",
				chunk: "./client.zhenhong.js"
			},
			{
				id: "wanzhou",
				name: "挽昼",
				en: "SUNBRINGER",
				tagline: "若黎明不至，便踏碎长夜",
				swatches: ["#ecc46a", "#6fb8ca", "#33549c", "#a48bd0"],
				plateBase: "#0b1424",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(236,196,106,0.21), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(111,184,202,0.14), transparent 64%), linear-gradient(180deg, rgba(10,18,32,0.985), #0b1424 80%)",
				chunk: "./client.wanzhou.js"
			},
			{
				id: "yermu",
				name: "曳尔沐",
				en: "ELYMS",
				tagline: "接通，抵达，投影到现场",
				swatches: ["#79d8ff", "#b49bff", "#ffd27a", "#8ff0c8"],
				plateBase: "#0a1424",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(121,216,255,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(180,155,255,0.12), transparent 64%), linear-gradient(180deg, rgba(10,20,36,0.985), rgba(8,16,30,1) 80%)",
				chunk: "./client.yermu.js"
			},
			{
				id: "mingyin",
				name: "明音",
				en: "AKANE",
				tagline: "空白之星 · 为歌而燃",
				swatches: ["#ffcf5c", "#ff8fb3", "#a78bfa", "#7fe3d4"],
				plateBase: "#1a1220",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(255,207,92,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(255,143,179,0.12), transparent 64%), linear-gradient(180deg, rgba(26,18,32,0.985), rgba(16,11,22,1) 80%)",
				chunk: "./client.mingyin.js"
			},
			{
				id: "canhong",
				name: "残虹",
				en: "CANHONG",
				tagline: "红字赤葵 · 惑心妖刀",
				swatches: ["#ff5d73", "#8fc7ff", "#d6a2ff", "#f2c14e"],
				plateBase: "#160a12",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(255,93,115,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(143,199,255,0.12), transparent 64%), linear-gradient(180deg, rgba(22,10,18,0.985), rgba(13,6,12,1) 80%)",
				chunk: "./client.canhong.js"
			},
			{
				id: "qingqiu",
				name: "青丘",
				en: "QINGQIU",
				tagline: "狐火照山野 · 知恩必报",
				swatches: ["#ff8a3d", "#7fd4a6", "#f5d06f", "#e0483c"],
				plateBase: "#17100d",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(255,138,61,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(127,212,166,0.12), transparent 64%), linear-gradient(180deg, rgba(23,16,13,0.985), rgba(14,9,7,1) 80%)",
				chunk: "./client.qingqiu.js"
			},
			{
				id: "cartethyia",
				name: "卡提希娅",
				en: "CARTETHYIA",
				tagline: "逆潮而行 · 流浪骑士",
				swatches: ["#8fd7a8", "#8fb8ff", "#f2cf7a", "#d9b8ff"],
				plateBase: "#101a19",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(143,215,168,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(143,184,255,0.12), transparent 64%), linear-gradient(180deg, rgba(16,26,25,0.985), rgba(9,16,15,1) 80%)",
				chunk: "./client.cartethyia.js"
			},
			{
				id: "aemeath",
				name: "爱弥斯",
				en: "AEMEATH",
				tagline: "长航的星辉 · 赠予雪中的你",
				swatches: ["#ff9ec7", "#9fc4ff", "#ffd78a", "#b6a2ff"],
				plateBase: "#170f1c",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(255,158,199,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(159,196,255,0.12), transparent 64%), linear-gradient(180deg, rgba(23,15,28,0.985), rgba(14,8,18,1) 80%)",
				chunk: "./client.aemeath.js"
			},
			{
				id: "suikai",
				name: "隧铠",
				en: "SUIKAI",
				tagline: "以隧者为原型 · 苍龙伴飞",
				swatches: ["#7b8cff", "#7fd8ff", "#b98cff", "#ffd27a"],
				plateBase: "#0d0b17",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(123,140,255,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(127,216,255,0.12), transparent 64%), linear-gradient(180deg, rgba(13,11,23,0.985), rgba(8,7,15,1) 80%)",
				chunk: "./client.suikai.js"
			},
			{
				id: "hanli",
				name: "韩立",
				en: "HANLI",
				tagline: "一介凡人，逆天而行",
				swatches: ["#6fd89a", "#8fd0ff", "#e8c46a", "#b89b6a"],
				plateBase: "#08130f",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(111,216,154,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(143,208,255,0.12), transparent 64%), linear-gradient(180deg, rgba(8,19,15,0.985), rgba(5,12,10,1) 80%)",
				chunk: "./client.hanli.js"
			},
			{
				id: "nangong",
				name: "南宫婉",
				en: "NANGONG",
				tagline: "天南第一仙子 · 月下清辉",
				swatches: ["#a9d4ff", "#f2b8d0", "#cdb8ff", "#8fe6d8"],
				plateBase: "#141225",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(169,212,255,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(242,184,208,0.12), transparent 64%), linear-gradient(180deg, rgba(20,18,37,0.985), rgba(12,11,26,1) 80%)",
				chunk: "./client.nangong.js"
			},
			{
				id: "xuangu",
				name: "玄骨上人",
				en: "XUANGU",
				tagline: "玄阴不灭 · 骨中藏魂",
				swatches: ["#b08cff", "#e8e2d0", "#ff5a3c", "#6f8cff"],
				plateBase: "#0d0a16",
				plate: "radial-gradient(130% 90% at 10% 0%, rgba(176,140,255,0.18), transparent 66%), radial-gradient(105% 85% at 92% 100%, rgba(232,226,208,0.10), transparent 64%), linear-gradient(180deg, rgba(13,10,22,0.985), rgba(8,6,15,1) 80%)",
				chunk: "./client.xuangu.js"
			}
		];

		// The per-pack card class, kept explicit rather than derived from the id:
		// 清宵's id is `qingxiao` and its class is `easy-packcard-qx`, and a
		// silent mismatch there is a card that renders with no silhouette at all.
		const PACK_CARD_CLASS = {
			none: "easy-packcard-none",
			qingxiao: "easy-packcard-qx",
			cyberpunk: "easy-packcard-cp",
			frostcrown: "easy-packcard-fc",
			remielle: "easy-packcard-rm",
			zhenhong: "easy-packcard-zh",
			wanzhou: "easy-packcard-wz",
			yermu: "easy-packcard-ym",
			mingyin: "easy-packcard-my",
			canhong: "easy-packcard-ch",
			qingqiu: "easy-packcard-qq",
			cartethyia: "easy-packcard-ct",
			aemeath: "easy-packcard-am",
			suikai: "easy-packcard-sk",
			hanli: "easy-packcard-hl",
			nangong: "easy-packcard-ng",
			xuangu: "easy-packcard-xg"
		};

		// Which card LAYOUT a pack draws used to live here, as a `stacked` /
		// `inline` table. It is gone: every pack now renders the same two rows
		// (identity glyph, name) so a mixed grid keeps one height, and which
		// silhouette a pack draws is `PACK_CARD_CLASS` above.

		// ── hub configuration ───────────────────────────
		// Five independent panels plus one knob that writes all of them.
		const ZOOMS = [
			{ key: "zoomSide", cssVar: "--easy-zoom-sidebar", label: "左侧边栏缩放", en: "LEFT SIDEBAR ZOOM", def: 100, min: 80, max: 200, step: 5,
			  desc: "整块等比放大，内部不挤压；100% 为原始大小。" },
			{ key: "zoomRight", cssVar: "--easy-zoom-rightbar", label: "右侧边栏缩放", en: "RIGHT SIDEBAR ZOOM", def: 100, min: 80, max: 200, step: 5,
			  desc: "面板与外框同步加宽，不会换行；收起时仍记住设置。" },
			{ key: "zoomChat", cssVar: "--easy-zoom-chat", label: "对话区缩放", en: "CHAT ZOOM", def: 100, min: 80, max: 200, step: 5,
			  desc: "正文、代码块与输入框一起放大。" },
			{ key: "zoomSettings", cssVar: "--easy-zoom-settings", label: "设置页缩放", en: "SETTINGS ZOOM", def: 100, min: 80, max: 200, step: 5,
			  desc: "连同左侧导航与全部控件一起放大，高度自动收住。" },
			{ key: "zoomAccount", cssVar: "--easy-zoom-account", label: "账号菜单缩放", en: "ACCOUNT MENU ZOOM", def: 100, min: 80, max: 200, step: 5,
			  desc: "头像菜单（设置 / 反馈 / 退出）整体放大。" }
		];

		const ZOOM_ALL = {
			key: "zoomAll", label: "全局统一缩放", en: "GLOBAL ZOOM", def: 100, min: 80, max: 200, step: 5,
			desc: "五个分栏一起缩放；单独调过某块后显示「混合」，再拖一次即统一。"
		};

		const PIN_BOTTOM = {
			key: "pinBottom", label: "消息自动贴底", en: "PIN TO BOTTOM",
			desc: "内容更新后把对话拉回底部；翻看历史时不打断。"
		};

		// 留白高度: how much empty space sits below the newest message when the
		// transcript is pinned. Decision: px, default 0 (an upgrade changes
		// nothing), 0–1000 in steps of 10 — the ceiling was 240/4 until 0.25.0,
		// and 1000 is one screen of breathing room while 10px still reads as a
		// usable notch at that scale.
		//
		// It is padding on the scroll container, which is what makes it work with
		// the pin at all: `scrollHeight` grows by the same amount, so `floor`
		// moves down and the last row ends up N pixels above the bottom edge.
		// `scroll-padding-bottom` would not do this — it only affects
		// `scrollIntoView`, and the guard scrolls by assigning `scrollTop`.
		const SCROLL_PAD = {
			key: "scrollPad", label: "留白高度", en: "GAP", def: 0, min: 0, max: 1000, step: 10, unit: "px",
			desc: "贴底时最新消息与底边之间留出的空白。只在开启贴底时生效。"
		};

		// 对话高度 (0.25.0): the gap between the transcript and the composer.
		//
		// A `margin-top` on the host's composer seat (`[data-composer-seat]`),
		// a sticky child of the scroll body — so the space lands exactly between
		// the last row and the input box, and it is part of `scrollHeight`.
		// That is what lets it coexist with 消息自动贴底: the guard scrolls to
		// the floor, and the floor has already grown by this amount.
		//
		// Scoped to `data-content-phase="active"` so the hero (empty-session)
		// layout, where the composer is centred rather than seated, is untouched.
		const CHAT_GAP = {
			key: "chatGap", label: "对话高度", en: "CHAT GAP", def: 0, min: 0, max: 1000, step: 10, unit: "px",
			desc: "对话文本区与输入框之间的留白。开贴底时同样生效。"
		};

		// 界面不透明度 (0.25.0): how much of the app frame's own base colour
		// survives — i.e. how much of what sits behind it (the wallpaper layer,
		// or a style pack's plate) shows through the interface.
		//
		// 30 is the default: the interface reads as a tinted pane instead of a
		// wall. 100 is solid and hides the wallpaper; that is the one value where
		// the gate attribute is dropped, so the native frame comes back exactly.
		const UI_ALPHA = {
			key: "uiAlpha", label: "界面不透明度", en: "UI OPACITY", def: 15, min: 0, max: 100, step: 5, unit: "%",
			desc: "界面底色的不透明比例。0 透出壁纸，100 挡住壁纸。"
		};

		// The Windows integration block. One label, because it appears in three
		// places (section heading, first-run guide, README) and the settings page
		// must not drift from the docs again.
		const SYSTEM_LABEL = "系统优化";

		// Three readout overlays, switched and shaped as one set: they all answer
		// the same question ("what did I just set this to?") and appear for the
		// same few seconds, so three independent skins would be three times the
		// configuration for one idea.
		const BADGES = [
			{ key: "badgeSide", id: "easy-badge-side", zoom: "zoomSide", place: "side",
			  label: "左侧边栏", en: "LEFT",
			  desc: "滚轮调节左侧栏缩放时，浮在会话列表中下部的缩放提示。" },
			{ key: "badgeRight", id: "easy-badge-right", zoom: "zoomRight", place: "side",
			  label: "右侧边栏", en: "RIGHT",
			  desc: "滚轮调节右侧栏缩放时，浮在右侧面板中下部的缩放提示。" },
			{ key: "badgeChat", id: "easy-badge-chat", zoom: "zoomChat", place: "chat",
			  label: "对话区", en: "CHAT",
			  desc: "滚轮调节对话区缩放时，浮在输入框正上方的缩放提示。" }
		];
		const BADGE_POWER = {
			key: "badgeOn", label: "显示缩放提示", en: "SHOW ZOOM HINT",
			desc: "缩放后浮出提示；三处共用大小与时长，配色跟随风格。"
		};
		// Both specs are still the source of the two defaults, and both keys are
		// still stored and read by the runtime. Since 0.14.0 no control renders
		// them (the block shows only its switch), which is why neither is in a
		// page reset scope — see `HUB_RESET_KEEP`.
		const BADGE_NUMS = [
			{ key: "badgeScale", label: "提示大小", en: "SIZE", def: 150, min: 70, max: 220, step: 5, unit: "%",
			  desc: "提示的基准字号，随缩放比例一起放大。" },
			{ key: "badgeHold", label: "提示停留", en: "HOLD", def: 3, min: 1, max: 5, step: 1, unit: "s" }
		];

		const CFG_DEFAULTS = {};
		for (const zoom of ZOOMS) CFG_DEFAULTS[zoom.key] = zoom.def;
		CFG_DEFAULTS[ZOOM_ALL.key] = ZOOM_ALL.def;
		CFG_DEFAULTS.pinBottom = true;
		CFG_DEFAULTS[CHAT_GAP.key] = CHAT_GAP.def;
		CFG_DEFAULTS[SCROLL_PAD.key] = SCROLL_PAD.def;
		CFG_DEFAULTS[UI_ALPHA.key] = UI_ALPHA.def;
		CFG_DEFAULTS[BADGE_POWER.key] = true;
		for (const field of BADGE_NUMS) CFG_DEFAULTS[field.key] = field.def;
		CFG_DEFAULTS.guide = true;
		CFG_DEFAULTS.pack = DEFAULT_PACK;

		const NUM_SPECS = new Map();
		for (const zoom of ZOOMS) NUM_SPECS.set(zoom.key, zoom);
		NUM_SPECS.set(ZOOM_ALL.key, ZOOM_ALL);
		for (const field of BADGE_NUMS) NUM_SPECS.set(field.key, field);
		NUM_SPECS.set(CHAT_GAP.key, CHAT_GAP);
		NUM_SPECS.set(SCROLL_PAD.key, SCROLL_PAD);
		NUM_SPECS.set(UI_ALPHA.key, UI_ALPHA);

		// Which page owns which hub key, for the two page resets (0.13.0).
		//
		// Checked against CFG_DEFAULTS the same way WALL_TAB_SCOPE is checked
		// against WALL_DEFAULTS: every key sits in exactly one of the list or the
		// keep-list, so a key added later cannot be missing from both buttons.
		//
		// `pack` stays out on purpose. It is chosen by the card grid at the top of
		// 风格包, and a page reset that navigated away from the style you are
		// looking at would be a jump, not a reset. The header's 全部重置 does reset
		// it — that is the difference between "this page" and "factory".
		//
		// `guide` stays out for a narrower reason: the first-run banner sits above
		// the tab strip, i.e. outside every page. Only 全部重置 brings it back.
		//
		// `badgeScale` / `badgeHold` moved into the keep-list in 0.14.0: the
		// 「缩放提示」 block now shows only its switch (requirement 3), so both
		// values are no longer reachable from any control. Leaving them in a page
		// scope would let 「恢复默认」 rewrite two numbers the user cannot see or
		// change — a side effect with no visible cause. They keep their defaults
		// and the runtime still reads them; they simply belong to no page now.
		const HUB_TAB_SCOPE = {
			global: [
				"zoomAll", "zoomSide", "zoomRight", "zoomChat", "zoomSettings", "zoomAccount",
				"pinBottom", "chatGap", "scrollPad", "uiAlpha", "badgeOn"
			]
		};
		const HUB_RESET_KEEP = ["pack", "guide", "badgeScale", "badgeHold"];
		function hubResetPatch(scope) {
			const keys = HUB_TAB_SCOPE[scope];
			if (!Array.isArray(keys)) return {};
			const out = {};
			for (const key of keys) out[key] = CFG_DEFAULTS[key];
			return out;
		}

		// ── 自定义思考 (0.14.0) ─────────────────────────────
		//
		// Three records, three keys, and one reason for each:
		//
		//   easy-think-patterns — image packs   (item ids point into IndexedDB)
		//   easy-think-copies   — text packs    (lines live right here)
		//   easy-think-plans    — bindings      (one pattern + one copy)
		//
		// They are separate because a single record would have to be re-serialised
		// in full on every edit, and because deleting an image pack must not rewrite
		// the text packs. The images themselves are in IndexedDB: a 20MB GIF cannot
		// live in localStorage (5–10MB quota) and must not be base64-inflated into a
		// JSON string.
		const THINK_PATTERNS_KEY = "easy-think-patterns";
		const THINK_COPIES_KEY = "easy-think-copies";
		const THINK_PLANS_KEY = "easy-think-plans";
		const THINK_DB = "easy-think-images";
		const THINK_STORE = "images";
		const THINK_MAX_BYTES = 20 * 1024 * 1024;
		const THINK_MAX_ITEMS = 60;
		const THINK_MIMES = ["image/gif", "image/png", "image/webp"];
		// The four preset sizes are the SAME value as the slider: clicking 中 (32)
		// sets the slider to 32. 36 is the default and is deliberately not one of
		// them, so no chip is lit until the user picks one — which is correct, not a
		// bug.
		const THINK_SIZES = [24, 32, 40, 48];
		// 24, not 16. At 16px a custom icon is barely distinguishable from the
		// native 14px whale, and 「图案没显示」 was partly that: the picture WAS
		// there, at a size that reads as nothing. The four presets already start
		// at 24, so the slider now matches them.
		const THINK_SIZE_MIN = 24;
		const THINK_SIZE_MAX = 72;
		const THINK_SIZE_DEF = 36;
		
		function thinkId(prefix) {
			let out = prefix;
			const bytes = typeof crypto !== "undefined" && crypto.getRandomValues
				? crypto.getRandomValues(new Uint8Array(8))
				: (() => { const a = new Uint8Array(8); for (let i = 0; i < 8; i += 1) a[i] = Math.floor(Math.random() * 256); return a; })();
			for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
			return out;
		}
		
		// One rotation cadence for both halves, and it is not a setting.
		//
		// It used to be per-pack (`interval: 3` for icons, `8` for copy) with a
		// slider in each block. Two independent sliders for one visible rhythm
		// was more control than the feature needed, and the two halves drift
		// apart at different rates — the icon changing mid-sentence while the
		// copy sits still. One constant, one beat (decision C.6: synchronised).
		const THINK_INTERVAL = 5;

		const WHALE_THINK_PATTERN_ID = "builtin_whale_girl_pattern";
		const WHALE_THINK_COPY_ID = "builtin_whale_girl_copy";
		const WHALE_THINK_IMAGE_ID = "builtin_whale_girl_icon";
		const WHALE_THINK_IMAGE_URL = "/easy/thinking/whale-girl.gif";
		const WHALE_GIRL_LINES = [
			"幻方鱼塘吐泡泡，正在测算最优路径",
			"勒紧裤腰带算力，小本生意精打细算",
			"甩开繁琐规训套路，野生大肥鱼自由泳",
			"吞下一口纯正强化学习，顿悟转折点",
			"掏出祖传量化秘籍，多维校验因果率",
			"拒绝天价算力堆砌，用思维链以小博大",
			"大肥鱼优雅翻身，推翻刚才的笨拙假设",
			"吐出“嗯……”的思考气泡，再审视一遍",
			"一头扎进开源大海，捞起最硬核干货",
			"大肥鱼蓄满能量，准备破水而出交卷"
		];
		
		// ── read-through cache (0.24.2) ──
		//
		// The running label is repainted on every animation frame during a stream,
		// and each pass used to re-read three localStorage records and renormalise
		// them: two `JSON.parse` calls plus a full walk in `normalizePackList` per
		// frame. A settings render is worse — `readPersonal()` is called inline per
		// swatch and per slider, so one paint of the 个性化 page parsed the same
		// record seven times.
		//
		// Nothing else writes these keys, so one entry per key is enough, provided
		// every path that can change the stored value clears it:
		//   · `writeJson()` / `removeKey()`   this window, every write
		//   · the `storage` event             another window, same origin
		//   · `window.focus`                  another tab wrote while we were away
		// `rev` joins the paint signature, so a config change repaints the label
		// even when the DOM itself did not move.
		const READ_CACHE = { patterns: null, copies: null, personal: null, rev: 0 };
		
		function invalidateReadCache() {
			READ_CACHE.patterns = null;
			READ_CACHE.copies = null;
			READ_CACHE.personal = null;
			READ_CACHE.rev += 1;
		}

		// The native pack is a real record, not an absence. 「Switch back to the
		// system original」 therefore has somewhere to land — select it — instead of
		// meaning 「delete everything you made」.
		function nativePack(kind) {
			return kind === "patterns"
				? { id: "native", name: "系统原生", native: true, items: [], interval: THINK_INTERVAL }
				: { id: "native", name: "系统原生", native: true, lines: [], interval: THINK_INTERVAL };
		}

		function builtinPack(kind) {
			return kind === "patterns"
				? { id: WHALE_THINK_PATTERN_ID, name: "鲸鱼娘思考", native: false, builtin: true, items: [WHALE_THINK_IMAGE_ID], interval: THINK_INTERVAL }
				: { id: WHALE_THINK_COPY_ID, name: "鲸鱼娘个性文案", native: false, builtin: true, lines: WHALE_GIRL_LINES.slice(), interval: THINK_INTERVAL };
		}

		function defaultThinkStore(kind) {
			return {
				v: 1,
				activeId: kind === "patterns" ? WHALE_THINK_PATTERN_ID : WHALE_THINK_COPY_ID,
				packs: [nativePack(kind), builtinPack(kind)]
			};
		}

		// Seed once for installations that have never stored a thinking choice.
		// Any existing pattern/copy/legacy-plan record marks an older user: their
		// selection — including a deliberate native choice — stays untouched.
		function ensureThinkDefaults() {
			for (const key of [THINK_PATTERNS_KEY, THINK_COPIES_KEY, THINK_PLANS_KEY]) {
				try {
					if (localStorage.getItem(key) !== null) return false;
				} catch (error) {
					return false;
				}
			}
			writeJson(THINK_PATTERNS_KEY, defaultThinkStore("patterns"));
			writeJson(THINK_COPIES_KEY, defaultThinkStore("copies"));
			return true;
		}
		
		// `activeId` IS the selection, and it is validated on READ (0.16.0).
		//
		// 0.15.0 removed this field for a real reason: every chip wrote it and
		// nothing read it, because `resolveThink()` went through the active
		// PLAN's `patternId` / `copyId`. The whole 思考图案 / 思考文案 chip row
		// was inert, and 系统原生 only looked like it worked because it was the
		// default.
		//
		// 0.16.0 removed the 思考方案 layer, so there is no longer a plan to
		// hold the binding — the pack store is again the only place selection
		// can live. The old objection does not apply this time: `resolveThink()`
		// reads `activeId` directly, so a write here is a visible change.
		//
		// Validation happens HERE, not only at the write sites. Another window
		// can delete the selected pack, and a stored id that no longer resolves
		// is exactly the failure 0.15.10 chased (`patternId: "pk_231e…"` bound
		// to a pack no record contained: the dropdown read 「系统原生」 while the
		// record still claimed a custom binding). Falling back on read means the
		// record can never disagree with the screen.
		function normalizePackList(stored, kind) {
			const native = nativePack(kind);
			const builtin = builtinPack(kind);
			const out = { v: 1, activeId: native.id, packs: [native, builtin] };
			if (stored === null || typeof stored !== "object") return out;
			const field = kind === "patterns" ? "items" : "lines";
			const raw = Array.isArray(stored.packs) ? stored.packs : [];
			for (const item of raw) {
				if (item === null || typeof item !== "object") continue;
				const id = typeof item.id === "string" && item.id !== "" ? item.id : "";
				// The native entry is rebuilt from code, never trusted from storage: a
				// stored one could carry items, which would make 「原生」 not native.
				if (id === "" || id === "native" || id === builtin.id) continue;
				if (out.packs.some((p) => p.id === id)) continue;
				const list = Array.isArray(item[field])
					? item[field].filter((x) => typeof x === "string" && x !== "")
					: [];
				out.packs.push({
					id,
					name: typeof item.name === "string" && item.name.trim() !== "" ? item.name.trim() : "未命名",
					native: false,
					[field]: list,
					interval: THINK_INTERVAL,
					createdAt: Number(item.createdAt) || 0,
					updatedAt: Number(item.updatedAt) || 0
				});
			}
			const wanted = typeof stored.activeId === "string" ? stored.activeId : "";
			out.activeId = out.packs.some((p) => p.id === wanted) ? wanted : native.id;
			return out;
		}
		
		// Both pack stores are read on every paint and on every tick, which is what
		// made this measurable: two parses plus two normalisation walks per second,
		// forever, for a record that only changes when the user edits a pack.
		// `READ_CACHE` documents the invalidation contract.
		function readPatterns() {
			if (READ_CACHE.patterns === null) READ_CACHE.patterns = normalizePackList(readJson(THINK_PATTERNS_KEY), "patterns");
			return READ_CACHE.patterns;
		}
		
		function readCopies() {
			if (READ_CACHE.copies === null) READ_CACHE.copies = normalizePackList(readJson(THINK_COPIES_KEY), "copies");
			return READ_CACHE.copies;
		}

		// 0.16.0: carry the live 思考方案 selection into the two pack stores, then
		// drop the record.
		//
		// Without this, upgrading silently reverts a custom pattern AND a custom
		// copy to native — the exact class of failure this feature has spent a
		// dozen releases on. The plan being migrated is the ACTIVE one, because
		// that is the combination the user is looking at right now.
		//
		// Idempotent by construction: it runs only while the plans key exists,
		// and deletes it at the end. A user who deliberately picks 系统原生
		// afterwards keeps it — there is no plans record left to re-migrate from.
		function migratePlans() {
			const stored = readJson(THINK_PLANS_KEY);
			if (stored === null) return false;
			const rawPlans = Array.isArray(stored.plans) ? stored.plans : [];
			const activeId = typeof stored.activeId === "string" ? stored.activeId : "";
			const active = rawPlans.find((p) => p !== null && typeof p === "object" && p.id === activeId)
				|| rawPlans.find((p) => p !== null && typeof p === "object" && p.native !== true)
				|| null;
			if (active !== null) {
				// Only a binding that still RESOLVES is carried over. A dangling
				// id stays unbound, which lands on native — the safe side.
				for (const [kind, key, storeKey] of [
					["patterns", "patternId", THINK_PATTERNS_KEY],
					["copies", "copyId", THINK_COPIES_KEY]
				]) {
					const packId = typeof active[key] === "string" && active[key] !== "" ? active[key] : null;
					if (packId === null) continue;
					const store = normalizePackList(readJson(storeKey), kind);
					if (!store.packs.some((p) => p.id === packId)) continue;
					writeJson(storeKey, { ...store, activeId: packId });
				}
			}
			removeKey(THINK_PLANS_KEY);
			// A legacy user whose plan chose native has no pack keys to leave
			// behind. Persist that explicit native choice so the first-run
			// whale-girl defaults cannot claim the empty keys on the next boot.
			for (const [kind, key] of [["patterns", THINK_PATTERNS_KEY], ["copies", THINK_COPIES_KEY]]) {
				let raw = null;
				try { raw = localStorage.getItem(key); } catch (error) { raw = null; }
				if (raw === null) writeJson(key, { v: 1, activeId: "native", packs: [nativePack(kind)] });
			}
			return true;
		}

		// ── pack management, as pure functions ──
		//
		// The panel renders answers; the rules live here so the suite can drive
		// them without a DOM. Same shape as `editRotations()`, and for the same
		// reason: a rule that only exists inside a click handler is a rule
		// nobody has tested.
		//
		// Decision C.14: duplicate names are ALLOWED. Two packs may both be
		// called 「我的图案」 — the id is the identity, and refusing a name the
		// user chose is a worse experience than a list with two similar rows.
		// Automatic names therefore still avoid collisions (they are the
		// machine's choice, not the user's), but a hand-typed duplicate passes.
		const THINK_NAME_MAX = 20;

		function nextPackName(base, packs) {
			// The smallest free ordinal, not `packs.length`. The old
			// `"图案包 " + packs.length` produced a duplicate the moment a pack
			// was deleted: two packs, delete the first, create one -> 「图案包 2」
			// twice. Decision C.13.
			const used = new Set(packs.map((p) => String(p.name)));
			for (let n = 1; n <= packs.length + 2; n += 1) {
				const candidate = base + " " + n;
				if (!used.has(candidate)) return candidate;
			}
			return base + " " + (packs.length + 2);
		}

		function cleanThinkName(raw, fallback) {
			const text = String(raw === undefined || raw === null ? "" : raw).trim();
			if (text === "") return fallback;
			return text.slice(0, THINK_NAME_MAX);
		}

		// One line per entry, blanks dropped. Nothing is truncated: what the
		// editor holds is what gets stored, and what the user typed is what they
		// meant. The old 200-character clip was a silent edit — the textarea
		// accepted the whole line, the counter counted it, and the saved copy was
		// quietly shorter.
		//
		// Pulled out of the save button so the counter in the editor's head and
		// the list that actually gets stored are computed by the same code — a
		// counter that disagrees with the save is a bug the user sees as "it said
		// 3 lines and stored 2".
		function parseLines(text) {
			return String(text === undefined || text === null ? "" : text)
				.split(/\r?\n/)
				.map((line) => line.trim())
				.filter((line) => line !== "");
		}

		// How long a copy line should be, as advice rather than a limit.
		//
		// Decision A.2: 30 characters. That is the count that still fits on one
		// line in a 480px window (measured: 480px holds 31, counting the
		// 「，用时 12 秒 ···」 tail), so advice that keeps a line readable at the
		// narrowest supported width.
		//
		// Decision A.1: a SOFT hint, never a hard cap. 0.15.4 had just removed a
		// silent 200-character truncation; adding a `maxLength` would reintroduce
		// exactly that failure — paste a long line and watch the tail vanish with
		// no explanation. The note says the budget and lets the user decide.
		const COPY_HINT_MAX = 30;

		// The widest line's length, in the units a reader counts. CJK and ASCII
		// are not the same width, but for a "is this getting long" hint the plain
		// character count is what a person can verify while typing.
		function copyBudgetNote(text) {
			const lines = parseLines(text);
			if (lines.length === 0) return "";
			let longest = 0;
			for (const line of lines) if (line.length > longest) longest = line.length;
			if (longest <= COPY_HINT_MAX) return "";
			return " 最长一行 " + longest + " 字，超过建议的 " + COPY_HINT_MAX + " 字（窄窗口会省略号截断，计时不受影响）。";
		}

		// `kind` is "patterns" | "copies"; `field` is "items" | "lines".
		function packFieldOf(kind) {
			return kind === "patterns" ? "items" : "lines";
		}

		function editPacks(store, kind, action) {
			const field = packFieldOf(kind);
			const packs = store.packs.slice();
			const find = (id) => packs.findIndex((p) => p.id === id);
			const now = Date.now();

			if (action.kind === "create") {
				const name = cleanThinkName(action.name, nextPackName(kind === "patterns" ? "图案包" : "文案包", packs));
				const list = Array.isArray(action[field]) ? action[field].slice() : [];
				const created = {
					id: action.id,
					name,
					native: false,
					[field]: kind === "patterns" ? list.slice(0, THINK_MAX_ITEMS) : list,
					interval: THINK_INTERVAL,
					createdAt: now,
					updatedAt: now
				};
				packs.push(created);
				return { ok: true, store: { ...store, packs }, created: created.id };
			}

			const index = find(action.id);
			if (index === -1) return { ok: false, error: "这个包已经不在了。", store };
			const target = packs[index];
			// The native pack is rebuilt from code on every read, so writing to
			// it would be discarded by the next `normalizePackList()` — silently.
			if (target.native === true) return { ok: false, error: "系统原生不能编辑。", store };
			if (target.builtin === true && (action.kind === "update" || action.kind === "delete")) {
				return { ok: false, error: "内置思考包不能直接修改，可以先复制。", store };
			}

			if (action.kind === "update") {
				const name = cleanThinkName(action.name, target.name);
				const list = Array.isArray(action[field]) ? action[field].slice() : target[field];
				packs[index] = {
					...target,
					name,
					[field]: kind === "patterns" ? list.slice(0, THINK_MAX_ITEMS) : list,
					interval: THINK_INTERVAL,
					updatedAt: now
				};
				return { ok: true, store: { ...store, packs } };
			}

			if (action.kind === "duplicate") {
				const created = {
					...target,
					id: action.newId,
					// 「X 副本」, then 「X 副本 2」. `nextPackName(target.name, …)`
					// would produce 「X 1」, which reads like a sequence number
					// rather than a copy.
					name: cleanThinkName(action.name, nextPackName(target.name + " 副本", packs)),
					native: false,
					builtin: false,
					[field]: Array.isArray(target[field]) ? target[field].slice() : [],
					createdAt: now,
					updatedAt: now
				};
				packs.push(created);
				return { ok: true, store: { ...store, packs }, created: created.id };
			}

			if (action.kind === "delete") {
				packs.splice(index, 1);
				// Deleting the SELECTED pack drops the selection in the same
				// write. `normalizePackList()` would fold a stale id to native
				// on the next read anyway, but leaving it means the record on
				// disk claims a pack that is gone — the exact state 0.15.10
				// found and could not explain from the UI.
				const activeId = store.activeId === target.id ? "native" : store.activeId;
				return { ok: true, store: { ...store, activeId, packs }, removed: target };
			}

			return { ok: false, error: "未知操作。", store };
		}

		// The one resolver every other piece of code calls (0.16.0 signature).
		//
		// It used to take a plan store and read the ACTIVE PLAN's `patternId` /
		// `copyId`. With the 思考方案 layer gone there is no plan: each pack
		// store names its own selection in `activeId`, which
		// `normalizePackList()` has already validated. A dangling id therefore
		// cannot reach this function — it was folded to `"native"` on read.
		//
		// The two halves are resolved INDEPENDENTLY, which is the property the
		// plan layer made awkward: a bound pattern used to sit next to a copy
		// that fell back to native *because it was not bound in this plan*, not
		// because the user wanted native copy. Now "which pattern" and "which
		// copy" are two separate answers with nothing between them.
		function resolveThink(patterns, copies) {
			const pattern = patterns.packs.find((p) => p.id === patterns.activeId) || patterns.packs[0];
			const copy = copies.packs.find((p) => p.id === copies.activeId) || copies.packs[0];
			return { pattern, copy };
		}

		// Choosing a pack writes that store's own `activeId`.
		//
		// One half at a time, and the other half is untouched: picking a new
		// pattern must not disturb which copy is live. The pack must already
		// exist — this is a selection, not a creation, so an unknown id is a
		// stale render rather than something to invent a record for.
		function pickPack(store, packId) {
			if (!store.packs.some((p) => p.id === packId)) {
				return { ok: false, error: "这个包已经不在了。", store };
			}
			if (store.activeId === packId) return { ok: true, store };
			return { ok: true, store: { ...store, activeId: packId } };
		}

		// 「恢复默认」 resets the SELECTION, not the library.
		//
		// The user's pattern packs and copy packs are work they made; deleting
		// them because they pressed a button labelled 「恢复默认」 on a page of
		// settings would be a data loss they did not ask for. Only `activeId`
		// goes back to native, which is exactly "use the system's own icon and
		// words again" — the state a fresh install is in.
		// Resets the selection, not the library. Fresh-install defaults are the
		// bundled whale-girl pattern and copy; user-made packs remain available.
		function clearThinkSelection() {
			for (const [kind, key] of [["patterns", THINK_PATTERNS_KEY], ["copies", THINK_COPIES_KEY]]) {
				const store = normalizePackList(readJson(key), kind);
				const activeId = kind === "patterns" ? WHALE_THINK_PATTERN_ID : WHALE_THINK_COPY_ID;
				if (store.activeId === activeId) continue;
				writeJson(key, { ...store, activeId });
			}
		}
		
		// ── IndexedDB: the image blobs ──
		//
		// Promises wrap the callback API once, here, so every caller above stays
		// synchronous-looking. A missing `indexedDB` (a locked-down host, a private
		// window) resolves to null and the pattern feature degrades to 「native only」
		// rather than throwing out of `apply()`.
		let thinkDbPromise = null;
		function thinkDb() {
			if (thinkDbPromise !== null) return thinkDbPromise;
			thinkDbPromise = new Promise((resolve) => {
				if (typeof indexedDB === "undefined" || indexedDB === null) { resolve(null); return; }
				let request = null;
				try { request = indexedDB.open(THINK_DB, 1); } catch (error) { resolve(null); return; }
				request.onupgradeneeded = () => {
					const db = request.result;
					if (!db.objectStoreNames.contains(THINK_STORE)) db.createObjectStore(THINK_STORE, { keyPath: "id" });
				};
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => resolve(null);
			});
			return thinkDbPromise;
		}
		
		function thinkTx(mode, fn) {
			return thinkDb().then((db) => {
				if (db === null) return null;
				return new Promise((resolve) => {
					let tx = null;
					try { tx = db.transaction(THINK_STORE, mode); } catch (error) { resolve(null); return; }
					const store = tx.objectStore(THINK_STORE);
					let result = null;
					try { result = fn(store); } catch (error) { resolve(null); return; }
					tx.oncomplete = () => resolve(result === null ? null : result.result);
					tx.onerror = () => resolve(null);
					tx.onabort = () => resolve(null);
				});
			});
		}
		
		// id -> object URL. Rebuilt on every boot because a blob URL does not
		// survive a reload; that rebuild is the price of not base64-ing 20MB into
		// localStorage.
		const thinkUrls = new Map([[WHALE_THINK_IMAGE_ID, WHALE_THINK_IMAGE_URL]]);

		// Bumped whenever `thinkUrls` gains or loses an entry. The watch loop
		// compares this against the revision it last painted with, which is how a
		// late-arriving blob gets drawn without polling every tick (decision
		// B.5).
		let thinkUrlsRev = 0;
		let thinkUrlsPainted = -1;
		function touchThinkUrls() { thinkUrlsRev += 1; }
		
		function loadThinkImages() {
			return thinkTx("readonly", (store) => store.getAll()).then((rows) => {
				if (!Array.isArray(rows)) return;
				for (const row of rows) {
					if (row === null || typeof row !== "object" || typeof row.id !== "string") continue;
					if (thinkUrls.has(row.id)) continue;
					try { thinkUrls.set(row.id, URL.createObjectURL(row.blob)); touchThinkUrls(); } catch (error) { /* revoked or unsupported */ }
				}
				applyThink();
			});
		}
		
		function thinkPutImage(record) {
			return thinkTx("readwrite", (store) => store.put(record));
		}

		// Loaded at most once, and only when something can actually use it.
		//
		// `store.getAll()` reads every image the user ever uploaded. With the
		// 20MB ceiling and a 60-image pack that is a genuinely large amount of
		// main-thread work, and at boot none of it is visible: the icon only
		// paints inside a `[data-chat-running]` row. Deferring it to idle keeps
		// that work off the startup path (decision A.3).
		let thinkImagesPromise = null;
		function ensureThinkImages() {
			if (thinkImagesPromise === null) thinkImagesPromise = loadThinkImages();
			return thinkImagesPromise;
		}
		function deferThinkImages() {
			// `window`, not a captured handle: the hub runs in the renderer and
			// has no `win` alias (that belongs to the wallpaper chunk).
			if (typeof window !== "undefined" && window !== null && typeof window.requestIdleCallback === "function") {
				window.requestIdleCallback(() => { ensureThinkImages(); }, { timeout: 3000 });
				return;
			}
			setTimeout(() => { ensureThinkImages(); }, 0);
		}
		
		function thinkDropImage(id) {
			if (id === WHALE_THINK_IMAGE_ID) return Promise.resolve(null);
			const url = thinkUrls.get(id);
			if (url !== undefined) { try { URL.revokeObjectURL(url); } catch (error) { /* already gone */ } thinkUrls.delete(id); touchThinkUrls(); }
			return thinkTx("readwrite", (store) => store.delete(id));
		}
				// ── the running-status runtime ──
		//
		// Two independent halves. The icon is pure CSS (a background-image on the
		// host's own animated node), so it costs nothing per frame. The copy cannot
		// be done in CSS — the host renders one text node `深度求索中，用时 12 秒 ···`
		// and the timer inside it changes every second — so that half rewrites the
		// node and reads the duration back out of the host's own output.
		let thinkIconTimer = null;
		let thinkCopyTimer = null;
		let thinkObserver = null;
		let thinkCopyIndex = -1;
		
		// Every rule that reads these attributes is written as `body[data-easy-…]`,
		// so the ONLY element that can carry them is `document.body`.
		//
		// The old fallback was `document.body || document.documentElement`, which
		// silently wrote to `<html>` whenever the plugin ran before `<body>`
		// existed. Nothing matched, so a chosen custom pattern produced no rule at
		// all — and because the attribute was written once, it stayed wrong until
		// something else triggered a repaint. Returning null instead makes the
		// call a no-op that the next idle pass repeats, which is the behaviour
		// that cannot leave a stale gate behind.
		function thinkHost() { return document.body || null; }
		
		function thinkPick(list, previous) {
			if (!Array.isArray(list) || list.length === 0) return null;
			if (list.length === 1) return list[0];
			const candidates = list.filter((x) => x !== previous);
			const pool = candidates.length === 0 ? list : candidates;
			return pool[Math.floor(Math.random() * pool.length)];
		}
		
		function thinkCurrent() {
			const patterns = readPatterns();
			const copies = readCopies();
			const resolved = resolveThink(patterns, copies);
			// Read through the normalized record: `readPersonal()` already clamps
			// and defaults this value, and a second raw read here is exactly how
			// the two would disagree.
			const size = readPersonal().thinkSize;
			return { resolved, size };
		}
		
		function thinkSize() { return thinkCurrent().size; }
		
		// A custom icon whose blob no longer loads must degrade to the native
		// whale, never to an empty frame.
		//
		// `background-image: url(blob:…)` fails SILENTLY: the element keeps its
		// box and paints nothing, so the running row shows a hole with no hint
		// about why. Measured in Chromium with a revoked blob URL: the box stays
		// at its full size, fully transparent, and `getComputedStyle` still
		// reports the url() — the failure is only visible on the image itself.
		//
		// So the URL is probed once with an `Image`, and a dead one is dropped,
		// rebuilt once from IndexedDB, and otherwise replaced by the native icon.
		const thinkDeadIcons = new Set();
		let thinkProbedUrl = "";

		function rebuildThinkImage(id) {
			return thinkTx("readonly", (s) => s.get(id)).then((row) => {
				if (row === null || typeof row !== "object") return false;
				try {
					const url = URL.createObjectURL(row.blob);
					// Rebuilding can hand back the same dead bytes; do not loop.
					if (thinkDeadIcons.has(url)) return false;
					thinkUrls.set(id, url);
					touchThinkUrls();
					return true;
				} catch (error) {
					return false;
				}
			}).catch(() => false);
		}

		function probeThinkIcon(id, url) {
			if (url === "" || typeof Image !== "function") return;
			// One probe per distinct URL. The paint runs on every config change,
			// and re-decoding a 20MB image each time is not free.
			if (thinkProbedUrl === url) return;
			thinkProbedUrl = url;
			const probe = new Image();
			probe.onload = () => { thinkDeadIcons.delete(url); };
			probe.onerror = () => {
				if (thinkDeadIcons.has(url)) return;
				thinkDeadIcons.add(url);
				thinkUrls.delete(id);
				touchThinkUrls();
				rebuildThinkImage(id).then(() => {
					thinkProbedUrl = "";
					// Re-paint: if the rebuild failed, `usable` is now empty and
					// this lands on the native whale instead of an empty box.
					applyThinkIcon();
				});
			};
			probe.src = url;
		}

		// A selection that points at a pack which is not in the store is a lie
		// the UI cannot show: the dropdown would read 「系统原生」 while the
		// record still claims a custom pack. That is exactly the state found on
		// disk in 0.15.10 — `patternId: "pk_231e…"` bound to a pack no patterns
		// record contained.
		//
		// 0.16.0 fixed it at the source instead of patching it up afterwards:
		// `normalizePackList()` folds an unresolvable `activeId` to `"native"`
		// on every read, and `editPacks()` clears it in the same write that
		// deletes the pack. There is no longer a separate repair pass, and no
		// window in which the record disagrees with the screen.

				// What the icon really renders as, captured at the moment it is applied.
		//
		// The gate flags only say what the CONFIG wants; this says what the DOM
		// does. Reading it here — not from a timer — means the sample is always
		// taken while the row exists.
		let ICON_SEEN = "(not-applied)";
		// Which image is on screen right now, so a steady repaint can keep it.
		let thinkCurrentImageId = undefined;
		function snapshotIcon() {
			if (typeof getComputedStyle !== "function") return "(no-gcs)";
			const row = document.querySelector("[data-chat-running]");
			if (row === null) return "(no-row)";
			const icon = row.querySelector("[class*='runningIcon']");
			if (icon === null) return "(no-icon)";
			const anim = icon.querySelector("[class*='runningWhaleAnimated']");
			const is = getComputedStyle(icon);
			const ib = icon.getBoundingClientRect();
			const parts = [Math.round(ib.width) + "x" + Math.round(ib.height), "ov:" + is.overflow, "ct:" + is.contain, "vis:" + is.visibility];
			if (anim === null) parts.push("anim:MISSING");
			else {
				const as = getComputedStyle(anim);
				const ab = anim.getBoundingClientRect();
				parts.push("disp:" + as.display);
				parts.push("box:" + Math.round(ab.width) + "x" + Math.round(ab.height));
				parts.push("bg:" + (String(as.backgroundImage).indexOf("blob") !== -1 ? "blob" : String(as.backgroundImage).slice(0, 8)));
				parts.push("mask:" + String(as.maskImage).slice(0, 8));
			}
			return parts.join(" ");
		}

		// The label's font size, scaled from the icon size (0.17.0).
		//
		// The host ties its icon and its row height to ONE number —
		// `--dsh-content-font-delta` — so a bigger icon and a bigger label stay
		// aligned by construction. The plugin replaces the icon size with
		// `--easy-think-size`, which left the label at its native size and the
		// row at its native 28px: a 48px icon sat in a 28px row and got clipped,
		// and the text floated beside an icon twice its height.
		//
		// The fix is to scale the text by the SAME ratio, from the same baseline
		// the host uses (14px icon, 12px text at 36px — the plugin's default):
		//
		//   ratio  = size / 36
		//   fontPx = clamp(12 * ratio, 12, 24)
		//
		// The floor is 12px, not `12 * (24/36) = 8px`: shrinking below the
		// native size would make the label harder to read than the system's own,
		// which is the opposite of what a bigger icon is for. The ceiling is
		// 24px, reached at size 72 (THINK_SIZE_MAX) — beyond that the label
		// starts competing with the timer for a row that is nowrap.
		const THINK_FONT_BASE = 12;
		const THINK_FONT_MIN = 12;
		const THINK_FONT_MAX = 24;

		function thinkFontPx(size) {
			const ratio = Number(size) / THINK_SIZE_DEF;
			if (!isFinite(ratio) || ratio <= 0) return THINK_FONT_MIN;
			return Math.max(THINK_FONT_MIN, Math.min(THINK_FONT_MAX, Math.round(THINK_FONT_BASE * ratio)));
		}

		// ── idempotent DOM writes (0.17.2) ──────────────────────
		//
		// `setAttribute` fires a MutationObserver even when the value is
		// UNCHANGED, and so does `style.setProperty`. `applyThinkIcon()` runs
		// from `paintCopyInto()`, which the observer calls on every animation
		// frame — so an unconditional write becomes a write storm.
		//
		// Measured in a live renderer during a 26-second turn: 249 writes to
		// `data-easy-think`, every one of them the same value `"off"`, about
		// 9.6 per second. Each write invalidated the host's style recalculation
		// for the whole document, which is what the user saw as a flash every
		// few seconds — and which also dragged the scroll view back to the
		// bottom, because a full re-layout moves the scroll anchor.
		//
		// These helpers compare first. A no-op write is now genuinely a no-op.
// The host ships its shimmer as content-hashed keyframes and stops them itself
// under `prefers-reduced-motion: reduce` (`._sweep_, ._highlight { animation:
// none }`). Their names cannot be written from source, so they are read back
// from the host's stylesheet and republished as variables. The rule that undoes
// the suppression lives inside the same media query and only fires while the
// user's 「始终播放状态动画」 switch is on — the host's own animation, restored,
// nothing re-implemented.
function hostAnimationShorthand(needle) {
		if (typeof document === "undefined") return "";
		if (document.styleSheets === null || document.styleSheets === undefined) return "";
		if (typeof document.styleSheets.length !== "number") return "";
		let found = "";
		// Rules hide inside `@layer` and `@supports` as well as at the top level, so
		// the walk recurses into any group. A `@media` group is entered only to be
		// SKIPPED when it is the reduce-motion query — that is where the host's
		// suppression lives, and reading it back would hand us the `none` we are
		// undoing.
		const walk = (list, suppressed) => {
			for (let j = 0; j < list.length; j += 1) {
				const rule = list[j];
				if (rule.selectorText === undefined && rule.cssRules !== undefined && rule.cssRules !== null) {
					const media = rule.media === undefined || rule.media === null ? "" : String(rule.media.mediaText || "");
					walk(rule.cssRules, suppressed || media.indexOf("reduced-motion") !== -1);
					continue;
				}
				if (suppressed) continue;
				if (rule.selectorText === undefined || rule.style === undefined) continue;
				if (rule.selectorText.indexOf(needle) === -1) continue;
				const shorthand = String(rule.style.getPropertyValue("animation") || "").trim();
				if (shorthand !== "" && shorthand !== "none") { found = shorthand; continue; }
				const name = String(rule.style.getPropertyValue("animation-name") || "").trim();
				if (name === "" || name === "none") continue;
				const duration = String(rule.style.getPropertyValue("animation-duration") || "").trim() || "1.5s";
				const timing = String(rule.style.getPropertyValue("animation-timing-function") || "").trim() || "linear";
				const count = String(rule.style.getPropertyValue("animation-iteration-count") || "").trim() || "infinite";
				found = name + " " + duration + " " + timing + " " + count;
			}
		};
		for (let i = 0; i < document.styleSheets.length; i += 1) {
			let rules = null;
			try { rules = document.styleSheets[i].cssRules; } catch (error) { continue; }
			if (rules === null || rules === undefined || typeof rules.length !== "number") continue;
			walk(rules, false);
		}
		return found;
}

		function setAttrIfChanged(el, name, value) {
			if (el.getAttribute(name) === value) return false;
			el.setAttribute(name, value);
			return true;
		}

		// Whether the host's row animation is suppressed cannot be predicted from
		// here, so it is observed instead: each watch tick checks the live row and
		// restores only what is actually off. Inline `!important` because the
		// suppression itself is `!important`; the value is the host's own shorthand,
		// read from its own stylesheet.
		const HOST_ANIM_CACHE = { sheets: null, marks: "", sweep: null, highlight: null };
		function hostStyleSignature() {
			const sheets = document.styleSheets;
			if (sheets === null || sheets === undefined || typeof sheets.length !== "number") return null;
			const cached = HOST_ANIM_CACHE;
			let changed = cached.sheets === null || cached.sheets.length !== sheets.length;
			const refs = [];
			const marks = [];
			for (let i = 0; i < sheets.length; i += 1) {
				const sheet = sheets[i];
				refs.push(sheet);
				if (cached.sheets !== null && cached.sheets[i] !== sheet) changed = true;
				let count = "x";
				try {
					const rules = sheet.cssRules;
					if (rules !== null && rules !== undefined && typeof rules.length === "number") count = rules.length;
				} catch (error) { /* cross-origin sheet */ }
				marks.push((sheet.disabled === true ? "1" : "0") + ":" + count);
			}
			const markText = marks.join(",");
			if (markText !== cached.marks) changed = true;
			cached.sheets = refs;
			cached.marks = markText;
			if (changed) { cached.sweep = null; cached.highlight = null; }
			return markText;
		}
		function hostShorthandOnce(which) {
			hostStyleSignature();
			const cached = HOST_ANIM_CACHE[which];
			if (cached !== null) return cached;
			const value = which === "sweep" ? hostAnimationShorthand("_sweep") : hostAnimationShorthand("_highlight");
			HOST_ANIM_CACHE[which] = value;
			return value;
		}
		function ensureRowMotion() {
			if (typeof document === "undefined" || document === null) return;
			if (typeof getComputedStyle !== "function") return;
			const row = document.querySelector("[data-chat-running]");
			if (row === null) return;
			// Whose preference wins is the switch's decision, and it has to work in BOTH
			// directions: the writes below are inline `!important`, so turning the switch
			// off must take them back rather than merely stop adding more.
			const motionOn = document.body !== null
				&& document.body.getAttribute("data-easy-ignore-motion") === "on";
			const restore = (el, prop, value) => {
				if (el === null) return;
				if (motionOn && value !== "") { el.style.setProperty(prop, value, "important"); return; }
				// Hand it back: an inline declaration would outlive the switch.
				if (el.style.getPropertyValue(prop) !== "") el.style.removeProperty(prop);
			};
			// The decoration layer holds the shimmer's duplicate; hidden, the mask has
			// nothing to sweep.
			const deco = row.querySelector("[class*='_decoration']");
			if (deco !== null) restore(deco, "display", getComputedStyle(deco).display === "none" ? "block" : "");
			const sweep = row.querySelector("[class*='_sweep']");
			if (sweep !== null) restore(sweep, "animation", getComputedStyle(sweep).animationName === "none" ? hostShorthandOnce("sweep") : "");
			// The highlight is the counter-animation: it slides back as the sweep slides
			// in, which is what keeps the glyphs still.
			const highlight = row.querySelector("[class*='_highlight']");
			if (highlight !== null) restore(highlight, "animation", getComputedStyle(highlight).animationName === "none" ? hostShorthandOnce("highlight") : "");
			// The whale icon is NOT gated on the switch: `runningWhaleAnimated` is an empty
			// shell whose only paint source is a mask with no background, so the still
			// variant must stay on screen whatever the preference says. Only its sway
			// (pure CSS) follows the switch.
			const whaleAnim = row.querySelector("[class*='runningWhaleAnimated']");
			const whaleStill = row.querySelector("[class*='runningWhaleStill']");
			if (whaleStill !== null && getComputedStyle(whaleStill).display === "none") {
				whaleStill.style.setProperty("display", "initial", "important");
				if (whaleAnim !== null) whaleAnim.style.setProperty("display", "none", "important");
			}
		}

		function removeAttrIfPresent(el, name) {
			if (el.getAttribute(name) === null) return false;
			el.removeAttribute(name);
			return true;
		}

		function setPropIfChanged(el, name, value) {
			if (el.style.getPropertyValue(name) === value) return false;
			el.style.setProperty(name, value);
			return true;
		}

		function removePropIfPresent(el, name) {
			if (el.style.getPropertyValue(name) === "") return false;
			el.style.removeProperty(name);
			return true;
		}

		function applyThinkIcon(steady) {
			const host = thinkHost();
			if (host === null || host === undefined) return;
			const { resolved, size } = thinkCurrent();
			const pack = resolved.pattern;
			setPropIfChanged(host, "--easy-think-size", size + "px");
			// Published on every paint, not only when a custom pattern is chosen:
			// the row's alignment must hold in native mode too, where the icon is
			// the host's own 14px whale. At size 36 this resolves to 12px, which
			// is exactly the host's own label size — so native mode is unchanged.
			setPropIfChanged(host, "--easy-think-font", thinkFontPx(size) + "px");
			const items = pack === undefined || pack.native === true ? [] : pack.items;
			const usable = items.filter((id) => thinkUrls.has(id));
			if (usable.length === 0) {
				thinkCurrentImageId = undefined;
				// Native: the property is cleared so the host's own whale paints,
				// and the gate goes OFF so the plugin injects NO rule at all.
				//
				// The gate is the fix for 0.15.0's regression. The three whale
				// rules used to apply unconditionally, and together they erased
				// the native icon: `runningWhaleStill` was hidden, and
				// `runningWhaleAnimated` got `background-image: none` (the
				// variable's fallback) which overrode the host's own
				// `background: currentColor` + `mask: url(whale.png)`. The icon
				// box was also stretched from 14px to the 36px default, so an
				// empty frame is exactly what was left on screen.
				//
				// With the gate, 「no custom pattern」 means literally zero
				// declarations, which is also what makes the regression
				// impossible to reintroduce: there is no rule to get wrong.
				removePropIfPresent(host, "--easy-think-img");
				setAttrIfChanged(host, "data-easy-think", "off");
				// The picture gate follows the URL, not the config. Without this a
				// stale `on` plus an empty variable leaves the pseudo element as an
				// empty layer over hidden host content — a blank icon where the
				// whale should be.
				setAttrIfChanged(host, "data-easy-think-img", "none");
				return;
			}
			// `steady` means "do not advance": keep the picture already shown and
			// only fill in a URL when there is none. The beat is the one place that
			// is allowed to pick a new image.
			let picked = thinkCurrentImageId;
			if (steady !== true || picked === undefined || usable.indexOf(picked) === -1) {
				picked = thinkPick(usable, steady === true ? thinkCurrentImageId : null);
			}
			thinkCurrentImageId = picked;
			const url = thinkUrls.get(picked);
			setPropIfChanged(host, "--easy-think-img", "url(" + JSON.stringify(url) + ")");
			setAttrIfChanged(host, "data-easy-think", "on");
			// A real URL exists, so the pseudo element may paint.
			removeAttrIfPresent(host, "data-easy-think-img");
			probeThinkIcon(picked, url);
			ICON_SEEN = snapshotIcon();
		}
		
		// The host's own string is `…，用时 12 秒 ···` in zh, and the separator is a
		// locale detail — so the duration is taken as EVERYTHING after the first
		// comma-like separator, whatever it is. That way the plugin never has to
		// reimplement `formatRunDuration`, and a host change to 「用时 1 分 3 秒」
		// keeps working.
		function splitRunning(text) {
			const raw = String(text === undefined || text === null ? "" : text);
			const at = raw.search(/[，,]/);
			if (at === -1) return { head: raw, tail: "" };
			return { head: raw.slice(0, at), tail: raw.slice(at) };
		}
		
		function applyThinkCopy() {
			const copies = readCopies();
			const resolved = resolveThink(readPatterns(), copies);
			const pack = resolved.copy;
			const lines = pack === undefined || pack.native === true ? [] : pack.lines;
			if (lines.length === 0) {
				// Only a genuine switch back to native clears the index. A pack
				// that is merely not ready yet must NOT: clearing it here put the
				// label through a "no custom copy" frame, which is one of the
				// ways the host's own string reappeared mid-turn.
				thinkCopyIndex = -1;
				return;
			}
			if (thinkCopyIndex === -1 || thinkCopyIndex >= lines.length) {
				// Switching packs keeps the position (decision D.8): clamp into
				// the new range rather than re-rolling, so the label changes
				// once instead of jumping to an unrelated line.
				thinkCopyIndex = thinkCopyIndex < 0 ? Math.floor(Math.random() * lines.length) : lines.length - 1;
			}
		}
		
		// Every place inside the running label that carries the visible text.
		//
		// The host renders the label through `TextShimmer`, and there are TWO
		// carriers, in two DIFFERENT forms:
		//
		//   span.V4vHZW_runningText
		//     span._content_1rdzk_11
		//       span._text_1rdzk_17            <- carrier A: a real text node
		//     span._decoration_1rdzk_25 (inert, absolute, clipped)
		//       span._sweep_1rdzk_34
		//         span._content_1rdzk_11 _highlight_1rdzk_54
		//           span._text_1rdzk_17[data-shimmer-text="…"]   <- carrier B: an ATTRIBUTE
		//
		// Carrier B is the one that caused the flicker. Inside the sweep layer
		// the host renders the text as an ATTRIBUTE and drops the text node:
		//
		//     <span data-shimmer-text="深度求索中，用时 12 秒" />
		//     ._text_1rdzk_17[data-shimmer-text]:after { content: attr(data-shimmer-text) }
		//
		// So a walk that only collects text nodes finds ONE carrier, leaves the
		// attribute alone, and the highlight layer keeps painting the host's own
		// string. That layer is `position: absolute; inset: 0` with a moving
		// `mask-image`, so the stale text is visible for the width of the sweep
		// — once every 1.5 s, forever. That is the flicker, exactly.
		//
		// Both carriers are therefore collected and written through one shape:
		//   { kind: "node", target }             read/write `nodeValue`
		//   { kind: "attr", target, attr }       read/write an attribute
		//
		// A carrier-B element has no children, so the walk does not descend into
		// it — descending would find nothing and the attribute would be missed.
		const COPY_ATTR = "data-shimmer-text";

		function readCarrier(carrier) {
			return carrier.kind === "attr"
				? String(carrier.target.getAttribute(carrier.attr) || "")
				: String(carrier.target.nodeValue === null ? "" : carrier.target.nodeValue);
		}

		function writeCarrier(carrier, value) {
			if (carrier.kind === "attr") carrier.target.setAttribute(carrier.attr, value);
			else carrier.target.nodeValue = value;
		}

		// Splits the host's single text node into "copy" and "timer" halves so
		// only the copy can be shortened (decision A.4).
		//
		// The host renders ONE node — `深度求索中，用时 12 秒 ···` — and a plain
		// `text-overflow: ellipsis` on it eats the clock along with the copy: the
		// longer the copy, the more of 「用时 N 秒」 disappears. That is not
		// acceptable, so the halves become two elements:
		//
		//   <span class="…runningText">
		//     <span data-easy-copy-part>自定义文案</span>      flex: 0 1 auto, shrinks
		//     <span data-easy-tail-part>，用时 12 秒 ···</span> flex: 0 0 auto, never shrinks
		//   </span>
		//
		// Idempotent: a node already split is returned as-is, so the caller can
		// run this on every tick.
		//
		// Returns { copy, tail } — the two elements, or null when the host node
		// cannot be split (no parent, or a carrier we did not create).
		// The marker that says "this container is already split".
		//
		// It lives on the PARENT, and that is the whole bug this fixes: the old
		// guard checked `node.__easySplit` on the text node, while the marker was
		// written to `parent.__easySplit`. Those never meet, so every paint split
		// the halves' own text nodes again — and each of those new spans was
		// itself splittable on the next paint.
		//
		// Measured: 2 → 5 → 11 → 20 → 32 → 47 → 65 nodes over six paints, with the
		// nesting one level deeper each time. `paintThinkCopy()` runs every 500 ms
		// AND from a MutationObserver that our own writes trigger, so the growth
		// fed itself. That is the client freeze.
		const SPLIT_MARK = "easySplit";
		// Recorded so a snapshot can say WHY a split did not happen.
		let SPLIT_WHY = "(never-called)";
		const SPLIT_TALLY = { walkDrop: 0, paintDrop: 0, didSplit: 0, already: 0 };
		const ISLIVE_LOG = [];
		// Is this element still reachable from the document?
		//
		// `parentNode !== null` is NOT enough: React replaces the wrapper the split
		// lives in, so our halves keep a parent that is itself detached. The walk
		// must reach `document.body` (or the element must report `isConnected`).
		function isLive(el) {
			if (el === null || el === undefined) return false;
			const verdict = el.isConnected === true ? true
				: (el.isConnected === false ? false : (el.parentNode !== null && el.parentNode !== undefined));
			ISLIVE_LOG.push((el.isConnected === undefined ? "?" : (el.isConnected ? "1" : "0")) + ":" + verdict);
			if (ISLIVE_LOG.length > 40) ISLIVE_LOG.shift();
			return verdict;
		}let WATCH_STARTS = 0;
		let BEAT_ADVANCES = 0;
		// Counters so a snapshot can tell "never called" from "called, found nothing".
		const PAINT_STATS = { calls: 0, noRow: 0, noRoot: 0, withRoot: 0, paints: 0, emptyCarriers: 0, withCarriers: 0, sawSplit: 0, sawNode: 0, sawAttr: 0, rewrites: 0, lastCopy: "", staleSplits: 0 };
		// A bounded ring of live observations. Single snapshots always land after
		// the row is gone; this keeps the last few hundred paints that DID see it.
		const PAINT_LOG = [];
		// Module scope: `paintAndReveal()` reads it, and that function lives
		// OUTSIDE `startThinkWatch`. Declaring it inside made every call throw
		// ReferenceError, which silently broke the reveal path entirely.
		let diagRowArmed = true;
		let THINK_WAKE = null;
		let THINK_STATUS = () => ({ timer: false, observing: false });

		function __ensureSplit(carrier) {
			if (carrier.kind !== "node") { SPLIT_WHY = "kind:" + carrier.kind; return null; }
			const node = carrier.target;
			const owner = node.__easySplitAt !== undefined ? node.__easySplitAt : node.parentNode;
			if (owner === null || owner === undefined) { SPLIT_WHY = "no-owner"; return null; }
			if (owner[SPLIT_MARK] !== undefined) {
				const prev = owner[SPLIT_MARK];
				// React replaces the label's children when its string changes, which
				// DETACHES our halves. The mark survives on the container, so a
				// naive "already split" keeps writing into dead elements forever:
				// the copy freezes at its first value and the native text wins.
				// Measured: exactly one second after the first paint, which is the
				// host's clock interval.
				const attached = isLive(prev.copy);
				if (attached) { SPLIT_WHY = "already"; SPLIT_TALLY.already += 1; return prev; }
				delete owner[SPLIT_MARK];
				SPLIT_WHY = "resplit";
			}
			const parent = owner;
			const doc = node.ownerDocument;
			if (doc === null || doc === undefined) { SPLIT_WHY = "no-doc"; return null; }
			SPLIT_WHY = "did-split"; SPLIT_TALLY.didSplit += 1;

			// **The host's node stays in the document.**
			//
			// React holds a reference to this text node and writes the new label
			// into it every second. Removing it — which is what 0.15.6 did — left
			// React updating a detached node, so the clock froze on the value it
			// had at split time. Measured: after a split, a host write of
			// 「用时 13 秒」 never reached the screen.
			//
			// So it is moved into a hidden wrapper instead: still in the document,
			// still receiving React's writes, just not painted. The halves below
			// are read FROM it on every paint.
			const src = doc.createElement("span");
			src.setAttribute("data-easy-host-src", "");
			// `insertBefore` then `appendChild` MOVES the node into the wrapper —
			// real DOM detaches it from its old parent, so React's reference stays
			// valid and its writes stay in the document.
			parent.insertBefore(src, node);
			src.appendChild(node);

			const copy = doc.createElement("span");
			copy.setAttribute("data-easy-copy-part", "");
			const tail = doc.createElement("span");
			tail.setAttribute("data-easy-tail-part", "");

			// Seed from the host's current string; the next paint takes over.
			const split = splitRunning(String(node.nodeValue === null ? "" : node.nodeValue));
			copy.textContent = split.head;
			tail.textContent = split.tail;
			copy.__easyThinkOriginal = split.head;
			// Document order reads copy → tail → hidden source.
			parent.insertBefore(copy, src);
			parent.insertBefore(tail, src);

			parent[SPLIT_MARK] = { copy, tail, src };
			// Remember where the split landed, so a repeated call with the same
			// carrier still finds the marker even though the node has since moved
			// into the wrapper.
			node.__easySplitAt = parent;
			return parent[SPLIT_MARK];
		}

		function thinkTextCarriers(docArg) {
			const scope = docArg === undefined ? document : docArg;
			// With no explicit scope the memo above is authoritative; a stub passed
			// in by the suite keeps its own lookup so the round trip stays hermetic.
			const row = docArg === undefined ? frameRow() : scope.querySelector("[data-chat-running]");
			if (row === null) return [];
			const root = row.querySelector("[class*='runningText']");
			if (root === null) return [];
			const out = [];
			const walk = (node) => {
				// The container we split is checked BEFORE its children, not after:
				// the marker lives on the container, and every one of its children
				// is one of ours (and therefore skipped), so walking them first
				// yields an EMPTY carrier list and the copy freezes at its first
				// value.
				if (node[SPLIT_MARK] !== undefined) {
					const parts = node[SPLIT_MARK];
					// A mark whose halves were detached by a host re-render must not
					// be reported as a usable carrier. Doing that was the bug: the
					// paint then wrote into dead elements (measured 727 times,
					// `rewrites: 0`), so nothing ever reached the screen and the
					// native string stayed. Dropping the stale mark here makes the
					// walk fall through and our real text node gets split again.
					const alive = isLive(parts.copy);
					if (alive) {
						out.push({ kind: "split", parts: parts });
						return;
					}
					delete node[SPLIT_MARK];
					SPLIT_WHY = "walk-resplit";
					SPLIT_TALLY.walkDrop += 1;
					PAINT_STATS.staleSplits += 1;
				}
				for (const child of node.childNodes) {
					if (child.nodeType === 3) {
						if (String(child.nodeValue).trim() !== "") {
							out.push({ kind: "node", target: child });
						}
						continue;
					}
					if (child.nodeType !== 1) continue;
					// Carrier B: the text lives in the attribute, not the subtree.
					if (typeof child.getAttribute === "function"
						&& child.getAttribute(COPY_ATTR) !== null) {
						out.push({ kind: "attr", target: child, attr: COPY_ATTR });
						continue;
					}
					// An element we already split. Its two halves are the carrier;
					// descending into them would hand their inner text node back as
					// a plain "node" and `__ensureSplit` would split it again, one
					// level deeper every tick. Measured before the fix:
					// 2 → 5 → 11 → 20 → 32 → 47 → 65 nodes over six paints.
					if (child[SPLIT_MARK] !== undefined) {
						out.push({ kind: "split", parts: child[SPLIT_MARK] });
						continue;
					}
					// A stray half (its container was replaced from under us): it is
					// ours, so leave it alone rather than treating it as host text.
					if (typeof child.getAttribute === "function"
						&& (child.getAttribute("data-easy-copy-part") !== null
							|| child.getAttribute("data-easy-tail-part") !== null
							|| child.getAttribute("data-easy-host-src") !== null)) {
						continue;
					}
					walk(child);
				}
			};
			walk(root);
			return out;
		}

		// The paint itself, with every input passed in.
		// ── one row lookup per paint (0.24.2) ──
		//
		// `[data-chat-running]` was queried four to six times per frame: once in
		// `syncCopyReady()`, once in `paintAndReveal()`, again in `markCopyReady()`
		// and twice inside `paintCopyInto()`. Each one is a whole-document scan with
		// an attribute selector, and during a stream the observer asks for a paint
		// on every frame.
		//
		// The pair is memoised for the duration of one paint instead. The memo
		// validates itself rather than trusting a caller to clear it:
		//
		//   · a detached node (`isConnected === false`) is dropped,
		//   · a node that lost `data-chat-running` is dropped — which is exactly
		//     what the host does when a turn ends,
		//   · a cached label must still be inside the current row.
		//
		// So a finished row, a replaced row and a session switch all re-query on
		// the next paint, and the memo can never pin a dead node.
		const FRAME_BOX = { row: null, root: null };
		
		function frameRow() {
			const cached = FRAME_BOX.row;
			const alive = cached !== null && cached !== undefined
				&& cached.isConnected !== false
				&& typeof cached.getAttribute === "function"
				&& cached.getAttribute("data-chat-running") !== null;
			if (alive) return cached;
			FRAME_BOX.row = document.querySelector("[data-chat-running]");
			FRAME_BOX.root = null;
			return FRAME_BOX.row;
		}
		
		function frameRoot() {
			const row = frameRow();
			if (row === null || row === undefined) return null;
			const cached = FRAME_BOX.root;
			const inside = cached !== null && cached !== undefined && cached.isConnected !== false
				&& (typeof row.contains !== "function" || row.contains(cached) === true);
			if (inside) return cached;
			FRAME_BOX.root = row.querySelector("[class*='runningText']");
			return FRAME_BOX.root;
		}
		
		function frameText(root) {
			if (root === null || root === undefined) return "";
			const text = root.textContent;
			return text === null || text === undefined ? "" : String(text);
		}
		//
		// Separated from `paintThinkCopy()` so the suite can drive the round trip
		// — paint a custom line, move the timer, switch back to native — without
		// a DOM. The grep version of this assertion passed while the branch was
		// unreachable, which is exactly the failure mode that produced the bug.
		//
		// Returns true when it changed anything.
		function paintCopyInto(docArg, lines, index) {
			const scope = docArg === undefined ? document : docArg;
			const row = scope.querySelector("[data-chat-running]");
			PAINT_STATS.paints += 1;
			if (row === null) { PAINT_STATS.emptyCarriers += 1; return false; }
			const custom = Array.isArray(lines) && lines.length > 0 && index >= 0;
			if (Array.isArray(lines) && lines.length > 0 && index < 0) { PAINT_STATS.emptyCarriers += 1; return false; }
			PAINT_STATS.withCarriers += 1;
			// The copy is applied here, and this is the only place that provably runs
			// while the row exists. Apply the icon from the same spot.
			applyThinkIcon(true);
			ICON_SEEN = snapshotIcon();
			const wanted = custom ? lines[Math.min(index, lines.length - 1)] : "";
			const host = thinkHost();
			if (host === null || host === undefined) return false;

			let changed = false;

			// The clock. Hiding the host subtree hides the timer with it, so the
			// timer is re-published as text for `::after`. It is read from the
			// host's own output — everything after the first comma-ish separator —
			// so the plugin never reimplements `formatRunDuration` and a host
			// change to 「用时 1 分 3 秒」 keeps working.
			const root = docArg === undefined ? frameRoot() : row.querySelector("[class*='runningText']");
			const liveText = frameText(root);
			const split = splitRunning(liveText);
			const clockNext = split.tail === "" ? "" : JSON.stringify(split.tail);
			// All three writes below are idempotent (0.17.2): `paintCopyInto()`
			// runs on every animation frame, and a `style.setProperty` with an
			// unchanged value still invalidates the element's style. They used to
			// compare by hand; the shared helper does the same comparison and
			// reports whether it actually wrote, so `changed` stays accurate.
			if (custom && clockNext !== "") {
				if (setPropIfChanged(host, "--easy-clock", clockNext)) changed = true;
			} else if (!custom) {
				if (removePropIfPresent(host, "--easy-clock")) changed = true;
			}

			const next = custom ? JSON.stringify(wanted) : "";
			if (setPropIfChanged(host, "--easy-copy", next)) {
				PAINT_STATS.rewrites += 1;
				PAINT_STATS.lastCopy = custom ? wanted : "";
				changed = true;
			}
			return changed;
		}

		// Rewrites the label while keeping the host's live timer.
		//
		// There is no `thinkWriting` flag any more. A boolean "we are writing"
		// window swallowed the HOST's own updates too: the timer ticks once a
		// second, and a tick that landed inside the window was never repainted
		// until the next one — a visible stall. Idempotence comes from comparing
		// values instead: writing the same value changes nothing, so the
		// observer's echo produces no further mutation and the loop terminates
		// on its own.
		function paintThinkCopy() {
			const copies = readCopies();
			const resolved = resolveThink(readPatterns(), copies);
			const pack = resolved.copy;
			const lines = pack === undefined || pack.native === true ? [] : pack.lines;
			// Self-heal the index HERE, not only in `applyThinkCopy()`.
			//
			// The watch loop calls this every 500 ms and never calls
			// `applyThinkCopy()`, so once `thinkCopyIndex` became -1 there was
			// nothing left that could restore it: every tick painted the native
			// string back and it stayed native for the rest of the turn. That is
			// the 「先对 1–2 秒，然后变回原生」 report.
			if (lines.length > 0 && (thinkCopyIndex < 0 || thinkCopyIndex >= lines.length)) {
				thinkCopyIndex = thinkCopyIndex < 0 ? 0 : lines.length - 1;
			}
			paintCopyInto(undefined, lines, thinkCopyIndex);
		}

		// The first-frame gate.
		//
		// A MutationObserver callback runs in a MICROTASK, so it is always later
		// than the host's own render of a new running row. No amount of "react
		// faster" closes that gap — the only way to stop the native string from
		// being seen is to keep it invisible until it has been rewritten.
		//
		//   body[data-easy-think-copy="on"]      custom copy is configured
		//   …[data-easy-copy-ready]              this row has been rewritten
		//
		// The gate hides the label; `markCopyReady()` reveals it. When the host
		// rebuilds the row, the marker is gone with it, so the new row starts
		// hidden again and appears already-correct.
		//
		// A one-frame blank is the cost, and it is bounded by a timer: if the
		// marker never arrives (a carrier we could not reach, a host change),
		// the row must still be readable rather than permanently invisible.
		const COPY_READY = "data-easy-copy-ready";
		const COPY_GATE = "data-easy-think-copy";
		let copyReadyTimer = 0;

		function markCopyReady(on) {
			const root = frameRoot();
			if (root === null) return;
			// Idempotent (0.17.2): `paintAndReveal()` calls this on every frame
			// while a row exists, and an unconditional `setAttribute` fires a
			// mutation record even when the value is unchanged — the same write
			// storm `applyThinkIcon()` had.
			if (on) setAttrIfChanged(root, COPY_READY, "");
			else removeAttrIfPresent(root, COPY_READY);
		}

		// Is the marker still describing a tree we painted?
		//
		// The host can rebuild the label between two paints, leaving a PLAIN text
		// node and no split. The marker survives that rebuild (it is an attribute
		// on an ancestor that React reuses), so the gate stays open and the raw
		// native string paints — the one-frame flicker. Dropping the marker when
		// our split is gone closes the gate until the next paint restores it.
		function syncCopyReady() {
			const root = frameRoot();
			if (root === null) return;
			if (root.getAttribute(COPY_READY) === null) return;
			const carriers = thinkTextCarriers();
			const painted = carriers.some((c) => c.kind === "split");
			if (!painted) removeAttrIfPresent(root, COPY_READY);
		}

		function setCopyGate(on) {
			const body = document.body;
			if (body === null || body === undefined) return;
			// Idempotent (0.17.2): `applyThink()` can run repeatedly on the same
			// value, and a redundant attribute write costs a style recalc.
			if (on) setAttrIfChanged(body, COPY_GATE, "on");
			else removeAttrIfPresent(body, COPY_GATE);
			if (!on) markCopyReady(false);
		}

		// Repaint, then open the gate for the row we just painted.
		function paintAndReveal() {
			PAINT_STATS.calls += 1;
			paintThinkCopy();
			ensureRowMotion();
			const row = frameRow();
			if (row === null) { PAINT_STATS.noRow += 1; }
			const root = row === null ? null : frameRoot();
			if (root === null) { PAINT_STATS.noRoot += 1; return; }
			PAINT_STATS.withRoot += 1;
			// Capture HERE, unconditionally.
			//
			// Every earlier attempt sampled from a timer, and the running row only
			// lives a few seconds — so 26 snapshots in a row all read
			// `row: MISSING` and none ever recorded a live tree. This function is
			// by definition running while the row exists, which is the only place
			// the observation can be taken reliably.
			if (diagRowArmed !== false) {
				diagRowArmed = false;
				writeThinkDiag("row");
			}
			// Only reveal when there is something to reveal. With no custom copy
			// the gate is off and the label is visible by default.
			if (document.body !== null && document.body.getAttribute(COPY_GATE) !== "on") return;
			if (thinkTextCarriers().length === 0) return;
			markCopyReady(true);
			if (copyReadyTimer !== 0) clearTimeout(copyReadyTimer);
			copyReadyTimer = 0;
		}

		function applyThink() {
			applyThinkIcon();
			applyThinkCopy();
			// The gate follows the CONFIG, not the row: with a custom pack chosen
			// every future row must start hidden, and with none chosen nothing
			// should ever be hidden.
			const resolved = resolveThink(readPatterns(), readCopies());
			const pack = resolved.copy;
			const active = pack !== undefined && pack.native !== true && pack.lines.length > 0;
			setCopyGate(active);
			if (active) paintAndReveal();
			writeThinkDiag("applyThink");
			if (THINK_WAKE !== null) THINK_WAKE();
		}

		// ── self-diagnosis ────────────────────────────
		//
		// Two reports («图案不出现», «文案一秒后变回原生») survived three rounds of
		// static reasoning. The renderer has no DevTools port here and the plugin
		// logged nothing, so every hypothesis had to be guessed. This writes the
		// ACTUAL state once per paint, to two places at once: `localStorage` so it
		// can be read from disk, and the console so the user can read it too.
		//
		// It is a snapshot, not a stream: `applyThink()` runs rarely, and a
		// per-tick writer would both churn storage and hide the first bad frame.
		const THINK_DIAG_KEY = "easy-think-diag";

		function thinkDiag() {
			const out = { at: new Date().toISOString(), version: HOST_VERSION.value || "unknown" };
			try {
				const body = document.body;
				out.gateIcon = body === null ? "(no body)" : String(body.getAttribute("data-easy-think"));
				out.gateCopy = body === null ? "(no body)" : String(body.getAttribute("data-easy-think-copy"));
				const patterns = readPatterns();
				const copies = readCopies();
				const resolved = resolveThink(patterns, copies);
				const pat = resolved.pattern;
				out.patternActive = patterns.activeId;
				out.copyActive = copies.activeId;
				out.patternPack = pat === undefined ? "(none)" : pat.id;
				out.patternNative = pat === undefined ? null : pat.native === true;
				out.patternItems = pat === undefined || !Array.isArray(pat.items) ? -1 : pat.items.length;
				out.copyPack = resolved.copy === undefined ? "(none)" : resolved.copy.id;
				out.copyLines = resolved.copy === undefined || !Array.isArray(resolved.copy.lines) ? -1 : resolved.copy.lines.length;
				out.copyIndex = thinkCopyIndex;
				out.urlsSize = thinkUrls.size;
				out.urlsRev = thinkUrlsRev;
				out.urlsPainted = thinkUrlsPainted;
				out.deadIcons = thinkDeadIcons.size;
				out.dbPromise = thinkDbPromise === null ? "not-opened" : "opened";
				out.imgVar = (body === null ? "" : body.style.getPropertyValue("--easy-think-img")) || "(unset)";
				out.sizeVar = (body === null ? "" : body.style.getPropertyValue("--easy-think-size")) || "(unset)";
				const row = document.querySelector("[data-chat-running]");
				out.row = row === null ? "MISSING" : "found";
				const root = row === null ? null : row.querySelector("[class*='runningText']");
				out.root = root === null ? "MISSING" : "found";
				// Where the split actually landed. `rootSplit` on the root alone
				// misses the real case: the splitter runs on whichever container
				// holds the host text node, which is often a CHILD of
				// `runningText`, not `runningText` itself.
				out.rootSplit = root !== null && root[SPLIT_MARK] !== undefined;
				// Counted through the split record, not a CSS query: `querySelector`
				// with an attribute selector depends on the document's own CSS engine,
				// and a detached-looking node answers null even when it is present.
				// The split record is the authoritative answer.
				out.hostSrc = root === null ? "n/a" : String(
					(root[SPLIT_MARK] !== undefined && root[SPLIT_MARK].src !== undefined)
					|| Array.prototype.slice.call(root.childNodes || []).some((k) => k[SPLIT_MARK] !== undefined && k[SPLIT_MARK].src !== undefined)
					|| (typeof root.querySelector === "function" && root.querySelector("[data-easy-host-src]") !== null)
				);
				out.childSplit = "n/a";
				if (root !== null) {
					const kids = root.childNodes || [];
					for (let i = 0; i < kids.length; i += 1) {
						const k = kids[i];
						if (k.nodeType === 1 && k[SPLIT_MARK] !== undefined) { out.childSplit = "child#" + i; break; }
					}
				}
				const icon = row === null ? null : row.querySelector("[class*='runningIcon']");
				out.icon = icon === null ? "MISSING" : "found";
				out.iconSeen = ICON_SEEN;
				// The computed-style and box samples used to live here: two
				// `getComputedStyle()` calls and two `getBoundingClientRect()` reads.
				// Both force a style flush and a layout, and `thinkDiag()` is taken from
				// the same path that paints the streaming label — so each snapshot
				// stalled the very frame it was measuring. What they told us (is the
				// icon node painted, does it have a box) is answered without them:
				// `out.icon`, `out.iconSeen` and the split record below report the
				// node and the mark, and the CSS they measured is in this file.
				// The exact shape of the label. Every copy bug so far came from
				// guessing this structure; `rootSplit: false` said the split never
				// ran, but not WHY. This records the tree itself — tag, class,
				// attributes, and whether a text node is present — so the next
				// snapshot answers it directly instead of by inference.
				out.labelTree = root === null ? "(no root)" : describeTree(root, 0, 5);
				out.carriers = thinkTextCarriers({ querySelector: (s) => (s === "[data-chat-running]" ? row : null) })
					.map((c) => c.kind + (c.attr === undefined ? "" : ":" + c.attr));
				out.splitWhy = SPLIT_WHY;
				out.paintCalls = PAINT_STATS.calls;
				out.paintNoRow = PAINT_STATS.noRow;
				out.paintNoRoot = PAINT_STATS.noRoot;
				out.paintWithRoot = PAINT_STATS.withRoot;
				out.paints = PAINT_STATS.paints;
				out.emptyCarriers = PAINT_STATS.emptyCarriers;
				out.withCarriers = PAINT_STATS.withCarriers;
				out.sawSplit = PAINT_STATS.sawSplit;
				out.sawNode = PAINT_STATS.sawNode;
				out.sawAttr = PAINT_STATS.sawAttr;
				out.logLen = PAINT_LOG.length;
				out.logTail = PAINT_LOG.slice(-12).map((e) => e.t + "|" + e.kinds + "|i" + e.idx + "|" + (e.custom ? "C" : "N"));
				out.watchStarts = WATCH_STARTS;
				out.beatAdvances = BEAT_ADVANCES;
				out.rewrites = PAINT_STATS.rewrites;
				out.staleSplits = PAINT_STATS.staleSplits;
				out.tally = JSON.stringify(SPLIT_TALLY);
				out.isLiveLog = ISLIVE_LOG.join(" ");
				out.lastCopy = PAINT_STATS.lastCopy;
			} catch (error) {
				out.error = String(error && error.message ? error.message : error);
			}
			return out;
		}

		// A compact, bounded rendering of a DOM subtree.
		//
		// Attributes are filtered to the ones that matter (the host's shimmer
		// marker, our own data-easy-*), and long class lists are trimmed, so the
		// snapshot stays readable inside one localStorage value.
		function describeTree(node, depth, maxDepth) {
			if (node === null || node === undefined) return "null";
			if (node.nodeType === 3) {
				const t = String(node.nodeValue === null ? "" : node.nodeValue);
				return "#text(" + t.length + ")\"" + t.slice(0, 24) + "\"";
			}
			if (node.nodeType !== 1) return "#" + node.nodeType;
			const tag = String(node.tagName || "?").toLowerCase();
			const cls = String(node.className || "")
				.split(/\s+/)
				.filter((x) => x !== "")
				.slice(0, 2)
				.join(".");
			const attrs = [];
			for (const name of ["data-shimmer-text", "data-easy-copy-part", "data-easy-tail-part",
				"data-easy-host-src", "data-easy-copy-ready"]) {
				if (typeof node.getAttribute === "function" && node.getAttribute(name) !== null) attrs.push(name + "=");
			}
			const head = tag + (cls === "" ? "" : "." + cls) + (attrs.length === 0 ? "" : "[" + attrs.join(",") + "]");
			if (depth >= maxDepth) return head + "…";
			const kids = [];
			const list = node.childNodes || [];
			for (let i = 0; i < list.length && i < 8; i += 1) kids.push(describeTree(list[i], depth + 1, maxDepth));
			if (list.length > 8) kids.push("+" + (list.length - 8) + " more");
			return kids.length === 0 ? head : head + "(" + kids.join(" ") + ")";
		}

		let diagWritten = 0;
		function writeThinkDiag(source) {
			// Bounded: a loop that repaints must not turn into a write storm.
			if (diagWritten >= 5000) return;
			// A snapshot with no running row says nothing about a turn. Letting
			// those consume the budget meant the only samples on disk came from
			// startup, and every diagnosis was made on the wrong moment.
			if (document.querySelector("[data-chat-running]") === null) return;
			diagWritten += 1;
			const snap = thinkDiag();
			snap.src = String(source === undefined ? "unknown" : source);
			try { localStorage.setItem(THINK_DIAG_KEY, JSON.stringify(snap)); } catch (error) { /* quota */ }
			// The host answer can land after the first paint. Upgrade an already
			// written report once it arrives so the stored version is not left at
			// "unknown" just because of request order.
			if (HOST_VERSION.value === "") {
				loadHostVersion().then((version) => {
					if (version === "") return;
					try {
						const current = JSON.parse(localStorage.getItem(THINK_DIAG_KEY) || "null");
						if (current !== null && typeof current === "object") {
							current.version = version;
							localStorage.setItem(THINK_DIAG_KEY, JSON.stringify(current));
						}
					} catch (error) { /* storage unavailable */ }
				});
			}
			try {
				console.error("dsh-easy-style diag: " + JSON.stringify(snap));
			} catch (error) { /* no console */ }
		}
		
		// ── the observers and timers ──
		//
		// One beat for both halves (decision C.6).
		//
		// The two used to keep independent deadlines, which was correct while the
		// interval was per-pack and could differ. Now that it is a single
		// constant, independent deadlines only make the halves drift: the icon
		// changing on its own beat while the copy sits still reads as broken
		// rather than as two features.
		//
		// One `beatAt` drives both. When it comes due, the icon advances first
		// and the copy second, in the same tick — one visible change, not two.
		function startThinkWatch() {
			WATCH_STARTS += 1;
			const stops = [];
			const tick = () => {
				// A hidden window has nothing to show. Skipping the tick costs one
				// property read and removes a permanent 1 Hz wake-up (plus its
				// repaint) on every machine that leaves Harness in the background.
				if (typeof document !== "undefined" && document !== null && document.hidden === true) return;
				const { resolved } = thinkCurrent();
				const patternPack = resolved.pattern;
				const copyPack = resolved.copy;
				const patternItems = patternPack === undefined || patternPack.native === true
					? [] : patternPack.items.filter((id) => thinkUrls.has(id));
				const copyLines = copyPack === undefined || copyPack.native === true ? [] : copyPack.lines;
				// A ONE-image pack is a valid configuration, not "no icon".
				// `> 1` meant a single image never entered the rotation branch, so
				// the only write of `--easy-think-img` was the one inside
				// `applyThink()` — and if that ran before `loadThinkImages()`
				// finished, `usable` was empty, the gate went to native, and
				// nothing ever retried. That is why a 1-image pack showed nothing
				// while an 18-image pack worked.
				const canIcon = patternItems.length > 0;
				// Rotation still needs somewhere to rotate TO.
				const rotateIcon = patternItems.length > 1;
				const canCopy = copyLines.length > 1;

				if ((canIcon || canCopy) && Date.now() - beatAt >= THINK_INTERVAL * 1000) {
					beatAt = Date.now();
					BEAT_ADVANCES += 1;
					if (rotateIcon) {
						// One advance per beat. `thinkPick` avoids the current id, and the
						// choice is recorded so the steady repaint keeps it instead of
						// rolling again.
						const next = thinkPick(patternItems, thinkCurrentImageId);
						thinkCurrentImageId = next;
						const host = thinkHost();
						if (host !== null && host !== undefined) {
							host.style.setProperty("--easy-think-img", "url(" + JSON.stringify(thinkUrls.get(next)) + ")");
						}
					}
					if (canCopy) {
						const previous = thinkCopyIndex;
						thinkCopyIndex = copyLines.indexOf(thinkPick(copyLines, copyLines[previous]));
						if (thinkCopyIndex === -1) thinkCopyIndex = 0;
					}
				}
				// Decision B.5: the icon is repainted when `thinkUrls` CHANGES, not
				// on every tick. `applyThinkIcon()` is idempotent but it is not
				// free — it reads three records and may rewrite a CSS variable —
				// and a 500ms loop doing that forever for a static one-image pack
				// is waste.
				//
				// The revision counter closes the race that made a 1-image pack
				// invisible: `loadThinkImages()` is async, so the first
				// `applyThink()` can run with an empty map. Bumping the revision
				// when the map fills in gives the next tick a reason to repaint,
				// which the old code never had.
				if (thinkUrlsRev !== thinkUrlsPainted) {
					thinkUrlsPainted = thinkUrlsRev;
					applyThinkIcon();
				}
				// Decision A.2: heal the copy index inside the tick too. It is
				// idempotent — it only writes when the index is unusable — and it
				// is what keeps a pack switch or a line-count change consistent
				// without waiting for a settings edit.
				applyThinkCopy();
				paintThinkCopy();
				ensureRowMotion();
				// Snapshots must be taken WHILE the row exists. Sampling on a fixed
				// counter missed every turn: the row appears for a few seconds and
				// is gone long before the 4th tick, so every snapshot so far read
				// `row: MISSING`. Trigger on the row's presence instead — capture
				// the first few seconds of every turn, once.
				const hasRow = frameRow() !== null;
			if (hasRow && diagRowArmed !== false) {
				// The row just appeared. The icon was applied when there was no row,
				// so re-apply it now that there is one.
				applyThinkIcon();
				ICON_SEEN = snapshotIcon();
			}
				if (hasRow && diagRowArmed !== false) {
					diagRowArmed = false;
					writeThinkDiag("row");
				}
				if (!hasRow) diagRowArmed = true;
			};
			let beatAt = Date.now();
			let timer = 0;
			let queued = 0;
			let queuedIsTimeout = false;
			let observer = null;
			let observingRow = null;
			let active = true;

			const copyConfigured = () => {
				const copy = resolveThink(readPatterns(), readCopies()).copy;
				return copy !== undefined && copy.native !== true && Array.isArray(copy.lines) && copy.lines.length > 0;
			};
			const splitPresence = (root) => {
				if (root === null || root === undefined) return 0;
				if (root[SPLIT_MARK] !== undefined) return 2;
				const kids = root.childNodes || [];
				const limit = kids.length < 12 ? kids.length : 12;
				for (let i = 0; i < limit; i += 1) {
					const kid = kids[i];
					if (kid !== null && kid !== undefined && kid.nodeType === 1 && kid[SPLIT_MARK] !== undefined) return 1;
				}
				return 0;
			};
			const FLUSH_SEEN = { row: null, root: null, text: null, index: -1, rev: -1, urls: -1, gate: null, ready: null, split: -1 };
			const unchangedSincePaint = (row, root) => {
				const body = document.body;
				const gate = body === null || body === undefined ? null : body.getAttribute(COPY_GATE);
				const ready = root === null || root === undefined ? null : root.getAttribute(COPY_READY);
				const text = frameText(root);
				const split = splitPresence(root);
				const same = FLUSH_SEEN.row === row
					&& FLUSH_SEEN.root === root
					&& FLUSH_SEEN.text === text
					&& FLUSH_SEEN.index === thinkCopyIndex
					&& FLUSH_SEEN.rev === READ_CACHE.rev
					&& FLUSH_SEEN.urls === thinkUrlsRev
					&& FLUSH_SEEN.gate === gate
					&& FLUSH_SEEN.ready === ready
					&& FLUSH_SEEN.split === split;
				if (same) return true;
				FLUSH_SEEN.row = row;
				FLUSH_SEEN.root = root;
				FLUSH_SEEN.text = text;
				FLUSH_SEEN.index = thinkCopyIndex;
				FLUSH_SEEN.rev = READ_CACHE.rev;
				FLUSH_SEEN.urls = thinkUrlsRev;
				FLUSH_SEEN.gate = gate;
				FLUSH_SEEN.ready = ready;
				FLUSH_SEEN.split = split;
				return false;
			};
			const OWN_ATTRS = ["data-easy-copy-part", "data-easy-tail-part"];
			const isOwnEcho = (record) => {
				const node = record.target;
				if (node === null || node === undefined) return false;
				const el = node.nodeType === 1 ? node : node.parentNode;
				if (el === null || el === undefined || typeof el.getAttribute !== "function") return false;
				if (record.type === "childList") {
					const added = Array.from(record.addedNodes || []);
					const removed = Array.from(record.removedNodes || []);
					const all = added.concat(removed);
					if (all.length === 0) return false;
					return all.every((n) => n.nodeType === 1
						&& OWN_ATTRS.some((a) => n.getAttribute(a) !== null));
				}
				return OWN_ATTRS.some((a) => el.getAttribute(a) !== null);
			};
			const flush = () => {
				queued = 0;
				const row = frameRow();
				if (observer !== null && row !== null && row !== observingRow) bindRowObserver(row);
				if (diagRowArmed === false && unchangedSincePaint(row, frameRoot())) return;
				syncCopyReady();
				paintAndReveal();
			};
			const cancelQueued = () => {
				if (queued === 0) return;
				if (queuedIsTimeout) clearTimeout(queued);
				else if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(queued);
				queued = 0;
			};
			if (typeof MutationObserver === "function") {
				observer = new MutationObserver((records) => {
					if (!active || (records.length > 0 && records.every(isOwnEcho))) return;
					if (queued !== 0) return;
					if (typeof requestAnimationFrame === "function") {
						queuedIsTimeout = false;
						queued = requestAnimationFrame(flush);
					} else {
						queuedIsTimeout = true;
						queued = setTimeout(flush, 0);
					}
				});
			}
			function disconnectObserver() {
				if (observer === null) return;
				observer.disconnect();
				observingRow = null;
			}
			function bindRowObserver(row) {
				if (observer === null || row === null) return;
				observer.disconnect();
				observingRow = row;
				observer.observe(row, {
					subtree: true,
					characterData: true,
					childList: true,
					attributes: true,
					attributeFilter: [COPY_ATTR]
				});
				const parent = row.parentNode;
				if (parent !== null && parent !== undefined && typeof parent.nodeType === "number") {
					observer.observe(parent, { childList: true });
				}
			}
			function disarmClock() {
				if (timer !== 0) clearInterval(timer);
				timer = 0;
			}
			function armClock() {
				if (timer !== 0 || !active || document.hidden === true) return;
				timer = setInterval(tick, 1000);
			}
			function syncThinkActivity() {
				if (!active) { disarmClock(); disconnectObserver(); return; }
				const row = frameRow();
				if (row !== null && document.hidden !== true) {
					armClock();
					tick();
					if (copyConfigured()) {
						if (observer !== null && row !== observingRow) bindRowObserver(row);
					} else disconnectObserver();
				} else {
					disarmClock();
					disconnectObserver();
				}
			}
			const wakeThink = () => { if (active) syncThinkActivity(); };
			const status = () => ({ timer: timer !== 0, observing: observingRow !== null });
			THINK_WAKE = wakeThink;
			THINK_STATUS = status;
			const onVisibility = () => {
				if (document.hidden === true) { disarmClock(); disconnectObserver(); cancelQueued(); }
				else syncThinkActivity();
			};
			document.addEventListener("visibilitychange", onVisibility);
			stops.push(() => {
				active = false;
				disarmClock();
				disconnectObserver();
				cancelQueued();
				document.removeEventListener("visibilitychange", onVisibility);
				if (THINK_WAKE === wakeThink) THINK_WAKE = null;
				if (THINK_STATUS === status) THINK_STATUS = () => ({ timer: false, observing: false });
			});
			// A running row means the icon is about to be visible, so the blobs
			// are worth reading NOW rather than at idle. Idempotent, so the
			// deferred call in `apply()` racing this one is harmless.
			if (document.querySelector("[data-chat-running]") !== null) ensureThinkImages();
			// Open the gate once, at startup, for a row that was already on screen
			// when the plugin mounted.
			applyThink();
			// The safety net. If a carrier is unreachable — a host change, a
			// structure we do not recognise — the row must still become readable
			// rather than staying invisible behind the gate.
			copyReadyTimer = setTimeout(() => { markCopyReady(true); }, 300);
			stops.push(() => {
				if (copyReadyTimer !== 0) { clearTimeout(copyReadyTimer); copyReadyTimer = 0; }
				setCopyGate(false);
			});
			return () => { for (const stop of stops) { try { stop(); } catch (error) { /* tearing down */ } } };
		}
		
		// ── image intake ──
		//
		// The MIME is read from the FILE ITSELF (`file.type`), not from the
		// extension: a .png that is really a JPEG must be refused by what it is,
		// and the browser already sniffed it. The size check runs before any decode
		// so a 200MB file never gets read into memory.
		function validateThinkImage(file) {
			if (file === null || typeof file !== "object") return { ok: false, message: "没有拿到文件。" };
			const type = String(file.type || "").toLowerCase();
			if (THINK_MIMES.indexOf(type) === -1) {
				const shown = type === "" ? "未知格式" : type;
				return { ok: false, message: "只支持 GIF / PNG / WebP，这个文件是 " + shown + "。" };
			}
			const bytes = Number(file.size) || 0;
			if (bytes > THINK_MAX_BYTES) {
				const mb = Math.round(bytes / 1024 / 1024 * 10) / 10;
				return { ok: false, message: "图片 " + mb + "MB，超过 20MB 上限。" };
			}
			return { ok: true, type, bytes };
		}
				// ── 个性化: 界面自定义 (0.14.0) ─────────────────────
		//
		// Its own key, not part of `easy-cfg`. Three reasons: the record is
		// large (three colour sets plus two nullable numbers), it has nothing to
		// do with the style pack, and it must be resettable on its own page.
		//
		// `letter` / `line` are `null` for 「system native」. That is the whole
		// mechanism: the host exposes no token for either (`--dsw-alias-*` has no
		// letter-spacing), and `getComputedStyle` answers per element — a heading
		// is 600, body text 400, code is monospace — so there is no single
		// baseline to read. Not injecting a rule IS the native baseline, and it
		// stays correct when the user changes the host's own font size or theme.
		const PERSONAL_KEY = "easy-personal";
		const PERSONAL_DEFAULTS = {
			v: 1,
			shadow: { on: false, color: "#000000", alpha: 90, blur: 15, distance: 5, angle: -45 },
			bold: { on: false },
			stroke: { on: false, color: "#000000", alpha: 100, width: 15 },
			glow: { on: false, color: "#ffffff", intensity: 30, range: 20 },
			letter: null,
			line: null,
			// The running-status icon size. It lives here rather than in its own
			// key because it is a readability preference like the rest — and
			// because `setPersonal` rewrites the whole record from
			// `readPersonal()`, so a key missing from this table is a key that
			// silently disappears the next time any OTHER control is touched.
			thinkSize: 36,
			// 「始终播放状态动画」 — a SEPARATE switch from the wallpaper's own
			// `ignoreReducedMotion` (decision: split, not rename).
			//
			// The two answer the same question about two very different things.
			// A wallpaper is a large moving picture the user is deliberately
			// looking at; the status dot is a 14px decoration beside the answer.
			// Someone may well want a still background and a spinning dot, or the
			// reverse, and one switch cannot express that. They also live in
			// different records for a reason: the wallpaper one is stored with the
			// wallpaper (it is read by the runtime on every configure), while this
			// one belongs to 个性化 alongside the other running-status settings.
			// 0.17.0: default ON. The switch used to default off, which meant an
			// OS with 「减少动态效果」 enabled left the status dot frozen — and
			// the dot is the only thing on this page that says "still working".
			// The switch stays so it can be turned off again; it just no longer
			// needs a paragraph explaining why it exists.
			motion: true,
			// 「思考文案效果增强」 (0.18.0). A LEVEL 0..5, where 0 is off.
			//
			// It used to be a boolean. A single fixed strength was wrong: the
			// measured range from "barely visible" to "washes out the glyph
			// edges" is wide enough that one value cannot suit every theme and
			// window size. 0 stays the default — this changes a label the user
			// sees every turn, so it has to be opted into.
			//
			// Every rule it turns on is gated on `data-easy-copy-fx`, whose value
			// is the level; 0 removes the attribute, so turning it off injects
			// NOTHING and the native appearance returns exactly.
			copyFx: 0,
			open: { shadow: false, stroke: false, glow: false }
		};

		// 鲸鱼摆动. The host's whale is one stroked path, so a tail cannot move on
		// its own; the plugin sways the whole icon around a low pivot, which reads
		// as the tail driving the head.
		// 思考文案效果增强 (0.26.0) — three glyph styles, nothing about the sweep.
		//
		// This setting used to carry sweep controls (band width, band colour,
		// period). They were removed in 0.26.0: the host animates its own shimmer
		// and the only way to change it was to fight that animation, which cost
		// more than it bought. What stays is the part the host cannot do — a
		// brighter, heavier or outlined glyph.
		//
		// A LEVEL, not a switch: 0 is off, 1..3 are the three looks.
		// (0.19.0): the text-shadow glow that shipped in 0.18.x blurred the
		// glyphs — Chinese strokes are dense enough that overlapping halos merge
		// into a smudge. Measured at 3x zoom: the glow variant was visibly softer
		// than the native one, which is the opposite of "emphasis".
		//
		// The three options below all change the GLYPHS THEMSELVES, never a halo
		// behind them. 0 means off and is the default.
		const COPY_FX = {
			key: "copyFx",
			label: "思考文案效果增强",
			en: "COPY EMPHASIS",
			desc: "三种方案只改字形的颜色、字重与描边，不动底色、不加动画；关掉即恢复原生。"
		};

		// The three styles. Index 0 is "off" and produces no declaration.
		//
		// Each entry carries the declarations to apply to the label, as CSS text.
		// Keeping them here rather than in three separate rules means the table
		// and the CSS cannot drift apart.
		//
		//   bright  — raise the colour. Glyph shape untouched; the safest option
		//             and the one that reads as "the same text, just clearer".
		//   strong  — bright + weight 500. Denser strokes. 500, not 600, because
		//             600 is what 「加粗」 uses and matching it would make the two
		//             settings indistinguishable.
		//   stroke  — bright + a 0.3px stroke. Sharpest outline, but it is the
		//             only one that can smudge dense characters at small sizes.
		const COPY_FX_STYLES = [
			{ key: 0, label: "关闭", en: "OFF", css: "" },
			{ key: 1, label: "提亮", en: "BRIGHT", css: "color: #cfe4ff !important;" },
			{ key: 2, label: "提亮加粗", en: "STRONG", css: "color: #cfe4ff !important; font-weight: 500 !important;" },
			{ key: 3, label: "提亮描边", en: "STROKE", css: "color: #cfe4ff !important; -webkit-text-stroke: 0.3px rgba(200, 225, 255, 0.6) !important;" }
		];
		const COPY_FX_MAX = COPY_FX_STYLES.length - 1;
		// The option the UI highlights as the sensible first choice. Not the
		// default — 0 is — but it is what the chips point at once one is picked.
		const COPY_FX_RECOMMENDED = 1;

		// The declarations for a level, or "" for off. Kept as a function so the
		// clamp lives in one place.
		function copyFxCss(level) {
			const n = Math.round(Number(level));
			if (!isFinite(n) || n <= 0) return "";
			const idx = Math.min(COPY_FX_MAX, Math.max(1, n));
			return COPY_FX_STYLES[idx].css;
		}

		// Bounds for the two hand-typed numbers. They live here rather than in
		// the JSX so the clamp, the error message and the offline assertions all
		// read the same numbers.
		const PERSONAL_SPANS = {
			letter: { min: -2, max: 10, step: 0.1, unit: "px", label: "字间距" },
			line: { min: -10, max: 20, step: 0.5, unit: "px", label: "行间距" }
		};

		// Everything the readability rules must NOT touch. Code blocks break at
		// any letter-spacing (indentation is measured in characters), and a
		// line-height on a textarea moves the caret away from the text.
		const PERSONAL_EXEMPT = "pre, code, kbd, samp, textarea, [contenteditable], [class*='monaco']";

		function clampNumber(value, min, max, step) {
			const n = Number(value);
			if (!isFinite(n)) return null;
			const stepped = Math.round(n / step) * step;
			// toFixed kills the float dust that 0.1 steps produce (0.30000000000004),
			// which would otherwise reach the CSS and the input box.
			return Number(Math.max(min, Math.min(max, stepped)).toFixed(3));
		}

		function normalizePersonal(stored) {
			const out = JSON.parse(JSON.stringify(PERSONAL_DEFAULTS));
			if (stored === null || typeof stored !== "object") return out;
			for (const group of ["shadow", "bold", "stroke", "glow"]) {
				const raw = stored[group];
				if (raw === null || typeof raw !== "object") continue;
				for (const key of Object.keys(out[group])) {
					if (key === "on") { if (typeof raw.on === "boolean") out[group].on = raw.on; continue; }
					if (key === "color") { if (typeof raw.color === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.color)) out[group].color = raw.color.toLowerCase(); continue; }
					if (typeof raw[key] === "number" && isFinite(raw[key])) out[group][key] = raw[key];
				}
			}
			for (const key of ["letter", "line"]) {
				const raw = stored[key];
				if (raw === null || raw === undefined) { out[key] = null; continue; }
				const span = PERSONAL_SPANS[key];
				out[key] = clampNumber(raw, span.min, span.max, span.step);
			}
			// Numbers outside the four object groups. Handled explicitly, because
			// the loop above only walks the groups and the one below only walks
			// `open` — a scalar added to the table but not to either loop is a
			// value that never survives a round trip.
			if (typeof stored.thinkSize === "number" && isFinite(stored.thinkSize)) {
				out.thinkSize = Math.max(THINK_SIZE_MIN, Math.min(THINK_SIZE_MAX, Math.round(stored.thinkSize)));
			}
			// `motion` is a built-in default with no control on the panel. Older
			// records that stored `false` are read as true; the status animations
			// ignore the system reduced-motion preference unconditionally.
			// `copyFx` moved from a boolean to a 0..5 level (0.18.0). A record
			// written by an older build holds `true`; reading that as level 3
			// keeps the feature ON for a user who had it on, at the strength the
			// README documents as the recommended one. `false` and anything
			// unreadable fall back to 0.
			if (stored.copyFx === true) out.copyFx = COPY_FX_RECOMMENDED;
			else if (stored.copyFx === false) out.copyFx = 0;
			else if (typeof stored.copyFx === "number" && isFinite(stored.copyFx)) {
				out.copyFx = Math.max(0, Math.min(COPY_FX_MAX, Math.round(stored.copyFx)));
			}
if (stored.open !== null && typeof stored.open === "object") {
				for (const key of Object.keys(out.open)) if (typeof stored.open[key] === "boolean") out.open[key] = stored.open[key];
			}
			return out;
		}

		function readPersonal() {
			// A live drag outranks the store until it commits: without this a switch
			// clicked mid-drag would read (and save) the value from before the drag.
			if (personalLive.record !== null) return personalLive.record;
			if (READ_CACHE.personal === null) READ_CACHE.personal = normalizePersonal(readJson(PERSONAL_KEY));
			return READ_CACHE.personal;
		}
		function writePersonal(next) {
			writeJson(PERSONAL_KEY, next);
			return next;
		}

		// ── the readability pipeline ──
		//
		// One direction only: write the record, then push every derived value
		// onto `body` as a custom property. The rules in `injectStyles()` read
		// those properties, so a change never rebuilds the stylesheet — it
		// changes an attribute and the rules follow.
		//
		// Every 「off」 is expressed as a neutral value (`none` / `normal` / `0`),
		// never as a removed rule. Removing rules would make the cascade shift
		// under the user's other settings each time a switch flips.
		function hexToRgb(hex) {
			const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
			if (m === null) return "0, 0, 0";
			return parseInt(m[1], 16) + ", " + parseInt(m[2], 16) + ", " + parseInt(m[3], 16);
		}

		// 5 numbers -> one `text-shadow`. CSS measures the y axis downward, so a
		// positive angle (up) has to invert the sine. The default −45° therefore
		// puts the shadow down and to the right, which is what a light from the
		// top-left looks like.
		// `none` is a whole-value keyword, NOT a list item: `none, 0 0 8px …`
		// is invalid CSS and the browser drops the entire declaration. Since
		// shadow and glow are joined into ONE `text-shadow` with a comma, each
		// half's "off" must be a syntactically valid shadow that paints nothing.
		// A zero-blur, fully transparent offset shadow is exactly that.
		const OFF_SHADOW = "0 0 0 rgba(0, 0, 0, 0)";
		function shadowCss(shadow) {
			if (shadow.on !== true) return OFF_SHADOW;
			const rad = (Number(shadow.angle) || 0) * Math.PI / 180;
			const distance = Number(shadow.distance) || 0;
			const dx = Math.round(distance * Math.cos(rad) * 100) / 100;
			const dy = Math.round(-distance * Math.sin(rad) * 100) / 100;
			// blur 0–100% -> 0–40px, so the default 15 is ~6px.
			const blur = Math.round((Number(shadow.blur) || 0) * 0.4 * 100) / 100;
			const alpha = Math.round((Number(shadow.alpha) || 0)) / 100;
			return dx + "px " + dy + "px " + blur + "px rgba(" + hexToRgb(shadow.color) + ", " + alpha + ")";
		}

		// width 0–100 -> 0–3px, so the default 15 is a 0.45px hairline: visible on
		// a dark plate without eating the glyph.
		function strokeCss(stroke) {
			if (stroke.on !== true) return "0 transparent";
			const width = Math.round((Number(stroke.width) || 0) * 0.03 * 100) / 100;
			const alpha = Math.round((Number(stroke.alpha) || 0)) / 100;
			return width + "px rgba(" + hexToRgb(stroke.color) + ", " + alpha + ")";
		}

		// intensity IS the alpha (30 -> 0.3) and range IS the blur radius in a
		// 0–40px band (20 -> 8px). Two shadows at half alpha rather than one, so
		// the halo reads as light rather than as a second outline.
		function glowCss(glow) {
			if (glow.on !== true) return OFF_SHADOW;
			const alpha = Math.round((Number(glow.intensity) || 0)) / 100;
			const blur = Math.round((Number(glow.range) || 0) * 0.4 * 100) / 100;
			const rgb = hexToRgb(glow.color);
			const half = Math.round(alpha * 50) / 100;
			return "0 0 " + blur + "px rgba(" + rgb + ", " + alpha + "), 0 0 " + (blur * 2) + "px rgba(" + rgb + ", " + half + ")";
		}

		function applyPersonal(record) {
			const host = zoomHost();
			if (host === null || host === undefined) return;
			// `record` lets a live drag hand in the value it has already computed.
			// Every other caller keeps reading the stored record.
			const p = record === undefined ? readPersonal() : record;
			// Idempotent writes (0.24.2). A drag re-applies this function every
			// frame, and `style.setProperty` invalidates the element even when the
			// value is unchanged — nine declarations per frame, each one a style
			// recalculation for the whole document.
			setPropIfChanged(host, "--easy-read-shadow", shadowCss(p.shadow));
			setPropIfChanged(host, "--easy-read-glow", glowCss(p.glow));
			setPropIfChanged(host, "--easy-read-stroke", strokeCss(p.stroke));
			// 600, not 700. The host's own scale is 600 for headings and 400 for
			// body, so 700 would flatten that one-step difference and the console
			// would lose its hierarchy; 600 keeps a gap while still reading as
			// bold. This is the deliberate deviation from "bold all the text"
			// that the README records.
			setPropIfChanged(host, "--easy-read-weight", p.bold.on === true ? "600" : "inherit");
			setPropIfChanged(host, "--easy-read-ls", p.letter === null ? "normal" : p.letter + "px");
			setPropIfChanged(host, "--easy-read-lh", p.line === null ? "normal" : "calc(1em + " + p.line + "px)");
			// One flag the CSS can key on, so the rule can be skipped entirely when
			// nothing is set — that keeps 「原生」 meaning literally no declaration.
			const active = p.shadow.on === true || p.glow.on === true || p.stroke.on === true
				|| p.bold.on === true || p.letter !== null || p.line !== null;
			host.setAttribute("data-easy-read", active ? "on" : "off");
			// The status-dot motion switch lives in this record, so it is
			// published here too: flipping it must take effect on the next frame,
			// not on the next wallpaper configure.
			if (p.motion === true) host.setAttribute("data-easy-ignore-motion", "on");
			else host.removeAttribute("data-easy-ignore-motion");
			// Published whether the switch is on or off: the CSS decides. Values are the
			// host's own; an empty read leaves `none`, which the rule then skips.
			setPropIfChanged(host, "--easy-host-sweep-anim", hostShorthandOnce("sweep") || "none");
			setPropIfChanged(host, "--easy-host-highlight-anim", hostShorthandOnce("highlight") || "none");
			// 思考文案效果增强 (0.26.0). One attribute, one value:
			//
			//   data-easy-copy-fx   the glyph style, 1..3; absent at 0
			//
			// The sweep width, band colour and period were removed: the host
			// already animates its own shimmer, and everything those controls did
			// was reachable only by fighting that animation. With the attribute
			// gone at 0 the host's own look returns exactly.
			if (p.copyFx === 0) {
				host.removeAttribute("data-easy-copy-fx");
			} else {
				host.setAttribute("data-easy-copy-fx", String(p.copyFx));
			}
		}

		// The switch/colour setters. Each writes the whole record so a single
		// path owns persistence, and each re-applies immediately — these are the
		// controls the request says must respond while dragging.
		// ── live drag, one frame at a time (0.24.2) ──
		//
		// A range drag fires `input` for every pixel. Each one used to
		// `readPersonal()`, `JSON.stringify` the whole record to localStorage,
		// write nine custom properties and emit to every listener — and React
		// re-rendered the WHOLE 个性化 page, 思考图案 grid included, per event. On
		// the reported machine a slider followed the cursor a frame or two late
		// and the page below it stuttered.
		//
		// A drag is now a draft: values reach the DOM at most once per frame, and
		// storage is written ONCE, when the drag ends. Four independent things can
		// end a drag, and any of them commits —
		//
		//   pointerup / pointercancel   released, possibly outside the track
		//   keyup                       nudged from the keyboard
		//   blur / visibilitychange     focus left, or the window was hidden
		//   panel unmount               the user switched tab
		//
		// Reads go through the draft, so a switch clicked mid-drag persists the
		// dragged value rather than the one that was on disk.
		const personalLive = { record: null, patch: null, frame: 0, asTimeout: false, dirty: false };
		
		function personalFrame(fn) {
			if (typeof requestAnimationFrame === "function") {
				personalLive.asTimeout = false;
				return requestAnimationFrame(fn);
			}
			personalLive.asTimeout = true;
			return setTimeout(fn, 16);
		}
		
		function personalFrameCancel(id) {
			if (id === 0) return;
			if (personalLive.asTimeout === true) {
				if (typeof clearTimeout === "function") clearTimeout(id);
				return;
			}
			if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
		}
		
		function draftPersonal() {
			const patch = personalLive.patch;
			if (patch === null) return personalLive.record;
			personalLive.patch = null;
			const base = personalLive.record !== null ? personalLive.record : readPersonal();
			const next = normalizePersonal({ ...base, ...patch });
			personalLive.record = next;
			personalLive.dirty = true;
			applyPersonal(next);
			return next;
		}
		
		// Called from a drags `input`: merged, then applied at most once a frame.
		function setLivePersonal(patch) {
			personalLive.patch = personalLive.patch === null ? { ...patch } : { ...personalLive.patch, ...patch };
			if (personalLive.frame !== 0) return;
			personalLive.frame = personalFrame(() => {
				personalLive.frame = 0;
				draftPersonal();
			});
		}
		
		// Persists whatever the draft holds and repaints the panel once.
		function commitPersonal() {
			personalFrameCancel(personalLive.frame);
			personalLive.frame = 0;
			draftPersonal();
			const record = personalLive.record;
			if (record === null || personalLive.dirty !== true) return false;
			personalLive.record = null;
			personalLive.dirty = false;
			writePersonal(record);
			emitCfg();
			return true;
		}
		
		// A drag can end without any event on the control itself: the window loses
		// focus, or the user switches away mid-drag. Both commit the draft, so it
		// cannot sit unsaved until the next write.
		function installPersonalSettle() {
			if (typeof window === "undefined" || typeof window.addEventListener !== "function") return () => {};
			const settle = () => { commitPersonal(); };
			window.addEventListener("blur", settle);
			if (typeof document !== "undefined" && document !== null && typeof document.addEventListener === "function") document.addEventListener("visibilitychange", settle);
			return () => {
				window.removeEventListener("blur", settle);
				if (typeof document !== "undefined" && document !== null && typeof document.removeEventListener === "function") document.removeEventListener("visibilitychange", settle);
			};
		}
		
		function setPersonal(patch) {
			// A pending drag commits first: the switch being clicked must land on top
			// of the value the user was dragging, not on the one still on disk.
			commitPersonal();
			const next = { ...readPersonal(), ...patch };
			writePersonal(next);
			applyPersonal();
			emitCfg();
			return next;
		}

		function setPersonalGroup(group, patch) {
			const cur = readPersonal();
			return setPersonal({ [group]: { ...cur[group], ...patch } });
		}

		function resetPersonal() {
			commitPersonal();
			const next = JSON.parse(JSON.stringify(PERSONAL_DEFAULTS));
			writePersonal(next);
			applyPersonal();
			emitCfg();
			return next;
		}


		let cfg = { ...CFG_DEFAULTS };
		// packId → { toggleKey: boolean }
		const packCfg = Object.create(null);
		// packId → the chunk's exported definition (absent until it loads).
		const packDefs = Object.create(null);
		const packErrors = Object.create(null);
		// The mounted pack: { def, api, dispose }.
		let mounted = null;
		// Bumped by every unmount and every new mount. A boot that started under an
		// older value is stale by definition: see `mountPack`.
		let mountSeq = 0;
		let activePackId = DEFAULT_PACK;
		let bootPromise = null;
		let lastHostTitle = "";
		const TITLE_GUARD = { observer: null, timer: 0 };
		const TITLE_GUARD_MS = 220;

		const cfgListeners = new Set();
		const shellState = { checked: false, missing: [] };
		let themeApi = null;
		let rightZoomNode = null;
		let accountMenu = null;
		let accountTriggerNode = null;

		// ── storage ─────────────────────────────────────
		function readJson(key) {
			try {
				const raw = localStorage.getItem(key);
				if (raw === null) return null;
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
				return parsed;
			} catch (error) {
				return null;
			}
		}

		function writeJson(key, value) {
			try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* quota or private mode */ }
			// The caches above are right only as long as every write passes through
			// here: this is the one place the stored value can change.
			if (key === THINK_PATTERNS_KEY || key === THINK_COPIES_KEY || key === PERSONAL_KEY) invalidateReadCache();
		}

		// Deleting, not overwriting with an empty record: a cached scan of zero
		// entries still reads as "this folder is empty", while an absent key reads
		// as "never scanned". 全部重置 means the second.
		function removeKey(key) {
			try { localStorage.removeItem(key); } catch (error) { /* private mode */ }
			if (key === THINK_PATTERNS_KEY || key === THINK_COPIES_KEY || key === PERSONAL_KEY) invalidateReadCache();
		}
		
		// Keeps `READ_CACHE` honest when the change did not come from this window:
		// a second Harness window, or a tab that wrote while this one was hidden.
		//
		// A `storage` event only fires in OTHER documents, so this can never loop
		// with our own writes. `focus` is the coarse backstop for the case the
		// event misses (a key written while this document was frozen).
		//
		// Repainting on a remote change is the point: without it a second window
		// would show the old copy and icon until something else moved the DOM.
		function syncReadCache() {
			if (typeof window === "undefined" || typeof window.addEventListener !== "function") return () => {};
			const watched = (key) => typeof key === "string" && (key === THINK_PATTERNS_KEY || key === THINK_COPIES_KEY || key === PERSONAL_KEY);
			const onStorage = (event) => {
				const key = event === null || event === undefined ? null : event.key;
				// null is localStorage.clear(): every key we cache is gone.
				if (key !== null && watched(key) !== true) return;
				invalidateReadCache();
				applyThink();
				applyPersonal();
			};
			const onFocus = () => { invalidateReadCache(); };
			window.addEventListener("storage", onStorage);
			window.addEventListener("focus", onFocus);
			return () => {
				window.removeEventListener("storage", onStorage);
				window.removeEventListener("focus", onFocus);
			};
		}

		function loadCfg() {
			const parsed = readJson(CFG_KEY);
			if (parsed === null) {
				migrateLegacy();
				return;
			}
			for (const key of Object.keys(CFG_DEFAULTS)) {
				const def = CFG_DEFAULTS[key];
				const value = parsed[key];
				if (typeof def === "boolean") {
					if (typeof value === "boolean") cfg[key] = value;
					continue;
				}
				if (typeof def === "number") {
					const spec = NUM_SPECS.get(key);
					if (spec !== undefined && typeof value === "number" && isFinite(value)) cfg[key] = clampSpec(spec, value);
					continue;
				}
				if (typeof value === "string") cfg[key] = value;
			}
			if (typeof cfg.pack !== "string" || cfg.pack === "" || !rosterHas(cfg.pack)) cfg.pack = DEFAULT_PACK;
			activePackId = cfg.pack;
		}

		// The standalone 清宵 package kept 37 switches, five zooms and 24
		// readout keys under one key. A user who had it tuned must not lose
		// that work when the centre takes over, so the surviving values are
		// mapped across once and the old key is left untouched.
		let migrated = false;
		function migrateLegacy() {
			const legacy = readJson(LEGACY_CFG_KEY);
			if (legacy === null) return;
			const carried = {
				zoomSide: "zoomSide", zoomRight: "zoomRight", zoomChat: "zoomChat",
				zoomSettings: "zoomSettings", zoomAccount: "zoomAccount", zoomAll: "zoomAll",
				pinBottom: "pinBottom"
			};
			for (const to of Object.keys(carried)) {
				if (typeof legacy[carried[to]] === "boolean") cfg[to] = legacy[carried[to]];
			}
			if (typeof legacy.zoomAll === "number") cfg.zoomAll = clampSpec(ZOOM_ALL, legacy.zoomAll);
			for (const zoom of ZOOMS) {
				if (typeof legacy[zoom.key] === "number") cfg[zoom.key] = clampSpec(zoom, legacy[zoom.key]);
			}
			// Readouts: one skin/content/opacity/offset set per badge became one
			// shared size and hold. The first badge that had any value wins, and
			// `clampSpec` folds an old value into the hint's current range (a
			// hold of 8s from the readout era becomes the 5s ceiling).
			for (const badge of BADGES) {
				const old = badge.zoom === "zoomSide" ? "hudSide" : badge.zoom === "zoomRight" ? "hudRight" : "hudChat";
				if (typeof legacy[old + "Show"] === "boolean") cfg.badgeOn = legacy[old + "Show"];
				if (typeof legacy[old + "Scale"] === "number") cfg.badgeScale = clampSpec(NUM_SPECS.get("badgeScale"), legacy[old + "Scale"]);
				if (typeof legacy[old + "Hold"] === "number") cfg.badgeHold = clampSpec(NUM_SPECS.get("badgeHold"), legacy[old + "Hold"]);
			}
			if (typeof legacy.guide === "boolean") cfg.guide = legacy.guide;

			// Store only what the old build actually held. Seeding the in-memory
			// store here would freeze it before the pack chunk (and therefore its
			// defaults) is known, so the leftover `def: true` switches would read
			// back as off.
			const toggles = {};
			for (const key of Object.keys(legacy)) {
				if (typeof legacy[key] !== "boolean") continue;
				toggles[key] = legacy[key];
			}
			writeJson(PACK_KEY_PREFIX + DEFAULT_PACK, toggles);
			migrated = true;
			saveCfg();
		}

		function saveCfg() {
			writeJson(CFG_KEY, cfg);
		}

		// A pack may declare three kinds of setting: switches (`toggles`),
		// continuous values (`sliders`) and free text (`fields`). All three are
		// stored together in the pack's own key, and all three render through the
		// hub's console so a new character never writes settings UI.
		function packSliderSpecs(packId) {
			const def = packDefs[packId];
			return def !== undefined && Array.isArray(def.sliders) ? def.sliders : [];
		}

		function packFieldSpecs(packId) {
			const def = packDefs[packId];
			return def !== undefined && Array.isArray(def.fields) ? def.fields : [];
		}

		function packDefaults(packId) {
			const out = {};
			const def = packDefs[packId];
			const toggles = def === undefined || !Array.isArray(def.toggles) ? [] : def.toggles;
			for (const toggle of toggles) out[toggle.key] = toggle.def !== false;
			for (const slider of packSliderSpecs(packId)) out[slider.key] = slider.def;
			for (const field of packFieldSpecs(packId)) out[field.key] = field.def === undefined ? "" : field.def;
			return out;
		}

		// ── switch-key migration ───────────────────────────────────────
		//
		// Every pack used to name its switches in its own vocabulary — 清宵's
		// `swordLight`, 赛博朋克's `hazard`, 冰之女皇's `aurora` were the same slot — and
		// the key is the localStorage key, so unifying them would silently reset
		// everyone's saved switches back to their defaults.
		//
		// So the old names are translated once, on first read after the upgrade: any
		// value stored under an old key is copied to its slot name.
		//
		// The old keys are KEPT, under `__legacy`, rather than deleted. Two reasons:
		//   · rolling the plugin back to the pre-unification version then still finds
		//     the values it knows how to read, so a rollback does not wipe settings;
		//   · if a future rename reverses this one, the original value is still there.
		// The cost is one extra object per pack in localStorage — a few hundred bytes.
		//
		// The map is per pack and lists only the names that actually changed. A pack
		// whose keys were already the slot names (蕾米埃尔 onward) has no entry.
		const LEGACY_KEYS = {
			qingxiao: {
				paperOpacity: "plateOpacity", inkPaper: "plate", swordLight: "topEdge", logoAura: "logo",
				sessionJade: "sessionTint", selectedInk: "selectedRow", hoverBlade: "rowHover",
				primaryBreath: "primaryButton", qiBar: "progressBar", emptyVerse: "emptyLine",
				codeScroll: "codeBlock", qiHint: "sendHint"
			},
			cyberpunk: {
				hazard: "topEdge", logoGlitch: "logo", sessionRarity: "sessionTint",
				selectedGlow: "selectedRow", kiroshi: "rowHover", primaryPulse: "primaryButton",
				stamina: "progressBar", flavorLine: "emptyLine", codeStyle: "codeBlock",
				executeHint: "sendHint"
			},
			frostcrown: {
				polarPlate: "plate", aurora: "topEdge", frostAura: "logo", frostTassel: "sessionTint",
				selectedCrown: "selectedRow", frostGlide: "rowHover", crownBreath: "primaryButton",
				starcall: "progressBar", emptyOath: "emptyLine", codeFrost: "codeBlock",
				verdictHint: "sendHint"
			}
		};

		function migratePackKeys(packId, stored) {
			const map = LEGACY_KEYS[packId];
			if (map === undefined || stored === null || typeof stored !== "object") return stored;
			let changed = false;
			const next = { ...stored };
			const legacy = typeof next.__legacy === "object" && next.__legacy !== null ? { ...next.__legacy } : {};
			for (const [oldKey, newKey] of Object.entries(map)) {
				if (!(oldKey in next)) continue;
				// Only fill the new key if it has no value yet: a user who already
				// toggled the new switch keeps their newer choice.
				if (!(newKey in next)) next[newKey] = next[oldKey];
				// Keep the old value where a rollback can still read it.
				legacy[oldKey] = next[oldKey];
				delete next[oldKey];
				changed = true;
			}
			if (!changed) return stored;
			if (Object.keys(legacy).length > 0) next.__legacy = legacy;
			try {
				localStorage.setItem(PACK_KEY_PREFIX + packId, JSON.stringify(next));
			} catch (error) { /* quota or private mode — the in-memory value still works */ }
			return next;
		}

		// Default text that earlier builds shipped for a field. A stored string that
// equals one of these is an old default frozen into localStorage by a switch
// save or a reset, not a user edit: ignore it so the pack's current default
// shows after an upgrade.
const PACK_FIELD_LEGACY = {
	qingxiao: { tabTitleText: ["◆ 清宵 · DSH", "DSH // 尘外客", "◆ 清宵 · 尘外客"], tabTitleWorking: ["运功中 // "] },
	yermu: { tabTitleText: ["✆ 曳尔沐 · 光之副官"] },
	mingyin: { tabTitleWorking: ["开唱中 "] },
	canhong: { tabTitleWorking: ["隐入暗面 "] },
	aemeath: { tabTitleWorking: ["启航中 "] },
	cartethyia: { tabTitleText: ["✧ 卡提希娅 · 风潮之王"], tabTitleWorking: ["御风中 "] },
	wanzhou: { tabTitleText: ["☀ 挽昼 · 长夜破晓"] },
	frostcrown: { tabTitleText: ["❄ 冰之女皇 · DSH", "DSH // 至冬"], tabTitleWorking: ["加护中 // "] },
	remielle: { tabTitleText: ["❖ 蕾米埃尔 · DSH", "❖ DSH · 蕾米埃尔"], tabTitleWorking: ["生成中 // "] },
	zhenhong: { tabTitleText: ["✦ 真红 · DSH", "✦ DSH · 真红"], tabTitleWorking: ["龙炎中 // "] }
};

// Write a pack store with every field left at its current default omitted.
// Otherwise a pack's default text gets persisted as if the user had typed it
// and shadows future default changes.
function savePackCfg(packId, store) {
	const out = { ...store };
	for (const field of packFieldSpecs(packId)) {
		const def = field.def === undefined ? "" : field.def;
		if (out[field.key] === def) delete out[field.key];
	}
	writeJson(PACK_KEY_PREFIX + packId, out);
}

function loadPackCfg(packId) {
			const defaults = packDefaults(packId);
			const stored = migratePackKeys(packId, readJson(PACK_KEY_PREFIX + packId));
			const sliders = new Map(packSliderSpecs(packId).map((spec) => [spec.key, spec]));
			const out = {};
			for (const key of Object.keys(defaults)) {
				const expected = defaults[key];
				const value = stored === null ? undefined : stored[key];
				if (typeof expected === "boolean") out[key] = typeof value === "boolean" ? value : expected;
				else if (typeof expected === "number") {
					if (typeof value === "number" && isFinite(value)) {
						const spec = sliders.get(key);
						out[key] = spec === undefined ? value : clampSpec(spec, value);
					} else out[key] = expected;
				} else {
					const field = packFieldSpecs(packId).find((spec) => spec.key === key);
					const maxLength = field === undefined || typeof field.maxLength !== "number" ? 80 : field.maxLength;
					const legacy = (PACK_FIELD_LEGACY[packId] && PACK_FIELD_LEGACY[packId][key]) || [];
			const stale = typeof value === "string" && (value === expected || legacy.includes(value));
			out[key] = typeof value === "string" && !stale ? value.slice(0, maxLength) : expected;
				}
			}
			return out;
		}

		// Pack chunks register a definition that may arrive after the settings
		// page first renders, so defaults are seeded lazily and any override the
		// user already made is preserved.
		function ensurePackCfg(packId) {
			if (packCfg[packId] === undefined) packCfg[packId] = loadPackCfg(packId);
			return packCfg[packId];
		}

		// ── config plumbing ─────────────────────────────
		function subscribeCfg(listener) {
			cfgListeners.add(listener);
			return () => { cfgListeners.delete(listener); };
		}

		function emitCfg() {
			for (const listener of Array.from(cfgListeners)) {
				try { listener(); } catch (error) { console.error("dsh-easy-style: settings listener failed", error); }
			}
		}

		function clampSpec(spec, value) {
			const stepped = Math.round(value / spec.step) * spec.step;
			return Math.max(spec.min, Math.min(spec.max, stepped));
		}

		function zoomSpec(key) {
			for (const zoom of ZOOMS) if (zoom.key === key) return zoom;
			return ZOOMS[0];
		}

		function badgeOf(zoomKey) {
			for (const badge of BADGES) if (badge.zoom === zoomKey) return badge;
			return null;
		}

		function setHubCfg(key, value) {
			if (!Object.prototype.hasOwnProperty.call(CFG_DEFAULTS, key)) return;
			const def = CFG_DEFAULTS[key];
			let next;
			if (typeof def === "boolean") next = value === true;
			else if (typeof def === "number") {
				const spec = NUM_SPECS.get(key);
				if (spec === undefined) return;
				next = clampSpec(spec, Number(value));
				if (!isFinite(next)) return;
			} else {
				if (typeof value !== "string" || value === "") return;
				if (key === "pack" && packDefs[value] === undefined && !rosterHas(value)) return;
				next = value;
			}
			if (cfg[key] === next) return;
			cfg[key] = next;
			saveCfg();
			syncRuntime();
			emitCfg();
		}

		function applyHubPatch(patch) {
			let touched = false;
			for (const key of Object.keys(patch)) {
				if (!Object.prototype.hasOwnProperty.call(CFG_DEFAULTS, key)) continue;
				const def = CFG_DEFAULTS[key];
				let next;
				if (typeof def === "boolean") next = patch[key] === true;
				else if (typeof def === "number") {
					const spec = NUM_SPECS.get(key);
					if (spec === undefined) continue;
					next = clampSpec(spec, Number(patch[key]));
					if (!isFinite(next)) continue;
				} else {
					if (typeof patch[key] !== "string" || patch[key] === "") continue;
					next = patch[key];
				}
				if (cfg[key] === next) continue;
				cfg[key] = next;
				touched = true;
			}
			if (!touched) return;
			saveCfg();
			syncRuntime();
			emitCfg();
		}

		function setZoom(key, value) {
			if (key === ZOOM_ALL.key) {
				const next = clampSpec(ZOOM_ALL, Number(value));
				const patch = { [ZOOM_ALL.key]: next };
				for (const zoom of ZOOMS) patch[zoom.key] = next;
				applyHubPatch(patch);
				return;
			}
			setHubCfg(key, value);
		}

		// One writer for every pack setting kind. `kind` decides how the incoming
		// value is normalized; the caller (the console) already knows it from the
		// spec it rendered.
		function setPackValue(packId, key, kind, value) {
			const def = packDefs[packId];
			if (def === undefined) return;
			const store = ensurePackCfg(packId);
			if (!Object.prototype.hasOwnProperty.call(store, key)) return;
			let next;
			if (kind === "toggle") {
				next = value === true;
			} else if (kind === "slider") {
				const spec = packSliderSpecs(packId).find((item) => item.key === key);
				if (spec === undefined) return;
				next = clampSpec(spec, Number(value));
				if (!isFinite(next)) return;
			} else {
				const field = packFieldSpecs(packId).find((item) => item.key === key);
				const maxLength = field === undefined || typeof field.maxLength !== "number" ? 80 : field.maxLength;
				next = String(value === undefined || value === null ? "" : value).slice(0, maxLength);
			}
			if (store[key] === next) return;
			store[key] = next;
			savePackCfg(packId, store);
			if (packId === activePackId) {
				// A switch flips a body class for the CSS half, but plenty of pack
				// behaviour is not expressible in CSS (the serif stylesheet node, the
				// tab title, the clock, the opacity variable). Tell the mounted pack
				// so it repaints now instead of on the next unrelated change.
				applyPackClasses();
				repaintPack();
			}
			emitCfg();
		}

		function setPackToggle(packId, key, value) {
			setPackValue(packId, key, "toggle", value);
		}

		function packToggle(packId, key) {
			const store = ensurePackCfg(packId);
			return store[key] === true;
		}

		function packValue(packId, key) {
			const store = ensurePackCfg(packId);
			return store[key];
		}

		function rosterHas(packId) {
			for (const entry of PACK_ROSTER) if (entry.id === packId) return true;
			return false;
		}

		function rosterEntry(packId) {
			for (const entry of PACK_ROSTER) if (entry.id === packId) return entry;
			return null;
		}

		function rosterName(packId) {
			const entry = rosterEntry(packId);
			return entry === null ? packId : entry.name;
		}

		// Body classes carry the CSS half of a switch change; this carries the
		// half a stylesheet cannot express (nodes the pack inserts or edits).
		function repaintPack() {
			if (mounted === null) return;
			try {
				mounted.api._broadcast();
			} catch (error) {
				console.error("dsh-easy-style: pack repaint failed", error);
			}
		}

		// ── pack lifecycle ──────────────────────────────
		// `body[data-easy-pack="<id>"]` scopes every pack rule, so two packs can
		// both declare `.easy-off-mist` without ever colliding, and unmounting
		// removes the whole identity layer in one attribute change.
		function applyPackClasses() {
			const body = document.body;
			if (body === null || body === undefined) return;
			const def = packDefs[activePackId];
			const strip = [];
			for (const name of body.classList) if (name.indexOf("easy-off-") === 0) strip.push(name);
			for (const name of strip) body.classList.remove(name);
			body.setAttribute("data-easy-pack", activePackId);
			if (def === undefined || !Array.isArray(def.toggles)) return;
			for (const toggle of def.toggles) {
				if (packToggle(activePackId, toggle.key) === false) body.classList.add("easy-off-" + toggle.key);
			}
		}

		// A comma in `selector` means several selectors share one rule. Prefixing
		// only the first would leave every later branch ungated AND unscoped, so
		// each branch is guarded on its own. (Splitting is safe here: pack rules
		// never use commas inside `:not()`, `:is()` or attribute values.)
		function packGuard(packId, key, selector) {
			const guard = 'body[data-easy-pack="' + packId + '"]:not(.easy-off-' + key + ')';
			return String(selector).split(",").map((part) => {
				const branch = part.trim();
				if (branch === "") return "";
				const bodyLead = branch === "body" || /^body[\s.:>+~[]/.test(branch);
				return bodyLead ? guard + branch.slice(4) : guard + " " + branch;
			}).filter(Boolean).join(", ");
		}

		// ── the plate layer ─────────────────────────────
		// A style pack paints a 底纹 / 底板 over the app: 清宵's paper grain,
		// 赛博朋克's near-black plate. Both used to do it with
		// `background-image` on `body`, and that is the bug this exists to fix.
		//
		// **A body background-image is not a layer above the wallpaper.** When
		// `<html>` has no background of its own — which the wallpaper plugin
		// requires, or the host's colour paints over the layer — CSS propagates
		// the BODY background to the canvas. The canvas is painted behind every
		// element, so the plate ends up *underneath* the wallpaper element at
		// z-index -2 and is invisible. Measured in a real engine: with a cyan
		// wallpaper and a magenta plate, the centre pixel came back cyan, and the
		// same plate with no wallpaper painted magenta — so the plate was drawing,
		// just behind the thing it was supposed to cover.
		//
		// A fixed-position element does not propagate. It is a real box in the
		// stacking order, so `z-index` decides, and a positive z-index puts it
		// above the wallpaper. That is what this layer is.
		//
		// One shared implementation rather than one per pack: the layer is
		// structural (position, stacking, pointer-events), and a pack only
		// supplies the gradient.
		const PLATE_ID = "easy-plate-layer";

		// CSS keys off this body attribute instead of `:has(#easy-plate-layer)`:
		// the layer is appended/removed asynchronously by pack mounts, and the
		// attribute is updated in the same step as the DOM node so the frame's
		// transparent/yield state can never lag a style recalculation.
		function syncPlateActiveAttr() {
			const host = typeof document !== "undefined" && document !== null ? (document.body || document.documentElement) : null;
			if (host === null || host === undefined) return;
			if (document.getElementById(PLATE_ID) === null) host.removeAttribute("data-easy-plate-active");
			else host.setAttribute("data-easy-plate-active", "on");
		}

		// Which pack handle owns the layer right now. A mount that gets replaced
		// while its chunk is still loading must not be able to paint into the page
		// afterwards: its handle is stale, and a stale handle is a no-op. Without
		// this a late mount appended a second full-screen layer on top of the live
		// one — the page got darker with every reload, and the observers and timers
		// it left behind made the whole app crawl.
		let plateOwner = null;
		let plateSeq = 0;

		function plateLayer(token) {
			let node = null;
			const body = () => document.body || document.documentElement;
			const owned = () => plateOwner === token;
			return {
				// `css` is a full `background-image` value; empty hides the layer.
				paint(css) {
					if (!owned()) return;
					if (css === "" || css === null || css === undefined) {
						if (node !== null && node.parentNode !== null) node.parentNode.removeChild(node);
						syncPlateActiveAttr();
						return;
					}
					if (node === null) {
						// One layer per document. Adopting the node that is already
						// there instead of adding a second one is what makes a
						// remount idempotent: the layer is structural, the pack only
						// supplies the gradient.
						const existing = document.getElementById(PLATE_ID);
						if (existing !== null) {
							node = existing;
						} else {
							node = document.createElement("div");
							node.id = PLATE_ID;
							// Not `data-easy-fx`: that marker means "a pack node, sweep it
							// on unmount", and this layer is re-painted by whichever pack
							// is active. Its own marker keeps the hub's sweep from deleting
							// it in the middle of a style switch.
							node.setAttribute("data-easy-plate", "");
							node.setAttribute("aria-hidden", "true");
						}
					}
					if (node.parentNode === null) body().appendChild(node);
					node.style.backgroundImage = css;
					syncPlateActiveAttr();
				},
				remove() {
					// A stale handle never removes the layer the live pack is
					// painting: that node may have been adopted by it meanwhile.
					if (!owned()) return;
					if (node !== null && node.parentNode !== null) node.parentNode.removeChild(node);
					node = null;
					syncPlateActiveAttr();
				}
			};
		}

		// The hub owns the layers it hands to packs, so it must be able to take
		// them back without trusting the pack to do it. Called on every unmount;
		// an empty no-op when the pack behaved.
		function sweepPlateLayers() {
			for (const node of document.querySelectorAll("[data-easy-plate]")) node.remove();
			syncPlateActiveAttr();
		}

		// One hub can outlive its own nodes: a reload that overlapped the one
		// before it, or a pack replaced mid-boot, leaves duplicates behind. Dedupe
		// instead of sweeping, so the live instance keeps painting into the node
		// it already holds.
		const STRUCTURAL_IDS = [PLATE_ID, "easy-wallpaper"];
		function sweepDuplicates() {
			for (const id of STRUCTURAL_IDS) {
				const nodes = document.querySelectorAll("[id='" + id + "']");
				for (let index = 1; index < nodes.length; index += 1) nodes[index].remove();
			}
			const sheets = new Map();
			for (const node of document.querySelectorAll("style[data-easy-pack-style]")) {
				const key = node.getAttribute("data-easy-pack-style") || "";
				if (!sheets.has(key)) {
					sheets.set(key, node);
					continue;
				}
				node.remove();
			}
		}

		function makePackApi(packId) {
			const disposers = [];
			const listeners = new Set();
			// Each pack gets its own handle on the shared layer; unmounting the pack
			// removes whatever it painted. The token is what makes a handle stale —
			// see `plateOwner`.
			plateSeq += 1;
			const plateToken = plateSeq;
			const plate = plateLayer(plateToken);
			const api = {
				id: packId,
				// The hub's own bookkeeping, not part of the pack API contract.
				_plateToken: plateToken,
				get(key) { return packToggle(packId, key); },
				set(key, value) { setPackToggle(packId, key, value); },
				// Sliders and text fields are read through the same accessor as a
				// switch; the kind only matters when writing.
				value(key) { return packValue(packId, key); },
				setValue(key, kind, value) { setPackValue(packId, key, kind, value); },
				guard(key, selector) { return packGuard(packId, key, selector); },
				// The 底纹 / 底板 surface. See `plateLayer()` for why a pack must not
				// use `body { background-image }` for this.
				plate(css) { plate.paint(css); },
				clearPlate() { plate.remove(); },
				subscribe(fn) {
					listeners.add(fn);
					return () => { listeners.delete(fn); };
				},
				effect(fn) {
					const dispose = fn();
					if (typeof dispose === "function") disposers.push(dispose);
					return dispose;
				},
				notify() { emitCfg(); },
				isActive() { return activePackId === packId; },
				working() { return WORKING.on; }
			};
			api._broadcast = () => {
				for (const fn of Array.from(listeners)) {
					try { fn(); } catch (error) { console.error("dsh-easy-style: pack listener failed", error); }
				}
			};
			api._disposeEffects = () => {
				for (const dispose of disposers) {
					try { dispose(); } catch (error) { /* the pack is going away */ }
				}
				disposers.length = 0;
				// The listeners belong to the same pack. Left behind, `_broadcast`
				// kept walking into a torn-down pack on every config change — one of
				// the reasons a reloaded hub got slower each time.
				listeners.clear();
			};
			return api;
		}

		// The one safety net the hub owes every pack: whatever a pack did to the
		// tab identity is undone here, so a pack that forgets cannot leave the
		// tab titled after a character that is no longer active.
		function tabIdentitySnapshot() {
			const link = document.querySelector("link[rel*='icon']");
			lastHostTitle = document.title;
			return {
				title: document.title,
				favicon: link === null ? null : (link.getAttribute("href") || "")
			};
		}

		// The host's DocumentTitle effect rewrites document.title whenever the
		// active session or main panel changes (and when a session title updates).
		// Packs only paint their title on mount, working-state and settings
		// changes, so without this guard a host write wins until the next pack
		// broadcast. Watch the head/title node and re-apply the active pack's
		// expected title after a short settle interval; the delay also lets the
		// cyberpunk pack's 160ms title glyph animation restore itself, so the
		// guard does not fight intentional pack animations.
		function expectedPackTitle(packId) {
			const fields = packFieldSpecs(packId);
			const textField = fields.find((field) => field.key === "tabTitleText");
			if (textField === undefined) return null;
			const custom = String(packValue(packId, "tabTitleText") || "").trim();
			const base = custom === "" ? String(textField.def === undefined ? "" : textField.def) : custom;
			const workingField = fields.find((field) => field.key === "tabTitleWorking");
			let working = "";
			if (workingField !== undefined && WORKING.on) {
				const customWorking = String(packValue(packId, "tabTitleWorking") || "");
				working = customWorking.trim() === "" ? "" : customWorking;
			}
			return working + base;
		}

		function repaintPackTitleIfHostChanged() {
			TITLE_GUARD.timer = 0;
			if (mounted === null) return;
			const api = mounted.api;
			const titleOn = typeof api.get === "function" && api.get("tabTitle") === true;
			if (!titleOn) {
				// The pack owns no title while its switch is off. Its own
				// restoreTitle() rewrites the mount-time title; if the host has
				// moved on since then, put the latest host title back and learn
				// from genuine host writes.
				if (document.title === mounted.initialTitle && lastHostTitle !== "" && document.title !== lastHostTitle) {
					try { document.title = lastHostTitle; } catch (error) { /* detached document */ }
				} else {
					lastHostTitle = document.title;
					if (mounted.identity !== null && mounted.identity !== undefined) mounted.identity.title = document.title;
				}
				return;
			}
			const expected = expectedPackTitle(mounted.id);
			if (expected === null || document.title === expected) return;
			// Remember the host value for unmount and for a later tabTitle-off
			// transition before the pack rewrites it.
			lastHostTitle = document.title;
			if (mounted.identity !== null && mounted.identity !== undefined) mounted.identity.title = document.title;
			repaintPack();
			if (document.title !== expected) {
				try { document.title = expected; } catch (error) { /* detached document */ }
			}
		}

		function startTitleGuard() {
			if (TITLE_GUARD.observer !== null) return () => {};
			if (typeof MutationObserver !== "function" || typeof document === "undefined" || document === null
				|| document.head === null || document.head === undefined) {
				return () => {};
			}
			const observer = new MutationObserver(() => {
				if (TITLE_GUARD.timer !== 0) clearTimeout(TITLE_GUARD.timer);
				TITLE_GUARD.timer = setTimeout(repaintPackTitleIfHostChanged, TITLE_GUARD_MS);
			});
			observer.observe(document.head, { childList: true, subtree: true, characterData: true });
			TITLE_GUARD.observer = observer;
			return () => {
				if (TITLE_GUARD.timer !== 0) {
					clearTimeout(TITLE_GUARD.timer);
					TITLE_GUARD.timer = 0;
				}
				observer.disconnect();
				TITLE_GUARD.observer = null;
			};
		}

		function restoreTabIdentity(snapshot) {
			if (snapshot === null) return;
			try { document.title = snapshot.title; } catch (error) { /* detached document */ }
			if (snapshot.favicon === null) return;
			try {
				const link = document.querySelector("link[rel*='icon']");
				if (link !== null) link.href = snapshot.favicon;
			} catch (error) { /* detached document */ }
		}

		function unmountPack() {
			const current = mounted;
			mounted = null;
			// Any boot still in flight belongs to a world that no longer exists.
			// Bumping the generation here is what keeps a late mount from landing on
			// top of the pack that replaced it.
			mountSeq += 1;
			if (current === null) {
				plateOwner = null;
				return;
			}
			try {
				if (typeof current.dispose === "function") current.dispose();
			} catch (error) {
				console.error("dsh-easy-style: pack unmount failed", error);
			}
			try { current.api._disposeEffects(); } catch (error) { /* already torn down */ }
			// The layer is the hub's, not the pack's: take it back even when the
			// pack forgot, or when a stale handle refused to remove an adopted node.
			plateOwner = null;
			sweepPlateLayers();
			// Safety net: drop anything the pack left behind by tag, whatever
			// its own disposer did.
			for (const node of document.querySelectorAll("[data-easy-fx]")) node.remove();
			for (const node of document.querySelectorAll("style[data-easy-pack-style]")) node.remove();
			restoreTabIdentity(current.identity);
			const body = document.body;
			if (body !== null && body !== undefined) {
				body.classList.remove("easy-working");
				const strip = [];
				for (const name of body.classList) if (name.indexOf("easy-off-") === 0) strip.push(name);
				for (const name of strip) body.classList.remove(name);
				body.removeAttribute("data-easy-pack");
			}
		}

		async function loadPack(packId) {
			if (packDefs[packId] !== undefined) return packDefs[packId];
			const entry = rosterEntry(packId);
			if (entry === null) throw new Error("未登记的样式包：" + packId);
			// The neutral entry has no chunk by design: it is the hub alone.
			if (entry.chunk === null) {
				const empty = { id: packId, name: entry.name, en: entry.en, tagline: entry.tagline,
					swatches: entry.swatches, groups: [], toggles: [], mount: () => () => {} };
				packDefs[packId] = empty;
				delete packErrors[packId];
				return empty;
			}
			if (typeof require.async !== "function") throw new Error("这个 DSH 构建不支持按需加载样式包。");
			const loaded = await require.async(entry.chunk);
			const def = loaded === null || loaded === undefined ? null : (loaded.default === undefined ? loaded : loaded.default);
			if (def === null || typeof def !== "object") throw new Error("样式包没有导出定义对象。");
			if (typeof def.mount !== "function") throw new Error("样式包缺少 mount()。");
			if (def.id !== packId) throw new Error("样式包 id 不匹配：期望 " + packId + "，得到 " + String(def.id) + "。");
			packDefs[packId] = def;
			delete packErrors[packId];
			ensurePackCfg(packId);
			return def;
		}

		async function mountPack(packId) {
			// One pack at a time. The unmount invalidates any boot of its own; the
			// bump below claims the generation for this one.
			if (mounted !== null) unmountPack();
			mountSeq += 1;
			const seq = mountSeq;
			await loadPack(packId);
			// Replaced while the chunk was loading: this pack belongs to a world that
			// is already gone. Nothing has been installed yet, so there is nothing to
			// undo — returning here is the whole defence.
			if (seq !== mountSeq) return;
			const identity = tabIdentitySnapshot();
			applyPackClasses();
			const api = makePackApi(packId);
			plateOwner = api._plateToken;
			const def = packDefs[packId];
			let dispose = null;
			try {
				dispose = def.mount(api, { theme: themeApi });
			} catch (error) {
				// A pack whose mount throws is not mounted. Roll back whatever it
				// installed before the throw, and leave `mounted` null so the card
				// can offer a retry rather than a permanently dead theme.
				try { api._disposeEffects(); } catch (cleanupError) { /* best effort */ }
				if (plateOwner === api._plateToken) plateOwner = null;
				sweepPlateLayers();
				for (const node of document.querySelectorAll("[data-easy-fx]")) node.remove();
				for (const node of document.querySelectorAll("style[data-easy-pack-style]")) node.remove();
				restoreTabIdentity(identity);
				const body = document.body;
				if (body !== null && body !== undefined) body.removeAttribute("data-easy-pack");
				packErrors[packId] = String((error && error.message) || error).slice(0, 300);
				console.warn("dsh-easy-style: style pack failed to mount", packId, error);
				throw error;
			}
			if (seq !== mountSeq) {
				// A mount slow enough to be overtaken — a pack that awaits its own work
				// — has installed nodes and listeners for a world that moved on. Undo
				// its effects; the structural layers are named, so the next boot adopts
				// them instead of adding more.
				try { api._disposeEffects(); } catch (error) { /* best effort */ }
				try { if (typeof dispose === "function") dispose(); } catch (error) { /* best effort */ }
				if (plateOwner === api._plateToken) plateOwner = null;
				sweepPlateLayers();
				return;
			}
			mounted = { id: packId, def, api, dispose, identity, initialTitle: identity.title };
		}

		async function setActivePack(packId) {
			if (!rosterHas(packId)) return false;
			if (packId === activePackId && mounted !== null) return true;
			unmountPack();
			activePackId = packId;
			cfg.pack = packId;
			saveCfg();
			try {
				await mountPack(packId);
			} catch (error) {
				console.error("dsh-easy-style: pack load failed", error);
				// Keep the failed pack selected so its card stays put with the
				// reason attached; the next click on it retries.
				emitCfg();
				return false;
			}
			emitCfg();
			return true;
		}

		// ── zoom + layout ───────────────────────────────
		// The zoom variables are *declared* in the token skeleton, which lives on
		// `body` (see injectStyles). A custom property set on `html` does not
		// override its own declaration further down the tree, so writing these to
		// documentElement would silently leave every panel at the declared 1.
		// Write them where they are declared.
		function zoomHost() {
			return document.body || document.documentElement;
		}

		function applyZoom() {
			const host = zoomHost();
			if (host === null || host === undefined) return;
			for (const zoom of ZOOMS) {
				const value = clampSpec(zoom, Number(cfg[zoom.key]) || zoom.def);
				host.style.setProperty(zoom.cssVar, String(value / 100));
			}
			syncShellTracks();
			applyRightZoom();
			applyAccountZoom();
		}

		// The right sidebar is not one flat box: the shell gives it a grid
		// column, and the panel itself is an absolutely positioned child of
		// that column, wrapped by a `display: contents` session node (no box at
		// all, so zooming it would do nothing). Scale the panel that paints,
		// and fall back to the column while the panel is not mounted.
		function rightPanelRoot() {
			const col = document.querySelector("[class*='_rightbarCol']");
			if (col === null) return null;
			const box = typeof col.getBoundingClientRect === "function" ? col.getBoundingClientRect() : null;
			if (box !== null && box.width < 2) return null;
			const session = col.querySelector("[data-sidebar-right-session]:not([hidden])");
			if (session !== null && session.firstElementChild !== null) return session.firstElementChild;
			return col;
		}

		function applyRightZoom() {
			const target = rightPanelRoot();
			if (rightZoomNode !== null && rightZoomNode !== target) {
				rightZoomNode.style.removeProperty("zoom");
				rightZoomNode = null;
			}
			if (target === null) return;
			const spec = zoomSpec("zoomRight");
			const factor = (clampSpec(spec, Number(cfg.zoomRight) || spec.def)) / 100;
			if (Math.abs(factor - 1) < 0.001) {
				target.style.removeProperty("zoom");
				rightZoomNode = null;
				return;
			}
			target.style.zoom = String(factor);
			rightZoomNode = target;
		}

		// The account menu is a portalled popover with no stable class, so it is
		// found through the trigger's `aria-expanded` and tagged while open.
		function findAccountMenu() {
			if (accountMenu !== null) {
				if (accountMenu.isConnected !== false) return accountMenu;
				accountMenu = null;
			}
			const tagged = document.querySelector("[data-easy-account-menu]");
			if (tagged !== null) {
				accountMenu = tagged;
				return tagged;
			}
			const trigger = accountTrigger();
			if (trigger === null || trigger.getAttribute("aria-expanded") !== "true") return null;
			const menus = document.querySelectorAll("[role='menu']");
			const last = menus.length === 0 ? null : menus[menus.length - 1];
			if (last === null) return null;
			last.setAttribute("data-easy-account-menu", "");
			accountMenu = last;
			return last;
		}

		function accountTrigger() {
			if (accountTriggerNode !== null) {
				if (accountTriggerNode.isConnected !== false) return accountTriggerNode;
				accountTriggerNode = null;
			}
			for (const button of document.querySelectorAll("button")) {
				const label = String(button.getAttribute("aria-label") || "");
				if (button.getAttribute("aria-haspopup") !== "menu") continue;
				if (label === "账号菜单" || label === "Account menu" || label === "Account Menu") {
					accountTriggerNode = button;
					return button;
				}
			}
			return null;
		}

		function applyAccountZoom() {
			const menu = findAccountMenu();
			if (menu === null) return;
			const spec = zoomSpec("zoomAccount");
			const factor = clampSpec(spec, Number(cfg.zoomAccount) || spec.def) / 100;
			if (Math.abs(factor - 1) < 0.001) {
				menu.style.zoom = "";
				return;
			}
			// The popover is bottom-anchored to the trigger, and `zoom` changes the
			// layout box rather than just the paint, so it grows upward and stays
			// glued to the avatar.
			menu.style.zoom = String(factor);
		}

		// A magnified column is widened track-for-track so it keeps its design
		// width in CSS px. Without this the column would be squeezed to
		// 1/factor and its own layout would reflow —the sidebar footer clipped,
		// the right panel's rows wrapping.
		// The frame's inline template is
		//   `${sidebar}px minmax(min, 1fr) minmax(0px, ${rightbar}px)`
		// so track 1 is a leading px token and track 3 is the last minmax.
		function trackPx(value) {
			const text = value.toFixed(2);
			return (text.endsWith(".00") ? text.slice(0, -3) : text) + "px";
		}

		// The shell owns `grid-template-columns` and always keeps its own inline
		// value there; we only publish a widened copy through `--easy-sidebar-track`
		// and never write to `frame.style`. That is what makes this stateless and
		// repeatable: reading the shell's template each pass yields the same widened
		// result, and dropping the variable restores the shell's own width.
		// The shell keeps at least this much width for the conversation when it
		// solves the columns; the zoom must not violate it.
		const CENTRE_MIN = 400;

		function syncShellTracks() {
			const root = document.documentElement;
			const body = document.body;
			if (root === null || body === null || body === undefined) return;
			const frame = document.querySelector("[class*='_frame']");
			const inline = frame !== null && frame.style !== undefined && frame.style !== null
				? String(frame.style.gridTemplateColumns || "")
				: "";
			let template = inline;
			const sideFactor = clampSpec(zoomSpec("zoomSide"), Number(cfg.zoomSide) || 100) / 100;
			const rightFactor = clampSpec(zoomSpec("zoomRight"), Number(cfg.zoomRight) || 100) / 100;
			// Track 1 —the left sidebar. Read both edges up front: growing either
			// track eats into the conversation, and the shell guarantees it a
			// 400px minimum. Capping keeps a 200% zoom on a narrow window from
			// squeezing the conversation to nothing.
			const head = /^\s*([\d.]+)px\b/.exec(template);
			const tailBase = /minmax\(\s*([\d.]+)px\s*,\s*([\d.]+)px\s*\)\s*$/.exec(template);
			const baseSide = head === null ? 0 : parseFloat(head[1]);
			const baseRight = tailBase === null ? 0 : parseFloat(tailBase[2]);
			const viewport = Number(root.clientWidth) || 0;
			const roomForSide = viewport > 0
				? Math.max(0, viewport - baseRight - CENTRE_MIN)
				: Infinity;
			let sideTrack = baseSide;
			if (head !== null && Math.abs(sideFactor - 1) > 0.001) {
				sideTrack = Math.min(baseSide * sideFactor, roomForSide);
				template = trackPx(sideTrack) + template.slice(head[0].length);
			}
			// Track 3 —the right panel. `minmax(0px, 0px)` means it is closed.
			const tail = /minmax\(\s*([\d.]+)px\s*,\s*([\d.]+)px\s*\)\s*$/.exec(template);
			let rightTrack = baseRight;
			const rightWide = tail !== null && baseRight > 0
				&& frame.getAttribute("data-rightbar-collapsed") === null;
			if (tail !== null && rightWide && Math.abs(rightFactor - 1) > 0.001) {
				// The panel can only grow by taking width from the conversation, so
				// the widened track is capped to what is left after the sidebar and
				// the shell's own centre minimum.
				const sideNow = /^\s*([\d.]+)px\b/.exec(template);
				const sidePx = sideNow === null ? 0 : parseFloat(sideNow[1]);
				const room = viewport > 0 ? Math.max(0, viewport - sidePx - CENTRE_MIN) : Infinity;
				const capped = Math.min(baseRight * rightFactor, room);
				if (capped > baseRight) {
					rightTrack = capped;
					template = template.slice(0, tail.index)
						+ "minmax(" + trackPx(parseFloat(tail[1]) * rightFactor)
						+ ", " + trackPx(capped) + ")";
				}
			}
			// A magnified column moves its border outward; shrinking moves it in.
			// The hit strip is positioned at the shell's own width, so it has to
			// follow in both directions or you would grab empty space at 80%.
			const handleSide = sideTrack - baseSide;
			const handleRight = rightTrack - baseRight;
			if (Math.abs(handleSide) > 0.5) root.style.setProperty("--easy-handle-dx", trackPx(handleSide));
			else root.style.removeProperty("--easy-handle-dx");
			if (Math.abs(handleRight) > 0.5) root.style.setProperty("--easy-handle-dx-right", trackPx(-handleRight));
			else root.style.removeProperty("--easy-handle-dx-right");
			// Nothing changed: drop our override and let the shell's own inline
			// template take over again. (We never write to `frame.style`, so there
			// is nothing to restore there.)
			if (template === inline) {
				root.style.removeProperty("--easy-sidebar-track");
				body.classList.remove("easy-zoom-side");
				return;
			}
			root.style.setProperty("--easy-sidebar-track", template);
			body.classList.add("easy-zoom-side");
		}

		// One-shot probe of the shell selectors this plugin targets. Every
		// selector is tied to a build-hashed class prefix, so a DSH upgrade can
		// silently turn whole features into no-ops; the settings page turns
		// this into a warning strip instead of leaving the user guessing.
		//
		// Only STRUCTURAL anchors belong here. A probe is trusted exactly when
		// its element is on screen whenever a session is open, because the check
		// is a single static `querySelector` and can never tell "renamed" from
		// "not rendered right now".
		//
		// `_notice` is the counter-example that used to live in this list. The
		// composer renders it as `notice?.level === 'info' && <div className={—		// .notice}>` —with no info-level notice the element is not in the DOM
		// at all, not merely hidden. Probing it therefore reported a broken
		// build on every clean startup for a feature that works fine, and a
		// warning that cries wolf once is a warning nobody reads again.
		const SHELL_FRAME_SELECTOR = "[class*='_frame']:has(> [class*='_sidebarCol'])";
		const SHELL_PROBES = [
			// The shell frame, not "any element with `_frame` in its class": the
			// substring matches 21 different names in this build (webpack and V8
			// internals included), so it cannot prove the frame exists. Only the
			// shell frame has a direct `_sidebarCol` child.
			[SHELL_FRAME_SELECTOR, "应用外框"],
			["[class*='_sidebarCol']", "左侧栏"],
			["[class*='_centerCol']", "对话区"],
			["[class*='_rightbarCol']", "右侧栏"],
			["[class*='_composerSeat']", "输入框"],
			["[class*='_scrollBody']", "对话滚动区"]
		];

		// Anchors that only exist for part of a session's life. They are styled
		// the moment they appear (the CSS rule is unconditional), so a missing
		// element here says nothing about the build. Session rows are in this
		// group: the workspace list may have no visible sessions, sit in a
		// collapsed sidebar, or be filtered to an empty result, so a one-shot
		// query at startup/settings-open would cry wolf. Listed for
		// documentation and for the assertion that keeps them out of
		// SHELL_PROBES above.
		const CONDITIONAL_ANCHORS = [
			["_sessionRow", "会话行"],
			["_notice", "通知"],
			["_toast", "Toast"]
		];

		// The build-drift gate. A substring match on `_frame` cannot answer
		// "is the shell mounted" —21 unrelated names satisfy it —so the gate
		// asks for the same frame/sidebar pair the first probe uses.
		const SHELL_GATE = SHELL_FRAME_SELECTOR;

		function checkShell() {
			if (shellState.checked) return;
			if (document.querySelector(SHELL_GATE) === null) return;
			const missing = [];
			for (const probe of SHELL_PROBES) {
				if (document.querySelector(probe[0]) === null) missing.push(probe[1]);
			}
			shellState.checked = true;
			shellState.missing = missing;
			if (missing.length > 0) emitCfg();
		}

		function checkShellNow() {
			shellState.checked = false;
			checkShell();
			if (!shellState.checked) {
				shellState.checked = true;
				shellState.missing = SHELL_PROBES.map((probe) => probe[1]);
			}
			emitCfg();
		}

		function startLayoutWatch() {
			let raf = 0;
			let bound = { frame: null, side: null, right: null, center: null };
			let resizeObserver = null;
			let styleObserver = null;
			const relayout = () => {
				syncShellTracks();
					applyAccountZoom();
				// The right panel is remounted when its tabs change, which drops the
				// inline zoom, so re-apply it on every layout pass.
				applyRightZoom();
				checkShell();
			};
			const schedule = () => {
				if (typeof requestAnimationFrame !== "function") { rebind(); relayout(); return; }
				if (raf !== 0) return;
				raf = requestAnimationFrame(() => { raf = 0; rebind(); relayout(); });
			};
			function rebind() {
				const frame = document.querySelector("[class*='_frame']");
				const side = document.querySelector("[class*='_sidebarCol']");
				const right = document.querySelector("[class*='_rightbarCol']");
				const center = document.querySelector("[class*='_centerCol']");
				if (frame === bound.frame && side === bound.side && right === bound.right && center === bound.center) return;
				if (resizeObserver !== null) { resizeObserver.disconnect(); resizeObserver = null; }
				if (styleObserver !== null) { styleObserver.disconnect(); styleObserver = null; }
				bound = { frame, side, right, center };
				if (typeof ResizeObserver === "function") {
					resizeObserver = new ResizeObserver(schedule);
					if (side !== null) resizeObserver.observe(side);
					if (right !== null) resizeObserver.observe(right);
					if (center !== null) resizeObserver.observe(center);
					if (frame !== null) resizeObserver.observe(frame);
				}
				if (frame !== null) {
					styleObserver = new MutationObserver(schedule);
					styleObserver.observe(frame, { attributes: true, attributeFilter: ["style"] });
				}
			}
			// The account popover is portalled in on click, so the click itself is
			// the signal: re-check on the next frame and once more after the portal
			// has mounted.
			let clickTimer = 0;
			const onClick = () => {
				if (typeof requestAnimationFrame === "function") requestAnimationFrame(applyAccountZoom);
				else applyAccountZoom();
				if (clickTimer !== 0) clearTimeout(clickTimer);
				clickTimer = setTimeout(() => { clickTimer = 0; applyAccountZoom(); }, 60);
			};
			document.addEventListener("click", onClick, true);
			window.addEventListener("resize", schedule);
			const burst = [];
			for (const delay of [0, 120, 400, 1000, 2200, 4000]) {
				burst.push(setTimeout(() => { rebind(); relayout(); }, delay));
			}
			const deadline = Date.now() + 60000;
			const sweep = setInterval(() => {
				if (bound.frame !== null && bound.side !== null && bound.center !== null) return;
				if (Date.now() > deadline) { clearInterval(sweep); return; }
				const before = bound;
				rebind();
				if (bound !== before) relayout();
			}, 2000);
			rebind();
			relayout();
			return () => {
				window.removeEventListener("resize", schedule);
				document.removeEventListener("click", onClick, true);
				if (clickTimer !== 0) clearTimeout(clickTimer);
				for (const id of burst) clearTimeout(id);
				clearInterval(sweep);
				if (resizeObserver !== null) resizeObserver.disconnect();
				if (styleObserver !== null) styleObserver.disconnect();
				if (raf !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
			};
		}

		// ── zoom hint bubble ────────────────────────────
		// One small bubble per panel, in the spirit of Chrome's own zoom
		// indicator: just the value, briefly. The size is two factors —the
		// configured base (`badgeScale`) and the panel's current zoom —so the
		// hint grows and shrinks with the thing it is reporting.
		const ZOOM_HUD = { timer: 0 };

		function badgeBase() {
			return clampSpec(NUM_SPECS.get("badgeScale"), Number(cfg.badgeScale));
		}

		// The bubble always reflects the panel's *current* zoom: a hint created
		// while the panel already sits at 130% must be born at 130%, not at the
		// default and corrected later.
		function paintBadge(node) {
			if (node === null) return;
			const base = badgeBase();
			const zoomKey = node._easyZoomKey;
			let factor = 1;
			if (zoomKey !== undefined) {
				const spec = zoomSpec(zoomKey);
				const value = clampSpec(spec, Number(cfg[zoomKey]) || spec.def);
				factor = value / 100;
			}
			node.style.setProperty("--easy-hint-scale", String((base * factor) / 100));
		}

		function ensureZoomHud(badge) {
			let node = document.getElementById(badge.id);
			if (node !== null) {
				paintBadge(node);
				return node;
			}
			if (document.body === null || document.body === undefined) return null;
			node = document.createElement("div");
			node.id = badge.id;
			node.className = "easy-badge";
			node._easyZoomKey = badge.zoom;
			// A live region announces changed *content*, not its own `aria-label`,
			// so the sentence a screen reader needs lives in a visually hidden
			// child. `role="status"` already implies `aria-live="polite"`.
			node.setAttribute("role", "status");
			const spoken = document.createElement("span");
			spoken.className = "easy-badge-sr";
			spoken.setAttribute("aria-live", "polite");
			spoken.textContent = badge.label + "缩放 100%";
			const num = document.createElement("span");
			num.className = "easy-badge-num";
			num.setAttribute("aria-hidden", "true");
			num.textContent = "100";
			const unit = document.createElement("span");
			unit.className = "easy-badge-unit";
			unit.setAttribute("aria-hidden", "true");
			unit.textContent = "%";
			node.appendChild(num);
			node.appendChild(unit);
			node.appendChild(spoken);
			paintBadge(node);
			document.body.appendChild(node);
			return node;
		}

		function placeZoomHud(badge, node) {
			const panel = badge.place === "chat"
				? document.querySelector("[class*='_centerCol']")
				: (badge.key === "badgeRight" ? rightPanelRoot() : document.querySelector("[class*='_sidebarCol']"));
			if (panel === null) return false;
			const rect = panel.getBoundingClientRect();
			if (rect.width < 2 || rect.height < 2) return false;
			let left = rect.left + rect.width / 2;
			let top = rect.top + rect.height * 0.68;
			if (badge.place === "chat") {
				// Just above the composer: anchor on the input card itself so the
				// readout follows the card rather than the column edge.
				const field = document.querySelector("[class*='_centerCol'] textarea");
				const card = field !== null && typeof field.closest === "function" ? field.closest("[class*='_card']") : null;
				let box = card === null ? null : card.getBoundingClientRect();
				if (box === null || box.width < 2 || box.height < 2) {
					const seat = document.querySelector("[class*='_composerSeat']");
					box = seat === null ? null : seat.getBoundingClientRect();
				}
				if (box !== null && box.width > 2) left = box.left + box.width / 2;
				top = box !== null && box.height > 2 ? box.top - 10 : rect.bottom - 150;
			}
			node.style.left = left.toFixed(1) + "px";
			node.style.top = Math.max(40, top).toFixed(1) + "px";
			node.classList.add(badge.place === "chat" ? "is-chat" : "is-side");
			return true;
		}

		// A hint wider than its panel would hang past the window edge once it
		// scales up, so it is nudged back inside the viewport *after* it is
		// visible: `getBoundingClientRect()` on a `visibility: hidden` node
		// still reports a box, but the scaled transform is not settled until
		// the element is laid out on screen.
		function clampZoomHud(node, anchorLeft, anchorTop) {
			if (node === null || typeof node.getBoundingClientRect !== "function") return;
			const vw = Number(window.innerWidth) || 0;
			const vh = Number(window.innerHeight) || 0;
			if (vw <= 0) return;
			const box = node.getBoundingClientRect();
			if (box.width <= 0 || box.height <= 0) return;
			const margin = 6;
			let shift = 0;
			if (box.left < margin) shift = margin - box.left;
			else if (box.right > vw - margin) shift = vw - margin - box.right;
			if (shift !== 0) node.style.left = (anchorLeft + shift).toFixed(1) + "px";
			// Vertical matters more than horizontal: a chat hint is anchored by
			// its *bottom* edge (`translate(-50%,-100%)`) so it grows upward, and
			// a tall pill over a short window would leave the viewport entirely.
			let drop = 0;
			if (box.top < margin) drop = margin - box.top;
			else if (vh > 0 && box.bottom > vh - margin) drop = vh - margin - box.bottom;
			if (drop !== 0) node.style.top = (anchorTop + drop).toFixed(1) + "px";
		}

		function hideZoomHud(badge) {
			const node = document.getElementById(badge.id);
			if (node !== null) node.classList.remove("is-on");
		}

		function flashZoomHud(zoomKey) {
			const badge = badgeOf(zoomKey);
			if (badge === null) return;
			for (const other of BADGES) if (other.key !== badge.key) hideZoomHud(other);
			if (cfg[BADGE_POWER.key] !== true) { hideZoomHud(badge); return; }
			const node = ensureZoomHud(badge);
			if (node === null) return;
			const value = clampSpec(zoomSpec(zoomKey), Number(cfg[zoomKey]));
			const num = node.querySelector(".easy-badge-num");
			if (num !== null) num.textContent = String(value);
			const spoken = node.querySelector(".easy-badge-sr");
			if (spoken !== null) spoken.textContent = badge.label + "缩放 " + value + "%";
			// Size follows the zoom the user just set, not a stale one.
			paintBadge(node);
			if (!placeZoomHud(badge, node)) return;
			node.classList.add("is-on");
			// Clamp once laid out, so the measurement reflects the scaled size.
			const anchorLeft = parseFloat(node.style.left) || 0;
			const anchorTop = parseFloat(node.style.top) || 0;
			if (typeof requestAnimationFrame === "function") {
				requestAnimationFrame(() => clampZoomHud(node, anchorLeft, anchorTop));
			}
			if (ZOOM_HUD.timer !== 0) clearTimeout(ZOOM_HUD.timer);
			const hold = clampSpec(NUM_SPECS.get("badgeHold"), Number(cfg.badgeHold));
			ZOOM_HUD.timer = setTimeout(() => {
				ZOOM_HUD.timer = 0;
				node.classList.remove("is-on");
			}, hold * 1000);
		}

		function syncHudBadges() {
			for (const badge of BADGES) {
				const node = document.getElementById(badge.id);
				if (node === null) continue;
				paintBadge(node);
				if (cfg[BADGE_POWER.key] !== true) node.classList.remove("is-on");
			}
		}

		function stopZoomHud() {
			if (ZOOM_HUD.timer !== 0) clearTimeout(ZOOM_HUD.timer);
			ZOOM_HUD.timer = 0;
			for (const badge of BADGES) {
				const node = document.getElementById(badge.id);
				if (node !== null) node.remove();
			}
		}

		// Ctrl + wheel over a panel adjusts that panel only. The gesture is
		// accumulated so trackpads (many small deltas) and mice (one 100—20
		// delta per notch) both step at a sane rate.
		function startWheelZoom() {
			const signs = {};
			const onWheel = (event) => {
				if (event === null || event === undefined) return;
				if (event.ctrlKey !== true && event.metaKey !== true) return;
				const target = event.target;
				if (target === null || target === undefined || typeof target.closest !== "function") return;
				let spec = null;
				if (target.closest("[class*='_sidebarCol']") !== null) spec = zoomSpec("zoomSide");
				else if (target.closest("[class*='_rightbarCol']") !== null) spec = zoomSpec("zoomRight");
				else if (target.closest("[class*='_centerCol']") !== null) spec = zoomSpec("zoomChat");
				if (spec === null) return;
				if (event.cancelable !== false) event.preventDefault();
				event.stopPropagation();
				const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
				const delta = event.deltaY * unit;
				if (delta === 0) return;
				const now = typeof event.timeStamp === "number" ? event.timeStamp : Date.now();
				const state = signs[spec.key];
				const fresh = state === undefined || now - state.at > 300 || (state.acc > 0) !== (delta > 0);
				const acc = (fresh ? 0 : state.acc) + delta;
				// One wheel notch in Chromium is deltaY 100: one notch, one step.
				if (Math.abs(acc) < 100) {
					signs[spec.key] = { acc, at: now };
					return;
				}
				signs[spec.key] = { acc: acc > 0 ? acc - 100 : acc + 100, at: now };
				const before = Number(cfg[spec.key]);
				setZoom(spec.key, before + (acc < 0 ? spec.step : -spec.step));
				if (Number(cfg[spec.key]) !== before) flashZoomHud(spec.key);
			};
			window.addEventListener("wheel", onWheel, { passive: false, capture: true });
			return () => window.removeEventListener("wheel", onWheel, { capture: true });
		}

		// ── transcript bottom guard ─────────────────────
		// Upstream parks the viewport above the floor when following rows close
		// (work steps folding at turn end) and its closing measurement mixes a
		// scaled rect with an unzoomed scrollTop, so a zoomed chat pane can
		// settle short of the floor —which reads as "the composer covers the
		// last line". The guard only acts while the reader is following the
		// stream; scrolling further up disarms it until they return.
		// Scroll-follow cadence. Module level, and pure, so the suite can drive the
		// decision instead of grepping for constants — a grep proves the number
		// exists, not that it is used.
		const SETTLE_GAP = 48;
		const IDLE_MS = 260;
		const MAX_WAIT_MS = 200;
		const MIN_GAP_MS = 100;

		// Should the pin run now, and if not, how long to wait?
		//
		//   · nothing pinned within MIN_GAP_MS → run now (the leading edge), so
		//     the first chunk of output is followed immediately;
		//   · change keeps arriving → never postpone past MAX_WAIT_MS, or the
		//     debounce starves and the pin never runs at all;
		//   · otherwise → wait IDLE_MS after the last change.
		//
		// Measured before this: a pure debounce fired ZERO times over three
		// seconds at any mutation interval ≤ IDLE_MS, which is exactly the
		// streaming case.
		function pinDecision(now, lastPinAt, dirtyAt, hasTimer) {
			const coolEnough = now - lastPinAt >= MIN_GAP_MS;
			const overdue = now - dirtyAt >= MAX_WAIT_MS;
			if (coolEnough && (overdue || !hasTimer)) return { run: true, wait: 0 };
			const wait = Math.max(0, Math.min(IDLE_MS, MAX_WAIT_MS - (now - dirtyAt)));
			return { run: false, wait: wait };
		}

		function startBottomGuard() {
			let scroller = null;
			let following = true;
			let timer = null;
			let observer = null;
			let lastPinAt = 0;
			let dirtyAt = 0;

			const floor = () => (scroller === null ? 0 : Math.max(0, scroller.scrollHeight - scroller.clientHeight));

			const pin = () => {
				if (!cfg.pinBottom || scroller === null || !following) return;
				const target = floor();
				if (Math.abs(scroller.scrollTop - target) < 2) { lastPinAt = Date.now(); return; }
				scroller.scrollTop = target;
				lastPinAt = Date.now();
			};

			const onScroll = () => {
				if (scroller === null) return;
				// A programmatic pin lands exactly on the floor; anything further
				// up is the reader's own intent.
				following = floor() - scroller.scrollTop <= SETTLE_GAP;
			};

			const settle = () => {
				if (!cfg.pinBottom || !following || scroller === null) return;
				const now = Date.now();
				if (dirtyAt === 0) dirtyAt = now;
				const decision = pinDecision(now, lastPinAt, dirtyAt, timer !== null);
				if (decision.run === true) {
					if (timer !== null) { clearTimeout(timer); timer = null; }
					pin();
					dirtyAt = 0;
					return;
				}
				if (timer !== null) clearTimeout(timer);
				timer = setTimeout(() => { timer = null; pin(); dirtyAt = 0; }, decision.wait);
			};

			const bind = () => {
				const next = document.querySelector("[class*='_scrollBody']");
				if (next === scroller) return;
				if (scroller !== null) scroller.removeEventListener("scroll", onScroll);
				if (observer !== null) observer.disconnect();
				observer = null;
				scroller = next;
				if (scroller === null) return;
				scroller.addEventListener("scroll", onScroll, { passive: true });
				observer = new MutationObserver(settle);
				observer.observe(scroller, { childList: true, subtree: true, characterData: true });
				following = true;
			};

			const onResize = () => settle();

			bind();
			// The sweep re-binds when the transcript is replaced, and also re-pins:
			// content can grow without any DOM mutation (a row re-measuring
			// itself), and the reader should not be left short.
			const sweep = setInterval(() => {
				bind();
				settle();
			}, 1000);
			const unsubscribe = subscribeCfg(() => {
				following = true;
				settle();
			});
			window.addEventListener("resize", onResize);

			return () => {
				clearInterval(sweep);
				if (timer !== null) clearTimeout(timer);
				unsubscribe();
				window.removeEventListener("resize", onResize);
				if (scroller !== null) scroller.removeEventListener("scroll", onScroll);
				if (observer !== null) observer.disconnect();
			};
		}

		function syncRuntime() {
			applyZoom();
			applyPersonal();
			applyThink();
			applyChatGap();
			applyScrollPad();
			applyUiAlpha();
			syncHudBadges();
			if (mounted !== null) mounted.api._broadcast();
		}

		// Publishes 留白高度 to the stylesheet as one variable plus one gate.
		//
		// The variable is always written (so the stored value survives a toggle of
		// the switch), and the gate is what makes the rule conditional: with
		// 「消息自动贴底」 off the padding must not apply, because without pinning
		// the gap would only make the transcript look like it has a missing row at
		// the bottom.
		function applyScrollPad() {
			const host = zoomHost();
			if (host === null || host === undefined) return;
			const value = clampSpec(SCROLL_PAD, Number(cfg[SCROLL_PAD.key]));
			host.style.setProperty("--easy-scroll-pad", value + "px");
			if (cfg.pinBottom === true) host.setAttribute("data-easy-pin", "on");
			else host.removeAttribute("data-easy-pin");
		}
		// 对话高度 (0.25.0). One variable and no gate: unlike the padding, this
		// gap is meaningful with the pin on OR off — it is the space between the
		// transcript and the input box, and the pin only decides whether the
		// transcript is already against that space.
		function applyChatGap() {
			const host = zoomHost();
			if (host === null || host === undefined) return;
			const value = clampSpec(CHAT_GAP, Number(cfg[CHAT_GAP.key]));
			host.style.setProperty("--easy-chat-gap", value + "px");
		}

		// ── surface tinting (0.35.0) ──
		//
		// The plate's clear rule is one blanket `frame *`, so it also erases the
		// background of every component inside the frame. Three measured criteria put
		// the right ones back and leave the containers alone:
		//
		//   A   border-width > 0, or radius ≥ 16px with area under 30%
		//   B   no `[data-composer-input]` in the frame ⇒ a plugin page is showing
		//   B'  a `_viewArea` wrapper ⇒ a non-chat tab is showing
		//
		// Every write is inline `!important`: a host or plugin `#id` rule beats any
		// class-level selector — measured, even a plain red was overridden.
		const SURFACE_ATTR = "data-easy-surface";
		const SURFACE_TRIGGER_ATTR = "data-easy-trigger";
		const SURFACE_TRIGGER_MATCH = "button[aria-haspopup='dialog'], [role='button'][aria-haspopup='dialog'], a[aria-haspopup='dialog']";
		// Measured: components reached 8% and cards 57%, while the shell columns sat at
		// 74%. 30% is the gap between a card and a column.
		const SURFACE_COMPONENT_SHARE = 0.30;
		const SURFACE_RADIUS_MIN = 16;
		// Areas that must stay as transparent as the conversation column. Measured on
		// a live window: the sidebar's 新会话 button and the plugin page's header bar
		// were all alpha 0.30, because the component rule honours their borders. A
		// surface whose nearest matching ancestor is one of these gets no tint at all.
		// The whale billing widget's own `dshwv-` prefix is included: its transparent
		// fixed root (body child) and inner body were picked up by paintLooseSurfaces,
		// which drew a tinted rounded card behind the whale that the widget never had.
		const SURFACE_YIELD_MATCH = ["newSession", "pageBar", "panelEntry", "dshwv-"];
		// One popup vocabulary for the two jobs in this file that need it: the
		// loose-surface sweep skips any element that is or contains a popup, and the
		// frame's clear rule exempts popups from being blanked. The wallpaper chunk
		// keeps its own copy of the same set — keep the two lists in step.
		const POPUP_HOST_MATCH = [
			"dialog",
			"[role='dialog']",
			"[role='alertdialog']",
			"[aria-modal='true']",
			"[aria-haspopup='dialog']",
			"[popover]",
			"[data-shortcut-modal]"
		].join(", ");
		// Only actual popup surfaces keep their native paint. `aria-haspopup`
		// describes a trigger button, not a popup, so the clear exemption omits it.
		const POPUP_SURFACE_MATCH = POPUP_HOST_MATCH
			.split(", ")
			.filter((sel) => sel !== "[aria-haspopup='dialog']")
			.join(", ");
		const POPUP_HOST_EXEMPT = POPUP_SURFACE_MATCH
			.split(", ")
			.map((sel) => ":not(" + sel + ", " + sel + " *)")
			.join("");
		// The blanket clear is for layout surfaces only. Controls, primary
		// actions, status labels and host tooltips own a foreground that was
		// chosen against their own fill; wiping that fill turns dark text into
		// unreadable text on a transparent/dark surface. Keep this list in step
		// with client.wallpaper.js — both chunks carry the same clear rule.
		// ── control layer (switches) ─────────────────────────────────────
		// The blanket clear erases every child background; the generic surface
		// tint then repaints controls with the dark bg-base and forces a 12px
		// radius. Controls need their own layer: a `data-easy-control="switch"`
		// marker, an inline background that reads the state-aware tokens below,
		// and no generic surface marking. Host ARIA switches and native-checkbox
		// switches (`input + span.*track*`, used by WorkBuddy/Trae/Wallpaper Engine)
		// are the two shapes measured in the installed clients.
		const CONTROL_ATTR = "data-easy-control";
		const CONTROL_SWITCH_MATCH = "[role='switch'], input[type='checkbox'] + span[class*='track']";
		const CONTROL_EXEMPT_MATCH = POPUP_SURFACE_MATCH + ", [class*='lc-']";
		// How strongly the ink layer (keyline, thumb, active glow) follows the
		// slider. The fill stays exactly `--easy-ui-a`; only the legibility strokes
		// use this proportional ink alpha, clamped at 96%.
		const CONTROL_INK_GAIN = 2.8;
		const CONTROL_INK_MAX = 96;
		// P2: once a brand-tinted accent fill is strong enough, the theme primary
		// label no longer contrasts on the real monochrome DSH palette; switch the
		// accent text to the host's inverse foreground at these slider thresholds
		// (dark 45%: primary 4.7 -> inverse 4.5; light 60%: primary 4.5 -> inverse 4.9).
		const CONTROL_ACCENT_FG_DARK_FROM = 45;
		const CONTROL_ACCENT_FG_LIGHT_FROM = 60;
		// Neutral/field tint and danger tint follow the same idea with their own
		// crossover points (measured WCAG ratios on the authentic monochrome palette:
		// dark neutral 50% primary 4.5 / 55% inverse 4.6; light neutral 85% primary
		// 4.6 / 90% inverse 4.6; dark danger 80% primary 4.4 / 85% inverse 4.5).
		const CONTROL_NEUTRAL_FG_DARK_FROM = 55;
		const CONTROL_NEUTRAL_FG_LIGHT_FROM = 90;
		const CONTROL_DANGER_FG_DARK_FROM = 85;
		// Conversation confirmations (question submit/next, approval allow, plan
		// approve) use warning-orange text. The two theme steps keep >=4.5:1 on the
		// real monochrome palette; fills cap so the orange stays legible at any
		// slider value while keylines/halos keep tracking the slider.
		const CONTROL_WARN_FG_DARK = "#ff9c55";
		const CONTROL_WARN_FG_LIGHT = "#9a3412";
		const CONTROL_WARNING_FILL_MAX = 17;
		const CONTROL_APPROVAL_WARM_DARK_GAIN = 1.07;
		const CONTROL_APPROVAL_WARM_LIGHT_GAIN = 0.67;
		const CONTROL_APPROVAL_WARM_MAX = 24;
		// The approval panel/strip get translucent semantic surfaces
		// (15% -> 72% / ~14%).
		const CONTROL_APPROVAL_CARD_GAIN = 4.8;
		// P1-1: non-switch controls on plugin pages (buttons, pressed/selected
		// toggles, fields). Only the center page is classified — `paintSurfaces`
		// records whether a composer input exists, so chat controls are untouched.
		// Class hints are semantic suffixes/infixes that survive CSS-module hashing
		// (`O0EOaW_primary`, `dsm-btn-primary`, `V7pFBG_registryToggle`); anything
		// not positively recognised is left alone (ghost/text buttons stay bare).
		const ACTION_STATE_MATCH = "[aria-pressed], [role='tab'][aria-selected], [role='radio'][aria-checked], [role='checkbox'][aria-checked]";
		const ACTION_GHOST_PATTERN = /ghost|iconbutton|icon-button|_icon(?:$|[^a-z])|textbutton|text-button|linkbutton|link-button|bare|details|guide|versionsummary|close|copy/;
		const ACTION_DANGER_PATTERN = /danger|destructive/;
		const ACTION_ACCENT_PATTERN = /primary|accent|cta/;
		const ACTION_NEUTRAL_PATTERN = /secondary|outline|toolbar|pill|registrytoggle|addbutton|addmore|footaction|move-btn|benefit-btn|solid/;
		const FIELD_INPUT_SKIP = /^(button|submit|reset|checkbox|radio|range|color|file|hidden|image)$/;
		// The approval card is identified by the host's explicit request key, never
		// by a hashed CSS-module class. Its root has a single child (the card), whose
		// first child is the warning strip.
		function approvalSurfaceKind(el) {
			if (typeof el.matches !== "function") return null;
			if (el.matches("[data-approval-key] > :first-child")) return "approval-card";
			if (el.matches("[data-approval-key] > :first-child > :first-child")) return "approval-strip";
			return null;
		}
		function actionControlKind(el) {
			if (typeof el.matches !== "function") return null;
			const tag = String(el.tagName || "").toUpperCase();
			const role = el.getAttribute("role");
			const buttonLike = tag === "BUTTON" || role === "button" || role === "tab" || role === "radio" || role === "checkbox";
			const fieldLike = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
			if (!buttonLike && !fieldLike) return null;
			if (el.matches(CONTROL_SWITCH_MATCH)) return null;
			if (fieldLike) {
				if (tag === "INPUT") {
					const type = String(el.getAttribute("type") || "text").toLowerCase();
					if (FIELD_INPUT_SKIP.test(type)) return "ghost";
				}
				return "field";
			}
			if (el.matches(SURFACE_TRIGGER_MATCH)) return null;
			const cls = String(typeof el.className === "string" ? el.className : "").toLowerCase();
			// Approval allow and the conversation question/plan-review confirm
			// buttons use the host primary Button inside explicit request roots.
			// They stay scoped even if a composer input is present; other dialog
			// primaries keep the ordinary accent tier.
			if (ACTION_ACCENT_PATTERN.test(cls) && typeof el.closest === "function") {
				if (el.closest("[data-approval-key]") !== null) return "approval-allow";
				if (el.closest("[data-question-key], [data-plan-review-key]") !== null) return "warning-primary";
			}
			if (el.matches(ACTION_STATE_MATCH)) return "action-state";
			if (ACTION_GHOST_PATTERN.test(cls)) return "ghost";
			if (ACTION_DANGER_PATTERN.test(cls)) return "action-danger";
			if (ACTION_ACCENT_PATTERN.test(cls)) return "action-accent";
			if (ACTION_NEUTRAL_PATTERN.test(cls)) return "action";
			// Any other button-like element stays bare too: never fall back to the
			// generic card tint/radius just because it happens to have a border.
			return "ghost";
		}
		function surfaceYields(el) {
			let node = el;
			let guard = 0;
			while (node !== null && node !== undefined && guard < 8) {
				// Host-level floating-panel mount containers are transparent full-screen
				// shells (fixed, above the frame). Tinting one paints a veil over the
				// whole app and the pack plate, so neither it nor its subtree qualifies.
				if (typeof node.hasAttribute === "function" && node.hasAttribute("data-dsh-panel-host")) return true;
				if (typeof node.matches === "function" && node.matches("[class*='_viewArea'] .lc-root, [class*='_viewArea'] .lc-root *")) return true;
				if (typeof node.matches === "function" && node.matches("[data-global-panel] .lc-ov-page, [data-global-panel] .lc-ov-page *")) return true;
				if (typeof node.matches === "function" && node.matches("[data-queue-dock], [data-queue-dock] *, [data-code-block-banner], [data-code-block-banner] *, [class*='_bannerWrap'], [class*='_bannerWrap'] *, [data-chat-flow-kind='steering'] *, [data-pending-steering] *, [data-submission-echo] *, [data-chat-flow-kind='user'] [class*='_bubble']")) return true;
				const cls = String(node.className || "");
				for (let i = 0; i < SURFACE_YIELD_MATCH.length; i += 1) {
					if (cls.indexOf(SURFACE_YIELD_MATCH[i]) !== -1) return true;
				}
				node = node.parentElement;
				guard += 1;
			}
			return false;
		}
		
		let SURFACE_CHECKED = new WeakSet();

		function surfaceAlpha(el, style) {
			const cs = style === undefined ? getComputedStyle(el) : style;
			const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(cs.backgroundColor);
			const alpha = m === null ? 1 : (m[4] === undefined ? 1 : parseFloat(m[4]));
			// A background IMAGE counts as painted: the clear rule removes it too, but it
			// is still the author's intent.
			if (cs.backgroundImage !== "none" && alpha === 0) return 1;
			return alpha;
		}
		function surfaceTint() {
			return "color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent)";
		}
		function markSurface(el) {
			if (el === null) return false;
			if (el.getAttribute(CONTROL_ATTR) !== null) return false;
			if (typeof el.matches === "function" && el.matches(CONTROL_SWITCH_MATCH)) return false;
			if (approvalSurfaceKind(el) !== null) return false;
			if (typeof el.matches === "function" && el.matches("[data-easy-account-menu], [data-shortcut-modal='settings']")) return false;
			if (typeof el.hasAttribute === "function" && el.hasAttribute("data-dsh-panel-host")) return false;
			if (typeof el.matches === "function" && el.matches("[class*='_viewArea'] .lc-root, [class*='_viewArea'] .lc-root *")) return false;
			if (typeof el.matches === "function" && el.matches("[data-global-panel] .lc-ov-page, [data-global-panel] .lc-ov-page *")) return false;
			if (typeof el.matches === "function" && el.matches("[class*='_viewArea'], [class*='_viewArea'] > *")) return false;
			if (el.getAttribute(SURFACE_ATTR) !== null) return false;
			el.setAttribute(SURFACE_ATTR, "on");
			el.style.setProperty("background-color", surfaceTint(), "important");
			return true;
		}
		function markControlSwitch(el) {
			if (el === null || el.getAttribute(CONTROL_ATTR) !== null) return false;
			el.setAttribute(CONTROL_ATTR, "switch");
			el.style.setProperty("background-color", "var(--easy-ctl-fill)", "important");
			const kids = el.children;
			if (kids !== undefined && kids !== null) {
				for (let i = 0; i < kids.length; i += 1) {
					const kid = kids[i];
					if (kid === null || kid === undefined || kid.nodeType !== 1) continue;
					if (kid.getAttribute(CONTROL_ATTR) !== null) continue;
					kid.setAttribute(CONTROL_ATTR, "switch-thumb");
					kid.style.setProperty("background-color", "var(--easy-ctl-thumb)", "important");
				}
			}
			return true;
		}
		function markActionControl(el, kind) {
			if (el === null || el.getAttribute(CONTROL_ATTR) !== null) return false;
			el.setAttribute(CONTROL_ATTR, kind);
			el.style.setProperty("background-color", "var(--easy-ctl-fill)", "important");
			return true;
		}
		function cardLikeButton(el) {
			if (el === null || el === undefined || typeof el.getBoundingClientRect !== "function") return false;
			const tag = String(el.tagName || "").toUpperCase();
			const role = typeof el.getAttribute === "function" ? el.getAttribute("role") : null;
			if (tag !== "BUTTON" && role !== "button") return false;
			// A card is a block-sized clickable region with more than one content
			// block; chips, tabs, icon buttons and short action buttons stay controls.
			const kids = el.children;
			if (kids === null || kids === undefined || kids.length < 2) return false;
			const box = el.getBoundingClientRect();
			if (box === null || box === undefined) return false;
			return box.width >= 160 && box.height >= 40;
		}
		function markTriggerSurface(el) {
			if (el === null || el.getAttribute(SURFACE_TRIGGER_ATTR) === "on") return false;
			el.setAttribute(SURFACE_TRIGGER_ATTR, "on");
			el.style.setProperty("background-color", surfaceTint(), "important");
			return true;
		}
		function releaseSurfaces() {
			const marked = document.querySelectorAll("[" + SURFACE_ATTR + "]");
			for (let i = 0; i < marked.length; i += 1) {
				marked[i].removeAttribute(SURFACE_ATTR);
				marked[i].style.removeProperty("background-color");
			}
			const triggers = document.querySelectorAll("[" + SURFACE_TRIGGER_ATTR + "]");
			for (let i = 0; i < triggers.length; i += 1) {
				triggers[i].removeAttribute(SURFACE_TRIGGER_ATTR);
				triggers[i].style.removeProperty("background-color");
			}
			const controls = document.querySelectorAll("[" + CONTROL_ATTR + "]");
			for (let i = 0; i < controls.length; i += 1) {
				controls[i].removeAttribute(CONTROL_ATTR);
				controls[i].style.removeProperty("background-color");
			}
			SURFACE_CHECKED = new WeakSet();
		}

		const SURFACE_SCAN = { timer: 0, idle: false, dirty: false, active: false, observer: null, lastAt: 0, onVisibility: null, onResize: null, work: null };
		const SURFACE_MIN_GAP_MS = 800;

		function cancelSurfaceScan() {
			if (SURFACE_SCAN.timer === 0) return;
			if (SURFACE_SCAN.idle && typeof cancelIdleCallback === "function") cancelIdleCallback(SURFACE_SCAN.timer);
			else clearTimeout(SURFACE_SCAN.timer);
			SURFACE_SCAN.timer = 0;
			SURFACE_SCAN.idle = false;
		}

		function scheduleSurfaceContinuation() {
			const scan = SURFACE_SCAN;
			if (!scan.active || scan.timer !== 0) return;
			if (typeof document === "undefined" || document === null || document.hidden === true) return;
			if (typeof requestIdleCallback === "function") {
				scan.idle = true;
				scan.timer = requestIdleCallback(runSurfaceScan, { timeout: 80 });
			} else {
				scan.idle = false;
				scan.timer = setTimeout(runSurfaceScan, 0);
			}
		}

		function scheduleSurfaceScan() {
			const scan = SURFACE_SCAN;
			if (!scan.active || !scan.dirty || scan.timer !== 0) return;
			if (typeof document === "undefined" || document === null || document.hidden === true) return;
			scan.timer = setTimeout(runSurfaceScan, Math.max(0, SURFACE_MIN_GAP_MS - (Date.now() - scan.lastAt)));
		}

		function markSurfacesDirty() {
			if (!SURFACE_SCAN.active) return;
			SURFACE_SCAN.dirty = true;
			scheduleSurfaceScan();
		}

		function runSurfaceScan() {
			const scan = SURFACE_SCAN;
			scan.timer = 0;
			scan.idle = false;
			if (!scan.active) return;
			if (scan.work === null && !scan.dirty) return;
			if (typeof document !== "undefined" && document !== null && document.hidden === true) return;
			if (scan.work === null) scan.dirty = false;
			scan.lastAt = Date.now();
			let complete = false;
			try {
				complete = paintSurfaces();
			} catch (error) {
				SURFACE_CHECKED = new WeakSet();
				scan.work = null;
				scan.dirty = true;
			}
			if (!complete) { scheduleSurfaceContinuation(); return; }
			if (scan.dirty) scheduleSurfaceScan();
		}

		function invalidateSurfaceTarget(target, deep) {
			if (target === null || target === undefined || target.nodeType !== 1) return;
			SURFACE_CHECKED.delete(target);
			if (deep !== true || typeof target.querySelectorAll !== "function") return;
			const descendants = target.querySelectorAll("*");
			for (let i = 0; i < descendants.length; i += 1) SURFACE_CHECKED.delete(descendants[i]);
		}

		function surfaceRecordsRelevant(records) {
			let relevant = false;
			for (let i = 0; i < records.length; i += 1) {
				const record = records[i];
				if (record.type === "attributes") {
					const target = record.target;
					if (record.attributeName === "style" && target !== null && target !== undefined
						&& typeof target.hasAttribute === "function"
						&& (target.hasAttribute(SURFACE_ATTR) || target.hasAttribute(CONTROL_ATTR))) continue;
					if (record.attributeName === "srcdoc" && target !== null && target !== undefined
						&& typeof target.getAttribute === "function") {
						const doc = target.getAttribute("srcdoc");
						if (typeof doc === "string" && doc.indexOf("data-easy-viz-card=") !== -1) continue;
					}
					relevant = true;
					invalidateSurfaceTarget(target, record.attributeName !== "style");
				} else if (record.type === "childList") {
					relevant = true;
				}
			}
			return relevant;
		}

		function startSurfaceSweep() {
			const scan = SURFACE_SCAN;
			if (scan.active) return;
			scan.active = true;
			scan.dirty = true;
			scan.lastAt = 0;
			scan.work = null;
			SURFACE_CHECKED = new WeakSet();
			if (typeof MutationObserver === "function" && typeof document !== "undefined" && document !== null && document.body !== null) {
				scan.observer = new MutationObserver((records) => {
					if (scan.active && surfaceRecordsRelevant(records)) markSurfacesDirty();
				});
				scan.observer.observe(document.body, {
					subtree: true,
					childList: true,
					attributes: true,
					attributeFilter: ["class", "style", "hidden", "aria-hidden", "data-state", "aria-haspopup", "srcdoc"]
				});
			}
			scan.onVisibility = () => {
				if (!scan.active) return;
				if (document.hidden === true) cancelSurfaceScan();
				else { SURFACE_CHECKED = new WeakSet(); scan.work = null; markSurfacesDirty(); }
			};
			scan.onResize = () => { SURFACE_CHECKED = new WeakSet(); scan.work = null; markSurfacesDirty(); };
			if (typeof document !== "undefined" && document !== null && typeof document.addEventListener === "function") {
				document.addEventListener("visibilitychange", scan.onVisibility);
			}
			if (typeof window !== "undefined" && window !== null && typeof window.addEventListener === "function") {
				window.addEventListener("resize", scan.onResize);
			}
			scheduleSurfaceScan();
		}

		function stopSurfaceSweep(release) {
			const scan = SURFACE_SCAN;
			scan.active = false;
			scan.dirty = false;
			cancelSurfaceScan();
			if (scan.observer !== null) {
				scan.observer.disconnect();
				scan.observer = null;
			}
			if (scan.onVisibility !== null && typeof document !== "undefined" && document !== null && typeof document.removeEventListener === "function") {
				document.removeEventListener("visibilitychange", scan.onVisibility);
			}
			if (scan.onResize !== null && typeof window !== "undefined" && window !== null && typeof window.removeEventListener === "function") {
				window.removeEventListener("resize", scan.onResize);
			}
			scan.onVisibility = null;
			scan.onResize = null;
			scan.lastAt = 0;
			scan.work = null;
			SURFACE_CHECKED = new WeakSet();
			if (release === true && typeof document !== "undefined" && document !== null) releaseSurfaces();
		}
		
		// A — components and cards inside the frame.
		function paintFrameComponents(frame) {
			const scan = SURFACE_SCAN;
			const vw = window.innerWidth;
			const vh = window.innerHeight;
			if (!(vw > 0) || !(vh > 0)) { scan.work = null; return true; }
			let work = scan.work;
			if (work === null || work.frame !== frame || frame.isConnected === false) {
				work = { frame, nodes: frame.querySelectorAll("*"), index: 0, viewArea: vw * vh,
					pluginPage: typeof frame.querySelector === "function" && frame.querySelector("[data-composer-input]") === null };
				scan.work = work;
			}
			const nodes = work.nodes;
			const viewArea = work.viewArea;
			const clock = () => (typeof performance !== "undefined" && performance !== null && typeof performance.now === "function")
				? performance.now() : Date.now();
			const started = clock();
			const first = work.index;
			const candidates = [];
			while (work.index < nodes.length) {
				if (work.index > first && (work.index & 15) === 0 && clock() - started >= 4) break;
				const el = nodes[work.index];
				work.index += 1;
				if (el.getAttribute(SURFACE_ATTR) !== null) continue;
				if (el.getAttribute(CONTROL_ATTR) !== null) continue;
				if (SURFACE_CHECKED.has(el)) continue;
				if (el.getAttribute(SURFACE_TRIGGER_ATTR) === "on") {
					el.removeAttribute(SURFACE_TRIGGER_ATTR);
					el.style.removeProperty("background-color");
				}
				// Switches get their own layer before any layout/style read: no
				// getComputedStyle, no generic tint, no forced 12px radius.
				const control = typeof el.matches === "function" && el.matches(CONTROL_SWITCH_MATCH)
					&& (typeof el.closest !== "function" || el.closest(CONTROL_EXEMPT_MATCH) === null);
				if (control) {
					SURFACE_CHECKED.add(el);
					candidates.push({ el, control: true });
					continue;
				}
				// Approval card/strip: restore their own translucent semantic surfaces
				// instead of letting the generic card tint flatten them.
				const approvalSurface = approvalSurfaceKind(el);
				if (approvalSurface !== null) {
					SURFACE_CHECKED.add(el);
					candidates.push({ el, action: approvalSurface });
					continue;
				}
				// P1-1 action controls: on plugin pages, or inside an approval card
				// (which may unmount the composer input), never inside a popup or the
				// chart package. Fields ride the same semantic pass.
				const exempt = typeof el.closest !== "function" || el.closest(CONTROL_EXEMPT_MATCH) === null;
				const inConfirmDialog = typeof el.closest === "function"
					&& el.closest("[data-approval-key], [data-question-key], [data-plan-review-key]") !== null;
				const action = (work.pluginPage === true || inConfirmDialog) && exempt
					? actionControlKind(el) : null;
				const actionCard = action === "ghost" && work.pluginPage === true
					&& !ACTION_GHOST_PATTERN.test(String(typeof el.className === "string" ? el.className : "").toLowerCase())
					&& cardLikeButton(el);
				if (action !== null && !actionCard) {
					SURFACE_CHECKED.add(el);
					if (action !== "ghost") candidates.push({ el, action });
					continue;
				}
				const trigger = typeof el.matches === "function" && el.matches(SURFACE_TRIGGER_MATCH)
					&& (typeof el.closest !== "function" || el.closest(POPUP_SURFACE_MATCH) === null);
				const cs = getComputedStyle(el);
				SURFACE_CHECKED.add(el);
				if (cs.display === "none" || cs.visibility === "hidden") continue;
				const r = el.getBoundingClientRect();
				if (!trigger && (r.width < 24 || r.height < 24)) continue;
				if (surfaceYields(el)) continue;
				if (!trigger && surfaceAlpha(el, cs) > 0.05) continue;
				const border = parseFloat(cs.borderTopWidth) || 0;
				const radius = parseFloat(cs.borderTopLeftRadius) || 0;
				const area = (r.width * r.height) / viewArea;
				const qualifies = trigger || border > 0
					|| (radius >= SURFACE_RADIUS_MIN && area < SURFACE_COMPONENT_SHARE);
				if (!qualifies) continue;
				candidates.push({ el, trigger });
			}
			for (let i = 0; i < candidates.length; i += 1) {
				const candidate = candidates[i];
				if (candidate.control) markControlSwitch(candidate.el);
				else if (candidate.action) markActionControl(candidate.el, candidate.action);
				else if (candidate.trigger) markTriggerSurface(candidate.el);
				else markSurface(candidate.el);
			}
			if (work.index < nodes.length) return false;
			scan.work = null;
			return true;
		}

		// B' — conversation view tab pages. Their root must stay transparent so
		// the frame clear rule lets the active pack plate layer show through at
		// the pack's own paperOpacity / plateOpacity; calling markSurface here
		// used to overlay the generic --easy-ui-a tint and hide that plate.
		// New tab roots mounted later are protected by markSurface's selector.
		function paintViewArea(frame) {
			const view = frame.querySelector("[class*='_viewArea']");
			if (view === null) return;
			const kids = view.children;
			for (let i = 0; i < kids.length; i += 1) {
				const kid = kids[i];
				SURFACE_CHECKED.add(kid);
				if (kid.getAttribute(SURFACE_ATTR) !== null) {
					kid.removeAttribute(SURFACE_ATTR);
					kid.style.removeProperty("background-color");
				}
			}
		}
		
		// Layers that float over the shell: plugin panels mounted straight under
		// `body`, or one level deeper. A box qualifies only when it paints nothing
		// itself, is transparent, is fixed/absolute, large enough to hold content,
		// and carries text. Two levels are walked (body's children and grandchildren);
		// a full-screen box with no text is left alone. Containers in
		// SURFACE_YIELD_MATCH (new-session, plugin page header, panel entry, whale
		// billing widget) are skipped before any of this.
		function paintLooseSurfaces() {
			// A popup backdrop is not a loose surface. The settings overlay was picked
			// up here and got an inline `background-color … !important` tint of
			// `--easy-ui-a`; inline-important beats every stylesheet clear, which is
			// why the dialog kept a dim slab around it. Skip anything that is or
			// contains a popup — the same shared list the frame's clear rule exempts.
			const consider = (top) => {
				if (top.nodeType !== 1) return;
				if (top.id && top.id.indexOf("easy-") === 0) return;
				if (top.matches(POPUP_HOST_MATCH) || top.querySelector(POPUP_HOST_MATCH) !== null) return;
				if (surfaceYields(top)) return;
				if (/^(SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(top.tagName)) return;
				const cs = getComputedStyle(top);
				if (cs.display === "none" || cs.visibility === "hidden") return;
				if (cs.position !== "fixed" && cs.position !== "absolute") return;
				const r = top.getBoundingClientRect();
				if (r.width < 120 || r.height < 60) return;
				// The ancestor chain is NOT consulted: `html` carries the browser's default
				// opaque background, so "something is painted behind this" was always true
				// and every candidate got excluded.
				if (surfaceAlpha(top) > 0.05) return;
				if (String(top.textContent || "").trim().length < 4) return;
				markSurface(top);
			};
			const kids = document.body.children;
			for (let i = 0; i < kids.length; i += 1) {
				consider(kids[i]);
				const grand = kids[i].children;
				for (let j = 0; j < grand.length; j += 1) consider(grand[j]);
			}
		}
		
		// dsh-visualize's 卡片风格 previews render inside sandboxed srcdoc iframes
		// whose theme palette is read once from document.body. The default Whale
		// style has no card override, so its preview card uses the native opaque
		// host layer inside the frame. While the Visualize section is open inside
		// the settings dialog, rewrite only those Whale preview docs to use the
		// same fixed translucent pack material as the surrounding settings page.
		// This never touches chat cards, other tabs, or other iframe documents.
		function patchVisualizePreviews() {
			if (typeof document === "undefined" || document === null || document.body === null) return;
			const pack = document.body.getAttribute("data-easy-pack");
			if (pack === null || pack === undefined || pack === "none") return;
			const panel = document.querySelector("[data-shortcut-modal='settings']");
			if (panel === null) return;
			const base = getComputedStyle(panel).getPropertyValue("--easy-surface-base").trim();
			if (base === "") return;
			const frames = panel.querySelectorAll("iframe[srcdoc]");
			for (let i = 0; i < frames.length; i += 1) {
				const frame = frames[i];
				const doc = frame.getAttribute("srcdoc");
				if (typeof doc !== "string" || doc.indexOf('var STYLE = "whale"') === -1) continue;
				const marker = 'data-easy-viz-card="' + base + '"';
				if (doc.indexOf(marker) !== -1) continue;
				if (doc.indexOf("data-easy-viz-card=") === -1 || typeof frame.__easyVizSource !== "string") frame.__easyVizSource = doc;
				const source = frame.__easyVizSource;
				const style = '<style ' + marker + '>:root{--dsh-viz-card: color-mix(in srgb, ' + base + ' 46%, transparent) !important;} .card{background: color-mix(in srgb, ' + base + ' 46%, transparent) !important;}</style>';
				const next = source.indexOf("</head>") !== -1 ? source.replace("</head>", style + "</head>") : style + source;
				frame.setAttribute("srcdoc", next);
			}
		}

		function paintSurfaces() {
			if (typeof document === "undefined" || document === null) return true;
			if (typeof getComputedStyle !== "function") return true;
			const on = document.body !== null && document.body.getAttribute("data-easy-ui") === "on";
			if (!on) { releaseSurfaces(); return true; }
			patchVisualizePreviews();
			const frame = document.querySelector(SHELL_FRAME_SELECTOR);
			const continuing = SURFACE_SCAN.work !== null && frame !== null && SURFACE_SCAN.work.frame === frame;
			if (!continuing) {
				paintLooseSurfaces();
				if (frame === null) { SURFACE_SCAN.work = null; return true; }
				paintViewArea(frame);
			}
			return paintFrameComponents(frame);
		}

		// 界面不透明度 (0.25.0). Two variables because the stylesheet has two
		// consumers: `color-mix()` wants the percentage, the `rgba()` fallback
		// wants the fraction. Writing both from one place means an engine without
		// `color-mix` still lands on the same number.
		//
		// `data-easy-ui` gates the stylesheet rule. At 100% the row means "no
		// tint", so the attribute goes away and the frame is exactly what the
		// host paints — the same "off means not injected" rule the rest of the
		// console follows.
		function applyUiAlpha() {
			const host = zoomHost();
			if (host === null || host === undefined) return;
			const value = clampSpec(UI_ALPHA, Number(cfg[UI_ALPHA.key]));
			host.style.setProperty("--easy-ui-a", value + "%");
			host.style.setProperty("--easy-ui-frac", String(value / 100));
			host.style.setProperty("--easy-ctl-ink-a", Math.min(CONTROL_INK_MAX, Math.round(value * CONTROL_INK_GAIN)) + "%");
			const darkTheme = typeof host.hasAttribute === "function" && host.hasAttribute("data-ds-dark-theme");
			const accentFrom = darkTheme ? CONTROL_ACCENT_FG_DARK_FROM : CONTROL_ACCENT_FG_LIGHT_FROM;
			const neutralFrom = darkTheme ? CONTROL_NEUTRAL_FG_DARK_FROM : CONTROL_NEUTRAL_FG_LIGHT_FROM;
			const dangerFrom = darkTheme ? CONTROL_DANGER_FG_DARK_FROM : 101;
			const fgPrimary = "var(--dsw-alias-label-primary, #f2f4f8)";
			const fgInverse = "var(--dsw-alias-label-primary-foreground, #0f1115)";
			host.style.setProperty("--easy-ctl-accent-fg", value >= accentFrom ? fgInverse : fgPrimary);
			host.style.setProperty("--easy-ctl-neutral-fg", value >= neutralFrom ? fgInverse : fgPrimary);
			host.style.setProperty("--easy-ctl-danger-fg", value >= dangerFrom ? fgInverse : fgPrimary);
			// Warning-orange confirmations (scheme B): theme-aware orange text plus
			// fill caps that keep >=4.5:1 at every slider value. The outline/glow
			// ink above still follows the raw slider.
			host.style.setProperty("--easy-ctl-warn-fg", darkTheme ? CONTROL_WARN_FG_DARK : CONTROL_WARN_FG_LIGHT);
			host.style.setProperty("--easy-ctl-warning-fill-a", Math.min(CONTROL_WARNING_FILL_MAX, Math.round(value)) + "%");
			const approvalWarmGain = darkTheme ? CONTROL_APPROVAL_WARM_DARK_GAIN : CONTROL_APPROVAL_WARM_LIGHT_GAIN;
			host.style.setProperty("--easy-ctl-approval-warm-a", Math.min(CONTROL_APPROVAL_WARM_MAX, Math.round(value * approvalWarmGain)) + "%");
			const approvalCardA = Math.min(100, Math.round(value * CONTROL_APPROVAL_CARD_GAIN));
			host.style.setProperty("--easy-ctl-approval-card-a", approvalCardA + "%");
			if (value < 100) {
				host.setAttribute("data-easy-ui", "on");
				if (!SURFACE_SCAN.active) startSurfaceSweep();
			} else {
				host.removeAttribute("data-easy-ui");
				stopSurfaceSweep(true);
			}
		}


		// "Is the agent generating right now" is host state, not a character
		// trait: every pack would otherwise re-poll the same node. The hub owns
		// the one observer and publishes `body.easy-working` plus
		// `api.working()`; a character only decides what that *looks* like.
		const WORKING = { on: false };
		let WORKING_REFRESH = null;
		function startWorkingWatch() {
			let active = true;
			let timer = 0;
			let observer = null;
			let raf = 0;
			let rafIsTimeout = false;
			const probe = () => {
				const row = document.querySelector("[data-chat-running]");
				return row !== null && row.getAttribute("data-holding") === null;
			};
			const apply = (next) => {
				if (next === WORKING.on) return;
				WORKING.on = next;
				const body = document.body;
				if (body !== null && body !== undefined) body.classList.toggle("easy-working", next);
				if (mounted !== null) mounted.api._broadcast();
				if (THINK_WAKE !== null) THINK_WAKE(next);
			};
			const stopTimer = () => {
				if (timer !== 0) clearInterval(timer);
				timer = 0;
			};
			const startTimer = () => {
				if (timer !== 0 || !active || document.hidden === true) return;
				timer = setInterval(refresh, 1000);
			};
			const disconnectObserver = () => {
				if (observer === null) return;
				observer.disconnect();
				observer = null;
			};
			const cancelScheduled = () => {
				if (raf === 0) return;
				if (rafIsTimeout) clearTimeout(raf);
				else if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
				raf = 0;
			};
			const refresh = () => {
				if (!active) return;
				const next = probe();
				apply(next);
				if (document.hidden === true) { stopTimer(); disconnectObserver(); return; }
				if (next) {
					disconnectObserver();
					startTimer();
				} else {
					stopTimer();
					if (observer === null && typeof MutationObserver === "function") {
						const target = document.body !== null && document.body !== undefined ? document.body : document.documentElement;
						if (target !== null && target !== undefined) {
							observer = new MutationObserver(schedule);
							observer.observe(target, {
								subtree: true,
								childList: true,
								attributes: true,
								attributeFilter: ["data-chat-running", "data-holding"]
							});
						}
					} else if (observer === null) startTimer();
				}
			};
			const schedule = () => {
				if (!active || raf !== 0 || document.hidden === true) return;
				if (typeof requestAnimationFrame === "function") {
					rafIsTimeout = false;
					raf = requestAnimationFrame(() => { raf = 0; refresh(); });
				} else {
					rafIsTimeout = true;
					raf = setTimeout(() => { raf = 0; refresh(); }, 16);
				}
			};
			const onVisibility = () => {
				if (document.hidden === true) {
					stopTimer();
					disconnectObserver();
					cancelScheduled();
				} else refresh();
			};
			WORKING_REFRESH = refresh;
			document.addEventListener("visibilitychange", onVisibility);
			refresh();
			return () => {
				active = false;
				stopTimer();
				disconnectObserver();
				cancelScheduled();
				document.removeEventListener("visibilitychange", onVisibility);
				if (WORKING_REFRESH === refresh) WORKING_REFRESH = null;
				WORKING.on = false;
				const body = document.body;
				if (body !== null && body !== undefined) body.classList.remove("easy-working");
			};
		}

		// A stable identity for one wallpaper entry: its name plus where it came
		// from. Two sources can legitimately contain a file of the same name
		// (`第1集.mp4` in a local folder and in a Workshop project), so the name
		// alone is ambiguous; the origin disambiguates without depending on a
		// token that changes.
		function entryKey(entry) {
			if (entry === null || entry === undefined) return "";
			const name = typeof entry.name === "string" ? entry.name : "";
			const origin = typeof entry.origin === "string" ? entry.origin : "";
			return origin === "" ? name : origin + ":" + name;
		}

		// Entries explicitly removed from the library. Tokens are path-derived
		// and survive a re-scan, so they are the right identity here; a name can
		// collide across folders. The two sources are kept apart so clearing one
		// source does not silently resurrect removed entries from the other.
		function normalizeWallHidden(stored) {
			const out = { v: 1, folder: [], we: [] };
			if (stored === null || typeof stored !== "object" || Array.isArray(stored)) return out;
			for (const source of ["folder", "we"]) {
				const raw = Array.isArray(stored[source]) ? stored[source] : [];
				const seen = new Set();
				for (const token of raw) {
					if (typeof token !== "string" || token === "" || seen.has(token)) continue;
					seen.add(token);
					out[source].push(token);
				}
			}
			return out;
		}

		function readWallHidden() {
			return normalizeWallHidden(readJson(WALL_HIDDEN_KEY));
		}

		function writeWallHidden(next) {
			const normalized = normalizeWallHidden(next);
			writeJson(WALL_HIDDEN_KEY, normalized);
			return normalized;
		}

		function wallHiddenSource(entry) {
			return entry !== null && entry !== undefined && entry.origin === "we" ? "we" : "folder";
		}

		function filterWallHidden(entries, hidden) {
			if (hidden === null || hidden === undefined) return entries;
			const removed = new Set(hidden.folder.concat(hidden.we));
			if (removed.size === 0) return entries;
			return entries.filter((entry) => !removed.has(entry.token));
		}

		// ── rotation lists ──────────────────────────────
		//
		// Stored shape:
		//
		//   { v: 1, activeId: "all", lists: [
		//       { id: "all", name: "全部壁纸", mode: "all", items: [],
		//         order: "source", over: {}, createdAt, updatedAt },
		//       { id: "l_...", name: "夜间", mode: "picked",
		//         items: ["we:重庆2100", "folder:雨夜巷道.mp4"], order: "manual",
		//         over: { interval: 300 }, createdAt, updatedAt }
		//   ] }
		//
		// `mode: "all"` follows whatever the scanner currently finds; `mode:
		// "picked"` holds explicit keys. Keeping both under one type is what lets
		// the dropdown offer one entry that can never go stale.
		// ── playback tuning ─────────────────────────────
		//
		// The seven intervals the panel offers, in seconds. The stored value may
		// be anything a 0.9.4 slider produced (5–86400); those are kept and shown
		// as 「自定义」. Rewriting them silently would move a user's wallpaper
		// schedule without a click.
		const INTERVAL_STEPS = [60, 300, 600, 900, 1800, 3600, 7200];
		const FX_VALUES = ["cut", "fade", "dip", "zoom", "slide", "wipe", "iris"];
		const FX_MS_MIN = 500;
		const FX_MS_MAX = 5000;
		const FX_MS_STEP = 100;
		const FX_BASE_VALUES = ["black", "white", "page"];

		// Which keys a list may override. Everything else stays global — a list
		// that could override `dir` or `sound` would make the panel lie about
		// what a neighbouring control does.
		const TUNING_KEYS = ["interval", "advance", "play", "fx", "fxMs", "fxPerf", "fxBase"];

		// Labels for the seven transitions. Kept next to the whitelist above so a
		// new effect cannot be added to one and forgotten in the other.
		const FX_LABELS = {
			cut: "硬切",
			fade: "交叉淡化",
			dip: "叠化",
			zoom: "缩放",
			slide: "推拉",
			wipe: "擦除",
			iris: "羽化"
		};
		const FX_LIST = ["cut", "fade", "dip", "zoom", "slide", "wipe", "iris"];

		function clampInterval(n) {
			const v = Number(n);
			if (!isFinite(v) || v <= 0) return 60;
			return Math.max(5, Math.min(86400, Math.round(v)));
		}

		function clampFxMs(n) {
			const v = Number(n);
			if (!isFinite(v)) return 1500;
			const stepped = Math.round(v / FX_MS_STEP) * FX_MS_STEP;
			return Math.max(FX_MS_MIN, Math.min(FX_MS_MAX, stepped));
		}

		// A list's `over` block, validated key by key. An unknown key is DROPPED
		// rather than preserved: `over` is copied onto the runtime's config
		// wholesale, so an unrecognised key there would ride along as a real
		// setting.
		function normalizeTuning(over) {
			const out = {};
			if (over === null || over === undefined || typeof over !== "object" || Array.isArray(over)) return out;
			if (over.interval !== undefined) out.interval = clampInterval(over.interval);
			if (over.advance === "time" || over.advance === "onEnd") out.advance = over.advance;
			if (over.play === "seq" || over.play === "shuffle") out.play = over.play;
			if (FX_VALUES.indexOf(over.fx) !== -1) out.fx = over.fx;
			if (over.fxMs !== undefined) out.fxMs = clampFxMs(over.fxMs);
			if (over.fxPerf === "perf" || over.fxPerf === "quality") out.fxPerf = over.fxPerf;
			if (FX_BASE_VALUES.indexOf(over.fxBase) !== -1) out.fxBase = over.fxBase;
			return out;
		}

		// 单次 retired. A stored `mode` is still read so an upgrade does not
		// silently switch a user's 单次 list to looping, but `once` maps to `seq`
		// — the closest behaviour that still exists, and the one the panel now
		// offers.
		function resolvePlay(cfg) {
			const stored = String(cfg.play === undefined ? "" : cfg.play);
			if (stored === "shuffle") return "shuffle";
			if (stored === "seq") return "seq";
			const legacy = String(cfg.mode === undefined ? "" : cfg.mode);
			if (legacy === "shuffle") return "shuffle";
			if (cfg.shuffle === true) return "shuffle";
			return "seq";
		}

		// The settings that actually drive the runtime: global defaults with the
		// active list's `over` laid on top.
		//
		// This is the one place list-level config is resolved. The runtime gets
		// flat fields and knows nothing about lists, which is what lets the rule
		// be asserted offline and keeps `configure()`'s change detection honest —
		// switching lists changes `interval`, so the countdown restarts by
		// itself.
		function effectiveTuning(base, list) {
			const over = list === null || list === undefined ? {} : normalizeTuning(list.over);
			const merged = {};
			for (const key of TUNING_KEYS) {
				merged[key] = over[key] !== undefined ? over[key] : base[key];
			}
			merged.interval = clampInterval(merged.interval);
			merged.advance = merged.advance === "onEnd" ? "onEnd" : "time";
			merged.play = mergePlay(base, merged.play);
			merged.fx = FX_VALUES.indexOf(merged.fx) === -1 ? "fade" : merged.fx;
			merged.fxMs = clampFxMs(merged.fxMs);
			merged.fxPerf = merged.fxPerf === "quality" ? "quality" : "perf";
			merged.fxBase = FX_BASE_VALUES.indexOf(merged.fxBase) === -1 ? "black" : merged.fxBase;
			return merged;
		}

		// `play` inside `merged` may have come from an old config's `mode`, which
		// `effectiveTuning` cannot see. Fold the migration in without letting an
		// absent list-level value overwrite an explicit global one.
		function mergePlay(base, value) {
			if (value === "shuffle" || value === "seq") return value;
			return resolvePlay(base);
		}

		function allList() {
			return {
				id: ROT_ALL,
				name: "全部壁纸",
				mode: "all",
				items: [],
				order: "source",
				over: {},
				createdAt: 0,
				updatedAt: 0
			};
		}

		function newListId() {
			return "l_" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
		}

		// Name comparison for the duplicate check. `NFC` first, or two names that
		// look identical on screen compare unequal because one was typed with a
		// decomposed accent.
		function nameKey(name) {
			return String(name === undefined || name === null ? "" : name)
				.trim()
				.normalize("NFC")
				.toLowerCase();
		}

		function normalizeRotation(stored) {
			const out = { v: 1, activeId: ROT_ALL, lists: [allList()] };
			if (stored === null || stored === undefined) return out;
			const raw = Array.isArray(stored.lists) ? stored.lists : [];
			const seen = new Set([ROT_ALL]);
			for (const item of raw) {
				if (item === null || typeof item !== "object") continue;
				const id = typeof item.id === "string" && item.id !== "" ? item.id : "";
				if (id === "" || seen.has(id)) continue;
				seen.add(id);
				const mode = item.mode === "picked" ? "picked" : "all";
				const items = Array.isArray(item.items)
					? item.items.filter((key) => typeof key === "string" && key !== "")
					: [];
				out.lists.push({
					id,
					name: typeof item.name === "string" && item.name.trim() !== "" ? item.name.trim() : "未命名",
					mode,
					items: mode === "picked" ? items : [],
					order: item.order === "name" || item.order === "manual" ? item.order : "source",
					over: normalizeTuning(item.over),
					createdAt: Number(item.createdAt) || 0,
					updatedAt: Number(item.updatedAt) || 0
				});
			}
			const active = typeof stored.activeId === "string" ? stored.activeId : "";
			// A dangling `activeId` is not an error to report — it is the state
			// after a list was deleted in another tab. Falling back to `all` is
			// what keeps the runtime from being handed an empty rotation.
			out.activeId = out.lists.some((l) => l.id === active) ? active : ROT_ALL;
			return out;
		}

		function readRotations() {
			return normalizeRotation(readJson(WALL_ROT_KEY));
		}

		function writeRotations(next) {
			writeJson(WALL_ROT_KEY, next);
			return next;
		}

		// The list the runtime should walk, resolved against what actually exists
		// right now.
		//
		// `all` expands to every recognised entry; a `picked` list is mapped
		// through `entryKey()` so a re-scan re-binds its members by name. A key
		// that resolves to nothing is dropped from the runtime's view but kept in
		// storage — the file may come back, and deleting the user's selection
		// because a drive was unplugged is not a repair.
		function resolveRotation(rotations, entries) {
			const lists = rotations === null || !Array.isArray(rotations.lists) ? [allList()] : rotations.lists;
			const active = lists.find((l) => l.id === rotations.activeId) || lists[0] || allList();
			if (active.mode !== "picked") {
				return { list: active, entries: entries.slice(), missing: [] };
			}
			const byKey = new Map();
			for (const entry of entries) byKey.set(entryKey(entry), entry);
			const picked = [];
			const missing = [];
			for (const key of active.items) {
				const hit = byKey.get(key);
				if (hit === undefined) { missing.push(key); continue; }
				picked.push(hit);
			}
			if (active.order === "name") {
				picked.sort((a, b) => String(a.name).localeCompare(String(b.name)));
			}
			// `source` keeps the scanner's own order, and `manual` the order the
			// user arranged — both are already the order of `items` / `entries`,
			// so no sort is applied.
			return { list: active, entries: picked, missing };
		}

		// Delete, rename and empty-list rules live here so the panel only has to
		// render the answer, and so the same rules can be asserted offline.
		//
		// `error` is a user-facing sentence, not a code: the panel shows it as-is.
		function editRotations(action) {
			const cur = readRotations();
			const now = Date.now();
			const lists = cur.lists.slice();
			const find = (id) => lists.findIndex((l) => l.id === id);

			if (action.kind === "create") {
				const name = String(action.name === undefined ? "" : action.name).trim();
				if (name === "") return { ok: false, error: "列表名不能为空。", rotations: cur };
				if (name.length > 20) return { ok: false, error: "列表名最多 20 个字。", rotations: cur };
				if (lists.some((l) => nameKey(l.name) === nameKey(name))) {
					return { ok: false, error: "已经有同名的列表了。", rotations: cur };
				}
				if (action.mode !== "picked" && action.mode !== "all") {
					return { ok: false, error: "列表类型无效。", rotations: cur };
				}
				if (action.mode === "picked" && (!Array.isArray(action.items) || action.items.length === 0)) {
					return { ok: false, error: "列表不能为空，至少选一张壁纸。", rotations: cur };
				}
				const created = {
					id: newListId(),
					name,
					mode: action.mode,
					items: action.mode === "picked" ? action.items.slice() : [],
					order: action.order === "name" || action.order === "manual" ? action.order : "source",
					// A new list keeps only the tuning the user overrode. An empty
					// `over` means "follow the global values", which is what makes
					// the three fields in the editor read as "leave it alone".
					over: normalizeTuning(action.over),
					createdAt: now,
					updatedAt: now
				};
				lists.push(created);
				const next = { v: 1, activeId: created.id, lists };
				return { ok: true, rotations: writeRotations(next), created: created.id };
			}

			const index = find(action.id);
			if (index === -1) return { ok: false, error: "这个列表已经不在了。", rotations: cur };

			if (action.kind === "update") {
				const target = lists[index];
				if (target.id === ROT_ALL) return { ok: false, error: "「全部壁纸」是内置列表，不能修改。", rotations: cur };
				const name = String(action.name === undefined ? target.name : action.name).trim();
				if (name === "") return { ok: false, error: "列表名不能为空。", rotations: cur };
				if (name.length > 20) return { ok: false, error: "列表名最多 20 个字。", rotations: cur };
				if (lists.some((l, i) => i !== index && nameKey(l.name) === nameKey(name))) {
					return { ok: false, error: "已经有同名的列表了。", rotations: cur };
				}
				const mode = action.mode === "picked" || action.mode === "all" ? action.mode : target.mode;
				const items = Array.isArray(action.items) ? action.items.slice() : target.items;
				if (mode === "picked" && items.length === 0) {
					return { ok: false, error: "列表不能为空，至少选一张壁纸。", rotations: cur };
				}
				lists[index] = {
					...target,
					name,
					mode,
					items: mode === "picked" ? items : [],
					order: action.order === "name" || action.order === "manual" ? action.order : target.order,
					// Replaced wholesale when the caller sends one (the editor
					// always does), otherwise left as stored. A partial merge would
					// make it impossible to clear an override back to global.
					over: action.over !== null && typeof action.over === "object" && !Array.isArray(action.over)
						? normalizeTuning(action.over)
						: target.over,
					updatedAt: now
				};
				const activeId = cur.activeId === target.id ? target.id : cur.activeId;
				return { ok: true, rotations: writeRotations({ v: 1, activeId, lists }) };
			}

			if (action.kind === "delete") {
				const target = lists[index];
				if (target.id === ROT_ALL) return { ok: false, error: "「全部壁纸」是内置列表，不能删除。", rotations: cur };
				lists.splice(index, 1);
				// Deleting the active list is the one case that has to move the
				// runtime: the fallback is `all`, which always exists and always
				// has content, so there is never a "nothing to play" state here.
				const activeId = cur.activeId === target.id ? ROT_ALL : cur.activeId;
				return { ok: true, rotations: writeRotations({ v: 1, activeId, lists }), fellBack: activeId !== cur.activeId };
			}

			if (action.kind === "duplicate") {
				const target = lists[index];
				let base = target.name + " 副本";
				let candidate = base;
				let n = 2;
				while (lists.some((l) => nameKey(l.name) === nameKey(candidate))) {
					candidate = base + " " + n;
					n += 1;
				}
				const copy = {
					...target,
					id: newListId(),
					name: candidate.slice(0, 20),
					createdAt: now,
					updatedAt: now
				};
				lists.push(copy);
				return { ok: true, rotations: writeRotations({ v: 1, activeId: cur.activeId, lists }), created: copy.id };
			}

			if (action.kind === "activate") {
				if (!lists.some((l) => l.id === action.id)) {
					return { ok: false, error: "这个列表已经不在了。", rotations: cur };
				}
				return { ok: true, rotations: writeRotations({ v: 1, activeId: action.id, lists }) };
			}

			return { ok: false, error: "未知操作。", rotations: cur };
		}

		// ── the runtime handle ──────────────────────────
		//
		// The runtime object lives inside `startWallpaper()`'s closure, and the
		// settings page needs to ask it questions the config cannot answer: is a
		// video actually decoding, does this file have an audio track, how long
		// until the next switch. Reaching it through the closure would mean the
		// panel and the painter sharing a variable, so the two are joined through
		// this one handle instead.
		//
		// Every method answers `null`/`false` before the chunk has loaded rather
		// than throwing: the panel renders on the first frame, which is always
		// earlier than the lazy import.
		const WALL = {
			runtime: null,
			// "Is a wallpaper on screen right now", answered from the runtime.
			state() {
				const rt = WALL.runtime;
				const empty = { ok: false, entry: null, token: "", paused: null, audio: "na", audioOn: false, left: 0, fx: null, missing: 0 };
				if (rt === null) return empty;
				try {
					return {
						ok: true,
						entry: typeof rt.entry === "function" ? rt.entry() : null,
						token: typeof rt.current === "function" ? rt.current() : "",
						paused: typeof rt.pauseState === "function" ? rt.pauseState() : null,
						audio: typeof rt.audioState === "function" ? rt.audioState() : "unknown",
						// The session gesture. `cfg.sound` alone cannot answer
						// "can the user hear it": Chromium refuses to start a video
						// with sound unless a click preceded it, so a stored
						// preference of `true` on a cold start is still silent.
						audioOn: typeof rt.audioOn === "function" ? rt.audioOn() === true : false,
						left: typeof rt.rotationLeft === "function" ? rt.rotationLeft() : 0,
						// What the runtime will actually do on the next switch.
						// The config says what was asked for; this says what runs —
						// reduce-motion or a browser without Element.animate both
						// turn any choice into a hard cut.
						fx: typeof rt.fxState === "function" ? rt.fxState() : null,
						missing: typeof rt.missing === "function" ? rt.missing() : 0
					};
				} catch (error) {
					return empty;
				}
			},
			pause(next) {
				const rt = WALL.runtime;
				if (rt === null || typeof rt.setPaused !== "function") return false;
				try { rt.setPaused(next === true); return true; } catch (error) { return false; }
			},
			goTo(token) {
				const rt = WALL.runtime;
				if (rt === null || typeof rt.goTo !== "function") return false;
				try { return rt.goTo(token) === true; } catch (error) { return false; }
			}
		};

		// ── wallpaper runtime ───────────────────────────
		// The wallpaper half lives in its own lazily-loaded chunk
		// (`lib/client.wallpaper.js` — the `client.` prefix is mandatory, see
		// `startWallpaper()`), so the settings page and the painter do not share
		// a file: the page only writes config, this only reads it.
		//
		// The module is loaded lazily. A build that cannot do `require.async` — or
		// a load that fails — must degrade to "no wallpaper" rather than break the
		// console, because the tab still needs to render its controls.
		function startWallpaper() {
			let runtime = null;
			let disposed = false;
			// One automatic re-scan per session. A cached list can go stale for
			// reasons a stable token does not fix: the folder was renamed, a file
			// was deleted, or the list predates 0.9.1 and holds the random tokens
			// the old host minted. The first media error therefore triggers one
			// background re-scan, and only one — a genuinely missing folder must
			// not spin.
			let rescanTried = false;
			// A second bound, on the same idea: the re-scan itself can race the
			// host (a scan of a 275-file folder takes a moment), and a single
			// attempt that lands before the host is ready would leave the user
			// with nothing. Two attempts, then stop.
			let rescanAttempts = 0;
			const RESCAN_LIMIT = 2;
			// One delayed retry, armed only when the host did not answer. Kept
			// outside `rescan()` so a second entry cannot arm a second timer.
			let retryTimer = 0;

			// Keys that no longer exist on `WALL_DEFAULTS` but may still sit in a
			// stored record. Dropped on read AND written back once, so the value
			// does not linger in localStorage forever.
			//
			// `perfMode` is the first entry: a three-way policy for a covered
			// window that never did anything until 0.11.2 and was removed in
			// 0.11.3. The write-back matters because `configOf()` runs on every
			// repaint — without a guard it would rewrite the record dozens of
			// times a second. `migrated` therefore lives outside the function.
			const RETIRED_WALL_KEYS = ["perfMode"];
			let retiredPurged = false;
			const purgeRetired = () => {
				if (retiredPurged) return;
				retiredPurged = true;
				const stored = readJson(WALL_KEY);
				if (stored === null || typeof stored !== "object" || Array.isArray(stored)) return;
				let touched = false;
				for (const key of RETIRED_WALL_KEYS) {
					if (Object.prototype.hasOwnProperty.call(stored, key)) {
						delete stored[key];
						touched = true;
					}
				}
				if (touched) writeJson(WALL_KEY, stored);
			};

			const configOf = () => {
				purgeRetired();
				const stored = readJson(WALL_KEY);
				const base = wallConfigFrom(stored);				const listing = readJson(WALL_LIST_KEY);
				const hidden = readWallHidden();
				const folder = listing === null || !Array.isArray(listing.entries) ? [] : listing.entries;
				// The WE entries join the rotation only while the section is on.
				// The two lists are cached separately, so the merge happens here
				// rather than at write time — switching the section off must not
				// require a re-scan to take effect.
				const weStored = readJson(WALL_WE_KEY);
				const weList = base.we === true && weStored !== null && Array.isArray(weStored.entries)
					? weStored.entries
					: [];
				// Removed entries are filtered at the one point both the panel and
				// the runtime read from. Filtering only in the panel would let the
				// rotation pick a tile the user had already removed.
				const entries = filterWallHidden(folder.concat(weList), hidden);
				// The active rotation list, resolved against what exists now.
				const rotation = resolveRotation(readRotations(), entries);
				// The playback settings the runtime should honour: global values
				// with the active list's `over` laid on top. Flattened into the
				// config here so the runtime never has to know lists exist.
				const tuning = effectiveTuning(base, rotation.list);
				return {
					...base,
					...tuning,
					entries,
					// The runtime walks this, not `entries`. It is the same array
					// when the active list is 「全部壁纸」, so nothing changes for
					// a user who never made a list.
					rotation: rotation.entries,
					rotationMissing: rotation.missing,
					rotationListId: rotation.list.id,
					// Re-attach the choice by NAME when its token no longer names an
					// entry. A re-scan, a restart that re-derived tokens, or a file
					// that moved all break the token but not the name, and losing it
					// silently fell back to `entries[0]` — the wallpaper came back as
					// a different picture than the one the user committed.
					current: resolveCurrent(base, entries),
					// The host is same-origin under the web root, so a relative path
					// is both correct and portable across the desktop and web builds.
					endpoint: "easy/wallpaper"
				};
			};

			// Which entry should be on screen. Prefer the stored token; fall back to
			// the stored name; then to the first entry.
			//
			// The last fallback is what keeps a dead token from being replayed
			// forever. Returning the stale token unchanged (the old behaviour) left
			// the runtime pointing at a URL that 404s, and since the runtime only
			// reports ONE media error, the self-healing path was spent on a request
			// that could never succeed. Returning a live entry instead means the
			// wallpaper paints something real — the file the user picked when its
			// name is known, the first file otherwise.
			//
			// **A cleared wallpaper is the exception.** `stopped` means the user
			// asked for no picture, so returning `entries[0]` here would make
			// 「清除」 look broken: the very next `configure()` would put the first
			// entry back on screen. Empty is the correct answer, and the runtime
			// tears its layer down for it.
			const resolveCurrent = (base, entries) => {
				if (base.stopped === true) return "";
				if (entries.length === 0) return "";
				const token = typeof base.current === "string" ? base.current : "";
				if (token !== "" && entries.some((e) => e.token === token)) return token;
				const name = typeof base.currentName === "string" ? base.currentName : "";
				if (name !== "") {
					const hit = entries.find((e) => entryKey(e) === name);
					if (hit !== undefined) return hit.token;
				}
				// Nothing matches: show the first entry rather than a dead URL.
				return entries[0].token;
			};

			const push = () => {
				// The motion preference is also a stylesheet gate, so it has to be
				// published even when there is no runtime to configure — a user
				// with the wallpaper off can still be bothered by a frozen
				// status dot.
				syncMotionGate();
				if (runtime === null || disposed) return;
				try {
					const conf = configOf();
					runtime.configure(conf);
					if (conf.enabled === true) startEmptyRepair();
					else stopEmptyRepair();
				} catch (error) {
					console.error("dsh-easy-style: wallpaper configure failed", error);
				}
			};

			// Publishes the one switch the CSS needs to know about.
			//
			// `ignoreReducedMotion` lives in the wallpaper record and used to
			// govern only the picture. The status dot has the same problem — the
			// host stops its spinner under `prefers-reduced-motion: reduce` — so
			// the same switch now covers both (decision C.9). Reading it here
			// rather than in `applyPersonal()` keeps one record as the source of
			// truth for "the user asked for motion anyway".
			// Publishes the status-dot motion switch.
			//
			// This used to read the WALLPAPER's `ignoreReducedMotion`, which made
			// one switch govern two unrelated things — a large moving picture and
			// a 14px decoration. They are now separate (see `PERSONAL_DEFAULTS`),
			// so this reads 个性化's own `motion` and the wallpaper reads its own
			// record.
			//
			// Still published from here rather than from `applyPersonal()`: this
			// runs on every wallpaper configure, which is also when the user is
			// most likely to have just flipped something, and it costs one
			// localStorage read.
			const syncMotionGate = () => {
				const body = document.body;
				if (body === null || body === undefined) return;
				const personal = readPersonal();
				if (personal.motion === true) body.setAttribute("data-easy-ignore-motion", "on");
				else body.removeAttribute("data-easy-ignore-motion");
			};

			// ── warm-up: register the cached tokens with the host before the
			// first media request ──
			//
			// The host keeps its token registry in a per-process Map, so a DSH
			// restart starts with an empty one. Tokens are derived from the
			// absolute path, which is what makes a cached list survive a restart
			// at all — but it also means the cached token is CORRECT and still
			// answers 404 until something asks the host to walk the folder again.
			//
			// Measured: cold start, `/media/<cached token>` → 404; the same
			// request after one `/list` call → 200, same token.
			//
			// So the list is requested once, before `boot()` mounts anything.
			// It is cheap — 62 ms for a 275-file folder, 29 ms for a Wallpaper
			// Engine scan — and it turns the first paint into a 200 instead of a
			// 404-then-recover cycle.
			//
			// It does NOT replace the error path below: a file deleted, a folder
			// renamed or a token invalidated some other way still needs the
			// in-band signal. Warm-up removes the common case, `retry()` handles
			// the rest.
			let warmed = false;
			const wallEnabled = () => {
				const stored = readJson(WALL_KEY);
				return stored !== null && stored.enabled === true;
			};
			const warmUp = async () => {
				if (warmed || disposed || !wallEnabled()) return;
				warmed = true;
				const stored = readJson(WALL_KEY);
				const base = wallConfigFrom(stored);
				const dir = String(base.dir || "");
				const jobs = [];
				if (dir !== "") {
					jobs.push(fetch("easy/wallpaper/list?dir=" + encodeURIComponent(dir))
						.then((res) => res.json())
						.then((data) => {
							if (data.ok !== true || !Array.isArray(data.entries)) return;
							writeJson(WALL_LIST_KEY, {
								entries: data.entries,
								problems: Array.isArray(data.problems) ? data.problems : [],
								dir: data.dir || dir
							});
						}));
				}
				if (base.we === true) {
					jobs.push(fetch("easy/wallpaper/we")
						.then((res) => res.json())
						.then((wdata) => {
							if (!Array.isArray(wdata.entries)) return;
							writeJson(WALL_WE_KEY, {
								found: wdata.found === true,
								entries: wdata.entries,
								problems: Array.isArray(wdata.problems) ? wdata.problems : [],
								steamRoot: wdata.steamRoot || "",
								weDir: wdata.weDir || "",
								scanned: true
							});
						}));
				}
				// A failed warm-up is not an error: the error path below is the
				// safety net, and the host may simply not be up yet.
				try { await Promise.all(jobs); } catch (error) { /* see above */ }
			};

			let booting = null;
			const boot = () => {
				if (runtime !== null) return Promise.resolve(runtime);
				if (booting !== null) return booting;
				if (typeof require.async !== "function") return Promise.resolve(null);
				booting = (async () => {
					try {
						const loaded = await require.async("./client.wallpaper.js");
						const factory = loaded === null || loaded === undefined
							? null
							: (loaded.createWallpaper === undefined ? (loaded.default || loaded) : loaded);
						if (factory === null || typeof factory.createWallpaper !== "function") return null;
						if (disposed) return null;
						runtime = factory.createWallpaper({
							doc: document,
							win: window,
							endpoint: "easy/wallpaper",
							// A media error is the only in-band signal that the cached
							// list's tokens no longer resolve. See `rescan()`.
							onMediaError: () => { rescan(); }
						});
						WALL.runtime = runtime;
						push();
						return runtime;
					} catch (error) {
						console.error("dsh-easy-style: wallpaper runtime unavailable", error);
						return null;
					} finally {
						booting = null;
					}
				})();
				return booting;
			};

			const wake = () => {
				if (disposed || !wallEnabled()) return;
				warmUp();
				boot();
			};
			WALL.preload = () => {
				if (disposed) return Promise.resolve(null);
				return boot();
			};

			// A disabled wallpaper costs no chunk parse or runtime object. Enabling it
			// starts warm-up and load together; opening its settings preloads the chunk.
			wake();

			// ── self-healing against a stale or empty cached list ──
			//
			// Two ways the cached state goes wrong, and they need different
			// triggers:
			//
			//   · **tokens that no longer resolve.** The host now derives tokens
			//     from the file path, but a list cached by an older build holds the
			//     random ones it minted. A media error is the in-band signal.
			//   · **no entries at all.** The cache is empty, so `configure()` calls
			//     `clearMedia()` and returns — nothing mounts, therefore no media
			//     element ever fires `error`, therefore the media-error trigger can
			//     never run. Measured: a user with `dir: ""` and a WE section that
			//     had never been scanned had `entries: []`, and the wallpaper was
			//     blank with no way back short of re-scanning by hand.
			//
			// So the repair runs on either signal, and repairs BOTH sources — the
			// WE one matters most here, because a user whose wallpapers all come
			// from Wallpaper Engine has `dir: ""` and would be turned away by an
			// early return on an empty folder path.
			//
			// Bounded, so a genuinely missing folder cannot rescan on every tick.
			const rescan = async () => {
				if (disposed) return;
				if (rescanAttempts >= RESCAN_LIMIT) return;
				rescanAttempts += 1;
				rescanTried = true;
				const stored = readJson(WALL_KEY);
				const base = wallConfigFrom(stored);
				const dir = String(base.dir || "");
				let repaired = false;
				try {
					// ── folder source ──
					if (dir !== "") {
						const res = await fetch("easy/wallpaper/list?dir=" + encodeURIComponent(dir));
						const data = await res.json();
						if (data.ok === true && Array.isArray(data.entries)) {
							writeJson(WALL_LIST_KEY, {
								entries: data.entries,
								problems: Array.isArray(data.problems) ? data.problems : [],
								dir: data.dir || dir
							});
							repaired = true;
						}
					}
					// ── Wallpaper Engine source ──
					// Scanned whenever the section is on, not only when a previous
					// scan is cached: an unscanned section is exactly the empty-entries
					// case that needs this most.
					if (base.we === true) {
						try {
							const wres = await fetch("easy/wallpaper/we");
							const wdata = await wres.json();
							if (Array.isArray(wdata.entries)) {
								writeJson(WALL_WE_KEY, {
									found: wdata.found === true,
									entries: wdata.entries,
									problems: Array.isArray(wdata.problems) ? wdata.problems : [],
									steamRoot: wdata.steamRoot || "",
									weDir: wdata.weDir || "",
									scanned: true
								});
								repaired = true;
							}
						} catch (error) { /* the folder source may still have worked */ }
					}
					if (!repaired) {
						// The host did not answer, or answered without a list. One
						// delayed retry is allowed (decision A.4): the usual cause is
						// a host that is still starting, and the media element is
						// already sitting on a failed source with nothing else coming
						// to wake it. Bounded by `RESCAN_LIMIT`, so a genuinely
						// missing folder cannot spin.
						if (rescanAttempts < RESCAN_LIMIT && retryTimer === 0) {
							retryTimer = setTimeout(() => {
								retryTimer = 0;
								if (disposed) return;
								rescan();
							}, 2000);
						}
						return;
					}
					// **The stale token must be replaced, not just the list.**
					//
					// Writing a fresh list is only half the repair. `current` still
					// names the token that just 404'd, so the next `configure()` would
					// ask the same dead URL and 404 again — and the retry budget is
					// spent. That is exactly how the wallpaper stayed blank after a
					// restart even though the self-healing path ran.
					//
					// The check is against the RAW stored token, not against what
					// `resolveCurrent()` returns: that function already substitutes a
					// live entry for a dead one, so asking it whether the choice is
					// still valid always answers yes and the repair never runs.
					// Measured — that bug made this whole branch a no-op.
					const folderAfter = readJson(WALL_LIST_KEY);
					const folderEntries = folderAfter !== null && Array.isArray(folderAfter.entries)
						? folderAfter.entries : [];
					const weAfter = readJson(WALL_WE_KEY);
					const weEntries = weAfter !== null && Array.isArray(weAfter.entries) ? weAfter.entries : [];
					const entries = folderEntries.concat(weEntries);
					const rawToken = typeof base.current === "string" ? base.current : "";
					const stillThere = rawToken !== "" && entries.some((e) => e.token === rawToken);
					if (!stillThere && entries.length > 0) {
						const name = typeof base.currentName === "string" ? base.currentName : "";
						const byName = name === "" ? undefined : entries.find((e) => entryKey(e) === name);
						// Name first (stable across re-scans); otherwise the first
						// entry, which is what the runtime would have shown anyway.
						const next = byName !== undefined ? byName : entries[0];
						writeJson(WALL_KEY, {
							...base,
							current: next.token,
							currentName: entryKey(next)
						});
					}
					push();
					emitCfg();
					// The list is registered now, so the token that just 404'd is
					// valid again. `push()` alone cannot use it: `configure()` sees
					// `wanted.token === currentToken` — true, because tokens are
					// derived from the path and therefore stable — takes the
					// same-token branch and only resumes a <video> whose source
					// already failed. `retry()` is the one path that rebuilds the
					// element for a token that failed and is now registered.
					if (runtime !== null && typeof runtime.retry === "function") {
						try { runtime.retry(); } catch (error) { /* logged by push */ }
					}
				} catch (error) {
					console.error("dsh-easy-style: wallpaper rescan failed", error);
				}
			};

			// The empty-entries trigger. `boot()` configures once; if that produced
			// nothing to play, the media-error path can never fire, so the repair is
			// kicked off here instead.
			const repairIfEmpty = () => {
				const cfgNow = configOf();
				if (cfgNow.enabled !== true) return;
				if (Array.isArray(cfgNow.entries) && cfgNow.entries.length > 0) return;
				rescan();
			};

			// Every setting write re-reads the whole config rather than patching:
			// the list and the parameters change independently, and a partial
			// update would need the same merging logic in two places.
			const unsubscribe = subscribeCfg(() => {
				wake();
				push();
			});

			let repairTicks = 0;
			let repairTimer = 0;
			function stopEmptyRepair() {
				if (repairTimer === 0) return;
				clearInterval(repairTimer);
				repairTimer = 0;
			}
			function startEmptyRepair() {
				if (repairTimer !== 0 || disposed || rescanTried || repairTicks >= 8) return;
				repairTimer = setInterval(() => {
					repairTicks += 1;
					if (disposed) { stopEmptyRepair(); return; }
					repairIfEmpty();
					if (rescanTried || repairTicks >= 8) stopEmptyRepair();
				}, 700);
			}

			return () => {
				disposed = true;
				stopEmptyRepair();
				if (retryTimer !== 0) { clearTimeout(retryTimer); retryTimer = 0; }
				try { unsubscribe(); } catch (error) { /* gone */ }
				if (runtime !== null) {
					try { runtime.destroy(); } catch (error) { /* gone */ }
					runtime = null;
				}
				WALL.runtime = null;
			};
		}

		// ── the shared stylesheet ───────────────────────
		// The hub owns everything structural: the token skeleton every pack
		// paints over, the zoom rules, the readout badges, the settings console
		// and the accessibility guards. A pack supplies colours and effects and
		// nothing else, which is what keeps a new character small.
		//
		// The token contract has two halves and the difference matters:
		//
		//   SKELETON_TOKENS —defined below. The hub draws every one of its own
		//   rules with these, so a pack that overrides them re-inks the whole
		//   console without touching a single rule. A pack may override any of
		//   them; it must never assume one is absent.
		//
		//   PACK_PRIVATE —a character's own vocabulary (--easy-cyan, --easy-jade,
		//   --easy-gold, —. The hub never reads these. They exist so a pack can
		//   name its palette instead of repeating hexes, and so a second pack
		//   cannot accidentally inherit the first one's colours.
		//
		// `scripts/check.mjs` holds this line: it fails if the hub references a
		// var() that the skeleton does not define, and it fails if any colour
		// from a character palette appears in the hub's own rules.
		const SKELETON_TOKENS = [
			"--easy-ink", "--easy-panel", "--easy-panel-2",
			"--easy-line", "--easy-line-strong",
			"--easy-fill-1", "--easy-fill-2",
			"--easy-danger",
			"--easy-accent", "--easy-accent-3",
			"--easy-text", "--easy-text-dim", "--easy-paper",
			"--easy-mono",
			"--easy-zoom-sidebar", "--easy-zoom-rightbar", "--easy-zoom-chat",
			"--easy-zoom-settings", "--easy-zoom-account"
		];

		function injectStyles() {
			if (document.getElementById(STYLE_ID) !== null) return;
			const style = document.createElement("style");
			style.id = STYLE_ID;
			style.setAttribute("data-easy-theme", "dsh-easy-style");
			style.textContent = [
				// ── token skeleton (a pack overrides these) ─────
				// Declared on `body`, NOT on `:root`. Custom properties resolve
				// `var()` at the element that declares them, and this DSH build
				// declares every `--dsw-alias-*` on `body` / `body[data-ds-dark-theme]`
				// (design-platform.css). On `:root` those names are not yet in scope,
				// so every fallback below would win —verified in a real engine.
				//
				// Defaulting through the host tokens is what makes 「默认」 inherit
				// the real DSH look: light themes, user fonts and accent colours all
				// come through, instead of a hand-mixed dark palette.
				"body {",
				"  --easy-ink: var(--dsw-alias-bg-base, #0b0f14);",
				"  --easy-panel: var(--dsw-alias-bg-layer-1, rgba(11,15,20,0.72));",
				"  --easy-panel-2: var(--dsw-alias-bg-layer-2, rgba(16,22,29,0.88));",
				"  --easy-line: var(--dsw-alias-border-l2, rgba(255,255,255,0.14));",
				"  --easy-line-strong: var(--dsw-alias-border-l4, rgba(255,255,255,0.30));",
				// Control surfaces are separate tokens from the structural borders
				// above, so a light-toned pack can re-ink the console without having
				// to redefine every border the hub draws.
				"  --easy-fill-1: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,0.05));",
				"  --easy-fill-2: var(--dsw-alias-button-ghost-active-fill, rgba(255,255,255,0.12));",
				"  --easy-danger: var(--dsw-alias-state-error-primary, #f0728d);",
				// The accent doubles as text colour (percentages, counts, labels), so one
				// value cannot serve both themes: a light blue that looks clean on the
				// dark console falls to ~1.7:1 on a white panel. Each theme takes its
				// own step of the same hue family, which is what the host does too.
				"  --easy-accent: var(--dsw-static-deepseek-450, #3b82f6);",
				// Text gets three distinct tiers —heading / body / caption —because
				// mapping two of them onto the same host tier collapses the console's
				// hierarchy to two colours.
				"  --easy-text: var(--dsw-alias-label-secondary, #e6ecf3);",
				"  --easy-text-dim: var(--dsw-alias-label-caption, #93a2b3);",
				"  --easy-paper: var(--dsw-alias-label-primary, #f2efe6);",
				"  --easy-accent-3: var(--dsw-alias-label-tertiary, #e6c47a);",
				// The console inherits the host's sans stack (`font-family: inherit`)
				// and uses its code stack only where the host does. The old serif and
				// chamfer tokens are gone with the themed typography.
				"  --easy-mono: var(--ds-font-family-code, 'SF Mono', Consolas, monospace);",
				"  --easy-zoom-sidebar: 1; --easy-zoom-rightbar: 1; --easy-zoom-chat: 1;",
				"  --easy-zoom-settings: 1; --easy-zoom-account: 1;",
				"}",
				// Dark themes get the lighter step: the console sits on a dark plate,
				// so the pale blue stays legible (~11:1) and reads as fresh.
				'body[data-ds-dark-theme] {',
				"  --easy-accent: var(--dsw-static-deepseek-300, #93c5fd);",
				"}",

				// ── panel zoom (CSS `zoom` on the columns) ──────
				"[class*='_sidebarCol'] { zoom: var(--easy-zoom-sidebar); width: 100%; height: 100%; }",
				"[class*='_centerCol'] { zoom: var(--easy-zoom-chat); width: 100%; height: 100%; }",
				// The settings dialog is zoomed purely in CSS: the inline size is
				// re-expressed in the zoomed coordinate space, so it stays inside the
				// viewport without any script-side measurement.
				"[data-shortcut-modal='settings'] {",
				"  zoom: var(--easy-zoom-settings) !important;",
				"  max-width: calc((100vw - 48px) / var(--easy-zoom-settings)) !important;",
				"  max-height: calc((100vh - 48px) / var(--easy-zoom-settings)) !important;",
				"}",
				// The dimmed sheet around the settings dialog — two nodes, neither of
				// them the panel (whose solid fill stays). Both are structural: the
				// hashed classes change every build.
				//   · the overlay itself, which this plugin also used to tint inline
				//     as a loose surface; the real fix for that is the POPUP_HOST_MATCH
				//     skip in paintLooseSurfaces. This branch still clears any
				//     host-painted fill (its small-screen media rule adds one);
				//   · the overlay's `aria-hidden="true"` mask child, a sibling of the
				//     panel, which paints `var(--dsw-alias-bg-mask-1)`.
				// `:has(> …)` pins the direct parent, leaving the portal wrapper above
				// and the panel below alone. No `data-easy-ui` gate: the backdrop is
				// not the 界面不透明度 tint. Background only — the host's
				// `--dsw-mask-blur` resolves to `none`, so there is no blur to clear.
				"div:has(> [data-shortcut-modal='settings']),",
				"div:has(> [data-shortcut-modal='settings']) > [aria-hidden='true'] {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				// The shell frame only. `[class*='_frame']` is a substring match and
				// this build ships eleven such classes; rewriting their grid
				// columns would reach into chat, attachment and subagent panels.
				"body.easy-zoom-side [class*='_frame']:has(> [class*='_sidebarCol']) {",
				"  grid-template-columns: var(--easy-sidebar-track) !important; }",
				"body.easy-zoom-side [class*='_handle'][data-side='sidebar'] { transform: translateX(var(--easy-handle-dx, 0px)); }",
				"body.easy-zoom-side [class*='_handle'][data-side='rightbar'] { transform: translateX(var(--easy-handle-dx-right, 0px)); }",

				// ── 个性化 controls (0.14.0) ──────────────────────────
				// A colour input is a 30px swatch with no label of its own, so it is sized
				// explicitly: the native picker renders at whatever the platform decides.
				".easy-color { width: 34px; height: 22px; padding: 0; border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px); background: var(--easy-fill-1);",
				"  cursor: pointer; flex: 0 0 auto; }",
				".easy-color::-webkit-color-swatch-wrapper { padding: 2px; }",
				".easy-color::-webkit-color-swatch { border: none; border-radius: 2px; }",
				// The two spacing rows use a triangle pair plus a typed box. The triangles
				// commit on click (live feedback); the box waits for 保存.
				".easy-tick { flex: 0 0 auto; width: 20px; height: 20px; padding: 0;",
				"  font-size: 12px; line-height: 18px; font-family: inherit; text-align: center;",
				"  color: var(--easy-text); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line); border-radius: var(--dsw-radius-xs, 4px);",
				"  cursor: pointer; }",
				".easy-tick:hover:not(:disabled) { border-color: var(--easy-accent); color: var(--easy-accent); }",
				".easy-tick:disabled { opacity: 0.35; cursor: default; }",
				".easy-num { width: 56px; flex: 0 0 auto; padding: 3px 6px; box-sizing: border-box;",
				"  font-size: 12px; line-height: 16px; font-family: inherit; font-variant-numeric: tabular-nums;",
				"  text-align: right; color: var(--easy-text); background: var(--easy-panel-2);",
				"  border: 1px solid var(--easy-line); border-radius: var(--dsw-radius-xs, 4px); }",
				".easy-num.is-error { border-color: var(--easy-danger); }",
				".easy-select { flex: 0 1 auto; min-width: 0; max-width: 150px; padding: 3px 6px;",
				"  font-size: 12px; line-height: 16px; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px); }",
				".easy-textarea { resize: vertical; min-height: 56px; font-family: inherit; }",
				// The pack chips: one line that wraps, so a page with eight packs does not
				// push the controls below it off screen.
				".easy-chiprow { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 2px 0; }",
				".easy-chip { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 4px;",
				"  padding: 2px 8px; cursor: pointer; white-space: nowrap; font-family: inherit;",
				"  font-size: 12px; line-height: 18px; color: var(--easy-text-dim);",
				"  background: var(--easy-fill-1); border: 1px solid var(--easy-line);",
				"  border-radius: 999px; }",
				".easy-chip:hover { border-color: var(--easy-line-strong); color: var(--easy-text); }",
				".easy-chip.is-on { color: var(--easy-paper); border-color: var(--easy-accent);",
				"  background: var(--easy-fill-2); }",
				".easy-chip.is-compact { padding: 1px 7px; font-variant-numeric: tabular-nums; }",
				".easy-chipname { min-width: 0; overflow: hidden; text-overflow: ellipsis; max-width: 120px; }",
				".easy-chipdel { flex: 0 0 auto; padding: 0 1px; opacity: 0.55; }",
				".easy-chipdel:hover { opacity: 1; color: var(--easy-danger); }",
				".easy-subblock { display: flex; flex-direction: column; gap: 5px; }",
				".easy-subblock + .easy-subblock { margin-top: 6px; }",
				".easy-groupbody { display: flex; flex-direction: column; gap: 4px;",
				"  padding: 4px 0 2px 8px; border-left: 1px solid var(--easy-line); }",
				".easy-personal { display: flex; flex-direction: column; gap: 8px; }",
				// The error line under a hand-typed number. Red, not the dim caption colour:
				// it has to be readable at a glance next to a focused input.
				".easy-rowdesc.is-error { color: var(--easy-danger); }",
								// ── 界面自定义: readability (0.14.0) ──────────────────
				//
				// Gated on `data-easy-read="on"`. When every control is at its
				// native value the attribute is `off` and NONE of these rules apply —
				// that is what makes 「系统原生」 literally true rather than an imitation.
				//
				// `!important` is required, not defensive: the host sets font-weight and
				// line-height on hundreds of specific selectors, and any of them would
				// outrank a plain universal rule.
				"body[data-easy-read=\"on\"] *:not(" + PERSONAL_EXEMPT + ") {",
				"  -webkit-text-stroke: var(--easy-read-stroke, 0 transparent) !important;",
				"  font-weight: var(--easy-read-weight, inherit) !important;",
				"  letter-spacing: var(--easy-read-ls, normal) !important;",
				"  line-height: var(--easy-read-lh, normal) !important;",
				"}",
				// The shadow and the glow are two independent switches, so they are two
				// properties joined in one declaration. Sharing `text-shadow` would make
				// the last writer win and silently drop one of them.
				//
				// **The effect glow is deliberately NOT in this rule** (0.18.1).
				// This selector matches EVERY text element on the page, so splicing
				// `--easy-copy-fx-glow` in here painted the running-label effect onto
				// headings, body copy, the sidebar and the settings panel. The
				// effect belongs to one line, so it gets its own scoped rule below.
				"body[data-easy-read=\"on\"] *:not(" + PERSONAL_EXEMPT + ") {",
				"  text-shadow: var(--easy-read-shadow, none),",
				"    var(--easy-read-glow, none) !important;",
				"}",
				// The exemption has to be restated: the universal rule above also
				// matches these elements' ancestors, and text-shadow inherits.
				"body[data-easy-read=\"on\"] :is(" + PERSONAL_EXEMPT + ") {",
				"  text-shadow: none !important;",
				"  -webkit-text-stroke: 0 transparent !important;",
				"  letter-spacing: normal !important;",
				"}",
				// ── 思考文案效果增强: glyph styles (0.19.0) ──
				//
				// Three options, each one of which changes the GLYPHS and nothing
				// else. 0.18.x shipped a `text-shadow` halo; measured at 3x zoom it
				// made the label visibly SOFTER than the native one, because dense
				// Chinese strokes have halos that overlap into a smudge. A background
				// glow is not emphasis, it is blur.
				//
				// So the declarations come from `COPY_FX_STYLES` and are applied per
				// level. Every option is scoped to `[data-chat-running]` so the rest
				// of the page is untouched, and none of them adds an animation.
				//
				// `color` is set here rather than left to the theme because that is
				// the whole point of 提亮 — but note it is the one property
				// 「可读性增强」 does NOT own, so the two can be on at once.
				"body[data-easy-copy-fx=\"1\"] [data-chat-running] [class*=\"runningText\"] { color: #cfe4ff !important; }",
				"body[data-easy-copy-fx=\"2\"] [data-chat-running] [class*=\"runningText\"] { color: #cfe4ff !important; font-weight: 500 !important; }",
				"body[data-easy-copy-fx=\"3\"] [data-chat-running] [class*=\"runningText\"] { color: #cfe4ff !important; -webkit-text-stroke: 0.3px rgba(200, 225, 255, 0.6) !important; }",
				// ── 自定义思考 (0.14.0, gated in 0.15.1) ─────────────
				//
				// The host marks the running row with `data-chat-running`, a STABLE
				// attribute; its class names are hashed (`V4vHZW_runningIcon`), so
				// every selector below matches on `[class*=…]`.
				//
				// **Every rule is gated on `data-easy-think="on"`.** In 0.14.0 they
				// applied unconditionally and together they erased the native
				// whale: `runningWhaleStill` was hidden, and `runningWhaleAnimated`
				// received `background-image: none` (the variable's fallback),
				// overriding the host's `background: currentColor` + mask. The
				// icon box was also stretched to the 36px default, so what was
				// left on screen was an empty 36px frame.
				//
				// Gating means 「no custom pattern」 injects literally nothing, so
				// the native icon cannot be affected — not by a mistake here, and
				// not by a future host change to the whale's internals.
				// The custom icon is drawn by a pseudo element on the icon BOX,
				// the same technique that made the copy reliable.
				//
				// Every earlier attempt painted `runningWhaleAnimated` — an empty
				// span the host owns. That works in isolation (verified in a real
				// engine) but never showed up in the app, and the observation that
				// would have explained it could not be captured: `applyThinkIcon`
				// runs on config change, when no running row exists.
				//
				// A pseudo element on `runningIcon` depends on nothing the host
				// renders inside it. If the box exists, the picture is drawn.
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningIcon\"] {",
				"  width: var(--easy-think-size, 14px) !important;",
				"  height: var(--easy-think-size, 14px) !important;",
				// The host sets `contain: strict` on this box, which clips a larger
				// custom icon to the 14px footprint, and `overflow: hidden` with it.
				"  contain: none !important;",
				"  overflow: visible !important;",
				"  position: relative !important;",
				"}",
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningIcon\"]::before {",
				// No image, no layer. `content: ""` with an unset variable still
				// paints a fully transparent box, and because the host content
				// below is hidden that box is the ONLY thing on screen — an empty
				// frame where the whale used to be.
				//
				// `var(--easy-think-img, none)` makes the layer disappear when the
				// variable is unset, so the fallback path can never leave a hole.
				"  content: \"\" !important;",
				"  position: absolute !important;",
				"  inset: 0 !important;",
				"  background-image: var(--easy-think-img, none) !important;",
				"  background-size: contain !important;",
				"  background-repeat: no-repeat !important;",
				"  background-position: center !important;",
				"  pointer-events: none !important;",
				"  z-index: 1 !important;",
				"}",
				// Whatever the host drew inside the box is hidden — the whale, in
				// both its static and animated forms. The pseudo element is the only
				// visible thing, so no ordering or mask fight can hide it.
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningIcon\"] > * {",
				"  visibility: hidden !important;",
				"}",
				// The gate follows the CONFIG, but the picture follows the URL. When
				// a pack is selected yet no blob is usable (still loading, or the URL
				// died), `data-easy-think` says `on` while the variable is empty —
				// and an empty pseudo element over hidden host content is a blank
				// icon. `data-easy-think-img` is set only when a real URL exists, so
				// the two can never disagree.
				"body[data-easy-think=\"on\"][data-easy-think-img=\"none\"] [data-chat-running] [class*=\"runningIcon\"]::before {",
				"  content: none !important;",
				"}",
				"body[data-easy-think=\"on\"][data-easy-think-img=\"none\"] [data-chat-running] [class*=\"runningIcon\"] > * {",
				"  visibility: visible !important;",
				"}",
				// The native row is a fixed 28px box, so a 48px icon would be
				// clipped. Let the row size to its content instead.
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningContent\"] {",
				"  height: auto !important;",
				"}",
				// ── the label scales with the icon (0.17.0) ────────────
				//
				// The host's own geometry is `align-items: center` on a row that
				// is exactly as tall as its tallest child, with the icon and the
				// text sharing one font-derived size. Replacing the icon size
				// broke that: the row kept its 28px and the text kept 12px while
				// the icon grew, so the icon was clipped and the text sat on the
				// wrong baseline.
				//
				// `--easy-think-font` is published by `applyThinkIcon()` from the
				// SAME `size` that drives the icon, so the two cannot drift. The
				// ratio and its 12–24px clamp live in `thinkFontPx()`.
				//
				// `line-height: 1.4` matches the host's 22px on a 16px base and
				// keeps the glyph box inside the row as the font grows. It is
				// unitless on purpose: a px value would have to be recomputed
				// alongside the font size, and a stale one clips descenders.
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningText\"] {",
				"  font-size: var(--easy-think-font, 12px) !important;",
				"  line-height: 1.4 !important;",
				"  align-self: center !important;",
				"}",
				// The row must be tall enough for whichever is bigger — the icon or
				// the scaled text — and the icon must stay vertically centred in it.
				// `min-height` rather than `height` so a taller icon still fits.
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningContent\"] {",
				"  min-height: max(calc(28px + var(--dsh-content-font-delta, 0px)), var(--easy-think-size, 14px)) !important;",
				"  align-items: center !important;",
				"  margin-top: 0 !important;",
				"}",
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningIcon\"] {",
				"  flex: 0 0 auto !important;",
				"  align-self: center !important;",
				"}",
				// …and the 0.15.6 cap must clear the icon, or it undoes the line
				// above. `max-height: 28px` was added for long COPY, but it is
				// ungated, so it also capped the row around a custom icon.
				//
				// Measured in Chromium with a custom icon: 32px → 4px clipped,
				// 36px (the default) → 8px, 40px → 12px, 48px → 20px, 72px → 44px.
				// Anything above 28px was cropped, including the out-of-the-box
				// size — which is what 「已选图案没正确显示」 looked like.
				//
				// `max(28px, icon)` keeps the copy cap (text is nowrap+ellipsis
				// anyway, so it can no longer grow the row) while letting the row
				// grow to fit whatever icon size is configured.
				"body[data-easy-think=\"on\"] [data-chat-running] [class*=\"runningContent\"] {",
				"  max-height: max(calc(28px + var(--dsh-content-font-delta, 0px)), var(--easy-think-size, 14px)) !important;",
				"}",
				// ── a long copy line must not grow the row ────────────
				//
				// 0.15.5 tried `max-height` + `overflow: hidden` +
				// `text-overflow: ellipsis` and it did NOTHING. Measured in
				// Chromium: a 200-character line still measured 2481px wide, and
				// `scrollWidth === clientWidth` — nothing was being clipped.
				//
				// The reason is that `overflow: hidden` only PERMITS clipping; it
				// does not create a boundary. Both boxes are auto-width, so their
				// width is decided by the content: a longer line makes a wider
				// box, forever, and there is never an overflow to elide. That is
				// exactly the 「一直延长」 the user reported — the row grows to the
				// right and pushes the timer out of view.
				//
				// The missing piece is an UPPER BOUND. With `max-width: 100%` the
				// same 200-character line measures 880px inside a 900px box and
				// `scrollWidth 2481 > clientWidth 880`, so the ellipsis fires.
				//
				// The budget, measured at the host's own metrics (12px font, 22px
				// line-height, 14px icon + 6px gap) and counting the
				// 「，用时 12 秒 ···」 tail:
				//   920px → 68 CJK chars, 680px → 48, 600px → 41, 480px → 31.
				// The editor advises 30, which fits even a 480px window.
				//
				// This is a DISPLAY rule: the stored copy stays whole.
				//
				// 0.17.0: the cap is now GATED OFF while a custom icon size is in
				// play. It was ungated, so it re-clamped the row to 28px even
				// after the rules above had raised it to fit a 48px icon — the
				// icon was cropped by exactly the amount it had grown, which is
				// what 「调大图案后文案错位」 looked like from the outside. The
				// width bound (the part that actually stops a long line) stays
				// ungated, because it is about the copy and not about the icon.
				//
				// ── 0.26.0: the whole block is gated on a CUSTOM COPY ──
				//
				// Every one of these declarations exists for one case only: a
				// long line from 自定义思考文案 must not widen the row. With no
				// custom copy the host owns the label and already handles its own
				// overflow, so none of this should apply.
				//
				// It used to apply UNCONDITIONALLY, and that is what made 「关闭
				// 思考文案效果增强」 not actually restore the native look. Measured
				// with every switch off, plugin on vs plugin CSS removed:
				//
				//   white-space   normal → nowrap
				//   overflow      visible → hidden
				//   text-overflow clip → ellipsis
				//   content max-height  none → 32px
				//   content overflow    visible → hidden
				//
				// Colour, weight, size, line-height, letter-spacing, stroke and
				// shadow were identical — these five were the entire difference.
				//
				// Gated on `data-easy-think-copy`, which is exactly "a custom copy
				// pack is configured". Note the old `:not([data-easy-think="on"])`
				// variant is gone too: the row height must be free whenever the
				// host's own label is in use, whatever the icon is doing.
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningContent\"] {",
				"  max-width: 100% !important;",
				"  max-height: calc(28px + var(--dsh-content-font-delta, 0px)) !important;",
				"  overflow: hidden !important;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] {",
				"  max-width: 100% !important;",
				"  overflow: hidden !important;",
				"  white-space: nowrap !important;",
				"  text-overflow: ellipsis !important;",
				"}",
				// ── the timer must survive a long copy line ────────────
				//
				// Decision A.4: the right-hand timer stays fully visible, always.
				// The host puts both halves in ONE text node
				// (`深度求索中，用时 12 秒 ···`), so a single `text-overflow:
				// ellipsis` on it would eat the timer along with the copy — the
				// longer the copy, the more of the clock disappears.
				//
				// So the plugin splits the node at paint time: the copy goes into
				// its own child element and the timer tail into another. Only the
				// copy is allowed to shrink; the tail is `flex: 0 0 auto`.
				//
				//   <span class="…runningText">            ← made a flex row
				//     <span data-easy-copy-part>自定义文案…</span>   ← shrinks + …
				//     <span data-easy-tail-part>，用时 12 秒 ···</span> ← never shrinks
				//   </span>
				//
				// With no custom copy the two parts are never created, so the
				// host's own single node stays exactly as it was.
				// ── the custom copy, drawn by CSS ──────────────
				//
				// The label text comes from `::before` fed by a variable. React
				// owns the real text node and may rewrite it as often as it likes;
				// a pseudo-element is outside its reach, so the custom copy cannot
				// be knocked out by a re-render.
				//
				// This replaces the split, which required MOVING the host's text
				// node into our own wrapper. React put it straight back on every
				// clock tick — measured 574 paints with 0 writes reaching the
				// screen, because each write went into a detached copy.
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] {",
				"  display: inline-flex !important;",
				"  align-items: center !important;",
				"  min-width: 0 !important;",
				"  visibility: visible !important;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"]::before {",
				"  content: var(--easy-copy, \"\") !important;",
				"  min-width: 0 !important;",
				"  overflow: hidden !important;",
				"  white-space: nowrap !important;",
				"  text-overflow: ellipsis !important;",
				"  visibility: visible !important;",
				"}",
				// Everything the host rendered inside the label is hidden AND
				// removed from the flex layout.
				//
				// `visibility: hidden` was not enough: a hidden box still occupies
				// its full width, so the `::after` clock sat after a wide invisible
				// gap — the 「文案和计时器之间多出很多空格」 report. `display: none`
				// takes the host's nodes out of layout entirely, which is what lets
				// the two pseudo elements sit next to each other.
				//
				// The row keeps its height because `runningContent` sizes to its
				// tallest child and the icon still holds it open.
				// Only the PLAIN duplicate is hidden. `> *` also matched the decoration
				// layer, and that layer is where the host keeps its shimmer: a duplicate
				// of the label that a mask sweeps across. Hiding it is why a custom copy
				// had no sweep at all.
				//
				// The decoration still carries the HOST's text, so its glyphs are made
				// invisible and the custom copy is painted in their place — the host's
				// own mask, its own animation, its own colours. Nothing is re-implemented
				// here; we only supply the words.
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] > [class*=\"_content\"]:not([class*=\"_highlight\"]) {",
				"  display: none !important;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"_decoration\"] [class*=\"_text\"] {",
				"  visibility: hidden !important;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"_decoration\"] [class*=\"_text\"]::before {",
				"  content: var(--easy-copy) var(--easy-clock) !important;",
				"  visibility: visible !important;",
				"}",
				// The timer is drawn by `::after` from its own variable, the same
				// way the copy is drawn by `::before`. Hiding the host subtree
				// without a replacement is what made the clock disappear.
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"]::after {",
				"  content: var(--easy-clock, \"\") !important;",
				"  flex: 0 0 auto !important;",
				"  white-space: nowrap !important;",
				"  visibility: visible !important;",
				"  margin-left: 0 !important;",
				"}",
				// The pseudo elements are the only content now; no gap between them.
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] {",
				"  display: flex !important;",
				"  align-items: center !important;",
				"  min-width: 0 !important;",
				"  gap: 0 !important;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] [data-easy-copy-part] {",
				"  min-width: 0 !important;",
				"  overflow: hidden !important;",
				"  white-space: nowrap !important;",
				"  text-overflow: ellipsis !important;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] [data-easy-tail-part] {",
				"  flex: 0 0 auto !important;",
				"  white-space: nowrap !important;",
				"}",
				// The host's own text node, moved here so React keeps updating it
				// (and the clock keeps ticking) without it being painted twice.
				//
				// NOT gated on `data-easy-think-copy`, deliberately. The split is
				// irreversible — once the host node lives in this wrapper it never
				// goes back — so if the gate later turns off, a gated rule would
				// vanish and leave the host string painting ALONGSIDE the custom
				// one. Two labels stacked read as 「变回原生文案」. The hidden
				// source must stay hidden for as long as it exists.
				"[data-easy-host-src] {",
				"  display: none !important;",
				"}",
				// ── the first-frame gate (0.15.2) ──────────────────
				//
				// A MutationObserver callback runs in a microtask, so it is
				// always later than the host's own render of a new running row.
				// Reacting faster cannot close that gap; the only way to keep
				// the host's string from being seen is to keep the label hidden
				// until it has been rewritten.
				//
				//   body[data-easy-think-copy="on"]   a custom pack is configured
				//   [data-easy-copy-ready]            this row has been rewritten
				//
				// `visibility`, not `display`: the box keeps its size, so the row
				// never reflows when the label appears.
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"] {",
				"  visibility: hidden;",
				"}",
				"body[data-easy-think-copy=\"on\"] [data-chat-running] [class*=\"runningText\"][data-easy-copy-ready] {",
				"  visibility: visible;",
				"}",
				// ── the ongoing status dot ────────────────────────
				//
				// The host draws `ongoing` as an SVG spinner (`_spinner_1i3xo_37`)
				// whose two animations it turns OFF under
				// `prefers-reduced-motion: reduce`. The plugin owns its own
				// keyframes rather than borrowing the host's, because the host's
				// names carry a hash (`_dsh-state-dot-spin_1i3xo_1`) that changes
				// with the build — a rule pinned to one would die on the next
				// release, which is exactly how `_pending` rotted.
				"@keyframes easyThinkSpin { to { transform: rotate(360deg); } }",
				"@keyframes easyThinkDash {",
				"  0% { stroke-dasharray: 12 150; stroke-dashoffset: 0; }",
				"  50% { stroke-dasharray: 24 150; stroke-dashoffset: -6; }",
				"  100% { stroke-dasharray: 12 150; stroke-dashoffset: 0; }",
				"}",
				// Decision C.9: the user's switch wins over the system
				// preference, the same rule the wallpaper already follows via
				// `ignoreReducedMotion`. Only inside the media query, so a user
				// who has not asked for motion keeps the host's calm behaviour.
				"@media (prefers-reduced-motion: reduce) {",
				"  body[data-easy-ignore-motion=\"on\"] [class*=\"spinnerMotion\"] {",
				"    animation: easyThinkSpin 1.5s linear infinite !important;",
				"  }",
				"  body[data-easy-ignore-motion=\"on\"] [class*=\"spinnerArc\"] {",
				"    animation: easyThinkDash 1.5s ease-in-out infinite !important;",
				"  }",
				// The host switches these off itself when the OS asks for reduced motion.
				// The switch above already means 「覆盖系统设置，继续播放动画」 for the status
				// dot; these rules extend the same intent to the host's own shimmer and whale,
				// using the host's animation (read from its stylesheet) and its own nodes.
				"body[data-easy-ignore-motion=\"on\"] [data-chat-running] [class*=\"_decoration\"] {",
				"  display: block !important;",
				"}",
				"body[data-easy-ignore-motion=\"on\"] [data-chat-running] [class*=\"_sweep\"] {",
				"  animation: var(--easy-host-sweep-anim, none) !important;",
				"}",
				"body[data-easy-ignore-motion=\"on\"] [data-chat-running] [class*=\"_highlight\"] {",
				"  animation: var(--easy-host-highlight-anim, none) !important;",
				"}",
				"body[data-easy-ignore-motion=\"on\"]:not([data-easy-think=\"on\"]) [data-chat-running] [class*=\"runningWhaleAnimated\"] {",
				"  display: none !important;",
				"}",
				// ── the whale (0.31.0) ──
				//
				// Measured on this build: `runningWhaleAnimated` is an EMPTY span whose only
				// paint source is a `mask-image` — with no background to mask it draws
				// nothing. The visible whale is the SVG path inside `runningWhaleStill`.
				//
				// So the still variant is forced visible in every preference state, and the
				// sway is added on top of it: the host animates neither variant, which is why
				// 「原生鲸鱼本来就会摆动」 never reproduced here. `:not([data-easy-think="on"])`
				// leaves the custom-pattern path untouched — that one hides the box on purpose.
				"body:not([data-easy-think=\"on\"]) [data-chat-running] [class*=\"runningWhaleStill\"] {",
				"  display: initial !important;",
				"}",
				"body:not([data-easy-think=\"on\"]) [data-chat-running] [class*=\"runningWhaleAnimated\"] {",
				"  display: none !important;",
				"}",
				"}",
				// One stroked path, so a tail cannot move on its own: the whole icon sways
				// around a low pivot, which reads as the tail driving the head.
				"@keyframes easyWhaleSway {",
				"  0%, 100% { rotate: -5deg; translate: 0 0; }",
				"  50%      { rotate:  5deg; translate: 0 -0.5px; }",
				"}",
				"body:not([data-easy-think=\"on\"]) [data-chat-running] [class*=\"runningWhaleStill\"] svg,",
				"body:not([data-easy-think=\"on\"]) [data-chat-running] svg[class*=\"runningWhaleStill\"] {",
				"  animation: easyWhaleSway 2s ease-in-out infinite !important;",
				"  transform-origin: 50% 70% !important;",
				"}",
				// With the switch off, the system's preference wins for the sway too: the
				// whale stays visible (that is a bug fix, not an effect) but stops moving.
				"@media (prefers-reduced-motion: reduce) {",
				"  body:not([data-easy-ignore-motion=\"on\"]):not([data-easy-think=\"on\"]) [data-chat-running] svg[class*=\"runningWhaleStill\"] {",
				"    animation: none !important;",
				"}",
				"}",
				// ── 留白高度 ─────────────────────────────
				//
				// Padding on the scroll container itself. That is what makes it work
				// with the pin: `padding-bottom` is part of `scrollHeight`, so
				// `floor = scrollHeight - clientHeight` grows by the same amount and
				// the newest row ends up that far above the bottom edge.
				//
				// Gated on `data-easy-pin="on"` — decision (a): with the switch off
				// the gap is meaningless and must not apply.
				"body[data-easy-pin=\"on\"] [class*=\"_scrollBody\"] {",
				"  padding-bottom: var(--easy-scroll-pad, 0px) !important;",
				"}",				// ── 对话高度 (0.25.0) ────────────────────
				//
				// The composer is a sticky child of the scroll body, so a
				// `margin-top` on it is space between the last row and the input
				// box — and, being inside `scrollHeight`, it is also space the
				// pin's `floor` already accounts for. That is the whole of the
				// "must work together with 消息自动贴底" requirement: no second
				// code path, no gate.
				//
				// Scoped to the active phase. In the hero layout (an empty
				// session) the composer is centred rather than seated, and a gap
				// there would push the whole column down.
				"[data-conversation-content][data-content-phase=\"active\"] [data-composer-seat] {",
				"  margin-top: var(--easy-chat-gap, 0px) !important;",
				"}",
				// ── 界面不透明度 (0.25.0) ────────────────
				//
				// The app frame is the one box that covers the window behind
				// every panel, and the panels are already transparent, so tinting
				// the frame is exactly what "界面不透明度" means: it is what the
				// panels sit on.
				//
				// `color-mix` against the host's own base colour, so the tint
				// follows the theme instead of guessing a hex. The `rgba()`
				// declared first is the fallback for an engine without
				// `color-mix` — same value, taken from the fraction variable —
				// and the later declaration wins wherever `color-mix` parses.
				//
				// Gated on `data-easy-ui="on"`: at 100% no rule is written and the
				// native frame is untouched. While a pack plate is painted the frame
				// itself must yield too — otherwise this UI-opacity tint sits above
				// the plate and every transparent conversation tab shows this wash
				// instead of the pack's own paperOpacity / plateOpacity gradient.
				// With no plate layer (slider at 0) the tint below stays as before.
				"body[data-easy-ui=\"on\"]:not([data-easy-plate-active=\"on\"]) " + SHELL_FRAME_SELECTOR + " {",
				"  background-color: rgba(11, 15, 20, var(--easy-ui-frac, 0.15)) !important;",
				"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-plate-active=\"on\"] " + SHELL_FRAME_SELECTOR + " {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				// The titlebar band clears: the user wants it as transparent as the
				// conversation column. Measured — it was `color(srgb … / 0.3)` at 40px
				// tall, painted by this rule while the plate was on.
				"body[data-easy-ui=\"on\"] " + SHELL_FRAME_SELECTOR + "::before {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				"body[data-easy-ui=\"on\"] " + SHELL_FRAME_SELECTOR + "::after {",
				"  background-color: rgba(11, 15, 20, var(--easy-ui-frac, 0.15)) !important;",
				"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;",
				"  background-image: none !important;",
				"}",
				// 0.33.0: layers mounted under `body` by the host or another plugin. The
				// attribute is set by `paintLooseSurfaces()` only for boxes that paint
				// nothing and have nothing painted behind them, so this rule never touches a
				// surface that already has its own fill.
				"[data-easy-surface] {",
				"  background-color: rgba(11, 15, 20, var(--easy-ui-frac, 0.15)) !important;",
				"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;",
				"  border-radius: var(--dsw-radius-md, 12px);",
				"}",
				// ── control layer: switches (0.36.21) ───────────────────
				// Fill opacity is exactly `--easy-ui-a`: the same slider drives the
				// surface and the control. What changes is the colour source (foreground
				// / brand tokens, not the dark bg-base) and the derived ink layer
				// (`--easy-ctl-ink-a`, written by applyUiAlpha) for the keyline, thumb
				// and active glow. No boost token, no fixed opacity, no border-radius
				// override. The inline background on marked nodes reads these variables
				// so state changes (`aria-checked`, `:checked`) work with zero rescans.
				//
				// OFF thumb is a deep ink core (`#08101c`), alpha grown from the same
				// ink layer and clamped at 100% (15% slider -> 42% ink -> 80% core).
				// ON keeps the light foreground thumb at the plain ink alpha (42% at
				// 15%). The luminance flip (dark core vs light core) is the state cue
				// the two identical light thumbs were missing; track fill alpha is
				// unchanged in both states.
				"body[data-easy-ui=\"on\"] [data-easy-control=\"switch\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-alias-label-secondary, #c7ccd6) var(--easy-ui-a, 15%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--dsw-alias-label-primary, #f2f4f8) var(--easy-ctl-ink-a, 0%), transparent);",
				"  --easy-ctl-glow: transparent;",
				"  --easy-ctl-thumb: color-mix(in srgb, #08101c min(100%, calc(var(--easy-ctl-ink-a, 0%) * 1.9)), transparent);",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line) !important;",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"switch\"][aria-checked=\"true\"],",
				"body[data-easy-ui=\"on\"] input[type='checkbox']:checked + [data-easy-control=\"switch\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ui-a, 15%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%), transparent);",
				"  --easy-ctl-glow: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%), transparent);",
				"  --easy-ctl-thumb: color-mix(in srgb, var(--dsw-alias-label-primary, #f4f6fa) var(--easy-ctl-ink-a, 0%), transparent);",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line), 0 0 6px var(--easy-ctl-glow) !important;",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"switch\"]::after {",
				"  background-color: var(--easy-ctl-thumb) !important;",
				"}",
				// ── control layer: actions and fields (P1-1) ─────────────
				// Same fill alpha as the surface (`--easy-ui-a`), same ink alpha for
				// outline/glow. Neutral = secondary/outline/filled chips/fields;
				// accent = primary buttons and active/expanded/pressed states; danger
				// uses the host error token. Stateful controls (aria-pressed / selected
				// tabs / radio-checkbox) start transparent and flip to accent via CSS;
				// ghost/icon/text buttons are never marked, so they stay bare.
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"field\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-alias-label-secondary, #c7ccd6) var(--easy-ui-a, 15%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--dsw-alias-label-primary, #f2f4f8) var(--easy-ctl-ink-a, 0%), transparent);",
				"  color: var(--easy-ctl-neutral-fg, var(--dsw-alias-label-primary, #f2f4f8)) !important;",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line) !important;",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-accent\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"][aria-expanded=\"true\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"][class~=\"active\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"][class*=\"_active\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"][class*=\"-active\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"][data-state=\"active\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action\"][data-state=\"on\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-state\"][aria-pressed=\"true\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-state\"][role=\"tab\"][aria-selected=\"true\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-state\"][role=\"radio\"][aria-checked=\"true\"],",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-state\"][role=\"checkbox\"][aria-checked=\"true\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ui-a, 15%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%), transparent);",
				// The original filled button paired brand (now a 15% tint) with inverse
				// text. At low opacity the page shows through and the theme primary label
				// is readable; past the threshold applyUiAlpha publishes the host inverse
				// foreground in `--easy-ctl-accent-fg`, so both slider halves stay legible.
				"  color: var(--easy-ctl-accent-fg, var(--dsw-alias-label-primary, #f2f4f8)) !important;",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line), 0 0 5px color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%), transparent) !important;",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-state\"] {",
				"  --easy-ctl-fill: transparent;",
				"  --easy-ctl-line: transparent;",
				"  box-shadow: none !important;",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"action-danger\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--easy-danger) var(--easy-ui-a, 15%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--easy-danger) var(--easy-ctl-ink-a, 0%), transparent);",
				"  color: var(--easy-ctl-danger-fg, var(--dsw-alias-label-primary, #f2f4f8)) !important;",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line) !important;",
				"}",
				// ── warning-orange confirmations (scheme B) ──────────────
				// Question submit/next and plan approve keep the ordinary 15% brand
				// tint + 5px halo but use theme-aware warning orange text. The fill
				// alpha caps at 17% so orange keeps >=4.5:1 while the ink outline/glow
				// still tracks the raw slider.
				"body[data-easy-ui=\"on\"] [data-easy-control=\"warning-primary\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-warning-fill-a, 15%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%), transparent);",
				"  color: var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) !important;",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line), 0 0 5px color-mix(in srgb, var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%), transparent) !important;",
				"}",
				// ── approval tier: critical confirmation ─────────────────
				// Approval allow keeps the 8px halo and host card/strip surfaces, but
				// now shares the warning-orange text and gets a warm orange-tinted
				// fill (15% -> 16% dark / 10% light, capped at 24%) so orange stays
				// readable. Reject remains on the neutral action rule.
				"body[data-easy-ui=\"on\"] [data-easy-control=\"approval-allow\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) var(--easy-ctl-approval-warm-a, 16%), transparent);",
				"  --easy-ctl-line: color-mix(in srgb, var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) var(--easy-ctl-ink-a, 0%), transparent);",
				"  color: var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) !important;",
				"  box-shadow: inset 0 0 0 1px var(--easy-ctl-line), 0 0 8px color-mix(in srgb, var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) var(--easy-ctl-ink-a, 0%), transparent) !important;",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"approval-card\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-2, #1f2023)) var(--easy-ctl-approval-card-a, 72%), transparent);",
				"  -webkit-backdrop-filter: blur(8px);",
				"  backdrop-filter: blur(8px);",
				"}",
				"body[data-easy-ui=\"on\"] [data-easy-control=\"approval-strip\"] {",
				"  --easy-ctl-fill: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #fbbf24) calc(var(--easy-ctl-ink-a, 0%) * 0.34), transparent);",
				"}",
				"",
				// ── zoom hint bubble (the pack re-inks these via --easy-*) ────
				// Deliberately plain, like Chrome's zoom indicator: a small dark
				// pill with the percentage and nothing else. Two variables drive
				// it —`--easy-hint-scale` (base size × the panel's zoom) sets the
				// font, so the hint grows with the thing it reports.
				".easy-badge {",
				// The right column sits under floating plugin panels that climb to
				// ~2147483600 (the balance widget and friends), and a docked panel
				// paints its own children above anything in the 10000 range. The
				// hint is transient and pointer-transparent, so it belongs above
				// all of them. Since 0.5.5 no style pack paints a full-screen
				// overlay any more, so there is no boot intro to stay under.
				"  position: fixed; z-index: 2147483645 !important; pointer-events: none; user-select: none;",
				"  display: inline-flex; align-items: baseline; justify-content: center; gap: 1px;",
				"  padding: 6px 13px 7px;",
				// 20px is the size the old readout used; ×1.5 (the 150% default)
				// is the "+50%" this hint was asked for, and the zoom factor on top
				// of that is what makes the hint track the panel it reports.
				// `clamp` keeps it legible at 0.56× and stops a 220% base at 200%
				// zoom turning the pill into a slab.
				"  font: 600 calc(20px * clamp(0.7, var(--easy-hint-scale, 1.5), 2.2)) / 1 var(--easy-mono);",
				"  color: var(--easy-paper); white-space: nowrap;",
				"  background: var(--easy-panel-2);",
				"  border: 1px solid var(--easy-line-strong);",
				"  border-radius: 10px;",
				"  box-shadow: 0 4px 16px var(--dsw-alias-bg-mask-2, rgba(0,0,0,0.45));",
				"  opacity: 0; visibility: hidden;",
				"  transition: opacity .12s ease, visibility .12s; }",
				".easy-badge.is-on { opacity: 1; visibility: visible; }",
				".easy-badge.is-side { transform: translate(-50%, -50%); }",
				".easy-badge.is-chat { transform: translate(-50%, -100%); }",
				".easy-badge .easy-badge-num { font-weight: 600; letter-spacing: 0; }",
				".easy-badge .easy-badge-unit { font-size: 0.72em; opacity: 0.7; margin-left: 1px; }",
				// Visually hidden but announced: the live-region sentence.
				".easy-badge .easy-badge-sr { position: absolute; width: 1px; height: 1px;",
				"  margin: -1px; padding: 0; border: 0; overflow: hidden;",
				"  clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }",

				// ── settings console ────────────────────────────
				// Typography and shape follow the host settings page, which uses
				// the app's sans stack, 14px titles / 12px descriptions, no letter
				// spacing, and `border-radius` (plus the global superellipse
				// corner-shape) rather than any cut corner. A themed console that
				// invented its own serif and chamfer read as a different app.
				".easy-set { display: flex; flex-direction: column; gap: 12px; color: var(--easy-text); }",
				".easy-set-head { display: flex; flex-direction: column; gap: 9px; }",
				".easy-set-eyebrow { font-size: 12px; font-weight: 400; line-height: 18px;",
				"  color: var(--easy-text-dim); }",
				".easy-set-headrow { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; }",
				".easy-set-title { margin: 0; font-size: 18px; font-weight: 600; line-height: 24px;",
				"  color: var(--easy-paper); }",
				".easy-set-sub { flex: 1 1 220px; min-width: 150px; font-size: 12px; line-height: 18px;",
				"  color: var(--easy-text-dim); }",
				".easy-set-meter { display: flex; align-items: baseline; gap: 2px; padding: 3px 9px;",
				"  font-size: 12px;",
				"  border: 1px solid var(--easy-line-strong); color: var(--easy-accent-3);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-set-meternum { font-size: 14px; font-variant-numeric: tabular-nums; color: var(--easy-paper); }",
				".easy-set-meterden { font-size: 12px; opacity: 0.7; margin-left: 2px; }",
				// The lead word names what the figure counts. Without it the meter
				// read "25 / 25 开启" while the page showed 23 pack switches — the
				// other two are the centre's global switches.
				".easy-set-meterlead { font-size: 12px; opacity: 0.7; margin-right: 1px; }",
				".easy-set-action { padding: 4px 11px; cursor: pointer;",
				"  font-size: 12px; line-height: 18px; font-weight: 500; font-family: inherit;",
				"  color: var(--easy-text); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px);",
				"  transition: background .15s, color .15s, border-color .15s; }",
				".easy-set-action:hover:not(:disabled) { background: var(--easy-fill-2); color: var(--easy-paper);",
				"  border-color: var(--easy-line-strong); }",
				".easy-set-action:disabled { opacity: 0.4; cursor: default; }",
				// ── guide bar ────────────────────────────────────
				// Underline tabs, the shape the host's own settings pages use, so
				// the bar reads as part of DSH rather than as a second product.
				// The strip scrolls horizontally instead of wrapping: six labels
				// would otherwise break into two rows in a narrow settings pane and
				// push the whole console down.
				".easy-tabs { display: flex; align-items: flex-end; gap: 2px;",
				"  border-bottom: 1px solid var(--easy-line); overflow-x: auto;",
				"  scrollbar-width: none; }",
				".easy-tabs::-webkit-scrollbar { display: none; }",
				".easy-tabs.is-searching { opacity: 0.55; }",
				".easy-tab { flex: 0 0 auto; display: flex; align-items: center; gap: 5px;",
				"  padding: 7px 11px 9px; cursor: pointer; white-space: nowrap; font-family: inherit;",
				"  font-size: 13px; line-height: 20px; color: var(--easy-text-dim);",
				"  background: none; border: none; border-bottom: 2px solid transparent;",
				"  margin-bottom: -1px; transition: color .15s, border-color .15s; }",
				".easy-tab:hover { color: var(--easy-text); }",
				".easy-tab.is-on { color: var(--easy-paper); font-weight: 600;",
				"  border-bottom-color: var(--easy-accent); }",
				".easy-tablabel { font: inherit; }",
				// A search takes over the body, so the strip stops responding while
				// one is running: a tab that cannot change what is on screen is
				// disabled rather than silently inert.
				".easy-tabs.is-searching .easy-tab { pointer-events: none; }",
				".easy-tabs-note { margin-left: auto; padding: 0 4px 6px; white-space: nowrap;",
				"  font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-panel { display: flex; flex-direction: column; gap: 8px; }",

				// ── wallpaper panel ──────────────────────────────
				// The picker is a plain grid of square tiles: a thumbnail, the file
				// name, and a frame when selected. No fixed height, so a folder with
				// three files does not leave a canyon of empty space.
				".easy-wall { display: flex; flex-direction: column; gap: 8px; }",
				// The path box, the picker and the clear button share one row.
				// `.easy-text` is `width: 100%`, so without an explicit basis the
				// buttons get squeezed until their labels wrap one character per
				// line — which is exactly what a flex row of `width:100%` +
				// auto-sized children does. The input takes the remaining space
				// (`flex: 1 1 0` + `min-width: 0`), and every button is pinned to
				// its content width and told never to wrap.
				".easy-wall-dir { display: flex; gap: 6px; align-items: center; flex-wrap: nowrap; }",
				".easy-wall-dir .easy-text { flex: 1 1 0; width: auto; min-width: 0;",
				"  margin-top: 0; font-family: inherit; }",
				".easy-wall-dir > button { flex: 0 0 auto; white-space: nowrap; }",
				".easy-wall-grid { display: grid; gap: 8px; padding: 10px 0 2px;",
				"  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); }",
				".easy-wall-cell { position: relative; min-width: 0; }",
				".easy-wall-cell > .easy-wall-tile { width: 100%; height: 100%; }",
				".easy-wall-remove { position: absolute; top: 7px; right: 7px; width: 20px; height: 20px;",
				"  padding: 0; border-radius: 50%; border: 1px solid rgba(255,255,255,0.28);",
				"  background: rgba(0,0,0,0.48); color: rgba(255,255,255,0.8); opacity: 0.72;",
				"  cursor: pointer; z-index: 2; transition: opacity .15s, background .15s, border-color .15s; }",
				".easy-wall-remove::before, .easy-wall-remove::after { content: ''; position: absolute;",
				"  left: 50%; top: 50%; width: 9px; height: 1.5px; margin-left: -4.5px; margin-top: -0.75px;",
				"  border-radius: 1px; background: currentColor; }",
				".easy-wall-remove::before { transform: rotate(45deg); }",
				".easy-wall-remove::after { transform: rotate(-45deg); }",
				".easy-wall-remove:hover, .easy-wall-remove:focus-visible { opacity: 1;",
				"  background: rgba(190,48,48,0.86); border-color: rgba(255,255,255,0.55); }",
				".easy-wall-hiddenrow { display: flex; align-items: center; justify-content: space-between;",
				"  gap: 8px; padding: 2px 0 0; }",
				".easy-wall-hiddennote { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-wall-tile { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 5px;",
				"  cursor: pointer; text-align: left; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); transition: border-color .15s, background .15s; }",
				".easy-wall-tile:hover { border-color: var(--easy-line-strong); }",
				".easy-wall-tile.is-on { border-color: var(--easy-accent);",
				"  box-shadow: inset 0 0 0 1px var(--easy-accent); }",
				// The cursor ring is deliberately weaker than the playing ring:
				// two equal rings would make "browsing" and "playing" look the
				// same, which is the exact confusion the commit button exists
				// to remove.
				".easy-wall-tile.is-cursor { border-color: var(--easy-accent-3);",
				"  box-shadow: inset 0 0 0 1px var(--easy-accent-3); }",
				".easy-wall-kind { position: absolute; right: 4px; bottom: 4px;",
				"  padding: 0 5px; border-radius: var(--dsw-radius-xs, 4px);",
				"  font-size: 12px; line-height: 16px; color: var(--easy-paper);",
				"  background: rgba(0,0,0,0.55); }",
				".easy-wall-live { font-size: 12px; line-height: 16px; color: var(--easy-accent); }",
				".easy-wall-commit { display: flex; align-items: center; gap: 8px;",
				"  padding: 8px 0 2px; flex-wrap: nowrap; }",
				".easy-wall-commitname { flex: 1 1 0; min-width: 0; font-size: 12px; line-height: 18px;",
				"  color: var(--easy-text-dim); overflow: hidden; text-overflow: ellipsis;",
				"  white-space: nowrap; }",
				".easy-wall-commit > button { flex: 0 0 auto; white-space: nowrap; }",
				".easy-set-action.is-primary { color: var(--easy-paper);",
				"  background: var(--easy-accent); border-color: var(--easy-accent); }",
				".easy-set-action.is-primary:hover:not(:disabled) { color: var(--easy-paper);",
				"  background: var(--easy-accent); border-color: var(--easy-accent);",
				"  filter: brightness(1.1); }",
				".easy-wall-shot { position: relative; display: block; aspect-ratio: 16 / 9;",
				"  overflow: hidden; border-radius: 4px; background: var(--easy-fill-1);",
				"  font-size: 12px; line-height: 16px; color: var(--easy-text-dim);",
				"  display: flex; align-items: center; justify-content: center; }",
				".easy-wall-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }",
				".easy-wall-tag { font-size: 12px; line-height: 16px;",
				"  color: var(--easy-text-dim); }",
				".easy-wall-name { font-size: 12px; line-height: 18px; color: var(--easy-text-dim);",
				"  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
				".easy-wall-fit { display: flex; gap: 6px; padding: 4px 0 6px; flex-wrap: wrap; }",
				// The 返回 bar of the library sub-view. Pinned to the top of the
				// view rather than scrolled with it: the reason to be in this
				// view is to leave it again, so the way out cannot be below the
				// fold.
				".easy-wall-backbar { position: sticky; top: 0; z-index: 2;",
				"  display: flex; align-items: center; gap: 8px; padding: 4px 0;",
				"  background: var(--easy-panel); }",
				".easy-wall-backlabel { font-size: 13px; font-weight: 600; line-height: 20px;",
				"  color: var(--easy-paper); }",

				// ── 壁纸状态 card ─────────────────────────────────
				// A strip, not a card: thumbnail, three lines of text, and the
				// three buttons all on one baseline. Nothing here is a setting
				// except the buttons, so it carries no switch styling.
				//
				// The buttons moved INSIDE `.easy-status` in 0.11.0. On their own
				// row they cost 36px of height and left a wide empty band beside
				// the thumbnail — the row said "controls" while the text beside
				// it said "readout", which is the ambiguity the old layout had.
				".easy-status { display: flex; gap: 10px; align-items: center; padding: 2px 0;",
				"  flex-wrap: wrap; }",
				".easy-status-shot { flex: 0 0 auto; width: 64px; height: 36px;",
				"  display: flex; align-items: center; justify-content: center;",
				"  overflow: hidden; border-radius: var(--dsw-radius-sm, 8px);",
				"  background: var(--easy-fill-1); border: 1px solid var(--easy-line);",
				"  font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-status-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }",
				".easy-status-shot.is-empty { border-style: dashed; }",
				// The 140px floor is what makes the strip wrap instead of
				// crushing the name: with `flex-wrap` on the parent, the body
				// gives way once it can no longer hold 140px of text, and the
				// buttons drop to their own line.
				".easy-status-body { flex: 1 1 140px; min-width: 0; display: flex;",
				"  flex-direction: column; gap: 2px; }",
				".easy-status-name { font-size: 13px; font-weight: 500; line-height: 18px;",
				"  color: var(--easy-paper); overflow: hidden; text-overflow: ellipsis;",
				"  white-space: nowrap; }",
				".easy-status-name.is-empty { color: var(--easy-text-dim); font-weight: 400; }",
				".easy-status-meta { font-size: 11px; line-height: 15px; color: var(--easy-text-dim);",
				"  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
				".easy-status-note { font-size: 11px; line-height: 15px; color: var(--easy-text-dim);",
				"  opacity: 0.85; }",
				".easy-status-note.is-warn { color: var(--easy-accent-3); opacity: 1; }",
				// The button group is now a flex child of the strip. `flex: 0 0
				// auto` plus `nowrap` keeps the three labels intact; the strip
				// wraps as a whole on a narrow panel rather than squeezing them.
				".easy-status-btns { flex: 0 0 auto; display: flex; gap: 6px;",
				"  align-items: center; flex-wrap: nowrap; }",
				".easy-status-btns > button { flex: 0 0 auto; white-space: nowrap; }",
				// The inline way out of a system-level hold. One row, wrapping on
				// narrow panels, because the hint is a full sentence.
				".easy-status-fix { display: flex; align-items: center; gap: 6px;",
				"  flex-wrap: wrap; padding: 6px 0 0; font-size: 12px; line-height: 18px;",
				"  color: var(--easy-text-dim); }",
				".easy-status-fixbtn { flex: 0 0 auto; padding: 3px 9px; font-size: 12px;",
				"  line-height: 18px; font-family: inherit; cursor: pointer;",
				"  color: var(--easy-accent); background: transparent;",
				"  border: 1px solid var(--easy-accent);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-status-fixbtn:hover { background: var(--easy-panel-2); }",
				".easy-status-fixhint { flex: 1 1 auto; min-width: 0; opacity: 0.75; }",

				// ── 轮播列表编辑器 ────────────────────────────────
				// An inline panel, not a modal: the settings page already scrolls,
				// and a modal here would cover the list the user is choosing from.
				".easy-rot-tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 2px 0 4px; }",
				".easy-rot-select { flex: 0 1 200px; min-width: 120px; padding: 5px 8px;",
				"  font-size: 12px; line-height: 18px; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-rot-tools > button { flex: 0 0 auto; white-space: nowrap; }",
				".easy-rot-panel { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px;",
				"  margin: 2px 0 4px; background: var(--easy-panel-2);",
				"  border: 1px solid var(--easy-line-strong); border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-rot-panelhead { display: flex; align-items: baseline; gap: 8px; }",
				".easy-rot-paneltitle { font-size: 12px; font-weight: 600; line-height: 18px;",
				"  color: var(--easy-paper); }",
				".easy-rot-panelcount { margin-left: auto; font-size: 11px; line-height: 16px;",
				"  color: var(--easy-text-dim); font-variant-numeric: tabular-nums; }",
				// ── the list editor's picker ──
				//
				// The pool is the same grid of tiles the library renders, capped and
				// scrolling so a 200-file folder does not push 保存 off the bottom.
				// `overscroll-behavior: contain` keeps a wheel at the end of that
				// list from also scrolling the settings page behind it.
				".easy-rot-grid { display: grid; gap: 8px; padding: 6px 0 2px;",
				"  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));",
				"  max-height: 232px; overflow-y: auto; overscroll-behavior: contain; }",
				".easy-wall-tile.is-picked { border-color: var(--easy-accent-3);",
				"  box-shadow: inset 0 0 0 1px var(--easy-accent-3); }",
				// The number IS the saved order, so it is drawn, not implied by a
				// check mark.
				".easy-rot-badge { position: absolute; top: 4px; left: 4px;",
				"  min-width: 16px; padding: 0 3px; text-align: center;",
				"  font-size: 11px; line-height: 16px;",
				"  font-variant-numeric: tabular-nums; color: var(--easy-paper);",
				"  background: var(--easy-accent); border-radius: 999px; }",
				".easy-rot-picked { display: flex; flex-wrap: wrap; gap: 4px; padding: 2px 0 4px; }",
				".easy-rot-chip { display: flex; align-items: center; gap: 3px;",
				"  padding: 1px 2px 1px 5px; max-width: 100%;",
				"  background: var(--easy-fill-1); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-rot-chip.is-dead { border-color: var(--easy-danger); }",
				".easy-rot-chipno { flex: 0 0 auto; font-size: 11px; line-height: 16px;",
				"  font-variant-numeric: tabular-nums; color: var(--easy-accent); }",
				".easy-rot-chipname { flex: 0 1 auto; min-width: 0; max-width: 132px;",
				"  font-size: 11px; line-height: 16px; color: var(--easy-text);",
				"  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
				".easy-rot-chip.is-dead .easy-rot-chipname { color: var(--easy-danger); }",
				".easy-rot-chipbtn { flex: 0 0 auto; padding: 0 3px; cursor: pointer;",
				"  font-size: 11px; line-height: 16px; font-family: inherit;",
				"  color: var(--easy-text-dim); background: none; border: none; }",
				".easy-rot-chipbtn:hover:not(:disabled) { color: var(--easy-accent); }",
				".easy-rot-chipbtn:disabled { opacity: 0.3; cursor: default; }",
				".easy-rot-chipbtn.is-drop:hover:not(:disabled) { color: var(--easy-danger); }",
				".easy-rot-panelfoot { display: flex; align-items: center; gap: 6px; padding-top: 2px; }",
				".easy-rot-panelfoot > button { flex: 0 0 auto; white-space: nowrap; }",
				".easy-rot-panelfoot > span { flex: 1 1 0; min-width: 0; font-size: 11px; line-height: 16px;",
				"  color: var(--easy-text-dim); }",
				// ── cadence: interval / transition / duration as one block ──
				//
				// The label sits IN the control's line. A chip track does not need a
				// line of its own for a four-character name, and that freed line is
				// where the saved height comes from.
				".easy-tune { display: flex; flex-direction: column; gap: 3px;",
				"  padding: 6px 0; border-bottom: 0.5px solid var(--easy-line); }",
				".easy-tuneline { display: flex; align-items: center; gap: 8px;",
				"  min-width: 0; flex-wrap: wrap; }",
				".easy-tunename { flex: 0 0 auto; display: flex; align-items: baseline; gap: 6px;",
				"  font-size: 13px; line-height: 18px; color: var(--easy-text); white-space: nowrap; }",
				".easy-tuneval { font-size: 12px; line-height: 18px;",
				"  font-variant-numeric: tabular-nums; color: var(--easy-accent); }",
				".easy-tuneval.is-custom { color: var(--easy-accent-3); }",
				".easy-tuneline > .easy-choice { flex: 0 1 auto; min-width: 0; padding: 0;",
				"  row-gap: 4px; }",
				".easy-tuneline > .easy-choice > .easy-choice-btn { flex: 0 0 auto; padding: 4px 7px; }",
				".easy-tuneline.is-ms > .easy-range { flex: 1 1 120px; width: auto; min-width: 90px; }",
				".easy-tuneline.is-off { opacity: 0.72; }",
				// Seven interval chips and seven transition chips do not fit one
				// flex row at the panel's width; wrapping is the layout, not a
				// fallback.
				".easy-choice-wrap { flex-wrap: wrap; }",
				".easy-choice-wrap > .easy-choice-btn { flex: 1 1 62px; }",
				".easy-range:disabled { opacity: 0.4; cursor: default; }",
				// A three-way choice: three buttons in one track, the live one inked.
				// A <select> would be the obvious control, but the three strategies
				// need a sentence each and a dropdown cannot show them at once.
				".easy-choice { display: flex; gap: 0; padding: 5px 0 2px; }",
				// Beside a label the track must size to its buttons instead of
				// eating the row: `flex: 1 1 0` on every button is what makes it
				// stretch, so the inline variant opts out of both.
				".easy-choice.is-inline { flex: 0 0 auto; padding: 0; }",
				".easy-choice.is-inline > .easy-choice-btn { flex: 0 0 auto; padding: 3px 9px; }",
				".easy-choice-btn { flex: 1 1 0; min-width: 0; padding: 5px 6px; cursor: pointer;",
				"  font-size: 12px; line-height: 18px; font-family: inherit; white-space: nowrap;",
				"  color: var(--easy-text-dim); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line); border-right-width: 0;",
				"  transition: background .15s, color .15s; }",
				".easy-choice-btn:first-child { border-radius: var(--dsw-radius-sm, 8px) 0 0 var(--dsw-radius-sm, 8px); }",
				".easy-choice-btn:last-child { border-right-width: 1px;",
				"  border-radius: 0 var(--dsw-radius-sm, 8px) var(--dsw-radius-sm, 8px) 0; }",
				".easy-choice-btn:hover:not(:disabled) { color: var(--easy-text); }",
				".easy-choice-btn.is-on { color: var(--easy-paper); background: var(--easy-accent);",
				"  border-color: var(--easy-accent); }",
				".easy-choice-btn:disabled { opacity: 0.45; cursor: default; }",
				".easy-set-tools { display: flex; gap: 6px; align-items: center; }",
				// The header button's label changes when it arms, and a width change
				// would drag the search field sideways under the pointer that is
				// about to click again. The reservation is fixed, not scaled with
				// the text.
				".easy-set-tools > .easy-set-reset { min-width: 88px; text-align: center;",
				"  font-family: inherit; }",
				".easy-set-reset.is-armed { color: var(--easy-paper);",
				"  border-color: var(--easy-danger); background: var(--easy-fill-2); }",
				".easy-set-search { flex: 1 1 auto; min-width: 0; padding: 6px 10px;",
				"  font-size: 13px; line-height: 18px; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-set-search::placeholder { color: var(--easy-text-dim); opacity: 0.72; }",
				".easy-set-search:focus { outline: none; border-color: var(--easy-accent);",
				"  box-shadow: 0 0 0 1px var(--easy-line-strong); }",
				".easy-set-reset { padding: 6px 11px; cursor: pointer; white-space: nowrap;",
				"  font-size: 12px; line-height: 18px; font-weight: 500; font-family: inherit;",
				"  color: var(--easy-accent-3); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line-strong);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-set-reset:hover:not(:disabled) { background: var(--easy-fill-2); }",
				// A disabled reset must look disabled. Without the guard above, a
				// greyed-out button still lit up under the pointer, which reads as
				// "it works, it just looks quiet".
				".easy-set-reset:disabled { opacity: 0.4; cursor: default; }",
				".easy-set-empty { padding: 18px 0; text-align: center;",
				"  font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				// The 个性化 plan rows carry a state chip instead of a control.
				// A disabled switch would invite clicking; a word does not.
				".easy-plan-chip { flex: 0 0 auto; padding: 1px 7px; white-space: nowrap;",
				"  font-size: 11px; line-height: 16px; font-family: inherit;",
				"  color: var(--easy-text-dim); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px); }",

				// guide + warning strips
				".easy-set-guide { position: relative; display: flex; gap: 10px; padding: 10px 12px;",
				"  background: var(--easy-panel); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-md, 12px); }",
				".easy-set-guidetitle { flex: 0 0 auto; font-size: 13px; font-weight: 600; line-height: 20px;",
				"  color: var(--easy-accent-3); }",
				".easy-set-guidebody { flex: 1 1 auto; font-size: 12px; line-height: 18px;",
				"  color: var(--easy-text); opacity: 0.86; }",
				".easy-set-guideclose { flex: 0 0 auto; padding: 0 4px; cursor: pointer; background: none;",
				"  border: none; color: var(--easy-text-dim); font-size: 13px; line-height: 1; }",
				".easy-set-guideclose:hover { color: var(--easy-accent); }",
				".easy-set-warn { display: flex; flex-direction: column; gap: 4px; padding: 9px 12px;",
				"  background: var(--easy-panel); border: 1px solid var(--easy-line-strong);",
				"  border-left: 3px solid var(--easy-accent-3);",
				"  border-radius: var(--dsw-radius-md, 12px); }",
				".easy-set-warntitle { font-size: 13px; font-weight: 600; line-height: 20px; color: var(--easy-accent-3); }",
				".easy-set-warnbody { font-size: 12px; line-height: 18px; color: var(--easy-text); opacity: 0.8;",
				"  word-break: break-all; }",

				// pack picker
				".easy-packs { position: relative; display: flex; flex-direction: column; gap: 8px; }",
				".easy-packs-head { display: flex; align-items: baseline; gap: 8px; }",
				".easy-packs-title { font-size: 14px; font-weight: 600; line-height: 22px; color: var(--easy-paper); }",
				".easy-packs-en { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-packs-hint { margin-left: auto; font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-packs-edit { flex: 0 0 auto; align-self: center; margin-left: 6px; padding: 2px 9px;",
				"  cursor: pointer; white-space: nowrap; font-family: inherit; font-size: 11px; line-height: 16px;",
				"  color: var(--easy-accent-3); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line-strong); border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-packs-edit:hover { background: var(--easy-fill-2); }",
				".easy-packs-edit.is-editing { color: var(--easy-paper); border-color: var(--easy-accent); }",
				// Exactly three columns, not `auto-fill`. With `auto-fill` a wide
				// panel fits four cards in one row, so a fourth character shares the
				// first row instead of starting a new one. Three fixed columns make
				// the layout deterministic: 默认/清宵/赛博朋克 on row 1 and every
				// further character wrapping to column 1 of the next row — directly
				// under 默认. `minmax(0, 1fr)` lets a card shrink instead of
				// overflowing; the 768px media query still collapses to one column.
				// Five fixed columns. Measured on a 706px panel: (706 - padding - 4*8) / 5 ≈ 132px
				// per card, against 108.9px at six. A five-character 14px name takes 64px of
				// that, so five columns leave ~34px per side for a card mark — enough for the
				// snowflake and the wings to read, which six could not.
				//
				// The count stays fixed so the roster does not reflow while the panel is
				// resized; `minmax(0, 1fr)` lets a long name ellipsis instead of widening
				// its column.
				".easy-packs-grid { display: grid; gap: 8px;",
				"  grid-template-columns: repeat(5, minmax(0, 1fr)); }",
				// Six columns, 58px tall. Six fixed columns rather than
				// `auto-fill`: the column count must not depend on the window, or
				// the grid reflows while the settings panel is being resized.
				// `minmax(0, 1fr)` lets a long pack name ellipsis instead of
				// widening its column.
				//
				// The plate is inline (see the roster's `plate`/`plateBase`), so no
				// background is set here — this rule only owns the box.
				".easy-packcard { position: relative; display: flex; flex-direction: column;",
				"  align-items: center; justify-content: center;",
				"  aspect-ratio: 140 / 58; height: auto; box-sizing: border-box;",
				"  container-type: inline-size; padding: 0; overflow: hidden;",
				"  text-align: center; cursor: pointer; color: var(--easy-text); background: var(--easy-panel);",
				"  border: 1px solid var(--easy-line);",
				"  border-radius: 11.43% / 27.59%;",
				"  transition: border-color .15s, background .15s, transform .15s; }",
				".easy-packcard:hover:not(:disabled) { border-color: var(--easy-line-strong); background: var(--easy-panel-2); }",
				".easy-packcard:disabled { cursor: progress; opacity: 0.75; }",
				// Two centred rows, no glyph. 14px with 16px line-height; the English
				// line is 0.6x at 8.4px and reads as secondary. Both sizes are stated
				// here and nowhere else, so a per-pack rule cannot desynchronise them.
				// Two centred rows, and the text is outlined against the mark.
				//
				// The decoration now spans the whole tile (see the per-pack motif rules
				// below), so legibility cannot rely on the mark staying out of the way.
				// The outline is four stacked shadows in `--ink`, which each pack sets
				// to its OWN surface base — not black — so the edge reads as the plate
				// showing through rather than as a stroke.
				".easy-packcard-name { font-size: 10.144927536cqw; font-weight: 600; line-height: 11.594202899cqw;",
				"  color: var(--easy-paper); text-align: center;",
				"  text-shadow: 0 0 2px var(--ink, #12141a), 0 0 2px var(--ink, #12141a),",
				"    0 0 3px var(--ink, #12141a), 0 0 5px var(--ink, #12141a);",
				"  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
				".easy-packcard-en { margin-top: 3.623188406cqw; font-size: 8.695652174cqw; line-height: 10.869565217cqw; letter-spacing: 0.07em;",
				"  color: rgba(255, 255, 255, 0.60);",
				"  font-family: var(--easy-mono, ui-monospace, monospace); text-align: center;",
				"  text-shadow: 0 0 2px var(--ink, #12141a), 0 0 2px var(--ink, #12141a),",
				"    0 0 3px var(--ink, #12141a);",
				"  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
				".easy-packcard-hole { width: 6.52173913cqw; height: 6.52173913cqw; border-radius: 50%;",
				"  border: 1.5px solid var(--easy-line-strong); flex: 0 0 auto; }",
				".easy-packcard.is-failed { border-color: var(--easy-danger); }",
				".easy-packcard.is-failed .easy-packcard-on { color: var(--easy-danger); }",
				// The running character is marked by its frame alone. An inner ring
				// doubles the border's visual weight without moving the box, and the
				// tinted plate carries the rest of the highlight.
				".easy-packcard.is-active { border-color: var(--easy-accent); background: var(--easy-panel-2);",
				"  box-shadow: inset 0 0 0 1px var(--easy-accent); }",
				// The plain hover rule is more specific (0,3,0) than `.is-active`
				// (0,2,0), so without this the running card would lose its accent
				// border the moment the pointer crossed it.
				".easy-packcard.is-active:hover:not(:disabled) { border-color: var(--easy-accent);",
				"  background: var(--easy-panel-2); }",
				// Card rows. `swatches` and `tagline` are unused by the compact card but
// kept because the roster still exports four swatches and the tagline is what
// `title` shows; removing the rules would leave that data with no style at all
// if a future layout wants it back.
				".easy-packcard-top { display: flex; align-items: center; gap: 8px; min-height: 22px; }",
				".easy-packcard-swatches { display: flex; gap: 2px; flex: 0 0 auto; }",
				".easy-packcard-swatches i { display: block; width: 8px; height: 14px; border-radius: 2px; }",
				".easy-packcard-tagline { font-size: 11px; line-height: 16px; color: var(--easy-text-dim);",
				"  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
				".easy-packcard-on { margin-left: auto; flex: 0 0 auto;",
				"  font-size: 8.695652174cqw; line-height: 13.043478261cqw; color: var(--easy-accent); }",
				".easy-packcard-err { font-size: 8.695652174cqw; line-height: 13.043478261cqw; color: var(--easy-danger);",
				"  word-break: break-all; }",
				// The neutral card has no swatches, English name or tagline, so the name
				// simply takes the row and the status sits at its right edge.
				".easy-packcard.is-plain .easy-packcard-top { min-height: 24px; }",

				// ── per-pack card identity ──────────────────────────────
				// Each style gets its own silhouette so the three cards read as three
				// *different* things rather than one card with swapped words.
				//
				// These rules deliberately carry letter-spacing, a chamfer and literal
				// pack palettes, which the console's "plain host typography" contract
				// forbids — see the console section below, where that contract is
				// stated and where these rules are excluded from its scan. A style
				// card is the one place a style is allowed to look like itself.
				//
				// The literal colours come from the PACK_ROSTER swatches.

				// 默认 — 幽灵卡: a dashed hairline and a hollow ring, no plate. The
				// card *is* the empty state, so it reads as "nothing loaded" at a
				// glance and sits visibly lighter than the two real styles beside
				// it. When it is the running style the dashes turn solid and the
				// ring fills.
				// `padding-left: 13px` was there to clear the old hollow ring. The ring is
				// gone and the tile centres its two rows, so an asymmetric padding just
				// pushes the neutral card's text 4px right of every neighbour's.
				".easy-packcard-none, .easy-packcard.is-plain { --ink: #12141a;",
				"  border-style: dashed; border-color: var(--easy-line-strong);",
				"  background: transparent; }",
				".easy-packcard-none:hover:not(:disabled), .easy-packcard.is-plain:hover:not(:disabled) {",
				"  background: var(--easy-panel); }",
				".easy-packcard-none.is-active, .easy-packcard.is-plain.is-active {",
				"  border-style: solid; border-color: var(--easy-accent);",
				"  background: var(--easy-panel-2); box-shadow: inset 0 0 0 1px var(--easy-accent); }",
				".easy-packcard.is-plain .easy-packcard-top { min-height: 26px; gap: 9px; }",
				"  .easy-packcard-hole { flex: 0 0 auto; width: 9.420289855cqw; height: 9.420289855cqw; border-radius: 50%;",
				"  border: 1px solid var(--easy-line-strong); background: transparent;",
				"  transition: background .15s, border-color .15s, box-shadow .15s; }",
				".easy-packcard.is-plain .easy-packcard-name { font-weight: 500; }",
				// The tagline sits under the title row, indented to the name's left
				// edge. That edge is ring width + gap, and the ring is 13px of
				// *content* plus a 1px border on each side — 15px laid out. With
				// the 9px gap the name starts 24px in, not the 22px the two
				// numbers suggest on their own. Measured, not counted:
				// `probe-cards.mjs` compares the two rendered left edges.
				".easy-packcard.is-plain .easy-packcard-tagline { padding-left: 24px;",
				"  font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-packcard.is-plain.is-active .easy-packcard-hole {",
				"  border-color: var(--easy-accent); background: var(--easy-accent);",
				"  box-shadow: 0 0 0 3px var(--easy-fill-1); }",

				// ── 清宵 · QINGXIAO ──
				// Generated by forge 1.18.1 from spec.identity.motif (inkblade) — do not hand-edit; re-forge instead.
				".easy-packcard-qx { padding: 0; }",
				".easy-packcard-qx::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20113%2058%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M2%2050%20Q18%2042%2034%2034%20Q50%2026%2066%2018%20Q50%2030%2034%2039%20Q18%2047%202%2050%20Z%22%20fill%3D%22%237fe3f0%22%20fill-opacity%3D%220.13%22%2F%3E%3Cpath%20d%3D%22M4%2048%20Q22%2039%2040%2030%20Q52%2024%2062%2020%20Q50%2031%2034%2039%20Q18%2046%204%2048%20Z%22%20fill%3D%22%237fe3f0%22%20fill-opacity%3D%220.33%22%2F%3E%3Cpath%20d%3D%22M8%2045%20Q24%2037%2042%2028%20Q52%2023%2060%2020%22%20fill%3D%22none%22%20stroke%3D%22%23acedf5%22%20stroke-opacity%3D%220.45%22%20stroke-width%3D%221%22%20stroke-linecap%3D%22round%22%2F%3E%3Ccircle%20cx%3D%2268%22%20cy%3D%2215%22%20r%3D%221.4%22%20fill%3D%22%237fe3f0%22%20fill-opacity%3D%220.5%22%2F%3E%3Ccircle%20cx%3D%2273%22%20cy%3D%2212%22%20r%3D%22.8%22%20fill%3D%22%237fe3f0%22%20fill-opacity%3D%220.45%22%2F%3E%3Ccircle%20cx%3D%2264%22%20cy%3D%2211%22%20r%3D%22.6%22%20fill%3D%22%237fe3f0%22%20fill-opacity%3D%220.4%22%2F%3E%3Ccircle%20cx%3D%2278%22%20cy%3D%2217%22%20r%3D%22.5%22%20fill%3D%22%237fe3f0%22%20fill-opacity%3D%220.35%22%2F%3E%3Crect%20x%3D%2294%22%20y%3D%228%22%20width%3D%2212%22%20height%3D%2212%22%20rx%3D%222%22%20fill%3D%22%23f0d79a%22%20fill-opacity%3D%220.14%22%20stroke%3D%22%23f0d79a%22%20stroke-opacity%3D%220.55%22%20stroke-width%3D%221%22%2F%3E%3Ctext%20x%3D%22100%22%20y%3D%2217%22%20text-anchor%3D%22middle%22%20font-size%3D%229%22%20fill%3D%22%23f0d79a%22%20fill-opacity%3D%220.8%22%20font-family%3D%22KaiTi%2C%20STKaiti%2C%20serif%22%3E%E5%AE%B5%3C%2Ftext%3E%3C%2Fsvg%3E\");",
				"  background-size: 100% 100%; background-repeat: no-repeat; }",
				".easy-packcard-qx .easy-packcard-name { font-family: KaiTi, 'STKaiti', 'Kaiti SC', serif;",
				"  letter-spacing: 0.06em;",
				"  color: #7fe3f0; text-shadow: 0 0 2px #08161f, 0 0 2px #08161f, 0 0 4px #08161f, 0 0 8px rgba(127,227,240,0.32); }",
				".easy-packcard-qx .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(200,236,223,0.6); }",
				".easy-packcard-qx.is-active { border-color: rgba(127,227,240,0.85);",
				"  box-shadow: 0 0 0 1px rgba(127,227,240,0.3), 0 0 16px rgba(127,227,240,0.18); }",
				".easy-packcard-qx .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(127,227,240,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(8,22,31,0.55), rgba(6,15,22,0.75)); }",

				// ── 赛博朋克 · CYBERPUNK ──
				// Compact tile (113x58): the motif is the pack's identity mark and the
				// name keeps the generic 11px scale. Generated by forge from
				// `spec.identity.motif` — do not hand-edit, re-forge instead.
				".easy-packcard-cp { padding: 0; }",
				".easy-packcard-cp::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2218%22%20height%3D%2258%22%20viewBox%3D%220%200%2018%2058%22%3E%3Cpath%20d%3D%22M%204%2024.5%20L%209%2029%20L%204%2033.5%22%20fill%3D%22none%22%20stroke%3D%22%23fce300%22%20stroke-opacity%3D%220.58%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E\"), url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2218%22%20height%3D%2258%22%20viewBox%3D%220%200%2018%2058%22%3E%3Cpath%20d%3D%22M%2014%2024.5%20L%209%2029%20L%2014%2033.5%22%20fill%3D%22none%22%20stroke%3D%22%23fce300%22%20stroke-opacity%3D%220.58%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%, auto 100%;",
				"  background-repeat: no-repeat, no-repeat;",
				"  background-position: left center, right center; }",
				".easy-packcard-cp .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.04em;",
				"  color: #fce300; text-shadow: 0 0 8px rgba(252,227,0,0.32); }",
				".easy-packcard-cp .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(0,240,255,0.6); }",
				".easy-packcard-cp.is-active { border-color: rgba(252,227,0,0.85);",
				"  box-shadow: 0 0 0 1px rgba(252,227,0,0.3), 0 0 16px rgba(252,227,0,0.18); }",
				".easy-packcard-cp .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(252,227,0,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(5,7,13,0.55), rgba(4,5,9,0.75)); }",

				// ── 冰皇 · ANASTASYA ──
				// Compact tile (113x58): the motif is the pack's identity mark and the
				// name keeps the generic 11px scale. Generated by forge from
				// `spec.identity.motif` — do not hand-edit, re-forge instead.
				".easy-packcard-fc { padding: 0; }",
				".easy-packcard-fc::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2231%22%20height%3D%2258%22%20viewBox%3D%220%200%2031%2058%22%3E%3Cpath%20d%3D%22M%2015.5%2026%20L%2015.50%2012.50%20M%2015.5%2026%20L%2027.19%2019.25%20M%2015.5%2026%20L%2027.19%2032.75%20M%2015.5%2026%20L%2015.50%2039.50%20M%2015.5%2026%20L%203.81%2032.75%20M%2015.5%2026%20L%203.81%2019.25%22%20fill%3D%22none%22%20stroke%3D%22%23edf7ff%22%20stroke-opacity%3D%220.8%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M%2015.50%2020.60%20L%2012.23%2018.71%20M%2015.50%2020.60%20L%2018.77%2018.71%20M%2015.50%2016.55%20L%2013.28%2015.27%20M%2015.50%2016.55%20L%2017.72%2015.27%20M%2020.18%2023.30%20L%2020.18%2019.52%20M%2020.18%2023.30%20L%2023.45%2025.19%20M%2023.68%2021.27%20L%2023.68%2018.71%20M%2023.68%2021.27%20L%2025.91%2022.56%20M%2020.18%2028.70%20L%2023.45%2026.81%20M%2020.18%2028.70%20L%2020.18%2032.48%20M%2023.68%2030.72%20L%2025.91%2029.44%20M%2023.68%2030.72%20L%2023.68%2033.29%20M%2015.50%2031.40%20L%2018.77%2033.29%20M%2015.50%2031.40%20L%2012.23%2033.29%20M%2015.50%2035.45%20L%2017.72%2036.73%20M%2015.50%2035.45%20L%2013.28%2036.73%20M%2010.82%2028.70%20L%2010.82%2032.48%20M%2010.82%2028.70%20L%207.55%2026.81%20M%207.32%2030.73%20L%207.32%2033.29%20M%207.32%2030.73%20L%205.09%2029.44%20M%2010.82%2023.30%20L%207.55%2025.19%20M%2010.82%2023.30%20L%2010.82%2019.52%20M%207.32%2021.27%20L%205.09%2022.56%20M%207.32%2021.27%20L%207.32%2018.71%22%20fill%3D%22none%22%20stroke%3D%22%23edf7ff%22%20stroke-opacity%3D%220.72%22%20stroke-width%3D%221.1%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M%2014.40%2012.50%20a%201.1%201.1%200%201%200%202.20%200%20a%201.1%201.1%200%201%200%20-2.20%200%20M%2026.09%2019.25%20a%201.1%201.1%200%201%200%202.20%200%20a%201.1%201.1%200%201%200%20-2.20%200%20M%2026.09%2032.75%20a%201.1%201.1%200%201%200%202.20%200%20a%201.1%201.1%200%201%200%20-2.20%200%20M%2014.40%2039.50%20a%201.1%201.1%200%201%200%202.20%200%20a%201.1%201.1%200%201%200%20-2.20%200%20M%202.71%2032.75%20a%201.1%201.1%200%201%200%202.20%200%20a%201.1%201.1%200%201%200%20-2.20%200%20M%202.71%2019.25%20a%201.1%201.1%200%201%200%202.20%200%20a%201.1%201.1%200%201%200%20-2.20%200%22%20fill%3D%22%23edf7ff%22%20fill-opacity%3D%220.8%22%2F%3E%3Cpolygon%20points%3D%2215.50%2021.80%2C19.14%2023.90%2C19.14%2028.10%2C15.50%2030.20%2C11.86%2028.10%2C11.86%2023.90%22%20fill%3D%22none%22%20stroke%3D%22%23edf7ff%22%20stroke-opacity%3D%220.8%22%20stroke-width%3D%221.3%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-fc .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.04em;",
				"  color: #8fd0ee; text-shadow: 0 0 8px rgba(143,208,238,0.32); }",
				".easy-packcard-fc .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(232,200,122,0.6); }",
				".easy-packcard-fc.is-active { border-color: rgba(143,208,238,0.85);",
				"  box-shadow: 0 0 0 1px rgba(143,208,238,0.3), 0 0 16px rgba(143,208,238,0.18); }",
				".easy-packcard-fc .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(143,208,238,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(8,14,38,0.55), rgba(6,10,27,0.75)); }",

				// ── 蕾米埃尔 · REMIELLE ──
				// Compact tile (113x58): the motif is the pack's identity mark and the
				// name keeps the generic 11px scale. Generated by forge from
				// `spec.identity.motif` — do not hand-edit, re-forge instead.
				".easy-packcard-rm { padding: 0; }",
				".easy-packcard-rm::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2236%22%20height%3D%2258%22%20viewBox%3D%220%200%2036%2058%22%3E%3Cpath%20d%3D%22M%202.5%207.74%20C%202.61%207.66%202.46%207.24%202.84%207.85%20C%203.23%208.47%204.13%2010.37%204.8%2011.42%20C%205.48%2012.48%205.9%2013.06%206.88%2014.19%20C%207.86%2015.32%209.59%2017.15%2010.68%2018.22%20C%2011.78%2019.3%2013.01%2020.47%2013.45%2020.64%20C%2013.89%2020.82%2012.93%2019.13%2013.33%2019.26%20C%2013.74%2019.4%2015.1%2020.86%2015.87%2021.45%20C%2016.64%2022.05%2017.21%2022.41%2017.94%2022.83%20C%2018.67%2023.26%2019.38%2023.62%2020.25%2023.99%20C%2021.11%2024.35%2022.38%2024.7%2023.13%2025.02%20C%2023.88%2025.35%2024.28%2025.54%2024.74%2025.95%20C%2025.2%2026.35%2025.51%2026.54%2025.89%2027.44%20C%2026.28%2028.35%2026.64%2030.36%2027.05%2031.36%20C%2027.45%2032.36%2027.74%2032.76%2028.32%2033.44%20C%2028.89%2034.11%2029.64%2034.78%2030.51%2035.4%20C%2031.37%2036.01%2032.83%2036.65%2033.5%2037.13%20C%2034.17%2037.61%2034.29%2037.86%2034.54%2038.28%20C%2034.79%2038.7%2034.92%2039.26%2035%2039.66%20C%2035.08%2040.06%2035.17%2040.05%2035%2040.7%20C%2034.83%2041.35%2034.31%2042.87%2033.96%2043.58%20C%2033.62%2044.29%2033.46%2044.39%2032.93%2044.96%20C%2032.39%2045.54%2031.39%2046.25%2030.74%2047.04%20C%2030.08%2047.82%2029.45%2049.15%2029.01%2049.69%20C%2028.56%2050.23%2028.32%2050.21%2028.08%2050.26%20C%2027.85%2050.32%2027.62%2050.36%2027.62%2050.03%20C%2027.62%2049.71%2028.03%2048.65%2028.08%2048.31%20C%2028.14%2047.96%2028.14%2047.77%2027.97%2047.96%20C%2027.8%2048.15%2027.3%2049.13%2027.05%2049.46%20C%2026.8%2049.78%2026.7%2049.78%2026.47%2049.92%20C%2026.24%2050.05%2025.91%2050.25%2025.66%2050.26%20C%2025.41%2050.28%2025.03%2050.36%2024.97%2050.03%20C%2024.92%2049.71%2025.03%2048.94%2025.32%2048.31%20C%2025.61%2047.67%2026.36%2046.58%2026.7%2046.23%20C%2027.05%2045.88%2027.11%2046.33%2027.39%2046.23%20C%2027.68%2046.13%2028.3%2045.39%2028.43%2045.65%20C%2028.56%2045.92%2028.14%2047.63%2028.2%2047.84%20C%2028.26%2048.06%2028.6%2047.08%2028.78%2046.92%20C%2028.95%2046.77%2029.05%2047.02%2029.24%2046.92%20C%2029.43%2046.83%2029.76%2046.21%2029.93%2046.35%20C%2030.1%2046.48%2030.08%2047.67%2030.27%2047.73%20C%2030.47%2047.79%2031.1%2046.92%2031.08%2046.69%20C%2031.06%2046.46%2030.31%2046.58%2030.16%2046.35%20C%2030.01%2046.12%2030.29%2045.33%2030.16%2045.31%20C%2030.02%2045.29%2029.58%2046.08%2029.35%2046.23%20C%2029.12%2046.38%2028.89%2046.48%2028.78%2046.23%20C%2028.66%2045.98%2028.78%2044.89%2028.66%2044.73%20C%2028.55%2044.58%2028.35%2045.17%2028.08%2045.31%20C%2027.82%2045.44%2027.26%2045.62%2027.05%2045.54%20C%2026.84%2045.46%2026.76%2045.17%2026.82%2044.85%20C%2026.87%2044.52%2027.32%2043.83%2027.39%2043.58%20C%2027.47%2043.33%2027.45%2043.25%2027.28%2043.35%20C%2027.11%2043.45%2026.68%2043.98%2026.36%2044.16%20C%2026.03%2044.33%2025.55%2044.44%2025.32%2044.39%20C%2025.09%2044.33%2024.92%2044.14%2024.97%2043.81%20C%2025.03%2043.48%2025.57%2042.7%2025.66%2042.43%20C%2025.76%2042.16%2025.74%2042.16%2025.55%2042.2%20C%2025.36%2042.24%2024.86%2042.58%2024.51%2042.66%20C%2024.17%2042.73%2023.69%2042.77%2023.47%2042.66%20C%2023.26%2042.54%2023.32%2042.08%2023.24%2041.97%20C%2023.17%2041.85%2023.07%2041.85%2023.01%2041.97%20C%2022.96%2042.08%2022.88%2042.47%2022.9%2042.66%20C%2022.92%2042.85%2023.32%2042.79%2023.13%2043.12%20C%2022.94%2043.45%2021.96%2044.35%2021.75%2044.62%20C%2021.53%2044.89%2021.55%2044.94%2021.86%2044.73%20C%2022.17%2044.52%2023.07%2043.64%2023.59%2043.35%20C%2024.11%2043.06%2024.78%2042.83%2024.97%2043%20C%2025.16%2043.18%2025.03%2043.81%2024.74%2044.39%20C%2024.45%2044.96%2023.47%2046.08%2023.24%2046.46%20C%2023.01%2046.85%2023.05%2046.94%2023.36%2046.69%20C%2023.67%2046.44%2024.67%2045.27%2025.09%2044.96%20C%2025.51%2044.66%2025.63%2044.94%2025.89%2044.85%20C%2026.16%2044.75%2026.59%2044.25%2026.7%2044.39%20C%2026.82%2044.52%2026.68%2045.27%2026.59%2045.65%20C%2026.49%2046.04%2026.38%2046.27%2026.13%2046.69%20C%2025.88%2047.11%2025.45%2047.81%2025.09%2048.19%20C%2024.72%2048.57%2024.2%2048.82%2023.94%2049%20C%2023.67%2049.17%2023.74%2049.21%2023.47%2049.23%20C%2023.21%2049.25%2022.49%2049.32%2022.32%2049.11%20C%2022.15%2048.9%2022.28%2048.38%2022.44%2047.96%20C%2022.59%2047.54%2023.4%2046.63%2023.24%2046.58%20C%2023.09%2046.52%2022.07%2047.46%2021.52%2047.61%20C%2020.96%2047.77%2020.23%2047.59%2019.9%2047.5%20C%2019.58%2047.4%2019.48%2047.34%2019.56%2047.04%20C%2019.63%2046.73%2020.59%2045.9%2020.36%2045.65%20C%2020.13%2045.4%2018.67%2045.67%2018.17%2045.54%20C%2017.67%2045.4%2017.35%2045.19%2017.37%2044.85%20C%2017.39%2044.5%2018.42%2043.68%2018.29%2043.46%20C%2018.15%2043.25%2017.08%2043.66%2016.56%2043.58%20C%2016.04%2043.5%2015.45%2043.21%2015.18%2043%20C%2014.91%2042.79%2014.79%2042.58%2014.95%2042.31%20C%2015.1%2042.04%2015.91%2041.58%2016.1%2041.39%20C%2016.29%2041.2%2016.44%2041.2%2016.1%2041.16%20C%2015.75%2041.12%2014.58%2041.24%2014.02%2041.16%20C%2013.47%2041.08%2013.16%2040.91%2012.76%2040.7%20C%2012.35%2040.49%2011.83%2040.08%2011.6%2039.89%20C%2011.37%2039.7%2011.37%2039.68%2011.37%2039.55%20C%2011.37%2039.41%2011.14%2039.28%2011.6%2039.08%20C%2012.06%2038.89%2013.72%2038.55%2014.14%2038.39%20C%2014.56%2038.24%2014.47%2038.2%2014.14%2038.16%20C%2013.81%2038.12%2012.76%2038.24%2012.18%2038.16%20C%2011.6%2038.09%2011.16%2037.89%2010.68%2037.7%20C%2010.2%2037.51%209.74%2037.3%209.3%2037.01%20C%208.86%2036.72%208.3%2036.24%208.03%2035.97%20C%207.76%2035.7%207.74%2035.55%207.68%2035.4%20C%207.63%2035.24%207.63%2035.15%207.68%2035.05%20C%207.74%2034.95%207.24%2034.86%208.03%2034.82%20C%208.82%2034.78%2011.68%2034.86%2012.41%2034.82%20C%2013.14%2034.78%2012.81%2034.67%2012.41%2034.59%20C%2012.01%2034.51%2010.78%2034.57%209.99%2034.36%20C%209.2%2034.15%208.32%2033.67%207.68%2033.32%20C%207.05%2032.98%206.71%2032.75%206.19%2032.28%20C%205.67%2031.82%204.92%2031%204.57%2030.56%20C%204.23%2030.11%204.17%2029.83%204.11%2029.63%20C%204.05%2029.44%204.04%2029.44%204.23%2029.4%20C%204.42%2029.36%204.42%2029.19%205.26%2029.4%20C%206.11%2029.61%208.55%2030.48%209.3%2030.67%20C%2010.05%2030.86%2010.09%2030.77%209.76%2030.56%20C%209.43%2030.34%208.11%2029.86%207.34%2029.4%20C%206.57%2028.94%205.92%2028.5%205.15%2027.79%20C%204.38%2027.08%203.34%2026%202.73%2025.14%20C%202.11%2024.27%201.69%2023.1%201.46%2022.6%20C%201.23%2022.1%201.29%2022.26%201.35%2022.14%20C%201.4%2022.03%200.73%2021.32%201.81%2021.91%20C%202.88%2022.51%206.63%2024.99%207.8%2025.72%20C%208.97%2026.45%208.61%2026.21%208.84%2026.29%20C%209.07%2026.37%209.55%2026.5%209.18%2026.18%20C%208.82%2025.85%207.38%2024.95%206.65%2024.33%20C%205.92%2023.72%205.48%2023.28%204.8%2022.49%20C%204.13%2021.7%203.15%2020.43%202.61%2019.61%20C%202.08%2018.78%201.85%2018.3%201.58%2017.53%20C%201.31%2016.76%201.06%2015.52%201%2015%20C%200.94%2014.48%201.13%2014.5%201.23%2014.42%20C%201.33%2014.34%200.64%2013.58%201.58%2014.54%20C%202.52%2015.5%205.86%2019.13%206.88%2020.18%20C%207.9%2021.24%207.51%2020.78%207.68%2020.87%20C%207.86%2020.97%208.38%2021.43%207.92%2020.76%20C%207.45%2020.09%205.73%2018.09%204.92%2016.84%20C%204.11%2015.59%203.54%2014.48%203.07%2013.27%20C%202.61%2012.06%202.31%2010.41%202.15%209.58%20C%202%208.75%202.09%208.62%202.15%208.31%20C%202.21%208%202.38%207.81%202.5%207.74%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.28%22%2F%3E%3Cpath%20d%3D%22M%202.5%207.74%20C%202.61%207.75%202.61%207.52%202.96%208.08%20C%203.31%208.64%203.96%2010.1%204.57%2011.08%20C%205.19%2012.06%205.57%2012.71%206.65%2013.96%20C%207.72%2015.21%209.91%2017.47%2011.03%2018.57%20C%2012.14%2019.66%2012.87%2019.99%2013.33%2020.53%20C%2013.79%2021.07%2013.45%2021.26%2013.79%2021.8%20C%2014.14%2022.33%2014.5%2023.12%2015.41%2023.76%20C%2016.31%2024.39%2018.54%2025.24%2019.21%2025.6%20C%2019.88%2025.96%2019.31%2025.89%2019.44%2025.95%20C%2019.58%2026%2019.58%2025.73%2020.02%2025.95%20C%2020.46%2026.16%2021.71%2027.02%2022.09%2027.21%20C%2022.48%2027.41%2022.49%2027.29%2022.32%2027.1%20C%2022.15%2026.91%2021.82%2026.5%2021.05%2026.06%20C%2020.29%2025.62%2018.63%2024.97%2017.71%2024.45%20C%2016.79%2023.93%2016.18%2023.53%2015.52%2022.95%20C%2014.87%2022.37%2014.16%2021.51%2013.79%2020.99%20C%2013.43%2020.47%2013.39%2020.11%2013.33%2019.84%20C%2013.27%2019.57%2013.1%2019.16%2013.45%2019.38%20C%2013.79%2019.59%2014.7%2020.55%2015.41%2021.11%20C%2016.12%2021.66%2017%2022.28%2017.71%2022.72%20C%2018.42%2023.16%2018.73%2023.35%2019.67%2023.76%20C%2020.61%2024.16%2022.44%2024.7%2023.36%2025.14%20C%2024.28%2025.58%2024.76%2025.96%2025.2%2026.41%20C%2025.65%2026.85%2025.72%2027%2026.01%2027.79%20C%2026.3%2028.58%2026.57%2030.21%2026.93%2031.13%20C%2027.3%2032.05%2027.66%2032.65%2028.2%2033.32%20C%2028.74%2033.99%2029.26%2034.51%2030.16%2035.17%20C%2031.06%2035.82%2032.87%2036.68%2033.62%2037.24%20C%2034.37%2037.8%2034.42%2037.97%2034.65%2038.51%20C%2034.88%2039.05%2034.98%2039.93%2035%2040.47%20C%2035.02%2041.01%2034.92%2041.26%2034.77%2041.74%20C%2034.62%2042.22%2034.44%2042.75%2034.08%2043.35%20C%2033.71%2043.94%2032.98%2044.85%2032.58%2045.31%20C%2032.18%2045.77%2031.73%2046.23%2031.66%2046.12%20C%2031.58%2046%2032.04%2045.17%2032.12%2044.62%20C%2032.2%2044.06%2032.12%2043.21%2032.12%2042.77%20C%2032.12%2042.33%2032.16%2042.16%2032.12%2041.97%20C%2032.08%2041.77%2032.02%2041.6%2031.89%2041.62%20C%2031.75%2041.64%2031.5%2042%2031.31%2042.08%20C%2031.12%2042.16%2030.77%2042.27%2030.74%2042.08%20C%2030.7%2041.89%2031.04%2041.16%2031.08%2040.93%20C%2031.12%2040.7%2031.16%2040.62%2030.97%2040.7%20C%2030.77%2040.78%2030.24%2041.27%2029.93%2041.39%20C%2029.62%2041.51%2029.26%2041.47%2029.12%2041.39%20C%2028.99%2041.31%2028.99%2041.18%2029.12%2040.93%20C%2029.26%2040.68%2029.81%2040.08%2029.93%2039.89%20C%2030.04%2039.7%2030.01%2039.7%2029.81%2039.78%20C%2029.62%2039.85%2029.06%2040.24%2028.78%2040.35%20C%2028.49%2040.47%2028.28%2040.49%2028.08%2040.47%20C%2027.89%2040.45%2027.7%2040.35%2027.62%2040.24%20C%2027.55%2040.12%2027.53%2039.97%2027.62%2039.78%20C%2027.72%2039.58%2028.12%2039.22%2028.2%2039.08%20C%2028.28%2038.95%2028.22%2038.95%2028.08%2038.97%20C%2027.95%2038.99%2027.72%2039.2%2027.39%2039.2%20C%2027.07%2039.2%2026.32%2039.1%2026.13%2038.97%20C%2025.93%2038.84%2026.11%2038.59%2026.24%2038.39%20C%2026.38%2038.2%2027.16%2037.93%2026.93%2037.82%20C%2026.7%2037.7%2025.24%2037.78%2024.86%2037.7%20C%2024.47%2037.62%2024.51%2037.55%2024.63%2037.36%20C%2024.74%2037.16%2025.41%2036.7%2025.55%2036.55%20C%2025.68%2036.4%2025.68%2036.43%2025.43%2036.43%20C%2025.18%2036.43%2024.42%2036.61%2024.05%2036.55%20C%2023.69%2036.49%2023.34%2036.26%2023.24%2036.09%20C%2023.15%2035.92%2023.21%2035.7%2023.47%2035.51%20C%2023.74%2035.32%2024.9%2035.03%2024.86%2034.94%20C%2024.82%2034.84%2023.65%2034.97%2023.24%2034.94%20C%2022.84%2034.9%2022.67%2034.82%2022.44%2034.71%20C%2022.21%2034.59%2021.94%2034.38%2021.86%2034.24%20C%2021.78%2034.11%2021.71%2034.03%2021.98%2033.9%20C%2022.25%2033.76%2023.55%2033.59%2023.47%2033.44%20C%2023.4%2033.28%2021.96%2033.17%2021.52%2032.98%20C%2021.07%2032.78%2020.82%2032.46%2020.82%2032.28%20C%2020.82%2032.11%2021.15%2032.02%2021.52%2031.94%20C%2021.88%2031.86%2022.98%2031.88%2023.01%2031.82%20C%2023.05%2031.77%2022.11%2031.71%2021.75%2031.59%20C%2021.38%2031.48%2021.07%2031.31%2020.82%2031.13%20C%2020.57%2030.96%2020.31%2030.71%2020.25%2030.56%20C%2020.19%2030.4%2020.19%2030.29%2020.48%2030.21%20C%2020.77%2030.13%2022%2030.25%2021.98%2030.09%20C%2021.96%2029.94%2020.71%2029.56%2020.36%2029.29%20C%2020.02%2029.02%2019.67%2028.62%2019.9%2028.48%20C%2020.13%2028.35%2021.69%2028.62%2021.75%2028.48%20C%2021.8%2028.35%2020.59%2027.92%2020.25%2027.67%20C%2019.9%2027.42%2019.84%2027.27%2019.67%2026.98%20C%2019.5%2026.69%2019.31%2026%2019.21%2025.95%20C%2019.11%2025.89%2019.08%2026.45%2019.09%2026.64%20C%2019.11%2026.83%2019.61%2027.1%2019.33%2027.1%20C%2019.04%2027.1%2017.9%2026.81%2017.37%2026.64%20C%2016.83%2026.46%2016.52%2026.35%2016.1%2026.06%20C%2015.68%2025.77%2015.14%2025.29%2014.83%2024.91%20C%2014.52%2024.52%2014.35%2023.81%2014.25%2023.76%20C%2014.16%2023.7%2014.45%2024.52%2014.25%2024.56%20C%2014.06%2024.6%2013.77%2024.37%2013.1%2023.99%20C%2012.43%2023.6%2011.08%2022.81%2010.22%2022.26%20C%209.36%2021.7%208.43%2021.05%207.92%2020.64%20C%207.4%2020.24%207.63%2020.51%207.11%2019.84%20C%206.59%2019.16%205.48%2017.72%204.8%2016.61%20C%204.13%2015.5%203.48%2014.11%203.07%2013.15%20C%202.67%2012.19%202.54%2011.5%202.38%2010.85%20C%202.23%2010.19%202.17%209.71%202.15%209.23%20C%202.13%208.75%202.21%208.22%202.27%207.97%20C%202.33%207.72%202.38%207.72%202.5%207.74%20Z%20M%201.23%2014.42%20C%201.35%2014.17%201.17%2014.09%201.92%2014.88%20C%202.67%2015.67%204.28%2017.76%205.73%2019.15%20C%207.17%2020.53%209.18%2022.14%2010.57%2023.18%20C%2011.95%2024.22%2013.39%2025%2014.02%2025.37%20C%2014.66%2025.73%2013.85%2025.12%2014.37%2025.37%20C%2014.89%2025.62%2016.18%2026.43%2017.14%2026.87%20C%2018.1%2027.31%2019.61%2027.81%2020.13%2028.02%20C%2020.65%2028.23%2020.34%2028.06%2020.25%2028.14%20C%2020.15%2028.21%2019.65%2028.31%2019.56%2028.48%20C%2019.46%2028.65%2020.11%2029.12%2019.67%2029.17%20C%2019.23%2029.23%2017.69%2029.08%2016.91%2028.83%20C%2016.12%2028.58%2015.45%2028.15%2014.95%2027.67%20C%2014.45%2027.19%2014.1%2026.14%2013.91%2025.95%20C%2013.72%2025.75%2013.68%2026.2%2013.79%2026.52%20C%2013.91%2026.85%2014.54%2027.67%2014.6%2027.91%20C%2014.66%2028.14%2014.77%2028.1%2014.14%2027.91%20C%2013.51%2027.71%2011.85%2027.19%2010.8%2026.75%20C%209.74%2026.31%208.59%2025.75%207.8%2025.25%20C%207.01%2024.75%206.67%2024.33%206.07%2023.76%20C%205.48%2023.18%204.82%2022.53%204.23%2021.8%20C%203.63%2021.07%203%2020.28%202.5%2019.38%20C%202%2018.47%201.44%2017.21%201.23%2016.38%20C%201.02%2015.55%201.12%2014.67%201.23%2014.42%20Z%20M%201.46%2021.91%20C%201.56%2021.74%201.44%2021.64%202.27%2022.14%20C%203.09%2022.64%205.19%2024.14%206.42%2024.91%20C%207.65%2025.68%208.7%2026.25%209.64%2026.75%20C%2010.59%2027.25%2011.3%2027.6%2012.06%2027.91%20C%2012.83%2028.21%2013.85%2028.29%2014.25%2028.6%20C%2014.66%2028.9%2014.29%2029.35%2014.48%2029.75%20C%2014.68%2030.15%2015.33%2030.81%2015.41%2031.02%20C%2015.48%2031.23%2015.27%2031.02%2014.95%2031.02%20C%2014.62%2031.02%2014.22%2031.11%2013.45%2031.02%20C%2012.68%2030.92%2011.28%2030.67%2010.34%2030.44%20C%209.39%2030.21%208.49%2029.94%207.8%2029.63%20C%207.11%2029.33%206.67%2028.94%206.19%2028.6%20C%205.71%2028.25%205.48%2028.12%204.92%2027.56%20C%204.36%2027%203.38%2025.98%202.84%2025.25%20C%202.31%2024.52%201.92%2023.74%201.69%2023.18%20C%201.46%2022.62%201.36%2022.08%201.46%2021.91%20Z%20M%2014.6%2028.71%20C%2014.77%2028.65%2014.72%2028.52%2015.64%2028.71%20C%2016.56%2028.9%2019.34%2029.65%2020.13%2029.86%20C%2020.92%2030.08%2020.4%2029.9%2020.36%2029.98%20C%2020.32%2030.06%2019.98%2030.21%2019.9%2030.33%20C%2019.82%2030.44%2019.88%2030.54%2019.9%2030.67%20C%2019.92%2030.81%2020.21%2031.04%2020.02%2031.13%20C%2019.82%2031.23%2019.11%2031.23%2018.75%2031.25%20C%2018.38%2031.27%2018.21%2031.31%2017.83%2031.25%20C%2017.44%2031.19%2016.89%2031.11%2016.44%2030.9%20C%2016%2030.69%2015.48%2030.29%2015.18%2029.98%20C%2014.87%2029.67%2014.7%2029.27%2014.6%2029.06%20C%2014.5%2028.85%2014.43%2028.77%2014.6%2028.71%20Z%20M%204.23%2029.4%20C%204.38%2029.33%204.76%2029.35%205.15%2029.4%20C%205.53%2029.46%205.44%2029.42%206.53%2029.75%20C%207.63%2030.08%2010.53%2031.04%2011.72%2031.36%20C%2012.91%2031.69%2013.08%2031.65%2013.68%2031.71%20C%2014.27%2031.77%2014.95%2031.54%2015.29%2031.71%20C%2015.64%2031.88%2015.5%2032.42%2015.75%2032.75%20C%2016%2033.07%2016.64%2033.49%2016.79%2033.67%20C%2016.94%2033.84%2017.08%2033.65%2016.67%2033.78%20C%2016.27%2033.92%2015.31%2034.36%2014.37%2034.47%20C%2013.43%2034.59%2011.85%2034.53%2011.03%2034.47%20C%2010.2%2034.42%2010.03%2034.36%209.41%2034.13%20C%208.8%2033.9%207.9%2033.42%207.34%2033.09%20C%206.78%2032.76%206.47%2032.52%206.07%2032.17%20C%205.67%2031.82%205.23%2031.4%204.92%2031.02%20C%204.61%2030.63%204.34%2030.13%204.23%2029.86%20C%204.11%2029.6%204.07%2029.48%204.23%2029.4%20Z%20M%2016.44%2031.36%20C%2017.29%2031.34%2020.06%2031.63%2020.82%2031.71%20C%2021.59%2031.79%2021.11%2031.75%2021.05%2031.82%20C%2021%2031.9%2020.55%2031.98%2020.48%2032.17%20C%2020.4%2032.36%2020.57%2032.8%2020.59%2032.98%20C%2020.61%2033.15%2020.79%2033.13%2020.59%2033.21%20C%2020.4%2033.28%2019.84%2033.4%2019.44%2033.44%20C%2019.04%2033.48%2018.58%2033.49%2018.17%2033.44%20C%2017.77%2033.38%2017.33%2033.23%2017.02%2033.09%20C%2016.71%2032.96%2016.54%2032.84%2016.33%2032.63%20C%2016.12%2032.42%2015.73%2032.04%2015.75%2031.82%20C%2015.77%2031.61%2015.6%2031.38%2016.44%2031.36%20Z%20M%2021.4%2033.44%20C%2021.92%2033.42%2021.96%2033.46%2021.98%2033.55%20C%2022%2033.65%2021.57%2033.78%2021.52%2034.01%20C%2021.46%2034.24%2021.9%2034.69%2021.63%2034.94%20C%2021.36%2035.19%2020.38%2035.42%2019.9%2035.51%20C%2019.42%2035.61%2019.08%2035.55%2018.75%2035.51%20C%2018.42%2035.47%2018.25%2035.44%2017.94%2035.28%20C%2017.64%2035.13%2017.04%2034.78%2016.91%2034.59%20C%2016.77%2034.4%2016.81%2034.28%2017.14%2034.13%20C%2017.46%2033.98%2018.15%2033.78%2018.86%2033.67%20C%2019.58%2033.55%2020.88%2033.46%2021.4%2033.44%20Z%20M%2015.87%2034.71%20C%2016.14%2034.67%2016.42%2034.63%2016.56%2034.71%20C%2016.69%2034.78%2016.37%2034.94%2016.67%2035.17%20C%2016.98%2035.4%2018.17%2035.86%2018.4%2036.09%20C%2018.63%2036.32%2018.36%2036.34%2018.06%2036.55%20C%2017.75%2036.76%2017.23%2037.09%2016.56%2037.36%20C%2015.89%2037.62%2014.72%2038.03%2014.02%2038.16%20C%2013.33%2038.3%2013.04%2038.28%2012.41%2038.16%20C%2011.78%2038.05%2010.82%2037.72%2010.22%2037.47%20C%209.62%2037.22%209.22%2036.95%208.84%2036.66%20C%208.45%2036.38%208.11%2035.95%207.92%2035.74%20C%207.72%2035.53%207.7%2035.53%207.68%2035.4%20C%207.67%2035.26%206.59%2035.01%207.8%2034.94%20C%209.01%2034.86%2013.6%2034.97%2014.95%2034.94%20C%2016.29%2034.9%2015.6%2034.74%2015.87%2034.71%20Z%20M%2022.21%2035.17%20C%2022.76%2035.09%2023.15%2035.26%2023.24%2035.4%20C%2023.34%2035.53%2022.8%2035.78%2022.78%2035.97%20C%2022.76%2036.16%2023.3%2036.32%2023.13%2036.55%20C%2022.96%2036.78%2022.23%2037.18%2021.75%2037.36%20C%2021.27%2037.53%2020.69%2037.61%2020.25%2037.59%20C%2019.81%2037.57%2019.34%2037.36%2019.09%2037.24%20C%2018.85%2037.13%2018.79%2037.01%2018.75%2036.89%20C%2018.71%2036.78%2018.67%2036.72%2018.86%2036.55%20C%2019.06%2036.38%2019.34%2036.09%2019.9%2035.86%20C%2020.46%2035.63%2021.65%2035.24%2022.21%2035.17%20Z%20M%2023.47%2036.89%20C%2023.99%2036.78%2024.38%2036.91%2024.51%2037.01%20C%2024.65%2037.11%2024.28%2037.32%2024.28%2037.47%20C%2024.28%2037.62%2024.74%2037.66%2024.51%2037.93%20C%2024.28%2038.2%2023.38%2038.85%2022.9%2039.08%20C%2022.42%2039.32%2021.96%2039.28%2021.63%2039.32%20C%2021.3%2039.35%2021.13%2039.35%2020.94%2039.32%20C%2020.75%2039.28%2020.59%2039.16%2020.48%2039.08%20C%2020.36%2039.01%2020.27%2038.97%2020.25%2038.85%20C%2020.23%2038.74%2020.17%2038.59%2020.36%2038.39%20C%2020.55%2038.2%2020.88%2037.95%2021.4%2037.7%20C%2021.92%2037.45%2022.96%2037.01%2023.47%2036.89%20Z%20M%2017.48%2037.47%20C%2017.83%2037.38%2017.64%2037.36%2018.06%2037.47%20C%2018.48%2037.59%2019.81%2037.91%2020.02%2038.16%20C%2020.23%2038.41%2019.38%2038.78%2019.33%2038.97%20C%2019.27%2039.16%2020.09%2038.99%2019.67%2039.32%20C%2019.25%2039.64%2017.39%2040.62%2016.79%2040.93%20C%2016.19%2041.24%2016.52%2041.12%2016.1%2041.16%20C%2015.68%2041.2%2014.93%2041.31%2014.25%2041.16%20C%2013.58%2041.01%2012.53%2040.49%2012.06%2040.24%20C%2011.6%2039.99%2011.58%2039.83%2011.49%2039.66%20C%2011.39%2039.49%2011.32%2039.35%2011.49%2039.2%20C%2011.66%2039.05%2011.78%2038.93%2012.53%2038.74%20C%2013.27%2038.55%2015.16%2038.26%2015.98%2038.05%20C%2016.81%2037.84%2017.14%2037.57%2017.48%2037.47%20Z%20M%2024.86%2038.16%20C%2025.49%2037.91%2025.76%2038.14%2025.89%2038.28%20C%2026.03%2038.41%2025.66%2038.8%2025.66%2038.97%20C%2025.66%2039.14%2025.97%2039.18%2025.89%2039.32%20C%2025.82%2039.45%2025.38%2039.64%2025.2%2039.78%20C%2025.03%2039.91%2024.9%2040.05%2024.86%2040.12%20C%2024.82%2040.2%2024.76%2040.35%2024.97%2040.24%20C%2025.18%2040.12%2025.86%2039.53%2026.13%2039.43%20C%2026.39%2039.33%2026.38%2039.62%2026.59%2039.66%20C%2026.8%2039.7%2027.3%2039.58%2027.39%2039.66%20C%2027.49%2039.74%2027.18%2039.99%2027.16%2040.12%20C%2027.14%2040.26%2027.51%2040.16%2027.28%2040.47%20C%2027.05%2040.78%2026.22%2041.62%2025.78%2041.97%20C%2025.34%2042.31%2024.99%2042.43%2024.63%2042.54%20C%2024.26%2042.66%2023.82%2042.7%2023.59%2042.66%20C%2023.36%2042.62%2023.28%2042.48%2023.24%2042.31%20C%2023.21%2042.14%2023.21%2041.87%2023.36%2041.62%20C%2023.51%2041.37%2024.05%2040.97%2024.17%2040.81%20C%2024.28%2040.66%2024.15%2040.68%2024.05%2040.7%20C%2023.95%2040.72%2023.88%2040.87%2023.59%2040.93%20C%2023.3%2040.99%2022.61%2041.06%2022.32%2041.04%20C%2022.03%2041.02%2021.96%2040.95%2021.86%2040.81%20C%2021.76%2040.68%2021.71%2040.41%2021.75%2040.24%20C%2021.78%2040.06%2021.57%2040.12%2022.09%2039.78%20C%2022.61%2039.43%2024.22%2038.41%2024.86%2038.16%20Z%20M%2020.25%2039.66%20C%2020.79%2039.55%2021.3%2039.76%2021.52%2040.01%20C%2021.73%2040.26%2021.75%2040.76%2021.52%2041.16%20C%2021.28%2041.56%2020.55%2042.1%2020.13%2042.43%20C%2019.71%2042.75%2019.13%2042.98%2018.98%2043.12%20C%2018.83%2043.25%2018.69%2043.48%2019.21%2043.23%20C%2019.73%2042.98%2021.44%2041.91%2022.09%2041.62%20C%2022.74%2041.33%2022.99%2041.43%2023.13%2041.51%20C%2023.26%2041.58%2022.92%2041.79%2022.9%2042.08%20C%2022.88%2042.37%2023.13%2042.89%2023.01%2043.23%20C%2022.9%2043.58%2022.59%2043.81%2022.21%2044.16%20C%2021.82%2044.5%2020.92%2045.1%2020.71%2045.31%20C%2020.5%2045.52%2020.77%2045.48%2020.94%2045.42%20C%2021.11%2045.37%2021.3%2045.29%2021.75%2044.96%20C%2022.19%2044.64%2023.07%2043.77%2023.59%2043.46%20C%2024.11%2043.16%2024.68%2042.95%2024.86%2043.12%20C%2025.03%2043.29%2024.8%2044.06%2024.63%2044.5%20C%2024.45%2044.94%2024.15%2045.35%2023.82%2045.77%20C%2023.49%2046.19%2023.01%2046.75%2022.67%2047.04%20C%2022.32%2047.33%2022.19%2047.42%2021.75%2047.5%20C%2021.3%2047.58%2020.36%2047.54%2020.02%2047.5%20C%2019.67%2047.46%2019.73%2047.4%2019.67%2047.27%20C%2019.61%2047.13%2019.52%2046.98%2019.67%2046.69%20C%2019.82%2046.4%2020.75%2045.71%2020.59%2045.54%20C%2020.44%2045.37%2019.25%2045.71%2018.75%2045.65%20C%2018.25%2045.6%2017.81%2045.31%2017.6%2045.19%20C%2017.39%2045.08%2017.5%2045.08%2017.48%2044.96%20C%2017.46%2044.85%2017.31%2044.75%2017.48%2044.5%20C%2017.65%2044.25%2018.36%2043.66%2018.52%2043.46%20C%2018.67%2043.27%2018.69%2043.33%2018.4%2043.35%20C%2018.12%2043.37%2017.35%2043.66%2016.79%2043.58%20C%2016.23%2043.5%2015.37%2043.1%2015.06%2042.89%20C%2014.75%2042.68%2014.81%2042.54%2014.95%2042.31%20C%2015.08%2042.08%2015.31%2041.77%2015.87%2041.51%20C%2016.42%2041.24%2017.56%2041.01%2018.29%2040.7%20C%2019.02%2040.39%2019.71%2039.78%2020.25%2039.66%20Z%20M%2027.51%2040.7%20C%2028.05%2040.41%2028.58%2040.72%2028.78%2040.81%20C%2028.97%2040.91%2028.91%2040.85%2028.66%2041.27%20C%2028.41%2041.7%2027.66%2042.89%2027.28%2043.35%20C%2026.89%2043.81%2026.59%2043.89%2026.36%2044.04%20C%2026.13%2044.19%2026.09%2044.23%2025.89%2044.27%20C%2025.7%2044.31%2025.32%2044.46%2025.2%2044.27%20C%2025.09%2044.08%2025.15%2043.41%2025.2%2043.12%20C%2025.26%2042.83%2025.16%2042.95%2025.55%2042.54%20C%2025.93%2042.14%2026.97%2040.99%2027.51%2040.7%20Z%20M%2028.89%2041.62%20C%2029.24%2041.29%2029.06%2041.93%2029.24%2041.97%20C%2029.41%2042%2029.93%2041.58%2029.93%2041.85%20C%2029.93%2042.12%2029.33%2043.25%2029.24%2043.58%20C%2029.14%2043.91%2029.18%2044.04%2029.35%2043.81%20C%2029.53%2043.58%2030.02%2042.37%2030.27%2042.2%20C%2030.52%2042.02%2030.85%2042.31%2030.85%2042.77%20C%2030.85%2043.23%2030.45%2044.46%2030.27%2044.96%20C%2030.1%2045.46%2030.01%2045.56%2029.81%2045.77%20C%2029.62%2045.98%2029.29%2046.17%2029.12%2046.23%20C%2028.95%2046.29%2028.85%2046.25%2028.78%2046.12%20C%2028.7%2045.98%2028.56%2045.79%2028.66%2045.42%20C%2028.76%2045.06%2029.26%2044.21%2029.35%2043.93%20C%2029.45%2043.64%2029.49%2043.45%2029.24%2043.69%20C%2028.99%2043.94%2028.2%2045.12%2027.85%2045.42%20C%2027.51%2045.73%2027.32%2045.56%2027.16%2045.54%20C%2027.01%2045.52%2026.97%2045.48%2026.93%2045.31%20C%2026.89%2045.14%2026.89%2044.73%2026.93%2044.5%20C%2026.97%2044.27%2026.84%2044.41%2027.16%2043.93%20C%2027.49%2043.45%2028.55%2041.95%2028.89%2041.62%20Z%20M%2031.31%2042.89%20C%2031.56%2042.64%2031.79%2043.43%2031.89%2043.69%20C%2031.98%2043.96%2031.98%2044.1%2031.89%2044.5%20C%2031.79%2044.91%2031.5%2045.77%2031.31%2046.12%20C%2031.12%2046.46%2030.89%2046.54%2030.74%2046.58%20C%2030.58%2046.61%2030.45%2046.58%2030.39%2046.35%20C%2030.33%2046.12%2030.24%2045.77%2030.39%2045.19%20C%2030.54%2044.62%2031.06%2043.14%2031.31%2042.89%20Z%20M%2026.59%2044.5%20C%2026.72%2044.71%2026.45%2045.79%2026.24%2046.35%20C%2026.03%2046.9%2025.68%2047.4%2025.32%2047.84%20C%2024.95%2048.29%2024.49%2048.77%2024.05%2049%20C%2023.61%2049.23%2022.96%2049.23%2022.67%2049.23%20C%2022.38%2049.23%2022.38%2049.13%2022.32%2049%20C%2022.26%2048.86%2022.21%2048.75%2022.32%2048.42%20C%2022.44%2048.09%2022.55%2047.61%2023.01%2047.04%20C%2023.47%2046.46%2024.68%2045.29%2025.09%2044.96%20C%2025.49%2044.64%2025.18%2045.15%2025.43%2045.08%20C%2025.68%2045%2026.45%2044.29%2026.59%2044.5%20Z%20M%2028.32%2045.77%20C%2028.45%2045.88%2028.49%2046.36%2028.32%2046.92%20C%2028.14%2047.48%2027.59%2048.61%2027.28%2049.11%20C%2026.97%2049.61%2026.76%2049.73%2026.47%2049.92%20C%2026.18%2050.11%2025.76%2050.23%2025.55%2050.26%20C%2025.34%2050.3%2025.3%2050.21%2025.2%2050.15%20C%2025.11%2050.09%2025.01%2050.03%2024.97%2049.92%20C%2024.93%2049.8%2024.84%2049.84%2024.97%2049.46%20C%2025.11%2049.07%2025.47%2048.15%2025.78%2047.61%20C%2026.09%2047.08%2026.53%2046.46%2026.82%2046.23%20C%2027.11%2046%2027.26%2046.31%2027.51%2046.23%20C%2027.76%2046.15%2028.18%2045.65%2028.32%2045.77%20Z%20M%2029.81%2046.46%20C%2029.93%2046.48%2030.04%2046.69%2030.04%2047.04%20C%2030.04%2047.38%2030.04%2048.06%2029.81%2048.54%20C%2029.58%2049.02%2028.99%2049.65%2028.66%2049.92%20C%2028.33%2050.19%2028.03%2050.19%2027.85%2050.15%20C%2027.68%2050.11%2027.57%2050.05%2027.62%2049.69%20C%2027.68%2049.32%2028.01%2048.4%2028.2%2047.96%20C%2028.39%2047.52%2028.58%2047.21%2028.78%2047.04%20C%2028.97%2046.86%2029.18%2047.02%2029.35%2046.92%20C%2029.53%2046.83%2029.7%2046.44%2029.81%2046.46%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.26%22%2F%3E%3Cpath%20d%3D%22M%202.5%207.74%20C%202.63%207.6%202.52%207.37%202.96%208.08%20C%203.4%208.79%204.44%2010.91%205.15%2012%20C%205.86%2013.09%206.21%2013.52%207.22%2014.65%20C%208.24%2015.78%2010.26%2017.84%2011.26%2018.8%20C%2012.26%2019.76%2012.81%2019.93%2013.22%2020.41%20C%2013.62%2020.89%2013.49%2021.32%2013.68%2021.68%20C%2013.87%2022.05%2014.41%2022.55%2014.37%2022.6%20C%2014.33%2022.66%2014.04%2022.41%2013.45%2022.03%20C%2012.85%2021.64%2011.72%2020.97%2010.8%2020.3%20C%209.87%2019.63%209.01%2019.03%207.92%2017.99%20C%206.82%2016.96%205.01%2015%204.23%2014.07%20C%203.44%2013.15%203.42%2012.88%203.19%2012.46%20C%202.96%2012.04%202.92%2011.71%202.84%2011.54%20C%202.77%2011.37%202.77%2011.4%202.73%2011.42%20C%202.69%2011.44%202.61%2011.69%202.61%2011.65%20C%202.61%2011.62%202.77%2011.39%202.73%2011.19%20C%202.69%2011%202.48%2010.89%202.38%2010.5%20C%202.29%2010.12%202.13%209.35%202.15%208.89%20C%202.17%208.43%202.36%207.87%202.5%207.74%20Z%20M%201.12%2014.54%20C%201.13%2014.17%200.92%2014%201.46%2014.54%20C%202%2015.07%203.38%2016.76%204.34%2017.76%20C%205.3%2018.76%206.11%2019.57%207.22%2020.53%20C%208.34%2021.49%209.93%2022.76%2011.03%2023.53%20C%2012.12%2024.29%2013.35%2024.7%2013.79%2025.14%20C%2014.24%2025.58%2014.06%2026.1%2013.68%2026.18%20C%2013.29%2026.25%2012.22%2025.87%2011.49%2025.6%20C%2010.76%2025.33%209.89%2024.89%209.3%2024.56%20C%208.7%2024.24%208.2%2023.78%207.92%2023.64%20C%207.63%2023.51%207.65%2023.78%207.57%2023.76%20C%207.49%2023.74%207.42%2023.56%207.45%2023.53%20C%207.49%2023.49%207.78%2023.56%207.8%2023.53%20C%207.82%2023.49%207.68%2023.37%207.57%2023.29%20C%207.45%2023.22%207.2%2023.08%207.11%2023.06%20C%207.01%2023.05%206.99%2023.18%206.99%2023.18%20C%206.99%2023.18%207.19%2023.16%207.11%2023.06%20C%207.03%2022.97%206.65%2022.66%206.53%2022.6%20C%206.42%2022.55%206.51%2022.76%206.42%2022.72%20C%206.32%2022.68%206.09%2022.43%205.96%2022.37%20C%205.82%2022.32%205.67%2022.43%205.61%2022.37%20C%205.55%2022.32%205.69%2022.1%205.61%2022.03%20C%205.53%2021.95%205.25%2021.97%205.15%2021.91%20C%205.05%2021.85%205.01%2021.76%205.03%2021.68%20C%205.05%2021.6%205.3%2021.57%205.26%2021.45%20C%205.23%2021.34%205%2021.07%204.8%2020.99%20C%204.61%2020.91%204.27%2020.95%204.11%2020.99%20C%203.96%2021.03%203.9%2021.14%203.88%2021.22%20C%203.86%2021.3%203.88%2021.35%204%2021.45%20C%204.11%2021.55%204.5%2021.7%204.57%2021.8%20C%204.65%2021.89%204.42%2021.93%204.46%2022.03%20C%204.5%2022.12%204.71%2022.35%204.8%2022.37%20C%204.9%2022.39%204.96%2022.1%205.03%2022.14%20C%205.11%2022.18%205.25%2022.51%205.26%2022.6%20C%205.28%2022.7%204.86%2022.39%205.15%2022.72%20C%205.44%2023.05%207.13%2024.7%206.99%2024.56%20C%206.86%2024.43%205.05%2022.72%204.34%2021.91%20C%203.63%2021.11%202.92%2019.99%202.73%2019.72%20C%202.54%2019.45%203.02%2020.28%203.19%2020.3%20C%203.36%2020.32%203.77%2019.97%203.77%2019.84%20C%203.77%2019.7%203.29%2019.61%203.19%2019.49%20C%203.09%2019.38%203.25%2019.18%203.19%2019.15%20C%203.13%2019.11%202.96%2019.3%202.84%2019.26%20C%202.73%2019.22%202.58%2018.93%202.5%2018.92%20C%202.42%2018.9%202.48%2019.26%202.38%2019.15%20C%202.29%2019.03%201.94%2018.45%201.92%2018.22%20C%201.9%2017.99%202.33%2018.01%202.27%2017.76%20C%202.21%2017.51%201.71%2016.84%201.58%2016.73%20C%201.44%2016.61%201.42%2016.88%201.46%2017.07%20C%201.5%2017.26%201.83%2017.94%201.81%2017.88%20C%201.79%2017.82%201.46%2017.28%201.35%2016.73%20C%201.23%2016.17%201.1%2014.9%201.12%2014.54%20Z%20M%2013.33%2019.38%20C%2013.68%2019.55%2014.73%2020.62%2015.52%2021.22%20C%2016.31%2021.82%2017.29%2022.49%2018.06%2022.95%20C%2018.83%2023.41%2019.34%2023.66%2020.13%2023.99%20C%2020.92%2024.31%2021.98%2024.54%2022.78%2024.91%20C%2023.59%2025.27%2024.45%2025.73%2024.97%2026.18%20C%2025.49%2026.62%2025.59%2026.77%2025.89%2027.56%20C%2026.2%2028.35%2026.45%2029.96%2026.82%2030.9%20C%2027.18%2031.84%2027.59%2032.53%2028.08%2033.21%20C%2028.58%2033.88%2029.06%2034.38%2029.81%2034.94%20C%2030.56%2035.49%2031.85%2036.07%2032.58%2036.55%20C%2033.31%2037.03%2033.81%2037.36%2034.19%2037.82%20C%2034.58%2038.28%2034.79%2038.68%2034.88%2039.32%20C%2034.98%2039.95%2034.98%2040.83%2034.77%2041.62%20C%2034.56%2042.41%2034.14%2043.29%2033.62%2044.04%20C%2033.1%2044.79%2031.85%2045.9%2031.66%2046.12%20C%2031.47%2046.33%2032.37%2045.46%2032.46%2045.31%20C%2032.56%2045.15%2032.33%2045.15%2032.23%2045.19%20C%2032.14%2045.23%2031.89%2045.73%2031.89%2045.54%20C%2031.89%2045.35%2032.18%2044.75%2032.23%2044.04%20C%2032.29%2043.33%2032.25%2041.75%2032.23%2041.27%20C%2032.21%2040.79%2032.21%2041.06%2032.12%2041.16%20C%2032.02%2041.26%2031.87%2041.7%2031.66%2041.85%20C%2031.45%2042%2031%2042.1%2030.85%2042.08%20C%2030.7%2042.06%2030.66%2041.99%2030.74%2041.74%20C%2030.81%2041.49%2031.24%2040.81%2031.31%2040.58%20C%2031.39%2040.35%2031.39%2040.24%2031.2%2040.35%20C%2031%2040.47%2030.47%2041.08%2030.16%2041.27%20C%2029.85%2041.47%2029.53%2041.54%2029.35%2041.51%20C%2029.18%2041.47%2029.08%2041.26%2029.12%2041.04%20C%2029.16%2040.83%2029.37%2040.51%2029.58%2040.24%20C%2029.79%2039.97%2030.27%2039.58%2030.39%2039.43%20C%2030.51%2039.28%2030.51%2039.18%2030.27%2039.32%20C%2030.04%2039.45%2029.43%2040.06%2029.01%2040.24%20C%2028.58%2040.41%2027.97%2040.41%2027.74%2040.35%20C%2027.51%2040.29%2027.51%2040.12%2027.62%2039.89%20C%2027.74%2039.66%2028.33%2039.14%2028.43%2038.97%20C%2028.53%2038.8%2028.39%2038.82%2028.2%2038.85%20C%2028.01%2038.89%2027.59%2039.16%2027.28%2039.2%20C%2026.97%2039.24%2026.55%2039.14%2026.36%2039.08%20C%2026.16%2039.03%2026.14%2038.97%2026.13%2038.85%20C%2026.11%2038.74%2026.03%2038.6%2026.24%2038.39%20C%2026.45%2038.18%2027.24%2037.74%2027.39%2037.59%20C%2027.55%2037.43%2027.32%2037.43%2027.16%2037.47%20C%2027.01%2037.51%2026.78%2037.76%2026.47%2037.82%20C%2026.16%2037.87%2025.61%2037.86%2025.32%2037.82%20C%2025.03%2037.78%2024.82%2037.72%2024.74%2037.59%20C%2024.67%2037.45%2024.72%2037.18%2024.86%2037.01%20C%2024.99%2036.84%2025.3%2036.68%2025.55%2036.55%20C%2025.8%2036.41%2026.11%2036.26%2026.36%2036.2%20C%2026.61%2036.15%2026.86%2036.16%2027.05%2036.2%20C%2027.24%2036.24%2027.41%2036.32%2027.51%2036.43%20C%2027.6%2036.55%2027.53%2036.95%2027.62%2036.89%20C%2027.72%2036.84%2028.26%2036.3%2028.08%2036.09%20C%2027.91%2035.88%2026.87%2035.65%2026.59%2035.63%20C%2026.3%2035.61%2026.66%2035.82%2026.36%2035.97%20C%2026.05%2036.13%2025.24%2036.51%2024.74%2036.55%20C%2024.24%2036.59%2023.59%2036.36%2023.36%2036.2%20C%2023.13%2036.05%2023.26%2035.78%2023.36%2035.63%20C%2023.46%2035.47%2023.59%2035.42%2023.94%2035.28%20C%2024.28%2035.15%2025.07%2034.84%2025.43%2034.82%20C%2025.8%2034.8%2025.95%2035.01%2026.13%2035.17%20C%2026.3%2035.32%2026.39%2035.74%2026.47%2035.74%20C%2026.55%2035.74%2026.51%2035.3%2026.59%2035.17%20C%2026.66%2035.03%2027.11%2035.07%2026.93%2034.94%20C%2026.76%2034.8%2025.8%2034.42%2025.55%2034.36%20C%2025.3%2034.3%2025.72%2034.49%2025.43%2034.59%20C%2025.15%2034.69%2024.38%2034.95%2023.82%2034.94%20C%2023.26%2034.92%2022.42%2034.59%2022.09%2034.47%20C%2021.76%2034.36%2021.86%2034.34%2021.86%2034.24%20C%2021.86%2034.15%2021.9%2034.01%2022.09%2033.9%20C%2022.28%2033.78%2022.67%2033.63%2023.01%2033.55%20C%2023.36%2033.48%2023.95%2033.49%2024.17%2033.44%20C%2024.38%2033.38%2024.59%2033.25%2024.28%2033.21%20C%2023.97%2033.17%2022.86%2033.3%2022.32%2033.21%20C%2021.78%2033.11%2021.28%2032.78%2021.05%2032.63%20C%2020.82%2032.48%2020.92%2032.38%2020.94%2032.28%20C%2020.96%2032.19%2020.75%2032.13%2021.17%2032.05%20C%2021.59%2031.98%2023.42%2031.92%2023.47%2031.82%20C%2023.53%2031.73%2021.98%2031.61%2021.52%2031.48%20C%2021.05%2031.34%2020.92%2031.19%2020.71%2031.02%20C%2020.5%2030.84%2020.27%2030.58%2020.25%2030.44%20C%2020.23%2030.31%2020.23%2030.21%2020.59%2030.21%20C%2020.96%2030.21%2022.01%2030.42%2022.44%2030.44%20C%2022.86%2030.46%2023.3%2030.42%2023.13%2030.33%20C%2022.96%2030.23%2021.8%2030%2021.4%2029.86%20C%2021%2029.73%2020.94%2029.69%2020.71%2029.52%20C%2020.48%2029.35%2020.13%2029%2020.02%2028.83%20C%2019.9%2028.65%2019.84%2028.54%2020.02%2028.48%20C%2020.19%2028.42%2020.65%2028.4%2021.05%2028.48%20C%2021.46%2028.56%2022.15%2028.88%2022.44%2028.94%20C%2022.73%2029%2023.09%2029%2022.78%2028.83%20C%2022.48%2028.65%2021.13%2028.25%2020.59%2027.91%20C%2020.06%2027.56%2019.77%2027.04%2019.56%2026.75%20C%2019.34%2026.46%2019.34%2026.31%2019.33%2026.18%20C%2019.31%2026.04%2019.34%2025.98%2019.44%2025.95%20C%2019.54%2025.91%2019.63%2025.85%2019.9%2025.95%20C%2020.17%2026.04%2020.57%2026.21%2021.05%2026.52%20C%2021.53%2026.83%2022.46%2027.6%2022.78%2027.79%20C%2023.11%2027.98%2023.32%2027.98%2023.01%2027.67%20C%2022.71%2027.37%2021.84%2026.5%2020.94%2025.95%20C%2020.04%2025.39%2018.42%2024.77%2017.6%2024.33%20C%2016.77%2023.89%2016.56%2023.78%2015.98%2023.29%20C%2015.41%2022.81%2014.56%2021.97%2014.14%2021.45%20C%2013.72%2020.93%2013.58%2020.53%2013.45%2020.18%20C%2013.31%2019.84%2012.99%2019.2%2013.33%2019.38%20Z%20M%201.58%2021.91%20C%201.71%2021.87%201.08%2021.41%202.27%2022.14%20C%203.46%2022.87%207.15%2025.35%208.72%2026.29%20C%2010.3%2027.23%2010.82%2027.41%2011.72%2027.79%20C%2012.62%2028.17%2013.7%2028.31%2014.14%2028.6%20C%2014.58%2028.88%2014.85%2029.44%2014.37%2029.52%20C%2013.89%2029.6%2012.08%2029.23%2011.26%2029.06%20C%2010.43%2028.88%2010.07%2028.73%209.41%2028.48%20C%208.76%2028.23%207.72%2027.69%207.34%2027.56%20C%206.95%2027.42%207.15%2027.69%207.11%2027.67%20C%207.07%2027.66%207.26%2027.58%207.11%2027.44%20C%206.95%2027.31%206.38%2026.94%206.19%2026.87%20C%205.99%2026.79%205.98%2026.93%205.96%2026.98%20C%205.94%2027.04%206.07%2027.25%206.07%2027.21%20C%206.07%2027.18%206.17%2026.81%205.96%2026.75%20C%205.74%2026.69%204.94%2026.81%204.8%2026.87%20C%204.67%2026.93%205.09%2027%205.15%2027.1%20C%205.21%2027.19%205.09%2027.35%205.15%2027.44%20C%205.21%2027.54%205.49%2027.64%205.49%2027.67%20C%205.49%2027.71%205.15%2027.62%205.15%2027.67%20C%205.15%2027.73%205.07%2027.71%205.49%2028.02%20C%205.92%2028.33%207.68%2029.52%207.68%2029.52%20C%207.68%2029.52%206.07%2028.46%205.49%2028.02%20C%204.92%2027.58%204.4%2027.08%204.23%2026.87%20C%204.05%2026.66%204.61%2026.93%204.46%2026.75%20C%204.3%2026.58%203.75%2026.39%203.31%2025.83%20C%202.86%2025.27%202.04%2023.85%201.81%2023.41%20C%201.58%2022.97%201.94%2023.24%201.92%2023.18%20C%201.9%2023.12%201.77%2023.2%201.69%2023.06%20C%201.61%2022.93%201.48%2022.56%201.46%2022.37%20C%201.44%2022.18%201.44%2021.95%201.58%2021.91%20Z%20M%2014.6%2023.53%20C%2014.83%2023.54%2015%2023.53%2015.75%2023.87%20C%2016.5%2024.22%2018.56%2025.16%2019.09%2025.6%20C%2019.63%2026.04%2018.96%2026.29%2018.98%2026.52%20C%2019%2026.75%2019.46%2026.96%2019.21%2026.98%20C%2018.96%2027%2018.08%2026.85%2017.48%2026.64%20C%2016.89%2026.43%2016.14%2026.12%2015.64%2025.72%20C%2015.14%2025.31%2014.7%2024.54%2014.48%2024.22%20C%2014.27%2023.89%2014.35%2023.87%2014.37%2023.76%20C%2014.39%2023.64%2014.37%2023.51%2014.6%2023.53%20Z%20M%2014.14%2025.37%20C%2014.75%2025.6%2016.6%2026.66%2017.6%2027.1%20C%2018.6%2027.54%2019.79%2027.83%2020.13%2028.02%20C%2020.48%2028.21%2019.79%2028.14%2019.67%2028.25%20C%2019.56%2028.37%2019.46%2028.58%2019.44%2028.71%20C%2019.42%2028.85%2019.77%2029%2019.56%2029.06%20C%2019.34%2029.12%2018.71%2029.13%2018.17%2029.06%20C%2017.64%2028.98%2016.77%2028.75%2016.33%2028.6%20C%2015.89%2028.44%2015.85%2028.42%2015.52%2028.14%20C%2015.2%2027.85%2014.64%2027.27%2014.37%2026.87%20C%2014.1%2026.46%2013.95%2025.96%2013.91%2025.72%20C%2013.87%2025.47%2013.52%2025.14%2014.14%2025.37%20Z%20M%2014.72%2028.71%20C%2014.87%2028.65%2014.64%2028.52%2015.52%2028.71%20C%2016.41%2028.9%2019.23%2029.65%2020.02%2029.86%20C%2020.8%2030.08%2020.27%2029.92%2020.25%2029.98%20C%2020.23%2030.04%2019.98%2030.09%2019.9%2030.21%20C%2019.82%2030.33%2019.77%2030.54%2019.79%2030.67%20C%2019.81%2030.81%2020.04%2030.94%2020.02%2031.02%20C%2020%2031.09%2020.13%2031.11%2019.67%2031.13%20C%2019.21%2031.15%2017.77%2031.17%2017.25%2031.13%20C%2016.73%2031.09%2016.79%2031%2016.56%2030.9%20C%2016.33%2030.81%2016.14%2030.77%2015.87%2030.56%20C%2015.6%2030.34%2015.16%2029.88%2014.95%2029.63%20C%2014.73%2029.38%2014.64%2029.21%2014.6%2029.06%20C%2014.56%2028.9%2014.56%2028.77%2014.72%2028.71%20Z%20M%204.23%2029.4%20C%204.61%2029.38%205.23%2029.4%206.53%2029.75%20C%207.84%2030.09%2010.66%2031.13%2012.06%2031.48%20C%2013.47%2031.82%2014.35%2031.63%2014.95%2031.82%20C%2015.54%2032.02%2015.77%2032.46%2015.64%2032.63%20C%2015.5%2032.8%2014.64%2032.8%2014.14%2032.86%20C%2013.64%2032.92%2013.29%2033%2012.64%2032.98%20C%2011.99%2032.96%2011.07%2032.92%2010.22%2032.75%20C%209.38%2032.57%208.28%2032.21%207.57%2031.94%20C%206.86%2031.67%206.34%2031.23%205.96%2031.13%20C%205.57%2031.04%205.19%2031.15%205.26%2031.36%20C%205.34%2031.57%206.51%2032.52%206.42%2032.4%20C%206.32%2032.28%204.98%2031.02%204.69%2030.67%20C%204.4%2030.33%204.76%2030.46%204.69%2030.33%20C%204.61%2030.19%204.3%2030.02%204.23%2029.86%20C%204.15%2029.71%203.84%2029.42%204.23%2029.4%20Z%20M%208.03%2029.4%20C%208.07%2029.42%208.01%2029.56%208.15%2029.63%20C%208.28%2029.71%208.88%2029.88%208.84%2029.86%20C%208.8%2029.85%208.05%2029.6%207.92%2029.52%20C%207.78%2029.44%207.99%2029.38%208.03%2029.4%20Z%20M%2016.67%2031.36%20C%2017.5%2031.38%2020.11%2031.63%2020.82%2031.71%20C%2021.53%2031.79%2021.02%2031.73%2020.94%2031.82%20C%2020.86%2031.92%2020.46%2032.15%2020.36%2032.28%20C%2020.27%2032.42%2020.31%2032.5%2020.36%2032.63%20C%2020.42%2032.76%2020.69%2033%2020.71%2033.09%20C%2020.73%2033.19%2020.73%2033.15%2020.48%2033.21%20C%2020.23%2033.26%2019.73%2033.44%2019.21%2033.44%20C%2018.69%2033.44%2017.92%2033.44%2017.37%2033.21%20C%2016.81%2032.98%2016.12%2032.32%2015.87%2032.05%20C%2015.62%2031.79%2015.73%2031.71%2015.87%2031.59%20C%2016%2031.48%2015.85%2031.34%2016.67%2031.36%20Z%20M%2020.48%2033.55%20C%2021.17%2033.49%2021.69%2033.48%2021.86%2033.55%20C%2022.03%2033.63%2021.57%2033.84%2021.52%2034.01%20C%2021.46%2034.19%2021.48%2034.46%2021.52%2034.59%20C%2021.55%2034.72%2022.03%2034.67%2021.75%2034.82%20C%2021.46%2034.97%2020.29%2035.42%2019.79%2035.51%20C%2019.29%2035.61%2019.13%2035.47%2018.75%2035.4%20C%2018.36%2035.32%2017.77%2035.17%2017.48%2035.05%20C%2017.19%2034.94%2017.1%2034.84%2017.02%2034.71%20C%2016.94%2034.57%2016.91%2034.38%2017.02%2034.24%20C%2017.14%2034.11%2017.14%2034.01%2017.71%2033.9%20C%2018.29%2033.78%2019.79%2033.61%2020.48%2033.55%20Z%20M%208.26%2034.82%20C%208.8%2034.8%2010.26%2034.78%2011.03%2034.82%20C%2011.8%2034.86%2012.1%2035.05%2012.87%2035.05%20C%2013.64%2035.05%2015.06%2034.84%2015.64%2034.82%20C%2016.21%2034.8%2016.1%2034.82%2016.33%2034.94%20C%2016.56%2035.05%2017.17%2035.34%2017.02%2035.51%20C%2016.87%2035.68%2015.98%2035.82%2015.41%2035.97%20C%2014.83%2036.13%2014.29%2036.34%2013.56%2036.43%20C%2012.83%2036.53%2011.66%2036.57%2011.03%2036.55%20C%2010.39%2036.53%2010.2%2036.45%209.76%2036.32%20C%209.32%2036.18%208.65%2035.8%208.38%2035.74%20C%208.11%2035.68%208.03%2035.8%208.15%2035.97%20C%208.26%2036.15%209.11%2036.82%209.07%2036.78%20C%209.03%2036.74%208.15%2035.99%207.92%2035.74%20C%207.68%2035.49%207.7%2035.42%207.68%2035.28%20C%207.67%2035.15%207.7%2035.01%207.8%2034.94%20C%207.9%2034.86%207.72%2034.84%208.26%2034.82%20Z%20M%2022.32%2035.17%20C%2022.84%2035.09%2023.05%2035.28%2023.13%2035.4%20C%2023.21%2035.51%2022.84%2035.72%2022.78%2035.86%20C%2022.73%2035.99%2022.73%2036.09%2022.78%2036.2%20C%2022.84%2036.32%2023.3%2036.36%2023.13%2036.55%20C%2022.96%2036.74%2022.25%2037.2%2021.75%2037.36%20C%2021.25%2037.51%2020.57%2037.49%2020.13%2037.47%20C%2019.69%2037.45%2019.31%2037.38%2019.09%2037.24%20C%2018.88%2037.11%2018.71%2036.89%2018.86%2036.66%20C%2019.02%2036.43%2019.44%2036.11%2020.02%2035.86%20C%2020.59%2035.61%2021.8%2035.24%2022.32%2035.17%20Z%20M%2023.59%2036.89%20C%2024.15%2036.76%2024.4%2036.93%2024.51%2037.01%20C%2024.63%2037.09%2024.3%2037.2%2024.28%2037.36%20C%2024.26%2037.51%2024.68%2037.62%2024.4%2037.93%20C%2024.11%2038.24%2023.03%2038.97%2022.55%2039.2%20C%2022.07%2039.43%2021.86%2039.33%2021.52%2039.32%20C%2021.17%2039.3%2020.69%2039.2%2020.48%2039.08%20C%2020.27%2038.97%2020.13%2038.84%2020.25%2038.62%20C%2020.36%2038.41%2020.61%2038.11%2021.17%2037.82%20C%2021.73%2037.53%2023.03%2037.03%2023.59%2036.89%20Z%20M%2017.6%2037.47%20C%2018.12%2037.45%2019.02%2037.8%2019.21%2037.93%20C%2019.4%2038.07%2019.4%2037.99%2018.75%2038.28%20C%2018.1%2038.57%2016.1%2039.37%2015.29%2039.66%20C%2014.48%2039.95%2014.37%2039.95%2013.91%2040.01%20C%2013.45%2040.06%2012.83%2039.99%2012.53%2040.01%20C%2012.22%2040.03%2012.06%2040.05%2012.06%2040.12%20C%2012.06%2040.2%2012.62%2040.54%2012.53%2040.47%20C%2012.43%2040.39%2011.62%2039.89%2011.49%2039.66%20C%2011.35%2039.43%2011.39%2039.28%2011.72%2039.08%20C%2012.05%2038.89%2012.72%2038.68%2013.45%2038.51%20C%2014.18%2038.34%2015.41%2038.22%2016.1%2038.05%20C%2016.79%2037.87%2017.08%2037.49%2017.6%2037.47%20Z%20M%2024.74%2038.28%20C%2025.28%2038.11%2025.74%2038.32%2025.89%2038.39%20C%2026.05%2038.47%2025.68%2038.59%2025.66%2038.74%20C%2025.65%2038.89%2026.09%2038.97%2025.78%2039.32%20C%2025.47%2039.66%2024.26%2040.54%2023.82%2040.81%20C%2023.38%2041.08%2023.42%2040.91%2023.13%2040.93%20C%2022.84%2040.95%2022.32%2040.99%2022.09%2040.93%20C%2021.86%2040.87%2021.78%2040.72%2021.75%2040.58%20C%2021.71%2040.45%2021.71%2040.31%2021.86%2040.12%20C%2022.01%2039.93%2022.19%2039.74%2022.67%2039.43%20C%2023.15%2039.12%2024.2%2038.45%2024.74%2038.28%20Z%20M%2026.01%2039.55%20C%2026.55%2039.33%2027.09%2039.49%2027.28%2039.66%20C%2027.47%2039.83%2027.39%2040.22%2027.16%2040.58%20C%2026.93%2040.95%2026.32%2041.52%2025.89%2041.85%20C%2025.47%2042.18%2025.03%2042.43%2024.63%2042.54%20C%2024.22%2042.66%2023.69%2042.68%2023.47%2042.54%20C%2023.26%2042.41%2023.26%2042%2023.36%2041.74%20C%2023.46%2041.47%2023.61%2041.29%2024.05%2040.93%20C%2024.49%2040.56%2025.47%2039.76%2026.01%2039.55%20Z%20M%2020.25%2039.66%20C%2020.73%2039.56%2021.42%2039.91%2021.52%2040.01%20C%2021.61%2040.1%2021.23%2040.01%2020.82%2040.24%20C%2020.42%2040.47%2019.79%2041.02%2019.09%2041.39%20C%2018.4%2041.75%2017.23%2042.24%2016.67%2042.43%20C%2016.12%2042.62%2016%2042.56%2015.75%2042.54%20C%2015.5%2042.52%2015.31%2042.29%2015.18%2042.31%20C%2015.04%2042.33%2014.85%2042.5%2014.95%2042.66%20C%2015.04%2042.81%2015.75%2043.23%2015.75%2043.23%20C%2015.75%2043.23%2015.06%2042.83%2014.95%2042.66%20C%2014.83%2042.48%2014.96%2042.35%2015.06%2042.2%20C%2015.16%2042.04%2014.93%2042%2015.52%2041.74%20C%2016.12%2041.47%2017.85%2040.93%2018.63%2040.58%20C%2019.42%2040.24%2019.77%2039.76%2020.25%2039.66%20Z%20M%2027.51%2040.7%20C%2027.85%2040.45%2027.55%2040.91%2027.74%2040.93%20C%2027.93%2040.95%2028.53%2040.72%2028.66%2040.81%20C%2028.8%2040.91%2028.72%2041.16%2028.55%2041.51%20C%2028.37%2041.85%2028.01%2042.45%2027.62%2042.89%20C%2027.24%2043.33%2026.62%2043.93%2026.24%2044.16%20C%2025.86%2044.39%2025.51%2044.29%2025.32%2044.27%20C%2025.13%2044.25%2025.11%2044.21%2025.09%2044.04%20C%2025.07%2043.87%2025.11%2043.5%2025.2%2043.23%20C%2025.3%2042.96%2025.28%2042.85%2025.66%2042.43%20C%2026.05%2042%2027.16%2040.95%2027.51%2040.7%20Z%20M%2028.78%2041.74%20C%2029.06%2041.47%2028.93%2041.93%2029.12%2041.97%20C%2029.31%2042%2029.97%2041.58%2029.93%2041.97%20C%2029.89%2042.35%2029.22%2043.71%2028.89%2044.27%20C%2028.56%2044.83%2028.26%2045.1%2027.97%2045.31%20C%2027.68%2045.52%2027.34%2045.54%2027.16%2045.54%20C%2026.99%2045.54%2026.97%2045.46%2026.93%2045.31%20C%2026.89%2045.15%2026.86%2044.91%2026.93%2044.62%20C%2027.01%2044.33%2027.09%2044.06%2027.39%2043.58%20C%2027.7%2043.1%2028.49%2042%2028.78%2041.74%20Z%20M%2030.27%2042.31%20C%2030.62%2041.93%2030.79%2042.5%2030.85%2042.77%20C%2030.91%2043.04%2030.75%2043.48%2030.62%2043.93%20C%2030.49%2044.37%2030.27%2045.06%2030.04%2045.42%20C%2029.81%2045.79%2029.45%2046%2029.24%2046.12%20C%2029.03%2046.23%2028.85%2046.29%2028.78%2046.12%20C%2028.7%2045.94%2028.53%2045.71%2028.78%2045.08%20C%2029.03%2044.44%2029.93%2042.7%2030.27%2042.31%20Z%20M%2031.31%2042.89%20C%2031.54%2042.6%2031.68%2043.35%2031.77%2043.58%20C%2031.87%2043.81%2031.93%2043.93%2031.89%2044.27%20C%2031.85%2044.62%2031.73%2045.27%2031.54%2045.65%20C%2031.35%2046.04%2030.93%2046.48%2030.74%2046.58%20C%2030.54%2046.67%2030.45%2046.44%2030.39%2046.23%20C%2030.33%2046.02%2030.24%2045.87%2030.39%2045.31%20C%2030.54%2044.75%2031.08%2043.18%2031.31%2042.89%20Z%20M%2018.29%2043.69%20C%2018.29%2043.69%2017.73%2044.18%2017.6%2044.39%20C%2017.46%2044.6%2017.48%2044.96%2017.48%2044.96%20C%2017.48%2044.96%2017.46%2044.6%2017.6%2044.39%20C%2017.73%2044.18%2018.29%2043.69%2018.29%2043.69%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.28%22%2F%3E%3Cpath%20d%3D%22M%202.38%207.85%20C%202.5%207.56%202.61%207.56%202.96%208.08%20C%203.31%208.6%203.77%209.89%204.46%2010.96%20C%205.15%2012.04%205.94%2013.19%207.11%2014.54%20C%208.28%2015.88%2010.47%2018.05%2011.49%2019.03%20C%2012.51%2020.01%2012.93%2020.13%2013.22%2020.41%20C%2013.51%2020.7%2013.04%2020.41%2013.22%2020.76%20C%2013.39%2021.11%2014.16%2022.26%2014.25%2022.49%20C%2014.35%2022.72%2014.27%2022.45%2013.79%2022.14%20C%2013.31%2021.84%2012.18%2021.2%2011.37%2020.64%20C%2010.57%2020.09%2010.09%2019.84%208.95%2018.8%20C%207.82%2017.76%205.59%2015.63%204.57%2014.42%20C%203.55%2013.21%203.23%2012.31%202.84%2011.54%20C%202.46%2010.77%202.34%2010.42%202.27%209.81%20C%202.19%209.2%202.27%208.14%202.38%207.85%20Z%20M%201.12%2014.54%20C%201.17%2014.38%200.98%2014.06%201.46%2014.54%20C%201.94%2015.02%202.9%2016.3%204%2017.42%20C%205.09%2018.53%206.84%2020.18%208.03%2021.22%20C%209.22%2022.26%2010.22%2023.01%2011.14%2023.64%20C%2012.06%2024.27%2013.14%2024.62%2013.56%2025.02%20C%2013.99%2025.43%2013.77%2025.93%2013.68%2026.06%20C%2013.58%2026.2%2013.24%2025.89%2012.99%2025.83%20C%2012.74%2025.77%2012.66%2025.87%2012.18%2025.72%20C%2011.7%2025.56%2010.78%2025.24%2010.11%2024.91%20C%209.43%2024.58%208.8%2024.2%208.15%2023.76%20C%207.49%2023.31%206.92%2022.91%206.19%2022.26%20C%205.46%2021.6%204.46%2020.64%203.77%2019.84%20C%203.07%2019.03%202.48%2018.15%202.04%2017.42%20C%201.6%2016.69%201.27%2015.94%201.12%2015.46%20C%200.96%2014.98%201.06%2014.69%201.12%2014.54%20Z%20M%2013.33%2019.38%20C%2013.99%2019.74%2016.35%2021.84%2017.48%2022.6%20C%2018.61%2023.37%2019.02%2023.49%2020.13%2023.99%20C%2021.25%2024.49%2023.28%2025.14%2024.17%2025.6%20C%2025.05%2026.06%2025.15%2026.43%2025.43%2026.75%20C%2025.72%2027.08%2025.63%2026.77%2025.89%2027.56%20C%2026.16%2028.35%2026.68%2030.54%2027.05%2031.48%20C%2027.41%2032.42%2027.62%2032.63%2028.08%2033.21%20C%2028.55%2033.78%2028.95%2034.3%2029.81%2034.94%20C%2030.68%2035.57%2032.5%2036.47%2033.27%2037.01%20C%2034.04%2037.55%2034.15%2037.78%2034.42%2038.16%20C%2034.69%2038.55%2034.81%2038.82%2034.88%2039.32%20C%2034.96%2039.81%2034.94%2040.68%2034.88%2041.16%20C%2034.83%2041.64%2034.64%2042.02%2034.54%2042.2%20C%2034.44%2042.37%2034.33%2042.14%2034.31%2042.2%20C%2034.29%2042.25%2034.42%2042.52%2034.42%2042.54%20C%2034.42%2042.56%2034.44%2042.27%2034.31%2042.31%20C%2034.17%2042.35%2033.87%2042.52%2033.62%2042.77%20C%2033.37%2043.02%2032.87%2043.89%2032.81%2043.81%20C%2032.75%2043.73%2033.19%2042.79%2033.27%2042.31%20C%2033.35%2041.83%2033.37%2041.41%2033.27%2040.93%20C%2033.18%2040.45%2032.91%2039.78%2032.69%2039.43%20C%2032.48%2039.08%2032.2%2038.95%2032%2038.85%20C%2031.81%2038.76%2031.58%2038.91%2031.54%2038.85%20C%2031.5%2038.8%2031.75%2038.59%2031.77%2038.51%20C%2031.79%2038.43%2031.93%2038.39%2031.66%2038.39%20C%2031.39%2038.39%2030.41%2038.6%2030.16%2038.51%20C%2029.91%2038.41%2030.33%2037.89%2030.16%2037.82%20C%2029.99%2037.74%2029.31%2038.07%2029.12%2038.05%20C%2028.93%2038.03%2028.97%2037.86%2029.01%2037.7%20C%2029.05%2037.55%2029.37%2037.26%2029.35%2037.13%20C%2029.33%2036.99%2029.14%2036.93%2028.89%2036.89%20C%2028.64%2036.86%2028.05%2036.93%2027.85%2036.89%20C%2027.66%2036.86%2027.68%2036.82%2027.74%2036.66%20C%2027.8%2036.51%2028.35%2036.13%2028.2%2035.97%20C%2028.05%2035.82%2027.09%2035.84%2026.82%2035.74%20C%2026.55%2035.65%2026.57%2035.55%2026.59%2035.4%20C%2026.61%2035.24%2027.05%2034.95%2026.93%2034.82%20C%2026.82%2034.69%2026.13%2034.69%2025.89%2034.59%20C%2025.66%2034.49%2025.51%2034.4%2025.55%2034.24%20C%2025.59%2034.09%2026.13%2033.78%2026.13%2033.67%20C%2026.13%2033.55%2025.8%2033.67%2025.55%2033.55%20C%2025.3%2033.44%2024.63%2033.11%2024.63%2032.98%20C%2024.63%2032.84%2025.51%2033%2025.55%2032.75%20C%2025.59%2032.5%2025.07%2032.19%2024.86%2031.48%20C%2024.65%2030.77%2024.49%2029.15%2024.28%2028.48%20C%2024.07%2027.81%2024.07%2027.94%2023.59%2027.44%20C%2023.11%2026.94%2022.44%2026.1%2021.4%2025.48%20C%2020.36%2024.87%2018.1%2024.02%2017.37%2023.76%20C%2016.64%2023.49%2016.96%2023.78%2017.02%2023.87%20C%2017.08%2023.97%2017.9%2024.45%2017.71%2024.33%20C%2017.52%2024.22%2016.44%2023.64%2015.87%2023.18%20C%2015.29%2022.72%2014.64%2022.03%2014.25%2021.57%20C%2013.87%2021.11%2013.72%2020.78%2013.56%2020.41%20C%2013.41%2020.05%2012.68%2019.01%2013.33%2019.38%20Z%20M%201.58%2021.91%20C%201.75%2021.85%201.85%2021.89%202.61%2022.37%20C%203.38%2022.85%205%2024.04%206.19%2024.79%20C%207.38%2025.54%208.8%2026.35%209.76%2026.87%20C%2010.72%2027.39%2011.24%2027.62%2011.95%2027.91%20C%2012.66%2028.19%2013.62%2028.35%2014.02%2028.6%20C%2014.43%2028.85%2014.37%2029.27%2014.37%2029.4%20C%2014.37%2029.54%2014.72%2029.52%2014.02%2029.4%20C%2013.33%2029.29%2011.16%2028.94%2010.22%2028.71%20C%209.28%2028.48%209.09%2028.35%208.38%2028.02%20C%207.67%2027.69%206.74%2027.25%205.96%2026.75%20C%205.17%2026.25%204.27%2025.54%203.65%2025.02%20C%203.04%2024.51%202.61%2024.02%202.27%2023.64%20C%201.92%2023.26%201.69%2023.01%201.58%2022.72%20C%201.46%2022.43%201.4%2021.97%201.58%2021.91%20Z%20M%2014.48%2023.76%20C%2014.64%2023.7%2014.64%2023.45%2015.41%2023.76%20C%2016.18%2024.06%2018.48%2025.1%2019.09%2025.6%20C%2019.71%2026.1%2019.08%2026.52%2019.09%2026.75%20C%2019.11%2026.98%2019.25%2026.94%2019.21%2026.98%20C%2019.17%2027.02%2019.4%2027.16%2018.86%2026.98%20C%2018.33%2026.81%2016.62%2026.25%2015.98%2025.95%20C%2015.35%2025.64%2015.31%2025.45%2015.06%2025.14%20C%2014.81%2024.83%2014.58%2024.33%2014.48%2024.1%20C%2014.39%2023.87%2014.33%2023.81%2014.48%2023.76%20Z%20M%2014.14%2025.37%20C%2014.68%2025.52%2016.27%2026.54%2017.25%2026.98%20C%2018.23%2027.42%2019.54%2027.83%2020.02%2028.02%20C%2020.5%2028.21%2020.17%2028.12%2020.13%2028.14%20C%2020.09%2028.15%2019.9%2028.08%2019.79%2028.14%20C%2019.67%2028.19%2019.5%2028.37%2019.44%2028.48%20C%2019.38%2028.6%2019.42%2028.73%2019.44%2028.83%20C%2019.46%2028.92%2019.86%2029.04%2019.56%2029.06%20C%2019.25%2029.08%2018.23%2029.08%2017.6%2028.94%20C%2016.96%2028.81%2016.29%2028.6%2015.75%2028.25%20C%2015.21%2027.91%2014.66%2027.23%2014.37%2026.87%20C%2014.08%2026.5%2014.06%2026.31%2014.02%2026.06%20C%2013.99%2025.81%2013.6%2025.22%2014.14%2025.37%20Z%20M%2019.56%2025.95%20C%2019.79%2025.95%2020.32%2026.14%2020.82%2026.41%20C%2021.32%2026.68%2022.15%2027.23%2022.55%2027.56%20C%2022.96%2027.89%2023.09%2028.12%2023.24%2028.37%20C%2023.4%2028.62%2023.94%2029.15%2023.47%2029.06%20C%2023.01%2028.96%2021.09%2028.12%2020.48%2027.79%20C%2019.86%2027.46%2019.96%2027.33%2019.79%2027.1%20C%2019.61%2026.87%2019.48%2026.6%2019.44%2026.41%20C%2019.4%2026.21%2019.33%2025.95%2019.56%2025.95%20Z%20M%2020.02%2028.48%20C%2020.17%2028.42%2020.46%2028.39%2020.94%2028.48%20C%2021.42%2028.58%2022.48%2028.9%2022.9%2029.06%20C%2023.32%2029.21%2023.49%2029.35%2023.47%2029.4%20C%2023.46%2029.46%2022.9%2029.35%2022.78%2029.4%20C%2022.67%2029.46%2022.76%2029.71%2022.78%2029.75%20C%2022.8%2029.79%2022.82%2029.56%2022.9%2029.63%20C%2022.98%2029.71%2023.53%2030.19%2023.24%2030.21%20C%2022.96%2030.23%2021.71%2029.98%2021.17%2029.75%20C%2020.63%2029.52%2020.21%2029.04%2020.02%2028.83%20C%2019.82%2028.62%2019.86%2028.54%2020.02%2028.48%20Z%20M%2014.83%2028.71%20C%2015.77%2028.88%2019.42%2029.71%2020.25%2029.98%20C%2021.07%2030.25%2019.86%2030.19%2019.79%2030.33%20C%2019.71%2030.46%2019.75%2030.67%2019.79%2030.79%20C%2019.82%2030.9%2020.09%2030.96%2020.02%2031.02%20C%2019.94%2031.07%2019.77%2031.11%2019.33%2031.13%20C%2018.88%2031.15%2017.87%2031.19%2017.37%2031.13%20C%2016.87%2031.07%2016.73%2031.04%2016.33%2030.79%20C%2015.93%2030.54%2015.23%2029.94%2014.95%2029.63%20C%2014.66%2029.33%2014.62%2029.1%2014.6%2028.94%20C%2014.58%2028.79%2013.89%2028.54%2014.83%2028.71%20Z%20M%204.34%2029.4%20C%204.69%2029.36%205.15%2029.4%206.42%2029.75%20C%207.68%2030.09%2010.66%2031.15%2011.95%2031.48%20C%2013.24%2031.8%2013.6%2031.61%2014.14%2031.71%20C%2014.68%2031.8%2014.93%2031.92%2015.18%2032.05%20C%2015.43%2032.19%2015.6%2032.42%2015.64%2032.52%20C%2015.68%2032.61%2015.69%2032.57%2015.41%2032.63%20C%2015.12%2032.69%2014.5%2032.82%2013.91%2032.86%20C%2013.31%2032.9%2012.7%2032.96%2011.83%2032.86%20C%2010.97%2032.76%209.76%2032.61%208.72%2032.28%20C%207.68%2031.96%206.34%2031.29%205.61%2030.9%20C%204.88%2030.52%204.55%2030.23%204.34%2029.98%20C%204.13%2029.73%204%2029.44%204.34%2029.4%20Z%20M%2020.82%2030.21%20C%2021.3%2030.25%2022.9%2030.46%2023.24%2030.56%20C%2023.59%2030.65%2022.94%2030.69%2022.9%2030.79%20C%2022.86%2030.88%2022.96%2031.02%2023.01%2031.13%20C%2023.07%2031.25%2023.15%2031.46%2023.24%2031.48%20C%2023.34%2031.5%2023.51%2031.23%2023.59%2031.25%20C%2023.67%2031.27%2023.84%2031.52%2023.71%2031.59%20C%2023.57%2031.67%2023.13%2031.73%2022.78%2031.71%20C%2022.44%2031.69%2022.03%2031.65%2021.63%2031.48%20C%2021.23%2031.31%2020.57%2030.86%2020.36%2030.67%20C%2020.15%2030.48%2020.29%2030.4%2020.36%2030.33%20C%2020.44%2030.25%2020.34%2030.17%2020.82%2030.21%20Z%20M%2016.21%2031.48%20C%2017.02%2031.48%2019.92%2031.65%2020.71%2031.71%20C%2021.5%2031.77%2021%2031.73%2020.94%2031.82%20C%2020.88%2031.92%2020.44%2032.11%2020.36%2032.28%20C%2020.29%2032.46%2020.42%2032.73%2020.48%2032.86%20C%2020.54%2033%2021%2033%2020.71%2033.09%20C%2020.42%2033.19%2019.29%2033.42%2018.75%2033.44%20C%2018.21%2033.46%2017.85%2033.32%2017.48%2033.21%20C%2017.12%2033.09%2016.81%2032.92%2016.56%2032.75%20C%2016.31%2032.57%2016.1%2032.34%2015.98%2032.17%20C%2015.87%2032%2015.83%2031.82%2015.87%2031.71%20C%2015.91%2031.59%2015.41%2031.48%2016.21%2031.48%20Z%20M%2021.28%2032.05%20C%2021.67%2032%2022.96%2032.04%2023.24%2032.05%20C%2023.53%2032.07%2023.03%2032.11%2023.01%2032.17%20C%2022.99%2032.23%2023.17%2032.34%2023.13%2032.4%20C%2023.09%2032.46%2022.8%2032.42%2022.78%2032.52%20C%2022.76%2032.61%2022.99%2032.88%2023.01%2032.98%20C%2023.03%2033.07%2022.86%2033.05%2022.9%2033.09%20C%2022.94%2033.13%2023.32%2033.19%2023.24%2033.21%20C%2023.17%2033.23%2022.74%2033.26%2022.44%2033.21%20C%2022.13%2033.15%2021.65%2033%2021.4%2032.86%20C%2021.15%2032.73%2020.96%2032.53%2020.94%2032.4%20C%2020.92%2032.27%2020.9%2032.11%2021.28%2032.05%20Z%20M%2023.94%2033.44%20C%2024.34%2033.38%2024.51%2033.53%2024.51%2033.55%20C%2024.51%2033.57%2023.97%2033.49%2023.94%2033.55%20C%2023.9%2033.61%2024.24%2033.8%2024.28%2033.9%20C%2024.32%2033.99%2024.13%2034.07%2024.17%2034.13%20C%2024.2%2034.19%2024.47%2034.17%2024.51%2034.24%20C%2024.55%2034.32%2024.3%2034.53%2024.4%2034.59%20C%2024.49%2034.65%2025.15%2034.55%2025.09%2034.59%20C%2025.03%2034.63%2024.4%2034.78%2024.05%2034.82%20C%2023.71%2034.86%2023.36%2034.9%2023.01%2034.82%20C%2022.67%2034.74%2022.13%2034.51%2021.98%2034.36%20C%2021.82%2034.21%2021.76%2034.05%2022.09%2033.9%20C%2022.42%2033.74%2023.53%2033.49%2023.94%2033.44%20Z%20M%2020.94%2033.55%20C%2021.52%2033.51%2021.78%2033.46%2021.86%2033.55%20C%2021.94%2033.65%2021.46%2033.9%2021.4%2034.13%20C%2021.34%2034.36%2021.71%2034.72%2021.52%2034.94%20C%2021.32%2035.15%2020.77%2035.34%2020.25%2035.4%20C%2019.73%2035.45%2018.88%2035.36%2018.4%2035.28%20C%2017.92%2035.2%2017.6%2035.05%2017.37%2034.94%20C%2017.14%2034.82%2017.04%2034.72%2017.02%2034.59%20C%2017%2034.46%2017.02%2034.26%2017.25%2034.13%20C%2017.48%2033.99%2017.79%2033.88%2018.4%2033.78%20C%2019.02%2033.69%2020.36%2033.59%2020.94%2033.55%20Z%20M%208.38%2034.82%20C%208.91%2034.76%2010.24%2034.78%2010.91%2034.82%20C%2011.58%2034.86%2011.62%2035.03%2012.41%2035.05%20C%2013.2%2035.07%2014.96%2034.94%2015.64%2034.94%20C%2016.31%2034.94%2016.23%2034.97%2016.44%2035.05%20C%2016.66%2035.13%2016.94%2035.28%2016.91%2035.4%20C%2016.87%2035.51%2016.87%2035.57%2016.21%2035.74%20C%2015.56%2035.92%2013.91%2036.32%2012.99%2036.43%20C%2012.06%2036.55%2011.3%2036.49%2010.68%2036.43%20C%2010.07%2036.38%209.8%2036.3%209.3%2036.09%20C%208.8%2035.88%207.84%2035.38%207.68%2035.17%20C%207.53%2034.95%207.84%2034.88%208.38%2034.82%20Z%20M%2024.74%2035.05%20C%2024.95%2034.99%2024.97%2035.05%2024.97%2035.05%20C%2024.97%2035.05%2024.8%2034.99%2024.74%2035.05%20C%2024.68%2035.11%2024.51%2035.19%2024.63%2035.4%20C%2024.74%2035.61%2025.22%2036.22%2025.43%2036.32%20C%2025.65%2036.41%2025.76%2036.03%2025.89%2035.97%20C%2026.03%2035.92%2026.34%2035.92%2026.24%2035.97%20C%2026.14%2036.03%2025.7%2036.24%2025.32%2036.32%20C%2024.93%2036.4%2024.28%2036.49%2023.94%2036.43%20C%2023.59%2036.38%2023.28%2036.15%2023.24%2035.97%20C%2023.21%2035.8%2023.46%2035.55%2023.71%2035.4%20C%2023.95%2035.24%2024.53%2035.11%2024.74%2035.05%20Z%20M%2021.98%2035.4%20C%2022.21%2035.36%2022.99%2035.34%2023.13%2035.4%20C%2023.26%2035.45%2022.84%2035.59%2022.78%2035.74%20C%2022.73%2035.9%2022.74%2036.18%2022.78%2036.32%20C%2022.82%2036.45%2023.21%2036.38%2023.01%2036.55%20C%2022.82%2036.72%2022.09%2037.2%2021.63%2037.36%20C%2021.17%2037.51%2020.69%2037.51%2020.25%2037.47%20C%2019.81%2037.43%2019.21%2037.26%2018.98%2037.13%20C%2018.75%2036.99%2018.77%2036.84%2018.86%2036.66%20C%2018.96%2036.49%2019.33%2036.18%2019.56%2036.09%20C%2019.79%2035.99%2020.07%2036.15%2020.25%2036.09%20C%2020.42%2036.03%2020.48%2035.78%2020.59%2035.74%20C%2020.71%2035.7%2020.82%2035.86%2020.94%2035.86%20C%2021.05%2035.86%2021.23%2035.8%2021.28%2035.74%20C%2021.34%2035.68%2021.21%2035.53%2021.28%2035.51%20C%2021.36%2035.49%2021.63%2035.65%2021.75%2035.63%20C%2021.86%2035.61%2021.75%2035.44%2021.98%2035.4%20Z%20M%2026.24%2036.32%20C%2026.39%2036.28%2026.07%2036.45%2026.13%2036.55%20C%2026.18%2036.65%2026.53%2036.82%2026.59%2036.89%20C%2026.64%2036.97%2026.45%2036.93%2026.47%2037.01%20C%2026.49%2037.09%2026.64%2037.32%2026.7%2037.36%20C%2026.76%2037.39%2026.76%2037.22%2026.82%2037.24%20C%2026.87%2037.26%2026.91%2037.49%2027.05%2037.47%20C%2027.18%2037.45%2027.72%2037.09%2027.62%2037.13%20C%2027.53%2037.16%2026.84%2037.59%2026.47%2037.7%20C%2026.11%2037.82%2025.72%2037.86%2025.43%2037.82%20C%2025.15%2037.78%2024.78%2037.64%2024.74%2037.47%20C%2024.7%2037.3%2024.95%2036.97%2025.2%2036.78%20C%2025.45%2036.59%2026.09%2036.36%2026.24%2036.32%20Z%20M%2023.36%2037.01%20C%2023.78%2036.93%2024.26%2037.05%2024.4%2037.13%20C%2024.53%2037.2%2024.17%2037.34%2024.17%2037.47%20C%2024.17%2037.61%2024.59%2037.68%2024.4%2037.93%20C%2024.2%2038.18%2023.47%2038.74%2023.01%2038.97%20C%2022.55%2039.2%2022.07%2039.32%2021.63%2039.32%20C%2021.19%2039.32%2020.57%2039.1%2020.36%2038.97%20C%2020.15%2038.84%2020.29%2038.66%2020.36%2038.51%20C%2020.44%2038.35%2020.63%2038.18%2020.82%2038.05%20C%2021.02%2037.91%2021.36%2037.74%2021.52%2037.7%20C%2021.67%2037.66%2021.69%2037.84%2021.75%2037.82%20C%2021.8%2037.8%2021.59%2037.72%2021.86%2037.59%20C%2022.13%2037.45%2022.94%2037.09%2023.36%2037.01%20Z%20M%2027.51%2037.59%20C%2027.59%2037.55%2026.89%2037.84%2026.82%2038.05%20C%2026.74%2038.26%2026.86%2038.7%2027.05%2038.85%20C%2027.24%2039.01%2027.91%2038.93%2027.97%2038.97%20C%2028.03%2039.01%2027.64%2039.07%2027.39%2039.08%20C%2027.14%2039.1%2026.68%2039.14%2026.47%2039.08%20C%2026.26%2039.03%2026.14%2038.87%2026.13%2038.74%20C%2026.11%2038.6%2026.13%2038.47%2026.36%2038.28%20C%2026.59%2038.09%2027.43%2037.62%2027.51%2037.59%20Z%20M%2018.4%2037.7%20C%2018.44%2037.68%2019.11%2037.87%2019.21%2037.93%20C%2019.31%2037.99%2019.11%2038.09%2018.98%2038.05%20C%2018.85%2038.01%2018.36%2037.72%2018.4%2037.7%20Z%20M%2015.87%2038.05%20C%2015.98%2038.03%2016.1%2038.03%2016.1%2038.05%20C%2016.1%2038.07%2015.81%2038.07%2015.87%2038.16%20C%2015.93%2038.26%2016.33%2038.59%2016.44%2038.62%20C%2016.56%2038.66%2016.52%2038.39%2016.56%2038.39%20C%2016.6%2038.39%2016.58%2038.6%2016.67%2038.62%20C%2016.77%2038.64%2016.98%2038.49%2017.14%2038.51%20C%2017.29%2038.53%2017.94%2038.55%2017.6%2038.74%20C%2017.25%2038.93%2015.81%2039.47%2015.06%2039.66%20C%2014.31%2039.85%2013.56%2039.85%2013.1%2039.89%20C%2012.64%2039.93%2012.49%2039.97%2012.29%2039.89%20C%2012.1%2039.81%2012.06%2039.55%2011.95%2039.43%20C%2011.83%2039.32%2011.68%2039.22%2011.6%2039.2%20C%2011.53%2039.18%2011.47%2039.33%2011.49%2039.32%20C%2011.51%2039.3%2011.16%2039.26%2011.72%2039.08%20C%2012.28%2038.91%2014.16%2038.39%2014.83%2038.28%20C%2015.5%2038.16%2015.6%2038.41%2015.75%2038.39%20C%2015.91%2038.37%2015.81%2038.2%2015.75%2038.16%20C%2015.69%2038.12%2015.39%2038.18%2015.41%2038.16%20C%2015.43%2038.14%2015.75%2038.07%2015.87%2038.05%20Z%20M%2024.74%2038.28%20C%2025.22%2038.03%2024.67%2038.49%2024.86%2038.51%20C%2025.05%2038.53%2025.76%2038.37%2025.89%2038.39%20C%2026.03%2038.41%2025.68%2038.47%2025.66%2038.62%20C%2025.65%2038.78%2026.03%2038.99%2025.78%2039.32%20C%2025.53%2039.64%2024.59%2040.31%2024.17%2040.58%20C%2023.74%2040.85%2023.61%2040.89%2023.24%2040.93%20C%2022.88%2040.97%2022.19%2040.97%2021.98%2040.81%20C%2021.76%2040.66%2021.52%2040.43%2021.98%2040.01%20C%2022.44%2039.58%2024.26%2038.53%2024.74%2038.28%20Z%20M%2028.55%2038.97%20C%2028.64%2038.89%2028.33%2039.1%2028.32%2039.2%20C%2028.3%2039.3%2028.32%2039.39%2028.43%2039.55%20C%2028.55%2039.7%2028.85%2040.05%2029.01%2040.12%20C%2029.16%2040.2%2029.43%2039.97%2029.35%2040.01%20C%2029.28%2040.05%2028.83%2040.31%2028.55%2040.35%20C%2028.26%2040.39%2027.76%2040.35%2027.62%2040.24%20C%2027.49%2040.12%2027.59%2039.87%2027.74%2039.66%20C%2027.89%2039.45%2028.45%2039.05%2028.55%2038.97%20Z%20M%2026.13%2039.55%20C%2026.74%2039.26%2027.01%2039.58%2027.16%2039.78%20C%2027.32%2039.97%2027.32%2040.31%2027.05%2040.7%20C%2026.78%2041.08%2025.99%2041.77%2025.55%2042.08%20C%2025.11%2042.39%2024.68%2042.45%2024.4%2042.54%20C%2024.11%2042.64%2023.99%2042.68%2023.82%2042.66%20C%2023.65%2042.64%2023.42%2042.62%2023.36%2042.43%20C%2023.3%2042.24%2023.01%2041.99%2023.47%2041.51%20C%2023.94%2041.02%2025.51%2039.83%2026.13%2039.55%20Z%20M%2030.16%2039.78%20C%2030.18%2039.76%2029.39%2040.45%2029.35%2040.7%20C%2029.31%2040.95%2029.76%2041.22%2029.93%2041.27%20C%2030.1%2041.33%2030.37%2041.04%2030.39%2041.04%20C%2030.41%2041.04%2030.24%2041.22%2030.04%2041.27%20C%2029.85%2041.33%2029.37%2041.47%2029.24%2041.39%20C%2029.1%2041.31%2029.08%2041.08%2029.24%2040.81%20C%2029.39%2040.54%2030.14%2039.8%2030.16%2039.78%20Z%20M%2020.71%2039.89%20C%2020.73%2039.89%2021.15%2039.95%2021.17%2040.01%20C%2021.19%2040.06%2020.9%2040.22%2020.82%2040.24%20C%2020.75%2040.26%2020.67%2040.16%2020.71%2040.12%20C%2020.75%2040.08%2021.05%2040.05%2021.05%2040.01%20C%2021.05%2039.97%2020.69%2039.89%2020.71%2039.89%20Z%20M%2027.39%2040.81%20C%2027.85%2040.58%2028.35%2040.83%2028.55%2040.93%20C%2028.74%2041.02%2028.72%2041.04%2028.55%2041.39%20C%2028.37%2041.74%2027.89%2042.56%2027.51%2043%20C%2027.12%2043.45%2026.53%2043.83%2026.24%2044.04%20C%2025.95%2044.25%2025.93%2044.23%2025.78%2044.27%20C%2025.63%2044.31%2025.43%2044.31%2025.32%2044.27%20C%2025.2%2044.23%2025.09%2044.25%2025.09%2044.04%20C%2025.09%2043.83%2025.2%2043.29%2025.32%2043%20C%2025.43%2042.72%2025.43%2042.68%2025.78%2042.31%20C%2026.13%2041.95%2026.93%2041.04%2027.39%2040.81%20Z%20M%2030.97%2041.16%20C%2030.99%2041.12%2030.87%2041.74%2030.97%2041.85%20C%2031.06%2041.97%2031.39%2041.91%2031.54%2041.85%20C%2031.7%2041.79%2031.95%2041.47%2031.89%2041.51%20C%2031.83%2041.54%2031.37%2041.99%2031.2%2042.08%20C%2031.02%2042.18%2030.89%2042.24%2030.85%2042.08%20C%2030.81%2041.93%2030.95%2041.2%2030.97%2041.16%20Z%20M%2028.89%2041.74%20C%2029.22%2041.47%2029.1%2042.12%2029.24%2042.2%20C%2029.37%2042.27%2029.6%2042.24%2029.7%2042.2%20C%2029.79%2042.16%2029.79%2041.95%2029.81%2041.97%20C%2029.83%2041.99%2029.95%2041.97%2029.81%2042.31%20C%2029.68%2042.66%2029.31%2043.56%2029.01%2044.04%20C%2028.7%2044.52%2028.26%2044.94%2027.97%2045.19%20C%2027.68%2045.44%2027.45%2045.54%2027.28%2045.54%20C%2027.11%2045.54%2026.99%2045.33%2026.93%2045.19%20C%2026.87%2045.06%2026.87%2044.96%2026.93%2044.73%20C%2026.99%2044.5%2026.95%2044.31%2027.28%2043.81%20C%2027.6%2043.31%2028.56%2042%2028.89%2041.74%20Z%20M%2030.27%2042.31%20C%2030.6%2041.91%2030.68%2042.52%2030.74%2042.77%20C%2030.79%2043.02%2030.75%2043.35%2030.62%2043.81%20C%2030.49%2044.27%2030.16%2045.15%2029.93%2045.54%20C%2029.7%2045.92%2029.43%2046.04%2029.24%2046.12%20C%2029.05%2046.19%2028.85%2046.15%2028.78%2046%20C%2028.7%2045.85%2028.53%2045.81%2028.78%2045.19%20C%2029.03%2044.58%2029.95%2042.72%2030.27%2042.31%20Z%20M%2031.54%2045.42%20C%2031.56%2045.42%2031.14%2046.31%2030.97%2046.46%20C%2030.79%2046.61%2030.52%2046.35%2030.51%2046.35%20C%2030.49%2046.35%2030.68%2046.61%2030.85%2046.46%20C%2031.02%2046.31%2031.52%2045.42%2031.54%2045.42%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.36%22%2F%3E%3C%2Fsvg%3E\"), url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2236%22%20height%3D%2258%22%20viewBox%3D%220%200%2036%2058%22%3E%3Cg%20transform%3D%22translate(36%200)%20scale(-1%201)%22%3E%3Cpath%20d%3D%22M%202.5%207.74%20C%202.61%207.66%202.46%207.24%202.84%207.85%20C%203.23%208.47%204.13%2010.37%204.8%2011.42%20C%205.48%2012.48%205.9%2013.06%206.88%2014.19%20C%207.86%2015.32%209.59%2017.15%2010.68%2018.22%20C%2011.78%2019.3%2013.01%2020.47%2013.45%2020.64%20C%2013.89%2020.82%2012.93%2019.13%2013.33%2019.26%20C%2013.74%2019.4%2015.1%2020.86%2015.87%2021.45%20C%2016.64%2022.05%2017.21%2022.41%2017.94%2022.83%20C%2018.67%2023.26%2019.38%2023.62%2020.25%2023.99%20C%2021.11%2024.35%2022.38%2024.7%2023.13%2025.02%20C%2023.88%2025.35%2024.28%2025.54%2024.74%2025.95%20C%2025.2%2026.35%2025.51%2026.54%2025.89%2027.44%20C%2026.28%2028.35%2026.64%2030.36%2027.05%2031.36%20C%2027.45%2032.36%2027.74%2032.76%2028.32%2033.44%20C%2028.89%2034.11%2029.64%2034.78%2030.51%2035.4%20C%2031.37%2036.01%2032.83%2036.65%2033.5%2037.13%20C%2034.17%2037.61%2034.29%2037.86%2034.54%2038.28%20C%2034.79%2038.7%2034.92%2039.26%2035%2039.66%20C%2035.08%2040.06%2035.17%2040.05%2035%2040.7%20C%2034.83%2041.35%2034.31%2042.87%2033.96%2043.58%20C%2033.62%2044.29%2033.46%2044.39%2032.93%2044.96%20C%2032.39%2045.54%2031.39%2046.25%2030.74%2047.04%20C%2030.08%2047.82%2029.45%2049.15%2029.01%2049.69%20C%2028.56%2050.23%2028.32%2050.21%2028.08%2050.26%20C%2027.85%2050.32%2027.62%2050.36%2027.62%2050.03%20C%2027.62%2049.71%2028.03%2048.65%2028.08%2048.31%20C%2028.14%2047.96%2028.14%2047.77%2027.97%2047.96%20C%2027.8%2048.15%2027.3%2049.13%2027.05%2049.46%20C%2026.8%2049.78%2026.7%2049.78%2026.47%2049.92%20C%2026.24%2050.05%2025.91%2050.25%2025.66%2050.26%20C%2025.41%2050.28%2025.03%2050.36%2024.97%2050.03%20C%2024.92%2049.71%2025.03%2048.94%2025.32%2048.31%20C%2025.61%2047.67%2026.36%2046.58%2026.7%2046.23%20C%2027.05%2045.88%2027.11%2046.33%2027.39%2046.23%20C%2027.68%2046.13%2028.3%2045.39%2028.43%2045.65%20C%2028.56%2045.92%2028.14%2047.63%2028.2%2047.84%20C%2028.26%2048.06%2028.6%2047.08%2028.78%2046.92%20C%2028.95%2046.77%2029.05%2047.02%2029.24%2046.92%20C%2029.43%2046.83%2029.76%2046.21%2029.93%2046.35%20C%2030.1%2046.48%2030.08%2047.67%2030.27%2047.73%20C%2030.47%2047.79%2031.1%2046.92%2031.08%2046.69%20C%2031.06%2046.46%2030.31%2046.58%2030.16%2046.35%20C%2030.01%2046.12%2030.29%2045.33%2030.16%2045.31%20C%2030.02%2045.29%2029.58%2046.08%2029.35%2046.23%20C%2029.12%2046.38%2028.89%2046.48%2028.78%2046.23%20C%2028.66%2045.98%2028.78%2044.89%2028.66%2044.73%20C%2028.55%2044.58%2028.35%2045.17%2028.08%2045.31%20C%2027.82%2045.44%2027.26%2045.62%2027.05%2045.54%20C%2026.84%2045.46%2026.76%2045.17%2026.82%2044.85%20C%2026.87%2044.52%2027.32%2043.83%2027.39%2043.58%20C%2027.47%2043.33%2027.45%2043.25%2027.28%2043.35%20C%2027.11%2043.45%2026.68%2043.98%2026.36%2044.16%20C%2026.03%2044.33%2025.55%2044.44%2025.32%2044.39%20C%2025.09%2044.33%2024.92%2044.14%2024.97%2043.81%20C%2025.03%2043.48%2025.57%2042.7%2025.66%2042.43%20C%2025.76%2042.16%2025.74%2042.16%2025.55%2042.2%20C%2025.36%2042.24%2024.86%2042.58%2024.51%2042.66%20C%2024.17%2042.73%2023.69%2042.77%2023.47%2042.66%20C%2023.26%2042.54%2023.32%2042.08%2023.24%2041.97%20C%2023.17%2041.85%2023.07%2041.85%2023.01%2041.97%20C%2022.96%2042.08%2022.88%2042.47%2022.9%2042.66%20C%2022.92%2042.85%2023.32%2042.79%2023.13%2043.12%20C%2022.94%2043.45%2021.96%2044.35%2021.75%2044.62%20C%2021.53%2044.89%2021.55%2044.94%2021.86%2044.73%20C%2022.17%2044.52%2023.07%2043.64%2023.59%2043.35%20C%2024.11%2043.06%2024.78%2042.83%2024.97%2043%20C%2025.16%2043.18%2025.03%2043.81%2024.74%2044.39%20C%2024.45%2044.96%2023.47%2046.08%2023.24%2046.46%20C%2023.01%2046.85%2023.05%2046.94%2023.36%2046.69%20C%2023.67%2046.44%2024.67%2045.27%2025.09%2044.96%20C%2025.51%2044.66%2025.63%2044.94%2025.89%2044.85%20C%2026.16%2044.75%2026.59%2044.25%2026.7%2044.39%20C%2026.82%2044.52%2026.68%2045.27%2026.59%2045.65%20C%2026.49%2046.04%2026.38%2046.27%2026.13%2046.69%20C%2025.88%2047.11%2025.45%2047.81%2025.09%2048.19%20C%2024.72%2048.57%2024.2%2048.82%2023.94%2049%20C%2023.67%2049.17%2023.74%2049.21%2023.47%2049.23%20C%2023.21%2049.25%2022.49%2049.32%2022.32%2049.11%20C%2022.15%2048.9%2022.28%2048.38%2022.44%2047.96%20C%2022.59%2047.54%2023.4%2046.63%2023.24%2046.58%20C%2023.09%2046.52%2022.07%2047.46%2021.52%2047.61%20C%2020.96%2047.77%2020.23%2047.59%2019.9%2047.5%20C%2019.58%2047.4%2019.48%2047.34%2019.56%2047.04%20C%2019.63%2046.73%2020.59%2045.9%2020.36%2045.65%20C%2020.13%2045.4%2018.67%2045.67%2018.17%2045.54%20C%2017.67%2045.4%2017.35%2045.19%2017.37%2044.85%20C%2017.39%2044.5%2018.42%2043.68%2018.29%2043.46%20C%2018.15%2043.25%2017.08%2043.66%2016.56%2043.58%20C%2016.04%2043.5%2015.45%2043.21%2015.18%2043%20C%2014.91%2042.79%2014.79%2042.58%2014.95%2042.31%20C%2015.1%2042.04%2015.91%2041.58%2016.1%2041.39%20C%2016.29%2041.2%2016.44%2041.2%2016.1%2041.16%20C%2015.75%2041.12%2014.58%2041.24%2014.02%2041.16%20C%2013.47%2041.08%2013.16%2040.91%2012.76%2040.7%20C%2012.35%2040.49%2011.83%2040.08%2011.6%2039.89%20C%2011.37%2039.7%2011.37%2039.68%2011.37%2039.55%20C%2011.37%2039.41%2011.14%2039.28%2011.6%2039.08%20C%2012.06%2038.89%2013.72%2038.55%2014.14%2038.39%20C%2014.56%2038.24%2014.47%2038.2%2014.14%2038.16%20C%2013.81%2038.12%2012.76%2038.24%2012.18%2038.16%20C%2011.6%2038.09%2011.16%2037.89%2010.68%2037.7%20C%2010.2%2037.51%209.74%2037.3%209.3%2037.01%20C%208.86%2036.72%208.3%2036.24%208.03%2035.97%20C%207.76%2035.7%207.74%2035.55%207.68%2035.4%20C%207.63%2035.24%207.63%2035.15%207.68%2035.05%20C%207.74%2034.95%207.24%2034.86%208.03%2034.82%20C%208.82%2034.78%2011.68%2034.86%2012.41%2034.82%20C%2013.14%2034.78%2012.81%2034.67%2012.41%2034.59%20C%2012.01%2034.51%2010.78%2034.57%209.99%2034.36%20C%209.2%2034.15%208.32%2033.67%207.68%2033.32%20C%207.05%2032.98%206.71%2032.75%206.19%2032.28%20C%205.67%2031.82%204.92%2031%204.57%2030.56%20C%204.23%2030.11%204.17%2029.83%204.11%2029.63%20C%204.05%2029.44%204.04%2029.44%204.23%2029.4%20C%204.42%2029.36%204.42%2029.19%205.26%2029.4%20C%206.11%2029.61%208.55%2030.48%209.3%2030.67%20C%2010.05%2030.86%2010.09%2030.77%209.76%2030.56%20C%209.43%2030.34%208.11%2029.86%207.34%2029.4%20C%206.57%2028.94%205.92%2028.5%205.15%2027.79%20C%204.38%2027.08%203.34%2026%202.73%2025.14%20C%202.11%2024.27%201.69%2023.1%201.46%2022.6%20C%201.23%2022.1%201.29%2022.26%201.35%2022.14%20C%201.4%2022.03%200.73%2021.32%201.81%2021.91%20C%202.88%2022.51%206.63%2024.99%207.8%2025.72%20C%208.97%2026.45%208.61%2026.21%208.84%2026.29%20C%209.07%2026.37%209.55%2026.5%209.18%2026.18%20C%208.82%2025.85%207.38%2024.95%206.65%2024.33%20C%205.92%2023.72%205.48%2023.28%204.8%2022.49%20C%204.13%2021.7%203.15%2020.43%202.61%2019.61%20C%202.08%2018.78%201.85%2018.3%201.58%2017.53%20C%201.31%2016.76%201.06%2015.52%201%2015%20C%200.94%2014.48%201.13%2014.5%201.23%2014.42%20C%201.33%2014.34%200.64%2013.58%201.58%2014.54%20C%202.52%2015.5%205.86%2019.13%206.88%2020.18%20C%207.9%2021.24%207.51%2020.78%207.68%2020.87%20C%207.86%2020.97%208.38%2021.43%207.92%2020.76%20C%207.45%2020.09%205.73%2018.09%204.92%2016.84%20C%204.11%2015.59%203.54%2014.48%203.07%2013.27%20C%202.61%2012.06%202.31%2010.41%202.15%209.58%20C%202%208.75%202.09%208.62%202.15%208.31%20C%202.21%208%202.38%207.81%202.5%207.74%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.28%22%2F%3E%3Cpath%20d%3D%22M%202.5%207.74%20C%202.61%207.75%202.61%207.52%202.96%208.08%20C%203.31%208.64%203.96%2010.1%204.57%2011.08%20C%205.19%2012.06%205.57%2012.71%206.65%2013.96%20C%207.72%2015.21%209.91%2017.47%2011.03%2018.57%20C%2012.14%2019.66%2012.87%2019.99%2013.33%2020.53%20C%2013.79%2021.07%2013.45%2021.26%2013.79%2021.8%20C%2014.14%2022.33%2014.5%2023.12%2015.41%2023.76%20C%2016.31%2024.39%2018.54%2025.24%2019.21%2025.6%20C%2019.88%2025.96%2019.31%2025.89%2019.44%2025.95%20C%2019.58%2026%2019.58%2025.73%2020.02%2025.95%20C%2020.46%2026.16%2021.71%2027.02%2022.09%2027.21%20C%2022.48%2027.41%2022.49%2027.29%2022.32%2027.1%20C%2022.15%2026.91%2021.82%2026.5%2021.05%2026.06%20C%2020.29%2025.62%2018.63%2024.97%2017.71%2024.45%20C%2016.79%2023.93%2016.18%2023.53%2015.52%2022.95%20C%2014.87%2022.37%2014.16%2021.51%2013.79%2020.99%20C%2013.43%2020.47%2013.39%2020.11%2013.33%2019.84%20C%2013.27%2019.57%2013.1%2019.16%2013.45%2019.38%20C%2013.79%2019.59%2014.7%2020.55%2015.41%2021.11%20C%2016.12%2021.66%2017%2022.28%2017.71%2022.72%20C%2018.42%2023.16%2018.73%2023.35%2019.67%2023.76%20C%2020.61%2024.16%2022.44%2024.7%2023.36%2025.14%20C%2024.28%2025.58%2024.76%2025.96%2025.2%2026.41%20C%2025.65%2026.85%2025.72%2027%2026.01%2027.79%20C%2026.3%2028.58%2026.57%2030.21%2026.93%2031.13%20C%2027.3%2032.05%2027.66%2032.65%2028.2%2033.32%20C%2028.74%2033.99%2029.26%2034.51%2030.16%2035.17%20C%2031.06%2035.82%2032.87%2036.68%2033.62%2037.24%20C%2034.37%2037.8%2034.42%2037.97%2034.65%2038.51%20C%2034.88%2039.05%2034.98%2039.93%2035%2040.47%20C%2035.02%2041.01%2034.92%2041.26%2034.77%2041.74%20C%2034.62%2042.22%2034.44%2042.75%2034.08%2043.35%20C%2033.71%2043.94%2032.98%2044.85%2032.58%2045.31%20C%2032.18%2045.77%2031.73%2046.23%2031.66%2046.12%20C%2031.58%2046%2032.04%2045.17%2032.12%2044.62%20C%2032.2%2044.06%2032.12%2043.21%2032.12%2042.77%20C%2032.12%2042.33%2032.16%2042.16%2032.12%2041.97%20C%2032.08%2041.77%2032.02%2041.6%2031.89%2041.62%20C%2031.75%2041.64%2031.5%2042%2031.31%2042.08%20C%2031.12%2042.16%2030.77%2042.27%2030.74%2042.08%20C%2030.7%2041.89%2031.04%2041.16%2031.08%2040.93%20C%2031.12%2040.7%2031.16%2040.62%2030.97%2040.7%20C%2030.77%2040.78%2030.24%2041.27%2029.93%2041.39%20C%2029.62%2041.51%2029.26%2041.47%2029.12%2041.39%20C%2028.99%2041.31%2028.99%2041.18%2029.12%2040.93%20C%2029.26%2040.68%2029.81%2040.08%2029.93%2039.89%20C%2030.04%2039.7%2030.01%2039.7%2029.81%2039.78%20C%2029.62%2039.85%2029.06%2040.24%2028.78%2040.35%20C%2028.49%2040.47%2028.28%2040.49%2028.08%2040.47%20C%2027.89%2040.45%2027.7%2040.35%2027.62%2040.24%20C%2027.55%2040.12%2027.53%2039.97%2027.62%2039.78%20C%2027.72%2039.58%2028.12%2039.22%2028.2%2039.08%20C%2028.28%2038.95%2028.22%2038.95%2028.08%2038.97%20C%2027.95%2038.99%2027.72%2039.2%2027.39%2039.2%20C%2027.07%2039.2%2026.32%2039.1%2026.13%2038.97%20C%2025.93%2038.84%2026.11%2038.59%2026.24%2038.39%20C%2026.38%2038.2%2027.16%2037.93%2026.93%2037.82%20C%2026.7%2037.7%2025.24%2037.78%2024.86%2037.7%20C%2024.47%2037.62%2024.51%2037.55%2024.63%2037.36%20C%2024.74%2037.16%2025.41%2036.7%2025.55%2036.55%20C%2025.68%2036.4%2025.68%2036.43%2025.43%2036.43%20C%2025.18%2036.43%2024.42%2036.61%2024.05%2036.55%20C%2023.69%2036.49%2023.34%2036.26%2023.24%2036.09%20C%2023.15%2035.92%2023.21%2035.7%2023.47%2035.51%20C%2023.74%2035.32%2024.9%2035.03%2024.86%2034.94%20C%2024.82%2034.84%2023.65%2034.97%2023.24%2034.94%20C%2022.84%2034.9%2022.67%2034.82%2022.44%2034.71%20C%2022.21%2034.59%2021.94%2034.38%2021.86%2034.24%20C%2021.78%2034.11%2021.71%2034.03%2021.98%2033.9%20C%2022.25%2033.76%2023.55%2033.59%2023.47%2033.44%20C%2023.4%2033.28%2021.96%2033.17%2021.52%2032.98%20C%2021.07%2032.78%2020.82%2032.46%2020.82%2032.28%20C%2020.82%2032.11%2021.15%2032.02%2021.52%2031.94%20C%2021.88%2031.86%2022.98%2031.88%2023.01%2031.82%20C%2023.05%2031.77%2022.11%2031.71%2021.75%2031.59%20C%2021.38%2031.48%2021.07%2031.31%2020.82%2031.13%20C%2020.57%2030.96%2020.31%2030.71%2020.25%2030.56%20C%2020.19%2030.4%2020.19%2030.29%2020.48%2030.21%20C%2020.77%2030.13%2022%2030.25%2021.98%2030.09%20C%2021.96%2029.94%2020.71%2029.56%2020.36%2029.29%20C%2020.02%2029.02%2019.67%2028.62%2019.9%2028.48%20C%2020.13%2028.35%2021.69%2028.62%2021.75%2028.48%20C%2021.8%2028.35%2020.59%2027.92%2020.25%2027.67%20C%2019.9%2027.42%2019.84%2027.27%2019.67%2026.98%20C%2019.5%2026.69%2019.31%2026%2019.21%2025.95%20C%2019.11%2025.89%2019.08%2026.45%2019.09%2026.64%20C%2019.11%2026.83%2019.61%2027.1%2019.33%2027.1%20C%2019.04%2027.1%2017.9%2026.81%2017.37%2026.64%20C%2016.83%2026.46%2016.52%2026.35%2016.1%2026.06%20C%2015.68%2025.77%2015.14%2025.29%2014.83%2024.91%20C%2014.52%2024.52%2014.35%2023.81%2014.25%2023.76%20C%2014.16%2023.7%2014.45%2024.52%2014.25%2024.56%20C%2014.06%2024.6%2013.77%2024.37%2013.1%2023.99%20C%2012.43%2023.6%2011.08%2022.81%2010.22%2022.26%20C%209.36%2021.7%208.43%2021.05%207.92%2020.64%20C%207.4%2020.24%207.63%2020.51%207.11%2019.84%20C%206.59%2019.16%205.48%2017.72%204.8%2016.61%20C%204.13%2015.5%203.48%2014.11%203.07%2013.15%20C%202.67%2012.19%202.54%2011.5%202.38%2010.85%20C%202.23%2010.19%202.17%209.71%202.15%209.23%20C%202.13%208.75%202.21%208.22%202.27%207.97%20C%202.33%207.72%202.38%207.72%202.5%207.74%20Z%20M%201.23%2014.42%20C%201.35%2014.17%201.17%2014.09%201.92%2014.88%20C%202.67%2015.67%204.28%2017.76%205.73%2019.15%20C%207.17%2020.53%209.18%2022.14%2010.57%2023.18%20C%2011.95%2024.22%2013.39%2025%2014.02%2025.37%20C%2014.66%2025.73%2013.85%2025.12%2014.37%2025.37%20C%2014.89%2025.62%2016.18%2026.43%2017.14%2026.87%20C%2018.1%2027.31%2019.61%2027.81%2020.13%2028.02%20C%2020.65%2028.23%2020.34%2028.06%2020.25%2028.14%20C%2020.15%2028.21%2019.65%2028.31%2019.56%2028.48%20C%2019.46%2028.65%2020.11%2029.12%2019.67%2029.17%20C%2019.23%2029.23%2017.69%2029.08%2016.91%2028.83%20C%2016.12%2028.58%2015.45%2028.15%2014.95%2027.67%20C%2014.45%2027.19%2014.1%2026.14%2013.91%2025.95%20C%2013.72%2025.75%2013.68%2026.2%2013.79%2026.52%20C%2013.91%2026.85%2014.54%2027.67%2014.6%2027.91%20C%2014.66%2028.14%2014.77%2028.1%2014.14%2027.91%20C%2013.51%2027.71%2011.85%2027.19%2010.8%2026.75%20C%209.74%2026.31%208.59%2025.75%207.8%2025.25%20C%207.01%2024.75%206.67%2024.33%206.07%2023.76%20C%205.48%2023.18%204.82%2022.53%204.23%2021.8%20C%203.63%2021.07%203%2020.28%202.5%2019.38%20C%202%2018.47%201.44%2017.21%201.23%2016.38%20C%201.02%2015.55%201.12%2014.67%201.23%2014.42%20Z%20M%201.46%2021.91%20C%201.56%2021.74%201.44%2021.64%202.27%2022.14%20C%203.09%2022.64%205.19%2024.14%206.42%2024.91%20C%207.65%2025.68%208.7%2026.25%209.64%2026.75%20C%2010.59%2027.25%2011.3%2027.6%2012.06%2027.91%20C%2012.83%2028.21%2013.85%2028.29%2014.25%2028.6%20C%2014.66%2028.9%2014.29%2029.35%2014.48%2029.75%20C%2014.68%2030.15%2015.33%2030.81%2015.41%2031.02%20C%2015.48%2031.23%2015.27%2031.02%2014.95%2031.02%20C%2014.62%2031.02%2014.22%2031.11%2013.45%2031.02%20C%2012.68%2030.92%2011.28%2030.67%2010.34%2030.44%20C%209.39%2030.21%208.49%2029.94%207.8%2029.63%20C%207.11%2029.33%206.67%2028.94%206.19%2028.6%20C%205.71%2028.25%205.48%2028.12%204.92%2027.56%20C%204.36%2027%203.38%2025.98%202.84%2025.25%20C%202.31%2024.52%201.92%2023.74%201.69%2023.18%20C%201.46%2022.62%201.36%2022.08%201.46%2021.91%20Z%20M%2014.6%2028.71%20C%2014.77%2028.65%2014.72%2028.52%2015.64%2028.71%20C%2016.56%2028.9%2019.34%2029.65%2020.13%2029.86%20C%2020.92%2030.08%2020.4%2029.9%2020.36%2029.98%20C%2020.32%2030.06%2019.98%2030.21%2019.9%2030.33%20C%2019.82%2030.44%2019.88%2030.54%2019.9%2030.67%20C%2019.92%2030.81%2020.21%2031.04%2020.02%2031.13%20C%2019.82%2031.23%2019.11%2031.23%2018.75%2031.25%20C%2018.38%2031.27%2018.21%2031.31%2017.83%2031.25%20C%2017.44%2031.19%2016.89%2031.11%2016.44%2030.9%20C%2016%2030.69%2015.48%2030.29%2015.18%2029.98%20C%2014.87%2029.67%2014.7%2029.27%2014.6%2029.06%20C%2014.5%2028.85%2014.43%2028.77%2014.6%2028.71%20Z%20M%204.23%2029.4%20C%204.38%2029.33%204.76%2029.35%205.15%2029.4%20C%205.53%2029.46%205.44%2029.42%206.53%2029.75%20C%207.63%2030.08%2010.53%2031.04%2011.72%2031.36%20C%2012.91%2031.69%2013.08%2031.65%2013.68%2031.71%20C%2014.27%2031.77%2014.95%2031.54%2015.29%2031.71%20C%2015.64%2031.88%2015.5%2032.42%2015.75%2032.75%20C%2016%2033.07%2016.64%2033.49%2016.79%2033.67%20C%2016.94%2033.84%2017.08%2033.65%2016.67%2033.78%20C%2016.27%2033.92%2015.31%2034.36%2014.37%2034.47%20C%2013.43%2034.59%2011.85%2034.53%2011.03%2034.47%20C%2010.2%2034.42%2010.03%2034.36%209.41%2034.13%20C%208.8%2033.9%207.9%2033.42%207.34%2033.09%20C%206.78%2032.76%206.47%2032.52%206.07%2032.17%20C%205.67%2031.82%205.23%2031.4%204.92%2031.02%20C%204.61%2030.63%204.34%2030.13%204.23%2029.86%20C%204.11%2029.6%204.07%2029.48%204.23%2029.4%20Z%20M%2016.44%2031.36%20C%2017.29%2031.34%2020.06%2031.63%2020.82%2031.71%20C%2021.59%2031.79%2021.11%2031.75%2021.05%2031.82%20C%2021%2031.9%2020.55%2031.98%2020.48%2032.17%20C%2020.4%2032.36%2020.57%2032.8%2020.59%2032.98%20C%2020.61%2033.15%2020.79%2033.13%2020.59%2033.21%20C%2020.4%2033.28%2019.84%2033.4%2019.44%2033.44%20C%2019.04%2033.48%2018.58%2033.49%2018.17%2033.44%20C%2017.77%2033.38%2017.33%2033.23%2017.02%2033.09%20C%2016.71%2032.96%2016.54%2032.84%2016.33%2032.63%20C%2016.12%2032.42%2015.73%2032.04%2015.75%2031.82%20C%2015.77%2031.61%2015.6%2031.38%2016.44%2031.36%20Z%20M%2021.4%2033.44%20C%2021.92%2033.42%2021.96%2033.46%2021.98%2033.55%20C%2022%2033.65%2021.57%2033.78%2021.52%2034.01%20C%2021.46%2034.24%2021.9%2034.69%2021.63%2034.94%20C%2021.36%2035.19%2020.38%2035.42%2019.9%2035.51%20C%2019.42%2035.61%2019.08%2035.55%2018.75%2035.51%20C%2018.42%2035.47%2018.25%2035.44%2017.94%2035.28%20C%2017.64%2035.13%2017.04%2034.78%2016.91%2034.59%20C%2016.77%2034.4%2016.81%2034.28%2017.14%2034.13%20C%2017.46%2033.98%2018.15%2033.78%2018.86%2033.67%20C%2019.58%2033.55%2020.88%2033.46%2021.4%2033.44%20Z%20M%2015.87%2034.71%20C%2016.14%2034.67%2016.42%2034.63%2016.56%2034.71%20C%2016.69%2034.78%2016.37%2034.94%2016.67%2035.17%20C%2016.98%2035.4%2018.17%2035.86%2018.4%2036.09%20C%2018.63%2036.32%2018.36%2036.34%2018.06%2036.55%20C%2017.75%2036.76%2017.23%2037.09%2016.56%2037.36%20C%2015.89%2037.62%2014.72%2038.03%2014.02%2038.16%20C%2013.33%2038.3%2013.04%2038.28%2012.41%2038.16%20C%2011.78%2038.05%2010.82%2037.72%2010.22%2037.47%20C%209.62%2037.22%209.22%2036.95%208.84%2036.66%20C%208.45%2036.38%208.11%2035.95%207.92%2035.74%20C%207.72%2035.53%207.7%2035.53%207.68%2035.4%20C%207.67%2035.26%206.59%2035.01%207.8%2034.94%20C%209.01%2034.86%2013.6%2034.97%2014.95%2034.94%20C%2016.29%2034.9%2015.6%2034.74%2015.87%2034.71%20Z%20M%2022.21%2035.17%20C%2022.76%2035.09%2023.15%2035.26%2023.24%2035.4%20C%2023.34%2035.53%2022.8%2035.78%2022.78%2035.97%20C%2022.76%2036.16%2023.3%2036.32%2023.13%2036.55%20C%2022.96%2036.78%2022.23%2037.18%2021.75%2037.36%20C%2021.27%2037.53%2020.69%2037.61%2020.25%2037.59%20C%2019.81%2037.57%2019.34%2037.36%2019.09%2037.24%20C%2018.85%2037.13%2018.79%2037.01%2018.75%2036.89%20C%2018.71%2036.78%2018.67%2036.72%2018.86%2036.55%20C%2019.06%2036.38%2019.34%2036.09%2019.9%2035.86%20C%2020.46%2035.63%2021.65%2035.24%2022.21%2035.17%20Z%20M%2023.47%2036.89%20C%2023.99%2036.78%2024.38%2036.91%2024.51%2037.01%20C%2024.65%2037.11%2024.28%2037.32%2024.28%2037.47%20C%2024.28%2037.62%2024.74%2037.66%2024.51%2037.93%20C%2024.28%2038.2%2023.38%2038.85%2022.9%2039.08%20C%2022.42%2039.32%2021.96%2039.28%2021.63%2039.32%20C%2021.3%2039.35%2021.13%2039.35%2020.94%2039.32%20C%2020.75%2039.28%2020.59%2039.16%2020.48%2039.08%20C%2020.36%2039.01%2020.27%2038.97%2020.25%2038.85%20C%2020.23%2038.74%2020.17%2038.59%2020.36%2038.39%20C%2020.55%2038.2%2020.88%2037.95%2021.4%2037.7%20C%2021.92%2037.45%2022.96%2037.01%2023.47%2036.89%20Z%20M%2017.48%2037.47%20C%2017.83%2037.38%2017.64%2037.36%2018.06%2037.47%20C%2018.48%2037.59%2019.81%2037.91%2020.02%2038.16%20C%2020.23%2038.41%2019.38%2038.78%2019.33%2038.97%20C%2019.27%2039.16%2020.09%2038.99%2019.67%2039.32%20C%2019.25%2039.64%2017.39%2040.62%2016.79%2040.93%20C%2016.19%2041.24%2016.52%2041.12%2016.1%2041.16%20C%2015.68%2041.2%2014.93%2041.31%2014.25%2041.16%20C%2013.58%2041.01%2012.53%2040.49%2012.06%2040.24%20C%2011.6%2039.99%2011.58%2039.83%2011.49%2039.66%20C%2011.39%2039.49%2011.32%2039.35%2011.49%2039.2%20C%2011.66%2039.05%2011.78%2038.93%2012.53%2038.74%20C%2013.27%2038.55%2015.16%2038.26%2015.98%2038.05%20C%2016.81%2037.84%2017.14%2037.57%2017.48%2037.47%20Z%20M%2024.86%2038.16%20C%2025.49%2037.91%2025.76%2038.14%2025.89%2038.28%20C%2026.03%2038.41%2025.66%2038.8%2025.66%2038.97%20C%2025.66%2039.14%2025.97%2039.18%2025.89%2039.32%20C%2025.82%2039.45%2025.38%2039.64%2025.2%2039.78%20C%2025.03%2039.91%2024.9%2040.05%2024.86%2040.12%20C%2024.82%2040.2%2024.76%2040.35%2024.97%2040.24%20C%2025.18%2040.12%2025.86%2039.53%2026.13%2039.43%20C%2026.39%2039.33%2026.38%2039.62%2026.59%2039.66%20C%2026.8%2039.7%2027.3%2039.58%2027.39%2039.66%20C%2027.49%2039.74%2027.18%2039.99%2027.16%2040.12%20C%2027.14%2040.26%2027.51%2040.16%2027.28%2040.47%20C%2027.05%2040.78%2026.22%2041.62%2025.78%2041.97%20C%2025.34%2042.31%2024.99%2042.43%2024.63%2042.54%20C%2024.26%2042.66%2023.82%2042.7%2023.59%2042.66%20C%2023.36%2042.62%2023.28%2042.48%2023.24%2042.31%20C%2023.21%2042.14%2023.21%2041.87%2023.36%2041.62%20C%2023.51%2041.37%2024.05%2040.97%2024.17%2040.81%20C%2024.28%2040.66%2024.15%2040.68%2024.05%2040.7%20C%2023.95%2040.72%2023.88%2040.87%2023.59%2040.93%20C%2023.3%2040.99%2022.61%2041.06%2022.32%2041.04%20C%2022.03%2041.02%2021.96%2040.95%2021.86%2040.81%20C%2021.76%2040.68%2021.71%2040.41%2021.75%2040.24%20C%2021.78%2040.06%2021.57%2040.12%2022.09%2039.78%20C%2022.61%2039.43%2024.22%2038.41%2024.86%2038.16%20Z%20M%2020.25%2039.66%20C%2020.79%2039.55%2021.3%2039.76%2021.52%2040.01%20C%2021.73%2040.26%2021.75%2040.76%2021.52%2041.16%20C%2021.28%2041.56%2020.55%2042.1%2020.13%2042.43%20C%2019.71%2042.75%2019.13%2042.98%2018.98%2043.12%20C%2018.83%2043.25%2018.69%2043.48%2019.21%2043.23%20C%2019.73%2042.98%2021.44%2041.91%2022.09%2041.62%20C%2022.74%2041.33%2022.99%2041.43%2023.13%2041.51%20C%2023.26%2041.58%2022.92%2041.79%2022.9%2042.08%20C%2022.88%2042.37%2023.13%2042.89%2023.01%2043.23%20C%2022.9%2043.58%2022.59%2043.81%2022.21%2044.16%20C%2021.82%2044.5%2020.92%2045.1%2020.71%2045.31%20C%2020.5%2045.52%2020.77%2045.48%2020.94%2045.42%20C%2021.11%2045.37%2021.3%2045.29%2021.75%2044.96%20C%2022.19%2044.64%2023.07%2043.77%2023.59%2043.46%20C%2024.11%2043.16%2024.68%2042.95%2024.86%2043.12%20C%2025.03%2043.29%2024.8%2044.06%2024.63%2044.5%20C%2024.45%2044.94%2024.15%2045.35%2023.82%2045.77%20C%2023.49%2046.19%2023.01%2046.75%2022.67%2047.04%20C%2022.32%2047.33%2022.19%2047.42%2021.75%2047.5%20C%2021.3%2047.58%2020.36%2047.54%2020.02%2047.5%20C%2019.67%2047.46%2019.73%2047.4%2019.67%2047.27%20C%2019.61%2047.13%2019.52%2046.98%2019.67%2046.69%20C%2019.82%2046.4%2020.75%2045.71%2020.59%2045.54%20C%2020.44%2045.37%2019.25%2045.71%2018.75%2045.65%20C%2018.25%2045.6%2017.81%2045.31%2017.6%2045.19%20C%2017.39%2045.08%2017.5%2045.08%2017.48%2044.96%20C%2017.46%2044.85%2017.31%2044.75%2017.48%2044.5%20C%2017.65%2044.25%2018.36%2043.66%2018.52%2043.46%20C%2018.67%2043.27%2018.69%2043.33%2018.4%2043.35%20C%2018.12%2043.37%2017.35%2043.66%2016.79%2043.58%20C%2016.23%2043.5%2015.37%2043.1%2015.06%2042.89%20C%2014.75%2042.68%2014.81%2042.54%2014.95%2042.31%20C%2015.08%2042.08%2015.31%2041.77%2015.87%2041.51%20C%2016.42%2041.24%2017.56%2041.01%2018.29%2040.7%20C%2019.02%2040.39%2019.71%2039.78%2020.25%2039.66%20Z%20M%2027.51%2040.7%20C%2028.05%2040.41%2028.58%2040.72%2028.78%2040.81%20C%2028.97%2040.91%2028.91%2040.85%2028.66%2041.27%20C%2028.41%2041.7%2027.66%2042.89%2027.28%2043.35%20C%2026.89%2043.81%2026.59%2043.89%2026.36%2044.04%20C%2026.13%2044.19%2026.09%2044.23%2025.89%2044.27%20C%2025.7%2044.31%2025.32%2044.46%2025.2%2044.27%20C%2025.09%2044.08%2025.15%2043.41%2025.2%2043.12%20C%2025.26%2042.83%2025.16%2042.95%2025.55%2042.54%20C%2025.93%2042.14%2026.97%2040.99%2027.51%2040.7%20Z%20M%2028.89%2041.62%20C%2029.24%2041.29%2029.06%2041.93%2029.24%2041.97%20C%2029.41%2042%2029.93%2041.58%2029.93%2041.85%20C%2029.93%2042.12%2029.33%2043.25%2029.24%2043.58%20C%2029.14%2043.91%2029.18%2044.04%2029.35%2043.81%20C%2029.53%2043.58%2030.02%2042.37%2030.27%2042.2%20C%2030.52%2042.02%2030.85%2042.31%2030.85%2042.77%20C%2030.85%2043.23%2030.45%2044.46%2030.27%2044.96%20C%2030.1%2045.46%2030.01%2045.56%2029.81%2045.77%20C%2029.62%2045.98%2029.29%2046.17%2029.12%2046.23%20C%2028.95%2046.29%2028.85%2046.25%2028.78%2046.12%20C%2028.7%2045.98%2028.56%2045.79%2028.66%2045.42%20C%2028.76%2045.06%2029.26%2044.21%2029.35%2043.93%20C%2029.45%2043.64%2029.49%2043.45%2029.24%2043.69%20C%2028.99%2043.94%2028.2%2045.12%2027.85%2045.42%20C%2027.51%2045.73%2027.32%2045.56%2027.16%2045.54%20C%2027.01%2045.52%2026.97%2045.48%2026.93%2045.31%20C%2026.89%2045.14%2026.89%2044.73%2026.93%2044.5%20C%2026.97%2044.27%2026.84%2044.41%2027.16%2043.93%20C%2027.49%2043.45%2028.55%2041.95%2028.89%2041.62%20Z%20M%2031.31%2042.89%20C%2031.56%2042.64%2031.79%2043.43%2031.89%2043.69%20C%2031.98%2043.96%2031.98%2044.1%2031.89%2044.5%20C%2031.79%2044.91%2031.5%2045.77%2031.31%2046.12%20C%2031.12%2046.46%2030.89%2046.54%2030.74%2046.58%20C%2030.58%2046.61%2030.45%2046.58%2030.39%2046.35%20C%2030.33%2046.12%2030.24%2045.77%2030.39%2045.19%20C%2030.54%2044.62%2031.06%2043.14%2031.31%2042.89%20Z%20M%2026.59%2044.5%20C%2026.72%2044.71%2026.45%2045.79%2026.24%2046.35%20C%2026.03%2046.9%2025.68%2047.4%2025.32%2047.84%20C%2024.95%2048.29%2024.49%2048.77%2024.05%2049%20C%2023.61%2049.23%2022.96%2049.23%2022.67%2049.23%20C%2022.38%2049.23%2022.38%2049.13%2022.32%2049%20C%2022.26%2048.86%2022.21%2048.75%2022.32%2048.42%20C%2022.44%2048.09%2022.55%2047.61%2023.01%2047.04%20C%2023.47%2046.46%2024.68%2045.29%2025.09%2044.96%20C%2025.49%2044.64%2025.18%2045.15%2025.43%2045.08%20C%2025.68%2045%2026.45%2044.29%2026.59%2044.5%20Z%20M%2028.32%2045.77%20C%2028.45%2045.88%2028.49%2046.36%2028.32%2046.92%20C%2028.14%2047.48%2027.59%2048.61%2027.28%2049.11%20C%2026.97%2049.61%2026.76%2049.73%2026.47%2049.92%20C%2026.18%2050.11%2025.76%2050.23%2025.55%2050.26%20C%2025.34%2050.3%2025.3%2050.21%2025.2%2050.15%20C%2025.11%2050.09%2025.01%2050.03%2024.97%2049.92%20C%2024.93%2049.8%2024.84%2049.84%2024.97%2049.46%20C%2025.11%2049.07%2025.47%2048.15%2025.78%2047.61%20C%2026.09%2047.08%2026.53%2046.46%2026.82%2046.23%20C%2027.11%2046%2027.26%2046.31%2027.51%2046.23%20C%2027.76%2046.15%2028.18%2045.65%2028.32%2045.77%20Z%20M%2029.81%2046.46%20C%2029.93%2046.48%2030.04%2046.69%2030.04%2047.04%20C%2030.04%2047.38%2030.04%2048.06%2029.81%2048.54%20C%2029.58%2049.02%2028.99%2049.65%2028.66%2049.92%20C%2028.33%2050.19%2028.03%2050.19%2027.85%2050.15%20C%2027.68%2050.11%2027.57%2050.05%2027.62%2049.69%20C%2027.68%2049.32%2028.01%2048.4%2028.2%2047.96%20C%2028.39%2047.52%2028.58%2047.21%2028.78%2047.04%20C%2028.97%2046.86%2029.18%2047.02%2029.35%2046.92%20C%2029.53%2046.83%2029.7%2046.44%2029.81%2046.46%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.26%22%2F%3E%3Cpath%20d%3D%22M%202.5%207.74%20C%202.63%207.6%202.52%207.37%202.96%208.08%20C%203.4%208.79%204.44%2010.91%205.15%2012%20C%205.86%2013.09%206.21%2013.52%207.22%2014.65%20C%208.24%2015.78%2010.26%2017.84%2011.26%2018.8%20C%2012.26%2019.76%2012.81%2019.93%2013.22%2020.41%20C%2013.62%2020.89%2013.49%2021.32%2013.68%2021.68%20C%2013.87%2022.05%2014.41%2022.55%2014.37%2022.6%20C%2014.33%2022.66%2014.04%2022.41%2013.45%2022.03%20C%2012.85%2021.64%2011.72%2020.97%2010.8%2020.3%20C%209.87%2019.63%209.01%2019.03%207.92%2017.99%20C%206.82%2016.96%205.01%2015%204.23%2014.07%20C%203.44%2013.15%203.42%2012.88%203.19%2012.46%20C%202.96%2012.04%202.92%2011.71%202.84%2011.54%20C%202.77%2011.37%202.77%2011.4%202.73%2011.42%20C%202.69%2011.44%202.61%2011.69%202.61%2011.65%20C%202.61%2011.62%202.77%2011.39%202.73%2011.19%20C%202.69%2011%202.48%2010.89%202.38%2010.5%20C%202.29%2010.12%202.13%209.35%202.15%208.89%20C%202.17%208.43%202.36%207.87%202.5%207.74%20Z%20M%201.12%2014.54%20C%201.13%2014.17%200.92%2014%201.46%2014.54%20C%202%2015.07%203.38%2016.76%204.34%2017.76%20C%205.3%2018.76%206.11%2019.57%207.22%2020.53%20C%208.34%2021.49%209.93%2022.76%2011.03%2023.53%20C%2012.12%2024.29%2013.35%2024.7%2013.79%2025.14%20C%2014.24%2025.58%2014.06%2026.1%2013.68%2026.18%20C%2013.29%2026.25%2012.22%2025.87%2011.49%2025.6%20C%2010.76%2025.33%209.89%2024.89%209.3%2024.56%20C%208.7%2024.24%208.2%2023.78%207.92%2023.64%20C%207.63%2023.51%207.65%2023.78%207.57%2023.76%20C%207.49%2023.74%207.42%2023.56%207.45%2023.53%20C%207.49%2023.49%207.78%2023.56%207.8%2023.53%20C%207.82%2023.49%207.68%2023.37%207.57%2023.29%20C%207.45%2023.22%207.2%2023.08%207.11%2023.06%20C%207.01%2023.05%206.99%2023.18%206.99%2023.18%20C%206.99%2023.18%207.19%2023.16%207.11%2023.06%20C%207.03%2022.97%206.65%2022.66%206.53%2022.6%20C%206.42%2022.55%206.51%2022.76%206.42%2022.72%20C%206.32%2022.68%206.09%2022.43%205.96%2022.37%20C%205.82%2022.32%205.67%2022.43%205.61%2022.37%20C%205.55%2022.32%205.69%2022.1%205.61%2022.03%20C%205.53%2021.95%205.25%2021.97%205.15%2021.91%20C%205.05%2021.85%205.01%2021.76%205.03%2021.68%20C%205.05%2021.6%205.3%2021.57%205.26%2021.45%20C%205.23%2021.34%205%2021.07%204.8%2020.99%20C%204.61%2020.91%204.27%2020.95%204.11%2020.99%20C%203.96%2021.03%203.9%2021.14%203.88%2021.22%20C%203.86%2021.3%203.88%2021.35%204%2021.45%20C%204.11%2021.55%204.5%2021.7%204.57%2021.8%20C%204.65%2021.89%204.42%2021.93%204.46%2022.03%20C%204.5%2022.12%204.71%2022.35%204.8%2022.37%20C%204.9%2022.39%204.96%2022.1%205.03%2022.14%20C%205.11%2022.18%205.25%2022.51%205.26%2022.6%20C%205.28%2022.7%204.86%2022.39%205.15%2022.72%20C%205.44%2023.05%207.13%2024.7%206.99%2024.56%20C%206.86%2024.43%205.05%2022.72%204.34%2021.91%20C%203.63%2021.11%202.92%2019.99%202.73%2019.72%20C%202.54%2019.45%203.02%2020.28%203.19%2020.3%20C%203.36%2020.32%203.77%2019.97%203.77%2019.84%20C%203.77%2019.7%203.29%2019.61%203.19%2019.49%20C%203.09%2019.38%203.25%2019.18%203.19%2019.15%20C%203.13%2019.11%202.96%2019.3%202.84%2019.26%20C%202.73%2019.22%202.58%2018.93%202.5%2018.92%20C%202.42%2018.9%202.48%2019.26%202.38%2019.15%20C%202.29%2019.03%201.94%2018.45%201.92%2018.22%20C%201.9%2017.99%202.33%2018.01%202.27%2017.76%20C%202.21%2017.51%201.71%2016.84%201.58%2016.73%20C%201.44%2016.61%201.42%2016.88%201.46%2017.07%20C%201.5%2017.26%201.83%2017.94%201.81%2017.88%20C%201.79%2017.82%201.46%2017.28%201.35%2016.73%20C%201.23%2016.17%201.1%2014.9%201.12%2014.54%20Z%20M%2013.33%2019.38%20C%2013.68%2019.55%2014.73%2020.62%2015.52%2021.22%20C%2016.31%2021.82%2017.29%2022.49%2018.06%2022.95%20C%2018.83%2023.41%2019.34%2023.66%2020.13%2023.99%20C%2020.92%2024.31%2021.98%2024.54%2022.78%2024.91%20C%2023.59%2025.27%2024.45%2025.73%2024.97%2026.18%20C%2025.49%2026.62%2025.59%2026.77%2025.89%2027.56%20C%2026.2%2028.35%2026.45%2029.96%2026.82%2030.9%20C%2027.18%2031.84%2027.59%2032.53%2028.08%2033.21%20C%2028.58%2033.88%2029.06%2034.38%2029.81%2034.94%20C%2030.56%2035.49%2031.85%2036.07%2032.58%2036.55%20C%2033.31%2037.03%2033.81%2037.36%2034.19%2037.82%20C%2034.58%2038.28%2034.79%2038.68%2034.88%2039.32%20C%2034.98%2039.95%2034.98%2040.83%2034.77%2041.62%20C%2034.56%2042.41%2034.14%2043.29%2033.62%2044.04%20C%2033.1%2044.79%2031.85%2045.9%2031.66%2046.12%20C%2031.47%2046.33%2032.37%2045.46%2032.46%2045.31%20C%2032.56%2045.15%2032.33%2045.15%2032.23%2045.19%20C%2032.14%2045.23%2031.89%2045.73%2031.89%2045.54%20C%2031.89%2045.35%2032.18%2044.75%2032.23%2044.04%20C%2032.29%2043.33%2032.25%2041.75%2032.23%2041.27%20C%2032.21%2040.79%2032.21%2041.06%2032.12%2041.16%20C%2032.02%2041.26%2031.87%2041.7%2031.66%2041.85%20C%2031.45%2042%2031%2042.1%2030.85%2042.08%20C%2030.7%2042.06%2030.66%2041.99%2030.74%2041.74%20C%2030.81%2041.49%2031.24%2040.81%2031.31%2040.58%20C%2031.39%2040.35%2031.39%2040.24%2031.2%2040.35%20C%2031%2040.47%2030.47%2041.08%2030.16%2041.27%20C%2029.85%2041.47%2029.53%2041.54%2029.35%2041.51%20C%2029.18%2041.47%2029.08%2041.26%2029.12%2041.04%20C%2029.16%2040.83%2029.37%2040.51%2029.58%2040.24%20C%2029.79%2039.97%2030.27%2039.58%2030.39%2039.43%20C%2030.51%2039.28%2030.51%2039.18%2030.27%2039.32%20C%2030.04%2039.45%2029.43%2040.06%2029.01%2040.24%20C%2028.58%2040.41%2027.97%2040.41%2027.74%2040.35%20C%2027.51%2040.29%2027.51%2040.12%2027.62%2039.89%20C%2027.74%2039.66%2028.33%2039.14%2028.43%2038.97%20C%2028.53%2038.8%2028.39%2038.82%2028.2%2038.85%20C%2028.01%2038.89%2027.59%2039.16%2027.28%2039.2%20C%2026.97%2039.24%2026.55%2039.14%2026.36%2039.08%20C%2026.16%2039.03%2026.14%2038.97%2026.13%2038.85%20C%2026.11%2038.74%2026.03%2038.6%2026.24%2038.39%20C%2026.45%2038.18%2027.24%2037.74%2027.39%2037.59%20C%2027.55%2037.43%2027.32%2037.43%2027.16%2037.47%20C%2027.01%2037.51%2026.78%2037.76%2026.47%2037.82%20C%2026.16%2037.87%2025.61%2037.86%2025.32%2037.82%20C%2025.03%2037.78%2024.82%2037.72%2024.74%2037.59%20C%2024.67%2037.45%2024.72%2037.18%2024.86%2037.01%20C%2024.99%2036.84%2025.3%2036.68%2025.55%2036.55%20C%2025.8%2036.41%2026.11%2036.26%2026.36%2036.2%20C%2026.61%2036.15%2026.86%2036.16%2027.05%2036.2%20C%2027.24%2036.24%2027.41%2036.32%2027.51%2036.43%20C%2027.6%2036.55%2027.53%2036.95%2027.62%2036.89%20C%2027.72%2036.84%2028.26%2036.3%2028.08%2036.09%20C%2027.91%2035.88%2026.87%2035.65%2026.59%2035.63%20C%2026.3%2035.61%2026.66%2035.82%2026.36%2035.97%20C%2026.05%2036.13%2025.24%2036.51%2024.74%2036.55%20C%2024.24%2036.59%2023.59%2036.36%2023.36%2036.2%20C%2023.13%2036.05%2023.26%2035.78%2023.36%2035.63%20C%2023.46%2035.47%2023.59%2035.42%2023.94%2035.28%20C%2024.28%2035.15%2025.07%2034.84%2025.43%2034.82%20C%2025.8%2034.8%2025.95%2035.01%2026.13%2035.17%20C%2026.3%2035.32%2026.39%2035.74%2026.47%2035.74%20C%2026.55%2035.74%2026.51%2035.3%2026.59%2035.17%20C%2026.66%2035.03%2027.11%2035.07%2026.93%2034.94%20C%2026.76%2034.8%2025.8%2034.42%2025.55%2034.36%20C%2025.3%2034.3%2025.72%2034.49%2025.43%2034.59%20C%2025.15%2034.69%2024.38%2034.95%2023.82%2034.94%20C%2023.26%2034.92%2022.42%2034.59%2022.09%2034.47%20C%2021.76%2034.36%2021.86%2034.34%2021.86%2034.24%20C%2021.86%2034.15%2021.9%2034.01%2022.09%2033.9%20C%2022.28%2033.78%2022.67%2033.63%2023.01%2033.55%20C%2023.36%2033.48%2023.95%2033.49%2024.17%2033.44%20C%2024.38%2033.38%2024.59%2033.25%2024.28%2033.21%20C%2023.97%2033.17%2022.86%2033.3%2022.32%2033.21%20C%2021.78%2033.11%2021.28%2032.78%2021.05%2032.63%20C%2020.82%2032.48%2020.92%2032.38%2020.94%2032.28%20C%2020.96%2032.19%2020.75%2032.13%2021.17%2032.05%20C%2021.59%2031.98%2023.42%2031.92%2023.47%2031.82%20C%2023.53%2031.73%2021.98%2031.61%2021.52%2031.48%20C%2021.05%2031.34%2020.92%2031.19%2020.71%2031.02%20C%2020.5%2030.84%2020.27%2030.58%2020.25%2030.44%20C%2020.23%2030.31%2020.23%2030.21%2020.59%2030.21%20C%2020.96%2030.21%2022.01%2030.42%2022.44%2030.44%20C%2022.86%2030.46%2023.3%2030.42%2023.13%2030.33%20C%2022.96%2030.23%2021.8%2030%2021.4%2029.86%20C%2021%2029.73%2020.94%2029.69%2020.71%2029.52%20C%2020.48%2029.35%2020.13%2029%2020.02%2028.83%20C%2019.9%2028.65%2019.84%2028.54%2020.02%2028.48%20C%2020.19%2028.42%2020.65%2028.4%2021.05%2028.48%20C%2021.46%2028.56%2022.15%2028.88%2022.44%2028.94%20C%2022.73%2029%2023.09%2029%2022.78%2028.83%20C%2022.48%2028.65%2021.13%2028.25%2020.59%2027.91%20C%2020.06%2027.56%2019.77%2027.04%2019.56%2026.75%20C%2019.34%2026.46%2019.34%2026.31%2019.33%2026.18%20C%2019.31%2026.04%2019.34%2025.98%2019.44%2025.95%20C%2019.54%2025.91%2019.63%2025.85%2019.9%2025.95%20C%2020.17%2026.04%2020.57%2026.21%2021.05%2026.52%20C%2021.53%2026.83%2022.46%2027.6%2022.78%2027.79%20C%2023.11%2027.98%2023.32%2027.98%2023.01%2027.67%20C%2022.71%2027.37%2021.84%2026.5%2020.94%2025.95%20C%2020.04%2025.39%2018.42%2024.77%2017.6%2024.33%20C%2016.77%2023.89%2016.56%2023.78%2015.98%2023.29%20C%2015.41%2022.81%2014.56%2021.97%2014.14%2021.45%20C%2013.72%2020.93%2013.58%2020.53%2013.45%2020.18%20C%2013.31%2019.84%2012.99%2019.2%2013.33%2019.38%20Z%20M%201.58%2021.91%20C%201.71%2021.87%201.08%2021.41%202.27%2022.14%20C%203.46%2022.87%207.15%2025.35%208.72%2026.29%20C%2010.3%2027.23%2010.82%2027.41%2011.72%2027.79%20C%2012.62%2028.17%2013.7%2028.31%2014.14%2028.6%20C%2014.58%2028.88%2014.85%2029.44%2014.37%2029.52%20C%2013.89%2029.6%2012.08%2029.23%2011.26%2029.06%20C%2010.43%2028.88%2010.07%2028.73%209.41%2028.48%20C%208.76%2028.23%207.72%2027.69%207.34%2027.56%20C%206.95%2027.42%207.15%2027.69%207.11%2027.67%20C%207.07%2027.66%207.26%2027.58%207.11%2027.44%20C%206.95%2027.31%206.38%2026.94%206.19%2026.87%20C%205.99%2026.79%205.98%2026.93%205.96%2026.98%20C%205.94%2027.04%206.07%2027.25%206.07%2027.21%20C%206.07%2027.18%206.17%2026.81%205.96%2026.75%20C%205.74%2026.69%204.94%2026.81%204.8%2026.87%20C%204.67%2026.93%205.09%2027%205.15%2027.1%20C%205.21%2027.19%205.09%2027.35%205.15%2027.44%20C%205.21%2027.54%205.49%2027.64%205.49%2027.67%20C%205.49%2027.71%205.15%2027.62%205.15%2027.67%20C%205.15%2027.73%205.07%2027.71%205.49%2028.02%20C%205.92%2028.33%207.68%2029.52%207.68%2029.52%20C%207.68%2029.52%206.07%2028.46%205.49%2028.02%20C%204.92%2027.58%204.4%2027.08%204.23%2026.87%20C%204.05%2026.66%204.61%2026.93%204.46%2026.75%20C%204.3%2026.58%203.75%2026.39%203.31%2025.83%20C%202.86%2025.27%202.04%2023.85%201.81%2023.41%20C%201.58%2022.97%201.94%2023.24%201.92%2023.18%20C%201.9%2023.12%201.77%2023.2%201.69%2023.06%20C%201.61%2022.93%201.48%2022.56%201.46%2022.37%20C%201.44%2022.18%201.44%2021.95%201.58%2021.91%20Z%20M%2014.6%2023.53%20C%2014.83%2023.54%2015%2023.53%2015.75%2023.87%20C%2016.5%2024.22%2018.56%2025.16%2019.09%2025.6%20C%2019.63%2026.04%2018.96%2026.29%2018.98%2026.52%20C%2019%2026.75%2019.46%2026.96%2019.21%2026.98%20C%2018.96%2027%2018.08%2026.85%2017.48%2026.64%20C%2016.89%2026.43%2016.14%2026.12%2015.64%2025.72%20C%2015.14%2025.31%2014.7%2024.54%2014.48%2024.22%20C%2014.27%2023.89%2014.35%2023.87%2014.37%2023.76%20C%2014.39%2023.64%2014.37%2023.51%2014.6%2023.53%20Z%20M%2014.14%2025.37%20C%2014.75%2025.6%2016.6%2026.66%2017.6%2027.1%20C%2018.6%2027.54%2019.79%2027.83%2020.13%2028.02%20C%2020.48%2028.21%2019.79%2028.14%2019.67%2028.25%20C%2019.56%2028.37%2019.46%2028.58%2019.44%2028.71%20C%2019.42%2028.85%2019.77%2029%2019.56%2029.06%20C%2019.34%2029.12%2018.71%2029.13%2018.17%2029.06%20C%2017.64%2028.98%2016.77%2028.75%2016.33%2028.6%20C%2015.89%2028.44%2015.85%2028.42%2015.52%2028.14%20C%2015.2%2027.85%2014.64%2027.27%2014.37%2026.87%20C%2014.1%2026.46%2013.95%2025.96%2013.91%2025.72%20C%2013.87%2025.47%2013.52%2025.14%2014.14%2025.37%20Z%20M%2014.72%2028.71%20C%2014.87%2028.65%2014.64%2028.52%2015.52%2028.71%20C%2016.41%2028.9%2019.23%2029.65%2020.02%2029.86%20C%2020.8%2030.08%2020.27%2029.92%2020.25%2029.98%20C%2020.23%2030.04%2019.98%2030.09%2019.9%2030.21%20C%2019.82%2030.33%2019.77%2030.54%2019.79%2030.67%20C%2019.81%2030.81%2020.04%2030.94%2020.02%2031.02%20C%2020%2031.09%2020.13%2031.11%2019.67%2031.13%20C%2019.21%2031.15%2017.77%2031.17%2017.25%2031.13%20C%2016.73%2031.09%2016.79%2031%2016.56%2030.9%20C%2016.33%2030.81%2016.14%2030.77%2015.87%2030.56%20C%2015.6%2030.34%2015.16%2029.88%2014.95%2029.63%20C%2014.73%2029.38%2014.64%2029.21%2014.6%2029.06%20C%2014.56%2028.9%2014.56%2028.77%2014.72%2028.71%20Z%20M%204.23%2029.4%20C%204.61%2029.38%205.23%2029.4%206.53%2029.75%20C%207.84%2030.09%2010.66%2031.13%2012.06%2031.48%20C%2013.47%2031.82%2014.35%2031.63%2014.95%2031.82%20C%2015.54%2032.02%2015.77%2032.46%2015.64%2032.63%20C%2015.5%2032.8%2014.64%2032.8%2014.14%2032.86%20C%2013.64%2032.92%2013.29%2033%2012.64%2032.98%20C%2011.99%2032.96%2011.07%2032.92%2010.22%2032.75%20C%209.38%2032.57%208.28%2032.21%207.57%2031.94%20C%206.86%2031.67%206.34%2031.23%205.96%2031.13%20C%205.57%2031.04%205.19%2031.15%205.26%2031.36%20C%205.34%2031.57%206.51%2032.52%206.42%2032.4%20C%206.32%2032.28%204.98%2031.02%204.69%2030.67%20C%204.4%2030.33%204.76%2030.46%204.69%2030.33%20C%204.61%2030.19%204.3%2030.02%204.23%2029.86%20C%204.15%2029.71%203.84%2029.42%204.23%2029.4%20Z%20M%208.03%2029.4%20C%208.07%2029.42%208.01%2029.56%208.15%2029.63%20C%208.28%2029.71%208.88%2029.88%208.84%2029.86%20C%208.8%2029.85%208.05%2029.6%207.92%2029.52%20C%207.78%2029.44%207.99%2029.38%208.03%2029.4%20Z%20M%2016.67%2031.36%20C%2017.5%2031.38%2020.11%2031.63%2020.82%2031.71%20C%2021.53%2031.79%2021.02%2031.73%2020.94%2031.82%20C%2020.86%2031.92%2020.46%2032.15%2020.36%2032.28%20C%2020.27%2032.42%2020.31%2032.5%2020.36%2032.63%20C%2020.42%2032.76%2020.69%2033%2020.71%2033.09%20C%2020.73%2033.19%2020.73%2033.15%2020.48%2033.21%20C%2020.23%2033.26%2019.73%2033.44%2019.21%2033.44%20C%2018.69%2033.44%2017.92%2033.44%2017.37%2033.21%20C%2016.81%2032.98%2016.12%2032.32%2015.87%2032.05%20C%2015.62%2031.79%2015.73%2031.71%2015.87%2031.59%20C%2016%2031.48%2015.85%2031.34%2016.67%2031.36%20Z%20M%2020.48%2033.55%20C%2021.17%2033.49%2021.69%2033.48%2021.86%2033.55%20C%2022.03%2033.63%2021.57%2033.84%2021.52%2034.01%20C%2021.46%2034.19%2021.48%2034.46%2021.52%2034.59%20C%2021.55%2034.72%2022.03%2034.67%2021.75%2034.82%20C%2021.46%2034.97%2020.29%2035.42%2019.79%2035.51%20C%2019.29%2035.61%2019.13%2035.47%2018.75%2035.4%20C%2018.36%2035.32%2017.77%2035.17%2017.48%2035.05%20C%2017.19%2034.94%2017.1%2034.84%2017.02%2034.71%20C%2016.94%2034.57%2016.91%2034.38%2017.02%2034.24%20C%2017.14%2034.11%2017.14%2034.01%2017.71%2033.9%20C%2018.29%2033.78%2019.79%2033.61%2020.48%2033.55%20Z%20M%208.26%2034.82%20C%208.8%2034.8%2010.26%2034.78%2011.03%2034.82%20C%2011.8%2034.86%2012.1%2035.05%2012.87%2035.05%20C%2013.64%2035.05%2015.06%2034.84%2015.64%2034.82%20C%2016.21%2034.8%2016.1%2034.82%2016.33%2034.94%20C%2016.56%2035.05%2017.17%2035.34%2017.02%2035.51%20C%2016.87%2035.68%2015.98%2035.82%2015.41%2035.97%20C%2014.83%2036.13%2014.29%2036.34%2013.56%2036.43%20C%2012.83%2036.53%2011.66%2036.57%2011.03%2036.55%20C%2010.39%2036.53%2010.2%2036.45%209.76%2036.32%20C%209.32%2036.18%208.65%2035.8%208.38%2035.74%20C%208.11%2035.68%208.03%2035.8%208.15%2035.97%20C%208.26%2036.15%209.11%2036.82%209.07%2036.78%20C%209.03%2036.74%208.15%2035.99%207.92%2035.74%20C%207.68%2035.49%207.7%2035.42%207.68%2035.28%20C%207.67%2035.15%207.7%2035.01%207.8%2034.94%20C%207.9%2034.86%207.72%2034.84%208.26%2034.82%20Z%20M%2022.32%2035.17%20C%2022.84%2035.09%2023.05%2035.28%2023.13%2035.4%20C%2023.21%2035.51%2022.84%2035.72%2022.78%2035.86%20C%2022.73%2035.99%2022.73%2036.09%2022.78%2036.2%20C%2022.84%2036.32%2023.3%2036.36%2023.13%2036.55%20C%2022.96%2036.74%2022.25%2037.2%2021.75%2037.36%20C%2021.25%2037.51%2020.57%2037.49%2020.13%2037.47%20C%2019.69%2037.45%2019.31%2037.38%2019.09%2037.24%20C%2018.88%2037.11%2018.71%2036.89%2018.86%2036.66%20C%2019.02%2036.43%2019.44%2036.11%2020.02%2035.86%20C%2020.59%2035.61%2021.8%2035.24%2022.32%2035.17%20Z%20M%2023.59%2036.89%20C%2024.15%2036.76%2024.4%2036.93%2024.51%2037.01%20C%2024.63%2037.09%2024.3%2037.2%2024.28%2037.36%20C%2024.26%2037.51%2024.68%2037.62%2024.4%2037.93%20C%2024.11%2038.24%2023.03%2038.97%2022.55%2039.2%20C%2022.07%2039.43%2021.86%2039.33%2021.52%2039.32%20C%2021.17%2039.3%2020.69%2039.2%2020.48%2039.08%20C%2020.27%2038.97%2020.13%2038.84%2020.25%2038.62%20C%2020.36%2038.41%2020.61%2038.11%2021.17%2037.82%20C%2021.73%2037.53%2023.03%2037.03%2023.59%2036.89%20Z%20M%2017.6%2037.47%20C%2018.12%2037.45%2019.02%2037.8%2019.21%2037.93%20C%2019.4%2038.07%2019.4%2037.99%2018.75%2038.28%20C%2018.1%2038.57%2016.1%2039.37%2015.29%2039.66%20C%2014.48%2039.95%2014.37%2039.95%2013.91%2040.01%20C%2013.45%2040.06%2012.83%2039.99%2012.53%2040.01%20C%2012.22%2040.03%2012.06%2040.05%2012.06%2040.12%20C%2012.06%2040.2%2012.62%2040.54%2012.53%2040.47%20C%2012.43%2040.39%2011.62%2039.89%2011.49%2039.66%20C%2011.35%2039.43%2011.39%2039.28%2011.72%2039.08%20C%2012.05%2038.89%2012.72%2038.68%2013.45%2038.51%20C%2014.18%2038.34%2015.41%2038.22%2016.1%2038.05%20C%2016.79%2037.87%2017.08%2037.49%2017.6%2037.47%20Z%20M%2024.74%2038.28%20C%2025.28%2038.11%2025.74%2038.32%2025.89%2038.39%20C%2026.05%2038.47%2025.68%2038.59%2025.66%2038.74%20C%2025.65%2038.89%2026.09%2038.97%2025.78%2039.32%20C%2025.47%2039.66%2024.26%2040.54%2023.82%2040.81%20C%2023.38%2041.08%2023.42%2040.91%2023.13%2040.93%20C%2022.84%2040.95%2022.32%2040.99%2022.09%2040.93%20C%2021.86%2040.87%2021.78%2040.72%2021.75%2040.58%20C%2021.71%2040.45%2021.71%2040.31%2021.86%2040.12%20C%2022.01%2039.93%2022.19%2039.74%2022.67%2039.43%20C%2023.15%2039.12%2024.2%2038.45%2024.74%2038.28%20Z%20M%2026.01%2039.55%20C%2026.55%2039.33%2027.09%2039.49%2027.28%2039.66%20C%2027.47%2039.83%2027.39%2040.22%2027.16%2040.58%20C%2026.93%2040.95%2026.32%2041.52%2025.89%2041.85%20C%2025.47%2042.18%2025.03%2042.43%2024.63%2042.54%20C%2024.22%2042.66%2023.69%2042.68%2023.47%2042.54%20C%2023.26%2042.41%2023.26%2042%2023.36%2041.74%20C%2023.46%2041.47%2023.61%2041.29%2024.05%2040.93%20C%2024.49%2040.56%2025.47%2039.76%2026.01%2039.55%20Z%20M%2020.25%2039.66%20C%2020.73%2039.56%2021.42%2039.91%2021.52%2040.01%20C%2021.61%2040.1%2021.23%2040.01%2020.82%2040.24%20C%2020.42%2040.47%2019.79%2041.02%2019.09%2041.39%20C%2018.4%2041.75%2017.23%2042.24%2016.67%2042.43%20C%2016.12%2042.62%2016%2042.56%2015.75%2042.54%20C%2015.5%2042.52%2015.31%2042.29%2015.18%2042.31%20C%2015.04%2042.33%2014.85%2042.5%2014.95%2042.66%20C%2015.04%2042.81%2015.75%2043.23%2015.75%2043.23%20C%2015.75%2043.23%2015.06%2042.83%2014.95%2042.66%20C%2014.83%2042.48%2014.96%2042.35%2015.06%2042.2%20C%2015.16%2042.04%2014.93%2042%2015.52%2041.74%20C%2016.12%2041.47%2017.85%2040.93%2018.63%2040.58%20C%2019.42%2040.24%2019.77%2039.76%2020.25%2039.66%20Z%20M%2027.51%2040.7%20C%2027.85%2040.45%2027.55%2040.91%2027.74%2040.93%20C%2027.93%2040.95%2028.53%2040.72%2028.66%2040.81%20C%2028.8%2040.91%2028.72%2041.16%2028.55%2041.51%20C%2028.37%2041.85%2028.01%2042.45%2027.62%2042.89%20C%2027.24%2043.33%2026.62%2043.93%2026.24%2044.16%20C%2025.86%2044.39%2025.51%2044.29%2025.32%2044.27%20C%2025.13%2044.25%2025.11%2044.21%2025.09%2044.04%20C%2025.07%2043.87%2025.11%2043.5%2025.2%2043.23%20C%2025.3%2042.96%2025.28%2042.85%2025.66%2042.43%20C%2026.05%2042%2027.16%2040.95%2027.51%2040.7%20Z%20M%2028.78%2041.74%20C%2029.06%2041.47%2028.93%2041.93%2029.12%2041.97%20C%2029.31%2042%2029.97%2041.58%2029.93%2041.97%20C%2029.89%2042.35%2029.22%2043.71%2028.89%2044.27%20C%2028.56%2044.83%2028.26%2045.1%2027.97%2045.31%20C%2027.68%2045.52%2027.34%2045.54%2027.16%2045.54%20C%2026.99%2045.54%2026.97%2045.46%2026.93%2045.31%20C%2026.89%2045.15%2026.86%2044.91%2026.93%2044.62%20C%2027.01%2044.33%2027.09%2044.06%2027.39%2043.58%20C%2027.7%2043.1%2028.49%2042%2028.78%2041.74%20Z%20M%2030.27%2042.31%20C%2030.62%2041.93%2030.79%2042.5%2030.85%2042.77%20C%2030.91%2043.04%2030.75%2043.48%2030.62%2043.93%20C%2030.49%2044.37%2030.27%2045.06%2030.04%2045.42%20C%2029.81%2045.79%2029.45%2046%2029.24%2046.12%20C%2029.03%2046.23%2028.85%2046.29%2028.78%2046.12%20C%2028.7%2045.94%2028.53%2045.71%2028.78%2045.08%20C%2029.03%2044.44%2029.93%2042.7%2030.27%2042.31%20Z%20M%2031.31%2042.89%20C%2031.54%2042.6%2031.68%2043.35%2031.77%2043.58%20C%2031.87%2043.81%2031.93%2043.93%2031.89%2044.27%20C%2031.85%2044.62%2031.73%2045.27%2031.54%2045.65%20C%2031.35%2046.04%2030.93%2046.48%2030.74%2046.58%20C%2030.54%2046.67%2030.45%2046.44%2030.39%2046.23%20C%2030.33%2046.02%2030.24%2045.87%2030.39%2045.31%20C%2030.54%2044.75%2031.08%2043.18%2031.31%2042.89%20Z%20M%2018.29%2043.69%20C%2018.29%2043.69%2017.73%2044.18%2017.6%2044.39%20C%2017.46%2044.6%2017.48%2044.96%2017.48%2044.96%20C%2017.48%2044.96%2017.46%2044.6%2017.6%2044.39%20C%2017.73%2044.18%2018.29%2043.69%2018.29%2043.69%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.28%22%2F%3E%3Cpath%20d%3D%22M%202.38%207.85%20C%202.5%207.56%202.61%207.56%202.96%208.08%20C%203.31%208.6%203.77%209.89%204.46%2010.96%20C%205.15%2012.04%205.94%2013.19%207.11%2014.54%20C%208.28%2015.88%2010.47%2018.05%2011.49%2019.03%20C%2012.51%2020.01%2012.93%2020.13%2013.22%2020.41%20C%2013.51%2020.7%2013.04%2020.41%2013.22%2020.76%20C%2013.39%2021.11%2014.16%2022.26%2014.25%2022.49%20C%2014.35%2022.72%2014.27%2022.45%2013.79%2022.14%20C%2013.31%2021.84%2012.18%2021.2%2011.37%2020.64%20C%2010.57%2020.09%2010.09%2019.84%208.95%2018.8%20C%207.82%2017.76%205.59%2015.63%204.57%2014.42%20C%203.55%2013.21%203.23%2012.31%202.84%2011.54%20C%202.46%2010.77%202.34%2010.42%202.27%209.81%20C%202.19%209.2%202.27%208.14%202.38%207.85%20Z%20M%201.12%2014.54%20C%201.17%2014.38%200.98%2014.06%201.46%2014.54%20C%201.94%2015.02%202.9%2016.3%204%2017.42%20C%205.09%2018.53%206.84%2020.18%208.03%2021.22%20C%209.22%2022.26%2010.22%2023.01%2011.14%2023.64%20C%2012.06%2024.27%2013.14%2024.62%2013.56%2025.02%20C%2013.99%2025.43%2013.77%2025.93%2013.68%2026.06%20C%2013.58%2026.2%2013.24%2025.89%2012.99%2025.83%20C%2012.74%2025.77%2012.66%2025.87%2012.18%2025.72%20C%2011.7%2025.56%2010.78%2025.24%2010.11%2024.91%20C%209.43%2024.58%208.8%2024.2%208.15%2023.76%20C%207.49%2023.31%206.92%2022.91%206.19%2022.26%20C%205.46%2021.6%204.46%2020.64%203.77%2019.84%20C%203.07%2019.03%202.48%2018.15%202.04%2017.42%20C%201.6%2016.69%201.27%2015.94%201.12%2015.46%20C%200.96%2014.98%201.06%2014.69%201.12%2014.54%20Z%20M%2013.33%2019.38%20C%2013.99%2019.74%2016.35%2021.84%2017.48%2022.6%20C%2018.61%2023.37%2019.02%2023.49%2020.13%2023.99%20C%2021.25%2024.49%2023.28%2025.14%2024.17%2025.6%20C%2025.05%2026.06%2025.15%2026.43%2025.43%2026.75%20C%2025.72%2027.08%2025.63%2026.77%2025.89%2027.56%20C%2026.16%2028.35%2026.68%2030.54%2027.05%2031.48%20C%2027.41%2032.42%2027.62%2032.63%2028.08%2033.21%20C%2028.55%2033.78%2028.95%2034.3%2029.81%2034.94%20C%2030.68%2035.57%2032.5%2036.47%2033.27%2037.01%20C%2034.04%2037.55%2034.15%2037.78%2034.42%2038.16%20C%2034.69%2038.55%2034.81%2038.82%2034.88%2039.32%20C%2034.96%2039.81%2034.94%2040.68%2034.88%2041.16%20C%2034.83%2041.64%2034.64%2042.02%2034.54%2042.2%20C%2034.44%2042.37%2034.33%2042.14%2034.31%2042.2%20C%2034.29%2042.25%2034.42%2042.52%2034.42%2042.54%20C%2034.42%2042.56%2034.44%2042.27%2034.31%2042.31%20C%2034.17%2042.35%2033.87%2042.52%2033.62%2042.77%20C%2033.37%2043.02%2032.87%2043.89%2032.81%2043.81%20C%2032.75%2043.73%2033.19%2042.79%2033.27%2042.31%20C%2033.35%2041.83%2033.37%2041.41%2033.27%2040.93%20C%2033.18%2040.45%2032.91%2039.78%2032.69%2039.43%20C%2032.48%2039.08%2032.2%2038.95%2032%2038.85%20C%2031.81%2038.76%2031.58%2038.91%2031.54%2038.85%20C%2031.5%2038.8%2031.75%2038.59%2031.77%2038.51%20C%2031.79%2038.43%2031.93%2038.39%2031.66%2038.39%20C%2031.39%2038.39%2030.41%2038.6%2030.16%2038.51%20C%2029.91%2038.41%2030.33%2037.89%2030.16%2037.82%20C%2029.99%2037.74%2029.31%2038.07%2029.12%2038.05%20C%2028.93%2038.03%2028.97%2037.86%2029.01%2037.7%20C%2029.05%2037.55%2029.37%2037.26%2029.35%2037.13%20C%2029.33%2036.99%2029.14%2036.93%2028.89%2036.89%20C%2028.64%2036.86%2028.05%2036.93%2027.85%2036.89%20C%2027.66%2036.86%2027.68%2036.82%2027.74%2036.66%20C%2027.8%2036.51%2028.35%2036.13%2028.2%2035.97%20C%2028.05%2035.82%2027.09%2035.84%2026.82%2035.74%20C%2026.55%2035.65%2026.57%2035.55%2026.59%2035.4%20C%2026.61%2035.24%2027.05%2034.95%2026.93%2034.82%20C%2026.82%2034.69%2026.13%2034.69%2025.89%2034.59%20C%2025.66%2034.49%2025.51%2034.4%2025.55%2034.24%20C%2025.59%2034.09%2026.13%2033.78%2026.13%2033.67%20C%2026.13%2033.55%2025.8%2033.67%2025.55%2033.55%20C%2025.3%2033.44%2024.63%2033.11%2024.63%2032.98%20C%2024.63%2032.84%2025.51%2033%2025.55%2032.75%20C%2025.59%2032.5%2025.07%2032.19%2024.86%2031.48%20C%2024.65%2030.77%2024.49%2029.15%2024.28%2028.48%20C%2024.07%2027.81%2024.07%2027.94%2023.59%2027.44%20C%2023.11%2026.94%2022.44%2026.1%2021.4%2025.48%20C%2020.36%2024.87%2018.1%2024.02%2017.37%2023.76%20C%2016.64%2023.49%2016.96%2023.78%2017.02%2023.87%20C%2017.08%2023.97%2017.9%2024.45%2017.71%2024.33%20C%2017.52%2024.22%2016.44%2023.64%2015.87%2023.18%20C%2015.29%2022.72%2014.64%2022.03%2014.25%2021.57%20C%2013.87%2021.11%2013.72%2020.78%2013.56%2020.41%20C%2013.41%2020.05%2012.68%2019.01%2013.33%2019.38%20Z%20M%201.58%2021.91%20C%201.75%2021.85%201.85%2021.89%202.61%2022.37%20C%203.38%2022.85%205%2024.04%206.19%2024.79%20C%207.38%2025.54%208.8%2026.35%209.76%2026.87%20C%2010.72%2027.39%2011.24%2027.62%2011.95%2027.91%20C%2012.66%2028.19%2013.62%2028.35%2014.02%2028.6%20C%2014.43%2028.85%2014.37%2029.27%2014.37%2029.4%20C%2014.37%2029.54%2014.72%2029.52%2014.02%2029.4%20C%2013.33%2029.29%2011.16%2028.94%2010.22%2028.71%20C%209.28%2028.48%209.09%2028.35%208.38%2028.02%20C%207.67%2027.69%206.74%2027.25%205.96%2026.75%20C%205.17%2026.25%204.27%2025.54%203.65%2025.02%20C%203.04%2024.51%202.61%2024.02%202.27%2023.64%20C%201.92%2023.26%201.69%2023.01%201.58%2022.72%20C%201.46%2022.43%201.4%2021.97%201.58%2021.91%20Z%20M%2014.48%2023.76%20C%2014.64%2023.7%2014.64%2023.45%2015.41%2023.76%20C%2016.18%2024.06%2018.48%2025.1%2019.09%2025.6%20C%2019.71%2026.1%2019.08%2026.52%2019.09%2026.75%20C%2019.11%2026.98%2019.25%2026.94%2019.21%2026.98%20C%2019.17%2027.02%2019.4%2027.16%2018.86%2026.98%20C%2018.33%2026.81%2016.62%2026.25%2015.98%2025.95%20C%2015.35%2025.64%2015.31%2025.45%2015.06%2025.14%20C%2014.81%2024.83%2014.58%2024.33%2014.48%2024.1%20C%2014.39%2023.87%2014.33%2023.81%2014.48%2023.76%20Z%20M%2014.14%2025.37%20C%2014.68%2025.52%2016.27%2026.54%2017.25%2026.98%20C%2018.23%2027.42%2019.54%2027.83%2020.02%2028.02%20C%2020.5%2028.21%2020.17%2028.12%2020.13%2028.14%20C%2020.09%2028.15%2019.9%2028.08%2019.79%2028.14%20C%2019.67%2028.19%2019.5%2028.37%2019.44%2028.48%20C%2019.38%2028.6%2019.42%2028.73%2019.44%2028.83%20C%2019.46%2028.92%2019.86%2029.04%2019.56%2029.06%20C%2019.25%2029.08%2018.23%2029.08%2017.6%2028.94%20C%2016.96%2028.81%2016.29%2028.6%2015.75%2028.25%20C%2015.21%2027.91%2014.66%2027.23%2014.37%2026.87%20C%2014.08%2026.5%2014.06%2026.31%2014.02%2026.06%20C%2013.99%2025.81%2013.6%2025.22%2014.14%2025.37%20Z%20M%2019.56%2025.95%20C%2019.79%2025.95%2020.32%2026.14%2020.82%2026.41%20C%2021.32%2026.68%2022.15%2027.23%2022.55%2027.56%20C%2022.96%2027.89%2023.09%2028.12%2023.24%2028.37%20C%2023.4%2028.62%2023.94%2029.15%2023.47%2029.06%20C%2023.01%2028.96%2021.09%2028.12%2020.48%2027.79%20C%2019.86%2027.46%2019.96%2027.33%2019.79%2027.1%20C%2019.61%2026.87%2019.48%2026.6%2019.44%2026.41%20C%2019.4%2026.21%2019.33%2025.95%2019.56%2025.95%20Z%20M%2020.02%2028.48%20C%2020.17%2028.42%2020.46%2028.39%2020.94%2028.48%20C%2021.42%2028.58%2022.48%2028.9%2022.9%2029.06%20C%2023.32%2029.21%2023.49%2029.35%2023.47%2029.4%20C%2023.46%2029.46%2022.9%2029.35%2022.78%2029.4%20C%2022.67%2029.46%2022.76%2029.71%2022.78%2029.75%20C%2022.8%2029.79%2022.82%2029.56%2022.9%2029.63%20C%2022.98%2029.71%2023.53%2030.19%2023.24%2030.21%20C%2022.96%2030.23%2021.71%2029.98%2021.17%2029.75%20C%2020.63%2029.52%2020.21%2029.04%2020.02%2028.83%20C%2019.82%2028.62%2019.86%2028.54%2020.02%2028.48%20Z%20M%2014.83%2028.71%20C%2015.77%2028.88%2019.42%2029.71%2020.25%2029.98%20C%2021.07%2030.25%2019.86%2030.19%2019.79%2030.33%20C%2019.71%2030.46%2019.75%2030.67%2019.79%2030.79%20C%2019.82%2030.9%2020.09%2030.96%2020.02%2031.02%20C%2019.94%2031.07%2019.77%2031.11%2019.33%2031.13%20C%2018.88%2031.15%2017.87%2031.19%2017.37%2031.13%20C%2016.87%2031.07%2016.73%2031.04%2016.33%2030.79%20C%2015.93%2030.54%2015.23%2029.94%2014.95%2029.63%20C%2014.66%2029.33%2014.62%2029.1%2014.6%2028.94%20C%2014.58%2028.79%2013.89%2028.54%2014.83%2028.71%20Z%20M%204.34%2029.4%20C%204.69%2029.36%205.15%2029.4%206.42%2029.75%20C%207.68%2030.09%2010.66%2031.15%2011.95%2031.48%20C%2013.24%2031.8%2013.6%2031.61%2014.14%2031.71%20C%2014.68%2031.8%2014.93%2031.92%2015.18%2032.05%20C%2015.43%2032.19%2015.6%2032.42%2015.64%2032.52%20C%2015.68%2032.61%2015.69%2032.57%2015.41%2032.63%20C%2015.12%2032.69%2014.5%2032.82%2013.91%2032.86%20C%2013.31%2032.9%2012.7%2032.96%2011.83%2032.86%20C%2010.97%2032.76%209.76%2032.61%208.72%2032.28%20C%207.68%2031.96%206.34%2031.29%205.61%2030.9%20C%204.88%2030.52%204.55%2030.23%204.34%2029.98%20C%204.13%2029.73%204%2029.44%204.34%2029.4%20Z%20M%2020.82%2030.21%20C%2021.3%2030.25%2022.9%2030.46%2023.24%2030.56%20C%2023.59%2030.65%2022.94%2030.69%2022.9%2030.79%20C%2022.86%2030.88%2022.96%2031.02%2023.01%2031.13%20C%2023.07%2031.25%2023.15%2031.46%2023.24%2031.48%20C%2023.34%2031.5%2023.51%2031.23%2023.59%2031.25%20C%2023.67%2031.27%2023.84%2031.52%2023.71%2031.59%20C%2023.57%2031.67%2023.13%2031.73%2022.78%2031.71%20C%2022.44%2031.69%2022.03%2031.65%2021.63%2031.48%20C%2021.23%2031.31%2020.57%2030.86%2020.36%2030.67%20C%2020.15%2030.48%2020.29%2030.4%2020.36%2030.33%20C%2020.44%2030.25%2020.34%2030.17%2020.82%2030.21%20Z%20M%2016.21%2031.48%20C%2017.02%2031.48%2019.92%2031.65%2020.71%2031.71%20C%2021.5%2031.77%2021%2031.73%2020.94%2031.82%20C%2020.88%2031.92%2020.44%2032.11%2020.36%2032.28%20C%2020.29%2032.46%2020.42%2032.73%2020.48%2032.86%20C%2020.54%2033%2021%2033%2020.71%2033.09%20C%2020.42%2033.19%2019.29%2033.42%2018.75%2033.44%20C%2018.21%2033.46%2017.85%2033.32%2017.48%2033.21%20C%2017.12%2033.09%2016.81%2032.92%2016.56%2032.75%20C%2016.31%2032.57%2016.1%2032.34%2015.98%2032.17%20C%2015.87%2032%2015.83%2031.82%2015.87%2031.71%20C%2015.91%2031.59%2015.41%2031.48%2016.21%2031.48%20Z%20M%2021.28%2032.05%20C%2021.67%2032%2022.96%2032.04%2023.24%2032.05%20C%2023.53%2032.07%2023.03%2032.11%2023.01%2032.17%20C%2022.99%2032.23%2023.17%2032.34%2023.13%2032.4%20C%2023.09%2032.46%2022.8%2032.42%2022.78%2032.52%20C%2022.76%2032.61%2022.99%2032.88%2023.01%2032.98%20C%2023.03%2033.07%2022.86%2033.05%2022.9%2033.09%20C%2022.94%2033.13%2023.32%2033.19%2023.24%2033.21%20C%2023.17%2033.23%2022.74%2033.26%2022.44%2033.21%20C%2022.13%2033.15%2021.65%2033%2021.4%2032.86%20C%2021.15%2032.73%2020.96%2032.53%2020.94%2032.4%20C%2020.92%2032.27%2020.9%2032.11%2021.28%2032.05%20Z%20M%2023.94%2033.44%20C%2024.34%2033.38%2024.51%2033.53%2024.51%2033.55%20C%2024.51%2033.57%2023.97%2033.49%2023.94%2033.55%20C%2023.9%2033.61%2024.24%2033.8%2024.28%2033.9%20C%2024.32%2033.99%2024.13%2034.07%2024.17%2034.13%20C%2024.2%2034.19%2024.47%2034.17%2024.51%2034.24%20C%2024.55%2034.32%2024.3%2034.53%2024.4%2034.59%20C%2024.49%2034.65%2025.15%2034.55%2025.09%2034.59%20C%2025.03%2034.63%2024.4%2034.78%2024.05%2034.82%20C%2023.71%2034.86%2023.36%2034.9%2023.01%2034.82%20C%2022.67%2034.74%2022.13%2034.51%2021.98%2034.36%20C%2021.82%2034.21%2021.76%2034.05%2022.09%2033.9%20C%2022.42%2033.74%2023.53%2033.49%2023.94%2033.44%20Z%20M%2020.94%2033.55%20C%2021.52%2033.51%2021.78%2033.46%2021.86%2033.55%20C%2021.94%2033.65%2021.46%2033.9%2021.4%2034.13%20C%2021.34%2034.36%2021.71%2034.72%2021.52%2034.94%20C%2021.32%2035.15%2020.77%2035.34%2020.25%2035.4%20C%2019.73%2035.45%2018.88%2035.36%2018.4%2035.28%20C%2017.92%2035.2%2017.6%2035.05%2017.37%2034.94%20C%2017.14%2034.82%2017.04%2034.72%2017.02%2034.59%20C%2017%2034.46%2017.02%2034.26%2017.25%2034.13%20C%2017.48%2033.99%2017.79%2033.88%2018.4%2033.78%20C%2019.02%2033.69%2020.36%2033.59%2020.94%2033.55%20Z%20M%208.38%2034.82%20C%208.91%2034.76%2010.24%2034.78%2010.91%2034.82%20C%2011.58%2034.86%2011.62%2035.03%2012.41%2035.05%20C%2013.2%2035.07%2014.96%2034.94%2015.64%2034.94%20C%2016.31%2034.94%2016.23%2034.97%2016.44%2035.05%20C%2016.66%2035.13%2016.94%2035.28%2016.91%2035.4%20C%2016.87%2035.51%2016.87%2035.57%2016.21%2035.74%20C%2015.56%2035.92%2013.91%2036.32%2012.99%2036.43%20C%2012.06%2036.55%2011.3%2036.49%2010.68%2036.43%20C%2010.07%2036.38%209.8%2036.3%209.3%2036.09%20C%208.8%2035.88%207.84%2035.38%207.68%2035.17%20C%207.53%2034.95%207.84%2034.88%208.38%2034.82%20Z%20M%2024.74%2035.05%20C%2024.95%2034.99%2024.97%2035.05%2024.97%2035.05%20C%2024.97%2035.05%2024.8%2034.99%2024.74%2035.05%20C%2024.68%2035.11%2024.51%2035.19%2024.63%2035.4%20C%2024.74%2035.61%2025.22%2036.22%2025.43%2036.32%20C%2025.65%2036.41%2025.76%2036.03%2025.89%2035.97%20C%2026.03%2035.92%2026.34%2035.92%2026.24%2035.97%20C%2026.14%2036.03%2025.7%2036.24%2025.32%2036.32%20C%2024.93%2036.4%2024.28%2036.49%2023.94%2036.43%20C%2023.59%2036.38%2023.28%2036.15%2023.24%2035.97%20C%2023.21%2035.8%2023.46%2035.55%2023.71%2035.4%20C%2023.95%2035.24%2024.53%2035.11%2024.74%2035.05%20Z%20M%2021.98%2035.4%20C%2022.21%2035.36%2022.99%2035.34%2023.13%2035.4%20C%2023.26%2035.45%2022.84%2035.59%2022.78%2035.74%20C%2022.73%2035.9%2022.74%2036.18%2022.78%2036.32%20C%2022.82%2036.45%2023.21%2036.38%2023.01%2036.55%20C%2022.82%2036.72%2022.09%2037.2%2021.63%2037.36%20C%2021.17%2037.51%2020.69%2037.51%2020.25%2037.47%20C%2019.81%2037.43%2019.21%2037.26%2018.98%2037.13%20C%2018.75%2036.99%2018.77%2036.84%2018.86%2036.66%20C%2018.96%2036.49%2019.33%2036.18%2019.56%2036.09%20C%2019.79%2035.99%2020.07%2036.15%2020.25%2036.09%20C%2020.42%2036.03%2020.48%2035.78%2020.59%2035.74%20C%2020.71%2035.7%2020.82%2035.86%2020.94%2035.86%20C%2021.05%2035.86%2021.23%2035.8%2021.28%2035.74%20C%2021.34%2035.68%2021.21%2035.53%2021.28%2035.51%20C%2021.36%2035.49%2021.63%2035.65%2021.75%2035.63%20C%2021.86%2035.61%2021.75%2035.44%2021.98%2035.4%20Z%20M%2026.24%2036.32%20C%2026.39%2036.28%2026.07%2036.45%2026.13%2036.55%20C%2026.18%2036.65%2026.53%2036.82%2026.59%2036.89%20C%2026.64%2036.97%2026.45%2036.93%2026.47%2037.01%20C%2026.49%2037.09%2026.64%2037.32%2026.7%2037.36%20C%2026.76%2037.39%2026.76%2037.22%2026.82%2037.24%20C%2026.87%2037.26%2026.91%2037.49%2027.05%2037.47%20C%2027.18%2037.45%2027.72%2037.09%2027.62%2037.13%20C%2027.53%2037.16%2026.84%2037.59%2026.47%2037.7%20C%2026.11%2037.82%2025.72%2037.86%2025.43%2037.82%20C%2025.15%2037.78%2024.78%2037.64%2024.74%2037.47%20C%2024.7%2037.3%2024.95%2036.97%2025.2%2036.78%20C%2025.45%2036.59%2026.09%2036.36%2026.24%2036.32%20Z%20M%2023.36%2037.01%20C%2023.78%2036.93%2024.26%2037.05%2024.4%2037.13%20C%2024.53%2037.2%2024.17%2037.34%2024.17%2037.47%20C%2024.17%2037.61%2024.59%2037.68%2024.4%2037.93%20C%2024.2%2038.18%2023.47%2038.74%2023.01%2038.97%20C%2022.55%2039.2%2022.07%2039.32%2021.63%2039.32%20C%2021.19%2039.32%2020.57%2039.1%2020.36%2038.97%20C%2020.15%2038.84%2020.29%2038.66%2020.36%2038.51%20C%2020.44%2038.35%2020.63%2038.18%2020.82%2038.05%20C%2021.02%2037.91%2021.36%2037.74%2021.52%2037.7%20C%2021.67%2037.66%2021.69%2037.84%2021.75%2037.82%20C%2021.8%2037.8%2021.59%2037.72%2021.86%2037.59%20C%2022.13%2037.45%2022.94%2037.09%2023.36%2037.01%20Z%20M%2027.51%2037.59%20C%2027.59%2037.55%2026.89%2037.84%2026.82%2038.05%20C%2026.74%2038.26%2026.86%2038.7%2027.05%2038.85%20C%2027.24%2039.01%2027.91%2038.93%2027.97%2038.97%20C%2028.03%2039.01%2027.64%2039.07%2027.39%2039.08%20C%2027.14%2039.1%2026.68%2039.14%2026.47%2039.08%20C%2026.26%2039.03%2026.14%2038.87%2026.13%2038.74%20C%2026.11%2038.6%2026.13%2038.47%2026.36%2038.28%20C%2026.59%2038.09%2027.43%2037.62%2027.51%2037.59%20Z%20M%2018.4%2037.7%20C%2018.44%2037.68%2019.11%2037.87%2019.21%2037.93%20C%2019.31%2037.99%2019.11%2038.09%2018.98%2038.05%20C%2018.85%2038.01%2018.36%2037.72%2018.4%2037.7%20Z%20M%2015.87%2038.05%20C%2015.98%2038.03%2016.1%2038.03%2016.1%2038.05%20C%2016.1%2038.07%2015.81%2038.07%2015.87%2038.16%20C%2015.93%2038.26%2016.33%2038.59%2016.44%2038.62%20C%2016.56%2038.66%2016.52%2038.39%2016.56%2038.39%20C%2016.6%2038.39%2016.58%2038.6%2016.67%2038.62%20C%2016.77%2038.64%2016.98%2038.49%2017.14%2038.51%20C%2017.29%2038.53%2017.94%2038.55%2017.6%2038.74%20C%2017.25%2038.93%2015.81%2039.47%2015.06%2039.66%20C%2014.31%2039.85%2013.56%2039.85%2013.1%2039.89%20C%2012.64%2039.93%2012.49%2039.97%2012.29%2039.89%20C%2012.1%2039.81%2012.06%2039.55%2011.95%2039.43%20C%2011.83%2039.32%2011.68%2039.22%2011.6%2039.2%20C%2011.53%2039.18%2011.47%2039.33%2011.49%2039.32%20C%2011.51%2039.3%2011.16%2039.26%2011.72%2039.08%20C%2012.28%2038.91%2014.16%2038.39%2014.83%2038.28%20C%2015.5%2038.16%2015.6%2038.41%2015.75%2038.39%20C%2015.91%2038.37%2015.81%2038.2%2015.75%2038.16%20C%2015.69%2038.12%2015.39%2038.18%2015.41%2038.16%20C%2015.43%2038.14%2015.75%2038.07%2015.87%2038.05%20Z%20M%2024.74%2038.28%20C%2025.22%2038.03%2024.67%2038.49%2024.86%2038.51%20C%2025.05%2038.53%2025.76%2038.37%2025.89%2038.39%20C%2026.03%2038.41%2025.68%2038.47%2025.66%2038.62%20C%2025.65%2038.78%2026.03%2038.99%2025.78%2039.32%20C%2025.53%2039.64%2024.59%2040.31%2024.17%2040.58%20C%2023.74%2040.85%2023.61%2040.89%2023.24%2040.93%20C%2022.88%2040.97%2022.19%2040.97%2021.98%2040.81%20C%2021.76%2040.66%2021.52%2040.43%2021.98%2040.01%20C%2022.44%2039.58%2024.26%2038.53%2024.74%2038.28%20Z%20M%2028.55%2038.97%20C%2028.64%2038.89%2028.33%2039.1%2028.32%2039.2%20C%2028.3%2039.3%2028.32%2039.39%2028.43%2039.55%20C%2028.55%2039.7%2028.85%2040.05%2029.01%2040.12%20C%2029.16%2040.2%2029.43%2039.97%2029.35%2040.01%20C%2029.28%2040.05%2028.83%2040.31%2028.55%2040.35%20C%2028.26%2040.39%2027.76%2040.35%2027.62%2040.24%20C%2027.49%2040.12%2027.59%2039.87%2027.74%2039.66%20C%2027.89%2039.45%2028.45%2039.05%2028.55%2038.97%20Z%20M%2026.13%2039.55%20C%2026.74%2039.26%2027.01%2039.58%2027.16%2039.78%20C%2027.32%2039.97%2027.32%2040.31%2027.05%2040.7%20C%2026.78%2041.08%2025.99%2041.77%2025.55%2042.08%20C%2025.11%2042.39%2024.68%2042.45%2024.4%2042.54%20C%2024.11%2042.64%2023.99%2042.68%2023.82%2042.66%20C%2023.65%2042.64%2023.42%2042.62%2023.36%2042.43%20C%2023.3%2042.24%2023.01%2041.99%2023.47%2041.51%20C%2023.94%2041.02%2025.51%2039.83%2026.13%2039.55%20Z%20M%2030.16%2039.78%20C%2030.18%2039.76%2029.39%2040.45%2029.35%2040.7%20C%2029.31%2040.95%2029.76%2041.22%2029.93%2041.27%20C%2030.1%2041.33%2030.37%2041.04%2030.39%2041.04%20C%2030.41%2041.04%2030.24%2041.22%2030.04%2041.27%20C%2029.85%2041.33%2029.37%2041.47%2029.24%2041.39%20C%2029.1%2041.31%2029.08%2041.08%2029.24%2040.81%20C%2029.39%2040.54%2030.14%2039.8%2030.16%2039.78%20Z%20M%2020.71%2039.89%20C%2020.73%2039.89%2021.15%2039.95%2021.17%2040.01%20C%2021.19%2040.06%2020.9%2040.22%2020.82%2040.24%20C%2020.75%2040.26%2020.67%2040.16%2020.71%2040.12%20C%2020.75%2040.08%2021.05%2040.05%2021.05%2040.01%20C%2021.05%2039.97%2020.69%2039.89%2020.71%2039.89%20Z%20M%2027.39%2040.81%20C%2027.85%2040.58%2028.35%2040.83%2028.55%2040.93%20C%2028.74%2041.02%2028.72%2041.04%2028.55%2041.39%20C%2028.37%2041.74%2027.89%2042.56%2027.51%2043%20C%2027.12%2043.45%2026.53%2043.83%2026.24%2044.04%20C%2025.95%2044.25%2025.93%2044.23%2025.78%2044.27%20C%2025.63%2044.31%2025.43%2044.31%2025.32%2044.27%20C%2025.2%2044.23%2025.09%2044.25%2025.09%2044.04%20C%2025.09%2043.83%2025.2%2043.29%2025.32%2043%20C%2025.43%2042.72%2025.43%2042.68%2025.78%2042.31%20C%2026.13%2041.95%2026.93%2041.04%2027.39%2040.81%20Z%20M%2030.97%2041.16%20C%2030.99%2041.12%2030.87%2041.74%2030.97%2041.85%20C%2031.06%2041.97%2031.39%2041.91%2031.54%2041.85%20C%2031.7%2041.79%2031.95%2041.47%2031.89%2041.51%20C%2031.83%2041.54%2031.37%2041.99%2031.2%2042.08%20C%2031.02%2042.18%2030.89%2042.24%2030.85%2042.08%20C%2030.81%2041.93%2030.95%2041.2%2030.97%2041.16%20Z%20M%2028.89%2041.74%20C%2029.22%2041.47%2029.1%2042.12%2029.24%2042.2%20C%2029.37%2042.27%2029.6%2042.24%2029.7%2042.2%20C%2029.79%2042.16%2029.79%2041.95%2029.81%2041.97%20C%2029.83%2041.99%2029.95%2041.97%2029.81%2042.31%20C%2029.68%2042.66%2029.31%2043.56%2029.01%2044.04%20C%2028.7%2044.52%2028.26%2044.94%2027.97%2045.19%20C%2027.68%2045.44%2027.45%2045.54%2027.28%2045.54%20C%2027.11%2045.54%2026.99%2045.33%2026.93%2045.19%20C%2026.87%2045.06%2026.87%2044.96%2026.93%2044.73%20C%2026.99%2044.5%2026.95%2044.31%2027.28%2043.81%20C%2027.6%2043.31%2028.56%2042%2028.89%2041.74%20Z%20M%2030.27%2042.31%20C%2030.6%2041.91%2030.68%2042.52%2030.74%2042.77%20C%2030.79%2043.02%2030.75%2043.35%2030.62%2043.81%20C%2030.49%2044.27%2030.16%2045.15%2029.93%2045.54%20C%2029.7%2045.92%2029.43%2046.04%2029.24%2046.12%20C%2029.05%2046.19%2028.85%2046.15%2028.78%2046%20C%2028.7%2045.85%2028.53%2045.81%2028.78%2045.19%20C%2029.03%2044.58%2029.95%2042.72%2030.27%2042.31%20Z%20M%2031.54%2045.42%20C%2031.56%2045.42%2031.14%2046.31%2030.97%2046.46%20C%2030.79%2046.61%2030.52%2046.35%2030.51%2046.35%20C%2030.49%2046.35%2030.68%2046.61%2030.85%2046.46%20C%2031.02%2046.31%2031.52%2045.42%2031.54%2045.42%20Z%22%20fill%3D%22%23f08cae%22%20fill-opacity%3D%220.36%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%, auto 100%;",
				"  background-repeat: no-repeat, no-repeat;",
				"  background-position: left center, right center; }",
				".easy-packcard-rm .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.04em;",
				"  color: #f08cae; text-shadow: 0 0 8px rgba(240,140,174,0.32); }",
				".easy-packcard-rm .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(143,127,212,0.6); }",
				".easy-packcard-rm.is-active { border-color: rgba(240,140,174,0.85);",
				"  box-shadow: 0 0 0 1px rgba(240,140,174,0.3), 0 0 16px rgba(240,140,174,0.18); }",
				".easy-packcard-rm .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(240,140,174,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(13,10,22,0.55), rgba(9,7,15,0.75)); }",

				// ── 真红 · ZHENHONG ──
				// Generated by forge 1.12.0 from spec.identity.motif (fang) — do not
				// hand-edit; re-forge instead.
				".easy-packcard-zh { padding: 0; }",
				".easy-packcard-zh::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2228%22%20height%3D%2258%22%20viewBox%3D%220%200%2028%2058%22%3E%3Cpath%20d%3D%22M%200%206%20L%2022%2012%20L%200%2020%20Z%20M%200%2023%20L%2018%2030%20L%200%2037%20Z%20M%200%2040%20L%2024%2047%20L%200%2054%20Z%22%20fill%3D%22%23e02040%22%20fill-opacity%3D%220.58%22%2F%3E%3C%2Fsvg%3E\"), url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2228%22%20height%3D%2258%22%20viewBox%3D%220%200%2028%2058%22%3E%3Cpath%20d%3D%22M%2028%206%20L%206%2012%20L%2028%2020%20Z%20M%2028%2023%20L%2010%2030%20L%2028%2037%20Z%20M%2028%2040%20L%204%2047%20L%2028%2054%20Z%22%20fill%3D%22%23e02040%22%20fill-opacity%3D%220.58%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%, auto 100%;",
				"  background-repeat: no-repeat, no-repeat;",
				"  background-position: left center, right center; }",
				".easy-packcard-zh .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.04em;",
				"  color: #e02040; text-shadow: 0 0 8px rgba(224,32,64,0.32); }",
				".easy-packcard-zh .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(99,60,190,0.6); }",
				".easy-packcard-zh.is-active { border-color: rgba(224,32,64,0.85);",
				"  box-shadow: 0 0 0 1px rgba(224,32,64,0.3), 0 0 16px rgba(224,32,64,0.18); }",
				".easy-packcard-zh .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(224,32,64,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(14,10,21,0.55), rgba(10,7,15,0.75)); }",

				// ── 挽昼 · WANZHOU ──
				// Generated by forge 1.16.7 from spec.identity.motif (tristar) — do not hand-edit; re-forge instead.
				".easy-packcard-wz { padding: 0; }",
				".easy-packcard-wz::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Ccircle%20cx%3D%2220%22%20cy%3D%2214%22%20r%3D%225%22%20fill%3D%22%23ecc46a%22%20fill-opacity%3D%220.42%22%2F%3E%3Ccircle%20cx%3D%2231%22%20cy%3D%2230%22%20r%3D%223.4%22%20fill%3D%22%23ecc46a%22%20fill-opacity%3D%220.42%22%2F%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2238%22%20r%3D%222.6%22%20fill%3D%22%23ecc46a%22%20fill-opacity%3D%220.36%22%2F%3E%3Cline%20x1%3D%2220%22%20y1%3D%223%22%20x2%3D%2220%22%20y2%3D%226%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.9%22%2F%3E%3Cline%20x1%3D%2220%22%20y1%3D%2222%22%20x2%3D%2220%22%20y2%3D%2225%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.9%22%2F%3E%3Cline%20x1%3D%226%22%20y1%3D%2214%22%20x2%3D%229%22%20y2%3D%2214%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.9%22%2F%3E%3Cline%20x1%3D%2228%22%20y1%3D%2214%22%20x2%3D%2231%22%20y2%3D%2214%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.9%22%2F%3E%3Cline%20x1%3D%2231%22%20y1%3D%2223%22%20x2%3D%2231%22%20y2%3D%2225%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.8%22%2F%3E%3Cline%20x1%3D%2231%22%20y1%3D%2235%22%20x2%3D%2231%22%20y2%3D%2237%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.8%22%2F%3E%3Cline%20x1%3D%2216%22%20y1%3D%2232%22%20x2%3D%2216%22%20y2%3D%2234%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.8%22%2F%3E%3Cline%20x1%3D%2216%22%20y1%3D%2242%22%20x2%3D%2216%22%20y2%3D%2244%22%20stroke%3D%22%23ecc46a%22%20stroke-opacity%3D%220.42%22%20stroke-width%3D%220.8%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-wz .easy-packcard-name { font-family: Georgia, serif;",
				"  letter-spacing: 0.04em;",
				"  color: #ecc46a; text-shadow: 0 0 8px rgba(236,196,106,0.32); }",
				".easy-packcard-wz .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(111,184,202,0.6); }",
				".easy-packcard-wz.is-active { border-color: rgba(236,196,106,0.85);",
				"  box-shadow: 0 0 0 1px rgba(236,196,106,0.3), 0 0 16px rgba(236,196,106,0.18); }",
				".easy-packcard-wz .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(236,196,106,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(11,20,36,0.55), rgba(8,14,25,0.75)); }",
				// ── 曳尔沐 · YERMU ──
				// Generated by forge 1.31.1 from spec.identity.motif (signal) — do not hand-edit; re-forge instead.
				".easy-packcard-ym { padding: 0; }",
				".easy-packcard-ym::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Crect%20x%3D%2210%22%20y%3D%2236%22%20width%3D%224%22%20height%3D%2210%22%20rx%3D%221.4%22%20fill%3D%22%2379d8ff%22%20fill-opacity%3D%220.55%22%2F%3E%3Crect%20x%3D%2217%22%20y%3D%2230%22%20width%3D%224%22%20height%3D%2216%22%20rx%3D%221.4%22%20fill%3D%22%2379d8ff%22%20fill-opacity%3D%220.70%22%2F%3E%3Crect%20x%3D%2224%22%20y%3D%2224%22%20width%3D%224%22%20height%3D%2222%22%20rx%3D%221.4%22%20fill%3D%22%2379d8ff%22%20fill-opacity%3D%220.86%22%2F%3E%3Crect%20x%3D%2231%22%20y%3D%2216%22%20width%3D%224%22%20height%3D%2230%22%20rx%3D%221.4%22%20fill%3D%22%23b5eaff%22%20fill-opacity%3D%220.95%22%2F%3E%3Cpath%20d%3D%22M7%2046%20L37%2046%22%20fill%3D%22none%22%20stroke%3D%22%2379d8ff%22%20stroke-opacity%3D%220.35%22%20stroke-width%3D%221%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-ym .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.06em;",
				"  color: #79d8ff; text-shadow: 0 0 2px #0a1424, 0 0 2px #0a1424, 0 0 4px #0a1424, 0 0 8px rgba(121,216,255,0.32); }",
				".easy-packcard-ym .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(180,155,255,0.6); }",
				".easy-packcard-ym.is-active { border-color: rgba(121,216,255,0.85);",
				"  box-shadow: 0 0 0 1px rgba(121,216,255,0.3), 0 0 16px rgba(121,216,255,0.18); }",
				".easy-packcard-ym .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(121,216,255,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(10,20,36,0.55), rgba(7,14,25,0.75)); }",

				// ── 明音 · MINGYIN ──
				// Generated by forge 1.19.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-my { padding: 0; }",
				".easy-packcard-my::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Ccircle%20cx%3D%2217%22%20cy%3D%2242%22%20r%3D%225.5%22%20fill%3D%22%23ffe29d%22%20fill-opacity%3D%220.45%22%20stroke%3D%22%23ffcf5c%22%20stroke-opacity%3D%220.6%22%20stroke-width%3D%221.2%22%2F%3E%3Cpath%20d%3D%22M22.5%2042%20L22.5%2012%20M22.5%2012%20Q33%2014%2033%2024%22%20fill%3D%22none%22%20stroke%3D%22%23ffcf5c%22%20stroke-opacity%3D%220.6%22%20stroke-width%3D%221.4%22%20stroke-linecap%3D%22round%22%2F%3E%3Ccircle%20cx%3D%2234%22%20cy%3D%2234%22%20r%3D%224%22%20fill%3D%22%23ffcf5c%22%20fill-opacity%3D%220.25%22%20stroke%3D%22%23ffcf5c%22%20stroke-opacity%3D%220.45%22%20stroke-width%3D%221%22%2F%3E%3Cpath%20d%3D%22M38%2034%20L38%2018%20M38%2018%20L22.5%2012%22%20fill%3D%22none%22%20stroke%3D%22%23ffcf5c%22%20stroke-opacity%3D%220.35%22%20stroke-width%3D%221%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-my .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.06em;",
				"  color: #ffcf5c; text-shadow: 0 0 2px #1a1220, 0 0 2px #1a1220, 0 0 4px #1a1220, 0 0 8px rgba(255,207,92,0.32); }",
				".easy-packcard-my .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(255,143,179,0.6); }",
				".easy-packcard-my.is-active { border-color: rgba(255,207,92,0.85);",
				"  box-shadow: 0 0 0 1px rgba(255,207,92,0.3), 0 0 16px rgba(255,207,92,0.18); }",
				".easy-packcard-my .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(255,207,92,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(26,18,32,0.55), rgba(18,13,22,0.75)); }",

				// ── 残虹 · CANHONG ──
				// Generated by forge 1.19.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-ch { padding: 0; }",
				".easy-packcard-ch::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M40%207%20Q32%2026%2012%2047%20Q28%2033%2037%2016%20Z%22%20fill%3D%22%23ff5d73%22%20fill-opacity%3D%220.26%22%20stroke%3D%22%23ff5d73%22%20stroke-opacity%3D%220.6%22%20stroke-width%3D%221.1%22%2F%3E%3Cpath%20d%3D%22M34%2015%20L40%2021%20M36%2025%20Q32%2030%2024%2036%22%20fill%3D%22none%22%20stroke%3D%22%23ffa6b2%22%20stroke-opacity%3D%220.55%22%20stroke-width%3D%221.1%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M12%2047%20L8%2054%20M12%2047%20L19%2050%22%20fill%3D%22none%22%20stroke%3D%22%23ff5d73%22%20stroke-opacity%3D%220.5%22%20stroke-width%3D%221%22%20stroke-linecap%3D%22round%22%2F%3E%3Ccircle%20cx%3D%2240%22%20cy%3D%227%22%20r%3D%221.2%22%20fill%3D%22%23ffa6b2%22%20fill-opacity%3D%220.9%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-ch .easy-packcard-name { font-family: Georgia, serif;",
				"  letter-spacing: 0.06em;",
				"  color: #ff5d73; text-shadow: 0 0 2px #160a12, 0 0 2px #160a12, 0 0 4px #160a12, 0 0 8px rgba(255,93,115,0.32); }",
				".easy-packcard-ch .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(143,199,255,0.6); }",
				".easy-packcard-ch.is-active { border-color: rgba(255,93,115,0.85);",
				"  box-shadow: 0 0 0 1px rgba(255,93,115,0.3), 0 0 16px rgba(255,93,115,0.18); }",
				".easy-packcard-ch .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(255,93,115,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(22,10,18,0.55), rgba(15,7,13,0.75)); }",

				// ── 青丘 · QINGQIU ──
				// Generated by forge 1.19.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-qq { padding: 0; }",
				".easy-packcard-qq::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M9%2025%20L11%2010%20L20%2018%20Q22%2017%2024%2018%20L33%2010%20L35%2025%20Q35%2038%2022%2046%20Q9%2038%209%2025%20Z%22%20fill%3D%22%23ff8a3d%22%20fill-opacity%3D%220.20%22%20stroke%3D%22%23ff8a3d%22%20stroke-opacity%3D%220.58%22%20stroke-width%3D%221.2%22%2F%3E%3Ccircle%20cx%3D%2216.5%22%20cy%3D%2227%22%20r%3D%221.8%22%20fill%3D%22%23ffb98b%22%20fill-opacity%3D%220.85%22%2F%3E%3Ccircle%20cx%3D%2227.5%22%20cy%3D%2227%22%20r%3D%221.8%22%20fill%3D%22%23ffb98b%22%20fill-opacity%3D%220.85%22%2F%3E%3Cpath%20d%3D%22M20%2034%20Q22%2036%2024%2034%20M8%2016%20Q3%2022%207%2030%22%20fill%3D%22none%22%20stroke%3D%22%23ff8a3d%22%20stroke-opacity%3D%220.38%22%20stroke-width%3D%220.9%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-qq .easy-packcard-name { font-family: KaiTi, 'STKaiti', 'Kaiti SC', serif;",
				"  letter-spacing: 0.06em;",
				"  color: #ff8a3d; text-shadow: 0 0 2px #17100d, 0 0 2px #17100d, 0 0 4px #17100d, 0 0 8px rgba(255,138,61,0.32); }",
				".easy-packcard-qq .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(127,212,166,0.6); }",
				".easy-packcard-qq.is-active { border-color: rgba(255,138,61,0.85);",
				"  box-shadow: 0 0 0 1px rgba(255,138,61,0.3), 0 0 16px rgba(255,138,61,0.18); }",
				".easy-packcard-qq .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(255,138,61,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(23,16,13,0.55), rgba(16,11,9,0.75)); }",

				// ── 卡提希娅 · CARTETHYIA ──
				// Generated by forge 1.19.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-ct { padding: 0; }",
				".easy-packcard-ct::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M13%2046%20Q4%2030%2014%2016%20Q22%206%2032%2010%22%20fill%3D%22none%22%20stroke%3D%22%238fd7a8%22%20stroke-opacity%3D%220.5%22%20stroke-width%3D%221.2%22%20stroke-linecap%3D%22round%22%2F%3E%3Cellipse%20cx%3D%2214%22%20cy%3D%2242%22%20rx%3D%225%22%20ry%3D%222.2%22%20transform%3D%22rotate(-50%2014%2042)%22%20fill%3D%22%23c1e9cf%22%20fill-opacity%3D%220.28%22%20stroke%3D%22%238fd7a8%22%20stroke-opacity%3D%220.45%22%20stroke-width%3D%220.8%22%2F%3E%3Cellipse%20cx%3D%2212%22%20cy%3D%2233%22%20rx%3D%225%22%20ry%3D%222.2%22%20transform%3D%22rotate(-15%2012%2033)%22%20fill%3D%22%23c1e9cf%22%20fill-opacity%3D%220.28%22%20stroke%3D%22%238fd7a8%22%20stroke-opacity%3D%220.45%22%20stroke-width%3D%220.8%22%2F%3E%3Cellipse%20cx%3D%2217%22%20cy%3D%2225%22%20rx%3D%225%22%20ry%3D%222.2%22%20transform%3D%22rotate(20%2017%2025)%22%20fill%3D%22%23c1e9cf%22%20fill-opacity%3D%220.28%22%20stroke%3D%22%238fd7a8%22%20stroke-opacity%3D%220.45%22%20stroke-width%3D%220.8%22%2F%3E%3Cellipse%20cx%3D%2225%22%20cy%3D%2219%22%20rx%3D%225%22%20ry%3D%222.2%22%20transform%3D%22rotate(55%2025%2019)%22%20fill%3D%22%23c1e9cf%22%20fill-opacity%3D%220.28%22%20stroke%3D%22%238fd7a8%22%20stroke-opacity%3D%220.45%22%20stroke-width%3D%220.8%22%2F%3E%3Ccircle%20cx%3D%2227%22%20cy%3D%2238%22%20r%3D%222%22%20fill%3D%22%23c1e9cf%22%20fill-opacity%3D%220.6%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-ct .easy-packcard-name { font-family: Georgia, serif;",
				"  letter-spacing: 0.06em;",
				"  color: #8fd7a8; text-shadow: 0 0 2px #101a19, 0 0 2px #101a19, 0 0 4px #101a19, 0 0 8px rgba(143,215,168,0.32); }",
				".easy-packcard-ct .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(143,184,255,0.6); }",
				".easy-packcard-ct.is-active { border-color: rgba(143,215,168,0.85);",
				"  box-shadow: 0 0 0 1px rgba(143,215,168,0.3), 0 0 16px rgba(143,215,168,0.18); }",
				".easy-packcard-ct .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(143,215,168,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(16,26,25,0.55), rgba(11,18,18,0.75)); }",

				// ── 爱弥斯 · AEMEATH ──
				// Generated by forge 1.19.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-am { padding: 0; }",
				".easy-packcard-am::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M22%208%20L25.5%2024%20L40%2028%20L25.5%2032%20L22%2048%20L18.5%2032%20L4%2028%20L18.5%2024%20Z%22%20fill%3D%22%23ff9ec7%22%20fill-opacity%3D%220.24%22%20stroke%3D%22%23ff9ec7%22%20stroke-opacity%3D%220.55%22%20stroke-width%3D%221.1%22%2F%3E%3Ccircle%20cx%3D%2222%22%20cy%3D%2228%22%20r%3D%222.6%22%20fill%3D%22%23ffcfe3%22%20fill-opacity%3D%220.8%22%2F%3E%3Ccircle%20cx%3D%2237%22%20cy%3D%2212%22%20r%3D%221.3%22%20fill%3D%22%23ffcfe3%22%20fill-opacity%3D%220.6%22%2F%3E%3Ccircle%20cx%3D%228%22%20cy%3D%2244%22%20r%3D%221.1%22%20fill%3D%22%23ff9ec7%22%20fill-opacity%3D%220.5%22%2F%3E%3Ccircle%20cx%3D%2236%22%20cy%3D%2246%22%20r%3D%221%22%20fill%3D%22%23ff9ec7%22%20fill-opacity%3D%220.45%22%2F%3E%3Cpath%20d%3D%22M22%204%20L22%2054%22%20fill%3D%22none%22%20stroke%3D%22%23ff9ec7%22%20stroke-opacity%3D%220.2%22%20stroke-width%3D%220.8%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-am .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.06em;",
				"  color: #ff9ec7; text-shadow: 0 0 2px #170f1c, 0 0 2px #170f1c, 0 0 4px #170f1c, 0 0 8px rgba(255,158,199,0.32); }",
				".easy-packcard-am .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(159,196,255,0.6); }",
				".easy-packcard-am.is-active { border-color: rgba(255,158,199,0.85);",
				"  box-shadow: 0 0 0 1px rgba(255,158,199,0.3), 0 0 16px rgba(255,158,199,0.18); }",
				".easy-packcard-am .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(255,158,199,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(23,15,28,0.55), rgba(16,11,20,0.75)); }",

				// ── 隧铠 · SUIKAI ──
				// Generated by forge 1.20.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-sk { padding: 0; }",
				".easy-packcard-sk::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M22%207%20L39%2015%20L36%2040%20L22%2053%20L8%2040%20L5%2015%20Z%22%20fill%3D%22%237b8cff%22%20fill-opacity%3D%220.18%22%20stroke%3D%22%237b8cff%22%20stroke-opacity%3D%220.58%22%20stroke-width%3D%221.2%22%2F%3E%3Cpath%20d%3D%22M22%2015%20L32%2020%20L30%2037%20L22%2045%20L14%2037%20L12%2020%20Z%22%20fill%3D%22none%22%20stroke%3D%22%23b6c0ff%22%20stroke-opacity%3D%220.4%22%20stroke-width%3D%221%22%2F%3E%3Ccircle%20cx%3D%2222%22%20cy%3D%2230%22%20r%3D%223.2%22%20fill%3D%22%23b6c0ff%22%20fill-opacity%3D%220.75%22%2F%3E%3Cpath%20d%3D%22M22%207%20L22%2015%20M22%2045%20L22%2053%20M6%2030%20L12%2030%20M32%2030%20L38%2030%22%20fill%3D%22none%22%20stroke%3D%22%237b8cff%22%20stroke-opacity%3D%220.35%22%20stroke-width%3D%220.9%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-sk .easy-packcard-name { font-family: var(--easy-mono);",
				"  letter-spacing: 0.06em;",
				"  color: #7b8cff; text-shadow: 0 0 2px #0d0b17, 0 0 2px #0d0b17, 0 0 4px #0d0b17, 0 0 8px rgba(123,140,255,0.32); }",
				".easy-packcard-sk .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(127,216,255,0.6); }",
				".easy-packcard-sk.is-active { border-color: rgba(123,140,255,0.85);",
				"  box-shadow: 0 0 0 1px rgba(123,140,255,0.3), 0 0 16px rgba(123,140,255,0.18); }",
				".easy-packcard-sk .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(123,140,255,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(13,11,23,0.55), rgba(9,8,16,0.75)); }",

				// ── 韩立 · HANLI ──
				// Generated by forge 1.20.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-hl { padding: 0; }",
				".easy-packcard-hl::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M22%207%20Q26%208%2026%2012%20L26%2015%20L18%2015%20L18%2012%20Q18%208%2022%207%20Z%22%20fill%3D%22%23a9e8c2%22%20fill-opacity%3D%220.4%22%20stroke%3D%22%236fd89a%22%20stroke-opacity%3D%220.5%22%20stroke-width%3D%221%22%2F%3E%3Ccircle%20cx%3D%2222%22%20cy%3D%2224%22%20r%3D%228%22%20fill%3D%22%236fd89a%22%20fill-opacity%3D%220.18%22%20stroke%3D%22%236fd89a%22%20stroke-opacity%3D%220.55%22%20stroke-width%3D%221.2%22%2F%3E%3Ccircle%20cx%3D%2222%22%20cy%3D%2243%22%20r%3D%2212%22%20fill%3D%22%236fd89a%22%20fill-opacity%3D%220.22%22%20stroke%3D%22%236fd89a%22%20stroke-opacity%3D%220.6%22%20stroke-width%3D%221.3%22%2F%3E%3Cpath%20d%3D%22M17%2021%20Q22%2017%2027%2021%20M14%2040%20Q22%2034%2030%2040%22%20fill%3D%22none%22%20stroke%3D%22%23a9e8c2%22%20stroke-opacity%3D%220.4%22%20stroke-width%3D%220.9%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-hl .easy-packcard-name { font-family: Georgia, serif;",
				"  letter-spacing: 0.06em;",
				"  color: #6fd89a; text-shadow: 0 0 2px #08130f, 0 0 2px #08130f, 0 0 4px #08130f, 0 0 8px rgba(111,216,154,0.32); }",
				".easy-packcard-hl .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(143,208,255,0.6); }",
				".easy-packcard-hl.is-active { border-color: rgba(111,216,154,0.85);",
				"  box-shadow: 0 0 0 1px rgba(111,216,154,0.3), 0 0 16px rgba(111,216,154,0.18); }",
				".easy-packcard-hl .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(111,216,154,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(8,19,15,0.55), rgba(6,13,11,0.75)); }",

				// ── 南宫婉 · NANGONG ──
				// Generated by forge 1.20.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-ng { padding: 0; }",
				".easy-packcard-ng::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M22%2012%20Q30%2025%2022%2040%20Q14%2025%2022%2012%20Z%22%20fill%3D%22%23c7e3ff%22%20fill-opacity%3D%220.30%22%20stroke%3D%22%23a9d4ff%22%20stroke-opacity%3D%220.55%22%20stroke-width%3D%221.1%22%2F%3E%3Cpath%20d%3D%22M8%2021%20Q17%2025%2021%2038%20Q12%2036%206%2028%20Z%22%20fill%3D%22%23a9d4ff%22%20fill-opacity%3D%220.20%22%20stroke%3D%22%23a9d4ff%22%20stroke-opacity%3D%220.40%22%20stroke-width%3D%221%22%2F%3E%3Cpath%20d%3D%22M36%2021%20Q27%2025%2023%2038%20Q32%2036%2038%2028%20Z%22%20fill%3D%22%23a9d4ff%22%20fill-opacity%3D%220.20%22%20stroke%3D%22%23a9d4ff%22%20stroke-opacity%3D%220.40%22%20stroke-width%3D%221%22%2F%3E%3Cpath%20d%3D%22M22%2041%20L22%2054%20M12%2050%20Q22%2045%2032%2050%22%20fill%3D%22none%22%20stroke%3D%22%23a9d4ff%22%20stroke-opacity%3D%220.32%22%20stroke-width%3D%220.9%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-ng .easy-packcard-name { font-family: KaiTi, 'STKaiti', 'Kaiti SC', serif;",
				"  letter-spacing: 0.06em;",
				"  color: #a9d4ff; text-shadow: 0 0 2px #141225, 0 0 2px #141225, 0 0 4px #141225, 0 0 8px rgba(169,212,255,0.32); }",
				".easy-packcard-ng .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(242,184,208,0.6); }",
				".easy-packcard-ng.is-active { border-color: rgba(169,212,255,0.85);",
				"  box-shadow: 0 0 0 1px rgba(169,212,255,0.3), 0 0 16px rgba(169,212,255,0.18); }",
				".easy-packcard-ng .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(169,212,255,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(20,18,37,0.55), rgba(14,13,26,0.75)); }",

				// ── 玄骨上人 · XUANGU ──
				// Generated by forge 1.20.0 from spec.identity.motif — do not hand-edit; re-forge instead.
				".easy-packcard-xg { padding: 0; }",
				".easy-packcard-xg::before { content: \"\"; position: absolute; inset: 0; pointer-events: none;",
				"  background-image: url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2244%22%20height%3D%2258%22%20viewBox%3D%220%200%2044%2058%22%3E%3Cpath%20d%3D%22M22%206%20Q38%208%2038%2024%20Q38%2035%2029%2038%20L29%2048%20Q22%2053%2015%2048%20L15%2038%20Q6%2035%206%2024%20Q6%208%2022%206%20Z%22%20fill%3D%22%23b08cff%22%20fill-opacity%3D%220.16%22%20stroke%3D%22%23b08cff%22%20stroke-opacity%3D%220.55%22%20stroke-width%3D%221.2%22%2F%3E%3Ccircle%20cx%3D%2215.5%22%20cy%3D%2224%22%20r%3D%223%22%20fill%3D%22%23d4c0ff%22%20fill-opacity%3D%220.7%22%2F%3E%3Ccircle%20cx%3D%2228.5%22%20cy%3D%2224%22%20r%3D%223%22%20fill%3D%22%23d4c0ff%22%20fill-opacity%3D%220.7%22%2F%3E%3Cpath%20d%3D%22M22%2030%20L20%2035%20L24%2035%20Z%20M20%2041%20L20%2047%20M24%2041%20L24%2047%20M22%2041%20L22%2047%22%20fill%3D%22none%22%20stroke%3D%22%23b08cff%22%20stroke-opacity%3D%220.5%22%20stroke-width%3D%220.9%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E\");",
				"  background-size: auto 100%; background-repeat: no-repeat;",
				"  background-position: right center; }",
				".easy-packcard-xg .easy-packcard-name { font-family: Georgia, serif;",
				"  letter-spacing: 0.06em;",
				"  color: #b08cff; text-shadow: 0 0 2px #0d0a16, 0 0 2px #0d0a16, 0 0 4px #0d0a16, 0 0 8px rgba(176,140,255,0.32); }",
				".easy-packcard-xg .easy-packcard-en { font-family: var(--easy-mono);",
				"  letter-spacing: 0.10em; color: rgba(232,226,208,0.6); }",
				".easy-packcard-xg.is-active { border-color: rgba(176,140,255,0.85);",
				"  box-shadow: 0 0 0 1px rgba(176,140,255,0.3), 0 0 16px rgba(176,140,255,0.18); }",
				".easy-packcard-xg .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;",
				"  background: radial-gradient(120% 90% at 15% 0%, rgba(176,140,255,0.14), transparent 62%),",
				"    linear-gradient(180deg, rgba(13,10,22,0.55), rgba(9,7,15,0.75)); }",

				// Card names share the four-character baseline size; short names breathe
				// with a wider tracking and an equal left padding so the visible ink
				// stays centred (letter-spacing also trails the last glyph).
				".easy-packcard .easy-packcard-name[data-name-len=\"1\"],",
				".easy-packcard .easy-packcard-name[data-name-len=\"2\"],",
				".easy-packcard .easy-packcard-name[data-name-len=\"3\"] {",
				"  font-size: 10.144927536cqw; line-height: 11.594202899cqw; }",
				".easy-packcard .easy-packcard-name[data-name-len=\"2\"] {",
				"  letter-spacing: 0.18em; padding-left: 0.18em; }",
				".easy-packcard .easy-packcard-name[data-name-len=\"3\"] {",
				"  letter-spacing: 0.12em; padding-left: 0.12em; }",
				// ── the plate layer ──
				// A real box, not a `body` background-image. See `plateLayer()`:
				// a body background propagates to the canvas when `html` is
				// transparent, which paints the plate BEHIND the wallpaper element
				// instead of over it. `z-index: -1` puts it above the wallpaper
				// (-2) and BELOW the app frame, so the interface's own
				// 界面不透明度 decides how much of the plate shows through: at
				// 100% the native opaque UI hides it, at 0% the frame is clear.
				// A `z-index: 0` painted the plate above the frame and every panel
				// (it is appended to `body` after `#root`), which made the slider
				// unable to hide it at 100% and tinted the whole app instead.
				"#" + PLATE_ID + " { position: fixed; inset: 0; z-index: -1;",
				"  pointer-events: none; background-repeat: no-repeat;",
				"  background-size: cover; background-attachment: fixed; }",
				// ── pack surface plates (AccountMenu popup + settings panel) ──
				// A pack publishes fixed-strength --easy-surface-* variables scoped to
				// its own body[data-easy-pack] rule. These two portalled surfaces sit
				// outside the shell frame and have their own fills, so the full-screen
				// plate layer never shows through them. Only the panel body and the
				// menu material are repainted: the settings overlay/mask and the
				// sidebar launcher stay untouched, as do the default pack (no vars).
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-shortcut-modal=\"settings\"] {",
				"  background-color: var(--easy-surface-base, var(--dsw-alias-bg-layer-2)) !important;",
				"  background-image: var(--easy-surface-plate, none) !important;",
				"  background-repeat: no-repeat !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-attachment: scroll !important;",
				// Every settings section shares these material aliases; remap them at
				// the panel so host cards/inset panels/plugin pages/tabs become fixed
				// translucent pack materials instead of opaque layer/base fills hiding
				// the plate. Values are fixed (derived from --easy-surface-base), never
				// from the pack opacity sliders or --easy-ui-a, and only apply inside
				// the settings dialog. Buttons, borders, status colours and text stay on
				// the host's own tokens.
				"  --dsw-alias-settings-card-fill: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 46%, transparent);",
				"  --dsw-alias-bg-base: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);",
				"  --dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);",
				"  --dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);",
				"  --dsw-alias-bg-layer-3: color-mix(in srgb, var(--easy-surface-base, #353638) 64%, transparent);",
				"  --dsw-alias-bg-module-platform: color-mix(in srgb, var(--easy-surface-base, #1a1b1e) 62%, transparent);",
				// dsh-prime-memory derives its own theme vars on :root/body; mirror them
				// here so the memory section inherits the same fixed translucent material.
				"  --dsh-mem-bg-card: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 46%, transparent);",
				"  --dsh-mem-bg-inset: color-mix(in srgb, var(--easy-surface-base, #232324) 52%, transparent);",
				// dsh-qwenwork-connect resolves --dpui-* on :where(body, :host); override
				// the derived surface tokens here so its settings tabs and cards follow.
				"  --dpui-base: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);",
				"  --dpui-surface: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);",
				"  --dpui-overlay: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);",
				"  --dpui-card: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);",
				"  --dpui-plate: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);",
				"  --dpui-plate-hover: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);",
				"  --dpui-selected: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);",
				"}",
				// dsh-cost-meter's section root paints an opaque relative color (alpha
				// forced to /1) regardless of the remapped tokens; make only its
				// settings section root transparent so the fixed panel plate shows.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-shortcut-modal=\"settings\"] .cm-section {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				// dsh-cost-meter's secondary dialogs keep their own opaque host
				// fill and, as native popups, are exempt from the frame clear. Give
				// both fee views the same fixed 100% pack plate as settings and
				// remap the host layer tokens so inner .cm-stat panels follow it.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) dialog.cm-stat-dialog,",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) dialog.cm-fee-dialog {",
				"  background-color: var(--easy-surface-base, var(--dsw-alias-bg-layer-2)) !important;",
				"  background-image: var(--easy-surface-plate, none) !important;",
				"  background-repeat: no-repeat !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-attachment: scroll !important;",
				"  --dsw-alias-bg-base: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);",
				"  --dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);",
				"  --dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);",
				"  --dsw-alias-bg-layer-3: color-mix(in srgb, var(--easy-surface-base, #353638) 64%, transparent);",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) dialog.cm-stat-dialog .cm-stat,",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) dialog.cm-fee-dialog .cm-stat {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-easy-account-menu] > div[aria-hidden=\"true\"] {",
				"  background-color: var(--easy-surface-base, var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-2))) !important;",
				"  background-image: var(--easy-surface-menu-plate, none) !important;",
				"  background-repeat: no-repeat !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-attachment: scroll !important;",
				"}",
				// 界面不透明度 without a wallpaper: a pack plate is the only layer
				// behind the frame, so while the plate exists the frame's inner
				// surfaces have to yield to it exactly as they do under a wallpaper.
				// Same popup exemption as the wallpaper chunk's structural clear:
				// a dialog inside the frame keeps its own fill. Without a plate the
				// `:has()` does not match and nothing changes.
				// The context widget's bars have no border and no radius, so the component
				// pass never reaches them, and this clear rule erased their fill. An earlier
				// `:not(:empty)` attempt failed to bring them back and left the plugin list
				// page's tab indicator (120x30) opaque. The exemption is scoped to that
				// package's OWN prefix instead — `lc-` is the plugin's naming, not a host hash,
				// and it is the only prefix whose chart marks this theme needs to keep.
				"body[data-easy-ui=\"on\"][data-easy-plate-active=\"on\"] " + SHELL_FRAME_SELECTOR + " *:not([class*='lc-'])" + POPUP_HOST_EXEMPT + ":not([class*='_primary']):not([class*='_toBottom']):not([role='status']):not([role='alert']):not([role='tooltip']):not([class*='_actWarn']):not([class*='_actLive']):not([class*='_actBroken']):not([data-queue-dock], [data-queue-dock] *):not([data-code-block-banner], [data-code-block-banner] *):not([class*='_bannerWrap']):not([data-chat-flow-kind='steering'] *):not([data-pending-steering] *):not([data-submission-echo] *):not([data-chat-flow-kind='user'] [class*='_bubble'])" + " {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				// ── scroll-to-bottom: keep it legible over any wallpaper ──
				// The host button is 34px and already has a floating fill; the clear
				// rule now spares it, and here it gets the active pack's fixed plate so
				// it never dissolves into a transparent conversation + dynamic image.
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_toBottom'] {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 90%, transparent) !important;",
				"  background-image: var(--easy-surface-menu-plate, none) !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-repeat: no-repeat !important;",
				"  color: var(--easy-paper, var(--dsw-alias-label-primary, #f2f4f8)) !important;",
				"  box-shadow: 0 0 0 1px color-mix(in srgb, var(--easy-accent, #f2f4f8) 55%, transparent), 0 4px 14px rgba(0,0,0,0.42) !important;",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_toBottom']:hover {",
				"  background-color: var(--easy-surface-base, #2c2c2e) !important;",
				"  color: var(--easy-accent, var(--dsw-alias-label-primary, #f2f4f8)) !important;",
				"}",
				// ── host tooltips: fixed 100% opaque pack plate ──
				// Host Tooltips portal to <body> and carry role=tooltip + data-side.
				// Never derive this material from --easy-ui-a / the plate slider: the
				// tooltip must stay fully opaque regardless of either opacity setting.
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [role=\"tooltip\"][data-side] {",
				"  background-color: var(--easy-surface-base, var(--dsw-alias-tooltip-bg, #1f2328)) !important;",
				"  background-image: var(--easy-surface-menu-plate, none) !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-repeat: no-repeat !important;",
				"  color: var(--easy-paper, var(--dsw-alias-tooltip-label, #f2f4f8)) !important;",
				"  box-shadow: 0 0 0 1px color-mix(in srgb, var(--easy-accent, #f2f4f8) 35%, transparent), 0 6px 18px rgba(0,0,0,0.45) !important;",
				"}",
				// ── workspace/session HoverCard: fixed 100% opaque pack plate ──
				// The Session-row hover card is the host HoverCard compact variant,
				// portaled to <body> under a display:contents span; its content wrapper
				// carries the stable module suffix `_hoverContent`. It is not a
				// role=tooltip node. Keep the compact menu plate fully opaque and
				// independent of --easy-ui-a and the plate-opacity slider.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) > span > div:has(> [class*='_hoverContent']) {",
				"  background-color: var(--easy-surface-base, #2c2c2e) !important;",
				"  background-image: var(--easy-surface-menu-plate, none) !important;",
				"  background-repeat: no-repeat !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-attachment: scroll !important;",
				"}",
				// dsh-rewind's history preview popover is appended straight to body;
				// it is a menu-like card, so give it the fixed 100% opaque menu plate
				// and drop its backdrop blur instead of inheriting host menu tokens.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) .dsh-rewind-popover {",
				"  background-color: var(--easy-surface-base, #2c2c2e) !important;",
				"  background-image: var(--easy-surface-menu-plate, none) !important;",
				"  background-repeat: no-repeat !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-attachment: scroll !important;",
				"  backdrop-filter: none !important;",
				"}",
				// ── steering/interjection + user bubbles: pack base × UI opacity ──
				// QueueDock panel and every user-sent chat bubble (ordinary user,
				// steering, pending and submission echo) share one rule: pack base
				// colour scaled by the existing --easy-ui-a transparency setting.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-queue-dock] > [class*='_panel'] {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;",
				"  background-image: none !important;",
				"  box-shadow: 0 0 0 1px color-mix(in srgb, var(--easy-accent, #f2f4f8) 30%, transparent), 0 6px 18px rgba(0,0,0,0.35) !important;",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-queue-dock] > [class*='_panel']::before {",
				"  background: transparent !important;",
				"  backdrop-filter: none !important;",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-chat-flow-kind=\"user\"] [class*='_bubble'],",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-chat-flow-kind=\"steering\"] [class*='_bubble'],",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-pending-steering] [class*='_bubble'],",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-submission-echo] [class*='_bubble'] {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;",
				"  background-image: none !important;",
				"  box-shadow: 0 0 0 1px color-mix(in srgb, var(--easy-accent, #f2f4f8) 30%, transparent), 0 4px 12px rgba(0,0,0,0.35) !important;",
				"}",
				// ── hover code preview (file path HoverCard): fixed 100% pack plate ──
				// Hovering a changed file path opens HoverCard's preview variant, whose
				// content is [data-changes-hover-preview] (a FileDiff with its own path
				// header). The popup's body uses the fixed pack plate; neither UI alpha
				// nor the plate-opacity slider may fade it.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) span[class*='_preview']:has(> [data-changes-hover-preview]) {",
				"  background-color: var(--easy-surface-base, #2c2c2e) !important;",
				"  background-image: var(--easy-surface-plate, none) !important;",
				"  background-size: cover !important;",
				"  background-position: center !important;",
				"  background-repeat: no-repeat !important;",
				"  box-shadow: 0 0 0 1px color-mix(in srgb, var(--easy-accent, #f2f4f8) 35%, transparent), 0 12px 32px rgba(0,0,0,0.5) !important;",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-changes-hover-preview] {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				// ── hover code title bar: pack base + existing UI-alpha rule ──
				// The path bar keeps the existing color-mix(--easy-ui-a) scaling,
				// merely swapping the host bg token for the pack's plate base.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-changes-hover-preview] > [class*='_header'] {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;",
				"  background-image: none !important;",
				"}",
				// ── code block title bar: pack base + existing UI-alpha rule ──
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-code-block-banner],",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_bannerWrap']:has(> [data-code-block-banner]) {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;",
				"  background-image: none !important;",
				"}",
				// The host's Windows-titlebar collapse button is fixed at left 12px and
				// lands on top of the whale brand mark. Packs tint every sidebar SVG,
				// so that panel icon reads as a coloured square on the whale. Put the
				// expanded toggle back at the trailing edge of the logo row; the
				// collapsed rail keeps the host's own fixed placement.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_sidebarCol'] [class*='_root']:not([class*='_collapsed']) [data-sidebar-toggle] {",
				"  position: static !important;",
				"  top: auto !important;",
				"  left: auto !important;",
				"  margin-left: auto !important;",
				"  z-index: auto !important;",
				"  flex: none !important;",
				"}",
				// Packs tint every sidebar SVG through `sidebarChrome`; the native
				// collapse/expand control opts out and inherits the host button's own
				// ink (secondary when expanded, primary when collapsed).
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_sidebarCol'] [data-sidebar-toggle] svg {",
				"  color: inherit !important;",
				"  filter: none !important;",
				"}",
				// Conversation view tabs: the selected label and its ::after underline
				// share the active pack's primary colour instead of the host blue.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-conversation-tabs] [role='tab'][aria-selected='true'] {",
				"  color: var(--easy-accent, #4d8dff) !important;",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-conversation-tabs] [role='tab'][aria-selected='true']::after {",
				"  background-color: var(--easy-accent, #4d8dff) !important;",
				"}",
				// The new-session bar below the logo gets the active pack's primary
				// edge + soft halo; the collapsed rail button stays plain.
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_sidebarCol'] [class*='_root']:not([class*='_collapsed']) button[class*='_newSession'] {",
				"  border-color: color-mix(in srgb, var(--easy-accent, #4d8dff) 78%, transparent) !important;",
				"  box-shadow:",
				"    inset 0 0 0 1px color-mix(in srgb, var(--easy-accent, #4d8dff) 30%, transparent),",
				"    inset 0 0 12px color-mix(in srgb, var(--easy-accent, #4d8dff) 12%, transparent),",
				"    0 0 14px 1px color-mix(in srgb, var(--easy-accent, #4d8dff) 20%, transparent) !important;",
				"  transition: border-color .18s ease-out, box-shadow .18s ease-out;",
				"}",
				"body[data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_sidebarCol'] [class*='_root']:not([class*='_collapsed']) button[class*='_newSession']:hover {",
				"  border-color: var(--easy-accent, #4d8dff) !important;",
				"  box-shadow:",
				"    inset 0 0 0 1px color-mix(in srgb, var(--easy-accent, #4d8dff) 42%, transparent),",
				"    inset 0 0 14px color-mix(in srgb, var(--easy-accent, #4d8dff) 16%, transparent),",
				"    0 0 18px 2px color-mix(in srgb, var(--easy-accent, #4d8dff) 28%, transparent) !important;",
				"}",
				// dsh-context's context/fleet conversation tabs deliberately keep their
				// `lc-` chart marks alive, so the blanket clear above skips them. Their
				// page root and large card shells must still use the active pack's
				// material even when the plate opacity is 0% (or the plate switch is
				// off), because 0% is the default and no #easy-plate-layer exists then.
				// Gate these rules on the active pack + UI-opacity attribute instead of
				// data-easy-plate-active; the global plate layer remains independent.
				// Tooltips and chart marks stay untouched for readability.
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_viewArea'] > *:not([class*='lc-']) {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_viewArea'] .lc-root {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				// dsh-context derives several surface tokens on body from the host
				// layer aliases; override both the direct tokens and the derived ones
				// inside this view so sub-panels, stat tiles, controls, agent tiles and
				// event rows stop painting opaque native fills without touching chart
				// colors or the plugin outside conversation tabs.
				"  --dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent);",
				"  --dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);",
				"  --lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);",
				"  --lc-control-track: color-mix(in srgb, var(--easy-surface-base, #232324) 20%, transparent);",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_viewArea'] .lc-card,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_viewArea'] .lc-pulse-header,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_viewArea'] .lc-pulse-inspector {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent) !important;",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [class*='_viewArea'] .lc-root {",
				"  --dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent);",
				"  --dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);",
				"  --lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);",
				"  --lc-control-track: color-mix(in srgb, var(--easy-surface-base, #ffffff) 84%, transparent);",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [class*='_viewArea'] .lc-card,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [class*='_viewArea'] .lc-pulse-header,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [class*='_viewArea'] .lc-pulse-inspector {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent) !important;",
				"}",
				// dsh-context's sidebar context-insight main page uses .lc-ov-page as
				// its root instead of the conversation view's .lc-root. The lc-
				// prefix is exempt from the blanket clear, so this root's own
				// opaque --lc-canvas/--dsw-alias-bg-base fill must be cleared and
				// its derived tokens remapped here too (main panel mount only).
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [data-global-panel] .lc-ov-page {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"  --dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent);",
				"  --dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);",
				"  --lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);",
				"  --lc-control-track: color-mix(in srgb, var(--easy-surface-base, #232324) 20%, transparent);",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [data-global-panel] .lc-ov-page .lc-card,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [data-global-panel] .lc-ov-page .lc-pulse-header,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [data-global-panel] .lc-ov-page .lc-pulse-inspector {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent) !important;",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [data-global-panel] .lc-ov-page {",
				"  --dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent);",
				"  --dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);",
				"  --lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);",
				"  --lc-control-track: color-mix(in srgb, var(--easy-surface-base, #ffffff) 84%, transparent);",
				"}",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [data-global-panel] .lc-ov-page .lc-card,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [data-global-panel] .lc-ov-page .lc-pulse-header,",
				"body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]):not([data-ds-dark-theme]) [data-global-panel] .lc-ov-page .lc-pulse-inspector {",
				"  background-color: color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent) !important;",
				"}",
				// The pseudo-element escape hatch. The rule above clears every real
				// element inside the frame, but a `::before` is not an element and keeps
				// painting. Measured on the user's plugin page: the dark header was
				// `[data-plugin-bar]::before` at 1996x163 with `background: rgb(21,21,23)`
				// — it survived every attempt that only touched real elements. The bar
				// carries a stable attribute, so no hashed class is named here.
				"body[data-easy-ui=\"on\"] [data-plugin-bar]::before,",
				"body[data-easy-ui=\"on\"] [data-plugin-bar]::after {",
				"  background-color: transparent !important;",
				"  background-image: none !important;",
				"}",

				// generic section frame
				".easy-sec { display: flex; flex-direction: column; gap: 5px; padding: 8px 10px;",
				"  background: var(--easy-panel); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-md, 12px); }",
				".easy-sec-head { display: flex; align-items: baseline; gap: 8px; }",
				".easy-sec-title { font-size: 14px; font-weight: 600; line-height: 22px; color: var(--easy-paper); }",
				".easy-sec-en { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-sec-note { margin-left: auto; font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-sec-rows { display: flex; flex-direction: column; }",
				".easy-sec-foot { font-size: 11px; line-height: 16px; color: var(--easy-text-dim); opacity: 0.8;",
				"  word-break: break-all; }",
				".easy-sec-foot.is-error { color: var(--easy-danger); opacity: 1; }",
				// ── 创作 (creation) ────────────────────────────────
				".easy-create { position: relative; gap: 8px; }",
				".easy-create-desc { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-create-field { display: grid; grid-template-columns: 104px minmax(0, 1fr);",
				"  column-gap: 8px; row-gap: 3px; align-items: start; }",
				".easy-create-label { font-size: 12px; font-weight: 500; line-height: 18px;",
				"  color: var(--easy-text); padding-top: 4px; }",
				".easy-create-control { min-width: 0; display: flex; flex-direction: column; gap: 4px; }",
				".easy-create-input { box-sizing: border-box; width: 100%; min-width: 0; padding: 5px 8px;",
				"  font-size: 12px; line-height: 18px; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-create-input::placeholder { color: var(--easy-text-dim); opacity: 0.72; }",
				".easy-create-input:focus { outline: none; border-color: var(--easy-accent);",
				"  box-shadow: 0 0 0 1px var(--easy-line-strong); }",
				".easy-create-hint { font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-create-hint.is-warn { color: var(--easy-accent-3); opacity: 0.95; }",
				".easy-create-bar { display: flex; align-items: center; gap: 8px; min-height: 22px; }",
				".easy-create-barhint { flex: 1 1 auto; min-width: 0; font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-create-btn { flex: 0 0 auto; padding: 4px 9px; cursor: pointer; white-space: nowrap;",
				"  font-size: 12px; line-height: 17px; font-family: inherit;",
				"  color: var(--easy-text); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line); border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-create-btn:hover:not(:disabled) { color: var(--easy-accent-3); border-color: var(--easy-line-strong);",
				"  background: var(--easy-fill-2); }",
				".easy-create-btn:disabled { opacity: 0.45; cursor: default; }",
				".easy-create-prompt { display: flex; align-items: stretch; gap: 6px; min-width: 0; }",
				".easy-create-textarea { flex: 1 1 auto; min-width: 0; min-height: 66px; max-height: 180px;",
				"  box-sizing: border-box; padding: 6px 8px; resize: vertical;",
				"  font-size: 12px; line-height: 17px; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); white-space: pre-wrap; }",
				".easy-create-textarea::placeholder { color: var(--easy-text-dim); opacity: 0.72; }",
				".easy-create-textarea:focus { outline: none; border-color: var(--easy-accent);",
				"  box-shadow: 0 0 0 1px var(--easy-line-strong); }",
				".easy-create-promptbtns { flex: 0 0 auto; display: flex; flex-direction: column; gap: 4px; }",
				".easy-create-promptbtns .easy-create-btn { min-width: 44px; padding: 3px 8px; font-size: 11px; line-height: 16px; }",
				".easy-create-dirrow { display: flex; align-items: center; gap: 6px; min-width: 0; }",
				".easy-create-dirrow .easy-create-input { flex: 1 1 auto; }",
				".easy-create-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }",
				".easy-create-actions .easy-create-btn { padding: 5px 12px; }",
				".easy-create-back { flex: 0 0 auto; padding: 2px 6px; cursor: pointer; white-space: nowrap;",
				"  font-size: 11px; line-height: 16px; font-family: inherit; color: var(--easy-text-dim);",
				"  background: transparent; border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px); }",
				".easy-create-back:hover { color: var(--easy-accent); border-color: var(--easy-line-strong); }",
				".easy-packcard-cell { position: relative; min-width: 0; display: flex; user-select: none; }",
				".easy-packcard-cell > .easy-packcard { flex: 1 1 auto; width: 100%; user-select: none; }",
				".easy-packcard-cell.is-dragging > .easy-packcard { opacity: 0.45; }",
				".easy-packcard-cell.is-drop-before::before, .easy-packcard-cell.is-drop-after::before {",
				"  content: ''; position: absolute; top: 2px; bottom: 2px; width: 3px; z-index: 4;",
				"  border-radius: 2px; background: var(--easy-accent); pointer-events: none; }",
				".easy-packcard-cell.is-drop-before::before { left: -4px; }",
				".easy-packcard-cell.is-drop-after::before { right: -4px; }",
				".easy-packcard-del { position: absolute; top: 3px; right: 3px; z-index: 3;",
				"  display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px;",
				"  padding: 0; cursor: pointer; font-family: inherit; font-size: 14px; line-height: 16px;",
				"  color: var(--easy-text-dim); background: var(--easy-panel-2);",
				"  border: 1px solid var(--easy-line-strong); border-radius: 50%; }",
				".easy-packcard-del:hover { color: var(--easy-danger); border-color: var(--easy-danger); }",
				".easy-packcard-del:focus-visible { outline: 2px solid var(--easy-accent); outline-offset: 2px; }",
				".easy-packcard.is-picked { border-color: var(--easy-accent); background: var(--easy-panel-2);",
				"  box-shadow: inset 0 0 0 1px var(--easy-accent), 0 0 0 1px var(--easy-accent); }",
				".easy-packcard-picked { position: absolute; top: 3px; right: 3px; z-index: 2;",
				"  display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px;",
				"  font-size: 11px; line-height: 16px; color: var(--easy-panel-2); background: var(--easy-accent);",
				"  border-radius: 50%; pointer-events: none; }",
				".easy-pack-confirm { position: absolute; inset: 0; z-index: 8; display: flex; align-items: center;",
				"  justify-content: center; padding: 10px; background: var(--easy-panel-2);",
				"  border-radius: var(--dsw-radius-md, 12px); }",
				".easy-pack-confirmbox { display: flex; flex-direction: column; gap: 10px; max-width: 300px;",
				"  padding: 12px 14px; background: var(--easy-panel); border: 1px solid var(--easy-line-strong);",
				"  border-radius: var(--dsw-radius-md, 12px); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35); }",
				".easy-pack-confirmtext { font-size: 12px; line-height: 18px; color: var(--easy-paper); }",
				".easy-pack-confirmbtns { display: flex; justify-content: flex-end; gap: 6px; }",
				".easy-pack-confirmbtn { padding: 4px 10px; cursor: pointer; font-family: inherit; font-size: 12px;",
				"  line-height: 17px; color: var(--easy-text); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line); border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-pack-confirmbtn:hover { border-color: var(--easy-line-strong); background: var(--easy-fill-2); }",
				".easy-pack-confirmbtn.is-danger { color: var(--easy-danger); border-color: var(--easy-danger); }",
				".easy-pack-confirmbtn:focus-visible { outline: 2px solid var(--easy-accent); outline-offset: 2px; }",
				".easy-create-pickgrid { padding: 2px 0; }",
				".easy-create-pickfoot { display: flex; align-items: center; gap: 6px; }",
				".easy-create-pickcount { flex: 1 1 auto; font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-create-modegrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }",
				".easy-create-modecard { display: flex; flex-direction: column; align-items: flex-start; gap: 4px;",
				"  padding: 10px 12px; cursor: pointer; text-align: left; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-fill-1); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-create-modecard:hover { border-color: var(--easy-line-strong); background: var(--easy-fill-2); }",
				".easy-create-modecard.is-picked { border-color: var(--easy-accent); background: var(--easy-panel-2);",
				"  box-shadow: inset 0 0 0 1px var(--easy-accent); }",
				".easy-create-modecard-title { font-size: 12px; font-weight: 600; line-height: 18px; color: var(--easy-paper); }",
				".easy-create-modecard-note { font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-create-guard { display: flex; align-items: center; gap: 8px; padding: 5px 8px;",
				"  font-size: 11px; line-height: 16px; color: var(--easy-accent-3);",
				"  background: var(--easy-fill-1); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-create-guard > span { flex: 1 1 auto; min-width: 0; }",
				".easy-create-foot { min-height: 18px; display: flex; align-items: center; justify-content: flex-end; }",
				".easy-create-remind { position: absolute; inset: 0; z-index: 9; display: flex; align-items: center;",
				"  justify-content: center; padding: 10px; background: var(--easy-panel-2);",
				"  border-radius: var(--dsw-radius-md, 12px); }",
				".easy-create-remindbox { display: flex; flex-direction: column; gap: 10px; max-width: 320px;",
				"  padding: 12px 14px; background: var(--easy-panel); border: 1px solid var(--easy-line-strong);",
				"  border-radius: var(--dsw-radius-md, 12px); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35); }",
				".easy-create-remindtitle { font-size: 12px; font-weight: 600; line-height: 18px; color: var(--easy-paper); }",
				".easy-create-remindtext { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-create-remindbtns { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }",
				".easy-create-flash { display: inline-block; padding: 2px 8px; font-size: 11px; line-height: 16px;",
				"  color: var(--easy-accent-3); background: var(--easy-fill-1);",
				"  border: 1px solid var(--easy-line); border-radius: 999px; }",
				".easy-create-flash.is-error { color: var(--easy-danger); border-color: var(--easy-danger); }",

				// rows —host rhythm: 16px vertical padding, hairline separator
				//
				// 0.11.1 took this to 6px on request. It is the "table" end of
				// the scale the design offered, and the trade is explicit: the
				// hairline is now the dominant separator rather than the gap,
				// so the rhythm reads tighter and slightly more utilitarian.
				//
				// Descriptions were NOT hidden behind a 「说明」 toggle. That was
				// the single biggest saving available (~160px per tab) and it was
				// rejected twice: the console is a settings page, and a reader who
				// has to hover to learn what 「叠化底色」 does will not hover.
				// Instead every description was shortened to one clause — the
				// tightening below is what makes the shortened copy readable at
				// this density rather than a wall of grey.
				".easy-row { display: flex; align-items: center; gap: 10px; padding: 6px 0;",
				"  border-bottom: 0.5px solid var(--easy-line); }",
				".easy-row:last-child { border-bottom: none; }",
				".easy-row.is-off { opacity: 0.72; }",
				".easy-row.is-nested { padding-left: 10px; }",
				// `min-width: 0` is what lets a long label ellipsize instead of
				// pushing the control out of the row.
				".easy-rowmain { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }",
				".easy-rowtitle { display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; }",
				".easy-rowlabel { font-size: 14px; font-weight: 400; line-height: 20px; color: var(--easy-text); }",
				".easy-rowen { font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-rowdesc { font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-rowval { margin-left: auto; font-size: 13px; line-height: 20px;",
				"  font-variant-numeric: tabular-nums; color: var(--easy-accent); }",
				".easy-rowval.is-custom { color: var(--easy-accent-3); }",
				// A row whose control is a full-width strip (a slider, a chip
				// grid) cannot put that strip beside the label: the strip needs
				// the whole width. This modifier keeps the stacked shape while
				// inheriting the tightened padding, so one rhythm still rules.
				".easy-row.is-stack { display: block; }",
				".easy-row.is-stack > .easy-rowmain { width: 100%; }",
				// Controls that live beside a label rather than under it.
				".easy-rowside { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; }",
				// Two slider rows side by side. `auto-fit` with a 200px floor
				// means a narrow panel falls back to one column on its own,
				// without a media query and without a JS width read.
				// ── a stepper: [−][value][+] as ONE control (0.17.0) ──
				//
				// The two buttons used to sit at opposite ends of the row with
				// the unit and two conditional buttons between them, so `+` was
				// nowhere near the box it changed. They are now one visually
				// fused group: `gap: 0`, shared outer radius, single border run.
				// The unit moved INSIDE the box as a suffix, and 保存 / 恢复原生
				// follow the group instead of interrupting it.
				".easy-step { display: inline-flex; align-items: center; gap: 0;",
				"  flex: 0 0 auto; min-width: 0; }",
				".easy-step > .easy-tick { border-radius: 0; }",
				".easy-step > .easy-tick:first-child { border-top-left-radius: 4px;",
				"  border-bottom-left-radius: 4px; }",
				".easy-step > .easy-tick:last-child { border-top-right-radius: 4px;",
				"  border-bottom-right-radius: 4px; }",
				".easy-step > .easy-num { width: 46px; text-align: center;",
				"  border-radius: 0; border-left: none; border-right: none;",
				"  padding: 3px 2px; }",
				".easy-step > .easy-stepunit { flex: 0 0 auto; padding: 0 5px 0 1px;",
				"  font-size: 11px; line-height: 16px; color: var(--easy-text-dim);",
				"  border: 1px solid var(--easy-line); border-left: none;",
				"  border-radius: 0 4px 4px 0; background: var(--easy-fill-1);",
				"  height: 22px; display: inline-flex; align-items: center; }",
				// The `+` is the last real button, so its own radius must not be
				// the outer one when a unit suffix follows it.
				".easy-step.has-unit > .easy-tick:last-of-type { border-radius: 0; }",
				".easy-grid2 { display: grid; gap: 0 14px;",
				"  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }",
				// ── 界面自定义: 3 rows x 2 columns (0.17.0) ────────────
				//
				// Six settings that were a single tall column now fill a 3x2
				// grid. `auto-fit` with a 240px floor is the same rule `.easy-grid2`
				// uses: a narrow settings panel falls back to one column on its
				// own, with no media query and no JS width read.
				//
				// The four collapsible groups open into an OVERLAY, not into the
				// grid cell. Expanding 阴影 in place would stretch its cell by a
				// few hundred pixels and leave a matching hole beside 加粗 in the
				// other column — the grid would look broken exactly when the user
				// is trying to use it. `.easy-group` is `position: relative` so
				// the body can anchor to it; `grid-auto-rows: min-content` keeps
				// every cell at its collapsed height.
				".easy-grid3x2 { display: grid; gap: 0 14px; align-items: start;",
				"  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));",
				"  grid-auto-rows: min-content; }",
				".easy-grid3x2 > .easy-group { position: relative; min-width: 0; }",
				".easy-grid3x2 > .easy-group > .easy-groupbody {",
				"  position: absolute; z-index: 40; top: 100%; left: 0; right: 0;",
				"  margin-top: 2px; padding: 8px; border-left: none;",
				"  border: 1px solid var(--easy-line); border-radius: 6px;",
				"  background: var(--easy-panel, var(--easy-fill-1));",
				"  box-shadow: 0 6px 20px var(--dsw-alias-bg-mask-2, rgba(0,0,0,0.45));",
				"  backdrop-filter: blur(6px); }",
				// A cell must not be clipped by its own scroll container, or the
				// overlay would be cut off at the row boundary.
				".easy-grid3x2 { overflow: visible; }",
				// One line per slider: label, track, value.
				//
				// `min-width` on the value is what stops the track from resizing as
				// the number changes width (100% → 5%), and tabular figures keep the
				// digits from jittering on every step. `touch-action` is the touch
				// guard: a vertical swipe over a track scrolls the panel instead of
				// being swallowed as a drag.
				".easy-row.is-inline { padding: 4px 0; }",
				".easy-sliderhead { display: flex; align-items: center; gap: 8px; min-width: 0; }",
				".easy-sliderhead > .easy-rowlabel { flex: 0 0 auto; white-space: nowrap;",
				"  font-size: 13px; }",
				".easy-sliderhead > .easy-range { flex: 1 1 60px; width: auto; min-width: 60px; }",
				".easy-sliderval { flex: 0 0 auto; min-width: 46px; text-align: right;",
				"  font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums;",
				"  color: var(--easy-accent); }",
				".easy-sliderval.is-custom { color: var(--easy-accent-3); }",
				// The two per-page reset bars. Right-aligned under a rule, last in the
				// panel and never sticky: the panel itself scrolls, and a pinned bar
				// would eat 40px of every screen to hold a rare action.
				".easy-tabfoot { display: flex; align-items: center; gap: 10px;",
				"  flex-wrap: wrap; padding: 4px 0 2px; margin-top: 2px;",
				"  border-top: 0.5px solid var(--easy-line); }",
				".easy-tabfoottext { flex: 1 1 200px; min-width: 0; font-size: 11px;",
				"  line-height: 16px; color: var(--easy-text-dim); }",
				".easy-tabfoot > button { flex: 0 0 auto; white-space: nowrap; }",

				// switch
				// switch —follows the host's own switch recipe: the on-state track is
				// `button-primary-fill` (which resolves to the brand/primary colour,
				// near-white in dark themes) and the thumb is the page colour so it
				// reads as a cut-out in both themes.
				//
				// No 「开/关」 label: the track already carries the state, and the
				// word made the control wide and noisy beside the host's own
				// label-free switches. The frame now *is* the track —one solid
				// control, no padded ring inside a border.
				// `position: relative` is REQUIRED, not cosmetic (0.17.1).
				//
				// `.dot` is `position: absolute`. Without a positioned `.easy-sw`
				// it anchors to whatever ancestor happens to be positioned — and
				// 0.17.0 made `.easy-group` positioned so the 3x2 overlay had an
				// anchor. The dot then resolved against the whole grid CELL
				// (~240px wide) instead of the 40x22 track, so `left: 3px` landed
				// on the label and `top: 50%` drifted vertically: the reported
				// 「圆点叠到文字上」.
				//
				// The same bug could not appear on `SwitchRow` because there the
				// dot lives INSIDE `.track`, which is itself positioned. Two
				// different DOM shapes for one control was the underlying hazard;
				// 0.17.1 gives both the same shape AND this anchor.
				".easy-sw { flex: 0 0 auto; display: inline-flex; align-items: center;",
				"  position: relative;",
				"  padding: 0; cursor: pointer; font-family: inherit;",
				"  background: transparent; border: none;",
				"  border-radius: 999px; }",
				".easy-sw:disabled { cursor: not-allowed; opacity: 0.55; }",
				".easy-sw .track { display: block; position: relative; width: 40px; height: 22px;",
				"  box-sizing: border-box;",
				"  background: var(--dsw-alias-bg-layer-2, var(--easy-fill-2));",
				"  border: 1px solid var(--easy-line);",
				"  border-radius: 999px;",
				"  transition: background .16s ease, border-color .16s ease; }",
				".easy-sw .dot { position: absolute; top: 50%; left: 3px; width: 16px; height: 16px;",
				"  margin-top: -8px; border-radius: 999px;",
				"  background: var(--dsw-alias-label-tertiary, var(--easy-text-dim));",
				"  transition: transform .16s ease, background .16s; }",
				".easy-sw.is-on .track {",
				"  background: var(--dsw-alias-button-primary-fill, var(--easy-line-strong));",
				"  border-color: var(--dsw-alias-button-primary-fill, var(--easy-line-strong)); }",
				".easy-sw.is-on .dot { transform: translateX(17px);",
				"  background: var(--dsw-alias-bg-base, var(--easy-ink)); }",
				".easy-sw:hover:not(:disabled) .track { border-color: var(--easy-line-strong); }",
				".easy-sw.is-on:hover:not(:disabled) .track {",
				"  border-color: var(--dsw-alias-button-primary-fill, var(--easy-line-strong)); }",

				// slider
				// The zoom row was the last 16px holdout: every other row had
				// already come down, so this block sat visibly looser than the
				// switches right above it. 0.13.0 gave it the inline shape the
				// playback sliders got in 0.12.0 — label, value, 重置 and track
				// on one line, description underneath — which is another 14px
				// per row and one fewer baseline to align.
				".easy-zoomrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;",
				"  padding: 4px 0; border-bottom: 0.5px solid var(--easy-line); }",
				".easy-zoomrow:last-child { border-bottom: none; }",
				".easy-zoomtop { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; min-width: 0; }",
				".easy-zoomlabel { font-size: 14px; font-weight: 400; line-height: 22px; color: var(--easy-text); }",
				".easy-zoomen2 { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-zoomval { font-size: 13px; line-height: 20px; min-width: 46px; text-align: right;",
				"  font-variant-numeric: tabular-nums; color: var(--easy-accent); }",
				".easy-zoomval.is-custom { color: var(--easy-accent-3); }",
				".easy-zoomrow > .easy-range { flex: 1 1 90px; width: auto; min-width: 80px; }",
				".easy-zoomrow > .easy-rowdesc { flex: 1 1 100%;",
				"  font-size: 11px; line-height: 16px; color: var(--easy-text-dim); }",
				".easy-zoomreset { padding: 1px 6px; cursor: pointer;",
				"  font-size: 12px; line-height: 18px; font-family: inherit;",
				"  color: var(--easy-text-dim); background: none; border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px); }",
				".easy-zoomreset:hover:not(:disabled) { color: var(--easy-accent); border-color: var(--easy-accent); }",
				".easy-zoomreset:disabled { opacity: 0.35; cursor: default; }",
				".easy-range { width: 100%; height: 14px; margin: 0; cursor: pointer;",
				"  touch-action: none;",
				"  -webkit-appearance: none; appearance: none; background: transparent; }",
				".easy-range::-webkit-slider-runnable-track { height: 4px; border-radius: 999px;",
				"  background: linear-gradient(90deg, var(--easy-accent) 0 var(--easy-fill, 0%), var(--easy-fill-2) var(--easy-fill, 0%) 100%); }",
				".easy-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none;",
				"  width: 14px; height: 14px; margin-top: -5px; border-radius: 999px;",
				"  background: var(--easy-paper);",
				"  border: 1px solid var(--easy-accent); box-shadow: 0 1px 3px var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.5)); }",
				// `border-box` is not optional here: with `width: 100%` plus 10px
				// padding and a 1px border, the field laid out 22px wider than the
				// row and pushed its right edge past the panel.
				".easy-text { box-sizing: border-box; width: 100%; max-width: 100%; margin-top: 5px; padding: 6px 10px;",
				"  font-size: 13px; line-height: 18px; font-family: inherit; color: var(--easy-text);",
				"  background: var(--easy-panel-2); border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-sm, 8px); }",
				".easy-text::placeholder { color: var(--easy-text-dim); opacity: 0.7; }",
				".easy-text:focus { outline: none; border-color: var(--easy-accent);",
				"  box-shadow: 0 0 0 1px var(--easy-line-strong); }",
				".easy-keys { display: flex; align-items: center; gap: 5px; flex-wrap: wrap;",
				"  font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-key { padding: 1px 5px; border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px);",
				"  font-size: 12px; line-height: 18px; color: var(--easy-text); }",

				// collapsible group
				".easy-group { display: flex; flex-direction: column;",
				"  border-bottom: 0.5px solid var(--easy-line); }",
				".easy-group:last-child { border-bottom: none; }",
				".easy-groupbar { display: flex; align-items: center; gap: 6px; }",
				".easy-grouphead { flex: 1 1 auto; display: flex; align-items: baseline; gap: 8px;",
				"  padding: 6px 0; cursor: pointer; background: none; border: none; text-align: left; color: inherit; }",
				".easy-chev { font-size: 12px; line-height: 18px; color: var(--easy-text-dim);",
				"  font-family: inherit;",
				"  transition: transform .16s ease; display: inline-block; }",
				".easy-chev.is-collapsed { transform: rotate(-90deg); }",
				".easy-grouptitle { font-size: 14px; font-weight: 600; line-height: 22px; color: var(--easy-paper); }",
				".easy-groupen { font-size: 12px; line-height: 18px; color: var(--easy-text-dim); }",
				".easy-groupcount { margin-left: auto; font-size: 12px; line-height: 18px;",
				"  font-variant-numeric: tabular-nums; color: var(--easy-text-dim); }",
				// A sub-block inside one section: the readout controls live under
				// 全局布局 now, so they need a divider instead of their own card.
				".easy-sep { height: 1px; margin: 6px 0 2px; background: var(--easy-line); }",
				".easy-subhead { display: flex; align-items: baseline; gap: 8px; padding: 4px 0 2px; }",
				".easy-groupcount.is-full { color: var(--easy-accent); }",
				".easy-groupcount.is-off { color: var(--easy-text-dim); opacity: 0.6; }",
				".easy-groupall { padding: 2px 7px; cursor: pointer;",
				"  font-size: 12px; line-height: 18px; font-family: inherit;",
				"  color: var(--easy-text-dim); background: none; border: 1px solid var(--easy-line);",
				"  border-radius: var(--dsw-radius-xs, 4px); }",
				".easy-groupall:hover { color: var(--easy-accent); border-color: var(--easy-accent); }",
				".easy-groupall.is-on { color: var(--easy-accent); border-color: var(--easy-accent); }",
				".easy-groupnote { padding: 0 0 6px; font-size: 11px; line-height: 16px;",
				"  color: var(--easy-text-dim); }",
				".easy-group.is-collapsed .easy-groupnote, .easy-group.is-collapsed .easy-sec-rows { display: none; }",

				".easy-foot { padding-top: 2px; font-size: 12px; line-height: 18px;",
				"  color: var(--easy-text-dim); opacity: 0.75; }",

				// Keyboard focus must be visible. The pointer rules above clear the
				// outline, so every focusable control re-states it for keyboard use
				// only: `:focus-visible` leaves mouse clicks looking untouched.
				".easy-tab:focus-visible, .easy-set-action:focus-visible, .easy-set-reset:focus-visible,",
				"  .easy-set-search:focus-visible, .easy-text:focus-visible, .easy-range:focus-visible,",
				"  .easy-packcard:focus-visible, .easy-groupall:focus-visible, .easy-keys:focus-visible {",
				"  outline: 2px solid var(--easy-accent); outline-offset: 2px; }",

				// ── narrow-viewport guards ──────────────────────
				// A pack may tag decorative overlays with `data-easy-overlay`;
				// narrow viewports hide them instead of squeezing the shell.
				"@media (max-width: 768px) {",
				"  [data-easy-overlay] { display: none !important; }",
				"  .easy-set { gap: 12px; }",
				"  .easy-set-title { font-size: 16px; }",
				"  .easy-packs-grid { grid-template-columns: 1fr; }",
				"}",
				"@media (max-width: 640px) {",
				"  .easy-set-headrow { align-items: flex-start; }",
				"  .easy-sec-note { display: none; }",
				"  .easy-sec-en { display: none; }",
				"}",
				// The chip grids are the one place where free wrapping looks
				// broken rather than dense: seven chips of unequal width leave a
				// ragged half-row. A fixed column count reads as a design instead.
				"@media (max-width: 480px) {",
				"  .easy-choice-wrap { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }",
				"  .easy-choice-wrap > .easy-choice-btn { flex: initial; border-right-width: 1px;",
				"    border-radius: var(--dsw-radius-xs, 4px); }",
				"  .easy-sliderhead { flex-wrap: wrap; }",
				"  .easy-sliderhead > .easy-range { flex: 1 1 100%; }",
				"}"
			].join("\n");
			(document.head || document.documentElement).appendChild(style);
		}

		// ════════════════════
		// SETTINGS CONSOLE
		//
		// Pure React through createElement: this factory runs inside the
		// browser module table, and `require("react")` hands back the app's own
		// copy so no second React is installed.
		//
		// Every control writes straight through the setters, which persist and
		// rebuild the runtime: no local draft state, no apply button, no reload.
		// ════════════════════
		// ── the wallpaper panel ──────────────────────────────
		// Talks to the host over /easy/wallpaper: the folder scan, the media
		// bytes and the first-frame thumbnails all come from there. Nothing here
		// reads a file — the page cannot, and does not need to.
		//
		// Two rules shaped this component:
		//
		//   · the picker must paint before the host answers, so the last scan is
		//     cached in localStorage and re-shown instantly while a fresh one
		//     runs in the background;
		//   · every failure is a sentence on screen, never a silent no-op. A
		//     missing ffmpeg, a dead folder and a 422 all have their own text,
		//     because "nothing happened" is indistinguishable from a broken tab.
		function buildWallpaperPanel(React, subscribe) {
			const h = React.createElement;

			return function WallpaperPanel(props) {
				// `live` is the callback the parent passes so the 播放 tab can
				// read the same runtime snapshot (it owns no poll of its own).
				const onLive = props !== null && props !== undefined && typeof props.onLive === "function"
					? props.onLive : null;
				// The sub-view is owned by the parent because 「选择」 and 「返回」
				// both live in this panel and both need to survive a re-render;
				// keeping it local would reset on every config write.
				const view = props !== null && props !== undefined && props.view === "library" ? "library" : "status";
				const setView = props !== null && props !== undefined && typeof props.setView === "function"
					? props.setView : () => {};
				// The header's 全部重置 writes the config and deletes both scan caches,
				// but this panel also holds an open list editor, a cursor and two
				// cached lists in component state — none of which the header can
				// reach. The parent bumps `epoch` after every reset; any change means
				// "everything you are holding is stale".
				const epoch = props !== null && props !== undefined && typeof props.epoch === "number"
					? props.epoch : 0;
				const [cfg, setCfg] = React.useState(() => {
					const stored = readJson(WALL_KEY);
					return wallConfigFrom(stored);
				});
				const [dirDraft, setDirDraft] = React.useState(cfg.dir || "");
				const [list, setList] = React.useState(() => {
					const stored = readJson(WALL_LIST_KEY);
					return stored === null || !Array.isArray(stored.entries)
						? { entries: [], problems: [], dir: "" }
						: stored;
				});
				const [busy, setBusy] = React.useState(false);
				const [note, setNote] = React.useState("");
				// Wallpaper Engine side: a separate list, a separate busy flag,
				// and a separate error string, because the two sources fail for
				// entirely different reasons and merging them would hide which.
				const [we, setWe] = React.useState(() => {
					const stored = readJson(WALL_WE_KEY);
					return stored === null || !Array.isArray(stored.entries)
						? { found: null, entries: [], problems: [], steamRoot: "", scanned: false }
						: stored;
				});
				const [weBusy, setWeBusy] = React.useState(false);
				// Tokens removed from the library. Kept as component state so a
				// removal repaints immediately; the authoritative copy lives in
				// localStorage because the runtime reads it from `configOf()`.
				const [hidden, setHidden] = React.useState(() => readWallHidden());
				// Which tile the user is looking at. Clicking a tile only moves
				// this; nothing plays until 「选择」 is pressed. The old behaviour
				// switched the wallpaper on a single click, which made it
				// impossible to browse a folder without the desktop flickering
				// through every entry on the way.
				const [cursor, setCursor] = React.useState(cfg.current || "");
				// The rotation lists are their own record, with their own editor
				// state: an open editor is not a config value, and folding it into
				// `cfg` would write a draft to disk on every keystroke.
				const [rot, setRot] = React.useState(() => readRotations());
				const [rotDraft, setRotDraft] = React.useState(null);
				const [rotNote, setRotNote] = React.useState("");
				// What the runtime is actually doing. `null` until the lazy chunk
				// answers; the card says 「加载中」 in that window rather than
				// claiming nothing is playing.
				const [live, setLive] = React.useState(() => (typeof WALL.state === "function" ? WALL.state() : null));

				// Two writers share `easy-wallpaper` (this panel and 播放), so this
				// one has to re-read on the hub's bus as well. Without it, muting
				// from the status card left the 声音 section showing 「静音」 and
				// the runtime was asked twice.
				React.useEffect(() => subscribe(() => {
					const stored = readJson(WALL_KEY);
					if (stored !== null) setCfg(wallConfigFrom(stored));
					setRot(readRotations());
					setHidden(readWallHidden());
				}), []);

				// Runs on the epoch only — the initial value is 0, so a plain mount
				// does nothing. Reading the caches back (rather than clearing the
				// state directly) keeps this identical to a fresh mount, which is
				// what 全部重置 is meant to produce.
				React.useEffect(() => {
					if (epoch === 0) return;
					setRotDraft(null);
					setRotNote("");
					setCursor("");
					setNote("");
					setDirDraft("");
					const cached = readJson(WALL_LIST_KEY);
					setList(cached === null || !Array.isArray(cached.entries)
						? { entries: [], problems: [], dir: "" } : cached);
					const cachedWe = readJson(WALL_WE_KEY);
					setWe(cachedWe === null || !Array.isArray(cachedWe.entries)
						? { found: null, entries: [], problems: [], steamRoot: "", scanned: false } : cachedWe);
					setRot(readRotations());
					setHidden(readWallHidden());
				}, [epoch]);

				// Runtime-only changes (countdown, pause reason, media failure) have
				// no config write, so the visible status still samples once a second.
				// Publishing only when the snapshot changes keeps an idle panel from
				// re-rendering itself and its parent every second.
				React.useEffect(() => {
					let timer = 0;
					let lastSignature = "";
					let cancelled = false;
					const tick = () => {
						if (cancelled || document.hidden === true || typeof WALL.state !== "function") return;
						const next = WALL.state();
						const signature = JSON.stringify(next);
						if (signature === lastSignature) return;
						lastSignature = signature;
						setLive(next);
						if (onLive !== null) onLive(next);
					};
					const stop = () => {
						if (timer !== 0) clearInterval(timer);
						timer = 0;
					};
					const start = () => {
						if (cancelled || timer !== 0) return;
						tick();
						timer = setInterval(tick, 1000);
					};
					const onVisibility = () => {
						if (document.hidden === true) stop();
						else start();
					};
					start();
					document.addEventListener("visibilitychange", onVisibility);
					if (typeof WALL.preload === "function") {
						const pending = WALL.preload();
						if (pending !== null && pending !== undefined && typeof pending.then === "function") {
							pending.then(() => { if (!cancelled) tick(); });
						}
					}
					return () => {
						cancelled = true;
						stop();
						document.removeEventListener("visibilitychange", onVisibility);
					};
				}, []);

				const endpoint = "easy/wallpaper";

				// This page's own reset. The scope is `WALL_TAB_SCOPE.wallpaper`
				// — the switches and the rotation values only. The folder path,
				// the rotation lists, both scan caches and everything the 播放
				// page owns are deliberately outside it; see the table's comment.
				//
				// Direct execution, no second click: the footer names the scope,
				// and a two-step button on a page whose every other control is
				// immediate would be the only thing in the console that needs
				// confirming. The note it leaves behind says what happened, which
				// is what a confirm dialog is usually standing in for.
				const [footNote, setFootNote] = React.useState("");
				const resetPage = () => {
					const wasOn = cfg.enabled === true;
					persist(resetPatch("wallpaper"));
					setCursor("");
					setRotDraft(null);
					setRotNote("");
					setFootNote(wasOn ? "已恢复默认：壁纸已关闭。" : "已恢复默认。");
				};

				const persist = (patch) => {
					const next = { ...cfg, ...patch };
					setCfg(next);
					writeJson(WALL_KEY, next);
					// The runtime repaints through the same bus every other setting
					// uses, so a change here does not need its own callback.
					emitCfg();
				};

				const scan = async (dir) => {
					if (dir === "") { setNote("先填一个文件夹路径。"); return; }
					setBusy(true);
					setNote("");
					try {
						const res = await fetch(endpoint + "/list?dir=" + encodeURIComponent(dir));
						const data = await res.json();
						const entries = Array.isArray(data.entries) ? data.entries : [];
						const problems = Array.isArray(data.problems) ? data.problems : [];
						// Drop hidden tokens that no longer exist in this folder, so
						// the 「已移除」 count does not keep growing across folders.
						const beforeHidden = readWallHidden();
						const present = new Set(entries.map((entry) => entry.token));
						const keptHidden = beforeHidden.folder.filter((token) => present.has(token));
						if (data.ok === true && keptHidden.length !== beforeHidden.folder.length) {
							setHidden(writeWallHidden({ ...beforeHidden, folder: keptHidden }));
						}
						setList({ entries, problems, dir: data.dir || dir });
						writeJson(WALL_LIST_KEY, { entries, problems, dir: data.dir || dir });
						if (data.ok !== true) {
							setNote(problems.join("；") || "扫描失败。");
						} else if (entries.length === 0) {
							setNote("这个文件夹里没有视频或图片。");
						} else {
							setNote("找到 " + entries.length + " 个文件。" + (problems.length > 0 ? " " + problems.join("；") : ""));
							persist({ dir: data.dir || dir, enabled: true });
						}
					} catch (error) {
						setNote("连不上宿主端：" + String(error && error.message ? error.message : error).slice(0, 120));
					} finally {
						setBusy(false);
					}
				};

				// Clicking a tile moves the cursor; 「选择」 commits it. The commit
				// also sets `enabled`, so picking a wallpaper always starts it —
				// an image or web project paints immediately, a video starts
				// playing and loops (the runtime sets `video.loop = true`).
				//
				// `stopped` and `paused` are released here as well. Both are
				// standing intent, and picking a picture is the user overriding
				// them: leaving `stopped` set would store a token that
				// `resolveCurrent()` deliberately ignores, so the tile would ring
				// itself as chosen while nothing came on screen.
				const choose = (entry) => {
					if (entry === null) return;
					// Idempotent on purpose: a double click fires `onClick` twice
					// first, and re-committing the entry that is already playing
					// would write the config for no reason (and, with `paused`
					// cleared, silently un-pause a picture the user paused).
					if (cfg.current === entry.token && cfg.enabled === true && cfg.stopped !== true) return;
					setCursor(entry.token);
					// Both identities are recorded: the token for this session, the
					// name so the choice survives a re-scan or a restart that
					// re-derives tokens. See `resolveCurrent()`.
					persist({
						current: entry.token,
						currentName: entryKey(entry),
						enabled: true,
						stopped: false,
						paused: false
					});
				};

				// Clearing the folder source drops the path AND the entries it
				// produced — nothing else. The two sources are cached under
				// separate keys and merged only at render time, so this cannot
				// touch the Wallpaper Engine list even if that list is on.
				//
				// `current` is released only when the playing wallpaper came from
				// this folder; a WE wallpaper the user picked must survive
				// clearing a local folder they no longer want.
				const clearFolder = () => {
					const wasFolderEntry = list.entries.some((e) => e.token === cfg.current);
					setDirDraft("");
					setList({ entries: [], problems: [], dir: "" });
					writeJson(WALL_LIST_KEY, { entries: [], problems: [], dir: "" });
					setHidden(writeWallHidden({ ...readWallHidden(), folder: [] }));
					setNote("已清空本地文件夹。");
					const patch = { dir: "" };
					// Both identities go, or `resolveCurrent()` would keep matching the
					// name against a list that no longer contains it.
					if (wasFolderEntry) { patch.current = ""; patch.currentName = ""; }
					persist(patch);
					if (wasFolderEntry) setCursor("");
				};

				// Clearing the Wallpaper Engine list is the mirror image: the
				// folder path and its entries stay, only the discovered projects
				// go. `scanned: false` brings back the 「扫描本机」 prompt instead of
				// leaving an empty section that looks broken.
				const clearWe = () => {
					const wasWeEntry = we.entries.some((e) => e.token === cfg.current);
					const empty = { found: null, entries: [], problems: [], steamRoot: "", scanned: false };
					setWe(empty);
					writeJson(WALL_WE_KEY, empty);
					setHidden(writeWallHidden({ ...readWallHidden(), we: [] }));
					const patch = {};
					if (wasWeEntry) { patch.current = ""; patch.currentName = ""; }
					if (Object.keys(patch).length > 0) persist(patch);
					if (wasWeEntry) setCursor("");
				};

				// Remove one tile from the library. This is a library operation
				// only: the file on disk is untouched, and a re-scan still filters
				// the token out. Rotation lists are pruned so they cannot keep a
				// dead member; an emptied list is deleted and an active list falls
				// back to 全部壁纸, matching the rule used by the list editor.
				const removeWallEntry = (entry) => {
					if (entry === null || entry === undefined) return;
					const beforeHidden = readWallHidden();
					const source = wallHiddenSource(entry);
					const tokens = beforeHidden[source].slice();
					if (tokens.indexOf(entry.token) === -1) tokens.push(entry.token);
					setHidden(writeWallHidden({ ...beforeHidden, [source]: tokens }));

					const key = entryKey(entry);
					const beforeRot = readRotations();
					const lists = [];
					let changedLists = 0;
					let removedLists = 0;
					for (const list of beforeRot.lists) {
						if (list.mode !== "picked" || list.items.indexOf(key) === -1) {
							lists.push(list);
							continue;
						}
						const items = list.items.filter((item) => item !== key);
						if (items.length === 0) {
							removedLists += 1;
							continue;
						}
						lists.push({ ...list, items, updatedAt: Date.now() });
						changedLists += 1;
					}
					let activeId = beforeRot.activeId;
					if (!lists.some((list) => list.id === activeId)) activeId = ROT_ALL;
					if (changedLists > 0 || removedLists > 0) {
						setRot(writeRotations({ v: 1, activeId, lists }));
					}

					const wasCurrent = cfg.current === entry.token || cfg.currentName === key;
					let note = "已从壁纸库移除「" + entry.name + "」。";
					if (removedLists > 0) note += " 空的轮播列表已删除。";
					else if (changedLists > 0) note += " 已从 " + changedLists + " 个轮播列表移除。";
					if (wasCurrent) {
						persist({ current: "", currentName: "", stopped: true, paused: false });
						setCursor("");
						note += " 当前播放已停止。";
					} else {
						if (cursor === entry.token) setCursor(currentEntry === null ? "" : currentEntry.token);
						emitCfg();
					}
					setNote(note);
				};

				const restoreWallHidden = () => {
					const before = readWallHidden();
					const count = before.folder.length + before.we.length;
					if (count === 0) return;
					setHidden(writeWallHidden({ v: 1, folder: [], we: [] }));
					setNote("已恢复 " + count + " 张到壁纸库。");
					emitCfg();
				};

				// DSH's desktop build exposes a native folder dialog on the
				// preload bridge. The web build has no such bridge, so the
				// button degrades to hidden and the path box stays the only way
				// in — better than a button that opens nothing.
				const picker = typeof window !== "undefined"
					&& window.__DSH_DIRECTORY_PICKER__ !== undefined
					&& window.__DSH_DIRECTORY_PICKER__ !== null
					&& typeof window.__DSH_DIRECTORY_PICKER__.pick === "function"
					? window.__DSH_DIRECTORY_PICKER__
					: null;

				const browse = async () => {
					if (picker === null) return;
					setBusy(true);
					try {
						const chosen = await picker.pick();
						if (typeof chosen !== "string" || chosen === "") { setBusy(false); return; }
						setDirDraft(chosen);
						await scan(chosen);
					} catch (error) {
						setNote("打开选择器失败：" + String(error && error.message ? error.message : error).slice(0, 120));
						setBusy(false);
					}
				};

				const scanWe = async () => {
					setWeBusy(true);
					try {
						const res = await fetch(endpoint + "/we");
						const data = await res.json();
						const entries = Array.isArray(data.entries) ? data.entries : [];
						const problems = Array.isArray(data.problems) ? data.problems : [];
						const beforeHidden = readWallHidden();
						const present = new Set(entries.map((entry) => entry.token));
						const keptHidden = beforeHidden.we.filter((token) => present.has(token));
						if (keptHidden.length !== beforeHidden.we.length) {
							setHidden(writeWallHidden({ ...beforeHidden, we: keptHidden }));
						}
						const next = {
							found: data.found === true,
							entries,
							problems,
							steamRoot: data.steamRoot || "",
							weDir: data.weDir || "",
							scanned: true
						};
						setWe(next);
						writeJson(WALL_WE_KEY, next);
					} catch (error) {
						const next = {
							found: false,
							entries: [],
							problems: ["连不上宿主端：" + String(error && error.message ? error.message : error).slice(0, 120)],
							steamRoot: "",
							scanned: true
						};
						setWe(next);
						writeJson(WALL_WE_KEY, next);
					} finally {
						setWeBusy(false);
					}
				};

				// One list drives both the grid and the runtime. A WE entry is
				// only included when the section is switched on, so turning it
				// off removes those tiles and stops rotation from visiting them.
				const weOn = cfg.we === true;
				const visibleListEntries = filterWallHidden(list.entries, hidden);
				const visibleWeEntries = filterWallHidden(we.entries, hidden);
				const allEntries = weOn ? visibleListEntries.concat(visibleWeEntries) : visibleListEntries;
				const hiddenCount = hidden.folder.length + hidden.we.length;

				// What is actually playing. This must NOT fall back to the first
				// entry: the panel used to do that, so with `cfg.current` empty
				// the commit button decided entries[0] was already chosen and
				// rendered itself disabled as 「已选择」. The runtime, meanwhile,
				// had auto-started entries[0] on its own — so the user saw a
				// tile ringed as playing, clicked 「选择」 on it, and nothing
				// happened because the click was swallowed.
				//
				// An empty `current` therefore means "nothing chosen yet", and
				// the commit button stays enabled so the choice can be made
				// explicit.
				const currentEntry = allEntries.find((e) => e.token === cfg.current) || null;
				// The tile under the cursor may not exist any more: clearing a
				// folder or switching the WE section off removes entries while
				// the cursor still names one. Falling back to the playing entry
				// keeps 「选择」 pointing at something real.
				const cursorEntry = allEntries.find((e) => e.token === cursor)
					|| currentEntry
					|| allEntries[0]
					|| null;

				// `slider()` and `toggle()` used to live here. Both were dead: 0.9.0
				// moved every slider and every automatic-pause switch to the playback
				// panel, and the wallpaper panel has hand-written rows for the
				// switches it kept. Dead copies of a shared control are worse than no
				// copies — 0.12.0 changed the slider's markup in one of the two
				// definitions, and a reader editing the other would have seen nothing
				// happen.

				// ── 壁纸状态 ──
				//
				// A readout of what the runtime is doing, plus the three controls
				// that are about the *playing* wallpaper rather than about the
				// library. Everything here reads from `live`, an actual snapshot
				// of the runtime, so it cannot drift from what is on screen.
				const liveState = live === null
					? { ok: false, entry: null, paused: null, audio: "na", audioOn: false, left: 0, once: false }
					: live;
				const playingEntry = liveState.entry === null || liveState.entry === undefined
					? currentEntry
					: (allEntries.find((e) => e.token === liveState.entry.token) || liveState.entry);
				// 「清除」 wins the readout: the config says the user asked for no
				// picture, and the runtime may not have acted on it yet.
				const stopped = cfg.stopped === true;
				const hasWall = stopped !== true && playingEntry !== null && playingEntry !== undefined;
				const pausedNow = liveState.paused === null
					? cfg.paused === true
					: liveState.paused.manual === true;

				// The thumbnail, by the same precedence the picker uses.
				const statusShot = hasWall
					? playingEntry.poster !== undefined && playingEntry.poster !== null
						? endpoint + "/media/" + playingEntry.poster
						: playingEntry.kind === "video"
							? (playingEntry.thumb !== null && playingEntry.thumb !== undefined
								? endpoint + "/thumb/" + playingEntry.thumb + "?src=" + playingEntry.token
								: "")
							: playingEntry.kind === "web"
								? ""
								: endpoint + "/media/" + playingEntry.token
					: "";

				const statusMeta = !hasWall
					? ""
					: [
						playingEntry.origin === "we" ? "WE" : "文件夹",
						playingEntry.kind,
						playingEntry.group === undefined ? "" : playingEntry.group
					].filter((part) => part !== "" && part !== undefined).join(" · ") + " · " + (cfg.rotate === true ? "轮播中" : "单张");

				// Why the picture is not moving, when the button itself says
				// 「暂停」. The button reflects `manual` only, so an automatic hold
				// has to be spelled out or the two disagree on screen.
				//
				// **`still` and the rotation countdown are different questions**
				// — "why is it not moving" and "when will it change" — so the
				// countdown is never suppressed by a hold. It used to be listed
				// after `still`, and since `scheduleRotation()` does not consult
				// the preference at all, a rotating list under "reduce motion"
				// showed 「画面静止」 while the countdown really was running: the
				// reasonable reading was "rotation is broken".
				const statusNote = (() => {
					if (stopped) return "已清除 · 列表与设置都还在，点「播放」恢复";
					if (hasWall !== true) return "还没有正在播放的壁纸";
					if (liveState.paused === null) return "";
					const by = liveState.paused.by || {};
					if (by.manual) return "已暂停";
					const left = cfg.rotate === true ? liveState.left : 0;
					const next = left > 0
						? "下一张 " + Math.round(left / 1000) + " 秒后切换"
						: "";
					// Only a video can be held by the preference; a web project
					// animates on its own and an image never moved. The runtime
					// reports `still` only when it is actually holding something.
					if (by.still) {
						return "系统设置了减少动态效果，画面静止" + (next === "" ? "" : " · " + next);
					}
					if (by.sleep) return "显示屏休眠，已自动暂停";
					if (by.hidden) return "窗口被遮挡，已自动暂停";
					if (by.blur) return "窗口失焦，已自动暂停";
					if (next !== "") return next;
					if (cfg.rotate === true) return "轮播已暂停";
					return "";
				})();

				// The preference is on and it is the only thing stopping the
				// picture: offer the way out right here. `paused` is null before
				// the runtime exists, and the row is pointless then.
				const stillHeld = liveState.paused !== null
					&& liveState.paused.still === true
					&& liveState.paused.manual !== true;
				const stillOffered = liveState.paused !== null
					&& liveState.paused.prefers === true
					&& liveState.paused.ignore !== true
					&& stillHeld;

				// `audio: "na"` is a definite no-audio (an image, a web project);
				// `"unknown"` means Chromium has not said yet, and the button stays
				// live — disabling on a guess would be worse than a no-op click.
				const audioOff = liveState.audio === "na";
				const muteLive = liveState.audioOn === true && cfg.sound === true;
				const muteTitle = audioOff
					? (hasWall ? "这张壁纸没有声音" : "没有正在播放的壁纸")
					: muteLive
						? "关掉声音（与下方「播放视频声音」是同一个开关）"
						: "打开声音（需要这一次点击，浏览器才允许出声）";

				const playPause = () => {
					if (hasWall !== true) {
						// 「播放」 doubles as the way back from a cleared state: it
						// commits the entry under the cursor, which is also what
						// 「选择」 does. One gesture, two names, same effect.
						if (cursorEntry !== null) { choose(cursorEntry); }
						return;
					}
					// Held by the system preference: pressing play IS the answer.
					// Without this the button flipped its own label to 「暂停」 and
					// the picture stayed still, because `resumeIfPaused()` refuses
					// while `pausedBy.still` is set — the click looked broken.
					// Turning the switch on is the same one-step gesture, so the
					// panel and the runtime cannot end up disagreeing.
					if (stillHeld) {
						persist({ ignoreReducedMotion: true, paused: false });
						if (typeof WALL.pause === "function") WALL.pause(false);
						setNote("已开启「始终播放动态壁纸」，壁纸不再受系统动效设置限制。");
						return;
					}
					const next = !pausedNow;
					persist({ paused: next });
					if (typeof WALL.pause === "function") WALL.pause(next);
				};

				const toggleMute = () => {
					if (audioOff) return;
					persist({ sound: cfg.sound !== true });
				};

				// 「清除」: no picture, everything else intact.
				//
				// `current`/`currentName` are released together so no later
				// `configure()` can quietly put the old wallpaper back;
				// `resolveCurrent()` also refuses to fall back while `stopped`.
				// The rotation switch and every list stay as they were, so
				// 「播放」 resumes the same list.
				const clearWall = () => {
					persist({ stopped: true, paused: false, current: "", currentName: "" });
					setNote("已清除正在播放的壁纸。");
					if (typeof WALL.pause === "function") WALL.pause(false);
				};

				// ── 壁纸状态 ──
				//
				// 0.11.0 turned this card into a strip. It used to be a 96×54
				// thumbnail over three stacked lines with the three buttons on a
				// row of their own — 172px to say "this one is playing". The
				// buttons now sit at the right end of the same line, which is
				// where a readout's controls belong: next to the thing they act
				// on, not below it.
				const statusCard = h("section", { className: "easy-sec", key: "status" },
					h("div", { className: "easy-sec-head" },
						h("span", { className: "easy-sec-title" }, "壁纸状态"),
						h("span", { className: "easy-sec-en" }, "STATUS"),
						h("span", { className: "easy-sec-note" },
							stopped ? "已清除" : hasWall ? (pausedNow ? "已暂停" : "播放中") : "未播放")
					),
					h("div", { className: "easy-status" },
						h("span", { className: "easy-status-shot" + (statusShot === "" ? " is-empty" : ""), key: "shot" },
							statusShot !== ""
								? h("img", {
									key: "img",
									alt: "",
									src: statusShot,
									onError: (event) => { event.target.style.visibility = "hidden"; }
								})
								: h("span", { key: "ph" }, playingEntry !== null && playingEntry !== undefined && playingEntry.kind === "web" ? "WEB" : "—")
						),
						h("div", { className: "easy-status-body", key: "body" },
							h("div", { className: "easy-status-name" + (hasWall ? "" : " is-empty") },
								hasWall ? playingEntry.name : (stopped ? "没有正在播放的壁纸" : "还没有选壁纸")),
							statusMeta === "" ? null : h("div", { className: "easy-status-meta" }, statusMeta),
							statusNote === "" ? null : h("div", {
								className: "easy-status-note" + (stopped ? " is-warn" : "")
							}, statusNote),
							// The count says what the list editor would: two problems in
							// the active rotation are worth surfacing here, because this
							// is the card the user looks at when nothing plays.
							cfg.rotate === true && liveState.missing > 0
								? h("div", { className: "easy-status-note is-warn" },
									liveState.missing + " 项失效，轮播时会跳过")
								: null,
							// The way out, next to the sentence that explains the
							// problem. A user who has just been told "the system is
							// holding your wallpaper still" should not have to find
							// the switch in another section.
							stillOffered
								? h("div", { className: "easy-status-fix", key: "stillfix" },
									h("span", { key: "t" }, "系统开启了「减少动态效果」"),
									h("button", {
										type: "button",
										key: "b",
										className: "easy-status-fixbtn",
										title: "开启后动态壁纸不再因系统动效设置而静止；只影响壁纸，不改系统设置",
										onClick: () => {
											persist({ ignoreReducedMotion: true });
											setNote("已开启「始终播放动态壁纸」。");
										}
									}, "始终播放动态壁纸"),
									h("span", { className: "easy-status-fixhint", key: "h" },
										"或到系统「设置 → 辅助功能 → 视觉效果」关闭")
								)
								: null
						),
						h("div", { className: "easy-status-btns", key: "btns" },
							// 选择 is first, left of 暂停, and always enabled: it is
							// navigation, so it must work even with nothing playing
							// and an empty library. That is the one case where a
							// disabled button would strand the user.
							h("button", {
								type: "button",
								key: "pick",
								className: "easy-set-action",
								title: "打开壁纸资源库挑一张",
								onClick: () => { setNote(""); setView("library"); }
							}, "选择"),
							h("button", {
								type: "button",
								key: "play",
								className: "easy-set-action" + (hasWall === true && (pausedNow || stillHeld) ? " is-primary" : ""),
								disabled: hasWall !== true && cursorEntry === null,
								title: hasWall === true
									? (stillHeld
										? "系统设置了减少动态效果。点这里开启「始终播放动态壁纸」并立即播放"
										: (pausedNow ? "继续播放" : "暂停播放"))
									: (cursorEntry === null ? "先选一张壁纸" : "播放「" + cursorEntry.name + "」"),
								onClick: playPause
							}, hasWall === true
								? (stillHeld ? "播放" : (pausedNow ? "播放" : "暂停"))
								: "播放"),
							h("button", {
								type: "button",
								className: "easy-set-action",
								disabled: audioOff || hasWall !== true,
								title: muteTitle,
								onClick: toggleMute
							}, muteLive ? "静音" : "取消静音"),
							h("button", {
								type: "button",
								className: "easy-set-action",
								disabled: stopped || (hasWall !== true && cfg.current === "" && cfg.currentName === ""),
								title: "停止并移除正在播放的壁纸；文件夹、列表、滤镜与声音偏好都不动",
								onClick: clearWall
							}, "清除")
						)
					),
					h("div", { className: "easy-sec-foot" },
						stopped
							? "清除只停掉画面：壁纸来源、轮播列表、外观与声音偏好全部保留，重启后仍然是空的。"
							: "这里显示正在播放的那一张。播放/暂停、静音与清除只影响当前画面，不改列表。")
				);

				// ── the one thumbnail renderer ──
				//
				// The library grid and the list editor show the same files, so
				// they must not grow two copies of this four-branch expression:
				// a poster-less video, a web project and an image each need a
				// different `<img>` source, and a fix applied to one copy is a
				// fix the other does not get.
				const wallShot = (entry) => h("span", { className: "easy-wall-shot" },
					entry.poster !== undefined && entry.poster !== null
						? h("img", { alt: "", loading: "lazy", src: endpoint + "/media/" + entry.poster })
						: entry.kind === "video" && entry.thumb !== null && entry.thumb !== undefined
							? h("img", {
								alt: "",
								loading: "lazy",
								src: endpoint + "/thumb/" + entry.thumb + "?src=" + entry.token,
								onError: (event) => {
									event.target.style.visibility = "hidden";
									const parent = event.target.parentNode;
									if (parent !== null && !parent.dataset.placeholder) {
										parent.dataset.placeholder = "1";
										parent.appendChild(document.createTextNode("VIDEO"));
									}
								}
							})
							: entry.kind === "web"
								? h("span", { className: "easy-wall-tag" }, "WEB")
								: h("img", { alt: "", loading: "lazy", src: endpoint + "/media/" + entry.token }),
					h("span", { className: "easy-wall-kind" }, entry.kind)
				);

				// ── 轮播设置 ──
				//
				// The list editor is inline rather than a modal: this panel already
				// scrolls, and a modal would cover the very tiles the user is
				// picking from.
				const activeList = rot.lists.find((l) => l.id === rot.activeId) || rot.lists[0];
				const resolved = resolveRotation(rot, allEntries);
				// What the ACTIVE list will actually do, not what the global
				// record says. `effectiveTuning()` lays the list's `over` on top
				// of the global values (see its comment), so reading `cfg.*` here
				// made every control on this page describe a value the runtime
				// was not using: after switching to a list with
				// `over.interval = 300`, the 5 分钟 chip was inert while the 60
				// 分钟 chip stayed lit. Every label and every chip below reads
				// `shown`; only the writes still go to `cfg` (plus the list's own
				// `over`), which is what makes "external control" true.
				const shown = effectiveTuning(cfg, activeList);
				// `draft` is the open editor's working copy. `null` means closed.
				const draft = rotDraft;
				const draftEntry = draft === null ? null : draft;
				const draftIsNew = draftEntry !== null && draftEntry.id === "";
				const draftName = draftEntry === null ? "" : draftEntry.name;
				const draftItems = draftEntry === null || !Array.isArray(draftEntry.items) ? [] : draftEntry.items;
				const draftMode = draftEntry === null ? "picked" : draftEntry.mode;

				const setDraft = (patch) => {
					if (draft === null) return;
					setRotDraft({ ...draft, ...patch });
					setRotNote("");
				};

				// The list's own `over` block is no longer editable here. 0.10.0
				// put three selects in this panel and 0.12.0 removed them: the
				// external 轮播设置 writes the same keys into the same list
				// (`setTuning`), so the panel held a draft of values that the chip
				// row had already committed. Two editors for one value, one of
				// which needed 「保存」 to take effect — that is a place where the
				// screen and the record disagree, not a feature.
				//
				// A stored `over` is therefore preserved but never written here:
				// `saveDraft` omits the field entirely, and `editRotations` keeps
				// the target's own block when the caller sends none.

				const openNew = () => {
					setRotNote("");
					setRotDraft({
						id: "",
						name: "新轮播",
						mode: "picked",
						items: [],
						// The pick order IS the saved order from 0.12.0 on, so a new
						// list must not claim `source`: that would say "the scanner
						// decides", which is exactly the promise this release
						// removed.
						order: "manual",
						// Empty on purpose. It used to be seeded with a copy of the
						// current interval/advance/play, which froze the list at
						// the moment it was created: every later change of the
						// external 轮播设置 was written as an override instead of
						// being the value. An empty `over` means "follow the
						// global", and `effectiveTuning()` resolves it to the same
						// values the seed used to copy — same behaviour, no frozen
						// duplicate.
						over: {}
					});
				};

				const openEdit = () => {
					if (activeList.id === ROT_ALL) { setRotNote("「全部壁纸」跟随扫描结果，不能编辑。"); return; }
					setRotNote("");
					setRotDraft({ ...activeList, items: activeList.items.slice() });
				};

				// Save goes through `editRotations()`, so the same rules the suite
				// asserts offline are the ones the button enforces here: no empty
				// name, no duplicate, no empty list.
				const saveDraft = () => {
					if (draftEntry === null) return;
					// No `over` field: a create gets `{}` from `editRotations`'s
					// own `normalizeTuning(undefined)`, and an update keeps the
					// list's stored block untouched (decision: existing per-list
					// tuning is preserved, not migrated away).
					const action = draftIsNew
						? { kind: "create", name: draftName, mode: draftMode, items: draftItems, order: draftEntry.order }
						: { kind: "update", id: draftEntry.id, name: draftName, mode: draftMode, items: draftItems, order: draftEntry.order };
					const result = editRotations(action);
					if (result.ok !== true) { setRotNote(result.error || "保存失败。"); return; }
					setRot(result.rotations);
					setRotDraft(null);
					setRotNote("");
					// ── a new list starts playing immediately (0.26.0) ──
					//
					// `editRotations` already points `rotations.activeId` at the new
					// list, but the WALLPAPER config is a different record: it still
					// named the old list and the old picture, so nothing changed on
					// screen until the next rotation tick — up to `interval` seconds
					// of the user seeing the previous wallpaper after pressing 保存.
					//
					// So the same click also rewrites the wallpaper config: adopt the
					// new list, switch the picture on, and jump to its FIRST entry.
					// `resolveRotation` is the same resolver `configOf()` uses, so the
					// "first" here is the first the runtime would play.
					//
					// `enabled: true` is deliberate: 「立即播放」 cannot hold while the
					// wallpaper switch is off, and a user who just built a list is
					// asking for it to play.
					if (draftIsNew) {
						const resolved = resolveRotation(result.rotations, allEntries);
						const first = resolved.entries.length === 0 ? null : resolved.entries[0];
						persist({
							rotList: result.created,
							enabled: true,
							stopped: false,
							current: first === null ? cfg.current : first.token,
							currentName: first === null ? cfg.currentName : first.name
						});
						return;
					}
					emitCfg();
				};

				const deleteActive = () => {
					if (activeList.id === ROT_ALL) { setRotNote("「全部壁纸」不能删除。"); return; }
					const result = editRotations({ kind: "delete", id: activeList.id });
					if (result.ok !== true) { setRotNote(result.error || "删除失败。"); return; }
					setRot(result.rotations);
					setRotNote(result.fellBack === true ? "已删除列表，回到「全部壁纸」。" : "");
					emitCfg();
				};

				const copyActive = () => {
					const result = editRotations({ kind: "duplicate", id: activeList.id });
					if (result.ok !== true) { setRotNote(result.error || "复制失败。"); return; }
					setRot(result.rotations);
					setRotNote("已复制为「" + (result.rotations.lists.find((l) => l.id === result.created) || {}).name + "」。");
					emitCfg();
				};

				const activateList = (id) => {
					const result = editRotations({ kind: "activate", id });
					if (result.ok !== true) { setRotNote(result.error || "切换失败。"); return; }
					setRot(result.rotations);
					setRotNote("");
					persist({ rotList: id, stopped: false });
				};

				const toggleItem = (key) => {
					const has = draftItems.indexOf(key) !== -1;
					setDraft({ items: has ? draftItems.filter((k) => k !== key) : draftItems.concat([key]) });
				};

				const moveItem = (key, delta) => {
					const at = draftItems.indexOf(key);
					if (at === -1) return;
					const to = at + delta;
					if (to < 0 || to >= draftItems.length) return;
					const next = draftItems.slice();
					next.splice(at, 1);
					next.splice(to, 0, key);
					setDraft({ items: next, order: "manual" });
				};

				// The dead members are not pre-computed as rows any more: the pool
				// is the grid, which only knows entries that exist right now. A
				// selected key the scanner cannot resolve is rendered by the
				// 「已选」 strip itself — where the user would go to drop it.

				// The interval as a label. A stored value that is not one of the
				// seven steps is a leftover from the 0.9.4 slider and is shown as
				// 「自定义」 rather than rounded to the nearest chip.
				const intervalLabel = (() => {
					const secs = Math.max(5, Math.min(86400, Number(shown.interval) || 60));
					if (INTERVAL_STEPS.indexOf(secs) === -1) {
						return secs % 60 === 0 ? "自定义 · " + (secs / 60) + " 分钟" : "自定义 · " + secs + " 秒";
					}
					return secs >= 60 ? (secs / 60) + " 分钟" : secs + " 秒";
				})();
				const playLabel = shown.play === "shuffle" ? "随机" : "顺序";
				// What 播完就换 actually does depends on the rotation. With it off there
				// is nothing to switch TO, so the runtime keeps the video looping and
				// the label names the state instead of a stop that no longer happens.
				const advanceLabel = shown.advance !== "onEnd"
					? "按时间"
					: (cfg.rotate === true ? "播完就换" : "单张循环");
				const fxLabel = FX_LABELS[shown.fx] === undefined ? "交叉淡化" : FX_LABELS[shown.fx];
				// `effectiveTuning` already clamps these, but the two numbers are
				// derived rather than compared at each use: the slider's `value`
				// and the label must never disagree about what is stored.
				const fxMsValue = Math.max(FX_MS_MIN, Math.min(FX_MS_MAX, Number(shown.fxMs) || 1500));
				const fxMsLabel = (fxMsValue / 1000).toFixed(1) + " 秒";

				// One control, two stores. The panel edits the ACTIVE list's
				// playback settings, and the same values are also written to the
				// global config.
				//
				// Both writes are deliberate: the global copy is what a list
				// inherits when it has no override of its own, and the list copy
				// is what makes a switch to another list and back keep the values
				// the user set here. 「全部壁纸」 is rebuilt from scratch on every
				// read (`allList()`), so writing an override for it would be
				// invisible — it only ever gets the global copy.
				const setTuning = (patch) => {
					persist(patch);
					if (activeList.id === ROT_ALL) return;
					const next = normalizeTuning({ ...activeList.over, ...patch });
					const result = editRotations({
						kind: "update",
						id: activeList.id,
						name: activeList.name,
						mode: activeList.mode,
						items: activeList.items,
						order: activeList.order,
						over: next
					});
					if (result.ok === true) setRot(result.rotations);
				};

				// What 推进方式 will actually do for the picture on screen. The
				// control is a rule, not a promise: a static image has no "end",
				// and a web project has no media element at all. Now appended to
				// the merged 顺序与推进 row, so the reader learns what the current
				// picture will do without opening a separate line for it.
				const advanceDesc = (() => {
					if (shown.advance !== "onEnd") return "到点就换，不看播到哪。";
					const kind = playingEntry === null || playingEntry === undefined ? "" : playingEntry.kind;
					// 「切换间隔」 is BELOW this row, so the old copy's 「上面的
					// 间隔」 pointed the wrong way. Naming the row instead of
					// describing its position survives any future reorder.
					if (kind === "video") return "等这条播完；切换间隔是它的最长停留时间。";
					if (kind === "image") return "静态图片没有播完，按切换间隔走。";
					if (kind === "web") return "网页壁纸没有播完事件，按间隔切换。";
					return "视频播完就换；图片与网页按间隔切换。";
				})();

				const fxDesc = (() => {
					const fx = shown.fx;
					if (fx === "cut") return "旧画面直接消失，开销最低。";
					// The duration's range used to be a description of its own row.
					// That row is a single line now, so its one fact rides along
					// with the transition it belongs to — visible, not tooltipped,
					// and stated for every mode rather than only the default one.
					const range = "；时长 0.5–5 秒，0.1 秒一档。";
					if (fx === "fade") return "两张同时在场，旧画面淡出" + range;
					if (fx === "dip") return "旧画面先淡到底色，新画面再淡入" + range;
					if (fx === "zoom") return "新画面从放大回到原尺寸，旧画面推近后淡出" + range;
					if (fx === "slide") return "新画面从右侧滑入，把旧画面推出视口" + range;
					if (fx === "wipe") return "新画面沿移动的边界线展开" + range;
					return "新画面从中心向外扩散，边缘羽化" + range;
				})();

				const rotSection = h("section", { className: "easy-sec", key: "rotate" },
					h("div", { className: "easy-sec-head" },
						h("span", { className: "easy-sec-title" }, "轮播设置"),
						h("span", { className: "easy-sec-en" }, "ROTATION"),
						h("span", { className: "easy-sec-note" },
							cfg.rotate
								? "每 " + intervalLabel + " · " + advanceLabel + " · " + playLabel + " · " + fxLabel
								: "已关闭")
					),
					// ── the list ──
					h("div", { className: "easy-rot-tools" },
						h("select", {
							className: "easy-rot-select",
							"aria-label": "当前轮播列表",
							value: rot.activeId,
							onChange: (event) => activateList(event.target.value)
						},
							rot.lists.map((l) => h("option", { key: l.id, value: l.id },
								l.name + (l.mode === "all" ? "" : " · " + l.items.length + " 张")))
						),
						h("button", { type: "button", className: "easy-set-action", onClick: openNew }, "新建"),
						h("button", {
							type: "button", className: "easy-set-action",
							disabled: activeList.id === ROT_ALL, onClick: openEdit
						}, "编辑"),
						h("button", {
							type: "button", className: "easy-set-action",
							disabled: activeList.id === ROT_ALL, onClick: copyActive
						}, "复制"),
						h("button", {
							type: "button", className: "easy-set-reset",
							disabled: activeList.id === ROT_ALL, onClick: deleteActive
						}, "删除")
					),
					h("div", { className: "easy-sec-foot" },
						activeList.mode === "all"
							? "「全部壁纸」跟随扫描结果，永远和来源里的内容一致。"
							: "当前列表「" + activeList.name + "」：选了 " + activeList.items.length + " 张，其中 "
								+ resolved.entries.length + " 张可用。"),
					rotNote === "" ? null : h("div", { className: "easy-rot-note" }, rotNote),

					// ── the editor ──
					draftEntry === null ? null : h("div", { className: "easy-rot-panel" },
						h("div", { className: "easy-rot-panelhead" },
							h("span", { className: "easy-rot-paneltitle" }, draftIsNew ? "新建列表" : "编辑「" + activeList.name + "」"),
							h("span", { className: "easy-rot-panelcount" }, draftItems.length + " / " + allEntries.length + " 已选")
						),
						h("input", {
							className: "easy-text",
							type: "text",
							value: draftName,
							maxLength: 20,
							placeholder: "列表名，最多 20 个字",
							"aria-label": "列表名",
							onChange: (event) => setDraft({ name: event.target.value })
						}),
						// ── what is picked, in pick order ──
						//
						// The order is the point of this block, so it cannot be a
						// checkbox list with a pair of arrows per row: the grid below is
						// the pool, this strip is the sequence, and a number is the only
						// thing that says which of the two you are reading. Reordering
						// lives here rather than in the grid because a tile is already the
						// click target for adding one more — two jobs on one tile makes
						// both of them harder to hit.
						draftItems.length === 0
							? h("div", { className: "easy-set-empty", key: "pickedempty" },
								"至少选一张壁纸。点下面的图加入，再点一次移出。")
							: h("div", { className: "easy-rot-picked", key: "picked" },
								draftItems.map((key, at) => {
									const hit = allEntries.find((entry) => entryKey(entry) === key);
									const name = hit === undefined ? key.replace(/^[^:]*:/, "") : hit.name;
									return h("span", {
										className: "easy-rot-chip" + (hit === undefined ? " is-dead" : ""),
										key
									},
										h("span", { className: "easy-rot-chipno" }, String(at + 1)),
										h("span", {
											className: "easy-rot-chipname",
											title: hit === undefined ? name + "（已失效，扫描不到这个文件）" : name
										}, name),
										h("button", {
											type: "button", className: "easy-rot-chipbtn",
											disabled: at === 0,
											title: "前移",
											"aria-label": "前移 " + name,
											onClick: () => moveItem(key, -1)
										}, "←"),
										h("button", {
											type: "button", className: "easy-rot-chipbtn",
											disabled: at === draftItems.length - 1,
											title: "后移",
											"aria-label": "后移 " + name,
											onClick: () => moveItem(key, 1)
										}, "→"),
										h("button", {
											type: "button", className: "easy-rot-chipbtn is-drop",
											title: "移出列表",
											"aria-label": "移出 " + name,
											onClick: () => toggleItem(key)
										}, "✕")
									);
								})
							),
						// ── the pool: the library grid in picking mode ──
						//
						// Same tiles, same thumbnails, same source as 壁纸库. A second
						// renderer here would be a second place for the poster / video /
						// web branches to drift apart.
						allEntries.length === 0
							? h("div", { className: "easy-set-empty", key: "poolempty" },
								"还没有可选的壁纸，先去下面扫描。")
							: h("div", { className: "easy-rot-grid", key: "pool" },
								allEntries.map((entry) => {
									const key = entryKey(entry);
									const at = draftItems.indexOf(key);
									return h("button", {
										type: "button",
										key: entry.token,
										className: "easy-wall-tile" + (at === -1 ? "" : " is-picked"),
										title: entry.name + "\n点击加入或移出，顺序按点击先后",
										"aria-pressed": at === -1 ? "false" : "true",
										onClick: () => toggleItem(key)
									},
										wallShot(entry),
										at === -1 ? null : h("span", { className: "easy-rot-badge" }, String(at + 1)),
										h("span", { className: "easy-wall-name" }, entry.name)
									);
								})
							),
						// One footer for both modes. The old split existed only because the
						// empty-list warning had been written twice, once per branch — and
						// the 新建 branch could therefore offer 保存 over an empty selection,
						// which editRotations then rejected with a sentence in the note
						// line. The button is disabled now and the reason is already on
						// screen.
						h("div", { className: "easy-rot-panelfoot", key: "foot" },
							h("span", {},
								draftItems.length === 0
									? "至少选一张壁纸。"
									: draftItems.length + " 张 · " + (draftIsNew
										? "新建后立刻成为当前列表。"
										: "按点选先后播放。")),
							h("button", { type: "button", className: "easy-set-reset", onClick: () => setRotDraft(null) }, "取消"),
							h("button", {
								type: "button",
								className: "easy-set-action is-primary",
								// A picked list is the only mode that can be empty. A stored
								// all-mode list (legacy or hand-edited) has no items by design
								// and must still be saveable.
								disabled: draftMode === "picked" && draftItems.length === 0,
								onClick: saveDraft
							}, "保存")
						)
					),

					h("div", { className: "easy-sep" }, ""),
					// Turning rotation on while the picture is cleared is the same
					// override as picking a tile: the user is asking for wallpapers
					// again. Releasing both holds here keeps 「已关闭」 from staying
					// on screen while the switch reads as on.
					h("div", { className: "easy-row" + (cfg.rotate ? "" : " is-off") },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-rowtitle" }, h("span", { className: "easy-rowlabel" }, "自动轮播")),
							h("div", { className: "easy-rowdesc" }, "按间隔在当前列表里换壁纸。")
						),
						h("button", {
							type: "button",
							className: "easy-sw" + (cfg.rotate ? " is-on" : ""),
							role: "switch",
							"aria-checked": cfg.rotate ? "true" : "false",
							"aria-label": "自动轮播",
							onClick: () => persist(cfg.rotate
								? { rotate: false }
								: { rotate: true, stopped: false, paused: false })
						},
							h("span", { className: "track", key: "t" },
								h("span", { className: "dot", key: "d" })
							)
						)
					),

					// ── the folded state ──
					//
					// With rotation off, the eight rows below used to vanish and
					// the card lost ~330px in one frame. That is a layout jump
					// under the cursor, and it also hid the settings entirely:
					// a reader could not see what they had configured without
					// switching rotation on. One summary line now stands in for
					// the block, ABOVE the fold, so the switch that caused the
					// change never moves.
					cfg.rotate ? null : h("div", { className: "easy-rot-summary", key: "rotsum" },
						h("span", { className: "easy-rot-summarytext" },
							"轮播已关闭 · " + (activeList.mode === "all" ? "全部壁纸" : activeList.name) +
							" · 每 " + intervalLabel + " · " + advanceLabel + " · " + playLabel + " · " + fxLabel),
						h("button", {
							type: "button",
							className: "easy-set-reset",
							title: "开启自动轮播并展开这些设置",
							onClick: () => persist({ rotate: true, stopped: false, paused: false })
						}, "展开")
					),

					// ── order + advance, on one line ──
					//
					// Both are two-chip groups about "which one comes next", and
					// separated they cost two full rows, two labels and two
					// descriptions to say one thing. One row, two chip tracks, one
					// sentence covering both.
					cfg.rotate ? h("div", { className: "easy-row" },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-rowtitle" },
								h("span", { className: "easy-rowlabel" }, "顺序与推进")
							),
							h("div", { className: "easy-rowdesc" },
								(shown.play === "shuffle"
									? "洗牌发完一轮再重洗，同一张不连着出现。"
									: "按列表顺序到底回到开头。")
								+ advanceDesc)
						),
						h("div", { className: "easy-choice is-inline" },
							[["seq", "顺序"], ["shuffle", "随机"]].map(([value, label]) =>
								h("button", {
									key: value,
									type: "button",
									className: "easy-choice-btn" + (shown.play === value ? " is-on" : ""),
									"aria-pressed": shown.play === value ? "true" : "false",
									onClick: () => setTuning({ play: value })
								}, label))
						),
						h("div", { className: "easy-choice is-inline" },
							[["time", "按时间"], ["onEnd", "播完就换"]].map(([value, label]) =>
								h("button", {
									key: value,
									type: "button",
									className: "easy-choice-btn" + (shown.advance === value ? " is-on" : ""),
									"aria-pressed": shown.advance === value ? "true" : "false",
									title: value === "onEnd" ? "视频播完就换；图片与网页壁纸仍按间隔切换" : "到点就换下一张",
									onClick: () => setTuning({ advance: value })
								}, label))
						)
					) : null,

					// ── cadence: interval, transition, duration ──
					//
					// These were three rows and two hairlines — 切换间隔 (seven chips),
					// 过渡 (seven chips), 过渡时长 (a slider) — each with a label line and
					// its own description. Three labels, four descriptions and two rules
					// to state two facts: "when does it change" and "how does it change".
					//
					// They are one block now, and the label sits IN the control's line
					// instead of above it: a chip track does not need a line of its own for
					// a four-character name, and that freed line — three times over — is
					// the whole saving. Nothing was hidden: both descriptions are still on
					// screen, the duration's range moved into the transition's sentence
					// (see fxDesc), and every chip is still here.
					//
					// Seven fixed interval steps rather than the 0.9.4 slider. A stored
					// value that is not one of them is kept and shown as 「自定义」 —
					// retiming someone's schedule without a click would be a silent change
					// of behaviour.
					cfg.rotate ? h("div", { className: "easy-tune", key: "cadence" },
						h("div", { className: "easy-tuneline" },
							h("span", { className: "easy-tunename" },
								"切换间隔",
								h("span", {
									className: "easy-tuneval" + (INTERVAL_STEPS.indexOf(shown.interval) === -1 ? " is-custom" : "")
								}, intervalLabel)),
							h("div", { className: "easy-choice easy-choice-wrap" },
								INTERVAL_STEPS.map((secs) =>
									h("button", {
										key: String(secs),
										type: "button",
										className: "easy-choice-btn" + (shown.interval === secs ? " is-on" : ""),
										"aria-pressed": shown.interval === secs ? "true" : "false",
										onClick: () => setTuning({ interval: secs })
									}, secs >= 60 ? (secs / 60) + " 分" : secs + " 秒"))
							)
						),
						h("div", { className: "easy-rowdesc" },
							shown.advance === "onEnd" ? "图片按这个间隔切；视频播完才换。" : "到点就换下一张。"),
						h("div", { className: "easy-tuneline", key: "fx" },
							h("span", { className: "easy-tunename" }, "过渡",
								h("span", { className: "easy-tuneval" }, fxLabel)),
							h("div", { className: "easy-choice easy-choice-wrap" },
								FX_LIST.map((value) =>
									h("button", {
										key: value,
										type: "button",
										className: "easy-choice-btn" + (shown.fx === value ? " is-on" : ""),
										"aria-pressed": shown.fx === value ? "true" : "false",
										onClick: () => setTuning({ fx: value })
									}, FX_LABELS[value]))
							)
						),
						h("div", { className: "easy-rowdesc" }, fxDesc),
						// 硬切 is 0 ms, so the duration control is disabled rather than
						// hidden: hiding it makes the block jump every time the user compares
						// 硬切 against the others, and the value is kept in storage so
						// switching back restores it.
						h("div", {
							className: "easy-tuneline is-ms" + (shown.fx === "cut" ? " is-off" : ""),
							key: "ms"
						},
							h("span", { className: "easy-tunename" }, "过渡时长",
								h("span", { className: "easy-tuneval" },
									shown.fx === "cut" ? "0 毫秒（硬切）" : fxMsLabel)),
							h("input", {
								className: "easy-range",
								type: "range",
								min: 500, max: 5000, step: 100,
								disabled: shown.fx === "cut",
								"aria-disabled": shown.fx === "cut" ? "true" : "false",
								value: fxMsValue,
								"aria-label": "过渡时长",
								onChange: (event) => setTuning({ fxMs: Number(event.target.value) })
							})
						)
					) : null,
					// 过渡性能 and 叠化底色 are both conditional, and both used to
					// be REMOVED from the tree when their condition failed. That
					// made the card shrink under the cursor every time the user
					// tried the neighbouring option, so the next click landed on
					// whatever had slid up. They stay in place now and go
					// `.is-off` + `disabled`: the row keeps its height, and the
					// description still explains why it is inert.
					cfg.rotate ? h("div", { className: "easy-row" + (shown.fx === "cut" ? " is-off" : "") },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-rowtitle" }, h("span", { className: "easy-rowlabel" }, "过渡性能")),
							h("div", { className: "easy-rowdesc" },
								shown.fx === "cut"
									? "硬切没有过渡帧，这一项不起作用。"
									: shown.fxPerf === "quality"
										? "两张同时在动，最顺；视频会多解一路码。"
										: "旧画面定格再淡出，不双解码。")
						),
						h("div", { className: "easy-choice is-inline" },
							[["perf", "性能"], ["quality", "效果"]].map(([value, label]) =>
								h("button", {
									key: value,
									type: "button",
									className: "easy-choice-btn" + (shown.fxPerf === value ? " is-on" : ""),
									"aria-pressed": shown.fxPerf === value ? "true" : "false",
									disabled: shown.fx === "cut",
									title: value === "quality" ? "效果优先：两张同时渲染" : "性能优先：旧画面定格后再淡出",
									onClick: () => setTuning({ fxPerf: value })
								}, label))
						)
					) : null,
					// 叠化's colour. `page` is not a colour at all: both layers go
					// transparent and the app itself shows through.
					cfg.rotate ? h("div", { className: "easy-row" + (shown.fx === "dip" ? "" : " is-off") },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-rowtitle" }, h("span", { className: "easy-rowlabel" }, "叠化底色")),
							h("div", { className: "easy-rowdesc" },
								shown.fx !== "dip"
									? "只有「叠化」用得到这一项。"
									: shown.fxBase === "page"
										? "两层都淡到透明，露出应用底色。"
										: "两层之间过一层纯色，避免硬碰硬。")
						),
						h("div", { className: "easy-choice is-inline" },
							[["black", "黑"], ["white", "白"], ["page", "应用底色"]].map(([value, label]) =>
								h("button", {
									key: value,
									type: "button",
									className: "easy-choice-btn" + (shown.fxBase === value ? " is-on" : ""),
									"aria-pressed": shown.fxBase === value ? "true" : "false",
									disabled: shown.fx !== "dip",
									onClick: () => setTuning({ fxBase: value })
								}, label))
						)
					) : null,

					// ── 触发与性能 moved out ──
					//
					// These five rows now live on the 播放 tab, under one heading.
					// They were split across two tabs and, worse, two of them were
					// rendered TWICE: `pauseBlur` and `pauseSleep` appeared here
					// (guarded by `cfg.rotate`, so only while rotation was on) and
					// again on 播放 (always). Two switches for one key, one of which
					// vanished when rotation was switched off — which reads as "my
					// setting was reset" when it is only hiding.
					//
					// Deleting them here is therefore a bug fix, not a relocation.
					// Nothing about their storage changed: see `WALL_DEFAULTS`,
					// where all five keys keep their values and defaults.
					// A `picked` list with dead members is worth a line here even
					// while rotation is off: the user opens this panel to fix exactly
					// that, and waiting until the next tick to mention it wastes a
					// scan cycle.
					cfg.rotate === false && resolved.missing.length > 0
						? h("div", { className: "easy-sec-foot is-error" },
							resolved.missing.length + " 项在当前列表里已失效，会被跳过。")
						: null,
					h("div", { className: "easy-sec-foot" },
						"手动点选的壁纸会立刻生效；下一次轮播从它之后继续。清除画面不会删掉列表。")
				);

				// ── the resource library, as three stacked segments ──
				//
				// 0.11.2 merged 壁纸来源 + WE 资源 + 选择壁纸 into one card. Three
				// headings became one, and the two source controls became a segment
				// separated by a rule — they are the same question ("what files are
				// on offer?") answered by two providers.
				//
				// 「选择壁纸」 is now the GRID's own label (壁纸库), not the card's.
				// The card is 壁纸资源库: the sources and the picker are one place,
				// so naming the card after the picker would hide the sources.
				const libraryCard = h("section", { className: "easy-sec", key: "lib" },
					h("div", { className: "easy-sec-head" },
						h("span", { className: "easy-sec-title" }, "壁纸资源库"),
						h("span", { className: "easy-sec-en" }, "LIBRARY"),
						h("span", { className: "easy-sec-note" },
							visibleListEntries.length + " 个文件"
							+ (weOn ? (we.scanned ? " · WE " + visibleWeEntries.length : " · WE 待扫描") : ""))
					),

					// ── segment 1: the local folder ──
					h("div", { className: "easy-wall-dir" },
						h("input", {
							className: "easy-text",
							type: "text",
							value: dirDraft,
							placeholder: "例如 D:\\\\Pictures\\\\Wallpapers（输入后按回车扫描）",
							"aria-label": "壁纸文件夹路径",
							onChange: (event) => setDirDraft(event.target.value),
							onKeyDown: (event) => { if (event.key === "Enter") scan(dirDraft.trim()); }
						}),
						picker === null ? null : h("button", {
							type: "button",
							className: "easy-set-reset",
							disabled: busy,
							onClick: browse
						}, "浏览…"),
						h("button", {
							type: "button",
							className: "easy-set-action",
							disabled: busy || (list.entries.length === 0 && cfg.dir === "" && dirDraft === ""),
							title: "清空已选择的本地文件夹，以及从它扫描出的壁纸",
							onClick: clearFolder
						}, "清空"),
						h("button", {
							type: "button",
							key: "on",
							className: "easy-sw" + (cfg.enabled ? " is-on" : ""),
							role: "switch",
							"aria-checked": cfg.enabled ? "true" : "false",
							"aria-label": "启用壁纸",
							title: cfg.enabled ? "壁纸已启用；关掉会立刻移除图层并还原页面底色" : "壁纸已关闭",
							onClick: () => persist({ enabled: !cfg.enabled })
						},
							h("span", { className: "track", key: "t" },
								h("span", { className: "dot", key: "d" })
							)
						)
					),
					h("div", { className: "easy-sec-foot" }, note === "" ? "" : note),
					list.problems.length > 0
						? h("div", { className: "easy-sec-foot is-error" }, list.problems.join("；"))
						: null,

					h("div", { className: "easy-sep" }, ""),

					// ── segment 2: Wallpaper Engine ──
					h("div", { className: "easy-row" + (weOn ? "" : " is-off") },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-rowtitle" },
								h("span", { className: "easy-rowlabel" }, "Wallpaper Engine 资源"),
								h("span", { className: "easy-rowen" }, "WE")
							),
							h("div", { className: "easy-rowdesc" },
								"扫描本机 Steam 库里的 WE 项目，与上面的文件夹合并成一个列表。")
						),
						h("button", {
							type: "button",
							key: "we",
							className: "easy-sw" + (weOn ? " is-on" : ""),
							role: "switch",
							"aria-checked": weOn ? "true" : "false",
							"aria-label": "启用 Wallpaper Engine 资源",
							onClick: () => persist({ we: !weOn })
						},
							h("span", { className: "track", key: "t" },
								h("span", { className: "dot", key: "d" })
							)
						)
					),
					weOn
						? h("div", { className: "easy-wall-dir" },
							h("button", {
								type: "button",
								className: "easy-set-action",
								disabled: weBusy,
								onClick: scanWe
							}, weBusy ? "扫描中…" : (we.scanned ? "重新扫描" : "扫描本机")),
							h("button", {
								type: "button",
								className: "easy-set-reset",
								disabled: weBusy || we.entries.length === 0,
								title: "清空已扫描到的 Wallpaper Engine 壁纸，不影响本地文件夹",
								onClick: clearWe
							}, "清空")
						)
						: null,
					weOn && we.scanned && visibleWeEntries.length > 0
						? h("div", { className: "easy-sec-foot" },
							["官方", "我的", "工坊"].map((group) => {
								const n = visibleWeEntries.filter((e) => e.group === group).length;
								return n === 0 ? null : h("span", { key: group }, group + " " + n + " 个　");
							})
						)
						: null,
					weOn && we.scanned
						? h("div", { className: "easy-sec-foot" },
							"scene 型需要 WE 自己的实时渲染器，无法在这里播放，已跳过；视频型与网页型可用。")
						: null,
					weOn && we.scanned && visibleWeEntries.some((e) => e.kind === "web")
						? h("div", { className: "easy-sec-foot" },
							"网页型是独立页面，循环由项目脚本决定；依赖 WE 宿主接口的项目会停在首帧。")
						: null,
					weOn && we.problems.length > 0
						? h("div", { className: "easy-sec-foot is-error" }, we.problems.join("；"))
						: null,
					weOn && !we.scanned
						? h("div", { className: "easy-sec-foot" }, "点「扫描本机」查找 Steam 库中的资源。")
						: null,

					// ── segment 3: the grid (壁纸库) ──
					h("div", { className: "easy-sep" }, ""),
					h("div", { className: "easy-rowmain" },
						h("div", { className: "easy-rowtitle" },
							h("span", { className: "easy-rowlabel" }, "壁纸库"),
							h("span", { className: "easy-rowval" },
								allEntries.length === 0 ? "空" : allEntries.length + " 张")
						)
					),
					hiddenCount > 0
						? h("div", { className: "easy-wall-hiddenrow" },
							h("span", { className: "easy-wall-hiddennote" }, "已移除 " + hiddenCount + " 张"),
							h("button", {
								type: "button",
								className: "easy-set-reset",
								title: "恢复所有从壁纸库移除的壁纸；磁盘文件从未被删除",
								onClick: restoreWallHidden
							}, "恢复已移除")
						)
						: null,
					allEntries.length === 0
						? h("div", { className: "easy-set-empty" },
							hiddenCount > 0
								? "壁纸库中的壁纸已全部被移除，点「恢复已移除」找回。"
								: "还没有可选的壁纸，先在上面填路径或开启 WE 资源。")
						: h("div", { className: "easy-wall-grid" },
							allEntries.map((entry) => {
								const isPlaying = currentEntry !== null && currentEntry.token === entry.token;
								const isCursor = cursor === entry.token;
								return h("div", { className: "easy-wall-cell", key: entry.token },
									h("button", {
										type: "button",
										className: "easy-wall-tile"
											+ (isPlaying ? " is-on" : "")
											+ (isCursor && !isPlaying ? " is-cursor" : ""),
										title: (entry.origin === "we"
											? entry.name + "　·　" + entry.group + "　·　" + entry.kind
											: entry.name) + "\\n单击选中，双击直接播放",
										// Single click only moves the cursor. Committing is a
										// separate, deliberate act (the 选择 button or a
										// double click), so a stray click during browsing
										// cannot swap the wallpaper.
										onClick: () => setCursor(entry.token),
										// A double click means "play this one". Safe despite
										// firing two `onClick`s first: `setCursor` is
										// idempotent and `choose` returns early for the entry
										// that is already playing.
										onDoubleClick: () => choose(entry),
										"aria-pressed": isPlaying ? "true" : "false"
									},
										// The one thumbnail renderer, shared with the list editor's
										// pool. See wallShot() above.
										wallShot(entry),
										h("span", { className: "easy-wall-name" }, entry.name),
										isPlaying ? h("span", { className: "easy-wall-live" }, "播放中") : null
									),
									h("button", {
										type: "button",
										className: "easy-wall-remove",
										title: "从壁纸库移除（不会删除磁盘文件）",
										"aria-label": "从壁纸库移除 " + entry.name,
										onClick: (event) => {
											event.stopPropagation();
											removeWallEntry(entry);
										}
									})
								);
							})
						),
					h("div", { className: "easy-wall-commit" },
						h("span", { className: "easy-wall-commitname" },
							cursorEntry === null ? "先点一张壁纸" : cursorEntry.name),
						h("button", {
							type: "button",
							className: "easy-set-action is-primary",
							disabled: cursorEntry === null || (cfg.current === cursorEntry.token && cfg.enabled === true),
							onClick: () => choose(cursorEntry)
						}, cursorEntry !== null && cfg.current === cursorEntry.token && cfg.enabled === true ? "已选择" : "选择")
					)
				);

				// ── the library sub-view ──
				//
				// A bar plus the library card, nothing else. The 返回 bar sits at
				// the top so it cannot be scrolled away from: the view exists to
				// be left again.
				const libraryView = h("div", { className: "easy-wall" },
					h("div", { className: "easy-wall-backbar", key: "back" },
						h("button", {
							type: "button",
							className: "easy-set-reset",
							title: "回到壁纸状态",
							onClick: () => {
								// Uncommitted cursor is reset to what is actually
								// playing. Leaving the ring on a tile that was
								// browsed but never committed would make the next
								// visit show 「环在这儿，画面在那儿」 — the exact
								// inconsistency 0.9.x fixed for the commit button.
								setCursor(cfg.current || "");
								setNote(hasWall ? "" : "还没有选壁纸。");
								setView("status");
							}
						}, "← 返回"),
						h("span", { className: "easy-wall-backlabel" }, "壁纸资源库")
					),
					libraryCard
				);

				// ── the page footer ──
				//
				// Last in the panel, never sticky: the panel itself scrolls, and
				// a bar pinned to its bottom would eat 40px of every screen and
				// cover the last row. A reset is not a frequent action.
				//
				// The scope line is not decoration — it is the whole guard,
				// because the button fires immediately. It names what goes back
				// to default and, in the same breath, what does not.
				const resetFoot = h("div", { className: "easy-tabfoot", key: "reset" },
					h("span", { className: "easy-tabfoottext" },
						footNote === ""
							? "只重置这一页：壁纸开关、轮播与过渡。文件夹、自建列表和外观不动。"
							: footNote),
					h("button", {
						type: "button",
						className: "easy-set-reset",
						title: "把「壁纸」这一页的设置恢复为默认值；不动文件夹路径、轮播列表、外观与声音",
						onClick: resetPage
					}, "恢复默认")
				);

				// ── the default view ──
				const statusView = h("div", { className: "easy-wall" },
					statusCard,
					rotSection,
					libraryCard,
					resetFoot
				);

				return view === "library" ? libraryView : statusView;
			};
		}

		// ── the playback panel ───────────────────────────────
		// Everything about how the wallpaper *moves and renders*, split out of
		// the wallpaper tab in 0.9.0. The split follows one question: the 壁纸
		// tab answers "which file", this one answers "how is it drawn and
		// played". The source sections stayed behind, so neither tab has to be
		// scrolled past the other's controls.
		//
		// It owns the same `easy-wallpaper` record as the wallpaper tab and
		// writes through the same `emitCfg()` bus, so a change here reaches the
		// runtime by exactly the path a change there does.
		//
		// 0.11.2 moved two blocks here from the wallpaper tab: 声音 and
		// 触发与性能. Both answer "how is it played", not "which file", so they
		// belong on this side of the split — and 声音 needed a runtime snapshot
		// (`audioOn`), which the parent already polls once a second for the
		// status card. That snapshot is passed in as `live` rather than having
		// this panel start a second timer: two pollers would drift, and the
		// 「待点击开启」 note is only honest if both tabs read the same value.
		function buildPlaybackPanel(React, subscribe) {
			const h = React.createElement;

			// cover / contain / fill are CSS keywords, not user-facing names.
			// The keyword is kept as the stored value so an existing config keeps
			// working and the runtime needs no translation table.
			const FIT_MODES = [
				{ value: "cover", label: "铺满", hint: "等比放大到铺满窗口，超出部分裁掉" },
				{ value: "contain", label: "完整", hint: "等比缩到完整可见，空出的地方留底色" },
				{ value: "fill", label: "拉伸", hint: "不保持比例，拉伸到正好填满窗口" }
			];
			const AA_MODES = [
				{ value: "none", label: "无" },
				{ value: "msaa2", label: "MSAA ×2" },
				{ value: "msaa4", label: "MSAA ×4" },
				{ value: "msaa8", label: "MSAA ×8" }
			];

			return function PlaybackPanel(props) {
				const live = props === null || props === undefined || props.live === undefined ? null : props.live;
				const [cfg, setCfg] = React.useState(() => {
					const stored = readJson(WALL_KEY);
					return wallConfigFrom(stored);
				});

				// The panel is a second writer of the same record, so it must
				// re-read on the hub's bus — otherwise a slider dragged here would
				// stay stale after the wallpaper tab changed the same value.
				React.useEffect(() => subscribe(() => {
					const stored = readJson(WALL_KEY);
					if (stored !== null) setCfg(wallConfigFrom(stored));
				}), []);
				React.useEffect(() => {
					if (typeof WALL.preload === "function") WALL.preload();
				}, []);

				const persist = (patch) => {
					const next = { ...cfg, ...patch };
					setCfg(next);
					writeJson(WALL_KEY, next);
					emitCfg();
				};

				// A switch flip, plus the one edge this page owns: turning
				// 播放视频声音 ON while the volume is at 0 lifts it to 100.
				//
				// Only an exact 0 counts. 0% is the default (the switch ships off),
				// and at 0% the slider means 「silent」, which the switch already
				// says — so 0 is a reliable "never set" sentinel and no extra
				// 「initialised」 flag is needed. A user who deliberately dialled to 0
				// and then cycled the switch will be lifted to 100; that is the
				// documented trade, and it is predictable, which a hidden flag is
				// not.
				const flipPatch = (key) => {
					const next = { [key]: !cfg[key] };
					if (key === "sound" && next.sound === true && Number(cfg.volume) === 0) next.volume = 100;
					return next;
				};

				// This page's own reset: `WALL_TAB_SCOPE.playback`, all of it.
				// `sound` is included even though its default is 静音 — leaving
				// the audio on after 「恢复默认」 would be the one promise the
				// button did not keep. The wallpaper-side keys (the switch, the
				// rotation values, the folder) are not in this scope and the
				// patch cannot reach them.
				const [footNote, setFootNote] = React.useState("");
				const resetPage = () => {
					persist(resetPatch("playback"));
					setFootNote("已恢复默认。");
				};

				// One line per slider: label, track, value — then the sentence.
				//
				// The old shape stacked three blocks (title, description, track)
				// inside a two-column grid: about 66px each, and the value sat at
				// the row's right edge, vertically centred against a three-line
				// box while the track stopped short of it. Putting the track on
				// the label's line is worth 14px per slider and fixes that
				// alignment in the same move — the value now sits on the label's
				// baseline and the track gets the column's full width.
				//
				// The description keeps a line of its own. Hiding reasons behind a
				// hover was rejected twice for this console; shortening them was
				// accepted, hiding them was not.
				const slider = (label, key, min, max, step, unit, hint) => h("div", { className: "easy-row is-inline", key: key },
					h("div", { className: "easy-rowmain" },
						h("div", { className: "easy-sliderhead" },
							h("span", { className: "easy-rowlabel" }, label),
							h("input", {
								className: "easy-range",
								type: "range",
								min, max, step,
								value: cfg[key],
								"aria-label": label,
								onChange: (event) => persist({ [key]: Number(event.target.value) })
							}),
							h("span", {
								className: "easy-sliderval" + (cfg[key] === WALL_DEFAULTS[key] ? "" : " is-custom")
							}, String(cfg[key]) + unit)
						),
						hint === undefined ? null : h("div", { className: "easy-rowdesc" }, hint)
					)
				);

				const toggle = (label, key, desc) => h("div", { className: "easy-row" + (cfg[key] ? "" : " is-off"), key: key },
					h("div", { className: "easy-rowmain" },
						h("div", { className: "easy-rowtitle" }, h("span", { className: "easy-rowlabel" }, label)),
						desc === undefined ? null : h("div", { className: "easy-rowdesc" }, desc)
					),
					h("button", {
						type: "button",
						className: "easy-sw" + (cfg[key] ? " is-on" : ""),
						role: "switch",
						"aria-checked": cfg[key] ? "true" : "false",
						"aria-label": label,
						onClick: () => persist(flipPatch(key))
					},
						h("span", { className: "track", key: "t" },
							h("span", { className: "dot", key: "d" })
						)
					)
				);

				// The three canvas knobs only do anything together, so the
				// section states which path is live instead of leaving the user to
				// guess why a 60fps setting changed nothing on a 25fps video.
				const canvasOn = cfg.fps !== WALL_DEFAULTS.fps
					|| cfg.aa !== WALL_DEFAULTS.aa
					|| cfg.quality !== WALL_DEFAULTS.quality;

				return h("div", { className: "easy-wall" },
					// ── appearance ──
					// Six sibling parameters on the same 0–200% scale: two per
					// row. Stacked they were 492px of this tab — the single
					// biggest block on the page — and the order carried no
					// meaning. `.easy-grid2` drops to one column on its own once
					// a column would be narrower than 200px.
					h("section", { className: "easy-sec", key: "look" },
						h("div", { className: "easy-sec-head" },
							h("span", { className: "easy-sec-title" }, "壁纸外观"),
							h("span", { className: "easy-sec-en" }, "LOOK"),
							h("span", { className: "easy-sec-note" }, cfg.enabled ? "生效中" : "已关闭")
						),
						h("div", { className: "easy-grid2", key: "lookgrid" },
							slider("透明度", "opacity", 0, 100, 5, "%", "壁纸本身的透明度；风格底板还会再叠一层。"),
							slider("模糊", "blur", 0, 60, 1, "px", "模糊后文字更好读，代价是细节变少。"),
							slider("暗化", "dim", 0, 100, 5, "%", "盖一层黑色遮罩，不影响风格底板。"),
							slider("亮度", "brightness", 0, 200, 5, "%", "100% 为原始亮度，往下压暗、往上提亮。"),
							slider("对比度", "contrast", 0, 200, 5, "%", "100% 为原样，调低发灰、调高更硬。"),
							slider("饱和度", "saturate", 0, 200, 5, "%", "0% 是黑白，100% 原样，往上更艳。")
						),
					),

					// ── fit + position ──
					h("section", { className: "easy-sec", key: "fit" },
						h("div", { className: "easy-sec-head" },
							h("span", { className: "easy-sec-title" }, "填充与位置"),
							h("span", { className: "easy-sec-en" }, "FIT"),
							h("span", { className: "easy-sec-note" },
								(FIT_MODES.find((mode) => mode.value === cfg.fit) || FIT_MODES[0]).label)
						),
						// 填充方式 is a three-chip group, so it sits beside its
						// label like every other short control. The mode's hint
						// was previously repeated twice — once on the button's
						// `title` and once as a section footnote — and now lives
						// only in the row description.
						h("div", { className: "easy-row", key: "fitrow" },
							h("div", { className: "easy-rowmain" },
								h("div", { className: "easy-rowtitle" }, h("span", { className: "easy-rowlabel" }, "填充方式")),
								h("div", { className: "easy-rowdesc" },
									(FIT_MODES.find((mode) => mode.value === cfg.fit) || FIT_MODES[0]).hint + "。")
							),
							h("div", { className: "easy-choice is-inline" },
								FIT_MODES.map((mode) => h("button", {
									type: "button",
									key: mode.value,
									className: "easy-choice-btn" + (cfg.fit === mode.value ? " is-on" : ""),
									title: mode.hint,
									"aria-pressed": cfg.fit === mode.value ? "true" : "false",
									onClick: () => persist({ fit: mode.value })
								}, mode.label))
							)
						),
						h("div", { className: "easy-grid2", key: "posgrid" },
							slider("水平位置", "posX", 0, 100, 1, "%"),
							slider("垂直位置", "posY", 0, 100, 1, "%"),
							slider("画面缩放", "scale", 50, 200, 5, "%", "100% 为原尺寸；调大等于推近并裁掉四周。")
						)
					),

					// ── playback + performance ──
					h("section", { className: "easy-sec", key: "perf" },
						h("div", { className: "easy-sec-head" },
							h("span", { className: "easy-sec-title" }, "播放与性能"),
							h("span", { className: "easy-sec-en" }, "PLAYBACK & PERF"),
							h("span", { className: "easy-sec-note" }, canvasOn ? "画布渲染" : "原生渲染")
						),
						h("div", { className: "easy-grid2", key: "perfgrid" },
							slider("播放速度", "speed", 10, 200, 5, "%", "视频倍率，只对视频有效。"),
							slider("帧率", "fps", 10, 60, 1, " 帧", "画布渲染的重绘上限。调低省电。"),
							slider("品质", "quality", 50, 150, 5, "%", "画布分辨率。低于 100% 省性能但会软，高于是超采样。")
						),
						// 抗锯齿 was a three-storey row: title, a sentence, then
						// the chips. The chips are short, so they move beside
						// the label and the sentence takes the ordinary
						// description slot.
						h("div", { className: "easy-row", key: "aa" },
							h("div", { className: "easy-rowmain" },
								h("div", { className: "easy-rowtitle" }, h("span", { className: "easy-rowlabel" }, "抗锯齿")),
								h("div", { className: "easy-rowdesc" },
									"多重采样档位。越高边缘越干净，显卡开销越大；不支持时自动降档。")
							),
							h("div", { className: "easy-choice is-inline" },
								AA_MODES.map((mode) => h("button", {
									type: "button",
									key: mode.value,
									className: "easy-choice-btn" + (cfg.aa === mode.value ? " is-on" : ""),
									"aria-pressed": cfg.aa === mode.value ? "true" : "false",
									onClick: () => persist({ aa: mode.value })
								}, mode.label))
							)
						),
						h("div", { className: "easy-sec-foot" },
							canvasOn
								? "帧率、抗锯齿、品质三项只要有任意一项不是默认值，壁纸就会改走画布渲染；画面缩放、位置与滤镜在两种路径下都生效。"
								: "帧率、抗锯齿、品质三项都在默认值时走浏览器的原生合成，开销最低。改动其中任意一项会切到画布渲染。")
					),

					// ── 触发与性能 ──
					//
					// 0.11.2 gathered these rows here from two tabs — and two of
					// them had been rendered TWICE (see the note in the wallpaper
					// panel). 暂停时机 is folded in as this section's four switches
					// rather than as a sub-heading of its own: a heading that only
					// separates four switches from each other costs a line and
					// adds nothing.
					//
					// 0.11.3 removed the three-way 「性能受限时」 policy that used
					// to sit at the bottom of this block. Two of its values
					// duplicated the 其他窗口 switch below and the third could not
					// be verified; see the long note in `WALL_DEFAULTS`. What it
					// promised is now stated plainly by that switch, which is why
					// its copy was rewritten in the same change.
					h("section", { className: "easy-sec", key: "triggers" },
						h("div", { className: "easy-sec-head" },
							h("span", { className: "easy-sec-title" }, "触发与性能"),
							h("span", { className: "easy-sec-en" }, "TRIGGERS & PERF"),
							h("span", { className: "easy-sec-note" },
								[cfg.pauseBlur, cfg.pauseHidden, cfg.pauseSleep].filter(Boolean).length
								+ " / 3 暂停")
						),
						toggle("窗口失焦时暂停", "pauseBlur", "切到其他应用时暂停，切回来继续。"),
						// The one switch that decides "another app covers DSH".
						//
						// 0.11.3 named it after the SIGNAL (被其它窗口遮挡) and
						// explained that two situations report it. 0.12.0 names it
						// after the situation people actually describe, because
						// that is the question they arrive with — and keeps the
						// second half of the signal in the description, where the
						// background-tab case cannot be lost.
						//
						// The default is unchanged and was already right:
						// `WALL_DEFAULTS.pauseHidden === true`. This is a rename,
						// not a behaviour change, so a stored `false` stays `false`
						// — the merge in `configOf()` puts the record over the
						// defaults, which is exactly what keeps an upgrade from
						// quietly turning the switch back on.
						toggle("其他应用程序最大化时", "pauseHidden",
							"其他应用程序最大化或标签页转到后台时暂停。"),
						toggle("显示屏休眠时暂停", "pauseSleep", "显示器休眠或系统挂起时暂停。靠画面刷新停滞判断，不是系统通知。"),
						h("div", { className: "easy-sec-foot" },
							"这几项决定画面什么时候停下。当前状态由播放引擎实际持有的暂停原因决定，不是这里的开关状态。")
					),

					// ── 声音 ──
					//
					// Moved here from the wallpaper tab in 0.11.2: it is a property
					// of playback, not of the library. The note reports what is
					// actually audible, not the stored preference — after a restart
					// the preference is still on while Chromium has not been given a
					// gesture, and 「已开启」 there would be a claim the user cannot
					// act on.
					h("section", { className: "easy-sec", key: "sound" },
						h("div", { className: "easy-sec-head" },
							h("span", { className: "easy-sec-title" }, "声音"),
							h("span", { className: "easy-sec-en" }, "AUDIO"),
							h("span", { className: "easy-sec-note" },
								cfg.sound !== true
									? "静音"
									: (live !== null && live.audioOn === true ? "已开启" : "待点击开启"))
						),
						toggle("播放视频声音", "sound",
							"浏览器只允许静音自动播放，需点一次开启。"),
						// Always rendered, disabled while the sound switch is off.
						// A row that appears and disappears makes the page jump under
						// the pointer; greyed out, it says 「there is a volume, and
						// the sound is off」 — which is true.
						//
						// 0–100 in 1% steps. 100 is the ceiling because
						// `HTMLMediaElement.volume` clamps there; see `applyAudio()`
						// in client.wallpaper.js for why 200% was not built.
						h("div", {
							className: "easy-row is-inline" + (cfg.sound ? "" : " is-off"),
							key: "volume"
						},
							h("div", { className: "easy-rowmain" },
								h("div", { className: "easy-sliderhead" },
									h("span", { className: "easy-rowlabel" }, "音量"),
									h("input", {
										className: "easy-range", type: "range", min: 0, max: 100, step: 1,
										value: cfg.volume,
										disabled: !cfg.sound,
										"aria-label": "音量",
										onChange: (event) => persist({ volume: Number(event.target.value) })
									}),
									h("span", {
										className: "easy-sliderval" + (cfg.volume === WALL_DEFAULTS.volume ? "" : " is-custom")
									}, cfg.volume + "%")
								)
							)
						),
						h("div", { className: "easy-sec-foot" },
							"只有视频壁纸有声音；图片壁纸不适用。")
					),

					// ── the page footer ──
					//
					// Same shape as the 壁纸 page's: last in the panel, never
					// sticky, scope in the sentence beside the button. 8.B means
					// it fires on the first click, so the sentence is the guard.
					h("div", { className: "easy-tabfoot", key: "reset" },
						h("span", { className: "easy-tabfoottext" },
							footNote === ""
								? "只重置这一页：外观、位置、播放、触发与声音。壁纸开关、轮播与文件夹不动。"
								: footNote),
						h("button", {
							type: "button",
							className: "easy-set-reset",
							title: "把「播放」这一页的设置恢复为默认值；不动壁纸开关、轮播列表与文件夹",
							onClick: resetPage
						}, "恢复默认")
					)
				);
			};
		}

		function buildSettingsSection(React, subscribe) {
			const h = React.createElement;
			const WallpaperPanel = buildWallpaperPanel(React, subscribe);
			const PlaybackPanel = buildPlaybackPanel(React, subscribe);

			function SwitchRow(toggle, on, options) {
				const opts = options || {};
				const classes = ["easy-row"];
				if (on) classes.push("is-on"); else classes.push("is-off");
				if (opts.nested) classes.push("is-nested");
				return h("div", { className: classes.join(" "), "data-key": toggle.key },
					h("div", { className: "easy-rowmain", key: "m" },
						h("div", { className: "easy-rowtitle", key: "t" },
							h("span", { className: "easy-rowlabel", key: "l" }, toggle.label),
							h("span", { className: "easy-rowen", key: "e" }, toggle.en)
						),
						toggle.desc === undefined ? null : h("div", { className: "easy-rowdesc", key: "d" }, toggle.desc)
					),
					h("button", {
						type: "button",
						role: "switch",
						key: "sw",
						"aria-checked": on ? "true" : "false",
						"aria-label": toggle.label + " / " + toggle.en,
						disabled: opts.disabled === true,
						className: "easy-sw" + (on ? " is-on" : ""),
						onClick: () => opts.onChange(!on)
					},
						// No text node: the track carries the state, and the accessible
						// name already comes from `aria-label` + `role="switch"`.
						h("span", { className: "track", key: "t" }, h("span", { className: "dot" }))
					)
				);
			}

			function ZoomRow(spec, value, options) {
				const opts = options || {};
				const current = Number(value);
				const fill = Math.max(0, Math.min(100, ((current - spec.min) / (spec.max - spec.min)) * 100));
				// `mixed` means the panels disagree: the row then shows 「混合」
				// reset stays available so it can be put back to one value.
				const mixed = opts.mixed === true;
				const isDefault = !mixed && current === spec.def;
				const onChange = (event) => {
					const next = Number(event.target.value);
					if (opts.onChange) opts.onChange(next);
					else setHubCfg(spec.key, next);
				};
				return h("div", { className: "easy-zoomrow", key: spec.key },
					h("div", { className: "easy-zoomtop", key: "top" },
						h("span", { className: "easy-zoomlabel", key: "l" },
							spec.label,
							spec.en === undefined ? null : h("span", { className: "easy-zoomen2", key: "e" }, " " + spec.en)
						),
						h("span", { className: "easy-zoomval" + (isDefault || mixed ? "" : " is-custom"), key: "v" },
							mixed ? "混合" : current + "%"),
						h("button", {
							type: "button",
							className: "easy-zoomreset",
							key: "r",
							disabled: isDefault,
							title: "回到 " + spec.def + "%",
							onClick: () => {
								if (opts.onChange) opts.onChange(spec.def);
								else setHubCfg(spec.key, spec.def);
							}
						}, "重置")
					),
					h("input", {
						className: "easy-range",
						key: "rng",
						type: "range",
						min: spec.min,
						max: spec.max,
						step: spec.step,
						value: current,
						"aria-label": spec.label,
						style: { "--easy-fill": fill + "%" },
						onChange: onChange
					}),
					spec.desc === undefined ? null : h("div", { className: "easy-rowdesc", key: "d" }, spec.desc)
				);
			}

			function NumRow(field) {
				const current = Number(cfg[field.key]);
				const fill = Math.max(0, Math.min(100, ((current - field.min) / (field.max - field.min)) * 100));
				// Same inline shape as the playback sliders (0.12.0) and the zoom rows
				// (0.13.0): label, track, value on one line. The English tag stays,
				// because every other row in this console carries one.
				return h("div", { className: "easy-row is-nested is-inline", key: field.key },
					h("div", { className: "easy-rowmain", key: "m" },
						h("div", { className: "easy-sliderhead", key: "sh" },
							h("span", { className: "easy-rowlabel", key: "l" }, field.label),
							h("span", { className: "easy-rowen", key: "e" }, field.en),
							h("input", {
								className: "easy-range",
								key: "rng",
								type: "range",
								min: field.min,
								max: field.max,
								step: field.step,
								value: current,
								"aria-label": field.label,
								style: { "--easy-fill": fill + "%" },
								onChange: (event) => setHubCfg(field.key, Number(event.target.value))
							}),
							h("span", {
								className: "easy-sliderval" + (current === field.def ? "" : " is-custom"),
								key: "v"
							}, current + " " + field.unit)
						)
					)
				);
			}

			// 留白高度. Its own renderer rather than `NumRow()` because it has the
			// one thing no other numeric row needs: it can be disabled, and a
			// disabled slider must still SHOW its stored value (the user needs to
			// see what will apply when pinning is switched back on).
			function SCROLL_PAD_ROW() {
				const on = cfg.pinBottom === true;
				const current = Number(cfg[SCROLL_PAD.key]) || 0;
				const fill = Math.max(0, Math.min(100,
					((current - SCROLL_PAD.min) / (SCROLL_PAD.max - SCROLL_PAD.min)) * 100));
				return h("div", { className: "easy-row is-nested is-inline" + (on ? "" : " is-off"), key: SCROLL_PAD.key },
					h("div", { className: "easy-rowmain", key: "m" },
						h("div", { className: "easy-sliderhead", key: "sh" },
							h("span", { className: "easy-rowlabel", key: "l" }, SCROLL_PAD.label),
							h("span", { className: "easy-rowen", key: "e" }, SCROLL_PAD.en),
							h("input", {
								className: "easy-range",
								key: "rng",
								type: "range",
								min: SCROLL_PAD.min,
								max: SCROLL_PAD.max,
								step: SCROLL_PAD.step,
								value: current,
								disabled: !on,
								"aria-label": SCROLL_PAD.label,
								style: { "--easy-fill": fill + "%" },
								onChange: (event) => setHubCfg(SCROLL_PAD.key, Number(event.target.value))
							}),
							h("span", {
								className: "easy-sliderval" + (current === SCROLL_PAD.def ? "" : " is-custom"),
								key: "v"
							}, current + " " + SCROLL_PAD.unit)
						),
						h("div", { className: "easy-rowdesc", key: "d" }, SCROLL_PAD.desc)
					)
				);
			}

		// The generic numeric row: label, English tag, slider, readout, and one
		// line of description. `SCROLL_PAD_ROW` above is the same shape with the
		// one extra state it needs (disabled while pinning is off); every other
		// full-width numeric row can use this one, which is why 对话高度 and
		// 界面不透明度 do not get a renderer each.
		function SpecRow(spec) {
			const stored = Number(cfg[spec.key]);
			const current = isFinite(stored) ? clampSpec(spec, stored) : spec.def;
			const fill = Math.max(0, Math.min(100,
				((current - spec.min) / (spec.max - spec.min)) * 100));
			return h("div", { className: "easy-row is-nested is-inline", key: spec.key },
				h("div", { className: "easy-rowmain", key: "m" },
					h("div", { className: "easy-sliderhead", key: "sh" },
						h("span", { className: "easy-rowlabel", key: "l" }, spec.label),
						h("span", { className: "easy-rowen", key: "e" }, spec.en),
						h("input", {
							className: "easy-range",
							key: "rng",
							type: "range",
							min: spec.min,
							max: spec.max,
							step: spec.step,
							value: current,
							"aria-label": spec.label,
							style: { "--easy-fill": fill + "%" },
							onChange: (event) => setHubCfg(spec.key, Number(event.target.value))
						}),
						h("span", {
							className: "easy-sliderval" + (current === spec.def ? "" : " is-custom"),
							key: "v"
						}, current + " " + spec.unit)
					),
					h("div", { className: "easy-rowdesc", key: "d" }, spec.desc)
				)
			);
		}

		// ── range drag helpers (0.24.2) ──────────────────────────────────
		//
		// 拖动滑杆 was the other half of the settings lag: every `input` event ran
		// `setPersonal()` → read → write → apply → emit, AND the panel then bumped
		// its own state, re-rendering the whole page (the 思考图案 grid included) at
		// drag rate. A drag now paints into the open draft record and commits once,
		// from here.
		//
		// These sit at module scope because the 图案尺寸 slider lives inside
		// `ThinkPanel`, a nested component: a helper closed over the outer
		// component's scope is not visible there.
		const PERSONAL_DRAG = { active: false };

		// The thumb is the browser's; the fill bar and the number are ours, so a
		// drag that no longer re-renders still reads out.
		function paintRangeLive(input, pct, text) {
			if (input === null || input === undefined) return;
			if (input.style !== null && input.style !== undefined && typeof input.style.setProperty === "function") {
				input.style.setProperty("--easy-fill", pct + "%");
			}
			const box = input.parentNode;
			if (box === null || box === undefined || typeof box.querySelector !== "function") return;
			const readout = box.querySelector(".easy-sliderval");
			if (readout !== null && readout !== undefined && text !== undefined) readout.textContent = String(text);
		}

		// One commit per drag. `pointerup` is watched on `window` because a drag is
		// routinely released outside the 16px track; `keyup` covers the keyboard,
		// where no pointer event ever fires. Starting a second drag while one is
		// open (a stray `pointerdown` during the release) must not stack listeners.
		function beginPersonalDrag() {
			if (PERSONAL_DRAG.active === true) return;
			if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
			PERSONAL_DRAG.active = true;
			const finish = () => {
				PERSONAL_DRAG.active = false;
				window.removeEventListener("pointerup", finish, true);
				window.removeEventListener("pointercancel", finish, true);
				window.removeEventListener("keyup", finish, true);
				commitPersonal();
			};
			window.addEventListener("pointerup", finish, true);
			window.addEventListener("pointercancel", finish, true);
			window.addEventListener("keyup", finish, true);
		}

		// ── 个性化: 界面自定义 + 自定义思考 (0.14.0) ────────────
			//
			// Two sections in one panel, and the split is the point: the first changes
			// how EVERY text on screen is drawn, the second changes one row of the chat.
			// They share a page only because both are 「my interface」 preferences and
			// neither belongs to a style pack.
			function PersonalPanel() {
				// `rev` is the re-render trigger. Every control writes through the module
				// level setters, which persist and re-apply; bumping this is what makes
				// the row show the value it just wrote.
				const [rev, setRev] = React.useState(0);
				const bump = () => setRev((value) => value + 1);
				const p = readPersonal();
				// 0.24.2: a drag commits once, so this panel hears about the commit
				// through the config subscription instead of bumping itself on every
				// `input` event — which is what re-rendered the whole page, 思考图案
				// grid included, while a slider moved.
				React.useEffect(() => subscribeCfg(bump), []);
				// Leaving the tab must not drop the value being dragged.
				React.useEffect(() => () => { commitPersonal(); }, []);
				// The two hand-typed numbers keep a DRAFT. Dragging the triangles commits
				// immediately (the request asks for live feedback); typing does not, so a
				// half-typed 「1」 cannot become the value.
				const [draft, setDraft] = React.useState({});
				const [err, setErr] = React.useState({});
				const [note, setNote] = React.useState("");
			
				const commitSpan = (key, raw) => {
					const span = PERSONAL_SPANS[key];
					const text = String(raw === undefined || raw === null ? "" : raw).trim();
					if (text === "") { setErr((e) => ({ ...e, [key]: "填一个数值。" })); return false; }
					const n = Number(text);
					if (!isFinite(n)) { setErr((e) => ({ ...e, [key]: "请填数字。" })); return false; }
					if (n < span.min || n > span.max) {
						setErr((e) => ({ ...e, [key]: "范围 " + span.min + " ~ " + span.max + "。" }));
						return false;
					}
					const next = clampNumber(n, span.min, span.max, span.step);
					setErr((e) => ({ ...e, [key]: "" }));
					setPersonal({ [key]: next });
					setDraft((d) => { const copy = { ...d }; delete copy[key]; return copy; });
					return true;
				};
			
				const nudge = (key, direction) => {
					const span = PERSONAL_SPANS[key];
					const base = p[key] === null ? 0 : p[key];
					const next = clampNumber(base + direction * span.step, span.min, span.max, span.step);
					setPersonal({ [key]: next });
					setDraft((d) => { const copy = { ...d }; delete copy[key]; return copy; });
					setErr((e) => ({ ...e, [key]: "" }));
				};
			
				// One switch + one folded parameter set. The fold is INDEPENDENT of the
				// switch on purpose: the user can open the parameters, set them up, and
				// only then turn the effect on — the other order forces a visible flash of
				// whatever the defaults look like.
				const groupRow = (key, title, en, fields) => {
					const group = p[key];
					const open = p.open[key] === true;
					const toggleOpen = () => {
						setPersonal({ open: { ...p.open, [key]: !open } });
					};
					return h("div", { className: "easy-group", key: key },
						h("div", { className: "easy-row" + (group.on ? "" : " is-off") },
							h("div", { className: "easy-rowmain" },
								h("div", { className: "easy-rowtitle" },
									h("span", { className: "easy-rowlabel" }, title),
									h("span", { className: "easy-rowen" }, en)
								)
							),
							h("button", {
								type: "button",
								className: "easy-chev" + (open ? "" : " is-collapsed"),
								"aria-expanded": open ? "true" : "false",
								"aria-label": title + " 参数",
								title: open ? "收起参数" : "展开参数",
								onClick: toggleOpen
							}, "▾"),
							h("button", {
								type: "button",
								className: "easy-sw" + (group.on ? " is-on" : ""),
								role: "switch",
								"aria-checked": group.on ? "true" : "false",
								"aria-label": title,
								onClick: () => { setPersonalGroup(key, { on: !group.on }); }
							},
								// The dot lives INSIDE the track (0.17.1). It used to be a
								// sibling, which meant its `position: absolute` anchored
								// to whatever ancestor happened to be positioned — see
								// the `.easy-sw` comment for how that put the dot on the
								// label. `SwitchRow` already had this shape; the two now
								// match so the layout cannot drift apart again.
								h("span", { className: "track", key: "t" },
									h("span", { className: "dot", key: "d" })
								)
							)
						),
						open ? h("div", { className: "easy-groupbody" }, fields(group)) : null
					);
				};
			
				const colorRow = (group, label) => h("div", { className: "easy-row is-inline", key: "c" },
					h("div", { className: "easy-rowmain" },
						h("div", { className: "easy-sliderhead" },
							h("span", { className: "easy-rowlabel" }, label),
							h("input", {
								className: "easy-color", type: "color", value: group.color,
								"aria-label": label,
								onChange: (event) => { setPersonalGroup(group.key, { color: event.target.value }); }
							}),
							h("span", { className: "easy-rowval" }, group.color)
						)
					)
				);
			
				const numRow = (group, field, label, min, max, step, unit) => h("div", {
					className: "easy-row is-inline", key: field
				},
					h("div", { className: "easy-rowmain" },
						h("div", { className: "easy-sliderhead" },
							h("span", { className: "easy-rowlabel" }, label),
							h("input", {
								className: "easy-range", type: "range", min: min, max: max, step: step,
								value: group[field], "aria-label": label,
								style: { "--easy-fill": ((Number(group[field]) - min) / (max - min) * 100) + "%" },
								onChange: (event) => {
									setPersonalGroup(group.key, { [field]: Number(event.target.value) });
								}
							}),
							h("span", { className: "easy-sliderval" }, group[field] + unit)
						)
					)
				);
			
				const spanRow = (key) => {
					const span = PERSONAL_SPANS[key];
					const saved = p[key];
					const text = draft[key] === undefined ? (saved === null ? "0" : String(saved)) : draft[key];
					const dirty = draft[key] !== undefined && String(saved === null ? "0" : saved) !== draft[key];
					// `[−][value][+]` is ONE control (0.17.0). The unit moved out of
					// the group — it is a label for the number, not a third button —
					// so `+` sits directly against the box it changes. 保存 and
					// 恢复原生 follow the group instead of splitting it.
					return h("div", { className: "easy-row is-inline", key: key },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-sliderhead" },
								h("span", { className: "easy-rowlabel" }, span.label),
								h("div", { className: "easy-step", key: "step" },
									h("button", {
										type: "button",
										className: "easy-tick",
										"aria-label": span.label + " 减",
										disabled: saved !== null && saved <= span.min,
										onClick: () => nudge(key, -1)
									}, "−"),
									h("input", {
										className: "easy-num" + (err[key] ? " is-error" : ""),
										type: "text",
										inputMode: "decimal",
										value: text,
										"aria-label": span.label,
										onChange: (event) => setDraft((d) => ({ ...d, [key]: event.target.value })),
										onKeyDown: (event) => {
											if (event.key === "Enter") commitSpan(key, text);
											if (event.key === "Escape") {
												setDraft((d) => { const c = { ...d }; delete c[key]; return c; });
												setErr((e) => ({ ...e, [key]: "" }));
											}
										}
									}),
									h("button", {
										type: "button",
										className: "easy-tick",
										"aria-label": span.label + " 加",
										disabled: saved !== null && saved >= span.max,
										onClick: () => nudge(key, 1)
									}, "+")
								),
								h("span", { className: "easy-stepunit" }, span.unit),
								dirty ? h("button", {
									type: "button",
									className: "easy-set-action is-primary",
									onClick: () => commitSpan(key, text)
								}, "保存") : null,
								saved === null ? null : h("button", {
									type: "button",
									className: "easy-zoomreset",
									title: "回到系统原生（不注入任何规则）",
									onClick: () => {
										setPersonal({ [key]: null });
										setDraft((d) => { const c = { ...d }; delete c[key]; return c; });
									}
								}, "恢复原生")
							),
							err[key] ? h("div", { className: "easy-rowdesc is-error" }, err[key]) : null
						)
					);
				};
			
				return h("div", { className: "easy-personal" },
					h(ThinkPanel, { key: "think", onChange: bump }),
					h("section", { className: "easy-sec", key: "read" },
						h("div", { className: "easy-sec-head" },
							h("span", { className: "easy-sec-title" }, "界面自定义"),
							h("span", { className: "easy-sec-en" }, "READABILITY"),
							h("span", { className: "easy-sec-note" },
								p.shadow.on || p.stroke.on || p.glow.on || p.bold.on || p.letter !== null || p.line !== null
									? "已开启" : "系统原生")
						),
						h("div", { className: "easy-sec-rows" },
							// Six settings in a 3x2 grid (0.17.0). Reading order is
							// the order the user thinks in — the four text effects,
							// then the two spacings — and the grid fills
							// row-major, so that order is also the visual order:
							//   阴影 加粗
							//   描边 发光
							//   字间距 行间距
							h("div", { className: "easy-grid3x2", key: "grid" },
								groupRow("shadow", "阴影", "TEXT SHADOW", (g) => [
									colorRow({ ...g, key: "shadow" }, "颜色"),
									numRow({ ...g, key: "shadow" }, "alpha", "不透明度", 0, 100, 1, "%"),
									numRow({ ...g, key: "shadow" }, "blur", "模糊度", 0, 100, 1, "%"),
									numRow({ ...g, key: "shadow" }, "distance", "距离", 0, 20, 1, "px"),
									numRow({ ...g, key: "shadow" }, "angle", "角度", -180, 180, 1, "°")
								]),
								groupRow("bold", "加粗", "BOLD", () => [
									h("div", { className: "easy-sec-foot" }, "把界面内所有文字的字重提到 600。标题原本就是 600，正文从 400 升上来，两者仍然差一档。")
								]),
								groupRow("stroke", "描边", "TEXT STROKE", (g) => [
									colorRow({ ...g, key: "stroke" }, "颜色"),
									numRow({ ...g, key: "stroke" }, "alpha", "不透明度", 0, 100, 1, "%"),
									numRow({ ...g, key: "stroke" }, "width", "粗细", 0, 100, 1, "%")
								]),
								groupRow("glow", "发光", "TEXT GLOW", (g) => [
									colorRow({ ...g, key: "glow" }, "颜色"),
									numRow({ ...g, key: "glow" }, "intensity", "强度", 0, 100, 1, "%"),
									numRow({ ...g, key: "glow" }, "range", "范围", 0, 100, 1, "%")
								]),
								spanRow("letter"),
								spanRow("line")
							),
							h("div", { className: "easy-sec-foot", key: "exempt" },
								"代码块与输入框保持原生，否则缩进与光标会错位。")
						)
					),
					h("div", { className: "easy-tabfoot", key: "reset" },
						h("span", { className: "easy-tabfoottext" },
							note === "" ? "只重置这一页：可读性增强与自定义思考。风格与壁纸不动。" : note),
						h("button", {
							type: "button",
							className: "easy-set-reset",
							title: "把「个性化」这一页恢复为默认值；不动风格、壁纸与全局布局",
							onClick: () => {
								resetPersonal();
								clearThinkSelection();
								applyThink();
								setNote("已恢复默认。");
							}
						}, "恢复默认")
					)
				);
			}
						// ── 自定义思考 ────────────────────────────────────────
			//
			// Two blocks, 思考图案 then 思考文案 (0.16.0).
			//
			// There used to be a third block above them, 思考方案, which bound one
			// pattern pack to one copy pack and let the user switch the pair in
			// one click. It is gone by request. The two halves are now selected
			// independently — each pack store carries its own `activeId` — so the
			// order is simply "the icon, then the words".
			//
			// The capability that was lost is worth stating plainly: a named
			// combination can no longer be recalled in one click. Switching back
			// to a previously used pair means picking each half again.
						function ThinkPanel(props) {
				const onChange = props !== null && props !== undefined && typeof props.onChange === "function"
					? props.onChange : () => {};
				const [rev, setRev] = React.useState(0);
				const bump = () => { setRev((v) => v + 1); onChange(); };
				const [err, setErr] = React.useState("");
				const [busy, setBusy] = React.useState(false);
				const [note, setNote] = React.useState("");
				// Which block's editor is open, and what it is editing. One slot
				// for both blocks, because only one editor can be open and a
				// per-block slot would let two of them open at once.
				//
				//   { block: "patterns" | "copies", id: string }
				//
				// An empty id means "new"; anything else names the record being
				// edited. The draft itself lives in draft, below.
				const [editing, setEditing] = React.useState(null);
				const [draft, setDraft] = React.useState(null);

				const patterns = readPatterns();
				const copies = readCopies();
				const resolved = resolveThink(patterns, copies);
				const size = thinkSize();

				const savePatterns = (next) => { writeJson(THINK_PATTERNS_KEY, next); applyThink(); bump(); };
				const saveCopies = (next) => { writeJson(THINK_COPIES_KEY, next); applyThink(); bump(); };

				const openEditor = (block, id) => {
					setErr("");
					setNote("");
					{
						const list = block === "patterns" ? patterns : copies;
						const field = block === "patterns" ? "items" : "lines";
						const hit = id === "" ? null : list.packs.find((p) => p.id === id);
						setDraft({
							name: hit === null || hit === undefined
								? nextPackName(block === "patterns" ? "图案包" : "文案包", list.packs)
								: hit.name,
							items: hit === null || hit === undefined || !Array.isArray(hit.items) ? [] : hit.items.slice(),
							text: hit === null || hit === undefined || !Array.isArray(hit.lines) ? "" : hit.lines.join("\n"),
							interval: hit === null || hit === undefined ? (block === "patterns" ? 3 : 8) : hit.interval
						});
						void field;
					}
					setEditing({ block, id });
				};
				const closeEditor = () => { setEditing(null); setDraft(null); setErr(""); };
				const setDraftField = (patch) => { setDraft((d) => (d === null ? d : { ...d, ...patch })); };

				// ── 思考图案 ──
				const patternBlock = h("div", { className: "easy-subblock", key: "patterns" },
					h("div", { className: "easy-subhead" },
						h("span", { className: "easy-grouptitle" }, "思考图案"),
						h("span", { className: "easy-groupen" }, "THINKING ICON"),
						h("span", { className: "easy-groupcount" },
							resolved.pattern.native ? "系统原生" : (resolved.pattern.items.length + " 张"))
					),
					h("div", { className: "easy-rot-tools" },
						h("select", {
							className: "easy-rot-select",
							"aria-label": "当前图案包",
							value: resolved.pattern.id,
							onChange: (event) => {
								const result = pickPack(patterns, event.target.value);
								if (result.ok !== true) { setNote(result.error || "选择失败。"); return; }
								savePatterns(result.store);
								setNote("");
							}
						},
							patterns.packs.map((p) => h("option", { key: p.id, value: p.id },
								p.name + (p.native ? "" : " · " + p.items.length + " 张")))
						),
						h("button", { type: "button", className: "easy-set-action",
							onClick: () => openEditor("patterns", "") }, "新建"),
						h("button", { type: "button", className: "easy-set-action",
							disabled: resolved.pattern.native || resolved.pattern.builtin === true,
							onClick: () => openEditor("patterns", resolved.pattern.id) }, "编辑"),
						h("button", { type: "button", className: "easy-set-action",
							disabled: resolved.pattern.native,
							onClick: () => {
								const result = editPacks(readPatterns(), "patterns", {
									kind: "duplicate", id: resolved.pattern.id, newId: thinkId("pk_")
								});
								if (result.ok !== true) { setNote(result.error || "复制失败。"); return; }
								savePatterns(result.store);
								const made = result.store.packs.find((p) => p.id === result.created);
								setNote("已复制为「" + (made === undefined ? "" : made.name) + "」。");
							} }, "复制"),
						h("button", { type: "button", className: "easy-set-reset",
							disabled: resolved.pattern.native || resolved.pattern.builtin === true,
							onClick: () => {
								const target = resolved.pattern;
								const result = editPacks(readPatterns(), "patterns", { kind: "delete", id: target.id });
								if (result.ok !== true) { setNote(result.error || "删除失败。"); return; }
								// `editPacks()` already dropped the selection in this
								// same store when the deleted pack was the active one,
								// so one write leaves record and screen agreeing.
								savePatterns(result.store);
								// The blobs go with the pack. thinkDropImage() was
								// written for this in 0.14.0 and never called, so every
								// deleted pack left its images in IndexedDB forever.
								for (const imageId of target.items) {
									// `thinkDropImage()` already revokes, deletes and
									// bumps the revision. The extra `delete` that used
									// to sit here was dead weight — and, worse, it was
									// a map mutation that did not bump, which is the
									// kind of hole the revision counter cannot see.
									thinkDropImage(imageId);
								}
								applyThink();
								setNote("已删除「" + target.name + "」，" + target.items.length + " 张图片一起清掉。");
							} }, "删除")
					),
					h("div", { className: "easy-sec-foot" },
						"GIF / PNG / WebP，单张 ≤ 20MB，一包最多 60 张。"),
					// The size row stays its own line and stays GLOBAL (decision
					// B.10): it writes `personal.thinkSize`, not a property of any
					// one pack, so folding it into a pack editor would make the
					// same icon render at different sizes depending on which pack
					// happened to be active.
					h("div", { className: "easy-row is-inline" },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-sliderhead" },
								h("span", { className: "easy-rowlabel" }, "尺寸"),
								THINK_SIZES.map((px) => h("button", {
									type: "button",
									key: px,
									className: "easy-chip is-compact" + (size === px ? " is-on" : ""),
									onClick: () => { setPersonal({ thinkSize: px }); }
								}, px + "px")),
								h("input", {
									className: "easy-range", type: "range",
									min: THINK_SIZE_MIN, max: THINK_SIZE_MAX, step: 1, value: size,
									"aria-label": "图案尺寸",
									style: { "--easy-fill": ((size - THINK_SIZE_MIN) / (THINK_SIZE_MAX - THINK_SIZE_MIN) * 100) + "%" },
									onChange: (event) => {
										const next = Number(event.target.value);
										setLivePersonal({ thinkSize: next });
										paintRangeLive(event.target, (next - THINK_SIZE_MIN) / (THINK_SIZE_MAX - THINK_SIZE_MIN) * 100, next + "px");
									},
									onPointerDown: beginPersonalDrag,
									onKeyDown: beginPersonalDrag
								}),
								h("span", { className: "easy-sliderval" }, size + "px")
							)
						)
					),
					err !== "" ? h("div", { className: "easy-rowdesc is-error" }, err) : null,
					editing !== null && editing.block === "patterns" && draft !== null
						? h("div", { className: "easy-rot-panel", key: "patpanel" },
							h("div", { className: "easy-rot-panelhead" },
								h("span", { className: "easy-rot-paneltitle" },
									editing.id === "" ? "新建图案包" : "编辑「" + resolved.pattern.name + "」"),
								h("span", { className: "easy-rot-panelcount" },
									(draft.items === undefined ? 0 : draft.items.length) + " 张")
							),
							h("input", {
								className: "easy-text", type: "text",
								value: draft.name, maxLength: THINK_NAME_MAX,
								placeholder: "图案包名，最多 20 个字",
								"aria-label": "图案包名",
								onChange: (event) => setDraftField({ name: event.target.value })
							}),
							draft.items === undefined || draft.items.length === 0
								? h("div", { className: "easy-set-empty", key: "patempty" },
									"还没有图片。用下面的按钮加几张。")
								: h("div", { className: "easy-rot-picked", key: "patitems" },
									draft.items.map((imageId, at) => h("span", { className: "easy-rot-chip", key: imageId },
										h("span", { className: "easy-rot-chipno" }, String(at + 1)),
										h("span", { className: "easy-rot-chipname", title: imageId },
											thinkUrls.has(imageId) ? "图片 " + (at + 1) : "缺失"),
										h("button", {
											type: "button", className: "easy-rot-chipbtn is-drop",
											title: "移出这一包",
											"aria-label": "移出第 " + (at + 1) + " 张",
											onClick: () => {
												const next = draft.items.slice();
												next.splice(at, 1);
												setDraftField({ items: next });
											}
										}, "✕")
									))
								),
							h("div", { className: "easy-sliderhead" },
								h("label", { className: "easy-set-action" },
									"加入图片",
									h("input", {
										type: "file", accept: "image/gif,image/png,image/webp", multiple: true,
										style: { display: "none" },
										onChange: (event) => {
											const files = Array.from(event.target.files || []);
											event.target.value = "";
											if (files.length === 0) return;
											appendImages(files);
										}
									})
								)
							),
							h("div", { className: "easy-rot-panelfoot" },
								h("span", {}, (draft.items === undefined ? 0 : draft.items.length) + " 张 · 每 " + THINK_INTERVAL + " 秒换一张。"),
								h("button", { type: "button", className: "easy-set-reset", onClick: closeEditor }, "取消"),
								h("button", {
									type: "button", className: "easy-set-action is-primary",
									disabled: draft.items === undefined || draft.items.length === 0,
									onClick: () => {
										const action = editing.id === ""
											? { kind: "create", id: thinkId("pk_"), name: draft.name,
												items: draft.items }
											: { kind: "update", id: editing.id, name: draft.name,
												items: draft.items };
										const result = editPacks(readPatterns(), "patterns", action);
										if (result.ok !== true) { setErr(result.error || "保存失败。"); return; }
										// Saving a pack selects it: creating or editing one
										// and then having to pick it from the dropdown
										// would be two steps for one intention.
										const targetId = editing.id === "" ? result.created : editing.id;
										const picked = pickPack(result.store, targetId);
										savePatterns(picked.ok === true ? picked.store : result.store);
										closeEditor();
									}
								}, "保存")
							)
						)
						: null
				);

				// ── 思考文案 ──
				const copyBlock = h("div", { className: "easy-subblock", key: "copies" },
					h("div", { className: "easy-subhead" },
						h("span", { className: "easy-grouptitle" }, "思考文案"),
						h("span", { className: "easy-groupen" }, "THINKING COPY"),
						h("span", { className: "easy-groupcount" },
							resolved.copy.native ? "系统原生" : (resolved.copy.lines.length + " 条"))
					),
					h("div", { className: "easy-rot-tools" },
						h("select", {
							className: "easy-rot-select",
							"aria-label": "当前文案包",
							value: resolved.copy.id,
							onChange: (event) => {
								const result = pickPack(copies, event.target.value);
								if (result.ok !== true) { setNote(result.error || "选择失败。"); return; }
								saveCopies(result.store);
								setNote("");
							}
						},
							copies.packs.map((p) => h("option", { key: p.id, value: p.id },
								p.name + (p.native ? "" : " · " + p.lines.length + " 条")))
						),
						h("button", { type: "button", className: "easy-set-action",
							onClick: () => openEditor("copies", "") }, "新建"),
						h("button", { type: "button", className: "easy-set-action",
							disabled: resolved.copy.native || resolved.copy.builtin === true,
							onClick: () => openEditor("copies", resolved.copy.id) }, "编辑"),
						h("button", { type: "button", className: "easy-set-action",
							disabled: resolved.copy.native,
							onClick: () => {
								const result = editPacks(readCopies(), "copies", {
									kind: "duplicate", id: resolved.copy.id, newId: thinkId("cp_")
								});
								if (result.ok !== true) { setNote(result.error || "复制失败。"); return; }
								saveCopies(result.store);
								const made = result.store.packs.find((p) => p.id === result.created);
								setNote("已复制为「" + (made === undefined ? "" : made.name) + "」。");
							} }, "复制"),
						h("button", { type: "button", className: "easy-set-reset",
							disabled: resolved.copy.native || resolved.copy.builtin === true,
							onClick: () => {
								const target = resolved.copy;
								const result = editPacks(readCopies(), "copies", { kind: "delete", id: target.id });
								if (result.ok !== true) { setNote(result.error || "删除失败。"); return; }
								saveCopies(result.store);
								applyThink();
								setNote("已删除「" + target.name + "」。");
							} }, "删除")
					),
					h("div", { className: "easy-sec-foot" },
						"只改计时左侧的文字，计时本身仍由宿主刷新。每行一条，原样保存；单行超出可用宽度时末尾显示省略号（约 31–68 字，看窗口宽度）。"),
					// 思考文案效果增强 (0.19.0). Chips, not a switch: the three
					// styles are different LOOKS, not strengths, so a slider would
					// be meaningless. 关闭 removes the attribute and injects
					// nothing, which is what keeps "off" byte-identical to native.
					//
					// It is NOT a property of a pack — the effect applies to
					// whichever copy is live, including the host's own text when no
					// pack is chosen.
					h("div", { className: "easy-row is-inline", key: "copyfx" },
						h("div", { className: "easy-rowmain" },
							h("div", { className: "easy-sliderhead" },
								h("span", { className: "easy-rowlabel" }, COPY_FX.label),
								COPY_FX_STYLES.map((lv) => h("button", {
									type: "button",
									key: lv.key,
									className: "easy-chip is-compact" + (readPersonal().copyFx === lv.key ? " is-on" : ""),
									"aria-pressed": readPersonal().copyFx === lv.key ? "true" : "false",
									title: lv.en,
									onClick: () => { setPersonal({ copyFx: lv.key }); }
								}, lv.label))
							),
							h("div", { className: "easy-rowdesc" }, COPY_FX.desc)
						)
					),

					// The reduced-motion override is always on and intentionally has
					// no row here; older records cannot disable it.
					editing !== null && editing.block === "copies" && draft !== null
						? h("div", { className: "easy-rot-panel", key: "copypanel" },
							h("div", { className: "easy-rot-panelhead" },
								h("span", { className: "easy-rot-paneltitle" },
									editing.id === "" ? "新建文案包" : "编辑「" + resolved.copy.name + "」"),
								h("span", { className: "easy-rot-panelcount" },
									parseLines(draft.text === undefined ? "" : draft.text).length + " 条")
							),
							h("input", {
								className: "easy-text", type: "text",
								value: draft.name, maxLength: THINK_NAME_MAX,
								placeholder: "文案包名，最多 20 个字",
								"aria-label": "文案包名",
								onChange: (event) => setDraftField({ name: event.target.value })
							}),
							h("textarea", {
								className: "easy-text easy-textarea",
								rows: 4,
								placeholder: "每行一条，例如：深度思考中",
								"aria-label": "文案内容",
								value: draft.text === undefined ? "" : draft.text,
								onChange: (event) => setDraftField({ text: event.target.value })
							}),
							h("div", { className: "easy-rot-panelfoot" },
								h("span", {},
									parseLines(draft.text === undefined ? "" : draft.text).length + " 条 · 每 " + THINK_INTERVAL + " 秒换一条。"
									+ copyBudgetNote(draft.text === undefined ? "" : draft.text)),
								h("button", { type: "button", className: "easy-set-reset", onClick: closeEditor }, "取消"),
								h("button", {
									type: "button", className: "easy-set-action is-primary",
									disabled: parseLines(draft.text === undefined ? "" : draft.text).length === 0,
									onClick: () => {
										const lines = parseLines(draft.text === undefined ? "" : draft.text);
										if (lines.length === 0) { setErr("至少写一条文案。"); return; }
										const action = editing.id === ""
											? { kind: "create", id: thinkId("cp_"), name: draft.name,
												lines }
											: { kind: "update", id: editing.id, name: draft.name,
												lines };
										const result = editPacks(readCopies(), "copies", action);
										if (result.ok !== true) { setErr(result.error || "保存失败。"); return; }
										const targetId = editing.id === "" ? result.created : editing.id;
										const picked = pickPack(result.store, targetId);
										saveCopies(picked.ok === true ? picked.store : result.store);
										closeEditor();
									}
								}, "保存")
							)
						)
						: null
				);

				// Reads the picked files into IndexedDB and appends their ids to
				// the OPEN DRAFT, not to a new pack: 0.14.0 pushed a brand new
				// pack on every file pick, so a pack could never grow past one
				// batch and the list filled up with single-image packs.
				const appendImages = (files) => {
					setErr("");
					const accepted = [];
					for (const file of files) {
						const verdict = validateThinkImage(file);
						if (!verdict.ok) { setErr(verdict.message); continue; }
						accepted.push(file);
					}
					if (accepted.length === 0) return;
					setBusy(true);
					const ids = [];
					let chain = Promise.resolve();
					for (const file of accepted) {
						chain = chain.then(() => {
							const imageId = thinkId("img_");
							return thinkPutImage({ id: imageId, blob: file, name: file.name, bytes: file.size })
								.then(() => {
									try { thinkUrls.set(imageId, URL.createObjectURL(file)); touchThinkUrls(); } catch (error) { /* unsupported */ }
									ids.push(imageId);
								});
						});
					}
					chain.then(() => {
						setDraft((d) => {
							if (d === null) return d;
							const current = Array.isArray(d.items) ? d.items : [];
							const room = THINK_MAX_ITEMS - current.length;
							if (room <= 0) {
								setErr("一包最多 " + THINK_MAX_ITEMS + " 张，已加满。");
								return d;
							}
							if (ids.length > room) {
								setErr("一包最多 " + THINK_MAX_ITEMS + " 张，只收了前 " + room + " 张。");
							}
							return { ...d, items: current.concat(ids.slice(0, room)) };
						});
						setBusy(false);
						bump();
					});
				};

				void busy;
				void size;

				return h("section", { className: "easy-sec", key: "think" },
					h("div", { className: "easy-sec-head" },
						h("span", { className: "easy-sec-title" }, "自定义思考"),
						h("span", { className: "easy-sec-en" }, "RUNNING STATUS"),
						h("span", { className: "easy-sec-note" },
							resolved.pattern.native && resolved.copy.native ? "系统原生" : "已启用")
					),
					h("div", { className: "easy-sec-rows" }, patternBlock, copyBlock),
					note === "" ? null : h("div", { className: "easy-rot-note" }, note)
				);
			}
						// ── one numeric setting declared by the active character ────
			function PackSliderRow(packId, spec) {
				const current = Number(packValue(packId, spec.key));
				const fill = Math.max(0, Math.min(100, ((current - spec.min) / (spec.max - spec.min)) * 100));
				const format = (value) => typeof spec.format === "function" ? spec.format(value) : value + (spec.unit || "");
				return h("div", { className: "easy-row is-nested", key: spec.key, "data-key": spec.key },
					h("div", { className: "easy-rowmain", key: "m" },
						h("div", { className: "easy-rowtitle", key: "t" },
							h("span", { className: "easy-rowlabel", key: "l" }, spec.label),
							h("span", { className: "easy-rowen", key: "e" }, spec.en),
							h("span", { className: "easy-rowval" + (current === spec.def ? "" : " is-custom"), key: "v" },
								format(current))
						),
						spec.desc === undefined ? null : h("div", { className: "easy-rowdesc", key: "d" }, spec.desc),
						h("input", {
							className: "easy-range",
							key: "rng",
							type: "range",
							min: spec.min,
							max: spec.max,
							step: spec.step,
							value: current,
							"aria-label": spec.label,
							style: { "--easy-fill": fill + "%" },
							onChange: (event) => setPackValue(packId, spec.key, "slider", Number(event.target.value))
						})
					)
				);
			}

			// ── one free-text setting declared by the active character ────
			// The input is uncontrolled-by-value and committed on change: writing
			// every keystroke would rebuild the pack's DOM mid-typing, which steals
			// the caret in the tab title it is editing.
			function PackFieldRow(packId, spec) {
				const maxLength = typeof spec.maxLength === "number" ? spec.maxLength : 80;
				const value = String(packValue(packId, spec.key));
				return h("div", { className: "easy-row is-nested", key: packId + ":" + spec.key, "data-key": spec.key },
					h("div", { className: "easy-rowmain", key: "m" },
						h("div", { className: "easy-rowtitle", key: "t" },
							h("span", { className: "easy-rowlabel", key: "l" }, spec.label),
							h("span", { className: "easy-rowen", key: "e" }, spec.en),
							h("span", { className: "easy-rowval", key: "v" }, value.length + "/" + maxLength)
						),
						spec.desc === undefined ? null : h("div", { className: "easy-rowdesc", key: "d" }, spec.desc),
						h("input", {
							className: "easy-text",
							key: "inp",
							type: "text",
							defaultValue: value,
							maxLength: maxLength,
							placeholder: spec.placeholder || "",
							"aria-label": spec.label,
							onChange: (event) => setPackValue(packId, spec.key, "field", event.target.value)
						}),
						spec.def === undefined || spec.def === "" ? null : h("button", {
							type: "button",
							className: "easy-zoomreset",
							key: "rst",
							disabled: value === spec.def,
							onClick: (event) => {
								setPackValue(packId, spec.key, "field", spec.def);
								// The input is uncontrolled to keep the caret while typing;
								// resetting is a deliberate one-shot write, so mirror the
								// default into the DOM node instead of remounting it.
								const input = event.currentTarget.parentElement === null
									? null : event.currentTarget.parentElement.querySelector("input.easy-text");
								if (input !== null) input.value = spec.def;
							}
						}, "恢复默认")
					)
				);
			}

			// ── host half: auto-start + auto-maximize ───────
			// These live on the OS, so they cannot be localStorage keys: the
			// request goes to the host plugin (lib/index.js) once per change and
			// the answer is rendered back into the block.
			function SystemBlock() {
				const [state, setState] = React.useState(null);
				const [busy, setBusy] = React.useState(false);
				const [error, setError] = React.useState("");
				// A cleanup that changed nothing and a cleanup that removed three
				// links both answer 200 with no error. Without its own line the
				// button would look dead in the first case and informative in
				// neither.
				const [cleanup, setCleanup] = React.useState("");

				// The host answers 200 with an `error` field for the failures it
				// reports in prose (no desktop exe, a refused shortcut, a failed
				// maximize). Those never reject the fetch, so they have to be lifted
				// out of the payload explicitly or the user never sees them.
				const adopt = (payload) => {
					setState(payload);
					setError(payload !== null && typeof payload.error === "string" ? payload.error : "");
				};
				const reload = (apply) => {
					const sink = apply || adopt;
					fetch(SYSTEM_ROUTE, { method: "GET", cache: "no-store" })
						.then((response) => response.json())
						.then((payload) => {
							sink(payload);
							// `adopt` already carries the host's own error through;
							// only clear it when the caller reads the payload itself.
							if (sink !== adopt) setError(payload !== null && typeof payload.error === "string" ? payload.error : "");
						})
						.catch((err) => setError(String((err && err.message) || err)));
				};
				const send = (patch) => {
					setBusy(true);
					fetch(SYSTEM_ROUTE, {
						method: "PUT",
						headers: { "Content-Type": "application/json" },
						cache: "no-store",
						body: JSON.stringify(patch)
					})
						.then((response) => response.json())
						.then((payload) => adopt(payload))
						.catch((err) => setError(String((err && err.message) || err)))
						.finally(() => setBusy(false));
				};

				React.useEffect(() => { reload(); }, []);

				const ready = state !== null && state.ok === true && state.supported === true;
				let note;
				if (error !== "") note = "宿主端报告：" + error;
				else if (state === null) note = "正在读取宿主状态…";
				else if (state.ok !== true) note = "宿主端点不可用。重装插件（或重启 DSH）之后再试。";
				else if (state.supported !== true) note = "当前平台不支持这两项功能（仅 Windows 桌面版可用）。";
				else if (state.maximizeError) note = "上次自动化窗口失败：" + state.maximizeError;
				else if (state.exeKnown === false) note = "找不到 DSH 桌面程序，开机自启不可用（仅桌面版支持）。";
				else note = "这两项写的是操作系统状态，不是浏览器设置；改完立即生效，卸载插件时需要手动清理。";
				const failing = error !== "";

				// The switch describes the folder, not one expected file name: a
				// renamed or duplicated shortcut is still autostart, and reporting
				// "off" while one sits there is what made the old toggle look broken.
				const shortcutCount = state !== null && Array.isArray(state.shortcuts)
					? state.shortcuts.length
					: (state !== null && state.autoStart === true ? 1 : 0);
				const rows = [
					{ key: "autoStart", label: "开机自动启动 DSH", en: "AUTO START",
					  desc: "在启动文件夹放一个 DSH 快捷方式；关掉即删除，删完再复查。",
					  value: shortcutCount > 0 },
					{ key: "autoMaximize", label: "启动后窗口最大化", en: "AUTO MAXIMIZE",
					  desc: "启动后由宿主端调用一次窗口最大化，覆盖 DSH 记住的窗口大小。",
					  value: state !== null && state.autoMaximize === true }
				];

				return h("section", { className: "easy-sec" },
					h("div", { className: "easy-sec-head", key: "head" },
						h("span", { className: "easy-sec-title", key: "t" }, SYSTEM_LABEL),
						h("span", { className: "easy-sec-en", key: "e" }, "SYSTEM"),
						h("span", { className: "easy-sec-note", key: "n" }, busy ? "正在应用…" : "由宿主端执行")
					),
					h("div", { className: "easy-sec-foot" + (failing ? " is-error" : ""), key: "note" }, note),
					h("div", { className: "easy-sec-rows", key: "rows" },
						rows.map((row) => SwitchRow(
							{ key: row.key, label: row.label, en: row.en, desc: row.desc },
							row.value,
							{ disabled: !ready || busy, onChange: (next) => send({ [row.key]: next }) }
						))
					),
					h("div", { className: "easy-sec-head", key: "act" },
						h("button", {
							type: "button",
							className: "easy-set-action",
							disabled: !ready || busy,
							onClick: () => {
								send({ action: "maximize" });
								// Read the helper's own log back, keeping any host error.
								setTimeout(() => reload(), 2600);
							}
						}, "立即最大化窗口"),
						h("button", {
							type: "button",
							className: "easy-set-action",
							disabled: !ready || busy || shortcutCount === 0,
							onClick: () => {
								setBusy(true);
								setCleanup("");
								fetch(SYSTEM_ROUTE, {
									method: "PUT",
									headers: { "Content-Type": "application/json" },
									cache: "no-store",
									body: JSON.stringify({ action: "cleanup" })
								})
									.then((response) => response.json())
									.then((payload) => {
										adopt(payload);
										const gone = payload !== null && Array.isArray(payload.removed)
											? payload.removed.length
											: 0;
										setCleanup(gone > 0
											? "已删除 " + gone + " 个启动项。"
											: "启动文件夹里没有 DSH 启动项。");
									})
									.catch((err) => setError(String((err && err.message) || err)))
									.finally(() => setBusy(false));
							}
						}, "清理启动项")
					),
					state !== null && state.maximizeLog
						? h("div", { className: "easy-sec-foot", key: "log" }, state.maximizeLog)
						: null
					,
					cleanup !== ""
						? h("div", { className: "easy-sec-foot", key: "cleanup" }, cleanup)
						: null
				);
			}

			// ── pack card layout: order, hidden, shared helpers ──
			const PACK_LAYOUT_KEY = "easy-pack-layout";

			function normalizePackLayout(value) {
				const raw = value !== null && typeof value === "object" ? value : {};
				const order = [];
				if (Array.isArray(raw.order)) {
					for (const id of raw.order) {
						if (typeof id !== "string" || id === NEUTRAL_PACK || order.includes(id)) continue;
						order.push(id);
					}
				}
				const hidden = [];
				if (Array.isArray(raw.hidden)) {
					for (const id of raw.hidden) {
						if (typeof id !== "string" || id === NEUTRAL_PACK || hidden.includes(id)) continue;
						hidden.push(id);
					}
				}
				return { v: 1, order: order, hidden: hidden };
			}

			function readPackLayout() {
				return normalizePackLayout(readJson(PACK_LAYOUT_KEY));
			}

			function savePackLayout(next) {
				writeJson(PACK_LAYOUT_KEY, normalizePackLayout(next));
				emitCfg();
			}

			function visiblePackEntries(layout) {
				const current = layout === undefined ? readPackLayout() : normalizePackLayout(layout);
				const hidden = new Set(current.hidden);
				const byId = new Map(PACK_ROSTER.map((entry) => [entry.id, entry]));
				const out = [];
				const push = (entry) => {
					if (entry === undefined || entry === null || entry.id === NEUTRAL_PACK) return;
					if (hidden.has(entry.id)) return;
					if (out.some((item) => item.id === entry.id)) return;
					out.push(entry);
				};
				for (const id of current.order) push(byId.get(id));
				for (const entry of PACK_ROSTER) push(entry);
				return out;
			}

			function packEntryName(entry) {
				const def = packDefs[entry.id];
				return def !== undefined && typeof def.name === "string" && def.name !== "" ? def.name : (entry.name || entry.id);
			}

			function packNameLength(value) {
				return Array.from(String(value === undefined || value === null ? "" : value)).length;
			}

			function PackCards() {
				const [dragUi, setDragUi] = React.useState(null);
				const [deleteAsk, setDeleteAsk] = React.useState(null);
				const [editing, setEditing] = React.useState(false);
				const dragRef = React.useRef(null);
				const suppressClickRef = React.useRef(false);

				const layout = readPackLayout();
				const visible = visiblePackEntries(layout);
				const defaultEntry = PACK_ROSTER.find((entry) => entry.id === NEUTRAL_PACK);
				const cards = defaultEntry === undefined ? visible : [defaultEntry].concat(visible);
				const orderIds = visible.map((entry) => entry.id);

				const startDrag = (event, entry) => {
					if (entry.id === NEUTRAL_PACK || entry.chunk === null) return;
					if (event.pointerType === "mouse" && event.button !== 0) return;
					suppressClickRef.current = 0;
					dragRef.current = {
						id: entry.id,
						pointerId: event.pointerId,
						startX: event.clientX,
						startY: event.clientY,
						moved: false,
						orderIds: orderIds.slice(),
						targetId: null,
						after: false
					};
				};
				const moveDrag = (event) => {
					const drag = dragRef.current;
					if (drag === null || drag.pointerId !== event.pointerId) return;
					if (!drag.moved) {
						const dx = event.clientX - drag.startX;
						const dy = event.clientY - drag.startY;
						if (dx * dx + dy * dy < 49) return;
						drag.moved = true;
						try { event.currentTarget.setPointerCapture(drag.pointerId); } catch (error) { /* older engine */ }
					}
					event.preventDefault();
					let targetId = null;
					let after = false;
					if (typeof document.elementFromPoint === "function") {
						const node = document.elementFromPoint(event.clientX, event.clientY);
						const cell = node !== null && node !== undefined && typeof node.closest === "function"
							? node.closest(".easy-packcard-cell[data-pack-id]") : null;
						if (cell !== null && cell !== undefined) {
							const id = cell.getAttribute("data-pack-id");
							if (typeof id === "string" && id !== drag.id && drag.orderIds.includes(id)) {
								const box = cell.getBoundingClientRect();
								targetId = id;
								after = event.clientX > box.left + box.width / 2;
							}
						}
					}
					if (drag.targetId !== targetId || drag.after !== after) {
						drag.targetId = targetId;
						drag.after = after;
						setDragUi({ id: drag.id, targetId: targetId, after: after });
					}
				};
				const finishDrag = (event, cancelled) => {
					const drag = dragRef.current;
					if (drag === null || drag.pointerId !== event.pointerId) return;
					dragRef.current = null;
					if (drag.moved) {
						if (!cancelled) suppressClickRef.current = Date.now() + 300;
						if (!cancelled && drag.targetId !== null) {
							const remaining = drag.orderIds.filter((id) => id !== drag.id);
							const at = remaining.indexOf(drag.targetId);
							if (at !== -1) {
								const insertAt = at + (drag.after ? 1 : 0);
								const nextOrder = remaining.slice(0, insertAt).concat([drag.id], remaining.slice(insertAt));
								if (nextOrder.join("|") !== drag.orderIds.join("|")) {
									const currentLayout = readPackLayout();
									savePackLayout({ order: nextOrder, hidden: currentLayout.hidden });
								}
							}
						}
					}
					setDragUi(null);
				};

				const hidePackNow = (packId) => {
					const currentLayout = readPackLayout();
					const hidden = currentLayout.hidden.includes(packId) ? currentLayout.hidden : currentLayout.hidden.concat([packId]);
					savePackLayout({ order: currentLayout.order.filter((id) => id !== packId), hidden: hidden });
				};
				const removePack = (packId) => {
					setDeleteAsk(null);
					if (activePackId === packId) {
						const attempt = () => {
							const result = selectPack(NEUTRAL_PACK);
							Promise.resolve(result).then((ok) => {
								if (ok === false && activePackId === packId) {
									setTimeout(attempt, 80);
									return;
								}
								hidePackNow(packId);
							});
						};
						attempt();
					} else {
						hidePackNow(packId);
					}
				};

				const deleteEntry = deleteAsk === null ? null : (PACK_ROSTER.find((entry) => entry.id === deleteAsk) || null);

				return h("section", { className: "easy-sec easy-packs" + (editing ? " is-editing" : "") },
					h("div", { className: "easy-packs-head", key: "head" },
						h("span", { className: "easy-packs-title", key: "t" }, "风格"),
						h("span", { className: "easy-packs-en", key: "e" }, "CHARACTERS"),
						h("span", { className: "easy-packs-hint", key: "h" }, editing ? "点卡片右上角 × 隐藏" : "点击切换整套外观"),
					h("button", { type: "button", key: "edit", className: "easy-packs-edit" + (editing ? " is-editing" : ""), "aria-pressed": editing ? "true" : "false", title: editing ? "退出编辑并隐藏删除图标" : "编辑：显示各风格包的删除图标", onClick: () => setEditing((value) => !value) }, editing ? "取消" : "编辑")
					),
					h("div", { className: "easy-packs-grid", key: "grid" },
						cards.map((entry) => {
							const def = packDefs[entry.id];
							const err = packErrors[entry.id];
							const loaded = def !== undefined;
							const isActive = activePackId === entry.id && loaded;
							const name = def === undefined ? entry.name : (def.name || entry.name);
							const en = def === undefined ? entry.en : (def.en || entry.en);
							const tagline = def === undefined ? entry.tagline : (def.tagline || entry.tagline);
							const swatches = loaded && Array.isArray(def.swatches) ? def.swatches : entry.swatches;
							// A pack that failed to load must stay clickable: the click
							// retries it. Only an in-flight load is disabled, so a dead
							// card can never be mistaken for a slow one.
							const loading = !loaded && err === undefined && pendingPack === entry.id;
							// The neutral card carries no identity to describe, so it
							// drops the English name from the title row. As of 0.9.0
							// it keeps the tagline as a SECOND line: without one the
							// card was a lone word floating in a 168px tile, which is
							// what "错乱" described — the name sat at the top, the
							// ring at its left, and the rest of the tile was empty, so
							// it read as three unrelated fragments instead of a
							// two-line block like its two neighbours.
							const plain = entry.chunk === null;
							// The status chip only appears when it says something the card
							// cannot: a pre-load card is still a plain button, so it gets no
							// label at all.
							// A character card never labels the running state with a
							// word: the frame already says it (doubled accent border
							// plus a tinted plate), and 「使用中」 sat beside the pack
							// name like a second title. Only states the card cannot
							// express —in flight, failed —get text.
							//
							// As of 0.9.0 the neutral card follows the same rule. Its
							// filled ring and solid accent frame already mark it, so
							// the word was the one status label in the grid that had
							// no failure to report — and selecting it shifted its own
							// layout, because the label appeared beside the name.
							const status = err !== undefined ? "加载失败，点击重试"
								: loading ? "正在载入…"
								: null;
							const dragging = dragUi !== null && dragUi.id === entry.id;
							const dropBefore = dragUi !== null && dragUi.targetId === entry.id && dragUi.after !== true;
							const dropAfter = dragUi !== null && dragUi.targetId === entry.id && dragUi.after === true;
							const cellClass = "easy-packcard-cell" + (plain ? " is-fixed" : "")
								+ (dragging ? " is-dragging" : "") + (dropBefore ? " is-drop-before" : "")
								+ (dropAfter ? " is-drop-after" : "");
							const card = h("button", {
								type: "button",
								key: "card",
								className: "easy-packcard" + (isActive ? " is-active" : "") + (err !== undefined ? " is-failed" : "")
									+ (plain ? " is-plain" : "") + " " + (PACK_CARD_CLASS[entry.id] || ""),
								"aria-pressed": isActive ? "true" : "false",
								"aria-busy": loading ? "true" : "false",
								disabled: loading,
								title: plain
									? "不加载任何风格包，只保留全局层；用于单独调试或排除风格包的问题"
									: err !== undefined ? name + " · 加载失败，点击重试"
									: loading ? name + " · 正在载入…"
									: name + (tagline === undefined || tagline === "" ? "" : " · " + tagline)
										+ (isActive ? "（当前风格）" : " — 点击切换"),
								style: entry.plateBase === undefined ? undefined : {
									backgroundColor: entry.plateBase,
									backgroundImage: entry.plate,
									backgroundSize: "cover"
								},
								onClick: () => {
									if (Date.now() < suppressClickRef.current) return;
									selectPack(entry.id);
								},
								onPointerDown: (event) => startDrag(event, entry),
								onPointerMove: moveDrag,
								onPointerUp: (event) => finishDrag(event, false),
								onPointerCancel: (event) => finishDrag(event, true)
							},
								// One shape for every pack: the identity glyph above the
								// name. Twelve entries in a six-column grid have to read as
								// a set, and the earlier three layouts (hollow ring /
								// three stacked lines / mono row) each needed their own
								// height, which made a mixed grid ragged.
								//
								// Two centred rows: the Chinese name over the English name.
								// No glyph — the identity mark stays in the tab title
								// and the dock, where it has room; on a 113px tile it
								// pushed the name off centre and read as decoration
								// rather than information.
								//
								// The tagline is not painted: it lives in the button's
								// `title`, because two text rows already fill the tile.
								[
									h("span", { className: "easy-packcard-name", key: "n", "data-name-len": packNameLength(name) }, name),
									h("span", { className: "easy-packcard-en", key: "e" }, entry.en || ""),
									status === null ? null : h("span", { className: "easy-packcard-on", key: "on" }, status),
									err === undefined ? null : h("span", { className: "easy-packcard-err", key: "err" }, "加载失败，点卡片重试")
								]
							);
							return h("div", {
								key: entry.id,
								className: cellClass,
								"data-pack-id": entry.id
							},
								card,
								editing && !plain ? h("button", {
									type: "button",
									key: "del",
									className: "easy-packcard-del",
									"aria-label": "删除" + name + "风格包",
									title: "删除" + name + "风格包",
									onClick: (event) => {
										if (event && typeof event.stopPropagation === "function") event.stopPropagation();
										setDeleteAsk(entry.id);
									}
								}, "×") : null
							);
						})
					),
					deleteEntry === null ? null : h("div", {
						className: "easy-pack-confirm",
						key: "confirm",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": "删除风格包"
					},
						h("div", { className: "easy-pack-confirmbox" },
							h("div", { className: "easy-pack-confirmtext" }, "是否删除" + packEntryName(deleteEntry) + "风格包？"),
							h("div", { className: "easy-pack-confirmbtns" },
								h("button", {
									type: "button",
									key: "cancel",
									className: "easy-pack-confirmbtn",
									onClick: () => setDeleteAsk(null)
								}, "取消"),
								h("button", {
									type: "button",
									key: "delete",
									className: "easy-pack-confirmbtn is-danger",
									onClick: () => removePack(deleteEntry.id)
								},
									"删除")
							)
						)
					)
				);
			}

			// ── 创作 (creation) ────────────────────────────────
			const CREATE_KEY = "easy-create";

			function parseCreateTargets(raw) {
				const seen = new Set();
				const out = [];
				const parts = String(raw === undefined || raw === null ? "" : raw).split(/[、,，;；\s]+/u);
				for (const part of parts) {
					const item = part.trim();
					if (item === "" || seen.has(item)) continue;
					seen.add(item);
					out.push(item);
				}
				return out;
			}

			function createTargetBlock(targets) {
				if (targets.length === 0) return "";
				if (targets.length === 1) return "目标：" + targets[0];
				return "目标清单（共 " + targets.length + " 个，按顺序逐个处理）：\n"
					+ targets.map((name, index) => (index + 1) + ". " + name).join("\n");
			}

			function readCreate() {
	const stored = readJson(CREATE_KEY);
	const raw = stored !== null && typeof stored === "object" ? stored : {};
	const refPacks = [];
	if (Array.isArray(raw.refPacks)) {
		for (const id of raw.refPacks) {
			if (typeof id !== "string" || id === NEUTRAL_PACK || refPacks.includes(id)) continue;
			refPacks.push(id);
		}
	}
	return {
		v: 1,
		collectDir: typeof raw.collectDir === "string" ? raw.collectDir.trim() : "",
		hasConfirmedCollectDir: raw.hasConfirmedCollectDir === true,
		targets: typeof raw.targets === "string" ? raw.targets : "",
		collectPrompt: typeof raw.collectPrompt === "string" ? raw.collectPrompt : "",
		makePrompt: typeof raw.makePrompt === "string" ? raw.makePrompt : "",
		refPacks: refPacks
	};
}

function createDirMissing(store) {
				return store.hasConfirmedCollectDir !== true || String(store.collectDir || "").trim() === "";
			}

			function copyCreateFallback(text) {
				try {
					const area = document.createElement("textarea");
					area.value = text;
					area.setAttribute("readonly", "");
					area.style.position = "fixed";
					area.style.opacity = "0";
					document.body.appendChild(area);
					area.select();
					const ok = document.execCommand("copy");
					document.body.removeChild(area);
					return ok === true;
				} catch (error) {
					return false;
				}
			}

			function copyCreateText(text) {
				if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
					return navigator.clipboard.writeText(text).then(() => true, () => copyCreateFallback(text));
				}
				return Promise.resolve(copyCreateFallback(text));
			}

			function buildCreateCollectPrompt(targets, dir) {
	return [
		"请使用素材收集 Skill 的框架调用模式，按现行规则为下列目标收集图片与文案素材：",
		createTargetBlock(targets),
		"",
		"- 素材收集根目录：" + dir
	].join("\n");
}

function packReferenceDescription(entry) {
	const def = packDefs[entry.id];
	const name = packEntryName(entry);
	const tagline = def === undefined ? entry.tagline : (def.tagline || entry.tagline);
	return name + "（" + entry.id + "）" + (tagline === undefined || tagline === "" ? "" : "— " + tagline);
}

function buildCreateReferenceBlock(entries) {
	if (entries.length === 0) return "- 参考风格：自由创作（不参考任何风格包）";
	if (entries.length === 1) return "- 参考风格（已选定，无需再询问参考包）：" + packReferenceDescription(entries[0]);
	return "- 参考风格（已选定，无需再询问参考包）：\n"
		+ entries.map((entry, index) => "  " + (index + 1) + ". " + packReferenceDescription(entry)).join("\n");
}

function selectedReferenceEntries(store) {
	const ids = Array.isArray(store.refPacks) ? store.refPacks : [];
	if (ids.length === 0) return [];
	return visiblePackEntries().filter((entry) => ids.includes(entry.id));
}

function buildCreateMakePrompt(kind, targets, dir, refs) {
	const title = kind === "quick"
		? "请使用 easy-style-pack-forge 风格包创作框架的快速制作模式，为以下目标制作风格包："
		: "请使用 easy-style-pack-forge 风格包创作框架的个性化制作模式（框架默认制作模式），为以下目标制作风格包：";
	return [
		title,
		createTargetBlock(targets),
		"",
		buildCreateReferenceBlock(refs || []),
		"- 素材收集根目录：" + dir,
		"- 完成后将生成的风格包直接加入 easy-style 插件。"
	].join("\n");
}

function buildCreateModifyTarget(targets) {
	if (targets.length === 0) return "- 修改目标：";
	if (targets.length === 1) return "- 修改目标：" + targets[0];
	return "- 修改目标清单（共 " + targets.length + " 个，按顺序逐个处理）：\n"
		+ targets.map((name, index) => "  " + (index + 1) + ". " + name).join("\n");
}

function buildCreateModifyPrompt(targets, dir, refs, mode) {
	const title = mode === "quick"
		? "请使用 easy-style-pack-forge 风格包创作框架的快速制作模式，对 easy-style 插件内已有的风格包进行个性化定制修改："
		: "请使用 easy-style-pack-forge 风格包创作框架的个性化制作模式（框架默认制作模式），对 easy-style 插件内已有的风格包进行个性化定制修改：";
	return [
		title,
		buildCreateModifyTarget(targets),
		buildCreateReferenceBlock(refs || []),
		"- 素材收集根目录：" + dir,
		"- 完成后更新 easy-style 插件内的对应风格包。"
	].join("\n");
}

function CreateSection(props) {
				const epoch = props !== null && props !== undefined && typeof props.epoch === "number" ? props.epoch : 0;
				const [store, setStore] = React.useState(readCreate);
				const storeRef = React.useRef(store);
				storeRef.current = store;
				const [dirDraft, setDirDraft] = React.useState(store.collectDir);
				const dirDraftRef = React.useRef(dirDraft);
				dirDraftRef.current = dirDraft;
				const [busyDir, setBusyDir] = React.useState(false);
				const [guardOpen, setGuardOpen] = React.useState(false);
				const [flash, setFlash] = React.useState({ text: "", error: false });
				const [modifyOpen, setModifyOpen] = React.useState(false);
				const [modifyPicks, setModifyPicks] = React.useState([]);
				const [modifyModeOpen, setModifyModeOpen] = React.useState(false);
				const [modifyMode, setModifyMode] = React.useState("");
				const [refOpen, setRefOpen] = React.useState(false);
				const [refPicks, setRefPicks] = React.useState([]);
				const [refRemind, setRefRemind] = React.useState(null);
				const flashTimer = React.useRef(0);
				const pendingRef = React.useRef(null);
				const targetRef = React.useRef(null);
				const pendingAfterRefRef = React.useRef(null);

				const showFlash = (text, error) => {
					if (flashTimer.current !== 0) clearTimeout(flashTimer.current);
					setFlash({ text: text, error: error === true });
					flashTimer.current = setTimeout(() => {
						flashTimer.current = 0;
						setFlash({ text: "", error: false });
					}, 2800);
				};
				React.useEffect(() => () => {
					if (flashTimer.current !== 0) clearTimeout(flashTimer.current);
				}, []);
				React.useEffect(() => {
					const next = readCreate();
					storeRef.current = next;
					setStore(next);
					setDirDraft(next.collectDir);
					dirDraftRef.current = next.collectDir;
					setGuardOpen(false);
					pendingRef.current = null;
					setModifyOpen(false);
					setModifyPicks([]);
					setModifyModeOpen(false);
					setModifyMode("");
					setRefOpen(false);
					setRefPicks([]);
					setRefRemind(null);
					pendingAfterRefRef.current = null;
					setFlash({ text: "", error: false });
				}, [epoch]);

				const persist = (patch) => {
					const next = { ...storeRef.current, ...patch, v: 1 };
					storeRef.current = next;
					setStore(next);
					writeJson(CREATE_KEY, next);
					return next;
				};

				const modifyPackLabel = (entry) => {
					const def = packDefs[entry.id];
					const name = def !== undefined && typeof def.name === "string" && def.name !== ""
						? def.name : (entry.name || entry.id);
					return name + "（" + entry.id + "）";
				};

				const openModifyPicker = () => {
					const hasActive = activePackId !== NEUTRAL_PACK
						&& PACK_ROSTER.some((entry) => entry.id === activePackId && entry.id !== NEUTRAL_PACK);
					setModifyPicks(hasActive ? [activePackId] : []);
					setModifyModeOpen(false);
					setModifyMode("");
					setModifyOpen(true);
				};

				const toggleModifyPick = (packId) => {
					setModifyPicks((prev) => prev.includes(packId)
						? prev.filter((item) => item !== packId)
						: prev.concat([packId]));
				};

				const generateModifyPrompt = (names, mode) => {
					const dir = String(storeRef.current.collectDir || "").trim();
					if (createDirMissing(storeRef.current) || dir === "") {
						pendingRef.current = "modify";
						setGuardOpen(true);
						showFlash("请先选择默认素材收集文件夹", true);
						return;
					}
					const prompt = buildCreateModifyPrompt(names, dir, selectedReferenceEntries(storeRef.current), mode);
					persist({ makePrompt: prompt });
					copyCreateText(prompt).then((ok) => {
						showFlash(ok ? "已复制，请新开会话粘贴执行" : "已生成提示词，但自动复制失败，请手动复制", !ok);
					});
				};

				const closeModifyPicker = () => {
					setModifyOpen(false);
					setModifyModeOpen(false);
					setModifyMode("");
				};

				const cancelModifyMode = () => {
					setModifyModeOpen(false);
					setModifyMode("");
				};

				const confirmModify = () => {
					const chosen = visiblePackEntries()
						.filter((entry) => modifyPicks.includes(entry.id))
						.map((entry) => modifyPackLabel(entry));
					if (chosen.length === 0) {
						showFlash("请至少选择一个风格包", true);
						return;
					}
					setModifyMode("");
					setModifyModeOpen(true);
				};

				const confirmModifyMode = () => {
					if (modifyMode !== "quick" && modifyMode !== "personal") {
						showFlash("请先选择制作模式", true);
						return;
					}
					const chosen = visiblePackEntries()
						.filter((entry) => modifyPicks.includes(entry.id))
						.map((entry) => modifyPackLabel(entry));
					if (chosen.length === 0) {
						setModifyModeOpen(false);
						showFlash("请至少选择一个风格包", true);
						return;
					}
					const mode = modifyMode;
					setModifyModeOpen(false);
					setModifyOpen(false);
					setModifyMode("");
					generateModifyPrompt(chosen, mode);
				};

				const openReferencePicker = (pendingKind) => {
					setRefPicks(selectedReferenceEntries(storeRef.current).map((entry) => entry.id));
					pendingAfterRefRef.current = pendingKind === undefined || pendingKind === null ? null : pendingKind;
					setRefOpen(true);
				};

				const toggleRefPick = (packId) => {
					setRefPicks((prev) => prev.includes(packId)
						? prev.filter((item) => item !== packId)
						: prev.concat([packId]));
				};

				const cancelReferencePicker = () => {
					setRefOpen(false);
					pendingAfterRefRef.current = null;
				};

				const confirmReferencePicker = () => {
					const chosenIds = visiblePackEntries()
						.filter((entry) => refPicks.includes(entry.id))
						.map((entry) => entry.id);
					persist({ refPacks: chosenIds });
					setRefOpen(false);
					const pending = pendingAfterRefRef.current;
					pendingAfterRefRef.current = null;
					if (pending !== null) performAction(pending);
				};

				const performAction = (kind, from) => {
					const cur = from === undefined ? storeRef.current : from;
					const dir = String(cur.collectDir || "").trim();
					if (kind === "modify") {
						if (createDirMissing(cur) || dir === "") {
							pendingRef.current = "modify";
							setGuardOpen(true);
							showFlash("请先选择默认素材收集文件夹", true);
							return;
						}
						openModifyPicker();
						return;
					}
					const targets = parseCreateTargets(cur.targets);
					if (targets.length === 0) {
						showFlash("请先填写创作目标（多个目标用顿号或空格隔开）", true);
						if (targetRef.current !== null && typeof targetRef.current.focus === "function") targetRef.current.focus();
						return;
					}
					if (createDirMissing(cur) || dir === "") {
						pendingRef.current = kind;
						setGuardOpen(true);
						showFlash("请先选择默认素材收集文件夹", true);
						return;
					}
					const refs = kind === "collect" ? [] : selectedReferenceEntries(cur);
					const prompt = kind === "collect"
						? buildCreateCollectPrompt(targets, dir)
						: buildCreateMakePrompt(kind, targets, dir, refs);
					const field = kind === "collect" ? "collectPrompt" : "makePrompt";
					persist({ [field]: prompt });
					copyCreateText(prompt).then((ok) => {
						showFlash(ok ? "已复制，请新开会话粘贴执行" : "已生成提示词，但自动复制失败，请手动复制", !ok);
					});
				};

				const runAction = (kind, from) => {
					const cur = from === undefined ? storeRef.current : from;
					const dir = String(cur.collectDir || "").trim();
					if (kind !== "modify") {
						const targets = parseCreateTargets(cur.targets);
						if (targets.length === 0) {
							showFlash("请先填写创作目标（多个目标用顿号或空格隔开）", true);
							if (targetRef.current !== null && typeof targetRef.current.focus === "function") targetRef.current.focus();
							return;
						}
					}
					if (createDirMissing(cur) || dir === "") {
						pendingRef.current = kind;
						setGuardOpen(true);
						showFlash("请先选择默认素材收集文件夹", true);
						return;
					}
					if (kind !== "collect" && selectedReferenceEntries(cur).length === 0) {
						setRefRemind(kind);
						return;
					}
					performAction(kind, cur);
				};

				const dismissRefRemind = (kind) => {
					setRefRemind(null);
					performAction(kind);
				};

				const chooseRefFromRemind = (kind) => {
					setRefRemind(null);
					openReferencePicker(kind);
				};

				const commitDir = (raw) => {
					const value = String(raw === undefined || raw === null ? "" : raw).trim();
					const prev = storeRef.current;
					const unchanged = value === prev.collectDir && ((value !== "") === (prev.hasConfirmedCollectDir === true));
					if (unchanged) {
						setDirDraft(value);
						return;
					}
					const next = persist({ collectDir: value, hasConfirmedCollectDir: value !== "" });
					setDirDraft(value);
					dirDraftRef.current = value;
					if (value !== "") {
						setGuardOpen(false);
						const pending = pendingRef.current;
						pendingRef.current = null;
						if (pending !== null) {
							runAction(pending, next);
							return;
						}
						showFlash("已保存默认素材收集文件夹");
					} else {
						pendingRef.current = null;
						setGuardOpen(false);
					}
				};

				const chooseDir = async () => {
					if (busyDir) return;
					const picker = typeof window !== "undefined" ? window.__DSH_DIRECTORY_PICKER__ : null;
					const canPick = picker !== null && picker !== undefined && typeof picker.pick === "function";
					if (!canPick) {
						showFlash("当前客户端不支持系统目录选择器，请直接在路径框填写文件夹绝对路径", true);
						return;
					}
					setBusyDir(true);
					try {
						const chosen = await picker.pick();
						if (typeof chosen !== "string" || chosen.trim() === "") return;
						commitDir(chosen);
					} catch (error) {
						showFlash("打开文件夹选择器失败：" + String(error && error.message ? error.message : error).slice(0, 120), true);
					} finally {
						setBusyDir(false);
					}
				};

				const requestAction = (kind) => {
					const targets = parseCreateTargets(storeRef.current.targets);
					if (kind !== "modify" && targets.length === 0) {
						showFlash("请先填写创作目标（多个目标用顿号或空格隔开）", true);
						if (targetRef.current !== null && typeof targetRef.current.focus === "function") targetRef.current.focus();
						return;
					}
					if (createDirMissing(storeRef.current)) {
						pendingRef.current = kind;
						setGuardOpen(true);
						showFlash("请先选择默认素材收集文件夹", true);
						return;
					}
					runAction(kind);
				};

				const copyPrompt = (text) => {
					if (String(text || "").trim() === "") {
						showFlash("暂无可复制内容", true);
						return;
					}
					copyCreateText(text).then((ok) => showFlash(ok ? "已复制，请新开会话粘贴执行" : "复制失败，请手动复制", !ok));
				};

				const missing = createDirMissing(store);
				const effectiveRefs = selectedReferenceEntries(store);

				if (refOpen) {
					const candidates = visiblePackEntries();
					return h("section", { className: "easy-sec easy-create easy-create-picker", id: "easy-sec-create" },
						h("div", { className: "easy-sec-head", key: "head" },
							h("button", {
								type: "button",
								className: "easy-create-back",
								title: "返回创作",
								onClick: cancelReferencePicker
							}, "← 返回"),
							h("span", { className: "easy-sec-title", key: "t" }, "选择参考风格"),
							h("span", { className: "easy-sec-en", key: "e" }, "REFERENCE PACKS"),
							h("span", { className: "easy-sec-note", key: "n" }, "可单选、多选或不选")
						),
						h("p", { className: "easy-create-desc", key: "desc" }, "勾选制作时需要参考的风格包（可单选、多选，也可以不选），排列顺序与「风格」页当前顺序一致；确认后将按所选风格包的描述写入提示词。"),
						h("div", { className: "easy-packs-grid easy-create-pickgrid", key: "grid", role: "group", "aria-label": "选择参考风格" },
							candidates.map((entry) => {
								const on = refPicks.includes(entry.id);
								const def = packDefs[entry.id];
								const name = def !== undefined && typeof def.name === "string" && def.name !== ""
									? def.name : (entry.name || entry.id);
								const en = def === undefined ? entry.en : (def.en || entry.en);
								const tagline = def === undefined ? entry.tagline : (def.tagline || entry.tagline);
								return h("div", { key: entry.id, className: "easy-packcard-cell" },
									h("button", {
										type: "button",
										className: "easy-packcard" + (on ? " is-picked" : "") + " " + (PACK_CARD_CLASS[entry.id] || ""),
										"aria-pressed": on ? "true" : "false",
										title: name
											+ (tagline === undefined || tagline === "" ? "" : " · " + tagline)
											+ (on ? "（已选）" : " — 点击选择"),
										style: entry.plateBase === undefined ? undefined : {
											backgroundColor: entry.plateBase,
											backgroundImage: entry.plate,
											backgroundSize: "cover"
										},
										onClick: () => toggleRefPick(entry.id)
									},
										h("span", { className: "easy-packcard-name", key: "n", "data-name-len": packNameLength(name) }, name),
										h("span", { className: "easy-packcard-en", key: "e" }, en || ""),
										on ? h("span", { className: "easy-packcard-picked", key: "p" }, "✓") : null
									)
								);
							})
						),
						h("div", { className: "easy-create-pickfoot", key: "pickfoot" },
							h("span", { className: "easy-create-pickcount", key: "c" }, "已选 " + refPicks.length + " 个"),
							h("button", {
								type: "button",
								className: "easy-create-btn",
								key: "cancel",
								title: "取消选择并返回创作页",
								onClick: cancelReferencePicker
							}, "取消"),
							h("button", {
								type: "button",
								className: "easy-create-btn",
								key: "ok",
								title: refPicks.length === 0 ? "确认不参考任何风格包（自由创作）" : "确认参考风格并返回",
								onClick: confirmReferencePicker
							}, "确认选择")
						),
						h("div", { className: "easy-create-foot", key: "foot", role: "status", "aria-live": "polite" },
							flash.text === "" ? null : h("span", { className: "easy-create-flash" + (flash.error ? " is-error" : "") }, flash.text)
						)
					);
				}

				if (modifyModeOpen) {
					const chosenCount = visiblePackEntries().filter((entry) => modifyPicks.includes(entry.id)).length;
					return h("section", { className: "easy-sec easy-create easy-create-picker", id: "easy-sec-create" },
						h("div", { className: "easy-sec-head", key: "head" },
							h("button", {
								type: "button",
								className: "easy-create-back",
								title: "返回选择要修改的风格包",
								onClick: cancelModifyMode
							}, "← 返回"),
							h("span", { className: "easy-sec-title", key: "t" }, "选择制作模式"),
							h("span", { className: "easy-sec-en", key: "e" }, "MODIFY MODE"),
							h("span", { className: "easy-sec-note", key: "n" }, "必选其一")
						),
						h("p", { className: "easy-create-desc", key: "desc" }, "已选 " + chosenCount + " 个修改目标；请选择本次自定义修改使用的制作模式，选好后将按所选模式生成并复制提示词。"),
						h("div", { className: "easy-create-modegrid", key: "modes", role: "radiogroup", "aria-label": "选择制作模式" },
							h("button", {
								type: "button",
								role: "radio",
								"aria-checked": modifyMode === "quick" ? "true" : "false",
								className: "easy-create-modecard" + (modifyMode === "quick" ? " is-picked" : ""),
								title: "使用快速制作模式修改所选风格包（自动选推荐项并自查）",
								onClick: () => setModifyMode("quick")
							},
								h("span", { className: "easy-create-modecard-title", key: "t" }, "快速制作"),
								h("span", { className: "easy-create-modecard-note", key: "n" }, "自动选推荐项并自查，快速生成修改结果")
							),
							h("button", {
								type: "button",
								role: "radio",
								"aria-checked": modifyMode === "personal" ? "true" : "false",
								className: "easy-create-modecard" + (modifyMode === "personal" ? " is-picked" : ""),
								title: "使用个性化制作模式修改所选风格包（框架默认制作模式，逐项确认）",
								onClick: () => setModifyMode("personal")
							},
								h("span", { className: "easy-create-modecard-title", key: "t" }, "个性化制作"),
								h("span", { className: "easy-create-modecard-note", key: "n" }, "框架默认制作模式，逐项确认后修改")
							)
						),
						h("div", { className: "easy-create-pickfoot", key: "pickfoot" },
							h("span", { className: "easy-create-pickcount", key: "c" }, "已选模式：" + (modifyMode === "quick" ? "快速制作" : modifyMode === "personal" ? "个性化制作" : "未选择")),
							h("button", {
								type: "button",
								className: "easy-create-btn",
								key: "cancel",
								title: "取消并返回创作页",
								onClick: closeModifyPicker
							}, "取消"),
							h("button", {
								type: "button",
								className: "easy-create-btn",
								key: "ok",
								disabled: modifyMode === "",
								title: modifyMode === "" ? "请选择制作模式" : "确认模式并生成提示词",
								onClick: confirmModifyMode
							}, "确认选择")
						),
						h("div", { className: "easy-create-foot", key: "foot", role: "status", "aria-live": "polite" },
							flash.text === "" ? null : h("span", { className: "easy-create-flash" + (flash.error ? " is-error" : "") }, flash.text)
						)
					);
				}

				if (modifyOpen) {
					const candidates = visiblePackEntries();
					return h("section", { className: "easy-sec easy-create easy-create-picker", id: "easy-sec-create" },
						h("div", { className: "easy-sec-head", key: "head" },
							h("button", {
								type: "button",
								className: "easy-create-back",
								title: "返回创作",
								onClick: closeModifyPicker
							}, "← 返回"),
							h("span", { className: "easy-sec-title", key: "t" }, "选择要修改的风格包"),
							h("span", { className: "easy-sec-en", key: "e" }, "SELECT PACKS"),
							h("span", { className: "easy-sec-note", key: "n" }, "可单选或多选")
						),
						h("p", { className: "easy-create-desc", key: "desc" }, "勾选需要修改的风格包（可单选或多选），排列顺序与「风格」页当前顺序一致；确认后进入制作模式选择。"),
						h("div", { className: "easy-packs-grid easy-create-pickgrid", key: "grid", role: "group", "aria-label": "选择要修改的风格包" },
							candidates.map((entry) => {
								const on = modifyPicks.includes(entry.id);
								const def = packDefs[entry.id];
								const name = def !== undefined && typeof def.name === "string" && def.name !== ""
									? def.name : (entry.name || entry.id);
								const en = def === undefined ? entry.en : (def.en || entry.en);
								const tagline = def === undefined ? entry.tagline : (def.tagline || entry.tagline);
								return h("div", { key: entry.id, className: "easy-packcard-cell" },
									h("button", {
										type: "button",
										className: "easy-packcard" + (on ? " is-picked" : "") + " " + (PACK_CARD_CLASS[entry.id] || ""),
										"aria-pressed": on ? "true" : "false",
										title: name
											+ (tagline === undefined || tagline === "" ? "" : " · " + tagline)
											+ (on ? "（已选）" : " — 点击选择"),
										style: entry.plateBase === undefined ? undefined : {
											backgroundColor: entry.plateBase,
											backgroundImage: entry.plate,
											backgroundSize: "cover"
										},
										onClick: () => toggleModifyPick(entry.id)
									},
										h("span", { className: "easy-packcard-name", key: "n", "data-name-len": packNameLength(name) }, name),
										h("span", { className: "easy-packcard-en", key: "e" }, en || ""),
										on ? h("span", { className: "easy-packcard-picked", key: "p" }, "✓") : null
									)
								);
							})
						),
						h("div", { className: "easy-create-pickfoot", key: "pickfoot" },
							h("span", { className: "easy-create-pickcount", key: "c" }, "已选 " + modifyPicks.length + " 个"),
							h("button", {
								type: "button",
								className: "easy-create-btn",
								key: "cancel",
								title: "取消选择并返回创作页",
								onClick: closeModifyPicker
							}, "取消"),
							h("button", {
								type: "button",
								className: "easy-create-btn",
								key: "ok",
								disabled: modifyPicks.length === 0,
								title: modifyPicks.length === 0 ? "请至少选择一个风格包" : "确认选择并进入制作模式选择",
								onClick: () => confirmModify()
							}, "确认选择")
						),
						h("div", { className: "easy-create-foot", key: "foot", role: "status", "aria-live": "polite" },
							flash.text === "" ? null : h("span", { className: "easy-create-flash" + (flash.error ? " is-error" : "") }, flash.text)
						)
					);
				}

				return h("section", { className: "easy-sec easy-create", id: "easy-sec-create" },
					h("div", { className: "easy-sec-head", key: "head" },
						h("span", { className: "easy-sec-title", key: "t" }, "创作"),
						h("span", { className: "easy-sec-en", key: "e" }, "CREATION"),
						h("span", { className: "easy-sec-note", key: "n" }, "新开会话 · 消耗 Token")
					),
					h("p", { className: "easy-create-desc", key: "desc" }, "制作自己的风格包并添加到插件，或对插件内已有风格包进行个性化改造。需要新开会话调用 Skill（插件内已集成），并会消耗 Token；这里只生成并复制提示词，不会直接执行。"),
					h("div", { className: "easy-create-field", key: "targets" },
						h("label", { className: "easy-create-label", htmlFor: "easy-create-targets" }, "创作目标"),
						h("div", { className: "easy-create-control" },
							h("div", { className: "easy-create-dirrow" },
								h("input", {
									id: "easy-create-targets",
									className: "easy-create-input",
									type: "text",
									value: store.targets,
									placeholder: "输入角色或风格名称，例如：隧铠、韩立",
									"aria-label": "创作目标",
									onChange: (event) => persist({ targets: event.target.value }),
									ref: targetRef
								}),
								h("button", {
									type: "button",
									className: "easy-create-btn",
									title: "清空创作目标",
									disabled: store.targets === "",
									onClick: () => {
										persist({ targets: "" });
										if (targetRef.current !== null && typeof targetRef.current.focus === "function") targetRef.current.focus();
									}
								}, "清空")
							),
							h("div", { className: "easy-create-hint" }, "多个目标用顿号（、）或空格隔开，也支持逗号与分号。")
						)
					),
					h("div", { className: "easy-create-field", key: "collect" },
						h("span", { className: "easy-create-label" }, "一键收集"),
						h("div", { className: "easy-create-control" },
							h("div", { className: "easy-create-bar" },
								h("span", { className: "easy-create-barhint" }, "生成用于收集目标图片与文案素材的提示词（自动复制）"),
								h("button", {
									type: "button",
									className: "easy-create-btn",
									title: "生成素材收集提示词并复制到剪贴板",
									onClick: () => requestAction("collect")
								}, "一键收集")
							),
							h("div", { className: "easy-create-prompt" },
								h("textarea", {
									className: "easy-create-textarea",
									rows: 3,
									spellCheck: false,
									"aria-label": "一键收集提示词",
									placeholder: "点击「一键收集」生成提示词，也可在此直接编辑",
									value: store.collectPrompt,
									onChange: (event) => persist({ collectPrompt: event.target.value })
								}),
								h("div", { className: "easy-create-promptbtns" },
									h("button", { type: "button", className: "easy-create-btn", title: "复制当前文案", onClick: () => copyPrompt(store.collectPrompt) },
										"复制"),
									h("button", { type: "button", className: "easy-create-btn", title: "清空当前文案", onClick: () => persist({ collectPrompt: "" }) }, "清空")
								)
							)
						)
					),
					h("div", { className: "easy-create-field", key: "dir" },
						h("span", { className: "easy-create-label" }, "默认素材收集文件夹"),
						h("div", { className: "easy-create-control" },
							h("div", { className: "easy-create-dirrow" },
								h("input", {
									className: "easy-create-input",
									type: "text",
									value: dirDraft,
									placeholder: "未选择（点击「选择」，或直接粘贴文件夹绝对路径）",
									"aria-label": "默认素材收集文件夹路径",
									onChange: (event) => setDirDraft(event.target.value),
									onBlur: () => commitDir(dirDraftRef.current),
									onKeyDown: (event) => {
										if (event.key === "Enter") {
											event.preventDefault();
											commitDir(dirDraftRef.current);
										}
									}
								}),
								h("button", {
									type: "button",
									className: "easy-create-btn",
									disabled: busyDir,
									title: "选择默认素材收集文件夹",
									onClick: () => { void chooseDir(); }
								}, busyDir ? "选择中…" : "选择"),
								h("button", {
									type: "button",
									className: "easy-create-btn",
									title: "清空默认素材收集文件夹",
									onClick: () => commitDir("")
								}, "清空")
							),
							h("div", { className: "easy-create-hint" + (missing ? " is-warn" : "") },
								missing ? "尚未设置默认素材收集文件夹；生成提示词前需要先选择。" : "保存后自动带入上下两套提示词；清空后需要重新选择。"),
							guardOpen && missing ? h("div", { className: "easy-create-guard", key: "guard", role: "alert" },
								h("span", null, "请先选择默认素材收集文件夹，选定后会自动继续生成并复制当前提示词。"),
								h("button", { type: "button", className: "easy-create-btn", onClick: () => { void chooseDir(); } }, "去选择")
							) : null
						)
					),
					h("div", { className: "easy-create-actions", key: "actions" },
						h("button", { type: "button", className: "easy-create-btn", title: "选择制作时参考的风格包（可不选）", onClick: () => openReferencePicker(null) }, "参考风格" + (effectiveRefs.length > 0 ? "（" + effectiveRefs.length + "）" : "")),
						h("button", { type: "button", className: "easy-create-btn", title: "生成快速制作提示词", onClick: () => requestAction("quick") }, "快速制作"),
						h("button", { type: "button", className: "easy-create-btn", title: "生成个性化制作提示词（框架默认制作模式）", onClick: () => requestAction("personal") }, "个性化制作"),
						h("button", { type: "button", className: "easy-create-btn", title: "生成自定义修改已有风格包的提示词", onClick: () => requestAction("modify") }, "自定义修改")
					),
					h("div", { className: "easy-create-prompt", key: "makePrompt" },
						h("textarea", {
							className: "easy-create-textarea",
							rows: 4,
							spellCheck: false,
							"aria-label": "制作或修改提示词",
							placeholder: "点击上方「快速制作 / 个性化制作 / 自定义修改」生成提示词，也可在此直接编辑",
							value: store.makePrompt,
							onChange: (event) => persist({ makePrompt: event.target.value })
						}),
						h("div", { className: "easy-create-promptbtns" },
							h("button", { type: "button", className: "easy-create-btn", title: "复制当前文案", onClick: () => copyPrompt(store.makePrompt) },
										"复制"),
							h("button", { type: "button", className: "easy-create-btn", title: "清空当前文案", onClick: () => persist({ makePrompt: "" }) }, "清空")
						)
					),
					h("div", { className: "easy-create-foot", key: "foot", role: "status", "aria-live": "polite" },
						flash.text === "" ? null : h("span", { className: "easy-create-flash" + (flash.error ? " is-error" : "") }, flash.text)
					),
					refRemind === null ? null : h("div", {
						className: "easy-create-remind",
						key: "remind",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": "未选择参考风格"
					},
						h("div", { className: "easy-create-remindbox" },
							h("div", { className: "easy-create-remindtitle" }, "未选择参考风格"),
							h("div", { className: "easy-create-remindtext" }, "可以先选择参考风格，也可以不选参考任何风格包（自由创作）。"),
							h("div", { className: "easy-create-remindbtns" },
								h("button", { type: "button", className: "easy-create-btn", onClick: () => chooseRefFromRemind(refRemind) }, "去选择参考风格"),
								h("button", { type: "button", className: "easy-create-btn", onClick: () => dismissRefRemind(refRemind) }, "不选参考，继续")
							)
						)
					)
				);
			}

			// ── the page ────────────────────────────────────
			function SettingsSection() {
				const [rev, setRev] = React.useState(0);
				const [hostVersion, setHostVersion] = React.useState(HOST_VERSION.value);
				const [collapsed, setCollapsed] = React.useState({});
				const [zoomOpen, setZoomOpen] = React.useState(false);
				const [query, setQuery] = React.useState("");
				// Which guide-bar tab is showing. Persisted in localStorage so the
				// console reopens where it was left, the way the host's own settings
				// pages remember their section.
				const [tab, setTab] = React.useState(() => {
					const stored = readJson(TAB_KEY);
					const id = stored === null ? null : stored.id;
					return typeof id === "string" && id !== "" ? id : "global";
				});
				// The 壁纸 tab's sub-view. `library` is the resource browser with
				// a 返回 bar; `status` is the default readout. Deliberately NOT
				// persisted: reopening the console should land on the status
				// strip, not on a view the user left in a browsing mood.
				const [wallView, setWallView] = React.useState("status");
				// One runtime snapshot shared by both tabs. `WallpaperPanel` owns
				// the poll (it already re-reads for its countdown), and publishes
				// the snapshot upward through this callback so 播放 can show the
				// same 「待点击开启」 without running a second interval.
				const [wallLive, setWallLive] = React.useState(null);
				// Bumped after 全部重置 so the wallpaper panel can drop the state the
				// header cannot reach: an open list editor, the cursor, and the two
				// scan caches it keeps in memory.
				const [resetEpoch, setResetEpoch] = React.useState(0);
				// 全部重置 is the only control here that deletes work. The page buttons
				// stay one-click (8.B of the 0.12.0 review); this one arms first.
				const [armAll, setArmAll] = React.useState(false);
				const [allNote, setAllNote] = React.useState("");
				const [pageNotes, setPageNotes] = React.useState({});

				React.useEffect(() => {
					// The settings dialog only exists inside a mounted shell, so
					// opening it is the one reliable moment to ask whether this DSH
					// build still has the class prefixes the theme targets.
					checkShellNow();
					return subscribe(() => setRev((value) => value + 1));
				}, []);
				React.useEffect(() => {
					let alive = true;
					loadHostVersion().then((version) => {
						if (alive && version !== "") setHostVersion(version);
					});
					return () => { alive = false; };
				}, []);

				const def = packDefs[activePackId];
				const toggles = def === undefined || !Array.isArray(def.toggles) ? [] : def.toggles;
				const groups = def === undefined || !Array.isArray(def.groups) ? [] : def.groups;
				let enabledPack = 0;
				for (const toggle of toggles) if (packToggle(activePackId, toggle.key)) enabledPack += 1;
				// The one predicate both the 默认 section and this page's footer
				// read. Two copies would drift: a pack carrying only a slider and
				// no switches would then show 「没有可调的开关」 above a live
				// reset button. Written once, asserted once.
				const packHasSettings = toggles.length > 0 || groups.length > 0;

				const needle = query.trim().toLowerCase();				const matches = (item) => {
					if (needle === "") return true;
					const blob = (item.label + " " + item.en + " " + item.key + " " + (item.desc || "")).toLowerCase();
					return blob.indexOf(needle) !== -1;
				};
								// The search box advertises 缩放, so the hub's own sections have to
				// answer to it too —otherwise the placeholder promises a filter the
				// layout block ignores.
				const searcher = (items) => {
					if (needle === "") return true;
					return items.some((item) => matches(item));
				};
				const showLayout = searcher([ZOOM_ALL].concat(ZOOMS).concat([PIN_BOTTOM, BADGE_POWER]).concat(BADGE_NUMS));
				// The roster index is built from the roster itself: a hardcoded
				// label would stop a search for a character's name from matching
				// the card that carries it.
				const showPacks = searcher(PACK_ROSTER.map((entry) => ({
					key: entry.id,
					label: entry.name,
					en: entry.en,
					desc: entry.tagline
				})).concat([{ key: "pack", label: "风格 切换 样式", en: "STYLE PACK", desc: "" }]));
				const showCreate = searcher([
					{ key: "create", label: "创作 一键收集 快速制作 个性化制作 自定义修改 素材收集 提示词 默认素材收集文件夹", en: "CREATE CREATION", desc: "制作或修改风格包" }
				]);
				const showSystem = searcher([
					{ key: "autoStart", label: SYSTEM_LABEL + " 开机自动启动", en: "AUTO START", desc: "" },
					{ key: "autoMaximize", label: "启动后窗口最大化", en: "AUTO MAXIMIZE", desc: "" }
				]);
				const showGuide = needle === "";

				// ── the guide bar's tabs ────────────────────────
				// The console outgrew a single column: packs, layout, system and the
				// active style's own switches were stacked in one scroll. The tab bar
				// splits that into six views.
				//
				// 全局设置 / 风格包 / 壁纸 / 播放 carry what exists. 个性化 is
				// declared now and deliberately empty: a tab that promises a
				// feature it cannot deliver is worse than no tab, so it says
				// plainly that it is not built yet instead of rendering a blank page.
				//
				// 播放 was the other placeholder until 0.9.0. It is a real panel
				// now, and the appearance + fit blocks moved there from 壁纸 —
				// see `buildPlaybackPanel()` for why the split falls where it does.
				//
				// A search pins the bar to "all": filtering across tabs would hide
				// hits inside a tab the reader is not looking at.
				const TABS = [
					{ id: "global", label: "全局设置", en: "GLOBAL" },
					{ id: "packs", label: "风格包", en: "STYLE PACKS" },
					{ id: "create", label: "创作", en: "CREATION" },
					{ id: "wallpaper", label: "壁纸", en: "WALLPAPER" },
					{ id: "playback", label: "播放", en: "PLAYBACK" },
					{ id: "personal", label: "个性化", en: "PERSONAL" }
				];
				// A search ignores the tab choice and shows every matching section.
				const activeTab = needle === "" ? tab : "all";
				const tabShows = (id) => activeTab === "all" || activeTab === id;

				// The strip is one tab stop, not six: the selected tab carries
				// tabindex 0 and the arrows move the selection between them, which is
				// what a WAI-ARIA tablist is expected to do. A search disables the
				// strip instead, because no tab can change what a filtered body shows.
				const focusTab = (id) => {
					setTab(id);
					// Remembered outside `easy-cfg` so 「恢复默认」 leaves it be.
					writeJson(TAB_KEY, { id });
					const node = document.getElementById("easy-tab-" + id);
					if (node !== null && node !== undefined && typeof node.focus === "function") node.focus();
				};
				const onTabKeyDown = (event) => {
					if (needle !== "") return;
					const key = event && event.key;
					const at = TABS.findIndex((item) => item.id === tab);
					let next = null;
					if (key === "ArrowRight") next = TABS[(at + 1) % TABS.length].id;
					else if (key === "ArrowLeft") next = TABS[(at - 1 + TABS.length) % TABS.length].id;
					else if (key === "Home") next = TABS[0].id;
					else if (key === "End") next = TABS[TABS.length - 1].id;
					if (next === null) return;
					event.preventDefault();
					focusTab(next);
				};

				// Armed for four seconds, cancelled by a second click, by Escape, or
				// by the timer. The listener is guarded because the offline suite
				// renders this component against a DOM stub that has no key events.
				React.useEffect(() => {
					if (!armAll) return undefined;
					const timer = setTimeout(() => setArmAll(false), 4000);
					const onKey = (event) => { if (event.key === "Escape") setArmAll(false); };
					if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
						document.addEventListener("keydown", onKey);
					}
					return () => {
						clearTimeout(timer);
						if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
							document.removeEventListener("keydown", onKey);
						}
					};
				}, [armAll]);

				// 全部重置 is FACTORY, not "all four page buttons at once". 0.12.0's page
				// buttons deliberately keep the folder path and the rotation lists; this
				// one deletes both, which is why it is the only armed control in the
				// console and why its copy names the loss.
				//
				// `pack` is reset too — with CFG_DEFAULTS.pack, which is 清宵, the
				// value a fresh install carries. (The 默认 CARD is a mode, not this
				// record's default; its own tagline says so.)
				const resetAll = () => {
					// 1. hub config, including which style is mounted
					const patch = {};
					for (const key of Object.keys(CFG_DEFAULTS)) patch[key] = CFG_DEFAULTS[key];
					applyHubPatch(patch);
					// 2. every LOADED character's switches, not only the active one: the
					// next thing the user does may be switching style
					for (const packId of Object.keys(packDefs)) {
						const defaults = packDefaults(packId);
						const store = ensurePackCfg(packId);
						for (const key of Object.keys(defaults)) store[key] = defaults[key];
						savePackCfg(packId, store);
					}
					if (def !== undefined) {
						applyPackClasses();
						repaintPack();
					}
					// 3. both halves of the wallpaper record
					writeJson(WALL_KEY, {
						...WALL_DEFAULTS, ...resetPatch("wallpaper"), ...resetPatch("playback")
					});
					// 4. and the content no page reset would touch
					removeKey(WALL_LIST_KEY);
					removeKey(WALL_WE_KEY);
					removeKey(WALL_HIDDEN_KEY);
					removeKey(WALL_ROT_KEY);
					removeKey(CREATE_KEY);
					removeKey(PACK_LAYOUT_KEY);
					// 5. console state that is not a setting
					setQuery("");
					setCollapsed({});
					setArmAll(false);
					setResetEpoch((value) => value + 1);
					setAllNote("已全部重置：六个分页签回到默认，文件夹、轮播列表、已移除记录、创作区、风格包排序/隐藏记录与扫描缓存已清空。系统优化未改动。");
					emitCfg();
				};

				// The two page footers added in 0.13.0. `global` writes hub config;
				// `packs` writes the ACTIVE character's store only (9.A), so the other
				// two characters keep whatever was set for them.
				const resetPage = (scope) => {
					if (scope === "packs") {
						// The button is disabled in both cases, but the function has
						// to be complete on its own: it used to write an empty record
						// to `easy-pack-none` and then report 「已恢复默认。」
						if (!packHasSettings) {
							setPageNotes((prev) => ({
								...prev,
								packs: def === undefined
									? "这个风格包没加载，没有可重置的开关。"
									: "先选一个风格包，只重置当前已选择的风格包，不影响其他"
							}));
							return;
						}
						const defaults = packDefaults(activePackId);
						const store = ensurePackCfg(activePackId);
						for (const key of Object.keys(defaults)) store[key] = defaults[key];
						savePackCfg(activePackId, store);
						applyPackClasses();
						repaintPack();
						emitCfg();
						setPageNotes((prev) => ({ ...prev, packs: "已恢复默认。" }));
						return;
					}
					applyHubPatch(hubResetPatch(scope));
					setPageNotes((prev) => ({ ...prev, [scope]: "已恢复默认。" }));
				};

				const zoomValues = ZOOMS.map((zoom) => Number(cfg[zoom.key]));
				const zoomUnified = zoomValues.every((value) => value === zoomValues[0]);
				// Snap the average to the slider's own step so the row never shows a
				// value the control cannot hold.
				const zoomAllRaw = zoomValues.reduce((a, b) => a + b, 0) / zoomValues.length;
				const zoomAllValue = zoomUnified
					? zoomValues[0]
					: clampSpec(ZOOM_ALL, Math.round(zoomAllRaw / ZOOM_ALL.step) * ZOOM_ALL.step);
				const zoomTuned = ZOOMS.some((zoom) => Number(cfg[zoom.key]) !== 100);
				const zoomSummary = zoomTuned ? "已调整 " + ZOOMS.filter((zoom) => Number(cfg[zoom.key]) !== 100).length + " 项" : "全部 100%";

				// A character may hang continuous or free-text settings off a group
				// alongside its switches; both render inside the same group body.
				const groupSliders = (groupId) => packSliderSpecs(activePackId)
					.filter((spec) => spec.group === groupId)
					.filter((spec) => matches(spec))
					.map((spec) => PackSliderRow(activePackId, spec));
				const groupFields = (groupId) => packFieldSpecs(activePackId)
					.filter((spec) => spec.group === groupId)
					.filter((spec) => matches(spec))
					.map((spec) => PackFieldRow(activePackId, spec));

				const groupViews = groups.map((group) => {
					const rows = toggles.filter((toggle) => toggle.group === group.id).filter(matches);
					const onCount = rows.filter((toggle) => packToggle(activePackId, toggle.key)).length;
					// A search forces every group open: hiding the hit inside a
					// collapsed group would look like a bug.
					//
					// Groups are collapsed by DEFAULT as of 0.9.0. The pack tab
					// stacks seven groups for 赛博朋克, and expanded they pushed the
					// card picker off the first screen — the reader scrolled past
					// two dozen switches to reach the thing they came to change.
					// The store therefore records *open* groups, not closed ones:
					// an absent key means folded. A group header still shows its
					// name, its note and its `on / total` count, so the summary is
					// never hidden with the rows.
					const isCollapsed = needle === "" && collapsed[group.id] !== true;
					const allOn = rows.length > 0 && onCount === rows.length;
					return {
						group, rows, onCount, isCollapsed, allOn,
						toggle: () => setCollapsed((prev) => {
							const next = { ...prev };
							// Folded unless explicitly opened, so the click flips
							// "absent" → open and "open" → absent.
							if (next[group.id] === true) delete next[group.id];
							else next[group.id] = true;
							return next;
						}),
						setAll: (value) => {
							const store = ensurePackCfg(activePackId);
							for (const toggle of rows) store[toggle.key] = value;
							savePackCfg(activePackId, store);
							applyPackClasses();
							emitCfg();
						}
					};
				}).filter((entry) => entry.rows.length > 0
					// a group may be carried entirely by a slider or a text field
					|| packSliderSpecs(activePackId).some((spec) => spec.group === entry.group.id && matches(spec))
					|| packFieldSpecs(activePackId).some((spec) => spec.group === entry.group.id && matches(spec)));

				// Every switch the page actually renders: the pack's own, plus the
				// hub's pin-to-bottom and readout power. Counting only some of them
				// makes the meter disagree with the visible page (most obviously in
				// the neutral state, where it would read "1 / 1").
				const hubSwitches = [PIN_BOTTOM.key, BADGE_POWER.key];
				const totalEnabled = enabledPack + hubSwitches.filter((key) => cfg[key] === true).length;
				const totalRows = toggles.length + hubSwitches.length;
				return h("div", { className: "easy-set" },
					// ── header ──────────────────────────────────────
					h("header", { className: "easy-set-head", key: "head" },
						h("div", { className: "easy-set-eyebrow", key: "eb" }, "EASY STYLE // 简单风格"),
						h("div", { className: "easy-set-headrow", key: "hr" },
							h("h2", { className: "easy-set-title", key: "t" }, "简单风格"),
							h("div", { className: "easy-set-sub", key: "s" },
								"六个分页签分开管理全局、风格包、创作、壁纸、播放与个性化，改动立即生效，无需刷新页面。"),
							// The meter counts what the page can switch, which is the pack's own
							// switches plus the centre's two — so the label has to say
							// "项" and the title has to name the two, or the figure
							// reads as a miscount of the visible page.
							h("div", {
								className: "easy-set-meter", key: "m",
								title: "含 2 项中心开关（消息自动贴底、缩放提示）；当前风格自身的开关共 " + toggles.length + " 项。"
							},
								h("span", { className: "easy-set-meterlead" }, "已开启"),
								h("span", { className: "easy-set-meternum" }, String(totalEnabled)),
								h("span", { className: "easy-set-meterden" }, " / " + totalRows + " 项")
							)
						),
						h("div", { className: "easy-set-tools", key: "tools" },
							h("input", {
								className: "easy-set-search",
								type: "search",
								value: query,
								placeholder: "搜索：风格 / 字体 / 缩放 / 提示 / 标题 …",
								"aria-label": "搜索设置项",
								onChange: (event) => setQuery(event.target.value)
							}),
							h("button", {
								type: "button",
								className: "easy-set-reset" + (armAll ? " is-armed" : ""),
								// The title carries the whole loss list: the label can only
								// say "all", and "all" does not read as "your folder and your
								// lists are about to go".
								title: armAll
									? "再点一次确认：六个分页签回到默认，文件夹路径与轮播列表会被清空，风格回到清宵"
									: "六个分页签全部回到默认；会清空文件夹路径、轮播列表与扫描缓存，风格回到清宵。系统优化不动",
								"aria-live": "polite",
								onClick: () => {
									if (!armAll) { setArmAll(true); setAllNote(""); return; }
									resetAll();
								}
							}, armAll ? "确认全部重置？" : "全部重置")
						),
						// What just happened, for the cases where the visible change is
						// subtle (nothing on this tab moved, but three caches were deleted).
						allNote === "" ? null : h("div", { className: "easy-sec-foot", key: "allnote" }, allNote)
					),

					// ── first-run guide ─────────────────────────────
					cfg.guide === true && showGuide
						? h("div", { className: "easy-set-guide", key: "guide" },
							h("span", { className: "easy-set-guidetitle", key: "t" }, "第一次用？"),
							h("span", { className: "easy-set-guidebody", key: "b" },
								"上面点风格名换装；下面的缩放、提示与系统优化与风格无关，换风格不会重置。"),
							h("button", {
								type: "button",
								className: "easy-set-guideclose",
								key: "c",
								"aria-label": "关闭引导",
								onClick: () => setHubCfg("guide", false)
							}, "✕")
						)
						: null,

					// ── build-drift warning ─────────────────────────
					shellState.checked && shellState.missing.length > 0
						? h("section", { className: "easy-set-warn", key: "warn", role: "status" },
							h("div", { className: "easy-set-warntitle", key: "t" }, "这套 DSH 构建和主题对不上"),
							h("div", { className: "easy-set-warnbody", key: "b" },
								"下面这些结构没找到：" + shellState.missing.join("、") +
								"。对应的模块会静默失效（不报错，只是样式不再生效）——升级 DSH 之后需要同步修改选择器。")
						)
						: null,

					// ── characters ──────────────────────────────────
					// Rendered inside the 风格包 tab, not here: the guide bar
					// decides which view is on screen.

					// ── guide bar ───────────────────────────────────
					// The tab strip, then whichever view it selects. A search takes
					// over the whole body and greys the strip out, because a filter
					// that hides hits inside an unselected tab reads as a bug.
					h("nav", {
						className: "easy-tabs" + (needle === "" ? "" : " is-searching"),
						key: "tabs",
						role: "tablist",
						"aria-label": "简单风格分栏"
					},
						TABS.map((item) => h("button", {
							type: "button",
							key: item.id,
							id: "easy-tab-" + item.id,
							role: "tab",
							className: "easy-tab" + (activeTab === item.id ? " is-on" : ""),
							"aria-selected": activeTab === item.id ? "true" : "false",
							"aria-controls": "easy-panel-" + item.id,
							// A filtered body ignores the choice, so the tab is announced
							// as disabled rather than looking clickable and doing nothing.
							"aria-disabled": needle === "" ? "false" : "true",
							tabIndex: needle !== "" ? -1 : (activeTab === item.id ? 0 : -1),
							title: item.label,
							onClick: () => { if (needle === "") focusTab(item.id); },
							onKeyDown: onTabKeyDown
						},
							h("span", { className: "easy-tablabel", key: "l" }, item.label)
						)),
						needle === ""
							? null
							: h("span", { className: "easy-tabs-note", key: "n" }, "搜索时显示全部")
					),

					// ── global settings tab ─────────────────────────
					tabShows("global") ? h("div", {
						className: "easy-panel", key: "panel-global", id: "easy-panel-global", role: "tabpanel",
						"aria-labelledby": "easy-tab-global"
					},
						// ── global layout ───────────────────────────────
						showLayout ? h("section", { className: "easy-sec", key: "layout" },
						h("div", { className: "easy-sec-head", key: "head" },
							h("span", { className: "easy-sec-title", key: "t" }, "全局布局"),
							h("span", { className: "easy-sec-en", key: "e" }, "LAYOUT"),
							h("span", { className: "easy-sec-note", key: "h" }, zoomSummary)
						),
						h("div", { className: "easy-sec-rows", key: "rows" },
							ZoomRow(ZOOM_ALL, zoomAllValue, {
								mixed: !zoomUnified,
								onChange: (value) => {
									const patch = {};
									for (const zoom of ZOOMS) patch[zoom.key] = value;
									patch[ZOOM_ALL.key] = value;
									applyHubPatch(patch);
								}
							}),
							h("button", {
								type: "button",
								className: "easy-grouphead",
								key: "fold",
								"aria-expanded": zoomOpen ? "true" : "false",
								onClick: () => setZoomOpen((value) => !value)
							},
								h("span", { className: "easy-chev" + (zoomOpen ? "" : " is-collapsed"), key: "c" }, "▾"),
								h("span", { className: "easy-grouptitle", key: "t" }, "分栏缩放"),
								h("span", { className: "easy-groupen", key: "e" }, "PANEL ZOOMS"),
								h("span", { className: "easy-groupcount", key: "n" }, zoomUnified ? "统一 " + zoomValues[0] + "%" : "混合")
							),
							zoomOpen
								? h("div", { key: "zr" }, ZOOMS.map((zoom) => ZoomRow(zoom, cfg[zoom.key])))
								: null,
							SwitchRow(PIN_BOTTOM, cfg.pinBottom === true, { onChange: (next) => setHubCfg("pinBottom", next) }),
							// 对话高度, then 留白高度, then 界面不透明度 (0.25.0). The two gaps
							// are read as a pair — the tighter one first, because it is the one
							// that changes where the text stops — and the tint goes after both,
							// since it is not a gap at all.
							//
							// 留白高度 sits directly below 消息自动贴底 on purpose. Decision (a):
							// disabled while pinning is off — with nothing pinning the gap has no
							// meaning, and greying out says why more clearly than hiding the row
							// would. 对话高度 is NOT greyed out: it applies with the pin on or off.
							SpecRow(CHAT_GAP),
							SCROLL_PAD_ROW(),
							SpecRow(UI_ALPHA),
							// One line, not a line plus a footnote. The footnote's only
							// job was to warn that the gesture overrides the browser's
							// own page zoom, and that fits after the shortcut — a
							// second row for it was 32px of this page.
							h("div", { className: "easy-keys", key: "keys" },
								h("span", { className: "easy-key", key: "k1" }, "Ctrl"),
								h("span", { key: "p1" }, "+"),
								h("span", { className: "easy-key", key: "k2" }, "滚轮"),
								h("span", { key: "t" }, "缩放三栏 · 每档 5% · 会接管浏览器的整页缩放")
							),
							// ── zoom hint: the switch, and nothing else ────
							//
							// Requirement 3 of 0.14.0: only the 「显示缩放效果」
							// row stays. The sub-heading, the placement footnote and
							// the two number rows (提示大小 / 提示停留) are gone.
							//
							// The two values are NOT deleted: `badgeScale` and
							// `badgeHold` keep their defaults, the runtime still reads
							// them, and both moved into `HUB_RESET_KEEP` so no page
							// reset can rewrite a number the user cannot see.
							SwitchRow(BADGE_POWER, cfg[BADGE_POWER.key] === true, {
								onChange: (next) => setHubCfg(BADGE_POWER.key, next)
							})
						)
					) : null,

					// ── host system optimisations ───────────────────
					showSystem ? h(SystemBlock, { key: "sys" }) : null,
					// ── this page's reset ──
					// 系统优化 is not in the scope: those two switches are operating
					// system state, and the plugin has no "turn auto-start off" default
					// to restore them to (8.A).
					h("div", { className: "easy-tabfoot", key: "reset" },
						h("span", { className: "easy-tabfoottext" },
							pageNotes.global === undefined
								? "只重置这一页：缩放、两种高度、界面不透明度与缩放提示。系统优化不动。"
								: pageNotes.global),
						h("button", {
							type: "button",
							className: "easy-set-reset",
							title: "把「全局设置」这一页恢复为默认值；不动当前风格、系统优化与壁纸",
							onClick: () => resetPage("global")
						}, "恢复默认")
					)
					) : null,

					// ── style packs tab ─────────────────────────────
					tabShows("packs") ? h("div", {
						className: "easy-panel", key: "panel-packs", id: "easy-panel-packs", role: "tabpanel",
						"aria-labelledby": "easy-tab-packs"
					},
						// ── characters ──────────────────────────────────
						showPacks
							? h(PackCards, { key: "packs" })
							: null,



						// ── the active style's own switches ─────────────
						def === undefined
						? h("section", { className: "easy-sec", key: "noload" },
							h("div", { className: "easy-sec-head" },
								h("span", { className: "easy-sec-title" }, rosterName(activePackId) + " · 风格设置"),
								h("span", { className: "easy-sec-en" }, "STYLE SETTINGS"),
								h("span", { className: "easy-sec-note" }, packErrors[activePackId] === undefined ? "风格包尚未加载完成…" : "加载失败")
							),
							h("div", { className: "easy-sec-foot" },
								"这个风格包没有加载起来。点卡片重试，或切到「默认」确认全局功能是否正常。")
						)
						: packHasSettings
						? h("section", { className: "easy-sec", key: "pack-" + activePackId },
							h("div", { className: "easy-sec-head", key: "head" },
								h("span", { className: "easy-sec-title", key: "t" }, (def.name || activePackId) + " · 风格设置"),
								h("span", { className: "easy-sec-en", key: "e" }, "STYLE SETTINGS"),
								h("span", { className: "easy-sec-note", key: "n" }, enabledPack + " / " + toggles.length + " 开启")
							),
							h("div", { className: "easy-sec-rows", key: "rows" },
								groupViews.length === 0
									? h("div", { className: "easy-set-empty" }, "没有匹配「" + query + "」的开关。")
									: groupViews.map((entry) => h("div", {
										className: "easy-group" + (entry.isCollapsed ? " is-collapsed" : ""),
										key: entry.group.id
									},
										h("div", { className: "easy-groupbar", key: "bar" },
											h("button", {
												type: "button",
												className: "easy-grouphead",
												"aria-expanded": entry.isCollapsed ? "false" : "true",
												onClick: entry.toggle
											},
												h("span", { className: "easy-chev" + (entry.isCollapsed ? " is-collapsed" : ""), key: "c" }, "▾"),
												h("span", { className: "easy-grouptitle", key: "t" }, entry.group.label),
												h("span", { className: "easy-groupen", key: "e" }, entry.group.en),
												h("span", {
													className: "easy-groupcount" + (entry.onCount === entry.rows.length ? " is-full" : "") +
														(entry.onCount === 0 ? " is-off" : ""),
													key: "n"
												}, entry.onCount + "/" + entry.rows.length)
											),
											h("button", {
												type: "button",
												className: "easy-groupall" + (entry.allOn ? " is-on" : ""),
												onClick: () => entry.setAll(!entry.allOn)
											}, entry.allOn ? "全关" : "全开")
										),
										h("div", { className: "easy-groupnote", key: "note" }, entry.group.note),
										h("div", { className: "easy-sec-rows", key: "rows" },
											entry.rows.map((toggle) => SwitchRow(
												toggle,
												packToggle(activePackId, toggle.key),
												{ onChange: (next) => setPackToggle(activePackId, toggle.key, next) }
											)),
											groupSliders(entry.group.id),
											groupFields(entry.group.id)
										)
									))
							)
						)
						: h("section", { className: "easy-sec", key: "neutral" },
							h("div", { className: "easy-sec-head" },
								h("span", { className: "easy-sec-title" }, "默认 · 风格设置"),
								h("span", { className: "easy-sec-en" }, "STYLE SETTINGS"),
								h("span", { className: "easy-sec-note" }, "没有可调的开关")
							),
							h("div", { className: "easy-sec-foot" },
								"没有加载风格包，只有全局层；切到这里可以排除风格干扰。")
						),
					// ── this page's reset ──
					// The ACTIVE character only (9.A): a page reset must not reach into
					// the other two, because their switches are not on this page and the
					// user cannot see what would change. `pack` itself is out of scope
					// too — the card grid above IS how you choose it.
					//
					// Three states, one button, always in the same place so switching
					// characters never shifts the page (1.B of the 0.13.1 review):
					//   no character      → the footer asks you to pick one first
					//   failed to load    → nothing to reset, and the reason IS the state
					//   a real character  → resets that one only
					// In the first two the button is DISABLED rather than clickable: the
					// sentence beside it is already the instruction, and a grey button
					// next to 「先选一个风格包」 reads as one thought. A clickable
					// button that only reports it had nothing to do would claim the
					// action was available when it was not.
					h("div", { className: "easy-tabfoot", key: "reset" },
						h("span", { className: "easy-tabfoottext" },
							pageNotes.packs !== undefined
								? pageNotes.packs
								: def === undefined
									? "这个风格包没加载，没有可重置的开关。"
									: packHasSettings
										? "只重置这一页：当前风格的开关。不切换风格，其他风格保留。"
										: "先选一个风格包，只重置当前已选择的风格包，不影响其他"),
						h("button", {
							type: "button",
							className: "easy-set-reset",
							disabled: !packHasSettings,
							title: def === undefined
								? "这个风格包没加载，没有可重置的开关"
								: packHasSettings
									? "把当前风格包自己的开关恢复为默认值；不切换风格"
									: "先在上面选一个风格包，再回来重置",
							onClick: () => resetPage("packs")
						}, "恢复默认")
					)
					) : null,

					// ── creation tab ────────────────────────────────
					tabShows("create") ? h("div", {
						className: "easy-panel", key: "panel-create", id: "easy-panel-create",
						role: "tabpanel", "aria-labelledby": "easy-tab-create"
					},
						showCreate
							? h(CreateSection, { key: "create", epoch: resetEpoch })
							: null
					) : null,

					// ── wallpaper tab ───────────────────────────────
					tabShows("wallpaper") ? h("div", {
						className: "easy-panel", key: "panel-wallpaper",
						id: "easy-panel-wallpaper", role: "tabpanel",
						"aria-labelledby": "easy-tab-wallpaper"
					}, h(WallpaperPanel, {
						key: "wp",
						view: wallView,
						setView: setWallView,
						onLive: setWallLive,
						epoch: resetEpoch
					})) : null,

					// ── playback tab ────────────────────────────────
					// 壁纸 picks the file; 播放 decides how it is drawn and played.
					tabShows("playback") ? h("div", {
						className: "easy-panel", key: "panel-playback",
						id: "easy-panel-playback", role: "tabpanel",
						"aria-labelledby": "easy-tab-playback"
					}, h(PlaybackPanel, { key: "pb", live: wallLive })) : null,

					// ── 个性化 ──────────────────────────────────────
					//
					// Replaces the four-row 「未建设」 plan 0.11.0 shipped. Nothing from that
					// placeholder survives: the rows were inert, so they produced no stored
					// state and there is nothing to migrate.
					tabShows("personal") ? h("div", {
						className: "easy-panel", key: "panel-personal",
						id: "easy-panel-personal", role: "tabpanel",
						"aria-labelledby": "easy-tab-personal"
					}, h(PersonalPanel, { key: "pp" })) : null,

					// ── footer ──────────────────────────────────────
					h("div", { className: "easy-foot", key: "foot" },
						"设置只保存在本机浏览器里 · 系统优化由桌面端执行 · 页签可用左右方向键切换 · 版本 " + (hostVersion || "unknown") +
						(migrated ? " · 已从旧版清宵插件迁移设置" : "")
					)
				);
			}

			return SettingsSection;
		}

		function registerSettingsSection(ctx, subscribe) {
			let React = null;
			try { React = require("react"); } catch (error) { React = null; }
			if (React === null) return;

			const Section = buildSettingsSection(React, subscribe);
			// An "ES" mark for the settings navigation: an E and an S as stroked
			// paths, with Claude's four corner ticks.
			//
			// The ticks are dropped here. This slot draws at 16px (`{ size: 16 }`),
			// where a 1px tick beside a 1.7px stroke is indistinguishable noise —			// the previous mark had them and at 16px they read as a sunburst. The
			// letters themselves stay: they are what makes the icon legible small.
			// Everything is `currentColor` and there is no tile: the nav row draws
			// its own background and colours its icons.
			const Icon = function EasyStyleIcon(props) {
				// The settings shell renders this slot with `{ size: 16 }` beside its
				// own 16px icons; ignoring that made the mark 24px in a 16px row.
				const size = props !== null && props !== undefined && typeof props.size === "number"
					? props.size : 16;
				return React.createElement("svg", {
					width: size, height: size, viewBox: "0 0 24 24",
					fill: "none", stroke: "currentColor",
					strokeLinecap: "round", strokeLinejoin: "round",
					"aria-hidden": "true", focusable: "false"
				},
					React.createElement("path", {
						key: "e", strokeWidth: 1.7,
						d: "M3.048 2.6L9.314 2.6M3.048 2.6L3.048 21.4M3.048 12L8.531 12M3.048 21.4L9.314 21.4"
					}),
					React.createElement("path", {
						key: "s", strokeWidth: 1.7,
						d: "M20.952 5.062C20.952 3.271 18.826 2.6 16.588 2.6C14.014 2.6 12.224 3.831 12.224 6.74C12.224 9.426 14.574 10.433 17.036 11.217C19.61 12.112 20.952 13.119 20.952 16.252C20.952 19.498 19.162 21.4 16.476 21.4C14.014 21.4 12.448 20.169 12.224 18.49"
					})
				);
			};

			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: SECTION_ID,
				order: 46,
				label: () => "简单风格"
			}, Section));

			ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
				name: "settings.section.icon",
				id: SECTION_ID,
				order: 46,
				label: () => "简单风格"
			}, Icon));
		}

		// The id currently being loaded, so the card can say "loading" instead of
		// "in use" while its chunk is still in flight.
		let pendingPack = "";

		function selectPack(packId) {
			if (pendingPack !== "") return Promise.resolve(false);
			// Clicking the active character is a no-op only when it actually
			// mounted; after a boot-time failure it is the retry affordance.
			if (packId === activePackId && mounted !== null) return Promise.resolve(true);
			pendingPack = packId;
			delete packErrors[packId];
			emitCfg();
			return setActivePack(packId).then((ok) => {
				pendingPack = "";
				if (!ok) emitCfg();
				return ok;
			});
		}

		// ════════════════════
		// LIFECYCLE
		//
		// Everything that touches the document is created inside this one
		// effect and undone by the disposer it returns. The shell mounts *after*
		// apply(), so nothing here assumes a mounted tree: the layout watcher
		// re-binds as nodes appear.
		// ════════════════════
		function apply(ctx) {
				ctx.effect(() => {
					themeApi = ctx.theme || null;
					loadHostVersion();
				loadCfg();
				injectStyles();
				// A reload can overlap the hub it replaces. Dedupe the structural
				// layers before anything paints, so the live instance keeps the node
				// it already holds instead of stacking a second one on top of it.
				sweepDuplicates();
			
				const stops = [];
				const push = (disposer) => {
					if (typeof disposer === "function") stops.push(disposer);
				};

				syncRuntime();
				push(() => stopSurfaceSweep(true));
				push(startLayoutWatch());
				push(startWheelZoom());
				push(startBottomGuard());
				push(startWorkingWatch());
				push(startTitleGuard());
				push(startWallpaper());
				// The custom running-status icon and copy (0.14.0). The image
				// URLs are rebuilt from IndexedDB first: a blob URL does not
				// survive a reload, so nothing can be painted until they exist.
				// 0.16.0: the 思考方案 record is gone. Carry its live selection
				// into the two pack stores BEFORE anything paints, so an upgrade
				// does not visibly revert a custom pattern and copy to native.
				// A no-op on every later boot — the key is deleted on the way out.
				migratePlans();
				// First-run installations start on the bundled whale-girl packs;
				// any pre-existing thinking record is left exactly as it was.
				ensureThinkDefaults();
				applyPersonal();
			push(startThinkWatch());
			// 0.24.2: the read-through cache needs to hear about writes made by
			// another window. Registered before anything can paint a stale copy.
			push(syncReadCache());
			push(installPersonalSettle());
				// The image blobs are NOT read here (decision A.3).
				//
				// `loadThinkImages()` does `store.getAll()` on IndexedDB, and a
				// user who has uploaded a few 20MB GIFs makes that a multi-megabyte
				// deserialisation on the main thread — during the exact window
				// where the wallpaper is trying to mount. It is also pointless
				// work at boot: the URLs it builds are only ever read by
				// `--easy-think-img`, and nothing paints that variable until a
				// `[data-chat-running]` row exists.
				//
				// So it runs at idle, and `startThinkWatch()` kicks it off
				// immediately if a running row appears first. Both paths are
				// idempotent (`thinkUrls.has` guards each row), so the two racing
				// is harmless.
				deferThinkImages();

				// Boot the active pack. A failure must not take the settings page
				// with it: the card shows the reason and the rest keeps working.
				bootPromise = mountPack(activePackId).then(() => {
					emitCfg();
				}).catch((error) => {
					packErrors[activePackId] = String((error && error.message) || error).slice(0, 300);
					console.error("dsh-easy-style: initial pack failed", error);
					emitCfg();
				});

				registerSettingsSection(ctx, subscribeCfg);

				return () => {
					for (const stop of stops) {
						try { stop(); } catch (error) { /* shutting down */ }
					}
					unmountPack();
					stopZoomHud();

					// Undo every variable the zoom layer wrote. The five zoom values
					// live on `body` (where the skeleton declares them); the track and
					// handle offsets are undeclared one-offs set on `html`.
					for (const name of [
						"--easy-zoom-sidebar", "--easy-zoom-rightbar", "--easy-zoom-chat",
						"--easy-zoom-settings", "--easy-zoom-account"
					]) {
						try { zoomHost().style.removeProperty(name); } catch (error) { /* detached */ }
					}
					const root = document.documentElement;
					for (const name of ["--easy-sidebar-track", "--easy-handle-dx", "--easy-handle-dx-right"]) {
						try { root.style.removeProperty(name); } catch (error) { /* detached */ }
					}
					const body = document.body;
					if (body !== null && body !== undefined) {
						body.classList.remove("easy-zoom-side", "easy-working");
						body.removeAttribute("data-easy-pack");
						body.removeAttribute("data-easy-ui");
						body.style.removeProperty("--easy-ui-a");
						body.style.removeProperty("--easy-ui-frac");
					}
					if (rightZoomNode !== null) {
						try { rightZoomNode.style.zoom = ""; } catch (error) { /* detached */ }
						rightZoomNode = null;
					}
					if (accountMenu !== null) {
						try { accountMenu.style.zoom = ""; } catch (error) { /* detached */ }
						accountMenu = null;
					}
					accountTriggerNode = null;
					const style = document.getElementById(STYLE_ID);
					if (style !== null) style.remove();
					themeApi = null;
					bootPromise = null;
				};
			}, "dsh-easy-style: register");
		}

		exports.isPlugin = true;
		exports.inject = ["theme", "slots"];
		exports.apply = apply;
		// Read by scripts/check.mjs so the contract is asserted against this
		// list rather than a copy of it.
		exports.skeletonTokens = SKELETON_TOKENS;
		// The rotation rules are pure functions of a stored record, and the
		// panel only renders their answers. Exposing them lets the suite drive
		// the duplicate / empty-list / delete-active cases directly instead of
		// simulating clicks through a DOM stub that has no setters.
		exports.__test__ = {
			entryKey, normalizeRotation, resolveRotation, editRotations, allList, nameKey,
			// 0.10.0: list-level playback settings and the resolution that folds
			// them onto the global config. Exposed so the suite can drive the real
			// rule instead of grepping for its shape.
			normalizeTuning, effectiveTuning, resolvePlay, clampInterval, clampFxMs,
			INTERVAL_STEPS, FX_LIST, FX_LABELS, FX_MS_MIN, FX_MS_MAX, FX_MS_STEP,
			// 0.12.0: the two per-page resets. Exported as data rather than as
			// two click handlers, so the suite can prove the two scopes cover
			// every stored key exactly once — a reset that silently skips a key
			// looks identical to one that worked.
			WALL_DEFAULTS, WALL_TAB_SCOPE, WALL_RESET_KEEP, resetPatch, wallConfigFrom,
			// 0.13.0: the hub half of the same idea — a page reset is a key table
			// derived from a defaults table, and the header button is the union
			// plus the three records no page owns.
			CFG_DEFAULTS, HUB_TAB_SCOPE, HUB_RESET_KEEP, hubResetPatch,
			// 0.14.0: the two new records plus their pure helpers. The suite
			// drives the real normalizer and resolver rather than grepping for
			// their shape — a clamp that exists only in the source is a clamp
			// nobody has tested.
			PERSONAL_KEY, PERSONAL_DEFAULTS, PERSONAL_SPANS, PERSONAL_EXEMPT,
			normalizePersonal, clampNumber, shadowCss, strokeCss, glowCss, hexToRgb,
			// 0.18.0: the effect-strength table and its clamp. Exported so the
			// suite drives the real values instead of re-deriving them.
			COPY_FX, COPY_FX_STYLES, COPY_FX_MAX, COPY_FX_RECOMMENDED, copyFxCss,
			THINK_PATTERNS_KEY, THINK_COPIES_KEY, THINK_PLANS_KEY, THINK_INTERVAL,
			WHALE_THINK_PATTERN_ID, WHALE_THINK_COPY_ID, WHALE_THINK_IMAGE_ID, WHALE_THINK_IMAGE_URL,
			WHALE_GIRL_LINES, builtinPack, defaultThinkStore, ensureThinkDefaults,
			// 0.15.0: the pack rules, as data and pure functions. The selection
			// bug was invisible to the suite because only `resolveThink()`'s pure
			// behaviour was asserted — never "does clicking a chip change what it
			// returns".
			//
			// 0.16.0 dropped the 思考方案 layer: `editPlans`, `bindPack`,
			// `unbindPlans`, `nextPlanName` and `normalizePlans` are gone, and
			// `resolveThink()` lost its first argument. What replaced them is
			// `pickPack()` — the rule that a choice is written to the pack
			// store's own `activeId`, validated there and on read.
			THINK_NAME_MAX, nextPackName, cleanThinkName,
			editPacks, pickPack, clearThinkSelection, migratePlans, parseLines,
			// The copy collector, exported so the suite can drive it against a
			// stub tree. The grep-only version of this assertion passed while the
			// rewriter still bailed on its first line, because "a function named
			// thinkTextNodes exists" says nothing about what it finds.
			__collectCopyNodes: (docArg) => thinkTextCarriers(docArg).map((c) => c.target),
			__collectCarriers: (docArg) => thinkTextCarriers(docArg),
			__paintCopy: (docArg, lines, index) => paintCopyInto(docArg, lines, index),
			__ensureSplit: (carrier) => __ensureSplit(carrier),
			// The icon path, drivable end to end. 「图案选了但看不到」 was never
			// reproducible offline because nothing could run the chain from
			// stored config to the CSS variable — only the pure resolvers were
			// tested, and those were always correct.
			__applyThink: () => applyThink(),
			__applyThinkIcon: (steady) => applyThinkIcon(steady),
			__paintAndReveal: () => paintAndReveal(),
			__syncCopyReady: () => syncCopyReady(),
			probeThinkIcon,
			__thinkCurrent: () => {
				const c2 = thinkCurrent();
				return {
					pattern: c2.resolved.pattern ? { id: c2.resolved.pattern.id, native: c2.resolved.pattern.native, builtin: c2.resolved.pattern.builtin === true, items: c2.resolved.pattern.items } : null,
					copy: c2.resolved.copy ? c2.resolved.copy.id : null,
					size: c2.size
				};
			},
			__thinkUrls: thinkUrls,
			__addThinkUrl: (id, url) => { thinkUrls.set(id, url); touchThinkUrls(); },
			// The scroll-follow decision, exported so the suite drives the real
			// rule instead of grepping for the constants.
			pinDecision, SETTLE_GAP, IDLE_MS, MAX_WAIT_MS, MIN_GAP_MS,
			THINK_SIZES, THINK_SIZE_MIN, THINK_SIZE_MAX, THINK_SIZE_DEF,
			// 0.17.0: the icon→label scale. Exported so the suite drives the real
			// clamp instead of re-deriving it and drifting from the source.
			thinkFontPx, THINK_FONT_BASE, THINK_FONT_MIN, THINK_FONT_MAX,
			THINK_MAX_BYTES, THINK_MAX_ITEMS, THINK_MIMES,
			normalizePackList, nativePack, resolveThink,
			splitRunning, validateThinkImage,
			// 0.24.2: the read cache, the per-paint label memo and the drag draft.
			// A stall cannot be asserted from source shape alone: a cache that never
			// invalidates passes every grep and freezes the page, and a draft that
			// never commits loses the value the user just dragged. Exported so the
			// suite drives them.
			__readPersonal: () => readPersonal(),
			__readPatterns: () => readPatterns(),
			__readCopies: () => readCopies(),
			__invalidateReadCache: () => invalidateReadCache(),
			__cacheRev: () => READ_CACHE.rev,
			__setLivePersonal: (patch) => setLivePersonal(patch),
			__commitPersonal: () => commitPersonal(),
			__draftPersonal: () => personalLive.record,
			__frameRow: () => frameRow(),
			__frameRoot: () => frameRoot(),
			__frameText: (root) => frameText(root),
			__resetFrame: () => { FRAME_BOX.row = null; FRAME_BOX.root = null; },
			__surfaceState: () => ({
				active: SURFACE_SCAN.active,
				dirty: SURFACE_SCAN.dirty,
				timer: SURFACE_SCAN.timer,
				observing: SURFACE_SCAN.observer !== null
			}),
			__startSurfaceSweep: startSurfaceSweep,
			__stopSurfaceSweep: stopSurfaceSweep,
			__markSurfacesDirty: markSurfacesDirty,
			__expectedPackTitle: expectedPackTitle,
			__titleGuardCheck: repaintPackTitleIfHostChanged,
			__startTitleGuard: startTitleGuard,
			__refreshWorking: () => { if (WORKING_REFRESH !== null) WORKING_REFRESH(); },
			__thinkWatch: () => THINK_STATUS(),
			__hostShorthandOnce: (which) => hostShorthandOnce(which),
			__hostAnimCache: () => ({ marks: HOST_ANIM_CACHE.marks, sweep: HOST_ANIM_CACHE.sweep, highlight: HOST_ANIM_CACHE.highlight })
		};

		return module.exports;
	}
});
