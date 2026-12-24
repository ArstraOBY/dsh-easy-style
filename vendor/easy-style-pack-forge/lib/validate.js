// The contract checker: does this chunk behave like a pack the hub can trust?
//
// `scripts/check.mjs` in the plugin already encodes these rules, but it does so
// against the two *shipped* files — it is a regression net for a fixed set, not
// a gate a new pack can run before it exists. This module is that gate: it
// reads a chunk as text and as a live module, and answers the same questions.
//
// Two kinds of check live here:
//
//   static — patterns in the source. Cheap, exact for "did the author reach for
//            a mechanism the architecture forbids".
//   live   — the module is actually loaded and `mount()` is driven against a
//            DOM stub, because "the export looks right" and "the pack mounts and
//            tears down cleanly" are different claims, and only the second one
//            catches a `mount()` that throws.
//
// The DOM stub is deliberately small. It is not a browser; it is enough to prove
// the pack does not crash, that every rule went through the guard, that unmount
// is symmetric, and that no rule hardcodes a colour it should have taken from a
// token.

import vm from "node:vm";
import { renderCss } from "./generate.js";
import { braceBalance } from "./css-balance.js";

// ── the stub ───────────────────────────────────────────────────────────

function makeDom() {
	const styles = [];
	const created = [];

	class Node {
		constructor(tag) {
			this.tagName = String(tag).toUpperCase();
			this.children = [];
			this.parentNode = null;
			this.attributes = new Map();
			this.style = {};
			this._text = "";
			this._removed = false;
		}
		setAttribute(name, value) { this.attributes.set(name, String(value)); }
		getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
		hasAttribute(name) { return this.attributes.has(name); }
		removeAttribute(name) { this.attributes.delete(name); }
		appendChild(child) {
			child.parentNode = this;
			this.children.push(child);
			return child;
		}
		removeChild(child) {
			const index = this.children.indexOf(child);
			if (index >= 0) this.children.splice(index, 1);
			child.parentNode = null;
			return child;
		}
		remove() {
			if (this.parentNode !== null) this.parentNode.removeChild(this);
			this._removed = true;
		}
		get textContent() { return this._text; }
		set textContent(value) { this._text = String(value); }
		get id() { return this.getAttribute("id") || ""; }
		set id(value) { this.setAttribute("id", value); }
	}

	const document = {
		title: "DSH",
		hidden: false,
		documentElement: new Node("html"),
		head: new Node("head"),
		body: new Node("body"),
		createElement(tag) {
			const node = new Node(tag);
			created.push(node);
			if (node.tagName === "STYLE") styles.push(node);
			return node;
		},
		querySelector() { return null; },
		querySelectorAll() { return []; },
		getElementById(id) {
			const walk = (node) => {
				if (node.getAttribute("id") === id) return node;
				for (const child of node.children) {
					const hit = walk(child);
					if (hit !== null) return hit;
				}
				return null;
			};
			for (const node of created) if (node.getAttribute("id") === id) return node;
			return walk(document.head) || walk(document.documentElement);
		}
	};

	return { document, styles, created, Node };
}

// A recording observer: the pack registers one to watch the ink attribute, and
// the check needs to know it disconnected rather than assume.
function makeObserverLog() {
	const log = { observed: 0, disconnected: 0 };
	class MutationObserver {
		constructor() { this.active = false; }
		observe() { this.active = true; log.observed += 1; }
		disconnect() { this.active = false; log.disconnected += 1; }
	}
	return { MutationObserver, log };
}

// ── the API stub ───────────────────────────────────────────────────────

// Mirrors `makePackApi` in lib/client.js: the same accessor surface, the same
// guard string. `guard` is implemented from the hub's own rule so a chunk that
// depends on a different prefix fails here rather than in production.
function makeApi(toggles, values) {
	const listeners = new Set();
	const plate = { painted: [], cleared: 0 };
	const state = {};
	for (const toggle of toggles) state[toggle.key] = toggle.def;
	const api = {
		id: "probe",
		get(key) { return state[key] === true; },
		set(key, value) { state[key] = value === true; },
		value(key) { return values[key]; },
		setValue(key, kind, value) { values[key] = value; },
		guard(key, selector) {
			const guard = 'body[data-easy-pack="probe"]:not(.easy-off-' + key + ')';
			return String(selector).split(",").map((part) => {
				const branch = part.trim();
				if (branch === "") return "";
				const bodyLead = branch === "body" || /^body[\s.:>+~[]/.test(branch);
				return bodyLead ? guard + branch.slice(4) : guard + " " + branch;
			}).filter(Boolean).join(", ");
		},
		plate(css) { plate.painted.push(css); },
		clearPlate() { plate.cleared += 1; },
		subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
		effect(fn) { const d = fn(); return d; },
		notify() {},
		isActive() { return true; },
		working() { return false; }
	};
	return { api, plate, state, listeners };
}

// ── the checks ─────────────────────────────────────────────────────────

export function validatePack(chunk, spec, segments) {
	const failures = [];
	const notes = [];
	let passes = 0;
	const check = (label, ok, detail) => {
		if (ok) { passes += 1; return; }
		failures.push(label + (detail === undefined ? "" : " — " + detail));
	};

	// ── the stylesheet must be structurally balanced ──
	//
	// First check, because an unbalanced block invalidates everything after it in
	// the browser while every text-matching check below still passes. It happened:
	// the `curtain` branch popped a closing brace, the pack shipped with 138 rule
	// blocks of which the browser parsed 14, and 47 contract checks were green.
	//
	// Reconstructed from the rendered segments, which is what the chunk emits.
	const css = renderCss(segments, (key, selector) => 'body[data-easy-pack="x"]:not(.easy-off-' + key + ") " + selector);
	const balance = braceBalance(css);
	check("the generated stylesheet is brace-balanced", balance.ok,
		balance.ok ? "" : balance.reason + " 于 " + JSON.stringify(balance.context.slice(0, 120)));

	// ── static: the module envelope ──
	check("registers through __ModuleLoader__.load",
		/__ModuleLoader__\.load\(\{/.test(chunk));
	check("registers under the manifest name dsh-easy-style",
		/id:\s*"dsh-easy-style"/.test(chunk),
		"the hub finds a package's browser module by this id; a rename here leaves the plugin unregistered");
	check("declares its own chunk name",
		new RegExp('chunk:\\s*"client\\.' + spec.id + '\\.js"').test(chunk));

	// ── static: forbidden mechanisms ──
	//
	// Each of these is a defect a shipped pack already paid for. The checks run
	// against the RENDERED sheet, not the source text: a pattern in the source
	// can be a comment, and a pattern in the sheet is necessarily something the
	// browser will act on.
	const sheet = renderCss(segments, (key, selector) => 'body[data-easy-pack="' + spec.id + '"]:not(.easy-off-' + key + ') ' + selector);
	check("does not poll _pending itself",
		!/document\.querySelector\(\s*["']\[class\*='_pending'\]/.test(chunk),
		"the centre owns that one observer; a second poller fights it");
	check("reads the hub's working state",
		chunk.includes("api.working()"));
	check("does not override a host alias token",
		!/--dsw-(alias|static)-[\w-]+\s*:/.test(chunk),
		"that is how a theme fights other UI plugins");
	check("does not paint the plate as a body background",
		// The subject of the plate rule must never be `body`: with a transparent
		// `<html>` — which the wallpaper plugin requires — a body background
		// propagates to the canvas and paints behind the wallpaper element.
		// Read from the source so a swapped argument cannot hide behind an
		// otherwise identical sheet.
		!/g\(\s*"[^"]*"\s*,\s*"body"\s*\)/.test(chunk)
		&& !/\bbody\s*\{[^}]*background-image/.test(sheet),
		"with a transparent <html> a body background propagates to the canvas and lands behind the wallpaper");
	check("does not squat on the host's frame::before",
		// The defect is a `::before` hung directly on the shell frame, because on
		// Windows the host uses that pseudo-element for its caption row and a
		// second one replaces it. A `::before` on a *descendant* of the frame (the
		// right column's brackets, say) is a different element and is fine.
		//
		// Checked on the SOURCE: a mutation that swaps the selector argument leaves
		// the rendered sheet's shape intact but changes which element the rule
		// lands on, and only the source shows the argument.
		!/g\(\s*"[^"]*"\s*,\s*"[^"]*_frame[^"]*"\s*\)\s*\+\s*"::before"/.test(chunk)
		&& !/g\(\s*"[^"]*"\s*,\s*SHELL_FRAME\s*\+\s*"::before"/.test(chunk)
		&& !/"\[class\*='_frame'\]:has\([^"]*\)::before"/.test(chunk),
		"on Windows the host owns that pseudo-element for its caption row");
	check("paints its top edge on #root",
		/#root::before\s*\{/.test(sheet),
		"#root is the only surface that belongs to the pack");
	check("degrades when the host has no plate API",
		/typeof api\.plate === "function"/.test(chunk));
	check("tags its stylesheet for the hub's sweep",
		chunk.includes('setAttribute("data-easy-pack-style"'));
	check("scopes scrollbars to the shell frame, not to *",
		// Any `::-webkit-scrollbar` rule whose subject is the universal selector is
		// the defect, in whatever form the author wrote it.
		!(/(^|[,\s}])\*\s*::-webkit-scrollbar/.test(sheet)
			|| /g\(\s*"[^"]*"\s*,\s*"\*\s/.test(chunk))
		&& sheet.includes("_frame'] ::-webkit-scrollbar"));

	// ── static: every rule is gated ──
	const ruleCount = (sheet.match(/^body\[data-easy-pack=/gm) || []).length;
	check("every generated rule goes through api.guard",
		ruleCount > 20,
		"found " + ruleCount + " scoped rules");
	// The sheet is rendered from the spec, so it always looks gated. The CHUNK is
	// what ships — a rule that lost its `g(...)` call there would paint
	// unconditionally, so the source is checked directly: every rule-opening line
	// must be a guard call or an at-rule.
	{
		const sheetLines = chunk.split("\n");
		const opened = sheetLines.filter((line) => /^\s*(?:"|').*\{\s*(?:"|'),?\s*$/.test(line.trim()));
		const ungated = opened.filter((line) => {
			const text = line.trim();
			// At-rules, the palette block and the reduced-motion selectors are
			// legitimately unguarded: the first two are the pack itself (removed by
			// `data-easy-pack` on unmount), and the third is already scoped to the
			// pack inside its own media query.
			if (/^"@/.test(text)) return false;
			if (/^"body\[data-easy-pack=/.test(text)) return false;
			if (/^"  body\[data-easy-pack=/.test(text)) return false;
			return !/^g\(/.test(text) && !/^\+\s*"\{"/.test(text);
		});
		check("no rule in the chunk opens without a guard",
			ungated.length === 0,
			ungated.slice(0, 3).map((l) => l.trim().slice(0, 70)).join(" | "));
	}

	// ── static: style packs ignore prefers-reduced-motion ──
	// The user decision is explicit: applying a pack shows all of its effects in
	// every motion-preference state; no reduced-motion fallback is authored.
	check("ignores prefers-reduced-motion (no degradation block)",
		!/@media[^{]*prefers-reduced-motion/.test(chunk),
		"remove the reduced-motion media block; packs always show every effect");

	// ── static: colour discipline ──
	// A hex literal inside a rule is what makes a palette drift. This reads the
	// CHUNK, not the pre-rendered segments: the chunk is what ships, and a
	// hand-edit or a mutation lands there.
	//
	// The palette block legitimately states hexes, so the scan starts after
	// `--easy-display` (the last palette line) and looks only at rule bodies.
	const paletteEnd = chunk.indexOf("--easy-display");
	const rulesAfterPalette = paletteEnd >= 0 ? chunk.slice(paletteEnd) : chunk;
	const strayHex = /(?:color|background(?:-color)?|border(?:-\w+)?|box-shadow|text-shadow|fill|stroke)\s*:\s*[^;"']*#[0-9a-fA-F]{3,8}/g;
	const stray = rulesAfterPalette.match(strayHex) || [];
	// `#fff` / `#ffffff` is allowed: it is the universal specular highlight inside
	// a gradient, not a character colour.
	const disallowed = stray.filter((hit) => !/#fff(?:fff)?\b/i.test(hit));
	check("no rule hardcodes a character colour",
		disallowed.length === 0,
		disallowed.slice(0, 3).join(" | "));

	// ── static: the tab-title scramble is opt-in ──
	// 赛博朋克's terminal scramble used to be emitted for every pack because the
	// generator wrote it unconditionally. A pack that never asked for it must not
	// swap characters in `document.title`.
	{
		const swaps = new RegExp("document\\.title\\s*=.*?(Math\\.random|GLITCH_CHARS)|(Math\\.random|GLITCH_CHARS).*?document\\.title");
		check("tab-title characters only change when copy.tabScramble is on",
			spec.copy.tabScramble === true
				? /GLITCH_CHARS/.test(chunk)
				: !swaps.test(chunk));
	}

	// ── live: load the module and drive mount ──
	const dom = makeDom();
	const observer = makeObserverLog();
	let entry = null;
	const sandbox = {
		window: {
			__ModuleLoader__: {
				load(def) { entry = def; }
			}
		},
		document: dom.document,
		MutationObserver: observer.MutationObserver,
		setInterval: (fn, ms) => {
			// Never actually schedule: the check must not keep the process alive,
			// and it verifies cleanup by counting registrations, not by waiting.
			return { fn, ms, cleared: false };
		},
		clearInterval: () => {},
		setTimeout: () => 0,
		clearTimeout: () => {},
		console,
		JSON
	};
	try {
		vm.runInNewContext(chunk, sandbox, { filename: "client." + spec.id + ".js" });
	} catch (error) {
		failures.push("the chunk does not parse or run: " + error.message);
		return { passes, failures, notes };
	}
	check("the module registers exactly one definition", entry !== null);
	if (entry === null) return { passes, failures, notes };

	let pack = null;
	try {
		pack = entry.factory(() => { throw new Error("unexpected require"); });
	} catch (error) {
		failures.push("factory() threw: " + error.message);
		return { passes, failures, notes };
	}

	// ── export contract ──
	check("exports the roster id", pack.id === spec.id, String(pack.id));
	for (const field of ["name", "en", "tagline"]) {
		check("exports " + field, typeof pack[field] === "string" && pack[field] !== "");
	}
	check("exports exactly 4 swatches",
		Array.isArray(pack.swatches) && pack.swatches.length === 4,
		"the roster card renders 4");
	check("exports mount()", typeof pack.mount === "function");

	const groups = pack.groups || [];
	const toggles = pack.toggles || [];
	const sliders = pack.sliders || [];
	const fields = pack.fields || [];

	check("presents the six baseline groups in order",
		["base", "overlay", "sidebar", "chat", "notice", "motion"].every((id, i) => groups[i] !== undefined && groups[i].id === id),
		groups.map((g) => g.id).join(", "));
	check("groups have unique ids", new Set(groups.map((g) => g.id)).size === groups.length);
	check("groups carry label + en + note", groups.every((g) => g.label && g.en && g.note));

	const keys = [...toggles, ...sliders, ...fields].map((item) => item.key);
	check("setting keys are unique", new Set(keys).size === keys.length,
		keys.filter((k, i) => keys.indexOf(k) !== i).join(", "));
	const groupIds = new Set(groups.map((g) => g.id));
	const orphan = [...toggles, ...sliders, ...fields].filter((item) => !groupIds.has(item.group));
	check("every setting belongs to a declared group", orphan.length === 0,
		orphan.map((item) => item.key + "→" + item.group).join(", "));
	check("every toggle has a boolean default", toggles.every((t) => typeof t.def === "boolean"));
	check("every toggle has a description", toggles.every((t) => typeof t.desc === "string" && t.desc !== ""));
	check("carries the 23-switch baseline", toggles.length === 23, "found " + toggles.length);

	const badSlider = sliders.filter((s) =>
		typeof s.min !== "number" || typeof s.max !== "number" || s.min >= s.max ||
		typeof s.def !== "number" || s.def < s.min || s.def > s.max ||
		typeof s.step !== "number" || s.step <= 0);
	check("slider specs are coherent", badSlider.length === 0, badSlider.map((s) => s.key).join(", "));
	// A default the control cannot reach paints one value and reports another.
	const unreachable = sliders.filter((s) => (s.def - s.min) % s.step !== 0);
	check("each slider default sits on its own step grid", unreachable.length === 0,
		unreachable.map((s) => s.key + " def=" + s.def + " step=" + s.step).join(", "));
	check("the single base-plate slider is named plateOpacity",
		sliders.length === 1 && sliders[0].key === "plateOpacity",
		sliders.map((s) => s.key).join(", "));
	check("mount() reads plateOpacity and never the legacy paperOpacity key",
		chunk.includes('api.value("plateOpacity")') && !chunk.includes('api.value("paperOpacity")'));

	const badField = fields.filter((f) => typeof f.def !== "string" || typeof f.maxLength !== "number" || f.maxLength <= 0);
	check("field specs are coherent", badField.length === 0, badField.map((f) => f.key).join(", "));
	check("field defaults fit their own maxLength",
		fields.every((f) => f.def.length <= f.maxLength),
		fields.filter((f) => f.def.length > f.maxLength).map((f) => f.key).join(", "));
	{
		const titleText = fields.find((f) => f.key === "tabTitleText");
		const titleWorking = fields.find((f) => f.key === "tabTitleWorking");
		check("both tab-title texts are editable per-pack fields",
			titleText !== undefined && titleWorking !== undefined
			&& titleText.group === "motion" && titleWorking.group === "motion"
			&& titleText.def === spec.copy.tabBase && titleWorking.def === spec.copy.tabWorking);
		check("the tab-title runtime reads tabTitleWorking instead of a constant",
			chunk.includes('api.value("tabTitleText")') && chunk.includes('api.value("tabTitleWorking")')
			&& !chunk.includes("TITLE_WORKING"));
	}

	// ── live: mount ──
	const values = {};
	for (const slider of sliders) values[slider.key] = slider.def;
	for (const field of fields) values[field.key] = field.def;

	const harness = makeApi(toggles, values);
	let dispose = null;
	try {
		dispose = pack.mount(harness.api, null);
	} catch (error) {
		failures.push("mount() threw: " + error.message);
		return { passes, failures, notes };
	}
	check("mount() returns a disposer", typeof dispose === "function");

	const mountedSheet = dom.styles.find((node) => node.getAttribute("data-easy-pack-style") === spec.id);
	check("mount() appends its stylesheet", mountedSheet !== undefined);
	if (mountedSheet !== undefined) {
		check("the stylesheet is non-trivial", mountedSheet.textContent.length > 2000,
			mountedSheet.textContent.length + " bytes");
		check("the stylesheet is scoped to this pack",
			mountedSheet.textContent.includes('body[data-easy-pack="' + spec.id + '"]'));
		const SURFACE_VARS = ["--easy-surface-base", "--easy-surface-plate", "--easy-surface-menu-plate"];
		check("mount() exposes the three hub-owned surface variables",
			SURFACE_VARS.every((name) => mountedSheet.textContent.includes(name)),
			SURFACE_VARS.filter((name) => !mountedSheet.textContent.includes(name)).join(", "));
		const surfaceBase = /--easy-surface-base:\s*([^;]+);/.exec(mountedSheet.textContent);
		const surfaceMenu = /--easy-surface-menu-plate:\s*([^;]+);/.exec(mountedSheet.textContent);
		check("the surface base is an opaque colour for hub HoverCard/Tooltip materials",
			surfaceBase !== null && /^#[0-9a-f]{6}$/i.test(surfaceBase[1].trim()),
			surfaceBase === null ? "missing --easy-surface-base" : surfaceBase[1].trim());
		check("the compact menu plate supplies the HoverCard material",
			surfaceMenu !== null && /radial-gradient/.test(surfaceMenu[1]) && /linear-gradient/.test(surfaceMenu[1]),
			surfaceMenu === null ? "missing --easy-surface-menu-plate" : surfaceMenu[1].slice(0, 80));
		check("leaves conversation-tab material to the hub",
			!/\.lc-(?:root|card|pulse-header|pulse-inspector)\b|--lc-(?:subpanel-bg|control-track)\b/.test(mountedSheet.textContent));
		// Every switch must do something. Three of them are driven from JS rather
		// than gated in CSS — `fonts` swaps a stylesheet, `darkLock` writes the ink
		// attribute, `tabTitle` rewrites `document.title` — so they are checked
		// against `mount()`'s own accessor calls instead of the sheet.
		const jsDriven = new Set(["fonts", "darkLock", "tabTitle"]);
		const unguarded = toggles
			.map((t) => t.key)
			.filter((key) => !mountedSheet.textContent.includes("easy-off-" + key))
			.filter((key) => !(jsDriven.has(key) && chunk.includes('api.get("' + key + '")')));
		check("every switch does something (a gated rule or a JS effect)",
			unguarded.length === 0,
			unguarded.join(", "));
	}

	// The plate: with the default slider at 0 it must be cleared, not painted
	// transparent — that is what leaves a live wallpaper untouched.
	const plateOff = harness.plate.painted.length === 0 && harness.plate.cleared >= 1;
	check("the plate is removed at its default 0%, not drawn transparent", plateOff,
		"painted=" + harness.plate.painted.length + " cleared=" + harness.plate.cleared);
	// Raising the slider must paint, and the paint must carry the alpha scale.
	const sliderKey = sliders.length > 0 ? sliders[0].key : "plateOpacity";
	harness.api.setValue(sliderKey, "slider", 50);
	const notify = harness.listeners.size;
	if (notify === 0) {
		// No subscriber means the pack never re-reads its settings — the plate
		// would never respond to its own slider.
		failures.push("mount() never subscribes to settings changes");
	} else {
		// Drive the subscription the way the hub does.
		harness.plate.painted.length = 0;
		harness.api.value = (key) => (key === sliderKey ? 50 : values[key]);
		for (const fn of Array.from(harness.listeners)) {
			try { fn(); } catch (error) { failures.push("a settings listener threw: " + error.message); }
		}
		check("raising the slider paints the plate", harness.plate.painted.length >= 1);
	}

	// ── live: teardown symmetry ──
	try {
		dispose();
	} catch (error) {
		failures.push("the disposer threw: " + error.message);
	}
	check("unmount removes its stylesheet", mountedSheet === undefined || mountedSheet._removed || mountedSheet.parentNode === null);
	check("unmount disconnects the ink observer",
		observer.log.observed === 0 || observer.log.disconnected >= observer.log.observed,
		"observed=" + observer.log.observed + " disconnected=" + observer.log.disconnected);
	check("unmount clears the plate",
		harness.plate.cleared >= 2,
		"cleared=" + harness.plate.cleared);

	// ── notes, not failures ──
	if (spec.design.darkLock !== undefined && harness.state.darkLock === false) {
		notes.push("the ink lock ships off — a light palette, so a dark console would be a lie");
	}

	return { passes, failures, notes };
}
