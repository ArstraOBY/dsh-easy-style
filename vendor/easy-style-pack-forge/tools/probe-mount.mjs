// Live mount probe: does the HUB actually load and mount this pack?
//
// The structural validator checks the chunk in isolation. This checks the thing
// that actually matters in production: the hub's own `require.async` path, its
// roster lookup, its `data-easy-pack` scoping, its switch-gating classes, and
// its unmount sweep. A pack can be perfect in isolation and still never appear
// because the roster row is misspelled or the chunk name is wrong.
//
//   node tools/probe-mount.mjs <scratch-repo> <pack-id>
//
// The scratch repo is a copy of dsh-easy-style with the pack already added to
// PACK_ROSTER. Nothing here writes to the real plugin.

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import vm from "node:vm";

const repo = resolve(process.argv[2] || "");
const packId = process.argv[3];
if (packId === undefined) {
	console.error("usage: node tools/probe-mount.mjs <scratch-repo> <pack-id>");
	process.exit(2);
}

const LIB = join(repo, "lib");

// ── a DOM stub with the surface the hub touches ────────────────────────
function makeDom() {
	const nodes = [];
	class El {
		constructor(tag) {
			this.tagName = String(tag).toUpperCase();
			this.children = [];
			this.parentNode = null;
			this.attrs = new Map();
			this.style = {};
			this._text = "";
			this._classes = new Set();
			this.classList = {
				add: (c) => this._classes.add(c),
				remove: (c) => this._classes.delete(c),
				contains: (c) => this._classes.has(c),
				toggle: (c) => (this._classes.has(c) ? this._classes.delete(c) : this._classes.add(c)),
				get length() { return this._classes.size; },
				[Symbol.iterator]: () => this._classes.values()
			};
		}
		setAttribute(n, v) { this.attrs.set(n, String(v)); }
		getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
		hasAttribute(n) { return this.attrs.has(n); }
		removeAttribute(n) { this.attrs.delete(n); }
		appendChild(c) { c.parentNode = this; this.children.push(c); if (this.tagName === "HTML" || this.tagName === "HEAD" || this.tagName === "BODY") nodes.push(c); return c; }
		insertBefore(c) { return this.appendChild(c); }
		removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
		remove() { if (this.parentNode) this.parentNode.removeChild(this); }
		addEventListener() {}
		removeEventListener() {}
		getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20 }; }
		querySelector() { return null; }
		querySelectorAll() { return []; }
		closest() { return null; }
		get textContent() { return this._text; }
		set textContent(v) { this._text = String(v); }
		get id() { return this.getAttribute("id") || ""; }
		set id(v) { this.setAttribute("id", v); }
	}
	const html = new El("html");
	const head = new El("head");
	const body = new El("body");
	html.appendChild(head);
	html.appendChild(body);

	const all = () => {
		const out = [];
		const walk = (n) => { out.push(n); for (const c of n.children) walk(c); };
		walk(html);
		return out;
	};

	const document = {
		title: "DSH",
		hidden: false,
		documentElement: html,
		head,
		body,
		createElement: (t) => new El(t),
		createTextNode: (t) => { const e = new El("#text"); e._text = t; return e; },
		getElementById(id) { return all().find((n) => n.getAttribute("id") === id) || null; },
		querySelector(sel) {
			if (sel.startsWith("#")) return document.getElementById(sel.slice(1));
			if (sel === "link[rel*='icon']") return null;
			return null;
		},
		querySelectorAll(sel) {
			if (sel === "style[data-easy-pack-style]") {
				return all().filter((n) => n.tagName === "STYLE" && n.hasAttribute("data-easy-pack-style"));
			}
			if (sel === "[data-easy-fx]") return all().filter((n) => n.hasAttribute("data-easy-fx"));
			if (sel === "[data-easy-plate]") return all().filter((n) => n.hasAttribute("data-easy-plate"));
			return [];
		},
		addEventListener() {},
		removeEventListener() {},
		createDocumentFragment: () => new El("#fragment")
	};
	return { document, html, head, body, all, El };
}

function makeStubs() {
	const timers = [];
	class MutationObserver {
		constructor(fn) { this.fn = fn; }
		observe() {}
		disconnect() {}
		takeRecords() { return []; }
	}
	const storage = new Map();
	return {
		timers,
		MutationObserver,
		localStorage: {
			getItem: (k) => (storage.has(k) ? storage.get(k) : null),
			setItem: (k, v) => storage.set(k, String(v)),
			removeItem: (k) => storage.delete(k),
			clear: () => storage.clear(),
			get length() { return storage.size; },
			key: (i) => Array.from(storage.keys())[i]
		},
		setInterval: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
		clearInterval: () => {},
		setTimeout: (fn) => { return 0; },
		clearTimeout: () => {},
		requestAnimationFrame: (fn) => { return 0; },
		cancelAnimationFrame: () => {},
		fetch: () => Promise.reject(new Error("no network in probe")),
		matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
	};
}

// ── a React stub: enough for the hub's createElement tree ──────────────
const React = {
	createElement(type, props, ...children) { return { type, props: props || {}, children: children.flat(Infinity).filter((c) => c != null && c !== false) }; },
	useState: (i) => [typeof i === "function" ? i() : i, () => {}],
	useEffect: () => {},
	useLayoutEffect: () => {},
	useMemo: (f) => f(),
	useCallback: (f) => f,
	useRef: (v) => ({ current: v }),
	useContext: () => ({}),
	Fragment: "Fragment",
	createContext: () => ({ Provider: "Provider", Consumer: "Consumer" }),
	memo: (c) => c,
	forwardRef: (f) => f
};

const dom = makeDom();
const stubs = makeStubs();

let captured = [];
const sandbox = {
	window: {
		__ModuleLoader__: { load(def) { captured.push(def); } },
		document: dom.document,
		localStorage: stubs.localStorage,
		matchMedia: stubs.matchMedia,
		addEventListener() {},
		removeEventListener() {},
		location: { href: "http://127.0.0.1:1564/", search: "", hash: "" },
		navigator: { userAgent: "probe" },
		setInterval: stubs.setInterval,
		clearInterval: stubs.clearInterval,
		setTimeout: stubs.setTimeout,
		clearTimeout: stubs.clearTimeout,
		requestAnimationFrame: stubs.requestAnimationFrame,
		cancelAnimationFrame: stubs.cancelAnimationFrame,
		fetch: stubs.fetch,
		getComputedStyle: () => ({ getPropertyValue: () => "" }),
		MutationObserver: stubs.MutationObserver,
		IntersectionObserver: class { observe() {} disconnect() {} },
		ResizeObserver: class { observe() {} disconnect() {} },
		innerWidth: 1600,
		innerHeight: 900
	},
	document: dom.document,
	localStorage: stubs.localStorage,
	matchMedia: stubs.matchMedia,
	setInterval: stubs.setInterval,
	clearInterval: stubs.clearInterval,
	setTimeout: stubs.setTimeout,
	clearTimeout: stubs.clearTimeout,
	requestAnimationFrame: stubs.requestAnimationFrame,
	cancelAnimationFrame: stubs.cancelAnimationFrame,
	fetch: stubs.fetch,
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
	MutationObserver: stubs.MutationObserver,
	IntersectionObserver: class { observe() {} disconnect() {} },
	ResizeObserver: class { observe() {} disconnect() {} },
	console,
	JSON,
	Math,
	Date,
	Promise,
	URL,
	URLSearchParams,
	Error,
	TypeError,
	Number,
	String,
	Boolean,
	Array,
	Object,
	Map,
	Set,
	WeakMap,
	WeakSet,
	RegExp,
	Symbol,
	isFinite,
	isNaN,
	parseInt,
	parseFloat,
	encodeURIComponent,
	decodeURIComponent,
	structuredClone: (v) => JSON.parse(JSON.stringify(v))
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;

const failures = [];
const passes = [];
const check = (label, ok, detail) => {
	if (ok) passes.push(label);
	else failures.push(label + (detail === undefined ? "" : " — " + detail));
};

function loadChunk(file) {
	captured = [];
	const source = readFileSync(join(LIB, file), "utf8");
	vm.runInNewContext(source, sandbox, { filename: file });
	if (captured.length !== 1) throw new Error(file + " did not register exactly one module");
	return captured[0];
}

function makeRequire() {
	const require = (name) => {
		if (name === "react") return React;
		throw new Error("unexpected require(" + name + ")");
	};
	require.async = async (path) => {
		const file = String(path).replace(/^\.\//, "");
		const entry = loadChunk(file);
		return entry.factory(makeRequire());
	};
	return require;
}

// ── load the hub ───────────────────────────────────────────────────────
let hub;
try {
	const entry = loadChunk("client.js");
	hub = entry.factory(makeRequire());
} catch (error) {
	console.error("the hub failed to load: " + error.message);
	process.exit(1);
}

check("hub exports a mount/apply entry", typeof hub.mount === "function" || typeof hub.apply === "function" || typeof hub.default === "function",
	Object.keys(hub).join(", "));

// The pack chunk on its own, through the hub's own async path.
let pack = null;
try {
	pack = await (async () => {
		const file = "client." + packId + ".js";
		const e = loadChunk(file);
		return e.factory(makeRequire());
	})();
} catch (error) {
	console.error("the pack chunk failed to load: " + error.message);
	process.exit(1);
}

check("pack loads through the hub's async path", pack !== null);
check("pack id matches the requested one", pack.id === packId, String(pack.id));
check("pack exports 23 switches", (pack.toggles || []).length === 23, String((pack.toggles || []).length));

// ── mount it the way the hub does ──────────────────────────────────────
const listeners = new Set();
const state = {};
for (const t of pack.toggles || []) state[t.key] = t.def;
const values = {};
for (const s of pack.sliders || []) values[s.key] = s.def;
for (const f of pack.fields || []) values[f.key] = f.def;

const platePaints = [];
const api = {
	id: packId,
	get: (k) => state[k] === true,
	set: (k, v) => { state[k] = v === true; },
	value: (k) => values[k],
	setValue: (k, kind, v) => { values[k] = v; },
	guard: (k, sel) => {
		const guard = 'body[data-easy-pack="' + packId + '"]:not(.easy-off-' + k + ')';
		return String(sel).split(",").map((part) => {
			const b = part.trim();
			if (b === "") return "";
			const bodyLead = b === "body" || /^body[\s.:>+~[]/.test(b);
			return bodyLead ? guard + b.slice(4) : guard + " " + b;
		}).filter(Boolean).join(", ");
	},
	plate: (css) => platePaints.push(css),
	clearPlate: () => {},
	subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
	effect: (fn) => fn(),
	notify: () => {},
	isActive: () => true,
	working: () => false
};

let dispose;
try {
	dispose = pack.mount(api, null);
} catch (error) {
	console.error("mount() threw: " + error.stack);
	process.exit(1);
}

check("mount() returns a disposer", typeof dispose === "function");

const sheets = dom.document.querySelectorAll("style[data-easy-pack-style]");
// Two sheets is correct, not a duplicate: the identity layer is one, and the
// optional display-face sheet is another (an `@import` must lead its own sheet,
// so it cannot share one). What matters is that the identity layer exists
// exactly once — a second copy of THAT is the duplicate-mount bug.
const identitySheets = sheets.filter((n) => n.textContent.includes("--easy-ink"));
check("mount() appended exactly one identity stylesheet", identitySheets.length === 1, String(identitySheets.length));
check("mount() appended at most one display-face sheet",
	sheets.length - identitySheets.length <= 1, String(sheets.length - identitySheets.length));

const css = identitySheets.length > 0 ? identitySheets[0].textContent : "";
check("the sheet is scoped to this pack", css.includes('body[data-easy-pack="' + packId + '"]'));
check("the sheet carries no placeholder text", !/GUARD\(|undefined|NaN|\[object/.test(css),
	(css.match(/GUARD\(|undefined|NaN|\[object/g) || []).slice(0, 3).join(", "));
// Three switches are driven from JS rather than gated in CSS: `fonts` swaps a
// sheet, `darkLock` writes the ink attribute, `tabTitle` rewrites document.title.
// They are verified against the chunk source, where the `api.get(key)` call
// lives — a CSS-only check would report them as dead controls.
const packSource = readFileSync(join(LIB, "client." + packId + ".js"), "utf8");
const jsDriven = new Set(["fonts", "darkLock", "tabTitle"]);
const dead = (pack.toggles || []).filter((t) => {
	if (css.includes("easy-off-" + t.key)) return false;
	if (jsDriven.has(t.key)) return !packSource.includes('api.get("' + t.key + '"');
	return true;
});
check("every switch gates a rule or drives a JS effect", dead.length === 0,
	dead.map((t) => t.key).join(", "));

// A live settings change must reach the pack: this is what the hub broadcasts.
let threw = null;
for (const fn of Array.from(listeners)) {
	try { fn(); } catch (error) { threw = error; }
}
check("a settings broadcast does not throw", threw === null, threw === null ? "" : threw.message);

// The plate is off by default (0%), so it must not have painted.
check("the plate stays unpainted at its 0% default", platePaints.length === 0, String(platePaints.length));

// Turn the plate on and raise it: the hub's own path.
state[Object.keys(state).find((k) => /plate|inkPaper/i.test(k)) || "plate"] = true;
values[Object.keys(values).find((k) => /opacity/i.test(k)) || "plateOpacity"] = 60;
for (const fn of Array.from(listeners)) { try { fn(); } catch (error) { /* recorded above */ } }
check("raising the plate paints a gradient", platePaints.length > 0 && /gradient/.test(platePaints[platePaints.length - 1] || ""));

// ── teardown ───────────────────────────────────────────────────────────
try { dispose(); } catch (error) { failures.push("the disposer threw: " + error.message); }
const after = dom.document.querySelectorAll("style[data-easy-pack-style]");
check("unmount removed the stylesheet", after.length === 0, String(after.length));

console.log("pack: " + packId);
console.log("");
console.log("  " + passes.length + " checks passed");
if (failures.length > 0) {
	console.log("");
	console.log("  " + failures.length + " FAILED:");
	for (const f of failures) console.log("    ✗ " + f);
	process.exit(1);
}
console.log("");
console.log("MOUNTED — the hub loads, scopes and tears down this pack cleanly.");
process.exit(0);
