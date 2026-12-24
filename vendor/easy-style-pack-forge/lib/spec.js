// The spec: everything a pack author states, and nothing else.
//
// The shape is deliberately split into two halves, because they answer two
// different questions:
//
//   · `palette` + `roles` answer "what colours". Pure data, no CSS knowledge.
//   · `design` answers "what does this world *behave* like" — how edges are
//     cut, whether motion loops or fires once, whether type is serif or
//     terminal. This half is what makes 清宵 and 赛博朋克 different packs
//     rather than two palettes of the same pack, and it is the half a colour
//     extractor cannot invent for you.
//
// A spec may be as thin as an ink and an accent; everything else has a default
// that produces a coherent pack. `normalize()` is the single place those
// defaults land, so the generator never has to guard for a missing field.

export const SPEC_VERSION = 1;

// The six groups are the shipped baseline and `check.mjs` asserts both packs
// present them in this order. A new pack keeps the order; it may only re-word
// the labels and notes.
export const GROUP_ORDER = ["base", "overlay", "sidebar", "chat", "notice", "motion"];

export const GROUP_DEFAULTS = {
	base: { label: "底座层", en: "BASE LAYER", note: "字体、造型、底板与全局交互色。关掉这一组，这套风格的底子就没了。" },
	overlay: { label: "叠层与氛围", en: "OVERLAYS", note: "盖在所有内容之上的纹理、光带与辉光。" },
	sidebar: { label: "左侧栏", en: "SIDEBAR", note: "会话列表的配色循环、选中态与侧栏外框。" },
	chat: { label: "对话区", en: "COMPOSER & CHAT", note: "输入框、主按钮、生成态、代码块与目标栏。" },
	notice: { label: "通知与弹窗", en: "NOTICES", note: "Toast、错误告警、确认弹窗的外观。" },
	motion: { label: "任务栏标签页", en: "TASKBAR TAB", note: "对浏览器标签页标题的接管。" }
};

// ── the 23 slots ───────────────────────────────────────────────────────
//
// Both shipped packs carry exactly 23 switches in the same six groups. That is
// the contract this framework treats as canonical: a slot is a *capability*
// ("the sidebar row hover effect"), and each pack names it in its own
// vocabulary. 清宵's `swordLight` and 赛博朋克's `hazard` are the same slot.
//
// The slot name IS the switch key. There is no second name to keep in step: a
// pack used to be able to rename any slot via `keys`, and that is how the shipped
// packs ended up calling the same capability `swordLight`, `hazard` and `aurora`.
// One name per capability means cross-pack mapping needs no table.
//
// What a pack may still personalise is the visible `label` — 「剑气横扫」 is fine —
// but its description has to say what the slot controls, or the user reads poetry
// and cannot tell it governs the top edge.
//
// `group` is fixed too: moving a slot between groups is a product decision, not a
// style decision, and every pack agrees on the placement.
import { normalizeIdentity, expand, usedPaths, definedPaths, SHAPES } from "./identity.js";

export const SLOTS = [
	{ slot: "fonts", group: "base", label: "标题字体", en: "DISPLAY TYPE" },
	{ slot: "darkLock", group: "base", label: "锁定墨色", en: "LOCK INK DARK" },
	{ slot: "scrollbar", group: "base", label: "滚动条与选区", en: "SCROLLBAR & SELECTION" },
	{ slot: "plate", group: "base", label: "底板", en: "BASE PLATE" },
	{ slot: "focusRing", group: "base", label: "焦点环", en: "FOCUS RING" },

	{ slot: "topEdge", group: "overlay", label: "顶部光带", en: "TOP EDGE" },
	{ slot: "headingGlow", group: "overlay", label: "标题辉光", en: "HEADING GLOW" },
	{ slot: "logo", group: "overlay", label: "Logo 动效", en: "LOGO MOTION" },

	{ slot: "sessionTint", group: "sidebar", label: "会话行配色", en: "ROW COLORS" },
	{ slot: "selectedRow", group: "sidebar", label: "选中会话强化", en: "SELECTED ROW" },
	{ slot: "rowHover", group: "sidebar", label: "悬停效果", en: "ROW HOVER" },
	{ slot: "sidebarChrome", group: "sidebar", label: "侧栏细节", en: "SIDEBAR CHROME" },

	{ slot: "composer", group: "chat", label: "输入框", en: "COMPOSER" },
	{ slot: "primaryButton", group: "chat", label: "主按钮", en: "PRIMARY BUTTON" },
	{ slot: "workingHud", group: "chat", label: "生成态 HUD", en: "WORKING HUD" },
	{ slot: "progressBar", group: "chat", label: "进度光条", en: "PROGRESS BAR" },
	{ slot: "emptyLine", group: "chat", label: "空状态文案", en: "EMPTY LINE" },
	{ slot: "codeBlock", group: "chat", label: "代码块造型", en: "CODE BLOCKS" },
	{ slot: "missionDock", group: "chat", label: "目标栏", en: "MISSION DOCK" },
	{ slot: "sendHint", group: "chat", label: "发送键提示", en: "SEND HINT" },

	{ slot: "notices", group: "notice", label: "通知与 Toast", en: "NOTICES" },
	{ slot: "errorAlert", group: "notice", label: "错误告警", en: "ERROR ALERT" },

	{ slot: "tabTitle", group: "motion", label: "标签页标题", en: "TAB TITLE" }
];

// ── design axes ────────────────────────────────────────────────────────
//
// These are the dimensions along which the two shipped packs actually differ
// once you subtract colour. Naming them is the difference between "a palette
// generator" and "a style framework": 清宵 is `once` hover + `chamfer` edges +
// `serif` + a slow breath, 赛博朋克 is `loop` hover + `bracket` corners +
// `mono` + a fast pulse, and those four choices are what a user recognises.
export const DESIGN_AXES = {
	// `hairline` = a 2px gradient line that sweeps; `tape` = a static 45°
	// repeating stripe; `curtain` = two halves opening from the centre;
	// `wings` = two short mirrored bands anchored at the top corners;
	// `none` = the switch exists but paints only the rim.
	topEdge: ["hairline", "tape", "curtain", "wings", "none", "thread", "warp"],
	// `single` fires once per hover; `loop` repeats while hovered.
	hover: ["single", "loop", "none", "slash"],
	// `breath` scales a box-shadow; `pulse` steps a ring; `none` is a static fill.
	buttonMotion: ["breath", "pulse", "none", "blade"],
	// `glitch` is a stepped chromatic split; `aura` is a slow luminance breath;
	// `none` is a static tint.
	logoMotion: ["glitch", "aura", "none", "sheen", "heartbeat", "foxfire", "channel", "blade", "ignite", "focus", "holosweep"],
	// `chamfer` cuts corners with clip-path; `bracket` draws corner brackets;
	// `rule` is a plain left border; `none` paints only fill and shadow.
	edges: ["chamfer", "bracket", "rule", "none", "horizon", "micro"],
	// `serif` and `mono` change the display face; `inherit` leaves the host's.
	type: ["serif", "mono", "display", "inherit", "kaiti"],
	// `steps` quantises a spin (terminal feel); `linear` is smooth; `counter` is
	// smooth but reversed — the eye reads it as a mechanism winding back rather
	// than a stream running forward. `diamond` drops the ring entirely and pulses
	// a single lozenge — not a spin at all, but it is the axis the working state
	// hangs on, so it lives here.
	spin: ["linear", "steps", "counter", "dual", "diamond", "sunrise", "array", "strobe", "orbit", "petal", "signal", "eye", "charge"],
	tempo: ["slow", "medium", "fast", "dawn", "blade"],

	// ── added in v2: axes that separate two packs sharing a palette family ──
	//
	// The first eight axes were enough to tell 清宵 from 赛博朋克, but not enough
	// to tell 冰皇 from 清宵: both are ink-dark, both read as "classical", and a
	// palette change alone left 23/23 slots structurally identical. These three
	// axes describe the things a viewer actually notices next — how a row is
	// filled, how light falls on the surface, and what the cursor reveals.

	// How the selected row announces itself.
	//   `wash`    a gradient from the left edge (soft, "lit from within")
	//   `spine`   a hard 2px bar plus a flat tint (architectural, decisive)
	//   `outline` a 1px inset ring only (reserved, no fill at all)
	rowMark: ["wash", "spine", "outline", "frame", "rise", "unsheathe"],

	// The quality of light the pack paints with.
	//   `glow`    coloured halos on almost everything (luminous, soft)
	//   `frost`   tight specular highlights, no coloured halo (crystalline)
	//   `flat`    no halos at all, only fills and lines (graphic)
	light: ["glow", "frost", "flat", "rim", "sharp"],

	// What a hover reveals beyond the row tint.
	//   `sweep`   a light band crossing the row
	//   `scan`    a repeating 1px line
	//   `bevel`   a static inset edge that appears on hover (no motion)
	//   `slide`   a soft wash sliding in from the left, settling into a left edge
	//             — the wash is what the eye follows, the settled edge is what
	//             stays; a static ring alone reads as "already there"
	//   `pupil`   a vertical slit on the row's left edge: it opens from a point,
	//             holds, narrows and locks — a dragon's eye opening on you
	reveal: ["sweep", "scan", "bevel", "slide", "pupil", "blush", "quake"],

	// ── added in v3: the axis set only reached 8 of 23 slots ──
	//
	// Measured on 2026-12-20: twelve axes controlled about eight slots; the other
	// fifteen slots followed the palette alone. Two packs with different colours
	// therefore looked like recolours no matter how many axes were set, because
	// the axes never touched those slots. These three axes are the ones that reach
	// the remaining slots, each covering several at once.

	// How focus is announced. Reaches composer, focusRing and the primary button.
	//   `corner`  corner ticks that light up (framing, quiet)
	//   `underline` a band along the bottom edge (a footlight, directional)
	//   `halo`    a soft ring around the whole control (luminous)
	focusFx: ["corner", "underline", "halo", "trail", "ring"],

	// How a block is separated from its neighbours. Reaches codeBlock, notices,
	// missionDock and the empty-state line.
	//   `rail`    a gradient bar down the left edge
	//   `cap`     a hairline along the top edge
	//   `plain`   no chrome beyond the fill
	// How a block (code block, notice, dock, empty line) is set apart from its
	// neighbours.
	//   `rail`   a gradient bar down the left edge
	//   `cap`    a hairline along the top edge
	//   `plain`  nothing beyond the fill
	//   `shape`  a silhouette taken from `identity.shapes.accent` — this is the value
	//            that lets the block carry the pack's own geometry instead of a line,
	//            and it is why `shapes` exists at all
	blockMark: ["rail", "cap", "plain", "shape", "diagonal", "spine"],

	// How a surface fills. Reaches sessionTint and the code block background.
	//   `flat`    one solid colour
	//   `slant`   a diagonal gradient (light from the side)
	//   `vignette` a radial falloff from the centre
	surface: ["flat", "slant", "vignette", "twilight", "moon"],

	// Extra treatments a character may ask for by name. Each is opt-in and off by
	// default, so a spec that omits it behaves exactly as before.
	//   `freeze`  the selected row gains a crystal lattice plus an inner glow —
	//             it reads as encased in ice rather than merely highlighted
	//   `crack`   the progress bar opens from its centre toward both ends
	//             instead of sweeping one way
	//   `corner`  focus rings gain hairline corner ticks instead of a halo
	//   `lattice` code blocks gain a faint hexagonal weave (alpha ~0.03)
	//   `glance`  a single horizontal red line crosses the progress bar once and
	//             leaves a fading tail (横瞳扫光); also drives the composer's
	//             focus scan line
	extras: ["freeze", "crack", "corner", "lattice", "glance", "skylight", "cloud"]
};

export const TEMPO_MS = {
	slow: { sweep: 8000, logo: 7000, button: 3200, spin: 1500, bar: 1400, glitchCycle: 5500 },
	medium: { sweep: 6400, logo: 5600, button: 2800, spin: 1200, bar: 1200, glitchCycle: 4400 },
	fast: { sweep: 4800, logo: 4200, button: 2200, spin: 900, bar: 900, glitchCycle: 3300 },
	dawn: { sweep: 8000, logo: 7000, button: 2240, spin: 1200, bar: 960, glitchCycle: 4400 },
	blade: { sweep: 3200, logo: 7000, button: 3000, spin: 1400, bar: 1000, glitchCycle: 5500 },
};

// ── normalization ──────────────────────────────────────────────────────

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function requireString(value, path) {
	if (typeof value !== "string" || value.trim() === "") throw new Error("spec." + path + " must be a non-empty string");
	return value;
}

function pickEnum(value, allowed, path, fallback) {
	if (value === undefined || value === null) return fallback;
	if (!allowed.includes(value)) {
		throw new Error("spec." + path + " = " + JSON.stringify(value) + " is not one of: " + allowed.join(" | "));
	}
	return value;
}

export function normalize(raw) {
	if (!isObj(raw)) throw new Error("spec must be an object");
	const spec = {};
	const design = isObj(raw.design) ? raw.design : {};

	spec.version = SPEC_VERSION;
	// `confirmation` is carried through untouched. It is not a design input — it is
	// the record of a conversation (which slots were put to the user, what they
	// answered, when the summary was approved). Dropping it here would make every
	// approved spec look unapproved the moment it was loaded, which is exactly
	// what the gate must not do.
	spec.confirmation = raw.confirmation === undefined ? null : raw.confirmation;
	spec.id = requireString(raw.id, "id").trim();
	// The id becomes an attribute value, a CSS scope and a stylesheet id, so it
	// is held to a slug: anything else would produce a selector that silently
	// matches nothing.
	if (!/^[a-z][a-z0-9-]{1,30}$/.test(spec.id)) {
		throw new Error("spec.id must be a lowercase slug (a-z, 0-9, -), 2-31 chars; got " + JSON.stringify(spec.id));
	}
	spec.name = requireString(raw.name, "name").trim();
	spec.en = requireString(raw.en, "en").trim().toUpperCase();
	spec.tagline = requireString(raw.tagline, "tagline").trim();

	const palette = isObj(raw.palette) ? raw.palette : {};
	spec.palette = {
		ink: requireString(palette.ink, "palette.ink").trim(),
		accent: requireString(palette.accent, "palette.accent").trim(),
		accent3: requireString(palette.accent3 === undefined ? palette.accent : palette.accent3, "palette.accent3").trim(),
		text: (palette.text === undefined ? "#e8f1ff" : palette.text).trim(),
		textDim: (palette.textDim === undefined ? "#8fa3c8" : palette.textDim).trim(),
		paper: (palette.paper === undefined ? "#f2f4f8" : palette.paper).trim(),
		danger: (palette.danger === undefined ? "#ff003c" : palette.danger).trim(),
		mono: palette.mono === undefined
			? "'SF Mono', 'JetBrains Mono', Consolas, 'Liberation Mono', Menlo, 'PingFang SC', 'Microsoft YaHei'"
			: String(palette.mono)
	};

	// Four swatches, because the roster card renders exactly four and `check.mjs`
	// asserts the length. A thin spec derives them from the roles; a rich one
	// states them.
	const rolesRaw = isObj(raw.roles) ? raw.roles : {};
	spec.roles = rolesRaw;

	const swatches = Array.isArray(raw.swatches) ? raw.swatches.map((s) => String(s).trim()) : null;
	if (swatches !== null && swatches.length !== 4) {
		throw new Error("spec.swatches must hold exactly 4 colours (the roster card renders 4); got " + swatches.length);
	}
	spec.swatches = swatches;

	spec.design = {
		topEdge: pickEnum(design.topEdge, DESIGN_AXES.topEdge, "design.topEdge", "hairline"),
		hover: pickEnum(design.hover, DESIGN_AXES.hover, "design.hover", "loop"),
		buttonMotion: pickEnum(design.buttonMotion, DESIGN_AXES.buttonMotion, "design.buttonMotion", "pulse"),
		logoMotion: pickEnum(design.logoMotion, DESIGN_AXES.logoMotion, "design.logoMotion", "glitch"),
		edges: pickEnum(design.edges, DESIGN_AXES.edges, "design.edges", "bracket"),
		type: pickEnum(design.type, DESIGN_AXES.type, "design.type", "mono"),
		spin: pickEnum(design.spin, DESIGN_AXES.spin, "design.spin", "steps"),
		tempo: pickEnum(design.tempo, DESIGN_AXES.tempo, "design.tempo", "medium"),
		rowMark: pickEnum(design.rowMark, DESIGN_AXES.rowMark, "design.rowMark", "wash"),
		light: pickEnum(design.light, DESIGN_AXES.light, "design.light", "glow"),
		reveal: pickEnum(design.reveal, DESIGN_AXES.reveal, "design.reveal", "sweep"),
		// v3 axes. Every default must reproduce what a spec written before these
		// axes existed already produced, or regenerating a shipped pack would
		// silently restyle it:
		//
		//   focusFx    `halo`  — the old code took the halo branch unless
		//                        `extras.corner` was set, so halo is the neutral
		//                        default and `extras.corner` still forces corner.
		//   blockMark  `plain` — emitted nothing before.
		//   surface    `flat`  — emitted nothing before.
		focusFx: pickEnum(design.focusFx, DESIGN_AXES.focusFx, "design.focusFx", "halo"),
		blockMark: pickEnum(design.blockMark, DESIGN_AXES.blockMark, "design.blockMark", "plain"),
		surface: pickEnum(design.surface, DESIGN_AXES.surface, "design.surface", "flat")
	};

	// Opt-in treatments. An unknown name fails here rather than producing a rule
	// that silently never matches.
	const extrasRaw = Array.isArray(design.extras) ? design.extras : [];
	for (const name of extrasRaw) {
		if (!DESIGN_AXES.extras.includes(name)) {
			throw new Error("design.extras contains an unknown treatment: " + JSON.stringify(name)
				+ " (known: " + DESIGN_AXES.extras.join(" | ") + ")");
		}
	}
	spec.design.extras = [...new Set(extrasRaw)];

	// `@keyframes` names are GLOBAL to the document, not scoped by the selector
	// that references them. Two packs both defining `sweep` would work only as
	// long as exactly one sheet is mounted; the moment a switch remounts mid
	// transition, the loser's animation silently becomes the winner's. So every
	// keyframe a pack emits carries a per-pack prefix, which also matches the
	// house style (`qxSweep`, `cpPulse`).
	spec.prefix = raw.prefix === undefined ? derivePrefix(spec.id) : String(raw.prefix);
	if (!/^[a-z]{1,4}$/.test(spec.prefix)) {
		throw new Error("spec.prefix must be 1-4 lowercase letters; got " + JSON.stringify(spec.prefix));
	}

	// The display face. `design.type` decides *whether* the pack takes over
	// typography; this decides *what it becomes*. A stack is always local so the
	// pack survives offline; `fontImports` is the optional network upgrade —
	// 赛博朋克's MiSans is the precedent, and it fails soft by design.
	spec.displayStack = palette.displayStack === undefined
		? (spec.design.type === "kaiti"
			? "'KaiTi', 'STKaiti', 'Kaiti SC', 'Source Han Serif SC', 'Songti SC', Georgia, serif"
			: spec.design.type === "serif"
				? "'Source Han Serif SC', 'Noto Serif CJK SC', 'Songti SC', 'SimSun', 'STSong', Georgia, serif"
				: "'MiSans', 'PingFang SC', 'Microsoft YaHei', -apple-system, 'Segoe UI', sans-serif")
		: String(palette.displayStack);
	// Optional font weight for the display face (100-900). `null` leaves the host's weight alone.
	if (raw.displayWeight === undefined || raw.displayWeight === null) {
		spec.displayWeight = null;
	} else {
		const dw = Number(raw.displayWeight);
		if (!Number.isFinite(dw) || dw < 100 || dw > 900 || Math.round(dw) !== dw) {
			throw new Error("spec.displayWeight must be an integer 100-900; got " + JSON.stringify(raw.displayWeight));
		}
		spec.displayWeight = dw;
	}
	spec.fontImports = Array.isArray(raw.fontImports)
		? raw.fontImports.map((url) => {
			const text = String(url);
			// Only https, and only into an `@import` inside a style node this pack
			// owns: a pack that pulled http or a data: payload would be a supply
			// chain problem, not a style choice.
			if (!/^https:\/\/[\w.-]+\//.test(text)) throw new Error("spec.fontImports entries must be https URLs; got " + JSON.stringify(text));
			return text;
		})
		: [];

	// Per-slot key overrides, validated against the canonical slot list so a typo
	// fails here instead of producing a switch that gates nothing.
	const keys = isObj(raw.keys) ? raw.keys : {};
	const slotNames = new Set(SLOTS.map((s) => s.slot));
	for (const slot of Object.keys(keys)) {
		if (!slotNames.has(slot)) throw new Error("spec.keys names an unknown slot: " + slot);
		if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(String(keys[slot]))) {
			throw new Error("spec.keys." + slot + " must be a camelCase identifier; got " + JSON.stringify(keys[slot]));
		}
	}
	spec.keys = {};
	for (const entry of SLOTS) spec.keys[entry.slot] = keys[entry.slot] === undefined ? entry.slot : String(keys[entry.slot]);
	const keyValues = Object.values(spec.keys);
	if (new Set(keyValues).size !== keyValues.length) {
		const dupes = keyValues.filter((k, i) => keyValues.indexOf(k) !== i);
		throw new Error("two slots resolved to the same switch key: " + [...new Set(dupes)].join(", "));
	}

	// Switch labels: a spec overrides per slot, everything else takes the
	// canonical wording.
	const labels = isObj(raw.labels) ? raw.labels : {};
	spec.labels = {};
	for (const entry of SLOTS) {
		const override = labels[entry.slot];
		spec.labels[entry.slot] = {
			label: isObj(override) && override.label !== undefined ? String(override.label) : entry.label,
			en: isObj(override) && override.en !== undefined ? String(override.en) : entry.en
		};
	}

	const groups = isObj(raw.groups) ? raw.groups : {};
	spec.groups = GROUP_ORDER.map((id) => {
		const override = isObj(groups[id]) ? groups[id] : {};
		const base = GROUP_DEFAULTS[id];
		return {
			id,
			label: override.label === undefined ? base.label : String(override.label),
			en: override.en === undefined ? base.en : String(override.en),
			note: override.note === undefined ? base.note : String(override.note)
		};
	});

	// `enabled` lets a spec state a slot's default explicitly. Every slot
	// defaults to ON: a pack should arrive complete, and a switch that starts off
	// reads as a feature the pack is missing rather than one it offers. The two
	// shipped packs originally shipped `fonts` and `sendHint` off; both were
	// turned on at the user's request (0.36.25), and the plugin's own suite now
	// pins "every switch in every pack defaults to on".
	const enabled = isObj(raw.enabled) ? raw.enabled : {};
	spec.enabled = {};
	for (const entry of SLOTS) {
		const value = enabled[entry.slot];
		spec.enabled[entry.slot] = value === undefined ? true : Boolean(value);
	}
	// Every pack locks the colour scheme, and a pack cannot opt out.
	//
	// This used to be conditional: a light `ink` turned the switch off, on the
	// reasoning that a pale pack should not paint a dark console under light-theme
	// expectations. That reasoning is superseded — a pack is a *theme*, it owns its
	// own ink, and letting the host's light theme through produced two problems at
	// once: the pack's text colours were chosen against its own ink and lost
	// contrast on the host's, and the panel surfaces fell back to the host's grey.
	//
	// So a light `ink` is now a spec error rather than a silent switch-off: the
	// pack would be illegible, and refusing early says so where the author can act.
	//
	// `enabled.darkLock` is still written out, because the switch is part of the
	// pack's declared surface and the plugin pins it; it is simply always true.
	spec.enabled.darkLock = true;
	if (isLight(spec.palette.ink)) {
		throw new Error("palette.ink " + spec.palette.ink + " is too light: every pack locks the colour"
			+ " scheme, so the ink must be dark enough to carry the pack's text colours."
			+ " Pick a dark ink, or invert the whole palette.");
	}

	// Strength of the two radial washes on the portalled surfaces (settings panel
	// and account menu). The geometry is fixed; only the glow varies, and it is a
	// per-pack design decision — 赛博朋克 needs a third of the default because neon
	// at full strength hazes small text.
	//
	// Kept in 0.02–0.40: below that the wash is invisible, above it the panel body
	// stops reading as a surface and the text contrast starts to depend on what is
	// behind the panel.
	if (raw.surfaceGlow === undefined) {
		spec.surfaceGlow = 0.16;
	} else {
		const value = Number(raw.surfaceGlow);
		if (!Number.isFinite(value) || value < 0.02 || value > 0.40) {
			throw new Error("surfaceGlow must be a number between 0.02 and 0.40 (got "
				+ JSON.stringify(raw.surfaceGlow) + "). It is the alpha of the panel's radial wash;"
				+ " the default is 0.16.");
		}
		spec.surfaceGlow = value;
	}

	// ── identity: the pack's recognisable marks ──
	//
	// Required, and parsed before `copy` because copy strings reference it. See
	// lib/identity.js for the reference syntax and why the field is mandatory.
	spec.identity = normalizeIdentity(raw.identity, spec.id);

	// The copy that lives in CSS `content:`. Every one of these is a visible
	// string, so it is stated, never invented from the id.
	//
	// Any of them may reference an identity element as `{{identity.glyphs.main}}`.
	// Expansion happens here rather than at render time so an unresolved reference
	// fails while the author is still editing the spec, and so every later stage
	// (validate, generate, card) sees plain text.
	const copy = isObj(raw.copy) ? raw.copy : {};
	spec.copy = {
		tabBase: copy.tabBase === undefined ? "DSH // " + spec.name : String(copy.tabBase),
		tabWorking: copy.tabWorking === undefined ? "生成中 // " : String(copy.tabWorking),
		emptyLine: copy.emptyLine === undefined ? "— " + spec.tagline + " —" : String(copy.emptyLine),
		workingLabel: copy.workingLabel === undefined ? "PROCESSING_" : String(copy.workingLabel),
		dockGlyph: copy.dockGlyph === undefined ? spec.identity.glyphs.main : String(copy.dockGlyph),
		sendHint: copy.sendHint === undefined ? "SEND ⏎" : String(copy.sendHint),
		tabScramble: copy.tabScramble === true,
		tabGlyphs: copy.tabGlyphs === undefined ? "▓▒░#%@&$" : String(copy.tabGlyphs),
		tabGlyphDelay: copy.tabGlyphDelay === undefined ? 9000 : Number(copy.tabGlyphDelay)
	};
	for (const [name, value] of Object.entries(spec.copy)) {
		if (name === "tabGlyphDelay" || name === "tabScramble") continue;
		if (typeof value !== "string" || value === "") throw new Error("spec.copy." + name + " must be a non-empty string");
	}

	// Remember which identity paths the copy used BEFORE expanding, so the
	// "every declared element is used" check can tell a referenced glyph from a
	// decorative leftover.
	spec.identityUsed = [...usedPaths(Object.values(spec.copy))];

	// Expand references now. A missing path throws with the field name, which is
	// far more useful than a literal `{{...}}` reaching the tab title.
	for (const [name, value] of Object.entries(spec.copy)) {
		if (typeof value !== "string") continue;
		spec.copy[name] = expand(value, spec.identity, "spec.copy." + name);
	}

	// Every declared glyph must be used somewhere.
	//
	// `motif` and `shapes` are consumed structurally (card decoration, block marks),
	// so only glyphs are checked here — they exist purely to be referenced, and a
	// glyph nothing references is config that reads like a feature but paints
	// nothing.
	//
	// `glyphs.main` is exempt because it is the fallback for `copy.dockGlyph`: a
	// pack that leaves `dockGlyph` unset still shows it, so it is never dead.
	const unusedGlyphs = Object.keys(spec.identity.glyphs)
		.map((name) => "glyphs." + name)
		.filter((path) => path !== "glyphs.main" && !spec.identityUsed.includes(path));
	if (unusedGlyphs.length > 0) {
		throw new Error("spec.identity declares " + unusedGlyphs.join(", ")
			+ " but no copy field references it. Either reference it as {{identity."
			+ unusedGlyphs[0] + "}} or remove the declaration — a declared glyph nothing"
			+ " uses looks like a feature and paints nothing.");
	}

	// `blockMark: "shape"` draws its silhouette from `identity.shapes.accent`, so the
	// pair has to be stated together. Without this, a `shape` block would fall back to
	// a plain rectangle and the setting would look applied but change nothing.
	if (spec.design.blockMark === "shape" && spec.identity.shapes.accent === undefined) {
		throw new Error("design.blockMark is \"shape\" but spec.identity.shapes.accent is not set."
			+ " A shape block needs a shape: add e.g. \"shapes\": { \"accent\": \"cut\" }."
			+ " Valid shapes: " + SHAPES.join(", ") + ".");
	}
	// And the reverse: a declared accent that no block uses is the same dead config.
	if (spec.identity.shapes.accent !== undefined && spec.design.blockMark !== "shape") {
		throw new Error("spec.identity.shapes.accent is declared but design.blockMark is \""
			+ spec.design.blockMark + "\", so nothing draws it. Either set blockMark to \"shape\""
			+ " or remove shapes.accent.");
	}
	if (!Number.isFinite(spec.copy.tabGlyphDelay) || spec.copy.tabGlyphDelay < 3000) {
		throw new Error("spec.copy.tabGlyphDelay must be a number of ms >= 3000");
	}
	if (spec.copy.tabBase.length > 48) {
		// The hub renders the text field with maxLength 48; a longer default would
		// be truncated by the control that displays it.
		throw new Error("spec.copy.tabBase exceeds the 48-char field limit");
	}
	if (spec.copy.tabWorking.length > 48) {
		throw new Error("spec.copy.tabWorking exceeds the 48-char field limit");
	}

	spec.slider = {
		label: isObj(raw.slider) && raw.slider.label !== undefined ? String(raw.slider.label) : "底板不透明度",
		en: isObj(raw.slider) && raw.slider.en !== undefined ? String(raw.slider.en) : "PLATE OPACITY",
		def: isObj(raw.slider) && raw.slider.def !== undefined ? Number(raw.slider.def) : 0,
		// Every pack's base-plate control is called 底板 and stores under
		// `plateOpacity`. It used to be free-form — 清宵 called it `paperOpacity` —
		// which made the same control appear under three different names and, worse,
		// meant a rename would silently reset every user's stored value. One name,
		// enforced here, so the vocabulary cannot drift again.
		key: "plateOpacity"
	};
	if (isObj(raw.slider) && raw.slider.key !== undefined && String(raw.slider.key) !== "plateOpacity") {
		throw new Error("slider.key must be \"plateOpacity\" (got " + JSON.stringify(raw.slider.key) + ")."
			+ " The base-plate control has one name across every pack: 底板 / 底板不透明度 / PLATE OPACITY."
			+ " The key is also the storage key, so renaming it resets every user's saved value.");
	}
	if (spec.slider.def < 0 || spec.slider.def > 100 || spec.slider.def % 5 !== 0) {
		throw new Error("spec.slider.def must be 0-100 on the 5% grid (a default the control cannot reach paints one value and reports another)");
	}

	return spec;
}

function isLight(hex) {
	const text = String(hex).replace("#", "");
	if (text.length !== 6) return false;
	const r = parseInt(text.slice(0, 2), 16);
	const g = parseInt(text.slice(2, 4), 16);
	const b = parseInt(text.slice(4, 6), 16);
	return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
}

// The house style is a two-letter prefix taken from the character's English name
// (清宵 → qx, 赛博朋克 → cp). A slug gives its first two letters, which is
// unique enough within one plugin and always readable in a keyframe name.
function derivePrefix(id) {
	return String(id).replace(/[^a-z]/g, "").slice(0, 2) || "fx";
}
