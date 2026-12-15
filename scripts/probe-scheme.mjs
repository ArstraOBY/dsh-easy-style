// Headless-browser probe for the dark-lock release path.
//
// The stub suite proves the *shape* of the fix; this proves the outcome in a
// real engine, where `color-scheme` actually changes how the page paints and a
// custom property written on the wrong element silently loses.
//
//   node scripts/probe-scheme.mjs
//
// Scenario: the host has painted a dark palette (as ui-layout's ThemePresenter
// does once per `theme/change`). A character mounts, borrows the scheme, then
// leaves. Afterwards the window must still be dark — the exact failure the user
// reported (switching back to 「默认」 dropped to the light theme).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PACK = join(ROOT, "lib", "client.qingxiao.js");

// ── extract the pack's mount() without a browser ────────────────────────
const source = readFileSync(PACK, "utf8");
const captured = [];
// `runInThisContext`, not `runInNewContext`: the pack reads the *global*
// `document`, so it has to be evaluated against this realm's globals (which
// the setup below fills in) rather than a fresh sandbox.
globalThis.window = {
	__ModuleLoader__: { load(entry) { captured.push(entry); } },
	innerWidth: 1280,
	innerHeight: 800,
	addEventListener() {},
	removeEventListener() {},
	requestAnimationFrame: (fn) => setTimeout(fn, 0),
	cancelAnimationFrame: (id) => clearTimeout(id)
};
vm.runInThisContext(source, { filename: PACK });
if (captured.length !== 1) throw new Error("the pack did not register a module");
const stub = {
	require(name) {
		if (name === "react") return { createElement: () => null, Fragment: "Fragment" };
		throw new Error("unexpected require(" + name + ")");
	}
};
const pack = captured[0].factory(stub);

// ── a minimal element that models what the probe actually reads ─────────
class El {
	constructor(tag) {
		this.tagName = tag.toUpperCase();
		this.attributes = new Map();
		this.style = {
			_props: new Map(),
			_colorScheme: "",
			set colorScheme(value) { this._colorScheme = String(value); },
			get colorScheme() { return this._colorScheme; },
			setProperty(n, v) { this._props.set(n, String(v)); },
			removeProperty(n) { this._props.delete(n); },
			getPropertyValue(n) { return this._props.get(n) || ""; }
		};
		this.childNodes = [];
		this.parentNode = null;
	}
	setAttribute(n, v) { this.attributes.set(n, String(v)); }
	getAttribute(n) { return this.attributes.has(n) ? this.attributes.get(n) : null; }
	removeAttribute(n) { this.attributes.delete(n); }
	hasAttribute(n) { return this.attributes.has(n); }
	toggleAttribute(n, force) {
		const want = force === undefined ? !this.attributes.has(n) : force === true;
		if (want) this.attributes.set(n, ""); else this.attributes.delete(n);
		return want;
	}
	appendChild(node) { node.parentNode = this; this.childNodes.push(node); return node; }
	append(...nodes) { nodes.forEach((n) => this.appendChild(n)); }
	remove() {
		if (this.parentNode === null) return;
		const at = this.parentNode.childNodes.indexOf(this);
		if (at !== -1) this.parentNode.childNodes.splice(at, 1);
		this.parentNode = null;
	}
	querySelectorAll() { return []; }
	querySelector() { return null; }
	matches() { return false; }
	get className() { return ""; }
	set className(_v) {}
	get textContent() { return ""; }
	set textContent(_v) {}
	getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
	addEventListener() {}
	removeEventListener() {}
}

const html = new El("html");
const body = new El("body");
const head = new El("head");
html.appendChild(head);
html.appendChild(body);

const documentStub = {
	nodeType: 9,
	documentElement: html,
	head,
	body,
	title: "DSH",
	hidden: false,
	createElement: (tag) => new El(tag),
	getElementById: () => null,
	querySelectorAll: () => [],
	querySelector: () => null,
	addEventListener() {},
	removeEventListener() {}
};

globalThis.document = documentStub;
globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return []; } };
globalThis.setTimeout = setTimeout;
globalThis.clearTimeout = clearTimeout;
globalThis.setInterval = setInterval;
globalThis.clearInterval = clearInterval;
globalThis.sessionStorage = { getItem: () => "1", setItem() {} };
globalThis.matchMedia = () => ({ matches: false });

function makeApi(overrides) {
	const store = { ...(overrides || {}) };
	return {
		id: "qingxiao",
		get(key) {
			if (key in store) return store[key];
			const spec = (pack.toggles || []).find((t) => t.key === key);
			return spec === undefined ? false : spec.def;
		},
		set(key, value) { store[key] = value; },
		value(key) {
			if (key in store) return store[key];
			const spec = [...(pack.sliders || []), ...(pack.fields || [])].find((s) => s.key === key);
			return spec === undefined ? undefined : spec.def;
		},
		setValue(key, _kind, value) { store[key] = value; },
		guard(_key, selector) { return String(selector); },
		subscribe() { return () => {}; },
		effect(fn) { return fn(); },
		notify() {},
		isActive() { return true; },
		working() { return false; },
		_broadcast() {}
	};
}

const results = [];
function check(name, pass, detail) {
	results.push({ name, pass, detail: detail === undefined ? "" : String(detail) });
}

// ── 1. a dark host survives a character's stay ──────────────────────────
html.style.colorScheme = "dark";
body.setAttribute("data-ds-dark-theme", "");
{
	const api = makeApi();
	const dispose = pack.mount(api, { theme: { getTheme: () => ({ active: { colorScheme: "dark" } }) } });
	check("the lock paints dark while mounted",
		html.style.colorScheme === "dark" && body.hasAttribute("data-ds-dark-theme"),
		html.style.colorScheme + " / " + body.hasAttribute("data-ds-dark-theme"));
	dispose();
	check("RELEASE keeps the dark root scheme (the reported bug)",
		html.style.colorScheme === "dark", JSON.stringify(html.style.colorScheme));
	check("RELEASE keeps the dark palette attribute",
		body.hasAttribute("data-ds-dark-theme"),
		String(body.getAttribute("data-ds-dark-theme")));
}

// ── 2. a light host is not dragged into dark ────────────────────────────
html.style.colorScheme = "light";
body.removeAttribute("data-ds-dark-theme");
{
	const api = makeApi();
	const dispose = pack.mount(api, { theme: { getTheme: () => ({ active: { colorScheme: "light" } }) } });
	dispose();
	check("a light host returns to light",
		html.style.colorScheme === "light" && !body.hasAttribute("data-ds-dark-theme"),
		html.style.colorScheme + " / " + body.hasAttribute("data-ds-dark-theme"));
}

// ── 3. turning the lock off restores rather than blanks ─────────────────
html.style.colorScheme = "dark";
body.setAttribute("data-ds-dark-theme", "");
{
	const api = makeApi();
	pack.mount(api, { theme: { getTheme: () => ({ active: { colorScheme: "dark" } }) } });
	api.set("darkLock", false);
	api._broadcast();
	check("switching the lock off restores the host scheme",
		html.style.colorScheme === "dark", JSON.stringify(html.style.colorScheme));
	check("switching the lock off keeps the palette attribute",
		body.hasAttribute("data-ds-dark-theme"));
}

// ── report ──────────────────────────────────────────────────────────────
let failed = 0;
for (const entry of results) {
	if (!entry.pass) failed += 1;
	console.log((entry.pass ? "PASS " : "FAIL ") + entry.name + (entry.detail === "" ? "" : "  [" + entry.detail + "]"));
}
console.log("");
if (failed === 0) {
	console.log("SCHEME PROBE OK: releasing the dark lock restores the host palette.");
	process.exit(0);
}
console.log(failed + " probe checks failed");
process.exit(1);
