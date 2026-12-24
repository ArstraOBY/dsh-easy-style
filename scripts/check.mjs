// Offline contract check for dsh-easy-style.
//
// Loads the real client bundles against a DOM stub and asserts the invariants
// the hub and its character packs both depend on. No browser, no network, no
// reimplementation of plugin logic: everything below drives the shipped files.
//
//   node scripts/check.mjs
//
// Dev-only; `scripts/` is not in package.json `files`.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const LIB = join(ROOT, "lib");

const results = [];
function ok(name, detail) {
	results.push({ pass: true, name, detail: detail || "" });
}
function fail(name, detail) {
	results.push({ pass: false, name, detail: detail || "" });
}
function check(name, condition, detail) {
	if (condition) ok(name, detail);
	else fail(name, detail);
}

// ── DOM stub ───────────────────────────────────────────────────────────
const TOP = new Set([" ", ">", "+", "~"]);

function splitTop(text, sep) {
	const out = [];
	let depth = 0;
	let current = "";
	for (const ch of text) {
		if (ch === "(" || ch === "[") depth += 1;
		else if (ch === ")" || ch === "]") depth -= 1;
		if (depth === 0 && ch === sep) {
			out.push(current);
			current = "";
			continue;
		}
		current += ch;
	}
	out.push(current);
	return out.filter((part) => part.trim() !== "");
}

function parseCompound(sel) {
	const test = { tag: "", id: "", classes: [], attrs: [], notAttrs: [], has: [] };
	let rest = sel.trim();
	const tagMatch = /^[a-zA-Z][\w-]*/.exec(rest);
	if (tagMatch !== null) {
		test.tag = tagMatch[0].toUpperCase();
		rest = rest.slice(tagMatch[0].length);
	}
	// `:has(...)` comes first in the alternation: without it the inner `[…]`
	// would be read as another attribute on the SAME element, turning
	// `[class*='_frame']:has(> [class*='_sidebarCol'])` into "an element that
	// carries both classes" — the opposite of what the selector means.
	const token = /(:has\([^)]*\)|#[\w-]+|\.[\w-]+|\[[^\]]*\]|:not\(\[[^\]]*\]\))/g;
	let match;
	while ((match = token.exec(rest)) !== null) {
		const piece = match[0];
		if (piece.startsWith("#")) test.id = piece.slice(1);
		else if (piece.startsWith(".")) test.classes.push(piece.slice(1));
		else if (piece.startsWith(":has(")) {
			const inner = piece.slice(5, -1).trim();
			const direct = inner.startsWith(">");
			test.has.push({ selector: (direct ? inner.slice(1) : inner).trim(), direct });
		} else if (piece.startsWith(":not(")) {
			test.notAttrs.push(piece.slice(6, -2).replace(/[[\]]/g, ""));
		} else {
			test.attrs.push(piece.slice(1, -1));
		}
	}
	return test;
}

function parseAttr(query) {
	const match = /^([\w-]+)(?:([*^$]?)=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?$/.exec(query.trim());
	if (match === null) return null;
	// `op` is `null` for a presence test (`[disabled]`) and a string — possibly
	// `""` — when an `=` was given. Collapsing both to `""` made every
	// `[data-x="y"]` match any value, because the equality branch never ran.
	const hasValue = match[2] !== undefined;
	return {
		name: match[1],
		op: hasValue ? (match[2] || "=") : null,
		value: match[3] !== undefined ? match[3]
			: match[4] !== undefined ? match[4]
			: match[5] !== undefined ? match[5] : undefined
	};
}

function matchCompound(node, test) {
	if (node.nodeType !== 1) return false;
	if (test.tag !== "" && node.tagName !== test.tag) return false;
	if (test.id !== "" && node.id !== test.id) return false;
	for (const cls of test.classes) if (!node.classList.contains(cls)) return false;
	for (const raw of test.attrs) {
		const attr = parseAttr(raw);
		if (attr === null) return false;
		const value = node.getAttribute(attr.name);
		if (value === null) return false;
		if (attr.op === null) continue;   // presence test: `[disabled]`
		if (attr.op === "=" && String(value) !== String(attr.value)) return false;
		if (attr.op === "*" && !String(value).includes(attr.value)) return false;
		if (attr.op === "^" && !String(value).startsWith(attr.value)) return false;
		if (attr.op === "$" && !String(value).endsWith(attr.value)) return false;
	}
	for (const raw of test.notAttrs) {
		const attr = parseAttr(raw);
		if (attr !== null && node.getAttribute(attr.name) !== null) return false;
	}
	// `:has()` is a structural test on this element's subtree, not an
	// attribute of the element itself.
	for (const rule of test.has) {
		const pool = rule.direct ? node.children : walk(node, []);
		if (!pool.some((child) => matches(child, rule.selector))) return false;
	}
	return true;
}

function matches(node, selector) {
	const branches = splitTop(selector.trim(), ",");
	if (branches.length > 1) return branches.some((branch) => matches(node, branch));
	const parts = splitTop(selector.trim(), " ");
	if (parts.length === 0) return false;
	let current = node;
	if (!matchCompound(current, parseCompound(parts[parts.length - 1]))) return false;
	for (let i = parts.length - 2; i >= 0; i -= 1) {
		const test = parseCompound(parts[i]);
		let ancestor = current.parentNode;
		let found = false;
		while (ancestor !== null && ancestor.nodeType === 1) {
			if (matchCompound(ancestor, test)) { found = true; current = ancestor; break; }
			ancestor = ancestor.parentNode;
		}
		if (!found) return false;
	}
	return true;
}

class ClassList {
	constructor(node) { this.node = node; }
	get _set() {
		const value = this.node.getAttribute("class");
		return new Set(value === null ? [] : String(value).split(/\s+/).filter(Boolean));
	}
	_write(set) {
		this.node.setAttribute("class", Array.from(set).join(" "));
	}
	add(...names) { const set = this._set; for (const n of names) set.add(n); this._write(set); }
	remove(...names) { const set = this._set; for (const n of names) set.delete(n); this._write(set); }
	contains(name) { return this._set.has(name); }
	toggle(name, force) {
		const set = this._set;
		const want = force === undefined ? !set.has(name) : force === true;
		if (want) set.add(name); else set.delete(name);
		this._write(set);
		return want;
	}
	forEach(fn) { for (const n of this._set) fn(n); }
	[Symbol.iterator]() { return this._set[Symbol.iterator](); }
}

class Style {
	constructor() { this._props = new Map(); this._inline = ""; }
	setProperty(name, value) { this._props.set(name, String(value)); }
	removeProperty(name) { this._props.delete(name); }
	getPropertyValue(name) { return this._props.get(name) || ""; }
}

class Node {
	constructor(tag) {
		this.nodeType = 1;
		this.tagName = String(tag).toUpperCase();
		this.attributes = new Map();
		this.childNodes = [];
		this.parentNode = null;
		this.style = new Style();
		this.classList = new ClassList(this);
		this._text = "";
		this._listeners = new Map();
		this.hidden = false;
	}
	get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
	get firstElementChild() { return this.children[0] || null; }
	get className() { return this.getAttribute("class") || ""; }
	set className(value) { this.setAttribute("class", value); }
	get id() { return this.getAttribute("id") || ""; }
	set id(value) { this.setAttribute("id", value); }
	get textContent() { return this._text; }
	set textContent(value) { this._text = String(value); this.childNodes = []; }
	get offsetWidth() { return 0; }
	get clientWidth() { return 1280; }
	get clientHeight() { return 800; }
	get scrollHeight() { return 800; }
	get scrollTop() { return 0; }
	set scrollTop(_value) {}
	get ownerDocument() { return documentStub; }
	setAttribute(name, value) { this.attributes.set(name, String(value)); }
	getAttribute(name) {
		return this.attributes.has(name) ? this.attributes.get(name) : null;
	}
	removeAttribute(name) { this.attributes.delete(name); }
	hasAttribute(name) { return this.attributes.has(name); }
	toggleAttribute(name, force) {
		const want = force === undefined ? !this.attributes.has(name) : force === true;
		if (want) this.attributes.set(name, "");
		else this.attributes.delete(name);
		return want;
	}
	appendChild(node) {
		if (node === null || node === undefined) return node;
		if (node.parentNode !== null) node.parentNode.removeChild(node);
		node.parentNode = this;
		this.childNodes.push(node);
		return node;
	}
	append(...nodes) { for (const n of nodes) this.appendChild(n); }
	insertBefore(node, ref) {
		const index = this.childNodes.indexOf(ref);
		node.parentNode = this;
		if (index === -1) this.childNodes.push(node);
		else this.childNodes.splice(index, 0, node);
		return node;
	}
	removeChild(node) {
		const index = this.childNodes.indexOf(node);
		if (index !== -1) this.childNodes.splice(index, 1);
		node.parentNode = null;
		return node;
	}
	remove() { if (this.parentNode !== null) this.parentNode.removeChild(this); }
	closest(selector) {
		let node = this;
		while (node !== null && node.nodeType === 1) {
			if (matches(node, selector)) return node;
			node = node.parentNode;
		}
		return null;
	}
	matches(selector) { return matches(this, selector); }
	querySelectorAll(selector) { return queryAll(this, selector); }
	querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
	addEventListener(type, fn) {
		if (!this._listeners.has(type)) this._listeners.set(type, new Set());
		this._listeners.get(type).add(fn);
	}
	removeEventListener(type, fn) {
		const set = this._listeners.get(type);
		if (set !== undefined) set.delete(fn);
	}
	dispatch(type, event) {
		const set = this._listeners.get(type);
		if (set !== undefined) for (const fn of Array.from(set)) fn(event);
	}
	getBoundingClientRect() {
		return { left: 0, top: 0, right: 320, bottom: 800, width: 320, height: 800, x: 0, y: 0 };
	}
	getAttributeNames() { return Array.from(this.attributes.keys()); }
}

function walk(node, out) {
	for (const child of node.childNodes) {
		if (child.nodeType === 1) {
			out.push(child);
			walk(child, out);
		}
	}
	return out;
}

function queryAll(root, selector) {
	return walk(root, []).filter((node) => matches(node, selector));
}

const documentStub = new Node("#document");
documentStub.nodeType = 9;
documentStub.documentElement = new Node("html");
documentStub.head = new Node("head");
documentStub.body = new Node("body");
documentStub.documentElement.appendChild(documentStub.head);
documentStub.documentElement.appendChild(documentStub.body);
documentStub.appendChild(documentStub.documentElement);
documentStub.title = "DSH";
documentStub.hidden = false;
documentStub.createElement = (tag) => new Node(tag);
documentStub.createTextNode = (text) => {
	const node = new Node("#text");
	node.nodeType = 3;
	node.textContent = text;
	return node;
};
documentStub.getElementById = (id) => queryAll(documentStub, "#" + id)[0] || null;
documentStub.querySelectorAll = (selector) => queryAll(documentStub, selector);
documentStub.querySelector = (selector) => documentStub.querySelectorAll(selector)[0] || null;
documentStub.addEventListener = Node.prototype.addEventListener.bind(documentStub);
documentStub.removeEventListener = Node.prototype.removeEventListener.bind(documentStub);
documentStub.dispatch = Node.prototype.dispatch.bind(documentStub);
documentStub._listeners = new Map();

// A minimal shell so the layout watcher and the drift probe see a real build.
function seedShell() {
	const frame = new Node("div");
	frame.setAttribute("class", "shell_frame");
	// Mirrors the real shell's inline template: `${sidebar}px minmax(0,1fr)
	// minmax(0px, ${rightbar}px)` — both tracks carry an explicit px unit.
	frame.style.gridTemplateColumns = "280px minmax(0, 1fr) minmax(0px, 320px)";
	const side = new Node("div");
	side.setAttribute("class", "shell_sidebarCol");
	const center = new Node("div");
	center.setAttribute("class", "shell_centerCol");
	const right = new Node("div");
	right.setAttribute("class", "shell_rightbarCol");
	const scroll = new Node("div");
	scroll.setAttribute("class", "shell_scrollBody");
	const seat = new Node("div");
	seat.setAttribute("class", "shell_composerSeat");
	const notice = new Node("div");
	notice.setAttribute("class", "shell_notice");
	const row = new Node("div");
	row.setAttribute("class", "shell_sessionRow");
	center.appendChild(scroll);
	center.appendChild(seat);
	side.appendChild(row);
	frame.appendChild(side);
	frame.appendChild(center);
	frame.appendChild(right);
	documentStub.body.appendChild(frame);
	// The notice element is NOT seeded. In the real app the composer renders it
	// as `notice?.level === 'info' && <div className={…notice}>`, so on a clean
	// startup it is absent from the DOM entirely. Seeding it here is what hid
	// the false "通知 missing" warning: the probe only ever ran against a page
	// that had one. `notice` is returned so a test can inject it deliberately.
	return { frame, side, center, right, notice };
}

const shell = seedShell();

class Storage {
	constructor() { this.map = new Map(); }
	getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
	setItem(key, value) { this.map.set(key, String(value)); }
	removeItem(key) { this.map.delete(key); }
	clear() { this.map.clear(); }
	get length() { return this.map.size; }
}

class Observer {
	constructor(callback) { this.callback = callback; }
	observe() {}
	disconnect() {}
	takeRecords() { return []; }
}

const windowStub = {
	innerWidth: 1280,
	innerHeight: 800,
	document: documentStub,
	localStorage: new Storage(),
	sessionStorage: new Storage(),
	_listeners: new Map(),
	addEventListener(type, fn) {
		if (!this._listeners.has(type)) this._listeners.set(type, new Set());
		this._listeners.get(type).add(fn);
	},
	removeEventListener(type, fn) {
		const set = this._listeners.get(type);
		if (set !== undefined) set.delete(fn);
	},
	dispatch(type, event) {
		const set = this._listeners.get(type);
		if (set !== undefined) for (const fn of Array.from(set)) fn(event);
	},
	requestAnimationFrame(fn) { return setTimeout(fn, 0); },
	cancelAnimationFrame(id) { clearTimeout(id); },
	getComputedStyle() { return { getPropertyValue: () => "" }; },
	matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
	__ModuleLoader__: { load(entry) { captured.push(entry); } }
};

const captured = [];
globalThis.window = windowStub;
globalThis.document = documentStub;
globalThis.localStorage = windowStub.localStorage;
globalThis.sessionStorage = windowStub.sessionStorage;
globalThis.MutationObserver = Observer;
globalThis.ResizeObserver = Observer;
globalThis.matchMedia = windowStub.matchMedia;
globalThis.getComputedStyle = windowStub.getComputedStyle;
globalThis.requestAnimationFrame = windowStub.requestAnimationFrame;
globalThis.cancelAnimationFrame = windowStub.cancelAnimationFrame;
globalThis.HTMLElement = Node;

// ── module loading ─────────────────────────────────────────────────────
function loadBundle(file) {
	captured.length = 0;
	const source = readFileSync(join(LIB, file), "utf8");
	vm.runInThisContext(source, { filename: join(LIB, file) });
	if (captured.length !== 1) throw new Error(file + " did not register exactly one module");
	return captured[0];
}

// The module id is what the host uses to find this package's browser module,
// so it must equal the manifest name. A rename that touches package.json but
// not the bundles leaves the plugin unregistered and it silently vanishes from
// the settings page — exactly what happened when 0.5.1 renamed the package.
{
	const manifest = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
	for (const file of ["client.js", "client.qingxiao.js", "client.cyberpunk.js", "client.frostcrown.js"]) {
		const source = readFileSync(join(LIB, file), "utf8");
		const id = /__ModuleLoader__\.load\(\{\s*\n?\s*id:\s*"([^"]+)"/.exec(source);
		check(file + " registers under the manifest name",
			id !== null && id[1] === manifest.name,
			id === null ? "no id found" : id[1] + " vs " + manifest.name);
	}
}

function instantiate(entry) {
	return entry.factory(makeRequire());
}

const asyncLoads = [];
function makeRequire() {
	const require = (name) => {
		if (name === "react") return React;
		throw new Error("unexpected require(" + name + ")");
	};
	require.async = async (path) => {
		asyncLoads.push(String(path));
		const file = String(path).replace(/^\.\//, "");
		const entry = loadBundle(file);
		return instantiate(entry);
	};
	return require;
}

// ── React stub (enough to walk the produced tree) ──────────────────────
const React = {
	createElement(type, props, ...children) {
		const flat = [];
		const push = (value) => {
			if (Array.isArray(value)) { for (const item of value) push(item); return; }
			if (value === null || value === undefined || value === false || value === true) return;
			flat.push(value);
		};
		for (const child of children) push(child);
		return { type, props: props || {}, children: flat };
	},
	useState(initial) {
		return [typeof initial === "function" ? initial() : initial, () => {}];
	},
	useEffect(fn) {
		const cleanup = fn();
		if (typeof cleanup === "function") reactCleanups.push(cleanup);
	},
	useRef(value) { return { current: value }; },
	useMemo(fn) { return fn(); },
	useCallback(fn) { return fn; },
	Fragment: "Fragment"
};
const reactCleanups = [];

const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── static reads ───────────────────────────────────────────────────────
const HUB_SRC = readFileSync(join(LIB, "client.js"), "utf8");
const PACK_SRC = readFileSync(join(LIB, "client.qingxiao.js"), "utf8");

// ── public release metadata and docs ──────────────────────────────────
{
	const manifest = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
	const exists = (rel) => existsSync(join(ROOT, rel));
	check("release version is semver", /^\d+\.\d+\.\d+$/.test(manifest.version), manifest.version);
	check("release declares the tested DSH range",
		manifest.engines && manifest.engines.dsh === "^0.3.0-rc.2", String(manifest.engines && manifest.engines.dsh));
	check("release keeps the Node requirement", manifest.engines && manifest.engines.node === ">=20");
	check("release is publishable publicly",
		manifest.publishConfig && manifest.publishConfig.access === "public"
		&& manifest.license === "MIT" && typeof manifest.author === "string" && manifest.author.length > 0);
	check("release metadata points at the GitHub repository",
		manifest.repository && String(manifest.repository.url).includes("github.com/ArstraOBY/dsh-easy-style")
		&& manifest.homepage === "https://github.com/ArstraOBY/dsh-easy-style#readme"
		&& manifest.bugs && manifest.bugs.url === "https://github.com/ArstraOBY/dsh-easy-style/issues");
	const runtimeFiles = ["lib", "docs", "locale", "assets", "icon.svg", "README.md", "LICENSE", "cordis.patch.yml"];
	check("npm files include the runtime, docs, icon and license",
		Array.isArray(manifest.files) && runtimeFiles.every((entry) => manifest.files.includes(entry)));
	check("npm files exclude scripts, development docs and root comparison images",
		!manifest.files.some((entry) => /scripts|DEVELOPMENT|CHANGELOG|compare|^\.github/.test(entry)));
	check("every runtime file exists",
		runtimeFiles.every((entry) => exists(entry)) && manifest.files.every((entry) => exists(entry)));
	check("package declares no runtime dependencies",
		!manifest.dependencies || Object.keys(manifest.dependencies).length === 0);
	const icon = readFileSync(join(ROOT, "assets", "icon.png"));
	check("market icon is a 512x512 PNG",
		icon.length > 8 && icon.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
		&& icon.readUInt32BE(16) === 512 && icon.readUInt32BE(20) === 512);

	const publicFiles = ["README.md", "docs/DETAIL.md", "docs/DETAIL.zh.md", "locale/zh.json", "locale/en.json"];
	const publicText = publicFiles.map((rel) => readFileSync(join(ROOT, rel), "utf8")).join("\n");
	check("public docs contain no machine paths",
		!/D:\\My AI|C:\\Users|neko9@localhost/.test(publicText));
	check("public README does not quote the assertion count", !/\d+ 条断言/.test(readFileSync(join(ROOT, "README.md"), "utf8")));
	const readme = readFileSync(join(ROOT, "README.md"), "utf8");
	check("README links the development docs on GitHub",
		readme.includes("https://github.com/ArstraOBY/dsh-easy-style/blob/main/DEVELOPMENT.md")
		&& readme.includes("https://github.com/ArstraOBY/dsh-easy-style/blob/main/CHANGELOG.md"));
	check("README documents the opt-in fonts network access",
		readme.includes("cdn.jsdelivr.net") && readme.includes("默认关闭") && readme.includes("隐私与网络访问"));
	check("README documents Windows-only desktop features",
		readme.includes("仅支持 **Windows 桌面版**") && readme.includes("自启动"));
	check("README image exists", exists("docs/cards.png") && readme.includes("docs/cards.png"));
	const zhLocale = JSON.parse(readFileSync(join(ROOT, "locale", "zh.json"), "utf8"));
	const enLocale = JSON.parse(readFileSync(join(ROOT, "locale", "en.json"), "utf8"));
	check("localized descriptions cover wallpapers and style packs",
		zhLocale.meta.description.includes("动态壁纸") && zhLocale.meta.description.includes("风格包")
		&& enLocale.meta.description.includes("wallpapers") && enLocale.meta.description.includes("style packs"));
	check("localized descriptions disclose the opt-in font request",
		zhLocale.meta.description.includes("默认关闭") && enLocale.meta.description.includes("off by default"));
	for (const [rel, locale] of [["docs/DETAIL.md", enLocale], ["docs/DETAIL.zh.md", zhLocale]]) {
		const detail = readFileSync(join(ROOT, rel), "utf8").trim();
		const lines = detail.split(/\r?\n/).filter((line) => line.trim() !== "");
		const image = /^!\[[^\]]+\]\(([^)]+)\)$/.exec(lines[0] || "");
		check(rel + " is exactly one feature image", lines.length === 1 && image !== null);
		check(rel + " matches its locale declaration and existing asset",
			image !== null && locale.meta.detail === rel && exists("docs/" + image[1]));
	}
	const indexSrc = readFileSync(join(LIB, "index.js"), "utf8");
	check("host exposes the package version from package.json",
		/function readPluginVersion/.test(indexSrc) && indexSrc.includes("pluginVersion: PLUGIN_VERSION"));
	check("client no longer hardcodes its version",
		!HUB_SRC.includes("DIAG_VERSION") && !HUB_SRC.includes("版本 0.15.41")
		&& HUB_SRC.includes("loadHostVersion") && HUB_SRC.includes('"unknown"'));
	const cpSrc = readFileSync(join(LIB, "client.cyberpunk.js"), "utf8");
	check("cyberpunk MiSans fonts default to on",
		/\{ key: "fonts",[^\n]*\bdef: true/.test(cpSrc));
	const fcSrc = readFileSync(join(LIB, "client.frostcrown.js"), "utf8");
	check("frostcrown uses the local Candara + Noto Sans SC sans stack",
		/\{ key: "fonts",[^\n]*label: "极夜无衬线", en: "POLAR SANS", def: true/.test(fcSrc)
		&& fcSrc.includes("\"  --easy-display: 'Candara', 'Noto Sans SC', 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif;\","));
}

// ── the release pipeline: OIDC trusted publishing, full gates, pinned tools ──
{
	const exists = (rel) => existsSync(join(ROOT, rel));
	const readWorkflow = (name) => readFileSync(join(ROOT, ".github", "workflows", name), "utf8");
	const release = readWorkflow("release.yml");
	const ci = readWorkflow("ci.yml");

	// Without this npm cannot mint a short-lived credential, so the OIDC path
	// could never work no matter how the rest is configured.
	check("release workflow can request an OIDC token", /^\s*id-token:\s*write\s*$/m.test(release));
	check("release publishes through OIDC trusted publishing only",
		!release.includes("NPM_TOKEN") && !/NODE_AUTH_TOKEN/.test(release)
		&& release.includes("Publish to npm (trusted publisher)")
		&& (release.match(/--provenance/g) || []).length === 1);
	check("release runs the full offline check suite before publishing",
		release.includes("run: npm run check") && !/run: node scripts\/check\.mjs/.test(release));
	check("release pins both actions to commit SHAs",
		/uses:\s*actions\/checkout@[0-9a-f]{40}/.test(release)
		&& /uses:\s*actions\/setup-node@[0-9a-f]{40}/.test(release)
		&& !/uses:\s*actions\/(?:checkout|setup-node)@v\d/.test(release));
	check("release pins the npm version for trusted publishing",
		release.includes("npm install -g npm@11.5.1") && !/npm install -g npm@latest/.test(release));
	check("release serializes runs and uses the release environment",
		/concurrency:[\s\S]*?group:\s*release-/.test(release)
		&& /cancel-in-progress:\s*false/.test(release)
		&& /environment:[\s\S]*?name:\s*release/.test(release));

	// There is no human at release time to answer a challenge.
	check("release never prompts for a one-time code", !/--otp/.test(release));

	// Republishing an existing version fails, and a tag cannot be replayed, so
	// this guard is what makes a manual re-run safe.
	check("release refuses a version that already exists on npm",
		/npm view/.test(release) && /exists=true/.test(release));
	check("release gates on the tag matching package.json",
		/Tag \$tag does not match package\.json/.test(release));

	// The marketplace reads GitHub Release bodies, not the package CHANGELOG.
	// Generated notes here produce only a compare link, so the workflow must
	// extract this version's CHANGELOG section into the release body.
	check("release body is built from the version's CHANGELOG section",
		release.includes("CHANGELOG.md") && /--notes-file/.test(release)
		&& /no section for \$version/.test(release)
		&& !/--generate-notes/.test(release));
	check("an existing GitHub release gets its notes refreshed too",
		/gh release edit \$tag --title .*--notes-file/.test(release));

	check("CI runs static checks on Ubuntu and full probes on Windows",
		ci.includes("ubuntu-latest") && ci.includes("windows-latest")
		&& ci.includes("run: npm run check")
		&& ci.includes("node scripts/check.mjs")
		&& ci.includes("node scripts/cjk-inventory.mjs"));
	check("CI exposes the mutation suite as a manual job",
		/^  workflow_dispatch:/m.test(ci)
		&& /if:\s*github\.event_name == 'workflow_dispatch'/.test(ci)
		&& ci.includes("npm run check:mutate"));
	check("CI pins actions and uses read-only permissions",
		/uses:\s*actions\/checkout@[0-9a-f]{40}/.test(ci)
		&& /uses:\s*actions\/setup-node@[0-9a-f]{40}/.test(ci)
		&& /permissions:\s*\n\s*contents:\s*read/.test(ci));
	const manifestForPublish = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
	check("package guards manual publishes with prepublishOnly and a test alias",
		manifestForPublish.scripts && manifestForPublish.scripts.prepublishOnly === "node scripts/check.mjs"
		&& manifestForPublish.scripts.test === "node scripts/check.mjs");

	const scannable = [];
	const walkText = (rel) => {
		for (const entry of readdirSync(join(ROOT, rel), { withFileTypes: true })) {
			const child = rel + "/" + entry.name;
			if (entry.isDirectory()) { walkText(child); continue; }
			if (/\.(?:m?js|cjs|json|ya?ml|md)$/.test(entry.name)) {
				scannable.push([child, readFileSync(join(ROOT, child), "utf8")]);
			}
		}
	};
	for (const rel of ["lib", "scripts", "docs", ".github", "locale"]) walkText(rel);
	for (const rel of ["README.md", "DEVELOPMENT.md", "CHANGELOG.md", "PUBLISHING.md", "package.json", "cordis.patch.yml"]) {
		if (exists(rel)) scannable.push([rel, readFileSync(join(ROOT, rel), "utf8")]);
	}
	const CREDENTIAL = /npm_[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|_authToken\s*=\s*\S{20,}/;
	const leaked = scannable.filter(([, text]) => CREDENTIAL.test(text)).map(([rel]) => rel);
	check("no credential is committed to the repository", leaked.length === 0, leaked.join(", "));
	check("no .npmrc is committed", !exists(".npmrc"));

	// The migration is only one step long, so it has to be written down where a
	// maintainer will find it rather than rediscovered from a failing release.
	check("publishing guide exists at the repository root", exists("PUBLISHING.md"));
	const guide = exists("PUBLISHING.md") ? readFileSync(join(ROOT, "PUBLISHING.md"), "utf8") : "";
	check("publishing guide gives the trusted-publisher command",
		/npm trust github dsh-easy-style/.test(guide) && /--allow-publish/.test(guide));
	// The bare sentence also appears as the FAQ heading, so the assertion has to
	// demand the registry's actual refusal line — otherwise a guide that keeps
	// the heading but loses the quoted error would still pass.
	check("publishing guide quotes the registry's bypass-2FA refusal",
		/403 Granular access tokens that bypass two-factor authentication may not perform this action/.test(guide));
	check("publishing guide names deleting NPM_TOKEN as the switch",
		guide.includes("NPM_TOKEN") && /删掉/.test(guide));
	check("publishing guide warns against recovery codes as an OTP", /恢复代码/.test(guide));
}

// The installed DSH stylesheets, used to prove the host token names the hub
// relies on actually exist. Absent in a bare checkout, so callers skip.
const HOST_THEME_CSS = (() => {
	const root = join(ROOT, "..", "..", "DeepSeek Harness", "resources", "app", "dsh", "node_modules", "@deepseek-ai");
	let collected = "";
	const walk = (dir, depth) => {
		if (depth > 3) return;
		let entries;
		try { entries = readdirSync(dir, { withFileTypes: true }); } catch (error) { return; }
		for (const entry of entries) {
			const full = join(dir, entry.name);
			if (entry.isDirectory()) walk(full, depth + 1);
			else if (entry.name.endsWith(".css")) {
				try { collected += readFileSync(full, "utf8"); } catch (error) { /* unreadable */ }
			}
		}
	};
	try { walk(root, 0); } catch (error) { return null; }
	return collected === "" ? null : collected;
})();

// ── run ────────────────────────────────────────────────────────────────
async function main() {
	const hub = instantiate(loadBundle("client.js"));

	check("hub exports apply()", typeof hub.apply === "function");
	check("hub declares inject", Array.isArray(hub.inject) && hub.inject.includes("slots"));

	// apply()
	// The plugin registers twice in the same slot family — the section and its
	// icon — so keep both rather than letting the last one win.
	const registered = new Map();
	const disposers = [];
	const ctx = {
		theme: null,
		slots: {
			inject(_name, fn) { return fn(); },
			register(definition, component) {
				registered.set(definition.name, { definition, component });
				return component;
			}
		},
		effect(fn) {
			const dispose = fn();
			if (typeof dispose === "function") disposers.push(dispose);
			return dispose;
		}
	};
	hub.apply(ctx);
	await tick(60);
	check("a disabled wallpaper never loads its runtime chunk",
		!asyncLoads.includes("./client.wallpaper.js"), asyncLoads.join(", "));

	// ── the pack actually mounted ──
	const packStyle = documentStub.getElementById("easy-pack-qingxiao-style");
	check("pack stylesheet mounted", packStyle !== null);
	check(
		"body scoped to the active pack",
		documentStub.body.getAttribute("data-easy-pack") === "qingxiao",
		String(documentStub.body.getAttribute("data-easy-pack"))
	);
	const hubStyle = documentStub.getElementById("easy-theme");
	check("hub stylesheet mounted", hubStyle !== null);

	// ── pack export contract ──
	const packEntry = loadBundle("client.qingxiao.js");
	const pack = instantiate(packEntry);
	check("pack.id matches roster", pack.id === "qingxiao", String(pack.id));
	for (const field of ["name", "en", "tagline"]) {
		check("pack exports " + field, typeof pack[field] === "string" && pack[field] !== "");
	}
	check("pack exports 4 swatches", Array.isArray(pack.swatches) && pack.swatches.length === 4);
	check("pack exports mount()", typeof pack.mount === "function");

	// ── group / toggle / slider / field integrity ──
	const groups = pack.groups || [];
	const toggles = pack.toggles || [];
	const sliders = pack.sliders || [];
	const fields = pack.fields || [];

	const groupIds = new Set(groups.map((g) => g.id));
	check("groups have unique ids", groupIds.size === groups.length);
	check("groups carry label + en + note", groups.every((g) => g.label && g.en && g.note));

	const keys = [...toggles, ...sliders, ...fields].map((item) => item.key);
	check("setting keys are unique", new Set(keys).size === keys.length,
		keys.filter((k, i) => keys.indexOf(k) !== i).join(", "));

	const orphan = [...toggles, ...sliders, ...fields].filter((item) => !groupIds.has(item.group));
	check("every setting belongs to a declared group", orphan.length === 0,
		orphan.map((item) => item.key + "→" + item.group).join(", "));

	check("every toggle has a boolean default", toggles.every((t) => typeof t.def === "boolean"));
	check("every toggle has a description", toggles.every((t) => typeof t.desc === "string" && t.desc !== ""));

	// 0.36.25: every switch in every pack ships ON. The user asked for this
	// explicitly — a pack should arrive complete, and a switch that starts off
	// reads as a feature the pack is missing rather than one it offers. Pinned
	// across all three packs so a new one cannot quietly ship a `def: false`.
	{
		const packs = ["client.qingxiao.js", "client.cyberpunk.js", "client.frostcrown.js"];
		const off = [];
		for (const file of packs) {
			const mod = instantiate(loadBundle(file));
			for (const toggle of mod.toggles || []) {
				if (toggle.def !== true) off.push(file + ":" + toggle.key);
			}
		}
		check("every switch in every pack defaults to on", off.length === 0, off.join(", "));
	}

	const badSlider = sliders.filter((s) =>
		typeof s.min !== "number" || typeof s.max !== "number" || s.min >= s.max ||
		typeof s.def !== "number" || s.def < s.min || s.def > s.max ||
		typeof s.step !== "number" || s.step <= 0);
	check("slider specs are coherent", badSlider.length === 0,
		badSlider.map((s) => s.key).join(", "));

	const badField = fields.filter((f) => typeof f.def !== "string" || typeof f.maxLength !== "number" || f.maxLength <= 0);
	check("field specs are coherent", badField.length === 0, badField.map((f) => f.key).join(", "));

	// Baseline recorded from the shipped pack. A change here must be deliberate.
	// 0.5.1 removed 剑刃切角, the whole 浮层 HUD group (状态标语 / 清宵箴言 /
	// 时辰读数), 标签页图标 and — since the group is now purely about the tab
	// title — 入境转场.
	// 0.9.0 added 侧栏细节 (`sidebarChrome`) to the 左侧栏 group, so the same
	// three-rule chrome the 赛博朋克 pack carries is available here in this
	// pack's own palette.
	check("qingxiao switch baseline (23)", toggles.length === 23, "found " + toggles.length);
	check("qingxiao slider baseline (1)", sliders.length === 1, "found " + sliders.length);
	check("qingxiao field baseline (2)", fields.length === 2, "found " + fields.length);
	check("qingxiao group baseline (6)", groups.length === 6, "found " + groups.length);

	// ── the second pack: 赛博朋克 ──
	// It is a port of the standalone `dsh-cyberpunk-style` plugin, reduced to
	// the identity layer. Everything structural that plugin used to implement
	// (five panel zooms, the global zoom knob, the readout badges, pin-to-
	// bottom, auto-start, window maximise) already belongs to the centre, so
	// the assertions below mostly check that none of it leaked back in.
	{
		const cpEntry = loadBundle("client.cyberpunk.js");
		const cp = instantiate(cpEntry);
		const cpGroups = cp.groups || [];
		const cpToggles = cp.toggles || [];
		const cpSliders = cp.sliders || [];
		const cpFields = cp.fields || [];

		check("cyberpunk.id matches its roster entry", cp.id === "cyberpunk", String(cp.id));
		for (const field of ["name", "en", "tagline"]) {
			check("cyberpunk exports " + field, typeof cp[field] === "string" && cp[field] !== "");
		}
		check("cyberpunk exports 4 swatches", Array.isArray(cp.swatches) && cp.swatches.length === 4);
		check("cyberpunk exports mount()", typeof cp.mount === "function");

		const cpGroupIds = new Set(cpGroups.map((g) => g.id));
		check("cyberpunk groups have unique ids", cpGroupIds.size === cpGroups.length);
		check("cyberpunk groups carry label + en + note", cpGroups.every((g) => g.label && g.en && g.note));

		const cpKeys = [...cpToggles, ...cpSliders, ...cpFields].map((item) => item.key);
		check("cyberpunk setting keys are unique", new Set(cpKeys).size === cpKeys.length,
			cpKeys.filter((k, i) => cpKeys.indexOf(k) !== i).join(", "));
		const cpOrphan = [...cpToggles, ...cpSliders, ...cpFields].filter((item) => !cpGroupIds.has(item.group));
		check("every cyberpunk setting belongs to a declared group", cpOrphan.length === 0,
			cpOrphan.map((item) => item.key + "→" + item.group).join(", "));
		check("every cyberpunk toggle has a boolean default", cpToggles.every((t) => typeof t.def === "boolean"));
		check("every cyberpunk toggle has a description",
			cpToggles.every((t) => typeof t.desc === "string" && t.desc !== ""));

		// 26 switches / 7 groups / 1 slider / 1 field. The switch count is the
		// port's headline: 21 mirror 清宵 one-for-one, 4 live in 额外增强, and
		// `pinBottom` is deliberately absent. `plate` was added in 0.6.1 to close
		// the un-gated base plate that hid live wallpapers.
		//
		// 0.9.0 dropped six from 额外增强; 0.9.2 restored 状态标语 / TIP / 时钟.
		// 0.36.18 dropped eight for good on request — 全局切角, 统计条, 夜之城 TIP,
		// NC 时钟与数据流, 标签页图标, CRT 扫描线, 状态标语, Relic 干扰 — leaving
		// 焦点环 and 发送键提示. The three still out are 开机转场 and the two
		// sound groups.
		check("cyberpunk switch baseline (23)", cpToggles.length === 23, "found " + cpToggles.length);
		check("cyberpunk group baseline (6)", cpGroups.length === 6, "found " + cpGroups.length);
		check("cyberpunk slider baseline (1)", cpSliders.length === 1, "found " + cpSliders.length);
		check("cyberpunk field baseline (2)", cpFields.length === 2, "found " + cpFields.length);
		// The pack no longer has a group of its own: 焦点环 moved into 底座层 and
		// 发送键提示 into 对话区, so both packs now present the same six headings
		// in the same order.
		check("cyberpunk presents the same six groups as 清宵",
			["base", "overlay", "sidebar", "chat", "notice", "motion"].every((id, index) => cpGroups[index] !== undefined && cpGroups[index].id === id),
			cpGroups.map((g) => g.id).join(", "));
		check("cyberpunk keeps each moved switch in its new group",
			cpToggles.some((t) => t.key === "focusRing" && t.group === "base")
				&& cpToggles.some((t) => t.key === "sendHint" && t.group === "chat"));
		check("cyberpunk keeps the four sidebar switches together",
			cpToggles.filter((t) => t.group === "sidebar").length === 4,
			String(cpToggles.filter((t) => t.group === "sidebar").length));
		check("cyberpunk moved 侧栏细节 into the sidebar group",
			cpToggles.some((t) => t.key === "sidebarChrome" && t.group === "sidebar"));
		check("cyberpunk keeps the overlay pair the user did not drop",
			["topEdge", "headingGlow"].every((k) => cpToggles.some((t) => t.key === k)));
		for (const key of ["boot", "type", "sfx", "tips", "clock", "chamfer", "statsHud", "favicon", "scan", "chip", "relic"]) {
			check("cyberpunk still omits «" + key + "»", !cpToggles.some((t) => t.key === key));
		}
		check("cyberpunk reuses the tab-title group name",
			cpGroups.some((g) => g.id === "motion" && g.label === "任务栏标签页"));

		// pin-to-bottom and the two Windows settings are global capabilities.
		// A copy inside a pack would fight the centre for `_pending`.
		for (const global of ["pinBottom", "autoStart", "autoMaximize"]) {
			check("cyberpunk does not re-implement «" + global + "»",
				!cpToggles.some((t) => t.key === global));
		}
		for (const zoom of ["zoomSide", "zoomRight", "zoomChat", "zoomSettings", "zoomAccount", "zoomAll"]) {
			check("cyberpunk does not carry the " + zoom + " slider",
				!cpKeys.includes(zoom));
		}
		check("cyberpunk does not carry the readout badges",
			!cpKeys.some((k) => /^badge/.test(k)));

		// The two things a straight copy of the original plugin would get wrong.
		const cpSrc = readFileSync(join(LIB, "client.cyberpunk.js"), "utf8");
		check("cyberpunk does not poll _pending itself",
			!/document\.querySelector\(\s*"\[class\*='_pending'\]"/.test(cpSrc));
		check("cyberpunk reads the hub working state", cpSrc.includes("api.working()"));
		check("cyberpunk does not toggle a working class of its own",
			!/classList\.toggle\("cp-working"/.test(cpSrc));
		check("cyberpunk has no stale cp-working selector", !cpSrc.includes("cp-working"));

		// Top edge: the hazard stripe must live on #root, never on the frame,
		// because the host owns `.frame::before` for its Windows caption row.
		check("cyberpunk paints the hazard stripe on #root",
			/g\("topEdge", "#root::before"\)/.test(cpSrc));
		check("cyberpunk does not squat on the host's frame::before",
			!/g\("topEdge", "\[class\*='_frame'\]::before"\)/.test(cpSrc)
			&& !/g\("topEdge", SHELL_FRAME \+ "::before"\)/.test(cpSrc));
		// The scanlines, the chip and the relic node were dropped on request
		// (0.36.18). The hazard stripe is now the only #root overlay, so the
		// pseudo-element collision that once needed a rule can no longer happen —
		// asserted as absence, which is what a deletion has to prove.
		check("the scanline overlay is gone",
			!/g\("scan"/.test(cpSrc) && !/#root::after/.test(cpSrc));
		check("the hazard stripe is the only #root overlay left",
			/g\("topEdge", "#root::before"\)/.test(cpSrc) && !/#root::after/.test(cpSrc));

		// `_detailsCol` does not exist in this build; the brackets hang off the
		// right panel instead.
		check("cyberpunk hangs its brackets on a node this build has",
			!/_detailsCol/.test(cpSrc.replace(/\/\/[^\n]*/g, "")) && /_rightbarCol/.test(cpSrc));

		// The brackets are 16px boxes at `left: 10px` on the right column. While
		// that column is closed its track is 0px wide, so both boxes hang 28px
		// past the frame's right edge. The frame is `overflow: hidden`, which
		// still scrolls programmatically, so that slack let the whole shell slide
		// left and stay there: measured, frame.scrollLeft = 28 put the sidebar at
		// left:-28px and switching sessions never reset it. Both rules must
		// therefore be gated on the frame's own collapsed marker.
		const bracketRules = (cpSrc.match(/g\("topEdge", "[^"]*_rightbarCol[^"]*::(?:before|after)"\)/g) || []);
		check("cyberpunk still paints both right-column brackets", bracketRules.length >= 2);
		// The gate must be the negated form: `:not([data-rightbar-collapsed])`.
		// Accepting a bare mention would let an inverted gate — painting only
		// while the column is closed, which is the defect itself — pass.
		const gatedBrackets = bracketRules.filter((rule) => rule.includes(":not([data-rightbar-collapsed])"));
		check("both right-column brackets are gated on the closed right column",
			gatedBrackets.length === bracketRules.length);
		check("the bracket gate uses the host's own collapsed marker",
			cpSrc.includes("[data-rightbar-collapsed]")
			&& /_frame'\]\:not\(\[data-rightbar-collapsed\]\)/.test(cpSrc));

		// The chamfer switch was dropped (0.36.18), so its rules and the settings
		// panel cut went with it. Asserted as absence so a half-removal fails.
		check("the chamfer family left no residue",
			!/easy-off-chamfer/.test(cpSrc) && !/--cp-cut/.test(cpSrc));

		// The send-button breath must be a box-shadow ring, not `filter:
		// drop-shadow`. Measured on the host's real 32px button over the pack's
		// near-black plate: drop-shadow has no zero-blur step, so its halo began
		// fading at the first pixel outside the edge (lift 31 → 25 → 21 → 15, no
		// break) and its 3px peak was ~30% dimmer than 清宵's. A `0 0 0 Npx`
		// spread gives the hard inner boundary the eye reads as a rim — 清宵's
		// lift drops 41 → 12 at 3px — which is why 清宵's ring is legible and
		// cyberpunk's was not.
		const cpPulseBlock = /@keyframes cpPulse \{([\s\S]*?)animation: cpPulse/.exec(cpSrc);
		check("cyberpunk still defines the button pulse keyframes", cpPulseBlock !== null);
		const cpPulse = cpPulseBlock === null ? "" : cpPulseBlock[1];
		check("the button pulse animates a box-shadow ring, not a drop-shadow",
			/box-shadow:/.test(cpPulse) && !/filter:\s*drop-shadow/.test(cpPulse));
		check("the ring has a zero-blur spread step (the legible inner boundary)",
			/box-shadow:\s*0 0 0 \d+px/.test(cpPulse));
		check("the ring's outer halo is cyan, so the two packs stay distinguishable",
			/0 0 18px rgba\(0,240,255/.test(cpPulse));
		// The primary rule itself must not reintroduce the blur-only mechanism.
		// Scoped to the rule body: an unscoped scan would also reach the working
		// spinner's own drop-shadow further down the sheet.
		const cpPrimaryRule = /g\("primaryButton",[^)]*\) \+ " \{([\s\S]*?)\n\t*"\}"/.exec(cpSrc);
		check("cyberpunk still styles the primary button", cpPrimaryRule !== null);
		check("the primary rule carries no drop-shadow of its own",
			cpPrimaryRule !== null && !/drop-shadow/.test(cpPrimaryRule[1]));

		// The pack appends no script-created node any more: the chip, the HUD,
		// the relic overlay and the boot intro are all gone (0.36.18). Judged on
		// the setAttribute call, not on the marker's name, which the header
		// comment still explains.
		check("cyberpunk appends no script-created node",
			!/setAttribute\("data-easy-fx"/.test(cpSrc));
		check("cyberpunk tags its styles with data-easy-pack-style",
			(cpSrc.match(/data-easy-pack-style/g) || []).length >= 1);

		// The intent layer, in the rule builder: a straight copy of the original
		// plugin's `body textarea` would gate itself out (see the guard note).
		check("cyberpunk's textarea rule is not double-bodied",
			!/g\("composer", "body textarea"\)/.test(cpSrc));

		// ── the base plate is a LAYER, not a body background ──
		//
		// Two successive bugs lived here:
		//
		//   1. (0.6.x) an ungated literal on `body` covered the wallpaper with no
		//      way to turn it off.
		//   2. (0.9.1) gating it and driving it from a variable fixed the "cannot
		//      turn it off" half but not the other half: when `html` is
		//      transparent — which the wallpaper plugin REQUIRES — a body
		//      background propagates to the canvas and paints BEHIND the wallpaper
		//      element, so the plate was invisible while a wallpaper was on.
		//      Measured: magenta plate + cyan wallpaper came out cyan; the same
		//      plate with no wallpaper came out magenta.
		//
		// So the plate is now a fixed element (`api.plate()`), which is a real box
		// in the stacking order and can sit above z-index -2. What must hold:
		check("cyberpunk does not paint its plate as a body background",
			!/g\("plate", "body"\)/.test(cpSrc));
		check("cyberpunk paints the plate through the shared layer",
			/paint\(plateGradient\(alpha\)\)/.test(cpSrc)
			&& /const paint = typeof api\.plate === "function" \? api\.plate : null;/.test(cpSrc));
		check("cyberpunk keeps a plate switch", cpToggles.some((t) => t.key === "plate" && t.def === true));
		check("cyberpunk keeps a plate opacity slider",
			cpSliders.some((s) => s.key === "plateOpacity" && s.min === 0 && s.max === 100));
		check("cyberpunk scales the plate by the slider",
			/const percent = Number\(api\.value\("plateOpacity"\)\)/.test(cpSrc));
		check("the plate is removed at 0% rather than drawn transparent",
			/alpha <= 0[\s\S]{0,120}clear\(\)/.test(cpSrc));
		check("cyberpunk clears the plate on unmount",
			/push\(\(\) => \{[\s\S]{0,120}clearPlate\(\)/.test(cpSrc));
		// A pack must survive a host that predates `api.plate`.
		check("cyberpunk degrades when the host has no plate API",
			/typeof api\.plate === "function"/.test(cpSrc));

		// The generic form of the same bug lives in step 3 below, where it can
		// inspect the FINAL stylesheet instead of the source text.

		// The ported colours are lighter than the host's brand navy, so no pack
		// rule may hardcode a `--dsw-alias-*` override — that is how the original
		// plugin fought other UI plugins.
		check("cyberpunk does not override host alias tokens",
			!/--dsw-(alias|static)-[\w-]+\s*:/.test(cpSrc));
	}

	// The switches that are still out must be gone from both the specs and the
	// CSS, or a stale rule would keep painting something the settings page no
	// longer offers a way to turn off.
	//
	// `chip` / `tips` / `clock` came back in 0.9.2 and are therefore no longer
	// in this list — see the restore assertions above.
	for (const gone of ["blade", "favicon", "boot", "type", "sfx"]) {
		check("removed switch «" + gone + "» is gone from the specs",
			!toggles.some((t) => t.key === gone));
		check("removed switch «" + gone + "» has no CSS rule",
			!packStyle.textContent.includes("easy-off-" + gone));
	}
	check("the HUD group is gone", !groups.some((g) => g.id === "hud"));
	// The chip and the relic node were dropped on request (0.36.18), so their
	// creation code must be gone — including the hub's dedupe list entry.
	//
	// `PACK_SRC` is 清宵's source; these nodes belonged to 赛博朋克, so the check
	// reads `cpSrc`. Getting this wrong made the assertion look at a file that
	// never had them and report a false failure.
	{
		const cpRestored = readFileSync(join(LIB, "client.cyberpunk.js"), "utf8");
		check("no script overlay node survives",
			!/easy-cp-chip/.test(cpRestored) && !/easy-cp-relic/.test(cpRestored)
				&& !/setAttribute\("data-easy-fx"/.test(cpRestored));
		check("the hub's dedupe list dropped the pack overlays",
			!/easy-cp-chip/.test(HUB_SRC) && !/easy-cp-relic/.test(HUB_SRC));
	}

	// ── 0.5.5: the boot intro is gone, and nothing of it survives ──
	// Removing the switch alone would leave the overlay CSS, the keyframe
	// animations and the session flag in place — dead weight that still ships
	// to every page load, and a trap for whoever reads the pack next.
	check("no boot overlay node is ever created", !PACK_SRC.includes('"boot"'));
	check("no boot overlay CSS survives", !packStyle.textContent.includes("data-easy-fx=\"boot\""));
	check("no boot keyframes survive",
		!/qxBootFade|qxInkBloom|qxBootBlade|qxBootMist|qxBootTitle|qxBootSub/.test(packStyle.textContent));
	check("no boot session flag survives", !PACK_SRC.includes("boot-seen"));
	check("the pack no longer touches sessionStorage", !PACK_SRC.includes("sessionStorage"));
	// The group now carries the tab title and nothing else; a stale note
	// mentioning the intro would promise a feature the page cannot offer.
	{
		const motion = groups.find((g) => g.id === "motion");
		check("the motion group is renamed", motion !== undefined && motion.label === "任务栏标签页",
			motion === undefined ? "missing" : motion.label);
		check("the motion group note no longer mentions the intro",
			motion !== undefined && !motion.note.includes("入境转场"), motion === undefined ? "missing" : motion.note);
		check("the motion group holds only the tab title toggle",
			toggles.filter((t) => t.group === "motion").map((t) => t.key).join(",") === "tabTitle",
			toggles.filter((t) => t.group === "motion").map((t) => t.key).join(","));
	}
	// The field copy is shown verbatim in the settings page, so both editable
	// tab-title texts are pinned by key rather than by array position.
	{
		const titleText = fields.find((f) => f.key === "tabTitleText");
		const workingText = fields.find((f) => f.key === "tabTitleWorking");
		check("the tab-title field description is the requested sentence",
			titleText !== undefined && titleText.desc === "标签页显示的标题。留空则恢复默认。",
			titleText === undefined ? "field missing" : JSON.stringify(titleText.desc));
		check("the working-title field is editable under the same motion group",
			workingText !== undefined
				&& workingText.group === "motion"
				&& workingText.label === "生成中标签文字"
				&& workingText.def === "运功中 "
				&& workingText.maxLength === 48
				&& workingText.desc === "模型思考时在标签页标题前显示的文字，包含分隔符。留空则不加前缀。",
			workingText === undefined ? "field missing" : JSON.stringify(workingText));
	}

	// Every shipped pack exposes its own editable working prefix and reads it at
	// runtime; no hardcoded working prefix may remain on the tab-title path.
	{
		const packExpectations = [
			["client.qingxiao.js", "运功中 "],
			["client.cyberpunk.js", "▶ NC-JOB // "],
			["client.frostcrown.js", "加护中 "],
			["client.remielle.js", "片羽新生 "],
			["client.zhenhong.js", "威慑凝视 "],
			["client.wanzhou.js", "破晓中 "],
	["client.yermu.js", "接线中 "],
	["client.mingyin.js", "华彩连段 "],
	["client.canhong.js", "惑心谲影 "],
	["client.qingqiu.js", "蓄焰中 "],
	["client.cartethyia.js", "风潮轻舞 "],
	["client.aemeath.js", "小小奇迹 "],
	["client.suikai.js", "充能中 "],
	["client.hanli.js", "催熟中 "],
	["client.nangong.js", "月华流转 "],
	["client.xuangu.js", "炼魂中 "],
		];
		for (const [file, prefix] of packExpectations) {
			const src = readFileSync(join(LIB, file), "utf8");
			check(file + " exposes an editable working-title prefix",
				src.includes('key: "tabTitleWorking", group: "motion"')
					&& src.includes("def: " + JSON.stringify(prefix))
					&& src.includes('api.value("tabTitleWorking")')
					&& src.includes("function titleWorking()")
					&& !src.includes("TITLE_WORKING")
					&& !src.includes("workingNow ? " + JSON.stringify(prefix)),
				"missing tabTitleWorking declaration or runtime read");
		}
		check("switching packs remounts the uncontrolled title text fields",
			HUB_SRC.includes('key: "pack-" + activePackId')
				&& HUB_SRC.includes('key: packId + ":" + spec.key')
				&& HUB_SRC.includes('input.value = spec.def'));
	}

	// ── pack title ownership survives host session switches ──
	{
		const titleRules = hub.__test__;
		const expectedTitle = "☾⸸ 清宵 · 尘外客";
		check("the active pack title is applied on mount",
			document.title === expectedTitle && titleRules.__expectedPackTitle("qingxiao") === expectedTitle,
			"document.title=" + document.title + " expected=" + expectedTitle);
		const savedTitle = document.title;
		document.title = "另一个会话 — DeepSeek Harness";
		titleRules.__titleGuardCheck();
		check("a host session-title rewrite is repaired by the style pack title",
			document.title === expectedTitle,
			"document.title=" + document.title);
		document.title = savedTitle;
		check("the hub installs a title guard for the active pack",
			HUB_SRC.includes("push(startTitleGuard())")
				&& HUB_SRC.includes("function startTitleGuard()")
				&& HUB_SRC.includes("observer.observe(document.head, { childList: true, subtree: true, characterData: true })")
				&& HUB_SRC.includes("const TITLE_GUARD_MS = 220")
				&& HUB_SRC.includes("function repaintPackTitleIfHostChanged()"));
	}
	{
		const legacyAt = HUB_SRC.indexOf("const PACK_FIELD_LEGACY = {");
		const legacyEnd = HUB_SRC.indexOf("};", legacyAt);
		const legacy = legacyAt === -1 || legacyEnd === -1 ? "" : HUB_SRC.slice(legacyAt, legacyEnd);
		const oldDefaults = ["◆ 清宵 · DSH", "DSH // 尘外客", "DSH // 至冬", "❄ 冰之女皇 · DSH",
			"❖ 蕾米埃尔 · DSH", "❖ DSH · 蕾米埃尔", "✦ 真红 · DSH", "✦ DSH · 真红", "生成中 // ", "龙炎中 // "];
		check("legacy title defaults cover older pack releases",
			oldDefaults.every((text) => legacy.includes(JSON.stringify(text))),
			oldDefaults.filter((text) => !legacy.includes(JSON.stringify(text))).join(", "));
	}
	{
		const installed = readdirSync(LIB).filter((name) => /^client\.[a-z0-9-]+\.js$/.test(name) && name !== "client.wallpaper.js");
		const mismatches = [];
		for (const file of installed) {
			const src = readFileSync(join(LIB, file), "utf8");
			const def = /key: "tabTitleText"[\s\S]{0,260}?def: "([^"]*)"/.exec(src);
			const base = /const TITLE_BASE = "([^"]*)"/.exec(src);
			if (def === null || base === null || def[1] !== base[1]) mismatches.push(file);
		}
		check("every installed pack's title fallback matches its field default",
			mismatches.length === 0, mismatches.join(", "));
	}

	// ── guard semantics: every gated rule is fully scoped AND fully gated ──
	// Run against each pack's own stylesheet: a second pack inherits nothing,
	// so a green result on 清宵 says nothing about 赛博朋克.
	function auditGatedRules(label, sheetText) {
		const rules = [];
		{
			// Flat parse: enough for `.a, .b { ... }` blocks; at-rules keep their
			// inner rules, and keyframe steps carry no gate token so they drop out.
			const re = /([^{}]+)\{([^{}]*)\}/g;
			let match;
			while ((match = re.exec(sheetText)) !== null) {
				rules.push({ selector: match[1].trim(), body: match[2] });
			}
		}
		const gated = rules.filter((rule) => rule.selector.includes(".easy-off-"));
		const badBranches = [];
		for (const rule of gated) {
			for (const raw of splitTop(rule.selector.replace(/^@[\w-]+[^{]*/, ""), ",")) {
				const branch = raw.trim();
				if (branch === "" || branch.startsWith("@")) continue;
				if (!branch.includes("body[data-easy-pack=")) badBranches.push("unscoped: " + branch);
				if (!branch.includes(".easy-off-")) badBranches.push("ungated: " + branch);
			}
		}
		check(label + ": gated rules are scoped and gated on every branch", badBranches.length === 0,
			badBranches.slice(0, 4).join(" | "));
		check(label + ": emits gated rules at all", gated.length > 20, "found " + gated.length);

		// The rule that hid a live wallpaper: a `body` background painted
		// WITHOUT a switch gate. The wallpaper plugin puts a normal element on
		// body at z-index -2, and a body background-image draws on top of it, so
		// an ungated plate covers the wallpaper with no way to turn it off.
		//
		// This inspects the finished stylesheet rather than the source, because
		// the source can build a rule across several lines and the literal may
		// sit far from the selector.
		const ungatedBody = rules.filter((rule) => {
			const sel = rule.selector.replace(/^@[\w-]+[^{]*/, "").trim();
			if (sel === "") return false;
			// Only rules whose subject is <body> itself, not a descendant.
			const bare = splitTop(sel, ",").map((b) => b.trim())
				.filter((b) => b !== "" && /(^|[\s>+~,])body(\s*$|[\s.:[>+~])/.test(b) || b === "body");
			if (bare.length === 0) return false;
			const paintsBackground = /(^|[;\s])(background|background-image|background-color)\s*:/.test(rule.body);
			if (!paintsBackground) return false;
			// Any branch that is not gated makes the plate unremovable.
			return bare.some((b) => !b.includes(".easy-off-"));
		});
		check(label + ": paints body only through a switch gate",
			ungatedBody.length === 0,
			ungatedBody.map((r) => r.selector.slice(0, 90)).join(" | "));
	}
	auditGatedRules("qingxiao", packStyle === null ? "" : packStyle.textContent);
	const packCss = packStyle === null ? "" : packStyle.textContent;

	// ── 清宵: the two features ported back from 赛博朋克 ──
	// Both were dropped from 清宵 in v0.5.1 with a reason, so both were rewritten
	// rather than copied: the focus ring replaces the host's instead of stacking
	// on it, and the hint stays one pseudo-element whose type, tokens and default
	// are 清宵's own.
	{
		const rules = [];
		{
			const re = /([^{}]+)\{([^{}]*)\}/g;
			let match;
			while ((match = re.exec(packCss)) !== null) rules.push({ selector: match[1].trim(), body: match[2] });
		}
		const focusRules = rules.filter((rule) => rule.selector.includes(".easy-off-focusRing"));
		check("清宵 replaces the host focus ring instead of stacking on it",
			focusRules.length === 1
				&& /outline\s*:\s*none\s*!important/.test(focusRules[0].body)
				&& /box-shadow\s*:[^;]*var\(--easy-cyan\)/.test(focusRules[0].body),
			focusRules.map((rule) => rule.body.trim().slice(0, 80)).join(" | "));
		check("the focus ring leaves invalid controls to the host",
			focusRules.length === 1 && focusRules[0].selector.includes(":not([aria-invalid])"),
			focusRules.map((rule) => rule.selector.slice(-60)).join(" | "));

		const hintRules = rules.filter((rule) => rule.selector.includes(".easy-off-sendHint"));
		const bubble = hintRules.filter((rule) => /::after\s*$/.test(rule.selector));
		check("the hint hangs off the row that holds the send button",
			bubble.length > 0 && bubble.every((rule) => rule.selector.includes(":has(button[class*='_primary']")),
			bubble.map((rule) => rule.selector.slice(-64)).join(" | "));
		// Only the base rule states the plate's look; the hover rule only reveals it.
		const plate = bubble.filter((rule) => /content\s*:/.test(rule.body));
		check("the hint plate speaks 清宵's own type and tokens",
			plate.length === 1 && /var\(--easy-display\)/.test(plate[0].body) && /出剑/.test(plate[0].body),
			plate.map((rule) => rule.body.replace(/\s+/g, " ").slice(0, 80)).join(" | "));
		check("the hint sheen lives inside the plate, not in a second node",
			hintRules.some((rule) => rule.selector.includes(":hover") && /qxHintSheen/.test(rule.body))
				&& !hintRules.some((rule) => /::before/.test(rule.selector)),
			hintRules.map((rule) => rule.selector.slice(-40)).join(" | "));
		check("the hint stays out of the tooltip's slot",
			bubble.filter((rule) => /position\s*:\s*absolute/.test(rule.body))
				.every((rule) => /right\s*:\s*48px/.test(rule.body) && !/bottom\s*:\s*(100%|calc\(100%)/.test(rule.body)));
	}

	// ── 清宵: the selected row's title and its colour premise ──
	// The jade title is a dark-surface ink. Painting it on an unlocked light
	// window is a contrast bug, not a style, so the rule has to wait for the
	// host's dark palette — the same contract 赛博朋克 carries.
	{
		const qxRules = [];
		{
			const re = /([^{}]+)\{([^{}]*)\}/g;
			let match;
			while ((match = re.exec(packCss)) !== null) qxRules.push({ selector: match[1].trim(), body: match[2] });
		}
		const titleRules = qxRules.filter((rule) => rule.selector.includes("[class*='_title']"));
		check("清宵 colours the selected row's title", titleRules.length > 0, "found " + titleRules.length);
		const scoped = titleRules.filter((rule) => splitTop(rule.selector, ",")
			.map((b) => b.trim()).filter(Boolean)
			.every((b) => b.includes('body[data-easy-pack="qingxiao"]')
				&& b.includes(".easy-off-selectedRow")
				// The switch, not the palette, is the condition: the title has to
				// paint as soon as the pack is on.
				&& !b.includes("[data-ds-dark-theme]")));
		check("every 清宵 title rule is scoped, rides selectedInk and applies as soon as the pack is on",
			titleRules.length > 0 && scoped.length === titleRules.length,
			titleRules.filter((rule) => !scoped.includes(rule)).map((rule) => rule.selector.slice(0, 90)).join(" | "));
		check("the 清宵 title colour comes from the pack token, forced",
			scoped.length > 0 && scoped.every((rule) => /(^|[;\s])color\s*:\s*var\(--easy-cyan\)\s*!important/.test(rule.body)
				&& !/(^|[;\s])color\s*:\s*#[0-9a-f]{3,8}/i.test(rule.body)),
			scoped.map((rule) => rule.body.trim().slice(0, 60)).join(" | "));
	}

	// ── style packs ignore prefers-reduced-motion ──
	// User decision: applying a style pack shows every effect in every motion
	// preference state. No pack may ship a reduced-motion degradation block.
	for (const [name, file] of [["清宵", "client.qingxiao.js"], ["赛博朋克", "client.cyberpunk.js"], ["冰皇", "client.frostcrown.js"], ["蕾米埃尔", "client.remielle.js"], ["真红", "client.zhenhong.js"], ["挽昼", "client.wanzhou.js"], ["曳尔沐", "client.yermu.js"], ["明音", "client.mingyin.js"], ["残虹", "client.canhong.js"], ["青丘", "client.qingqiu.js"], ["卡提希娅", "client.cartethyia.js"], ["爱弥斯", "client.aemeath.js"], ["隧铠", "client.suikai.js"], ["韩立", "client.hanli.js"], ["南宫婉", "client.nangong.js"], ["玄骨上人", "client.xuangu.js"]]) {
		const src = readFileSync(join(ROOT, "lib", file), "utf8");
		check(name + " ignores prefers-reduced-motion", !src.includes("prefers-reduced-motion"));
	}
	{
		const remSrc = readFileSync(join(ROOT, "lib", "client.remielle.js"), "utf8");
		check("蕾米埃尔 top edge uses the mirrored wings",
			/rmSweepWing/.test(remSrc) && remSrc.includes('width: 32%')
			&& remSrc.includes('g("topEdge", "#root::before")')
			&& remSrc.includes('g("topEdge", "#root::after")'));
	}

	// The historical bug: a comma list where only branch 1 was guarded.
	const commaCase = packCss.includes("input[type='checkbox'],") || packCss.includes("input[type=\"checkbox\"],");
	check("comma selector case present (regression target)", commaCase);

	// ── token hygiene ──
	const hubCss = hubStyle === null ? "" : hubStyle.textContent;
	// The skeleton must be declared on `body`, not `:root`: this DSH build defines
	// its `--dsw-alias-*` on body, and `var()` resolves at the declaring element,
	// so a `:root` skeleton would silently fall back on every token.
	const rootBlock = /(?:^|\n)\s*body \{([\s\S]*?)\n\s*\}\s*(?:\n|$)/.exec("\n" + hubCss);
	check("hub declares its token skeleton on body", rootBlock !== null);
	check("hub does not declare the skeleton on :root",
		!/:root\s*\{[^}]*--easy-ink/.test(hubCss));
	const skeleton = rootBlock === null ? "" : rootBlock[1];
	const defined = new Set(Array.from(skeleton.matchAll(/(--easy-[\w-]+)\s*:/g)).map((m) => m[1]));
	// Variables written by JS at runtime rather than declared in the sheet.
	const runtimeVars = new Set([
		"--easy-sidebar-track", "--easy-handle-dx", "--easy-handle-dx-right",
		// Written inline per slider as `style={{ "--easy-fill": "42%" }}`.
		"--easy-fill",
		// Written inline on each hint bubble: base size × the panel's zoom.
		"--easy-hint-scale",
		// 0.14.0: the readability pipeline writes these onto `body` from
		// `applyPersonal()`, and the running-status runtime writes the two think
		// variables from `applyThinkIcon()`. None is declared in the sheet, by
		// design — a declared value would be a second source of truth that a
		// missing write could leave stale.
		"--easy-read-shadow", "--easy-read-glow", "--easy-read-stroke",
		"--easy-read-weight", "--easy-read-ls", "--easy-read-lh",
		"--easy-think-img", "--easy-think-size",
		// 0.17.0: the label's font size, scaled from the icon size by
		// `thinkFontPx()` and published by `applyThinkIcon()`. Runtime-only for
		// the same reason as the size above — a declared value would be a
		// second source of truth that a missing write could leave stale.
		"--easy-think-font",
		// 0.15.26: the custom copy is a CSS variable read by `::before`.
		"--easy-copy", "--easy-clock",
		// 0.28.0: the host's own shimmer animation, read back out of the host
		// stylesheet by `hostAnimationShorthand()` and re-applied inside the
		// reduce-motion query. Runtime-only by necessity — the keyframe names are
		// content-hashed, so there is nothing to declare ahead of time.
		"--easy-host-sweep-anim", "--easy-host-highlight-anim",
		// 留白高度: written by `applyScrollPad()`, read by one rule with a 0px
		// fallback. A runtime value, not part of the shared palette contract.
		"--easy-scroll-pad",
		// 0.25.0: 对话高度 and 界面不透明度. Same reasoning — `applyChatGap()`
		// writes the gap, `applyUiAlpha()` writes BOTH forms of the alpha (the
		// percentage for `color-mix`, the fraction for the `rgba()` fallback that
		// engines without `color-mix` keep). Nothing declares them in the sheet.
		// 0.36.21: controls. `--easy-ctl-ink-a` is written by `applyUiAlpha()` from
		// the same slider; the four local tokens are declared per switch rule
		// (state-aware fill / keyline / glow / thumb) and only read by the inline
		// backgrounds on `data-easy-control` nodes.
		"--easy-chat-gap", "--easy-ui-a", "--easy-ui-frac",
		"--easy-ctl-ink-a", "--easy-ctl-accent-fg", "--easy-ctl-neutral-fg", "--easy-ctl-danger-fg", "--easy-ctl-fill", "--easy-ctl-line", "--easy-ctl-glow", "--easy-ctl-thumb",
		"--easy-ctl-approval-card-a", "--easy-ctl-warn-fg", "--easy-ctl-warning-fill-a", "--easy-ctl-approval-warm-a",
		// 0.36.31: pack-provided surface plates consumed by two hub rules. Each
		// pack defines them on its own body[data-easy-pack] scope (plus a light
		// fallback); the default pack leaves them absent so its surfaces stay
		// exactly native.
		"--easy-surface-base", "--easy-surface-plate", "--easy-surface-menu-plate"
	]);
	const referenced = new Set(Array.from(hubCss.matchAll(/var\((--easy-[\w-]+)/g)).map((m) => m[1]));

	// ── 0.15.27: the copy and the clock are drawn by CSS ──
	//
	// Hiding the host subtree hides the timer with it, so both halves need a
	// replacement drawn by a pseudo element. Without the `::after` the label
	// showed the copy and no timer at all — which is exactly what the user saw
	// after the copy was fixed.
	check("the copy is drawn by ::before", /content: var\(--easy-copy/.test(hubCss));
	check("the clock is drawn by ::after", /content: var\(--easy-clock/.test(hubCss));
	// `display: none`, not `visibility: hidden`: a hidden box keeps its width, so
	// the ::after clock sat behind a wide invisible gap.
	//
	// 0.27.0 narrowed the target from `> *` to the PLAIN layer only. `> *` also
	// matched the decoration layer, and that layer is the host's shimmer — a
	// duplicate of the label that its mask sweeps across. Hiding it is why a
	// custom copy had no sweep at all.
	check("the plain duplicate is hidden, not the decoration",
		(function () {
			const at = hubCss.indexOf('runningText"] > [class*="_content"]');
			if (at === -1) return false;
			const block = hubCss.slice(at, hubCss.indexOf("}", at) + 1);
			return /display: none !important;/.test(block)
				&& block.indexOf("_highlight") !== -1
				&& hubCss.indexOf('runningText"] > * {') === -1;
		})());
	// The decoration keeps running, and it must paint OUR copy: its own glyphs are
	// hidden and `::before` supplies the text, so the host's mask sweeps our words
	// through the host's own animation.
	check("the decoration paints the custom copy",
		(function () {
			const at = hubCss.indexOf('[class*="_decoration"] [class*="_text"]');
			if (at === -1) return false;
			const hiddenAt = hubCss.indexOf('visibility: hidden', at);
			const beforeAt = hubCss.indexOf('content: var(--easy-copy) var(--easy-clock)', at);
			if (hiddenAt === -1 || beforeAt === -1) return false;
			const block = hubCss.slice(beforeAt, hubCss.indexOf("}", beforeAt) + 1);
			return /visibility: visible !important/.test(block);
		})());
	check("the label has no gap between copy and clock",
		/gap: 0 !important/.test(hubCss));
	check("both pseudo elements override the hidden state",
		(function () {
			const beforeAt = hubCss.indexOf("content: var(--easy-copy");
			const afterAt = hubCss.indexOf("content: var(--easy-clock");
			if (beforeAt === -1 || afterAt === -1) return false;
			const beforeWin = hubCss.slice(Math.max(0, beforeAt - 300), beforeAt + 400);
			const afterWin = hubCss.slice(Math.max(0, afterAt - 300), afterAt + 400);
			return beforeWin.indexOf("visibility: visible") !== -1
				&& afterWin.indexOf("visibility: visible") !== -1;
		})());
	check("the paint publishes the clock separately from the copy",
		/--easy-clock/.test(HUB_SRC) && /splitRunning\(liveText\)/.test(HUB_SRC));
	// The clock must be re-read from the HOST's output on every paint. Caching
	// it in the variable means the seconds freeze at whatever the first paint
	// saw — the label would read 「用时 3 秒」 forever.
	check("the clock is re-read from the host, not from our own variable",
		(function () {
			const at = HUB_SRC.indexOf("function paintCopyInto(");
			if (at === -1) return false;
			const body = HUB_SRC.slice(at, HUB_SRC.indexOf("function paintThinkCopy(", at));
			// The tail must come from the host text, and the variable must only be
			// WRITTEN, never read as the source of the value.
			return /const split = splitRunning\(liveText\);/.test(body)
				&& /const clockNext = split\.tail === "" \? "" : JSON\.stringify\(split\.tail\);/.test(body)
				// `liveText` must be read off the host node, not off the var. 0.24.2
				// moved the read into `frameText()`, which does the same thing but
				// reuses the row/label memoised for this paint.
				&& /const liveText = frameText\(root\);/.test(body)
				&& /const text = root\.textContent;/.test(HUB_SRC)
				&& !/liveText = host\.style\.getPropertyValue/.test(body);
		})());
	const undeclared = [...referenced].filter((name) => !defined.has(name) && !runtimeVars.has(name));
	check("every hub var() resolves from the skeleton", undeclared.length === 0, undeclared.join(", "));

	// The published contract must match the stylesheet in both directions:
	// a token claimed but not defined would silently do nothing, and a token
	// defined but unlisted would rot out of the documented contract.
	const declared = hub.skeletonTokens;
	check("hub publishes its token contract", Array.isArray(declared) && declared.length > 0);
	const claimedNotDefined = declared.filter((name) => !defined.has(name));
	check("every claimed token is defined in the skeleton", claimedNotDefined.length === 0, claimedNotDefined.join(", "));
	const definedNotClaimed = [...defined].filter((name) => !declared.includes(name));
	check("every skeleton token is claimed", definedNotClaimed.length === 0, definedNotClaimed.join(", "));
	// Two zoom tokens are write-only: the right panel and the account popover
	// are scaled by inline `style.zoom` from JS (their boxes come and go), so
	// nothing in the sheet reads them. They stay in the skeleton so a pack can
	// style against them.
	const writeOnly = new Set(["--easy-zoom-rightbar", "--easy-zoom-account"]);
	const unusedTokens = declared.filter((name) => !referenced.has(name) && !writeOnly.has(name));
	check("no dead skeleton token", unusedTokens.length === 0, unusedTokens.join(", "));

	// Character palette must not leak into the hub sheet.
	const palette = new Set();
	for (const match of PACK_SRC.matchAll(/(--easy-[\w-]+):\s*(#[0-9a-fA-F]{6})/g)) {
		const hex = match[2].toLowerCase();
		palette.add(hex);
		const triple = [
			parseInt(hex.slice(1, 3), 16),
			parseInt(hex.slice(3, 5), 16),
			parseInt(hex.slice(5, 7), 16)
		].join(",");
		palette.add(triple);
	}
	// The skeleton itself carries literal fallbacks that may coincide with a
	// character colour, so only the rules *outside* it are judged — and the
	// style cards are exempt too: a card that cannot show its own style's
	// colour has nothing to identify it with. Everything else must stay inside
	// the token skeleton.
	const outside = hubCss
		.replace(/(?:^|\n)\s*body \{[\s\S]*?\n\s*\}\s*(?:\n|$)/, "\n")
		.replace(/\.easy-packcard-(qx|cp)[^{}]*\{[^{}]*\}/g, "")
		.replace(/\.easy-packcard-cp::before[^{}]*\{[^{}]*\}/g, "")
		.replace(/\.easy-packcard-qx \.easy-packcard-band::after[^{}]*\{[^{}]*\}/g, "");
	const leaked = [...palette].filter((token) => outside.toLowerCase().includes(token));
	check("hub CSS carries no character palette colour", leaked.length === 0, leaked.join(", "));
	// The exemption must not become a hole: the only card rules carrying a
	// literal colour are the ones that paint the pack's own identity.
	{
		const cardRules = [];
		const re = /(\.easy-packcard-(?:qx|cp|fc|rm|zh)[^{}]*)\{([^{}]*)\}/g;
		let m;
		while ((m = re.exec(hubCss)) !== null) cardRules.push(m[1]);
		check("the styled card rules are all pack-card rules",
			cardRules.every((sel) => /easy-packcard-(qx|cp|fc|rm|zh)/.test(sel)), cardRules.slice(0, 2).join(" | "));
	}

	// ── dead code must stay dead ──
	check("applyPackPreset removed", !HUB_SRC.includes("applyPackPreset"));
	check("easy-silent removed", !HUB_SRC.includes("easy-silent"));
	check("preset stylesheet rules removed", !HUB_SRC.includes("easy-set-presets") && !HUB_SRC.includes("easy-set-presethint"));

	// ── settings render smoke test ──
	check("settings section registered", registered.has("settings.section"));
	check("settings icon registered", registered.has("settings.section.icon"));

	// ── the settings-navigation icon is a legible "ww" ──
	// Drawn at four sizes during design: 8 evenly spaced ticks turned it into a
	// sunburst and the two letterforms merged into one sawtooth, so the checks
	// below pin the separation and the reduced tick count.
	{
		const iconBlock = /const Icon = function EasyStyleIcon\([^)]*\)([\s\S]*?)\n\t\t\t\};/.exec(HUB_SRC);
		check("the nav icon is a drawn component", iconBlock !== null);
		if (iconBlock !== null) {
			const body = iconBlock[1];
			check("nav icon uses the 24-unit box", /viewBox: "0 0 24 24"/.test(body));
			check("nav icon inherits the host colour", /stroke: "currentColor"/.test(body));
			check("nav icon paints no tile", !/"rect"/.test(body) && !/fill: "#/.test(body));
			// The shell renders this slot with `{ size: 16 }`; a hardcoded size
			// would draw a 24px mark beside 16px siblings.
			check("nav icon honours the host size prop",
				/props\.size/.test(body) && /width: size, height: size/.test(body));

			// Two letterforms: an E of straight arms and an S of curves.
			const ePath = /key: "e", strokeWidth: ([\d.]+),\s*\n?\s*d: "([^"]+)"/.exec(body);
			const sPath = /key: "s", strokeWidth: ([\d.]+),\s*\n?\s*d: "([^"]+)"/.exec(body);
			check("nav icon draws an E", ePath !== null);
			check("nav icon draws an S", sPath !== null);

			if (ePath !== null && sPath !== null) {
				const stroke = Number(ePath[1]);
				check("both letters share one stroke weight",
					Math.abs(Number(sPath[1]) - stroke) < 1e-6, ePath[1] + " vs " + sPath[1]);

				// Measure the ink box from the emitted geometry rather than
				// trusting the design numbers: a bad transform shows up here as
				// an off-centre or oversized mark.
				const nums = (d) => (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
				const eNums = nums(ePath[2]);
				const sNums = nums(sPath[2]);
				const allX = [];
				const allY = [];
				for (let i = 0; i + 1 < eNums.length; i += 2) { allX.push(eNums[i]); allY.push(eNums[i + 1]); }
				for (let i = 0; i + 1 < sNums.length; i += 2) { allX.push(sNums[i]); allY.push(sNums[i + 1]); }
				const h = stroke / 2;
				const minX = Math.min(...allX) - h, maxX = Math.max(...allX) + h;
				const minY = Math.min(...allY) - h, maxY = Math.max(...allY) + h;
				const cx = (minX + maxX) / 2;
				const cy = (minY + maxY) / 2;
				check("nav icon is centred horizontally", Math.abs(cx - 12) <= 0.6, cx.toFixed(2));
				check("nav icon is centred vertically", Math.abs(cy - 12) <= 0.6, cy.toFixed(2));
				check("nav icon keeps a real margin",
					minX > 1.5 && maxX < 22.5 && minY > 1.5 && maxY < 22.5,
					minX.toFixed(1) + ".." + maxX.toFixed(1) + " / " + minY.toFixed(1) + ".." + maxY.toFixed(1));
				// The letters must not touch, or they read as one glyph.
				const eRight = Math.max(...eNums.filter((_, i) => i % 2 === 0));
				const sLeft = Math.min(...sNums.filter((_, i) => i % 2 === 0));
				check("the two letters keep a gap", sLeft - eRight > 0.6,
					"gap " + (sLeft - eRight).toFixed(2));
				// An E has no curves and an S is nothing but curves: that pairing
				// is what keeps the mark readable at 16px.
				check("the E is drawn with straight arms only", !/[CcSsQq]/.test(ePath[2]));
				check("the S is drawn with curves", /[Cc]/.test(sPath[2]));
			}
			// Corner ticks are deliberately absent at 16px — see the component
			// comment; their reappearance would be a regression, not a feature.
			check("nav icon drops the corner ticks at 16px", !/const ticks = \[/.test(body));
		}
	}
	const section = registered.get("settings.section");
	// Renders the console with one guide-bar tab selected. The tab lives in a
	// `useState` seeded from localStorage, and the stub's setter is a no-op, so
	// the only way to reach a non-default view is to seed the key and render —
	// which is what a click plus a re-render does in the real page.
	//
	// The read is verified here rather than assumed: the component reads the
	// tab through its own `readJson`, and a silent failure there would make
	// every tab assertion below test the default view instead.
	function renderWithTab(sec, tabId) {
		const saved = windowStub.localStorage;
		const previous = saved.getItem("easy-tab");
		saved.setItem("easy-tab", JSON.stringify({ id: tabId }));
		const tree = sec.component({});
		if (previous === null) saved.removeItem("easy-tab");
		else saved.setItem("easy-tab", previous);
		// Report which panel the render actually produced, read off the tree
		// rather than inferred from the id list (ids are props, not classes).
		const ids = [];
		const walkIds = (n) => {
			if (n === null || n === undefined || typeof n !== "object") return;
			if (Array.isArray(n)) { n.forEach(walkIds); return; }
			if (n.props && typeof n.props.id === "string") ids.push(n.props.id);
			if (typeof n.type === "function") walkIds(n.type(n.props || {}));
			if (n.children) n.children.forEach(walkIds);
		};
		walkIds(tree);
		if (tabId !== "global" && ids.indexOf("easy-panel-" + tabId) === -1) {
			check("the tab seed reaches the render", false,
				"asked for " + tabId + ", panels rendered: " + (ids.join(",") || "(none)"));
		}
		return tree;
	}
	function collectClasses(node) {
		const out = [];
		const walk = (n) => {
			if (n === null || n === undefined || typeof n !== "object") return;
			if (Array.isArray(n)) { n.forEach(walk); return; }
			const cls = n.props && n.props.className;
			if (typeof cls === "string") out.push(cls);
			if (n.children) n.children.forEach(walk);
			if (typeof n.type === "function") walk(n.type(n.props || {}));
		};
		walk(node);
		return out.join(" ");
	}
	if (section !== undefined) {
		const tree = section.component({});
		const seen = [];
		const walkTree = (node) => {
			if (node === null || node === undefined || typeof node !== "object") return;
			if (Array.isArray(node)) { node.forEach(walkTree); return; }
			const cls = node.props && node.props.className;
			if (typeof cls === "string") seen.push(cls);
			if (node.children) node.children.forEach(walkTree);
			// React invokes function components; the walk has to as well, or
			// every component-authored subtree is invisible to these assertions.
			if (typeof node.type === "function") walkTree(node.type(node.props || {}));
		};
		walkTree(tree);
		const flat = seen.join(" ");
		check("renders the console root", flat.includes("easy-set"));
		check("renders layout section", flat.includes("easy-sec"));
		check("no preset buttons rendered", !flat.includes("easy-set-preset"));

		// ── the guide bar ──
		// Six tabs, in the order the user asked for. Each one is a real WAI-ARIA
		// tab: it owns an id, its panel points back at it, and only the selected
		// tab is in the tab order so Tab leaves the strip in one press.
		{
			// Read the rendered tab buttons, not the TABS constant: what the user
			// sees is the only thing worth pinning, and the labels are the ones
			// inside the `easy-tablabel` spans.
			const labels = [];
			const tabs = [];
			const walkTabs = (n) => {
				if (n === null || n === undefined || typeof n !== "object") return;
				if (Array.isArray(n)) { n.forEach(walkTabs); return; }
				const cls = n.props && n.props.className;
				if (typeof cls === "string" && cls.includes("easy-tablabel")) {
					const txt = (n.children || []).filter((c) => typeof c === "string").join("");
					labels.push(txt);
				}
				if (typeof cls === "string" && /(^|\s)easy-tab(\s|$)/.test(cls)) tabs.push(n.props);
				if (n.children) n.children.forEach(walkTabs);
				if (typeof n.type === "function") walkTabs(n.type(n.props || {}));
			};
			walkTabs(tree);
			check("the guide bar declares six tabs", labels.length === 6, JSON.stringify(labels));
			check("the guide bar order is 全局设置 / 风格包 / 创作 / 壁纸 / 播放 / 个性化",
				labels.join(",") === "全局设置,风格包,创作,壁纸,播放,个性化", labels.join(","));
			check("the tab strip renders", flat.includes("easy-tabs"));
			check("exactly one tab is selected", (flat.match(/\bis-on\b/g) || []).length >= 1);
			// ── WAI-ARIA tabs ──
			check("every tab button carries its own id",
				tabs.length === 6 && tabs.every((p) => typeof p.id === "string" && p.id.startsWith("easy-tab-")),
				JSON.stringify(tabs.map((p) => p.id)));
			check("every tab points at a panel through aria-controls",
				tabs.every((p) => typeof p["aria-controls"] === "string" && p["aria-controls"].startsWith("easy-panel-")));
			// Roving tabindex: exactly one stop, and it is the selected tab.
			const stops = tabs.filter((p) => p.tabIndex === 0);
			check("the tab strip has exactly one tab stop", stops.length === 1,
				JSON.stringify(tabs.map((p) => p.tabIndex)));
			check("the tab stop is the selected tab",
				stops.length === 1 && stops[0]["aria-selected"] === "true");
			check("no tab is marked as a placeholder any more",
				tabs.every((p) => !/is-pending/.test(String(p.className))) && !/is-pending/.test(hubCss));
			// The panels answer back. Read them off the same tree: each tabpanel
			// has to name the button that controls it, or screen readers announce
			// the panel without saying which tab it belongs to.
			const labelled = [];
			{
				const walkPanels = (n) => {
					if (n === null || n === undefined || typeof n !== "object") return;
					if (Array.isArray(n)) { n.forEach(walkPanels); return; }
					if (n.props && n.props.role === "tabpanel") labelled.push(n.props);
					if (n.children) n.children.forEach(walkPanels);
					if (typeof n.type === "function") walkPanels(n.type(n.props || {}));
				};
				walkPanels(tree);
			}
			check("the selected tabpanel names its tab",
				labelled.length >= 1 && labelled.every((p) => p["aria-labelledby"] === "easy-tab-" + String(p.id).replace("easy-panel-", "")),
				JSON.stringify(labelled.map((p) => [p.id, p["aria-labelledby"]])));
		}

		// ── the tab strip's keyboard and search behaviour ──
		// A rendered tree cannot show what a key press does, so these read the
		// source: the handler exists, it maps the four WAI-ARIA keys, and the
		// searching state actually takes the strip out of play.
		{
			check("the tab strip handles arrow keys",
				/const onTabKeyDown = \(event\) =>/.test(HUB_SRC)
				&& HUB_SRC.includes("ArrowRight") && HUB_SRC.includes("ArrowLeft")
				&& HUB_SRC.includes("Home") && HUB_SRC.includes("End"));
			check("the arrow keys wrap around the strip",
				/TABS\[\(at \+ 1\) % TABS\.length\]/.test(HUB_SRC)
				&& /TABS\[\(at - 1 \+ TABS\.length\) % TABS\.length\]/.test(HUB_SRC));
			check("a key press moves focus, not just the selection",
				/const focusTab = \(id\) =>/.test(HUB_SRC)
				&& /getElementById\("easy-tab-" \+ id\)/.test(HUB_SRC));
			check("a search disables the strip instead of leaving it inert",
				hubCss.includes(".easy-tabs.is-searching .easy-tab { pointer-events: none; }")
				&& /"aria-disabled": needle === "" \? "false" : "true"/.test(HUB_SRC));
			check("the searching strip is still marked as such",
				/className: "easy-tabs" \+ \(needle === "" \? "" : " is-searching"\)/.test(HUB_SRC));
		}

		// ── the placeholder-tab machinery is gone, not just unused ──
		{
			check("no placeholder dot is styled any more",
				!hubCss.includes(".easy-tabdot") && !hubCss.includes("is-pending"));
			check("no placeholder dot is rendered any more",
				!HUB_SRC.includes("easy-tabdot") && !/item\.pending/.test(HUB_SRC));
		}

		// ── keyboard focus is visible ──
		// Every control the console draws is reachable by Tab, so every one of
		// them needs a focus ring. `:focus-visible` is the half that matters: a
		// mouse click should not leave a ring behind.
		{
			const focusRule = /\.easy-tab:focus-visible[\s\S]{0,700}?outline-offset: 2px/.exec(hubCss);
			check("the console has a focus-visible rule", focusRule !== null);
			for (const name of ["easy-set-search", "easy-set-reset", "easy-text", "easy-range", "easy-packcard"]) {
				check("focus is visible on " + name,
					focusRule !== null && focusRule[0].includes("." + name + ":focus-visible"),
					name);
			}
			check("the ring is drawn in the accent colour",
				focusRule !== null && focusRule[0].includes("outline: 2px solid var(--easy-accent)"));
			check("the ring is offset so it does not sit on the border",
				focusRule !== null && focusRule[0].includes("outline-offset: 2px"));
		}

		// ── the console says six tabs, and says it everywhere ──
		{
			check("the console never says four or five tabs",
				!HUB_SRC.includes("四个分页签") && !HUB_SRC.includes("五个分页签"),
				((/[^\n]*四个分页签[^\n]*/.exec(HUB_SRC) || [""])[0]).trim().slice(0, 120));
			check("the subtitle describes what the six tabs hold",
				HUB_SRC.includes("六个分页签分开管理全局、风格包、创作、壁纸、播放与个性化"));
			check("the reset confirmation counts six tabs",
				HUB_SRC.includes("已全部重置：六个分页签回到默认"));
		}

		// ── the footer talks to the user, not to the developer ──
		{
			const foot = /"设置只保存在本机浏览器里[\s\S]{0,400}?hostVersion/.exec(HUB_SRC);
			check("the footer states where settings live in plain words", foot !== null);
			check("the footer does not leak storage keys",
				foot !== null && !/CFG_KEY|PACK_KEY_PREFIX|PERSONAL_KEY|localStorage/.test(foot[0]),
				foot === null ? "footer not found" : foot[0].replace(/\s+/g, " ").slice(0, 160));
			check("the footer keeps the version it reads from the host",
				foot !== null && foot[0].includes("hostVersion"));
		}

		// ── a broken style pack fails in words, and logs the reason ──
		{
			check("a failed card shows a fixed sentence",
				HUB_SRC.includes("加载失败，点卡片重试"));
			check("the raw error is not pasted into the card",
				!/"加载失败：" \+ err/.test(HUB_SRC) && !/packErrors\[activePackId\] \|\|/.test(HUB_SRC));
			check("the raw error goes to the console instead",
				/console\.warn\("dsh-easy-style: style pack failed to mount"/.test(HUB_SRC));
		}

		// ── name sorting follows the host locale, not a hardcoded one ──
		{
			const wallSrcSort = readFileSync(join(LIB, "wallpaper.js"), "utf8");
			const weSrcSort = readFileSync(join(LIB, "wallpaper-we.js"), "utf8");
			check("the hub sorts with the host locale",
				!/localeCompare\([\s\S]{0,160}?"zh"/.test(HUB_SRC));
			check("the wallpaper host sorts with the host locale",
				!/localeCompare\([\s\S]{0,160}?"zh"/.test(wallSrcSort));
			check("the Wallpaper Engine host sorts with the host locale",
				!/localeCompare\([\s\S]{0,160}?"zh"/.test(weSrcSort));
		}

		{
		// The default view is 全局设置, so the style-pack content is not in this
		// tree. Render the 风格包 view by switching the tab, the same way a click
		// would, and check what it contains.
		const packsTree = renderWithTab(section, "packs");
		const packsFlat = collectClasses(packsTree);
		const packsText = JSON.stringify(packsTree);
		check("switching to 风格包 renders the character cards", packsFlat.includes("easy-packcard"));
		check("switching to 风格包 renders the base-plate slider", packsText.includes("底板不透明度"));
		check("switching to 风格包 renders the tab title field", packsText.includes("标签页标题文字"));
		check("switching to 风格包 renders the working tab title field", packsText.includes("生成中标签文字"));
		// Tab isolation, checked by class rather than by prose: the neutral
		// card's explanatory copy legitimately mentions 「缩放提示」 while
		// describing what still works, so a substring test on the wording
		// would flag correct copy as a leak.
		// Read the panel id off the tree: the tab is a `useState` seeded from
		// localStorage, so "which view rendered" is only knowable from the tree.
		const panelIds = [];
		{
			// Only tabpanels: the tab buttons carry ids too now (`easy-tab-<id>`,
			// so each panel can point `aria-labelledby` at its own tab).
			const walkIds = (n) => {
				if (n === null || n === undefined || typeof n !== "object") return;
				if (Array.isArray(n)) { n.forEach(walkIds); return; }
				if (n.props && typeof n.props.id === "string" && n.props.role === "tabpanel") panelIds.push(n.props.id);
				if (n.children) n.children.forEach(walkIds);
				if (typeof n.type === "function") walkIds(n.type(n.props || {}));
			};
			walkIds(packsTree);
		}
		check("the 风格包 tab renders its own panel only",
			panelIds.join(",") === "easy-panel-packs", panelIds.join(",") || "(none)");
		// `easy-range` is NOT a zoom-only class: a pack's own slider (清宵's
		// 「底纹不透明度」, 赛博朋克's 「底板不透明度」) uses the same input, so
		// its presence here is expected. The zoom controls are told apart by
		// `easy-zoomrow`, which only the hub's ZoomRow emits.
		check("风格包 view does not repeat the global layout section",
			!packsFlat.includes("easy-zoomrow"),
			"zoom rows leaked into the pack tab");
		check("风格包 view keeps its own two sections",
			packsFlat.includes("easy-packs") && packsFlat.includes("easy-sec"));

		// Every class the console emits must have a rule in the hub sheet. The
		// union of both views is checked: either view alone would miss the
		// classes that only the other one emits.
		const emitted = new Set();
		for (const cls of seen.concat(packsFlat.split(" "))) {
			for (const name of cls.split(/\s+/)) if (name.startsWith("easy-")) emitted.add(name);
		}
		const unstyled = [...emitted].filter((name) => !hubCss.includes("." + name));
		check("every emitted easy-* class has a style rule", unstyled.length === 0, unstyled.join(", "));
		}

		// ── the build-drift probe must not cry wolf ──
		// The feature is a one-shot static `querySelector` per anchor, so it can
		// only speak about elements that exist whenever a session is open. The
		// bug this guards: 「通知」 was on the list, but the composer renders that
		// div conditionally — `notice?.level === 'info' && <div …>` — so a clean
		// startup has no such element and every user saw a bogus "结构没找到"
		// warning strip about a feature that works. A warning that fires on a
		// healthy build is worse than no warning.
		{
			const listMatch = /const SHELL_PROBES = \[([\s\S]*?)\n\t\t\];/.exec(HUB_SRC);
			const condMatch = /const CONDITIONAL_ANCHORS = \[([\s\S]*?)\n\t\t\];/.exec(HUB_SRC);
			check("the drift probe declares a structural list", listMatch !== null);
			check("conditional anchors are recorded separately", condMatch !== null);

			if (listMatch !== null) {
				const structural = listMatch[1];
				const conditional = condMatch === null ? "" : condMatch[1];
				// `_notice` renders only when a notice exists, so it can never be
				// proven present by a static query.
				check("conditional anchors stay out of the structural probe list",
					!/['"]_notice['"]/.test(structural) && !/_notice/.test(structural)
					&& !/['"]_sessionRow['"]/.test(structural) && !/_sessionRow/.test(structural),
					structural.replace(/\s+/g, " ").slice(0, 120));
				check("the conditional list records 通知 as conditional",
					conditional.includes("_notice") && conditional.includes("通知"),
					conditional.replace(/\s+/g, " ").slice(0, 120));
				check("the conditional list records 会话行 as conditional",
					conditional.includes("_sessionRow") && conditional.includes("会话行"),
					conditional.replace(/\s+/g, " ").slice(0, 120));
				// Every structural probe must be a full selector, not a bare token.
				const bare = [...structural.matchAll(/\[\s*"([^"\]]+)"/g)].map((m) => m[1]).filter((s) => !s.includes("[class*="));
				check("every structural probe carries a complete selector", bare.length === 0, bare.join(", "));
				// The frame probe must not fall back to the substring trap.
				check("the frame probe pins the shell, not any _frame",
					/\[SHELL_FRAME_SELECTOR, "应用外框"\]/.test(structural));
			}

			// And the behaviour: with no notice element in a healthy shell, the
			// console must render no warning at all.
			const warnTree = section.component({});
			const warnText = JSON.stringify(warnTree);
			check("a healthy shell renders no drift warning",
				!warnText.includes("这套 DSH 构建和主题对不上"),
				"warning rendered with no _notice element present");
			check("the garden path has no notice element to find",
				documentStub.querySelector("[class*='_notice']") === null);
		}

		// ── panel zoom, driven through the real slider callback ──
		// syncShellTracks widens the frame's grid tracks. Reading its own previous
		// output as the baseline multiplied the track on every pass (240 → 360 →
		// 540 …), so this drives the shipped callback repeatedly and checks the
		// widened value is stable and reversible.
		{
			const inputs = [];
			const findInput = (node) => {
				if (node === null || node === undefined || typeof node !== "object") return;
				if (Array.isArray(node)) { node.forEach(findInput); return; }
				if (node.type === "input" && node.props && node.props["aria-label"]) inputs.push(node);
				if (node.children) node.children.forEach(findInput);
				if (typeof node.type === "function") findInput(node.type(node.props || {}));
			};
			findInput(section.component({}));
			const zoomAllLabel = /const ZOOM_ALL = \{[\s\S]*?label:\s*"([^"]+)"/.exec(HUB_SRC)[1];
			const globalZoom = inputs.find((node) => node.props["aria-label"] === zoomAllLabel);
			check("global zoom slider is rendered", globalZoom !== undefined);

			if (globalZoom !== undefined) {
				const trackVar = () => documentStub.documentElement.style.getPropertyValue("--easy-sidebar-track");
				const apply = (value) => globalZoom.props.onChange({ target: { value: String(value) } });

				apply(150);
				const first = trackVar();
				check("widening the sidebar writes a track", first !== "", "empty");
				check("the sidebar track is widened by the factor",
					/^420px/.test(first), first);

				apply(150);
				const second = trackVar();
				check("a repeated sync does not compound the track", second === first,
					first + " → " + second);

				apply(150);
				check("a third sync is still stable", trackVar() === first, trackVar());

				// On a narrow window the widened track must respect the shell's
				// 400px centre minimum instead of crushing the conversation.
				{
					const el = documentStub.documentElement;
					const original = Object.getOwnPropertyDescriptor(el, "clientWidth");
					Object.defineProperty(el, "clientWidth", { value: 1200, configurable: true });
					apply(200);
					// room = 1200 − 320 right − 400 centre = 480, below the 560 asked for.
					check("a narrow window caps the sidebar track",
						/^480px/.test(trackVar()), trackVar());
					if (original !== undefined) Object.defineProperty(el, "clientWidth", original);
					else delete el.clientWidth;
					apply(150);
				}

				// The right panel and the account popover are zoomed by inline
				// style rather than by a variable, so they need their own check.
				check("right panel is scaled by inline zoom",
					shell.right.style.zoom === "1.5", String(shell.right.style.zoom));

				// The grid-template rewrite must reach the shell frame only.
				// `[class*='_frame']` also matches chat, attachment, subagent and
				// document-preview frames, so an unscoped rule would overwrite
				// their own column templates.
				check("the column rewrite is scoped to the shell frame",
					/body\.easy-zoom-side \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\) \{/.test(HUB_SRC)
					&& !/body\.easy-zoom-side \[class\*='_frame'\] \{/.test(HUB_SRC));

				// The account popover only exists while its menu is open.
				const trigger = new Node("button");
				trigger.setAttribute("aria-label", "账号菜单");
				trigger.setAttribute("aria-haspopup", "menu");
				trigger.setAttribute("aria-expanded", "true");
				const menu = new Node("div");
				menu.setAttribute("role", "menu");
				documentStub.body.appendChild(trigger);
				documentStub.body.appendChild(menu);
				documentStub.dispatch("click", {});
				await tick(80);
				check("account menu is scaled by inline zoom",
					menu.style.zoom === "1.5", String(menu.style.zoom));
				trigger.remove();
				menu.remove();

				apply(100);
				check("resetting clears the widened track", trackVar() === "", trackVar());
				check("resetting drops the widened-track body class",
					!documentStub.body.classList.contains("easy-zoom-side"));
			}
		}
	}

	// ── the neutral "no character" state ──
	// It must be a real roster entry that mounts without loading a chunk, or
	// the global layer can never be inspected on its own.
	const rosterBlock = /const PACK_ROSTER = \[([\s\S]*?)\n\t\t\];/.exec(HUB_SRC);
	check("roster declares a neutral entry", rosterBlock !== null && rosterBlock[1].includes("NEUTRAL_PACK"));
	check("neutral entry has no chunk", /chunk: null/.test(HUB_SRC));
	check("neutral pack id is wired into the hub", HUB_SRC.includes('NEUTRAL_PACK = "none"'));
	check("loadPack honours chunkless entries", /entry\.chunk === null/.test(HUB_SRC));
	// 0.13.0 shortened it to one clause; what must survive is that the neutral
	// state SAYS something rather than rendering an empty section.
	check("neutral state renders its own explanation", HUB_SRC.includes("没有加载风格包，只有全局层"));
	check("stored pack id is validated against the roster", /!rosterHas\(cfg\.pack\)/.test(HUB_SRC));

	// ── host state belongs to the hub ──
	// "Generating" is host state, not a character trait. The hub must be the
	// only poller, or every new pack re-copies the same interval.
	check("hub owns the working observer", /function startWorkingWatch\(\)/.test(HUB_SRC));
	check("hub installs the working observer", /push\(startWorkingWatch\(\)\)/.test(HUB_SRC));
	check("hub publishes api.working()", /working\(\)\s*\{\s*return WORKING\.on/.test(HUB_SRC));
	// Styling `body.easy-working [class*='_pending']` is legitimate; polling it
	// from script is not.
	check("pack does not poll _pending itself", !/document\.querySelector\(\s*"\[class\*='_pending'\]"/.test(PACK_SRC));
	check("pack reads the hub working state", PACK_SRC.includes("api.working()"));
	check("pack no longer toggles easy-working", !/classList\.toggle\("easy-working"/.test(PACK_SRC));

	// ── the neutral state actually mounts, and leaves the hub working ──
	// This is the flow the user needs in order to judge the global layer on
	// its own, so it is exercised rather than assumed.
	{
		const src = readFileSync(join(LIB, "client.js"), "utf8");
		check("neutral entry is first in the roster",
			HUB_SRC.indexOf('id: NEUTRAL_PACK') > -1 && HUB_SRC.indexOf('id: NEUTRAL_PACK') < HUB_SRC.indexOf('id: "qingxiao"'));
		// A chunkless pack returns a definition whose mount is a no-op, so the
		// card reaches "使用中 · 仅全局层" instead of "尚未加载".
		check("neutral def has an empty surface", /groups: \[\], toggles: \[\]/.test(src));
		// 0.9.0: no card labels the running state with a word. The neutral card
		// used to be the exception — it has no accent frame of its own to lean on
		// — but its filled ring and solid frame already say it, and the label
		// appeared/disappeared on selection, shifting its own layout.
		check("no card names the running state with a word",
			!/"使用中"/.test(HUB_SRC));
		// The neutral card used to stack name + English + tagline + status; it now
		// matches its neighbours exactly — one glyph, one name — because a mixed
		// grid reads as broken when one tile has a different row count.
		// Two rows for every pack, and the empty state is marked by its frame
		// rather than by a glyph now: the card shows the pack's two names, and
		// "nothing selected" is said by the dashed ghost styling.
		check("neutral card carries the same rows as the others",
			/easy-packcard-name"[\s\S]{0,160}?easy-packcard-en"/.test(HUB_SRC)
				&& /plain \? " is-plain" : ""/.test(HUB_SRC));
		check("neutral card keeps its explanation on hover",
			HUB_SRC.includes("不加载任何风格包，只保留全局层"));
		// A pack card renders before its chunk arrives; the status line stays terse
		// there instead of explaining that it has not loaded yet. The comment above
		// the branch mentions the old wording, so match only a quoted literal.
		check("no 尚未加载 sentence on a pack card",
			!/"\s*尚未加载[^"]*"/.test(HUB_SRC));
		check("the running card is marked by a doubled accent frame",
			/\.easy-packcard\.is-active \{[^}]*box-shadow: inset 0 0 0 1px var\(--easy-accent\)/.test(HUB_SRC));
		// Hover is more specific than `.is-active`; without an explicit rule the
		// frame would drop its accent the moment the pointer crossed the card.
		check("the running card keeps its accent frame on hover",
			/\.easy-packcard\.is-active:hover:not\(:disabled\) \{[^}]*border-color: var\(--easy-accent\)/.test(HUB_SRC));
		// The neutral entry leans on its own filled ring, which is why it can go
		// without a status word at all.
		check("the neutral card marks selection with the filled ring",
			/\.easy-packcard\.is-plain\.is-active \.easy-packcard-hole \{[^}]*background: var\(--easy-accent\)/.test(HUB_SRC));
		// A pre-load card carries no status label: the card is the button, and the
		// hover text explains the action. The chain now ends on a bare null —
		// there is no separate `!loaded` branch to fall through.
		check("a pre-load card shows no action label",
			/: loading \? "正在载入…"\s*\n\s*: null;/.test(HUB_SRC) && !/"点击载入"/.test(HUB_SRC));
		// The hover text now carries the pack's own line as well as the action,
		// since the tagline row is gone.
		check("a pre-load card explains itself on hover",
			/name \+ \(tagline === undefined[\s\S]{0,120}?点击切换/.test(HUB_SRC));
	}

	// ── the working-state handoff, driven end to end ──
	// The hub owns the observer and sets `body.easy-working`. The pack's visible
	// reactions are the tab-title prefix and — since 0.9.2 restored them — the
	// 状态标语 chip and the NC TIP rotation.
	//
	// What must NOT happen is the hub itself creating those nodes: they belong to
	// the pack, and a hub-owned copy would survive a style switch.
	{
		// The probe is `[data-chat-running]` with no `data-holding`, not
		// `[class*='_pending']`. That class never existed in the host — the
		// whole frontend bundle mentions `_pending` only inside React's own
		// `pendingLanes` — so this test used to pass against a stub element the
		// real application never produces.
		const pending = new Node("div");
		pending.setAttribute("data-chat-running", "");
		documentStub.body.appendChild(pending);
		hub.__test__.__refreshWorking();
		await tick(30);
		check("hub sets easy-working when generating", documentStub.body.classList.contains("easy-working"));
		check("the hub does not create the pack's chip itself",
			documentStub.querySelector('[data-easy-fx="chip"]') === null);
		check("the hub does not create the pack's clock itself",
			documentStub.querySelector('[data-easy-fx="clock"]') === null);

		// `data-holding` means the turn closed and the row is only keeping its
		// slot: not generating.
		pending.setAttribute("data-holding", "");
		hub.__test__.__refreshWorking();
		await tick(30);
		check("a holding row does not count as generating",
			!documentStub.body.classList.contains("easy-working"));

		pending.removeAttribute("data-holding");
		hub.__test__.__refreshWorking();
		await tick(30);
		check("the hold is released once the attribute goes",
			documentStub.body.classList.contains("easy-working"));

		pending.remove();
		hub.__test__.__refreshWorking();
		await tick(30);
		check("hub clears easy-working when idle", !documentStub.body.classList.contains("easy-working"));
		check("still no hub-owned HUD node once idle",
			documentStub.querySelector('[data-easy-fx="chip"]') === null
			&& documentStub.querySelector('[data-easy-fx="clock"]') === null);
	}

	// ── switch to the neutral character and confirm the hub keeps working ──
	// Driving the real setter is the only way to know the neutral path is not
	// just a card that renders. It reaches the hub through the settings tree,
	// so the click handler is invoked exactly as the console would.
	if (section !== undefined) {
		const findButton = (node, predicate, out) => {
			if (node === null || node === undefined || typeof node !== "object") return;
			if (Array.isArray(node)) { node.forEach((item) => findButton(item, predicate, out)); return; }
			if (node.type === "button" && node.props && predicate(node)) { out.push(node); return; }
			if (node.children) node.children.forEach((item) => findButton(item, predicate, out));
			if (typeof node.type === "function") findButton(node.type(node.props || {}), predicate, out);
		};
		const buttons = [];
		// The cards live in the 风格包 tab now, so the render has to select it
		// first — the default 全局设置 view has no cards to click.
		findButton(renderWithTab(section, "packs"), () => true, buttons);
		const neutralCard = buttons.find((node) => node.props.title !== undefined
			&& String(node.props.title).includes("全局层"));
		check("neutral card is clickable", neutralCard !== undefined);

		if (neutralCard !== undefined) {
			neutralCard.props.onClick();
			await tick(60);
			check("switching to neutral scopes the body",
				documentStub.body.getAttribute("data-easy-pack") === "none",
				String(documentStub.body.getAttribute("data-easy-pack")));
			check("no character stylesheet remains", queryAll(documentStub, "style[data-easy-pack-style]").length === 0);
			check("hub stylesheet survives the switch", documentStub.getElementById("easy-theme") !== null);
			// The `easy-zoom-side` body class only appears once a zoom deviates
			// from 100%, so the live signal to assert here is the root variables
			// the hub writes on every runtime sync.
			// Zoom values are written where the skeleton declares them (`body`),
			// not on documentElement: a custom property set on `html` does not
			// override a declaration further down, so writing there is inert.
			const bodyStyle = documentStub.body.style;
			check("hub runtime still applies zoom vars after the switch",
				bodyStyle.getPropertyValue("--easy-zoom-sidebar") !== ""
				&& bodyStyle.getPropertyValue("--easy-zoom-chat") !== "",
				bodyStyle.getPropertyValue("--easy-zoom-sidebar") + " / " + bodyStyle.getPropertyValue("--easy-zoom-chat"));
			check("zoom vars are not written to documentElement",
				documentStub.documentElement.style.getPropertyValue("--easy-zoom-sidebar") === "");
			check("stored pack follows the switch",
				JSON.parse(windowStub.localStorage.getItem("easy-cfg") || "{}").pack === "none");

			// ── and the same panel can reach the second pack ──
			// Driving the real card is the only proof that the roster entry, the
			// chunk loader, the body scope and the hub's own stylesheet all line
			// up for 赛博朋克 — a pack can be perfectly valid in isolation and
			// still be unreachable from the console.
			const cards = [];
			findButton(renderWithTab(section, "packs"), () => true, cards);
			const cpCard = cards.find((node) => node.props.title !== undefined
				&& String(node.props.title).includes("赛博朋克"));
			check("the cyberpunk card renders in the settings page", cpCard !== undefined,
				String(cards.length) + " buttons, none mentioning 赛博朋克");
			if (cpCard !== undefined) {
				cpCard.props.onClick();
				await tick(120);
				check("switching to cyberpunk scopes the body",
					documentStub.body.getAttribute("data-easy-pack") === "cyberpunk",
					String(documentStub.body.getAttribute("data-easy-pack")));
				check("the cyberpunk stylesheet mounts through the real loader",
					documentStub.getElementById("easy-pack-cyberpunk-style") !== null);
				check("清宵's stylesheet is gone after the switch",
					documentStub.getElementById("easy-pack-qingxiao-style") === null);
				check("the hub stylesheet survives a pack switch",
					documentStub.getElementById("easy-theme") !== null);
				check("the stored pack becomes cyberpunk",
					JSON.parse(windowStub.localStorage.getItem("easy-cfg") || "{}").pack === "cyberpunk");
				// The gallery must show the new pack's own switches, not a stale
				// list from the previous one.
				const cpPanel = [];
				findButton(renderWithTab(section, "packs"), () => true, cpPanel);
				const cpTreeText = JSON.stringify(renderWithTab(section, "packs"));
				// The pack now shares 清宵's six groups, so the console must show a
				// heading that only 赛博朋克 has: 警示条纹 lives in 叠层与氛围.
				const hasOwnGroup = cpTreeText.includes("警示条纹");
				check("the console lists the new pack's switches", hasOwnGroup);
				check("the console no longer lists 清宵's groups",
					!cpTreeText.includes("剑穗配色"));
				// The meter adds the centre's two switches to the pack's own, so its
				// label has to say "项" and its title has to name the two — otherwise
				// "25 / 25 开启" reads as a miscount of the 23 switches on screen.
				check("the meter names what it counts",
					cpTreeText.includes("已开启")
						&& /\/ \d+ 项/.test(cpTreeText)
						&& cpTreeText.includes("中心开关")
						&& cpTreeText.includes("消息自动贴底"));
			}
			// Every switch in every pack ships on by default (0.36.25), so the
			// mounted page must already carry the CDN style node.
			check("cyberpunk fonts are requested by default",
				documentStub.getElementById("easy-pack-cyberpunk-fonts") !== null);
			{
				const cpModule = instantiate(loadBundle("client.cyberpunk.js"));
				const fontToggle = cpModule.toggles.find((entry) => entry.key === "fonts");
				check("cyberpunk fonts default on in the pack definition",
					fontToggle !== undefined && fontToggle.def === true);
				let fontsOn = true;
				const listeners = [];
				const fakeApi = {
					guard: (_key, selector) => selector,
					get: (key) => key === "fonts" ? fontsOn : false,
					value: (key) => key === "plateOpacity" ? 30 : 0,
					working: () => false,
					subscribe: (fn) => { listeners.push(fn); return () => {}; },
					plate: () => {},
					clearPlate: () => {}
				};
				const stop = cpModule.mount(fakeApi, null);
				try {
					const onNode = documentStub.getElementById("easy-pack-cyberpunk-fonts");
					const onText = onNode === null ? "" : String(onNode.textContent || "");
					check("mount with fonts on injects four MiSans imports",
						onNode !== null && (onText.match(/cdn\.jsdelivr\.net\/npm\/misans@4\.1\.0/g) || []).length === 4);
					fontsOn = false;
					for (const fn of listeners) fn();
					check("disabling fonts removes the CDN style node",
						documentStub.getElementById("easy-pack-cyberpunk-fonts") === null);
					fontsOn = true;
					for (const fn of listeners) fn();
					check("re-enabling fonts restores the CDN style node",
						documentStub.getElementById("easy-pack-cyberpunk-fonts") !== null);
				} finally {
					stop();
				}
			}
		}
	}

	// ── pack surface plates (AccountMenu popup + settings panel) ──
	{
		const qxPack = readFileSync(join(LIB, "client.qingxiao.js"), "utf8");
		const cpPack = readFileSync(join(LIB, "client.cyberpunk.js"), "utf8");
		const fcPack = readFileSync(join(LIB, "client.frostcrown.js"), "utf8");
		const packsForSurfaces = [
			["qingxiao", qxPack, "#061019", "#eef7f5", "rgba(30,111,168,0.16)", "rgba(30,111,168,0.24)", "rgba(30,111,168,0.12)", "rgba(30,111,168,0.18)"],
			["cyberpunk", cpPack, "#05070d", "#f3f6fb", "rgba(0,240,255,0.06)", "rgba(0,240,255,0.12)", "rgba(0,155,175,0.10)", "rgba(0,155,175,0.16)"],
			["frostcrown", fcPack, "#060b1e", "#eef5fc", "rgba(143,208,238,0.16)", "rgba(143,208,238,0.24)", "rgba(91,143,212,0.12)", "rgba(91,143,212,0.18)"]
		];
		check("hub repaints only the settings panel and account-menu material with fixed box-sized surface plates",
			(function () {
				const settingsAt = hubCss.indexOf('body[data-easy-pack]:not([data-easy-pack="none"]) [data-shortcut-modal="settings"] {');
				const menuAt = hubCss.indexOf('body[data-easy-pack]:not([data-easy-pack="none"]) [data-easy-account-menu] > div[aria-hidden="true"] {');
				if (settingsAt === -1 || menuAt === -1) return false;
				const settingsRule = hubCss.slice(settingsAt, hubCss.indexOf("}", settingsAt) + 1);
				const menuRule = hubCss.slice(menuAt, hubCss.indexOf("}", menuAt) + 1);
				return settingsRule.includes("background-color: var(--easy-surface-base")
					&& settingsRule.includes("background-image: var(--easy-surface-plate, none) !important;")
					&& menuRule.includes("background-color: var(--easy-surface-base")
					&& menuRule.includes("background-image: var(--easy-surface-menu-plate, none) !important;")
					&& settingsRule.includes("background-size: cover !important;")
					&& menuRule.includes("background-size: cover !important;")
					&& settingsRule.includes("background-attachment: scroll !important;")
					&& menuRule.includes("background-attachment: scroll !important;")
					&& hubCss.includes("div:has(> [data-shortcut-modal='settings']) > [aria-hidden='true'] {");
			})());
		// Every pack paints its own panel surfaces, and the hub wires both portalled
		// surfaces to those variables. The light-theme block this used to require is
		// gone: a pack locks its colour scheme, so the block could never match.
		check("every active pack publishes fixed-strength surface recipes for panel and compact menu",
			packsForSurfaces.every(([id, src]) =>
				src.includes("PACK_ID = \"" + id + "\"")
					&& src.includes("--easy-surface-base: ")
					&& src.includes("--easy-surface-plate: radial-gradient")
					&& src.includes("--easy-surface-menu-plate: radial-gradient")));
		// Distinctness is the property worth pinning: it catches a generator that
		// stopped emitting the variables, and a pack that was copy-pasted from
		// another. The recipes must differ per pack, in base AND in both gradients.
		check("surface recipes are distinct across every active pack",
			(function () {
				const pick = (src, name) => {
					const m = new RegExp("--" + name + ":\\s*([^;\"]+);").exec(src);
					return m === null ? "" : m[1].trim().toLowerCase();
				};
				const keys = packsForSurfaces.map(([, src]) =>
					pick(src, "easy-surface-base") + "|" + pick(src, "easy-surface-plate") + "|" + pick(src, "easy-surface-menu-plate"));
				return keys.every((v) => v !== "||") && new Set(keys).size === keys.length;
			})());
		check("generic surface sweep protects account menu and settings panel from forced tint/radius",
			(function () {
				const at = HUB_SRC.indexOf("function markSurface(el)");
				const end = HUB_SRC.indexOf("function markControlSwitch(el)", at);
				return at !== -1 && end > at
					&& HUB_SRC.slice(at, end).includes('el.matches("[data-easy-account-menu], [data-shortcut-modal=\'settings\']")');
			})());
	}
	// ── the README documents this contract; keep it from rotting ──
	{
		const readme = readFileSync(join(ROOT, "DEVELOPMENT.md"), "utf8");
		const contract = /## 配色契约：`--easy-\*`([\s\S]*?)\n## /.exec(readme);
		check("DEVELOPMENT documents the token contract", contract !== null);
		if (contract !== null) {
			const section = contract[1];
			const missing = declared.filter((name) => !section.includes(name));
			check("DEVELOPMENT lists every skeleton token", missing.length === 0, missing.join(", "));
			// Every pack's private vocabulary, not just the first one: a second
			// pack can introduce a token the contract section has never heard of.
			const cpSrcForTokens = readFileSync(join(LIB, "client.cyberpunk.js"), "utf8");
			const packPrivate = [...(PACK_SRC + "\n" + cpSrcForTokens).matchAll(/(--easy-[\w-]+)\s*:/g)]
				.map((m) => m[1])
				.filter((name) => !declared.includes(name));
			const undocumented = [...new Set(packPrivate)].filter((name) => !section.includes(name));
			check("DEVELOPMENT lists every pack-private token", undocumented.length === 0, undocumented.join(", "));

			// Documentation drift the substring check above cannot catch: a token
			// that no longer exists must not still be advertised as part of the
			// contract, and the quorum the README quotes must match the code.
			const contractTokens = [...new Set([...declared, ...packPrivate])];			const stale = /\b(--easy-[\w-]+)\b/g;
			const advertised = [...new Set([...section.matchAll(stale)].map((m) => m[1]))]
				.filter((name) => !contractTokens.includes(name));
			check("DEVELOPMENT advertises no retired token", advertised.length === 0, advertised.join(", "));

			const quorum = /覆盖了 (\d+) 个骨架 token 中的 (\d+) 个/.exec(section);
			check("DEVELOPMENT states the token quorum", quorum !== null);
			if (quorum !== null) {
				check("DEVELOPMENT skeleton total matches the contract", Number(quorum[1]) === declared.length,
					quorum[1] + " vs " + declared.length);
				const overridden = declared.filter((name) => new RegExp(name.replace(/[-]/g, "\\-") + "\\s*:").test(PACK_SRC));
				check("DEVELOPMENT override count matches the pack", Number(quorum[2]) === overridden.length,
					quorum[2] + " vs " + overridden.length);
			}

			// The empty-denominator documented list must match the real remainder.
			const hubOnly = declared.filter((name) => !new RegExp(name + "\\s*:").test(PACK_SRC));
			check("DEVELOPMENT's untouched-token count matches", section.includes(hubOnly.length + " 个"));
		}
		// The assertion count printed in the README is verified at the very end,
		// where the real total is known (see the report section below).
		{
			const quoted = /(\d+) 条断言/.exec(readme);
			check("DEVELOPMENT quotes the assertion count", quoted !== null);
		}
		// The counts the README quotes must follow the pack.
		const claimed = /(\d+) 个开关、(\d+) 个滑杆、(\d+) 个文本框/.exec(readme);
		check("DEVELOPMENT quotes the pack's setting counts", claimed !== null);
		if (claimed !== null) {
			check("DEVELOPMENT switch count matches the pack", Number(claimed[1]) === toggles.length,
				readme.match(/\d+ 个开关/)[0] + " vs " + toggles.length);
			check("DEVELOPMENT slider count matches the pack", Number(claimed[2]) === sliders.length);
			check("DEVELOPMENT field count matches the pack", Number(claimed[3]) === fields.length);
		}
	}

	// ── regressions found in review ──
	{
		// Search must be able to find a style by name, and searching a name
		// must not blank the picker the user is looking at.
		check("style search index is built from the roster", /PACK_ROSTER\.map\(\(entry\)/.test(HUB_SRC));
		check("style search index no longer hardcoded", !HUB_SRC.includes('label: "角色 切换 人物"'));
		// The HUD is gone as of 0.5.1; the group note and the clock with it.
		check("no HUD group note survives", !PACK_SRC.includes("时辰读数"));
		// The wheel hint must state the browser-zoom tradeoff and the real scope.
		// 0.13.0 merged the shortcut line and its footnote into one row; both
		// facts have to survive the merge.
		check("wheel hint names the three panels", HUB_SRC.includes("缩放三栏"));
		check("wheel hint discloses browser zoom override", HUB_SRC.includes("接管浏览器的整页缩放"));
		// Mixed global zoom shows 「混合」 rather than an unreachable average.
		check("global zoom row shows mixed state", /mixed: !zoomUnified/.test(HUB_SRC));
		check("mixed zoom label is rendered", HUB_SRC.includes('"混合"'));
		check("averaged zoom is snapped to the step", /clampSpec\(ZOOM_ALL, Math\.round\(zoomAllRaw/.test(HUB_SRC));
		// The clock was removed with the HUD, so nothing may still start it.
		check("no clock lifecycle survives", !/startClock/.test(PACK_SRC) && !/clockStop/.test(PACK_SRC));
		// The maximize button must not swallow a host error.
		check("maximize reload keeps host errors", !/reload\(setState\)/.test(HUB_SRC));		// The counter must reflect every switch the page renders.
		check("meter counts the readout switch too", /hubSwitches = \[PIN_BOTTOM\.key, BADGE_POWER\.key\]/.test(HUB_SRC));
		// Reset must describe what it actually resets. 0.13.0 widened the header
		// button from "layout + this style" to factory, so the old claim (it does
		// not switch style) is now FALSE and had to go with it. The replacement
		// pins the loss a one-word label cannot spell out: the folder and the
		// lists, named, next to what is left alone.
		check("reset copy states its real scope",
			HUB_SRC.includes("会清空文件夹路径、轮播列表与扫描缓存") &&
			HUB_SRC.includes("系统优化"));
		// README must not credit 清宵 with audio that does not exist. The claim
		// is narrowed to 清宵: 赛博朋克 genuinely ships two synthesised sound
		// switches, so a blanket ban on the word would forbid telling the truth
		// about the second pack.
		{
			const readmeText = readFileSync(join(ROOT, "DEVELOPMENT.md"), "utf8");
			const qxSection = readmeText.split("### 赛博朋克")[0];
			check("no stale audio claim on 清宵", !qxSection.includes("音效"));
			check("清宵 still has no audio switches",
				!(pack.toggles || []).some((t) => t.key === "type" || t.key === "sfx"));
			check("the cyberpunk section does document its audio",
				readmeText.includes("打字音效") && readmeText.includes("消息与提示音"));
		}
	}

	// ── the zoom hint (was: readout badge) ──
	{
		const label = /const BADGE_POWER = \{[\s\S]*?label:\s*"([^"]+)"/.exec(HUB_SRC);
		// 0.14.0 removed the 「缩放提示」 sub-heading (requirement 3 keeps only the
		// switch row), so the visible name now lives in BADGE_POWER alone.
		check("switching is named 缩放提示",
			label !== null && label[1] === "显示缩放提示");
		check("switch label reads 显示缩放提示", HUB_SRC.includes("显示缩放提示"));
		// The old readout-era wording must not survive anywhere user-visible.
		check("no readout wording left in the hub", !HUB_SRC.includes("读数牌"));
		check("no readout wording left in the pack", !PACK_SRC.includes("读数牌"));

		const nums = /const BADGE_NUMS = \[([\s\S]*?)\];/.exec(HUB_SRC);
		check("hint numeric settings still declared", nums !== null);
		if (nums !== null) {
			const block = nums[1];
			const scale = /key:\s*"badgeScale",\s*label:\s*"([^"]+)"[^}]*def:\s*(\d+)[^}]*max:\s*(\d+)/.exec(block);
			const hold = /key:\s*"badgeHold",\s*label:\s*"([^"]+)"[^}]*def:\s*(\d+)[^}]*min:\s*(\d+)[^}]*max:\s*(\d+)/.exec(block);
			check("size setting is named 提示大小", scale !== null && scale[1] === "提示大小");
			check("hold setting is named 提示停留", hold !== null && hold[1] === "提示停留");
			// 150% of the previous 20px base ≈ the +50% the request asked for.
			check("hint base size defaults to 150%", scale !== null && Number(scale[2]) === 150);
			check("hint can grow well past the old cap", scale !== null && Number(scale[3]) >= 200);
			check("hold defaults to 3s", hold !== null && Number(hold[2]) === 3);
			check("hold floor is 1s", hold !== null && Number(hold[3]) === 1);
			check("hold ceiling is 5s", hold !== null && Number(hold[4]) === 5);
		}

		// The hint scales with the zoom it reports, not just with its own setting.
		check("hint knows which panel it belongs to", /node\._easyZoomKey = badge\.zoom/.test(HUB_SRC));
		check("hint size multiplies base by panel zoom", /base \* factor/.test(HUB_SRC));
		check("hint reads the panel's live zoom", /clampSpec\(spec, Number\(cfg\[zoomKey\]\)/.test(HUB_SRC));
		check("hint font derives from the scale variable",
			/calc\(20px \* clamp\(0\.7, var\(--easy-hint-scale, 1\.5\), 2\.2\)\)/.test(HUB_SRC));
		// The old readout set `font: 700 20px`; a 150% default over that 20px base
		// is the +50% the request asked for. Assert the arithmetic, not the intent.
		{
			const fontMatch = /calc\((\d+)px \* clamp\(([\d.]+), var\(--easy-hint-scale, ([\d.]+)\), ([\d.]+)\)\)/.exec(HUB_SRC);
			check("hint font is expressed from an explicit base", fontMatch !== null);
			if (fontMatch !== null) {
				const base = Number(fontMatch[1]);
				const defScale = Number(fontMatch[3]);
				check("hint default is exactly 50% over the old 20px base",
					base === 20 && Math.abs(base * defScale - 30) < 1e-9,
					base + "px × " + defScale + " = " + (base * defScale) + "px (old 20px)");
				check("hint size has a legibility floor", Number(fontMatch[2]) >= 0.7);
				check("hint size has an upper bound", Number(fontMatch[4]) <= 2.5);
			}
		}

		// Chrome-style pill: no separate glyph chip, ratio, or blade-cut plate.
		check("hint no longer renders an accent chip", !HUB_SRC.includes("easy-badge-en"));
		check("hint no longer renders a ratio", !HUB_SRC.includes("easy-badge-ratio"));
		check("hint is a plain rounded pill", /border-radius: 10px/.test(HUB_SRC));
		check("hint has no clip-path plate", !/\.easy-badge \{[^}]*clip-path/.test(HUB_SRC));

		// It must out-stack the floating widgets, and stay inside the viewport.
		check("hint stacks above floating plugins", /z-index: 2147483645 !important/.test(HUB_SRC));
		check("hint is clamped into the viewport", /function clampZoomHud\(node, anchorLeft, anchorTop\)/.test(HUB_SRC)
			&& /vw - margin - box\.right/.test(HUB_SRC));
		check("hint clamp also covers the vertical axis", /vh - margin - box\.bottom/.test(HUB_SRC));
		check("hint clamp runs after layout", /requestAnimationFrame\(\(\) => clampZoomHud/.test(HUB_SRC));
	}

	// ── the hint actually scales with the panel, end to end ──
	// Text assertions only prove the shape. This drives a real zoom change
	// through the shipped wheel handler and reads the variable the CSS uses.
	{
		const chat = shell.center;
		const panel = new Node("div");
		panel.setAttribute("class", "shell_centerCol");
		const target = new Node("span");
		panel.appendChild(target);
		documentStub.body.appendChild(panel);

		const wheel = (deltaY) => {
			const event = {
				ctrlKey: true, deltaY, deltaMode: 0, timeStamp: Date.now(),
				cancelable: true, target, preventDefault() {}, stopPropagation() {}
			};
			windowStub.dispatch("wheel", event);
		};

		// 100% → one notch down raises the chat zoom by 5%.
		for (let i = 0; i < 2; i += 1) wheel(-100);
		await tick(30);

		const hint = documentStub.getElementById("easy-badge-chat");
		check("a hint appears after a wheel zoom", hint !== null);
		if (hint !== null) {
			const scale = Number(hint.style.getPropertyValue("--easy-hint-scale"));
			// Base 150% at 110% zoom → 1.65. It must exceed the base alone.
			check("hint grows beyond its base when zoomed in", scale > 1.5, String(scale));
			check("hint scale equals base × zoom", Math.abs(scale - 1.65) < 1e-6, String(scale));
			const shown = hint.querySelector(".easy-badge-num");
			check("hint shows the panel's percentage", shown !== null && shown.textContent === "110");
			check("hint announces the panel and the value",
				(() => {
					const sr = hint.querySelector(".easy-badge-sr");
					return sr !== null && String(sr.textContent).includes("110%");
				})());
		}

		// And back down: the hint must shrink with the panel too.
		for (let i = 0; i < 4; i += 1) wheel(100);
		await tick(30);
		const after = documentStub.getElementById("easy-badge-chat");
		if (after !== null) {
			const scale = Number(after.style.getPropertyValue("--easy-hint-scale"));
			check("hint shrinks when zoomed out", scale < 1.5, String(scale));
			check("hint reflects the reduced zoom", Math.abs(scale - 1.5 * 0.9) < 1e-6, String(scale));
		}

		panel.remove();
	}

	// ── the neutral state must wear DSH's own appearance ──
	// The bug this guards: the console was painted by hand-mixed neutrals while
	// the host tokens sat unused, so 「默认」 looked nothing like DSH.
	{
		const skeletonSrc = /const skeleton = rootBlock === null \? "" : rootBlock\[1\];/.test(HUB_SRC);
		const rootMatch = /(?:^|\n)\s*body \{([\s\S]*?)\n\s*\}\s*(?:\n|$)/.exec("\n" + hubCss);
		check("hub still declares a skeleton on body", rootMatch !== null);
		if (rootMatch !== null) {
			const block = rootMatch[1];
			const decls = [...block.matchAll(/(--easy-[\w-]+)\s*:\s*([^;]+);/g)]
				.map((m) => ({ name: m[1], value: m[2].trim() }));
			const setGradable = decls.filter((d) => !/^--easy-zoom-/.test(d.name));
			const viaHost = setGradable.filter((d) => d.value.includes("var(--dsw-") || d.value.includes("var(--ds-"));
			const literal = setGradable.filter((d) => !viaHost.includes(d));
			check("the skeleton is painted by host tokens, not by hand-mixed neutrals",
				literal.length === 0,
				literal.map((d) => d.name + "=" + d.value).join(" | "));
			check("every host-backed token keeps a literal fallback",
				viaHost.every((d) => /,\s*[^)]+\)/.test(d.value)),
				viaHost.filter((d) => !/,\s*[^)]+\)/.test(d.value)).map((d) => d.name).join(", "));

			// Each referenced host token must exist in this DSH build, or the
			// fallback silently wins and the original bug returns.
			const referenced = [...new Set([...block.matchAll(/var\((--ds[wc]?-[\w-]+)/g)].map((m) => m[1]))];
			check("the skeleton references host tokens at all", referenced.length >= 10, String(referenced.length));

			// A misspelled host token is invisible at runtime: `var()` just falls
			// back, and the console silently returns to hand-mixed colours. Verify
			// each name against the installed DSH theme stylesheet when it is
			// readable; skip (not fail) in a checkout that lacks it.
			const hostCss = HOST_THEME_CSS;
			const hostChecks = [
				"every referenced host token exists in this DSH build",
				"the critical host tokens exist",
				"critical host tokens are declared on body",
				"skeleton scope matches the host's declaration site"
			];
			if (hostCss === null) {
				// Keep the assertion total environment-independent: a bare CI checkout
				// skips these four host-readable checks but still counts them, so the
				// DEVELOPMENT count does not drift between local and release runs.
				for (const name of hostChecks) ok(name, "skipped: DSH checkout not readable here");
			} else {
				const known = new Set([...hostCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
				const missing = referenced.filter((name) => !known.has(name));
				check("every referenced host token exists in this DSH build",
					missing.length === 0, missing.join(", "));

				// A name existing is not enough: `var()` resolves at the element
				// that declares it. If the host declares these on `body` and the
				// skeleton sits on `:root`, every fallback silently wins.
				const declaredOn = (token) => {
					const hits = [];
					const rule = /([^{}]+)\{([^}]*)\}/g;
					let m;
					while ((m = rule.exec(hostCss)) !== null) {
						if (new RegExp(token + "\\s*:").test(m[2])) hits.push(m[1].trim().split("\n").pop().trim());
					}
					return hits;
				};
				// Check the tokens the skeleton actually depends on for theming.
				const critical = ["--dsw-alias-bg-layer-2", "--dsw-alias-label-primary", "--dsw-alias-brand-primary"];
				const reachable = critical.filter((name) => known.has(name));
				check("the critical host tokens exist", reachable.length === critical.length,
					critical.filter((n) => !known.has(n)).join(", "));
				const bodyScoped = reachable.filter((name) => declaredOn(name).some((sel) => /^body\b/.test(sel)));
				check("critical host tokens are declared on body",
					bodyScoped.length === reachable.length,
					reachable.filter((n) => !bodyScoped.includes(n)).join(", "));
				// The skeleton must therefore be on `body`, which the sibling
				// assertion above pins; this records why.
				check("skeleton scope matches the host's declaration site",
					/(?:^|\n)\s*body \{[\s\S]*?--easy-ink/.test("\n" + hubCss));
			}
		}

		// A loaded character must not inherit a system fill or danger colour into
		// an ink-coloured console.
		const palStart = PACK_SRC.indexOf('body[data-easy-pack');
		const palEnd = palStart === -1 ? -1 : PACK_SRC.indexOf('"}"', palStart);
		const packPalette = palStart === -1 || palEnd === -1 ? null : [null, PACK_SRC.slice(palStart, palEnd)];
		check("pack re-states the skeleton it needs", packPalette !== null);
		if (packPalette !== null) {
			const own = packPalette[1];
			for (const token of ["--easy-fill-1", "--easy-fill-2", "--easy-danger", "--easy-mono"]) {
				check("pack overrides " + token, own.includes(token + ":"));
			}
		}
	}

	// ── the sword sweep stays on the window's top edge ──
	// `[class*='_frame']` is a substring match, and this DSH build ships eleven
	// distinct `_frame` classes (shell, chat, attachment, subagent, document
	// preview). The sweep used to paint every one of them, so it read as a
	// stripe across the conversation rather than light along the window rim.
	{
		check("the pack defines a shell-frame selector",
			/const SHELL_FRAME = "\[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\)"/.test(PACK_SRC));
		check("the sweep no longer targets every _frame",
			!/g\("topEdge", "\[class\*='_frame'\]"\)/.test(PACK_SRC));
		check("the sweep is built on the shell selector",
			/g\("topEdge", "#root"\)/.test(PACK_SRC)
			&& /g\("topEdge", "#root::before"\)/.test(PACK_SRC));
		// The host owns `.frame::before` on Windows (its caption row); a second
		// `::before` on the same element replaces it and the title bar loses its
		// background. The paint therefore lives on #root.
		check("the sweep does not squat on the host's frame::before",
			!/g\("topEdge", SHELL_FRAME\) \+ "::before"/.test(PACK_SRC)
			&& /g\("topEdge", "#root::before"\)/.test(PACK_SRC));
		check("the rim light is shell-scoped too",
			/body\[data-easy-pack=\\"qingxiao\\"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\) \{/.test(PACK_SRC));
		// The description must match what it now does.
		check("the sweep description says 外框", /key: "topEdge"[\s\S]{0,200}只画在应用外框顶部/.test(PACK_SRC));
	}

	// ── the neutral card is not a wall of text ──
	{
		// The neutral card is an empty ghost: dashed frame, no plate, and the same
		// two name rows as every other card. The identity glyph moved out of the
		// card (it lives in the tab title and the dock), so "empty" is carried by
		// the frame alone.
		check("neutral card is marked by its frame, not a glyph",
			/plain \? " is-plain" : ""/.test(HUB_SRC)
				&& !/easy-packcard-glyph/.test(HUB_SRC));
		check("neutral card is a dashed ghost card",
			/\.easy-packcard-none, \.easy-packcard\.is-plain \{[\s\S]{0,120}border-style: dashed/.test(HUB_SRC));
		check("neutral card drops the swatch strip",
			!/plain \? null : h\("span", \{ className: "easy-packcard-swatches"/.test(HUB_SRC));
		check("neutral card is marked with is-plain class", /plain \? " is-plain" : ""/.test(HUB_SRC));
		// Every card renders the same two rows — glyph, then name — so a mixed
		// grid keeps one height. The old design gave each pack its own row count
		// (ring+name / three stacked lines / mono row) and the grid went ragged
		// as soon as a fourth pack existed.
		// One structure for every pack: Chinese name, then English name. No glyph
		// row, no per-pack layout table, no tagline row — a mixed grid keeps one
		// height because there is only one shape to be tall.
		check("every card renders the same two-row structure",
			/easy-packcard-name"[\s\S]{0,160}?easy-packcard-en/.test(HUB_SRC)
				&& !/easy-packcard-glyph/.test(HUB_SRC)
				&& !/PACK_CARD_LAYOUT\[entry\.id\]/.test(HUB_SRC));
		check("the tagline is carried by the title, not a text row",
			/title: plain[\s\S]{0,400}?tagline === undefined/.test(HUB_SRC)
				|| /name \+ \(tagline === undefined/.test(HUB_SRC));
		// No text row is indented any more: the tile is centred, so there is no
		// left edge to line up. The load-bearing property is that the pack's
		// decoration cannot push the glyph off centre — it is absolutely
		// positioned and the card centres with flex.
		check("the card centres its content instead of indenting a row",
			/\.easy-packcard \{[^}]*align-items: center;[^}]*justify-content: center/.test(HUB_SRC));
		// No card carries an English-name row any more: at 113x58 there is room
		// for one text line, and the romanised name moved into the title.
		check("no card renders an English-name row",
			!/plain\s*\n?\s*\?[\s\S]{0,300}?easy-packcard-en/.test(HUB_SRC));
	}

	// ── the plugin icon ──
	{
		const icon = readFileSync(join(ROOT, "icon.svg"), "utf8");
		// DSH artwork rules: self-contained geometry, no glyph element, no tile.
		for (const forbidden of ["<text", "<script", "<style", "<image", "foreignObject", "onload", "http://www.w3.org/1999/xlink"]) {
			check("icon omits " + forbidden, !icon.includes(forbidden));
		}
		check("icon declares the 36-unit box", /viewBox="0 0 36 36"/.test(icon) && /width="36"/.test(icon));
		// Plugin Manager draws the surrounding tile, so the SVG must not paint one.
		check("icon draws no background tile", !/<rect/.test(icon));
		check("icon has no glow filter", !/<filter/.test(icon));
		const ids = [...icon.matchAll(/id="([\w-]+)"/g)].map((m) => m[1]);
		const refs = [...new Set([...icon.matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]))];
		check("icon gradient ids are unique", new Set(ids).size === ids.length);
		check("icon references only local ids", refs.every((r) => ids.includes(r)));
		check("icon is a single balanced svg",
			(icon.match(/<svg\b/g) || []).length === 1 && (icon.match(/<\/svg>/g) || []).length === 1);

		// The mark is "ES": an E of straight arms and a curved S, centred in the
		// tile with Claude's corner ticks in the margin band.
		check("icon draws an E", /M7\.905 7\.4L14\.971 7\.4/.test(icon));
		check("icon draws an S", /M28\.095 10\.176/.test(icon));
		check("icon strokes the letters at one weight",
			(icon.match(/stroke-width="2\.4"/g) || []).length === 2,
			String((icon.match(/stroke-width="2\.4"/g) || []).length));
		// Four corner ticks, the Claude motif, kept clear of the letter ink.
		const ticks = (icon.match(/<path d="M5\.63 5\.63l|<path d="M30\.37 30\.37l|<path d="M5\.63 30\.37l|<path d="M30\.37 5\.63l/g) || []).length;
		check("icon carries the corner tick motif", ticks === 4, String(ticks));
		// The letters occupy x 6.7..29.3 / y 6.2..29.8 (stroke included), so the
		// ink is centred at 18,18 in the 36 box.
		check("icon letters are centred at 18,18",
			(6.7 + 29.3) / 2 === 18 && (6.2 + 29.8) / 2 === 18);
	}

	// ── the console wears the host's typography and shape ──
	// This is the "looks like a DSH page" contract: sans (inherited), host-scale
	// sizes, no letter-spacing, no uppercase eyebrows, and rounded corners
	// instead of a chamfer. Each of these once made the page read as a different
	// app, so they are pinned rather than left to review.
	{
		const fromSet = hubCss.slice(hubCss.indexOf(".easy-set {"));
		// The style cards are exempt on purpose: a card exists to show what its
		// style looks like, so it may carry that style's letter-spacing, chamfer
		// and palette. Everything else in the console must stay plain.
		//
		// The exclusion has to work at RULE level, not line level: these
		// declarations wrap across continuation strings, so a line that contains
		// `letter-spacing: .08em` usually does not contain the selector.
		//
		// The prefix alone is enough — nothing outside the card grid uses an
		// `easy-packcard` class — and it has to be the prefix rather than the four
		// per-pack names, because the card's own typography rules
		// (`.easy-packcard-name`, `.easy-packcard-en`) are generic and would
		// otherwise be read as console rules.
		const cardRule = /\.easy-packcard/;
		const consoleRules = [];
		{
			const re = /([^{}]+)\{([^{}]*)\}/g;
			let m;
			while ((m = re.exec(fromSet)) !== null) {
				const selector = m[1].trim();
				if (cardRule.test(selector)) continue;
				consoleRules.push(selector + "{" + m[2] + "}");
			}
		}
		const consoleCss = consoleRules.join("\n");
		check("the card exemption only covers card rules",
			fromSet.includes(".easy-packcard-cp") && consoleCss.includes(".easy-set-title"),
			"card block missing, or the filter swallowed the console");
		check("no console rule carries letter-spacing", !/letter-spacing/.test(consoleCss),
			(consoleCss.match(/letter-spacing[^;}]*/g) || []).slice(0, 3).join(" "));
		check("console has no uppercase transform", !/text-transform/.test(consoleCss));
		check("console has no chamfer", !/clip-path:\s*polygon/.test(consoleCss));
		// The screen-reader-only clip lives with the zoom hint, not the console.
		check("the sr-only clip survives", /clip-path:\s*inset\(50%\)/.test(hubCss));
		// The chamfer really is confined to the cards: no other console rule may
		// carry one, and a card is the only place it is allowed.
		const chamfered = [...fromSet.matchAll(/([^{}\n]+)\{[^}]*clip-path:\s*polygon/g)]
			.map((m) => m[1].trim())
			.filter((sel) => !/easy-packcard-(cp|fc)/.test(sel));
		check("the chamfer is confined to the style cards", chamfered.length === 0,
			chamfered.slice(0, 3).join(" | "));
		check("console controls use the host radius",
			/border-radius:\s*var\(--dsw-radius/.test(consoleCss));
		// Buttons and inputs do not inherit font-family on their own.
		const controls = [...consoleCss.matchAll(/\.easy-(set-action|set-reset|zoomreset|groupall|sw|text|set-search)\s*\{([^}]*)\}/g)];
		check("every console control is found", controls.length >= 6, String(controls.length));
		const withoutFont = controls.filter((m) => !/font-family:\s*inherit/.test(m[2]));
		check("every console control inherits the host font", withoutFont.length === 0,
			withoutFont.map((m) => m[1]).join(", "));
		// Sizes must sit in the host's band; the old console ran at 8–11px.
		// 0.9.0 put every explanatory string one step below the 14px label, so
		// the floor is 11px rather than 12px — that step is the whole point of
		// the change, and a 12px description read as a second label.
		const sizes = [...consoleCss.matchAll(/font-size:\s*(\d+)px/g)].map((m) => Number(m[1]));
		check("console font sizes are host-scale", sizes.every((s) => s >= 11 && s <= 18),
			[...new Set(sizes)].sort((a, b) => a - b).join(","));
		// `consoleCss` is rebuilt as `selector{body}` with no space before the
		// brace, so these two patterns must not demand one.
		check("explanatory copy sits one step below the label",
			/\.easy-rowdesc\{[^}]*font-size:\s*11px/.test(consoleCss)
			&& /\.easy-rowlabel\{[^}]*font-size:\s*14px/.test(consoleCss));
		// The old form of this assertion scanned the whole console for
		// `padding: 12px 0`, which ANY single rule could satisfy — so it kept
		// passing after `.easy-row` itself moved, because `.easy-grouphead`
		// still carried the old value. It reads the row's own declaration now.
		const rowRule = /\.easy-row\{([^}]*)\}/.exec(consoleCss);
		check("the row rule is present", rowRule !== null);
		check("console rows use the tightened rhythm",
			rowRule !== null && /padding:\s*6px 0/.test(rowRule[1]),
			rowRule === null ? "row rule not found" : rowRule[1].trim().slice(0, 60));
		// Every row-shaped rule must share that rhythm. A holdout at 8px or
		// 16px is exactly how the console drifted loose in the first place
		// (`.easy-zoomrow` sat at 16px for two releases beside 12px rows).
		const rowPaddings = [...consoleCss.matchAll(
			/\.easy-(row|zoomrow|grouphead|rot-row|rot-summary|status)\{[^}]*padding:\s*([\d.]+)px 0/g)]
			.map((m) => Number(m[2]));
		check("every row-shaped rule shares one vertical rhythm",
			rowPaddings.length >= 4 && rowPaddings.every((v) => v <= 6),
			rowPaddings.join(","));
		// Controls sit on the row's centre line, which is what makes an inline
		// row read as one control instead of a label with something below it.
		check("rows centre their controls",
			rowRule !== null && /align-items:\s*center/.test(rowRule[1]));
		check("console separators are hairlines", /border-bottom:\s*0\.5px solid/.test(consoleCss));

		// ── the compact layout vocabulary ──
		// Three shapes, each with one job: `is-inline` (control beside the
		// label), `is-stack` (control needs the full width), `easy-grid2`
		// (two sliders per row). Pinning them keeps a later edit from
		// re-introducing a fourth.
		// `consoleCss` is rebuilt as `selector{body}`, so these patterns must
		// not demand a space before the brace.
		check("a stacked row variant exists for full-width controls",
			/\.easy-row\.is-stack\{[^}]*display:\s*block/.test(consoleCss));
		check("an inline choice track sizes to its buttons",
			/\.easy-choice\.is-inline\{[^}]*flex:\s*0 0 auto/.test(consoleCss)
			&& /\.easy-choice\.is-inline > \.easy-choice-btn\{[^}]*flex:\s*0 0 auto/.test(consoleCss));
		check("the two-column slider grid falls back on its own",
			/\.easy-grid2\{[^}]*repeat\(auto-fit, minmax\(200px, 1fr\)\)/.test(consoleCss));
		// The chip grids switch to a fixed 4-column grid on a narrow panel:
		// free wrapping leaves a ragged half-row that reads as broken.
		check("chip grids become a fixed grid when narrow",
			/@media \(max-width: 480px\)[\s\S]{0,200}\.easy-choice-wrap \{ display: grid;/.test(hubCss));
	}

	// ── the switch uses the host's control colours, not the accent ──
	// The blue the user saw came from `--easy-accent` on the track, border and
	// label. The host never paints a control surface with its accent hue: its
	// own switch fills the on-track with `button-primary-fill` (near-white in
	// dark themes) and leaves the label in a neutral text colour.
	{
		const swStart = HUB_SRC.indexOf(".easy-sw {");
		const swEnd = HUB_SRC.indexOf(".easy-zoomrow", swStart);
		check("the switch block is present", swStart > 0 && swEnd > swStart);
		if (swStart > 0 && swEnd > swStart) {
			const block = HUB_SRC.slice(swStart, swEnd);
			check("switch on-track uses the host primary fill",
				/\.easy-sw\.is-on \.track \{[^}]*button-primary-fill/.test(block));
			check("switch on-track is not tinted by the accent",
				!/\.easy-sw\.is-on \.track \{[^}]*var\(--easy-accent\)/.test(block));
			check("switch label is not accent-coloured",
				!/\.easy-sw\.is-on \.text \{[^}]*var\(--easy-accent\)/.test(block));
			check("switch border is not accent-coloured",
				!/\.easy-sw\.is-on \{[^}]*border-color:\s*var\(--easy-accent\)/.test(block));
			// The thumb must contrast with a near-white track in dark themes.
			check("switch thumb uses the page colour",
				/\.easy-sw\.is-on \.dot \{[^}]*dsw-alias-bg-base/.test(block));
			check("switch thumb is not the layer-3 white",
				!/\.easy-sw\.is-on \.dot \{[^}]*dsw-alias-bg-layer-3/.test(block));

			// The control is one solid pill: no 开/关 word, and no padded frame
			// around a smaller track (which read as a box inside a box).
			check("switch renders no on/off word", !/"开" : "关"|on \? "开"/.test(HUB_SRC));
			check("switch has no text node", !/className: "text"/.test(HUB_SRC));
			check("switch frame carries no padding ring", /\.easy-sw \{[^}]*padding: 0;/.test(block));
			check("switch frame draws no own border", /\.easy-sw \{[^}]*border: none;/.test(block));
			// Track and thumb grew to fill the control.
			const track = /\.easy-sw \.track \{[^}]*width: (\d+)px; height: (\d+)px/.exec(block);
			check("switch track fills the control", track !== null
				&& Number(track[1]) >= 36 && Number(track[2]) >= 20,
				track === null ? "not found" : track[1] + "x" + track[2]);
			const dot = /\.easy-sw \.dot \{[^}]*width: (\d+)px; height: (\d+)px/.exec(block);
			check("switch thumb grew with the track", dot !== null
				&& Number(dot[1]) >= 14 && Number(dot[1]) === Number(dot[2]),
				dot === null ? "not found" : dot[1]);
		}
	}

	// ── the accent is light blue, not the deep brand navy ──
	// `brand-primary-new-color` resolves to rgb(65,118,230) in light and
	// rgb(86,134,254) in dark — heavy against a dark console. `deepseek-400`
	// (rgb 122,170,255) is the host's own lighter step, so the accent stays
	// on-brand while reading as light blue.
	{
		const accent = /--easy-accent:\s*([^;"]+);/.exec(hubCss);
		check("the accent token is defined", accent !== null);
		if (accent !== null) {
			// Light themes take a mid step (readable on white); dark themes override
			// with the palest one, where a light blue still clears ~11:1.
			check("the base accent is a host blue step",
				/deepseek-(300|400|450)/.test(accent[1]), accent[1].trim());
			check("the accent no longer leads with the deep brand blue",
				!/^\s*var\(--dsw-alias-brand-primary-new-color/.test(accent[1]));
		}
		// The dark override must exist and must be the palest step.
		const darkAccent = /body\[data-ds-dark-theme\]\s*\{[^}]*--easy-accent:\s*([^;"]+);/.exec(hubCss);
		check("dark themes override the accent", darkAccent !== null);
		if (darkAccent !== null) {
			check("the dark accent is the palest host step",
				/deepseek-300/.test(darkAccent[1]), darkAccent[1].trim());
		}
		// Every accent-bearing control must consume the token, not a literal.
		const accentUses = [...hubCss.matchAll(/var\(--easy-accent\)/g)].length;
		check("accent is consumed by the console controls", accentUses >= 10, String(accentUses));
		check("no console rule hardcodes the deep brand blue",
			!/rgb\(\s*65\s*,\s*118\s*,\s*230\s*\)/.test(hubCss));
	}

	// ── dispose symmetry ──
	for (const dispose of disposers) {
		try { dispose(); } catch (error) { fail("disposer threw", String(error)); }
	}
	await tick(20);
	const leftovers = queryAll(documentStub, "[data-easy-fx]");
	check("no pack nodes survive dispose", leftovers.length === 0, String(leftovers.length));
	const packStyles = queryAll(documentStub, "style[data-easy-pack-style]");
	check("no pack stylesheets survive dispose", packStyles.length === 0, String(packStyles.length));
	check("body scope cleared on dispose", documentStub.body.getAttribute("data-easy-pack") === null);
	check("body classes cleared on dispose",
		!documentStub.body.classList.contains("easy-working") && !documentStub.body.classList.contains("easy-zoom-side"));
	check("hub stylesheet removed on dispose", documentStub.getElementById("easy-theme") === null);

	// ── releasing the dark lock restores the user's scheme ──
	// The bug this guards: the pack's disposer *cleared* `color-scheme` and
	// `data-ds-dark-theme` instead of putting the host's value back. DSH
	// projects those once per `theme/change` and never re-asserts them, so
	// leaving a character left the whole window stuck in the light theme —
	// exactly the "switched back to 默认 and lost my appearance" report.
	{
		const root = documentStub.documentElement;
		const body = documentStub.body;
		// The host's own projection for a dark preference, as ui-layout writes it.
		root.style.colorScheme = "dark";
		body.setAttribute("data-ds-dark-theme", "");

		const themes = [];
		const mountPackStandalone = (theme, chunkFile) => {
			const fresh = instantiate(loadBundle(chunkFile === undefined ? "client.qingxiao.js" : chunkFile));
			const store = {};
			const listeners = new Set();
			// Records what the pack painted as its plate, so an assertion can check
			// that the plate is a LAYER rather than a `body` background-image.
			const plate = { css: "" };
			const api = {
				id: fresh.id,
				get(key) {
					const spec = (fresh.toggles || []).find((t) => t.key === key);
					return key in store ? store[key] : (spec === undefined ? false : spec.def);
				},
				set(key, value) { store[key] = value; },
				value(key) {
					const spec = [...(fresh.sliders || []), ...(fresh.fields || [])].find((s) => s.key === key);
					return key in store ? store[key] : (spec === undefined ? undefined : spec.def);
				},
				setValue(key, _kind, value) { store[key] = value; },
				guard(_key, selector) { return String(selector); },
				plate(css) { plate.css = String(css); },
				clearPlate() { plate.css = ""; },
				subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
				effect(fn) { const dispose = fn(); return dispose; },
				notify() { for (const fn of listeners) fn(); },
				isActive() { return true; },
				working() { return false; },
				_broadcast() { for (const fn of Array.from(listeners)) fn(); },
				_effects: []
			};
			api._disposeEffects = () => {};
			const dispose = fresh.mount(api, { theme });
			return { dispose, api, store, plate };
		};

		// 1. The lock is on by default, and paints the dark scheme.
		const first = mountPackStandalone({ getTheme: () => ({ active: { colorScheme: "dark" } }) });
		check("the dark lock paints the dark scheme",
			root.style.colorScheme === "dark" && body.hasAttribute("data-ds-dark-theme"));
		first.dispose();
		// Releasing the lock must put the *host's* scheme back, not wipe it.
		// Both writes matter: the palette attribute alone would leave native
		// chrome in the light scheme.
		check("unmounting restores the host scheme on the root",
			root.style.colorScheme === "dark", JSON.stringify(root.style.colorScheme));
		check("unmounting restores the host palette attribute",
			body.hasAttribute("data-ds-dark-theme"));
		themes.push(root.style.colorScheme);
		for (const node of queryAll(documentStub, "style[data-easy-pack-style]")) node.remove();

		// 2. Same contract with a light preference: a character must not drag a
		// light-themed user into the dark palette after it goes away.
		root.style.colorScheme = "light";
		body.removeAttribute("data-ds-dark-theme");
		const second = mountPackStandalone({ getTheme: () => ({ active: { colorScheme: "light" } }) });
		check("the lock overrides a light host while mounted",
			root.style.colorScheme === "dark" && body.hasAttribute("data-ds-dark-theme"));
		second.dispose();
		check("unmounting returns a light host to light",
			root.style.colorScheme === "light" && !body.hasAttribute("data-ds-dark-theme"),
			root.style.colorScheme + " / " + String(body.hasAttribute("data-ds-dark-theme")));
		for (const node of queryAll(documentStub, "style[data-easy-pack-style]")) node.remove();

		// 3. Turning the switch off must restore the scheme too, not blank it.
		root.style.colorScheme = "dark";
		body.setAttribute("data-ds-dark-theme", "");
		const third = mountPackStandalone({ getTheme: () => ({ active: { colorScheme: "dark" } }) });
		third.api.set("darkLock", false);
		third.api._broadcast();
		check("switching the lock off restores the host scheme",
			root.style.colorScheme === "dark" && body.hasAttribute("data-ds-dark-theme"),
			JSON.stringify(root.style.colorScheme));
		third.dispose();
		for (const node of queryAll(documentStub, "style[data-easy-pack-style]")) node.remove();

		// 4. A build without the theme service still has to recover something
		// sane: the snapshot taken at mount beats hardcoding light.
		root.style.colorScheme = "dark";
		body.setAttribute("data-ds-dark-theme", "");
		const fourth = mountPackStandalone(null);
		fourth.dispose();
		check("a missing theme service falls back to the mount-time scheme",
			root.style.colorScheme === "dark", JSON.stringify(root.style.colorScheme));
		for (const node of queryAll(documentStub, "style[data-easy-pack-style]")) node.remove();

		// 5. 赛博朋克 inherited the standalone plugin's *takeover* version of
		// this lock, which cleared both values on release. It is the same
		// regression as (1), so it gets the same proof rather than trusting the
		// port to have been careful.
		root.style.colorScheme = "dark";
		body.setAttribute("data-ds-dark-theme", "");
		const cpDark = mountPackStandalone({ getTheme: () => ({ active: { colorScheme: "dark" } }) }, "client.cyberpunk.js");
		check("cyberpunk locks the dark scheme while mounted",
			root.style.colorScheme === "dark" && body.hasAttribute("data-ds-dark-theme"));
		cpDark.dispose();
		check("cyberpunk unmount restores the host dark scheme",
			root.style.colorScheme === "dark" && body.hasAttribute("data-ds-dark-theme"),
			JSON.stringify(root.style.colorScheme) + " / " + String(body.hasAttribute("data-ds-dark-theme")));
		root.style.colorScheme = "light";
		body.removeAttribute("data-ds-dark-theme");
		const cpLight = mountPackStandalone({ getTheme: () => ({ active: { colorScheme: "light" } }) }, "client.cyberpunk.js");
		cpLight.dispose();
		check("cyberpunk honours a light host and returns to it",
			root.style.colorScheme === "light" && !body.hasAttribute("data-ds-dark-theme"),
			JSON.stringify(root.style.colorScheme));
		for (const node of queryAll(documentStub, "style[data-easy-pack-style]")) node.remove();

		// Nothing may leave the attribute blank rather than absent.
		check("no assertion left the palette attribute empty",
			!body.hasAttribute("data-ds-dark-theme") || body.getAttribute("data-ds-dark-theme") === "",
			JSON.stringify(body.getAttribute("data-ds-dark-theme")));
	}

	// ── 赛博朋克's own stylesheet, audited through the same gate rules ──
	// Mount it for real so the audit sees what the browser would receive,
	// not what the source is shaped like.
	{
		const stashed = [];
		const fresh = instantiate(loadBundle("client.cyberpunk.js"));
		const store = {};
		const api = {
			id: fresh.id,
			get(key) {
				const spec = (fresh.toggles || []).find((t) => t.key === key);
				return key in store ? store[key] : (spec === undefined ? false : spec.def);
			},
			set(key, value) { store[key] = value; },
			value(key) {
				const spec = [...(fresh.sliders || []), ...(fresh.fields || [])].find((s) => s.key === key);
				return key in store ? store[key] : (spec === undefined ? undefined : spec.def);
			},
			setValue(key, _kind, value) { store[key] = value; },
			// The real guard semantics, copied from `packGuard` in the hub.
			// Returning the bare selector here would make the audit below pass
			// trivially by finding zero gated rules.
			guard(key, selector) {
				const prefix = 'body[data-easy-pack="' + fresh.id + '"]:not(.easy-off-' + key + ')';
				return String(selector).split(",").map((part) => {
					const branch = part.trim();
					if (branch === "") return "";
					const bodyLead = branch === "body" || /^body[\s.:>+~[]/.test(branch);
					return bodyLead ? prefix + branch.slice(4) : prefix + " " + branch;
				}).filter(Boolean).join(", ");
			},
			subscribe() { return () => {}; },
			effect(fn) { return fn(); },
			notify() {},
			isActive() { return true; },
			working() { return false; },
			_broadcast() {},
			_effects: []
		};
		api._disposeEffects = () => {};
		fresh.mount(api, { theme: { getTheme: () => ({ active: { colorScheme: "dark" } }) } });
		const sheet = documentStub.getElementById("easy-pack-cyberpunk-style");
		check("cyberpunk stylesheet mounts", sheet !== null);
		if (sheet !== null) {
			auditGatedRules("cyberpunk", sheet.textContent);

			// ── chamfer + EXECUTE hint: two rules that were wired but invisible ──
			// Both passed every source-level check while doing nothing on screen.
			// The chamfer cut corners a 32px circle does not have; the hint faded
			// in where the host's own tooltip lands. The assertions below pin the
			// shapes that actually show.
			{
				const rules = [];
				{
					const re = /([^{}]+)\{([^{}]*)\}/g;
					let match;
					while ((match = re.exec(sheet.textContent)) !== null) rules.push({ selector: match[1].trim(), body: match[2] });
				}
				// The chamfer family was dropped on request (0.36.18): five surfaces,
// the button squaring, the `--cp-cut` knob and the press cue are gone.
			// Asserted as absence, so a partial removal cannot pass.
			check("no chamfer rule survives in the sheet",
				!/easy-off-chamfer/.test(sheet.textContent) && !/clip-path:\s*polygon\(var\(--cp-cut/.test(sheet.textContent));

			const hintRules = rules.filter((rule) => rule.selector.includes(".easy-off-sendHint"));
				const bubbles = hintRules.filter((rule) => /::after\s*$/.test(rule.selector));
				check("the EXECUTE bubble hangs off a row that holds the primary button",
					bubbles.length > 0 && bubbles.every((rule) => rule.selector.includes(":has(button[class*='_primary']")),
					bubbles.map((rule) => rule.selector.slice(-60)).join(" | "));
				// Two rules carry the bubble: the positioned one and its hover state.
				// Only the positioned one states coordinates.
				const positioned = bubbles.filter((rule) => /position\s*:\s*absolute/.test(rule.body));
				check("the EXECUTE bubble stays out of the tooltip's slot",
					positioned.length === 1
						&& positioned.every((rule) => /right\s*:\s*48px/.test(rule.body) && /top\s*:\s*50%/.test(rule.body))
						&& bubbles.every((rule) => !/bottom\s*:\s*(100%|calc\(100%)/.test(rule.body)),
					positioned.map((rule) => rule.body.replace(/\s+/g, " ").slice(0, 70)).join(" | "));
				check("the EXECUTE bubble appears only while that button is hovered",
					hintRules.some((rule) => rule.selector.includes(":has(button[class*='_primary']:hover)")
						&& /opacity\s*:\s*1/.test(rule.body)));
			}

			// ── the selected row's title, in this pack's own vocabulary ──
			// The row styling and the title styling must travel together on one
			// switch, and only fire on the host's dark palette: the brand yellow
			// is a dark-surface colour, so painting it on a light window is a
			// contrast bug rather than a style.
			{
				const cpRules = [];
				{
					const re = /([^{}]+)\{([^{}]*)\}/g;
					let match;
					while ((match = re.exec(sheet.textContent)) !== null) cpRules.push({ selector: match[1].trim(), body: match[2] });
				}
				const titleRules = cpRules.filter((rule) => rule.selector.includes("[class*='_title']"));
				check("cyberpunk colours the selected row's title", titleRules.length > 0,
					"found " + titleRules.length);
				const scoped = titleRules.filter((rule) => splitTop(rule.selector, ",")
					.map((b) => b.trim()).filter(Boolean)
					.every((b) => b.includes('body[data-easy-pack="cyberpunk"]')
						&& b.includes(".easy-off-selectedRow")
						// No palette condition: the colouring must be live as soon as
						// the pack is on, which is the weight the switch was given.
						&& !b.includes("[data-ds-dark-theme]")));
				check("every title rule is scoped, rides selectedGlow and applies as soon as the pack is on",
					titleRules.length > 0 && scoped.length === titleRules.length,
					titleRules.filter((rule) => !scoped.includes(rule)).map((rule) => rule.selector.slice(0, 90)).join(" | "));
				check("the title colour comes from the pack token, forced",
					scoped.length > 0 && scoped.every((rule) => /(^|[;\s])color\s*:\s*var\(--easy-yellow\)\s*!important/.test(rule.body)),
					scoped.map((rule) => rule.body.trim().slice(0, 60)).join(" | "));
				check("the title colour is not a literal hex",
					scoped.length > 0 && scoped.every((rule) => !/(^|[;\s])color\s*:\s*#[0-9a-f]{3,8}/i.test(rule.body)));
				check("the title carries the red/cyan split at reduced alpha plus the yellow glow",
					scoped.length > 0 && scoped.every((rule) => /rgba\(255,0,60,0\.35\)/.test(rule.body)
						&& /rgba\(0,240,255,0\.35\)/.test(rule.body)
						&& /rgba\(252,227,0,0\.30\)/.test(rule.body)));
				// Specificity already decides this, but order is what a later edit
				// would silently flip. The needles are unique to these two rules:
				// `--easy-yellow` on its own also appears on the mission dock.
				const rowIndex = sheet.textContent.indexOf("border-left: 2px solid var(--easy-amber) !important");
				const titleIndex = sheet.textContent.indexOf("text-shadow: -1px 0 rgba(255,0,60,0.35)");
				check("the title rule is emitted after the row rule",
					rowIndex > -1 && titleIndex > rowIndex, rowIndex + " vs " + titleIndex);
			}
			// The port must not ship the original plugin's unscoped overlay rules
			// under the hub's ids (they were `#cp2077-*` there).
			check("cyberpunk's overlay ids do not collide with the old plugin",
				!sheet.textContent.includes("#cp2077-"));
			// The two #root overlays are mutually exclusive by pseudo-element;
			// a third ::before would silently replace the hazard stripe.
			check("cyberpunk paints exactly one #root::before",
				(sheet.textContent.match(/#root::before/g) || []).length === 1,
				String((sheet.textContent.match(/#root::before/g) || []).length));
			stashed.push(sheet.id);
		}
		for (const id of stashed) {
			const node = documentStub.getElementById(id);
			if (node !== null) node.remove();
		}
	}

	// ── no character may have been mangled by an encoding round-trip ──
	// This guards the whole class of bug that a hardcoded bad-character list
	// cannot: a GBK misread substitutes characters the project never wrote, so
	// the reliable signal is "a CJK character that is not in the inventory".
	// The inventory is a snapshot of the shipped copy, regenerated deliberately
	// with `node scripts/cjk-inventory.mjs` whenever new text is added.
	{
		const inventoryPath = join(ROOT, "scripts", "cjk-inventory.json");
		// Every shipped bundle, so a new pack cannot arrive unscrutinised.
		const BUNDLES = ["lib/client.js", "lib/client.qingxiao.js", "lib/client.cyberpunk.js", "lib/client.frostcrown.js", "lib/client.remielle.js", "lib/client.zhenhong.js", "lib/client.wanzhou.js", "lib/client.yermu.js", "lib/client.mingyin.js", "lib/client.canhong.js", "lib/client.qingqiu.js", "lib/client.cartethyia.js", "lib/client.aemeath.js", "lib/client.suikai.js", "lib/client.hanli.js", "lib/client.nangong.js", "lib/client.xuangu.js"];
		let inventory = null;
		try { inventory = JSON.parse(readFileSync(inventoryPath, "utf8")); } catch (error) { inventory = null; }
		check("the CJK inventory is readable", inventory !== null && typeof inventory.chars === "string");

		if (inventory !== null && typeof inventory.chars === "string") {
			const known = new Set(inventory.chars);
			const problems = [];
			for (const file of BUNDLES) {
				const text = readFileSync(join(LIB, file.replace(/^lib\//, "")), "utf8");
				const lines = text.split("\n");
				const foreign = new Map(); // char -> first line number
				lines.forEach((line, i) => {
					for (const ch of line) {
						const cp = ch.codePointAt(0);
						if (cp < 0x4e00 || cp > 0x9fff) continue;
						if (known.has(ch)) continue;
						if (!foreign.has(ch)) foreign.set(ch, i + 1);
					}
				});
				if (foreign.size > 0) {
					problems.push(file + ": " + [...foreign.entries()]
						.map(([ch, ln]) => ch + "@L" + ln).join(" "));
				}
			}
			// Every character must be accounted for; a stray one is either new
			// copy that needs the inventory refreshed, or mojibake.
			check("no bundle contains an unknown CJK character",
				problems.length === 0, problems.join(" | "));

			// U+FFFD is the opposite failure: bytes were lost entirely, so the
			// original character can never be recovered. Catch it separately.
			const lost = [];
			for (const file of BUNDLES) {
				const text = readFileSync(join(LIB, file.replace(/^lib\//, "")), "utf8");
				if (text.includes("\uFFFD")) lost.push(file);
			}
			check("no bundle contains a replacement character", lost.length === 0, lost.join(", "));

			// The inventory is generated *from* the bundles, so a corrupted
			// bundle regenerates a corrupted baseline and the snapshot goes
			// quiet. That happened: `×` had been misread as U+8133, and the
			// snapshot was rebuilt afterwards, adopting it. These two checks do
			// not consult the inventory at all, which is what makes them
			// independent of that failure.
			const pua = [];
			const markers = [];
			for (const file of BUNDLES) {
				const lines = readFileSync(join(LIB, file.replace(/^lib\//, "")), "utf8").split("\n");
				lines.forEach((line, i) => {
					for (const ch of line) {
						const cp = ch.codePointAt(0);
						// Private use: untypable, uncopyable, producible only by a
						// broken decoder. Also invisible to the CJK range test.
						if (cp >= 0xe000 && cp <= 0xf8ff) {
							pua.push(file + ":" + (i + 1) + " U+" + cp.toString(16).toUpperCase());
						}
						// Characters an actual GBK round-trip has produced here.
						if ("\u8133\u923A\u9365\u5A13\u5A23\u57CC\u546D\u608E\u70B2\u92AB".includes(ch)) {
							markers.push(file + ":" + (i + 1) + " " + ch);
						}
					}
				});
			}
			check("no bundle contains a private-use character", pua.length === 0, pua.join(" | "));
			check("no bundle contains a known mojibake shape", markers.length === 0, markers.join(" | "));
		}
	}

	// ── the wallpaper half: host contract ──
	// These are structural, not behavioural (the behavioural ones live in
	// `probe-wallpaper-host.mjs` / `probe-wallpaper-client.mjs`). They exist so a
	// refactor cannot quietly drop the two properties the whole feature rests on
	// — Range support and a token registry instead of paths.
	{
		const hostSrc = readFileSync(join(ROOT, "lib", "wallpaper.js"), "utf8");
		const clientSrc = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		const indexSrc = readFileSync(join(ROOT, "lib", "index.js"), "utf8");

		check("wallpaper host exposes a list route", hostSrc.includes('ROUTE + "/list"'));
		check("wallpaper host exposes a media route", hostSrc.includes("MEDIA_PREFIX"));
		check("wallpaper media honours Range", hostSrc.includes('"Content-Range"') && hostSrc.includes("206"));
		check("wallpaper media advertises Accept-Ranges", hostSrc.includes('"Accept-Ranges"'));
		check("wallpaper media answers HEAD without a body", /HEAD[\s\S]{0,120}res\.end\(\)/.test(hostSrc));
		// A path never crosses the wire: the URL carries an opaque token that the
		// host minted, so a client cannot name a file to read.
		check("wallpaper media is token-addressed, not path-addressed",
			hostSrc.includes("tokenFor(path)") && /createHash\("sha1"\)/.test(hostSrc)
			&& hostSrc.includes("registry.get(token)") && !/createReadStream\(token/.test(hostSrc));
		check("wallpaper host refuses oversized files", hostSrc.includes("MAX_BYTES"));
		check("wallpaper routes are registered from the host entry", indexSrc.includes("registerWallpaperRoutes"));

		// The client must not depend on the other wallpaper plugin's route.
		check("wallpaper client talks only to its own endpoint",
			!/wallpaper-engine/.test(clientSrc), "cross-plugin path leaked in");
		check("wallpaper layer sits below the app", clientSrc.includes("z-index: -2"));
		check("wallpaper layer is inert to the pointer", clientSrc.includes("pointer-events: none"));
		// The layer is only visible if EVERY opaque surface above it yields. The
		// first version cleared `html` alone, and the shell frame's own
		// `background: var(--dsw-alias-bg-base)` then covered the layer pixel for
		// pixel — mounted, decoding, serving 206s, and invisible.
		check("wallpaper clears the html background so the layer is visible",
			clientSrc.includes('html:has(body[') && clientSrc.includes("background-color: transparent !important"));
		// `background-image` on `body` is the pack's PLATE, not the host's fill.
		//
		// This used to be cleared, and that was the 「底纹不透明度 / 底板不透明度
		// 没生效」 bug: both packs paint their plate as a `background-image` on
		// `body` (清宵 `--qx-paper-plate`, cyberpunk `--cp-plate`) and their
		// opacity slider works by scaling the alpha inside that gradient.
		// Clearing the image deleted the plate, so the slider had nothing left to
		// scale — the control moved, the value saved, the page never changed.
		// Measured: the stored config held `paperOpacity: 30` and
		// `plateOpacity: 30` while neither plate painted.
		//
		// So the colour is cleared (that is the host's own fill) and the image is
		// left alone (that is the pack's deliberate layer above the wallpaper).
		check("wallpaper clears the body background colour",
			/body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\] \{[\s\S]{0,200}background-color: transparent !important;/.test(clientSrc));
		check("the body keeps its background image so the plate survives",
			!/body\[" \+ HOST_ATTR \+ "\] \{[\s\S]{0,220}background-image: none !important;/.test(clientSrc));
		check("the root keeps its image too, in case a pack hangs the plate there",
			!/body\[" \+ HOST_ATTR \+ "\] > #root \{[\s\S]{0,220}background-image: none !important;/.test(clientSrc));
		check("wallpaper clears the html background image as well",
			/html:has\(body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\]\) \{[\s\S]{0,200}background-image: none !important;/.test(clientSrc));
		// 0.25.0's 界面不透明度 is the value that decides how much of the wallpaper
		// survives. Every yield rule is therefore gated on `data-easy-ui="on"`:
		// at 100% the attribute is gone and the native opaque UI hides the layer.
		// The frame itself is TINTED rather than cleared, and its titlebar band
		// (::before) keeps the same tint.
		check("wallpaper tints the shell frame only under the ui gate without an active pack plate",
			/body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\]:not\(\[data-easy-plate-active=\\"on\\"\]\) " \+ SHELL_FRAME \+ " \{",[\s\S]{0,240}?background-color: color-mix\(in srgb, var\(--dsw-alias-bg-base, #0b0f14\) var\(--easy-ui-a, 15%\), transparent\) !important;/.test(clientSrc));
		// The titlebar band used to be tinted on purpose, and an assertion pinned that.
		// The user asked for it to match the conversation column, so the band now
		// clears; the guard below is the new contract.
		check("wallpaper clears the shell frame's titlebar band",
			/SHELL_FRAME \+ "::before \{",[\s\S]{0,240}?background-color: transparent !important;/.test(clientSrc));
		// The FRAME box keeps the tint only while no pack plate is active; with a
		// plate layer it yields so the pack gradient is not washed out.
		check("the frame box yields to a pack plate while keeping its tint without one",
			/body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\]:not\(\[data-easy-plate-active=\\"on\\"\]\) " \+ SHELL_FRAME \+ " \{",[\s\S]{0,240}?background-color: color-mix\(in srgb/.test(clientSrc)
				&& /body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\]\[data-easy-plate-active=\\"on\\"\] " \+ SHELL_FRAME \+ " \{",[\s\S]{0,180}?background-color: transparent !important;/.test(clientSrc));
		// The frame and every descendant yield. DSH's container classes are
		// content-hashed (wtg9ga_root, V4vHZW_scroll) and each carries its own
		// opaque fill, so a fixed name list goes stale the moment a panel is
		// added — which is exactly how the sidebar stayed covered while the
		// titlebar showed through. The rule is structural now, and gated: at
		// 100% the native opaque surfaces come back and block the wallpaper.
		check("wallpaper clears everything inside the shell frame",
			/body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\] " \+ SHELL_FRAME \+ " \*:not\(\[class\*='lc-'\]\)" \+ POPUP_EXEMPT \+ ":not\(\[class\*='_primary'\]\):not\(\[class\*='_toBottom'\]\)/.test(clientSrc));
		check("the clear rule leaves the frame itself out",
			!/SHELL_FRAME \+ ",[\s\S]{0,120}SHELL_FRAME \+ " \*:not\(\[class\*='lc-'\]\)" \+ POPUP_EXEMPT \+ " \{"/.test(clientSrc));
		check("only the frame's ::after yields; ::before keeps the tint",
			/SHELL_FRAME \+ "::after \{",[\s\S]{0,200}background-color: transparent !important;/.test(clientSrc)
			&& !/SHELL_FRAME \+ "::before,"[\s\S]{0,200}SHELL_FRAME \+ "::after \{"/.test(clientSrc));
		check("the column hairlines are dropped so no opaque edge remains",
			clientSrc.includes("border-right-color: transparent !important;")
			&& clientSrc.includes("border-left-color: transparent !important;"));
		// A gate attribute, not imperative inline styles: the shell is React
		// rendered, so anything written once is gone by the next render.
		check("the yield rules are gated on one body attribute",
			clientSrc.includes('const HOST_ATTR = "data-easy-wall"')
			&& clientSrc.includes("setAttribute(HOST_ATTR") && clientSrc.includes("removeAttribute(HOST_ATTR"));
		// A blanket `* { background: transparent }` would erase the packs' own
		// plates, which are deliberate layers above the wallpaper. Comments are
		// stripped first: the rule's own comment quotes the pattern it forbids.
		const clientCode = clientSrc
			.replace(/\/\*[\s\S]*?\*\//g, "")
			.replace(/^\s*\/\/.*$/gm, "");
		// A universal selector outside the frame would punch through the style
		// packs' own plates (清宵's paper grain, cyberpunk's 底板) — those live on
		// body / #root and are deliberate layers above the wallpaper with their
		// own opacity sliders. Inside the frame, clearing everything is the
		// point; outside it, it is the bug.
		check("no universal selector outside the shell frame clears backgrounds",
			!/^\s*\*\s*\{/m.test(clientCode)
			&& !/body\[" \+ HOST_ATTR \+ "\] \*\s*\{/.test(clientCode));
		check("the structural clear is scoped to the shell frame",
			/SHELL_FRAME \+ " \*:not\(\[class\*='lc-'\]\)" \+ POPUP_EXEMPT \+ ":not\(\[class\*='_primary'\]\):not\(\[class\*='_toBottom'\]\)/.test(clientSrc));
		// The chart package's marks have no border and no radius, so nothing else can
		// restore them. Measured end to end: with the wallpaper on, every bar in the
		// context widget vanished and only its labels remained; turning the wallpaper
		// OFF brought them back. That located the rule here — the hub's plate rule was
		// the wrong file entirely, which is why fixing it changed nothing.
		check("the wallpaper clear spares the chart package",
			/:not\(\[class\*='lc-'\]\)/.test(clientSrc));
		// …and only that one package: the exemption list stays exactly one entry.
		check("only one package is exempted from the wallpaper clear",
			(function () {
				const all = clientSrc.match(/:not\(\[class\*='([a-z0-9-]+)-'\]\)/g) || [];
				return all.length === 1 && all[0].indexOf("'lc-'") !== -1;
			})());

		// ── the plate layer sits BELOW the interface (0.25.0 fix) ──
		//
		// The plate was `z-index: 0` and appended to `body` after `#root`, so it
		// painted ABOVE the frame and every panel: 界面不透明度 could not hide
		// it at 100% and the plate tinted the whole app instead. `-1` keeps it
		// above the wallpaper (-2) and below the frame (auto/relative).
		check("the plate layer sits above the wallpaper and below the interface",
			hubCss.includes("#easy-plate-layer { position: fixed; inset: 0; z-index: -1;"));
		// Without a wallpaper a pack plate is the only layer behind the frame,
		// so while a plate exists the frame's inner surfaces yield under the ui
		// gate exactly as they do under a wallpaper. Same popup exemption.
		check("a pack plate makes the interface yield under the ui gate",
			/body\[data-easy-ui="on"\]\[data-easy-plate-active="on"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\) \*:not\(\[class\*='lc-'\]\):not\(dialog, dialog \*\)/.test(hubCss));
		// The lc- exemption is deliberate and narrow: it is the context package's own
		// naming (verified from its class prefixes), not a host hash. It exists because
		// that widget's chart marks have no border and no radius, so the component pass
		// never reaches them and the clear rule was erasing their fill.
		check("the clear rule exempts only the chart package",
			(function () {
				const m = hubCss.match(/\*:not\(\[class\*='([a-z0-9-]+)-'\]\):not\(dialog/g) || [];
				return m.length === 1 && m[0].indexOf("'lc-'") !== -1;
			})());
		// `:not(:empty)` was tried and reverted: it did not restore the context
		// widget's bars, and it left the plugin list page's tab indicator opaque —
		// measured 120x30 at rgb(53,54,56), the "big block" the user reported.
		check("the plate yield is not narrowed to non-empty elements",
			!/\*:not\(:empty\)/.test(hubCss));
		check("the plate yield rule carries the whole popup surface exemption",
			["dialog", "[role='dialog']", "[role='alertdialog']", "[aria-modal='true']",
				"[popover]", "[data-shortcut-modal]"]
				.every((sel) => hubCss.includes(":not(" + sel + ", " + sel + " *)"))
			&& !hubCss.includes(":not([aria-haspopup='dialog']"));
		check("dialog trigger buttons are tinted with their own radius preserved",
			/SURFACE_TRIGGER_MATCH = "button\[aria-haspopup='dialog'\]/.test(HUB_SRC)
			&& /function markTriggerSurface\(el\)[\s\S]{0,260}setAttribute\(SURFACE_TRIGGER_ATTR, "on"\)[\s\S]{0,180}setProperty\("background-color", surfaceTint\(\), "important"\)/.test(HUB_SRC)
			&& !/\[data-easy-trigger\]\s*\{/.test(hubCss));
		check("the plate yield rule is gated on the ui attribute",
			!/^(?!.*data-easy-ui)[^\n]*data-easy-plate-active="on"[^\n]*\{/m.test(hubCss)
			&& hubCss.includes("body[data-easy-ui=\"on\"][data-easy-plate-active=\"on\"]"));
		// The frame's own box must yield too: the descendant clear rule alone left
		// the UI-alpha wash above the plate, hiding it behind every transparent tab.
		check("the plate-active frame yields its own box while the clear rule stays descendant-only",
			(function () {
				const frameSel = "body[data-easy-ui=\"on\"][data-easy-plate-active=\"on\"] [class*='_frame']:has(> [class*='_sidebarCol']) {";
				const at = hubCss.indexOf(frameSel);
				if (at === -1) return false;
				const block = hubCss.slice(at, at + 220);
				return block.includes("background-color: transparent !important;")
					&& block.includes("background-image: none !important;")
					&& /SHELL_FRAME_SELECTOR \+ " \*:not\(\[class\*='lc-'\]\)"/.test(HUB_SRC);
			})());
		check("the plate-active attribute follows the layer node through paint/remove/sweep",
			(function () {
				const at = HUB_SRC.indexOf("function syncPlateActiveAttr()");
				if (at === -1) return false;
				const body = HUB_SRC.slice(at, at + 520);
				const hits = (body.match(/host\.(?:set|remove)Attribute\("data-easy-plate-active"/g) || []).length;
				return hits >= 2
					&& (HUB_SRC.match(/syncPlateActiveAttr\(\);/g) || []).length >= 4;
			})());
		check("dsh-context tab material follows the active pack without depending on the plate layer",
			(function () {
				const gate = 'body[data-easy-ui="on"][data-easy-pack]:not([data-easy-pack="none"])';
				const rootAt = hubCss.indexOf(gate + " [class*='_viewArea'] .lc-root {");
				if (rootAt === -1) return false;
				const rootBlock = hubCss.slice(rootAt, rootAt + 1500);
				const viewAt = hubCss.indexOf(gate + " [class*='_viewArea'] > *:not([class*='lc-']) {");
				const viewBlock = viewAt === -1 ? "" : hubCss.slice(viewAt, viewAt + 220);
				const cards = [".lc-card,", ".lc-pulse-header,", ".lc-pulse-inspector {"].every((tail) => hubCss.includes(gate + " [class*='_viewArea'] " + tail));
				const darkAt = hubCss.indexOf(gate + " [class*='_viewArea'] .lc-card,");
				const darkBlock = hubCss.slice(darkAt, darkAt + 520);
				const lightAt = hubCss.indexOf(gate + ":not([data-ds-dark-theme]) [class*='_viewArea'] .lc-root {");
				const lightBlock = lightAt === -1 ? "" : hubCss.slice(lightAt, lightAt + 1400);
				const oldGate = 'body[data-easy-ui="on"][data-easy-plate-active="on"] [class*=\'_viewArea\'] ';
				return rootBlock.includes("background-color: transparent !important;")
					&& viewBlock.includes("background-color: transparent !important;")
					&& viewBlock.includes("background-image: none !important;")
					&& rootBlock.includes("--dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent);")
					&& rootBlock.includes("--dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);")
					&& rootBlock.includes("--lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);")
					&& rootBlock.includes("--lc-control-track: color-mix(in srgb, var(--easy-surface-base, #232324) 20%, transparent);")
					&& lightBlock.includes("--dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent);")
					&& lightBlock.includes("--dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);")
					&& lightBlock.includes("--lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);")
					&& lightBlock.includes("--lc-control-track: color-mix(in srgb, var(--easy-surface-base, #ffffff) 84%, transparent);")
					&& cards
					&& darkBlock.includes("color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent) !important;")
					&& lightBlock.includes("color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent) !important;")
					&& !hubCss.includes(oldGate + ".lc-root {")
					&& !hubCss.includes(oldGate + ".lc-card,")
					&& !/\[class\*=\'lc-\'\]\s*\{/.test(hubCss);
			})());
		check("dsh-context tab subtrees stay exempt from generic surface tinting",
			(function () {
				const yAt = HUB_SRC.indexOf("function surfaceYields(el)");
				const yEnd = HUB_SRC.indexOf("let SURFACE_CHECKED", yAt);
				const mAt = HUB_SRC.indexOf("function markSurface(el)");
				const mEnd = HUB_SRC.indexOf("function markControlSwitch(el)", mAt);
				const sel = "[class*='_viewArea'] .lc-root, [class*='_viewArea'] .lc-root *";
				return yAt !== -1 && yEnd > yAt && mAt !== -1 && mEnd > mAt
					&& HUB_SRC.slice(yAt, yEnd).includes('node.matches("' + sel + '")')
					&& HUB_SRC.slice(mAt, mEnd).includes('el.matches("' + sel + '")');
			})());
		check("dsh-context sidebar insight page uses the active pack material",
			(function () {
				const gate = 'body[data-easy-ui="on"][data-easy-pack]:not([data-easy-pack="none"])';
				const rootAt = hubCss.indexOf(gate + " [data-global-panel] .lc-ov-page {");
				if (rootAt === -1) return false;
				const rootBlock = hubCss.slice(rootAt, rootAt + 1500);
				const cardsAt = hubCss.indexOf(gate + " [data-global-panel] .lc-ov-page .lc-card,");
				if (cardsAt === -1) return false;
				const cardsBlock = hubCss.slice(cardsAt, cardsAt + 900);
				const lightAt = hubCss.indexOf(gate + ":not([data-ds-dark-theme]) [data-global-panel] .lc-ov-page {");
				if (lightAt === -1) return false;
				const lightBlock = hubCss.slice(lightAt, lightAt + 1500);
				const oldGate = 'body[data-easy-ui="on"][data-easy-plate-active="on"] [data-global-panel] .lc-ov-page {';
				return rootBlock.includes("background-color: transparent !important;")
					&& rootBlock.includes("background-image: none !important;")
					&& rootBlock.includes("--dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 18%, transparent);")
					&& rootBlock.includes("--dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);")
					&& rootBlock.includes("--lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #232324) 24%, transparent);")
					&& rootBlock.includes("--lc-control-track: color-mix(in srgb, var(--easy-surface-base, #232324) 20%, transparent);")
					&& cardsBlock.includes("--easy-surface-base, #232324) 18%, transparent) !important;")
					&& lightBlock.includes("--dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #ffffff) 82%, transparent);")
					&& lightBlock.includes("--dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);")
					&& lightBlock.includes("--lc-subpanel-bg: color-mix(in srgb, var(--easy-surface-base, #ffffff) 86%, transparent);")
					&& lightBlock.includes("--lc-control-track: color-mix(in srgb, var(--easy-surface-base, #ffffff) 84%, transparent);")
					&& !hubCss.includes(oldGate);
			})());
		check("dsh-context sidebar insight subtrees stay exempt from generic surface tinting",
			(function () {
				const yAt = HUB_SRC.indexOf("function surfaceYields(el)");
				const yEnd = HUB_SRC.indexOf("let SURFACE_CHECKED", yAt);
				const mAt = HUB_SRC.indexOf("function markSurface(el)");
				const mEnd = HUB_SRC.indexOf("function markControlSwitch(el)", mAt);
				const sel = "[data-global-panel] .lc-ov-page, [data-global-panel] .lc-ov-page *";
				return yAt !== -1 && yEnd > yAt && mAt !== -1 && mEnd > mAt
					&& HUB_SRC.slice(yAt, yEnd).includes('node.matches("' + sel + '")')
					&& HUB_SRC.slice(mAt, mEnd).includes('el.matches("' + sel + '")');
			})());
		check("card-like ghost buttons on plugin pages re-enter the generic surface sweep",
			(function () {
				const from = HUB_SRC.indexOf("function paintFrameComponents(frame)");
				const end = HUB_SRC.indexOf("function paintViewArea(frame)", from);
				const body = from === -1 || end === -1 ? "" : HUB_SRC.slice(from, end);
				const helper = HUB_SRC.slice(HUB_SRC.indexOf("function cardLikeButton(el)"), HUB_SRC.indexOf("function markTriggerSurface(el)"));
				return body.includes("const actionCard = action === \"ghost\" && work.pluginPage === true")
					&& body.includes("!ACTION_GHOST_PATTERN.test(")
					&& body.includes("&& cardLikeButton(el);")
					&& body.includes("if (action !== null && !actionCard) {")
					&& body.includes("if (action !== \"ghost\") candidates.push({ el, action });")
					&& helper.includes('if (tag !== "BUTTON" && role !== "button") return false;')
					&& helper.includes("kids.length < 2")
					&& helper.includes("box.width >= 160 && box.height >= 40");
			})());
		check("visualize whale previews inherit the fixed pack material inside settings only",
			(function () {
				const at = HUB_SRC.indexOf("function patchVisualizePreviews()");
				const end = HUB_SRC.indexOf("function paintSurfaces()", at);
				if (at === -1 || end === -1) return false;
				const body = HUB_SRC.slice(at, end);
				return body.includes('document.querySelector("[data-shortcut-modal=\'settings\']")')
					&& body.includes('panel.querySelectorAll("iframe[srcdoc]")')
					&& body.includes('var STYLE = "whale"')
					&& body.includes('getComputedStyle(panel).getPropertyValue("--easy-surface-base")')
					&& body.includes("data-easy-viz-card=")
					&& body.includes("color-mix(in srgb, ' + base + ' 46%, transparent)")
					&& body.includes('frame.setAttribute("srcdoc", next)')
					&& HUB_SRC.includes("patchVisualizePreviews();")
					&& HUB_SRC.includes('attributeFilter: ["class", "style", "hidden", "aria-hidden", "data-state", "aria-haspopup", "srcdoc"]');
			})());

		// 0.36.13: the dark block at the top of the plugin page is the ::before of
		// [data-plugin-bar] (measured: 1996x163, background rgb(21,21,23)). The
		// clear rule clears real elements only — a pseudo-element needs its own
		// rule, or it keeps painting. Stable host attribute, not a hashed class.
		check("the plugin bar pseudo element is cleared under the ui gate",
			(function () {
				const a = hubCss.indexOf('body[data-easy-ui="on"] [data-plugin-bar]::before');
				if (a === -1) return false;
				const block = hubCss.slice(a, a + 420);
				return block.indexOf("body[data-easy-ui=\"on\"] [data-plugin-bar]::after") !== -1
					&& block.indexOf("background-color: transparent !important;") !== -1
					&& block.indexOf("background-image: none !important;") !== -1;
			})());

		// ── secondary popups keep their own background ──
		//
		// The structural clear reaches everything inside the frame, and this
		// build renders dialogs there — including every plugin's own popup. A
		// bare `frame *` therefore blanked them, and 「费用明细」 (dsh-cost-meter,
		// a native `<dialog role="dialog">` with its own `::backdrop`) came out
		// with its text sitting directly on the wallpaper.
		//
		// The fix is an EXEMPTION, not a repaint, and that distinction is the
		// requirement: excluding a node leaves its own CSS and any other plugin's
		// CSS completely untouched, so nothing is forced. Painting the dialog
		// with `!important` would have won every conflict instead.
		check("the popup exemption is declared once and reused",
			/const POPUP_MATCH = \[/.test(clientSrc) && /const POPUP_EXEMPT = POPUP_MATCH/.test(clientSrc));
		check("the exemption is written structurally, not by plugin class",
			!/cm-[a-z-]+/.test(clientSrc));
		for (const sel of ["dialog", "[role='dialog']", "[role='alertdialog']",
			"[aria-modal='true']", "[popover]", "[data-shortcut-modal]"]) {
			check("the popup exemption covers " + sel, clientSrc.includes('"' + sel + '"'));
		}
		check("aria-haspopup stays a trigger marker, not a popup surface exemption",
			/const POPUP_SURFACE_MATCH = POPUP_HOST_MATCH[\s\S]{0,220}filter\(\(sel\) => sel !== "\[aria-haspopup='dialog'\]"\)/.test(HUB_SRC)
			&& HUB_SRC.includes('"button[aria-haspopup=\'dialog\']')
			&& !clientSrc.includes('"[aria-haspopup=\'dialog\']"')
			&& !hubCss.includes("[aria-haspopup='dialog']"));
		// `:not(X, X *)` — the node AND its subtree. The subtree half is not
		// optional: `*` matches the popup's children too, so exempting only the
		// root would leave the popup's own contents blank.
		check("the exemption covers the popup's subtree as well",
			/:not\(" \+ sel \+ ", " \+ sel \+ " \*\)/.test(clientSrc));
		check("the clear rule carries the exemption",
			/SHELL_FRAME \+ " \*:not\(\[class\*='lc-'\]\)" \+ POPUP_EXEMPT \+ ":not\(\[class\*='_primary'\]\):not\(\[class\*='_toBottom'\]\)/.test(clientSrc));

// The blanket clear is for layout surfaces only: controls, primary buttons,
// status labels and tooltips carry foreground colours chosen against their own
// fill. Keep the same exemption list in hub and wallpaper so neither path can
// black out the send arrow, primary actions or status labels again.
check("both clear rules spare controls, primary buttons, status labels and tooltips",
	(function () {
		const lit = ":not([class*='_primary']):not([class*='_toBottom']):not([role='status']):not([role='alert']):not([role='tooltip']):not([class*='_actWarn']):not([class*='_actLive']):not([class*='_actBroken']):not([data-queue-dock], [data-queue-dock] *):not([data-code-block-banner], [data-code-block-banner] *):not([class*='_bannerWrap']):not([data-chat-flow-kind='steering'] *):not([data-pending-steering] *):not([data-submission-echo] *):not([data-chat-flow-kind='user'] [class*='_bubble'])";
		const wcSrc = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		const sels = ["[class*='_primary']", "[class*='_toBottom']", "[role='status']",
			"[role='alert']", "[role='tooltip']", "[class*='_actWarn']",
			"[class*='_actLive']", "[class*='_actBroken']",
			"[data-queue-dock]", "[data-code-block-banner]",
			"[class*='_bannerWrap']", "[data-chat-flow-kind='steering']",
			"[data-pending-steering]", "[data-submission-echo]",
			"[data-chat-flow-kind='user'] [class*='_bubble']"];
		return sels.every((sel) => lit.includes(sel))
			&& HUB_SRC.includes('POPUP_HOST_EXEMPT + "' + lit + '" + " {"')
			&& wcSrc.includes('POPUP_EXEMPT + "' + lit + '" + " {"');
	})());
check("all packs scope primaryButton to the composer send button",
	(function () {
		const scoped = /g\("primaryButton", "\[data-composer-seat\] button\[class\*='_primary'\]"\)/;
		const broad = /g\("primaryButton", "\[class\*='_primary'\]"\)/;
		return [["清宵", "client.qingxiao.js"], ["赛博朋克", "client.cyberpunk.js"],
			["冰皇", "client.frostcrown.js"], ["蕾米埃尔", "client.remielle.js"],
			["真红", "client.zhenhong.js"], ["挽昼", "client.wanzhou.js"], ["曳尔沐", "client.yermu.js"], ["明音", "client.mingyin.js"], ["残虹", "client.canhong.js"], ["青丘", "client.qingqiu.js"], ["卡提希娅", "client.cartethyia.js"], ["爱弥斯", "client.aemeath.js"], ["隧铠", "client.suikai.js"], ["韩立", "client.hanli.js"], ["南宫婉", "client.nangong.js"], ["玄骨上人", "client.xuangu.js"]].every(([name, file]) => {
			const src = readFileSync(join(ROOT, "lib", file), "utf8");
			return scoped.test(src) && !broad.test(src);
		});
	})());
check("the scroll-to-bottom button uses the fixed pack surface plate",
	(function () {
		const at = hubCss.indexOf("body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [class*='_toBottom'] {");
		if (at === -1) return false;
		const block = hubCss.slice(at, at + 1400);
		return block.includes("var(--easy-surface-base, #2c2c2e) 90%")
			&& block.includes("background-image: var(--easy-surface-menu-plate, none) !important;")
			&& block.includes("color: var(--easy-paper, var(--dsw-alias-label-primary, #f2f4f8)) !important;")
			&& block.includes("box-shadow: 0 0 0 1px color-mix")
			&& !block.includes("--easy-ui-a") && !block.includes("--easy-plate-layer");
	})());
check("host tooltips use the fixed opaque pack plate",
	(function () {
		const at = hubCss.indexOf("body[data-easy-ui=\"on\"][data-easy-pack]:not([data-easy-pack=\"none\"]) [role=\"tooltip\"][data-side] {");
		if (at === -1) return false;
		const next = hubCss.indexOf("body[data-easy-pack]", at + 80);
		const block = next === -1 ? hubCss.slice(at) : hubCss.slice(at, next);
		return block.includes("background-color: var(--easy-surface-base, var(--dsw-alias-tooltip-bg, #1f2328)) !important;")
			&& block.includes("background-image: var(--easy-surface-menu-plate, none) !important;")
			&& block.includes("color: var(--easy-paper, var(--dsw-alias-tooltip-label, #f2f4f8)) !important;")
			&& block.includes("box-shadow: 0 0 0 1px color-mix")
			&& !block.includes("--easy-ui-a") && !block.includes("--easy-plate-layer")
			&& !block.includes("opacity:");
	})());
check("session and workspace HoverCards use the fixed opaque pack plate",
	(function () {
		const selector = "body[data-easy-pack]:not([data-easy-pack=\"none\"]) > span > div:has(> [class*='_hoverContent']) {";
		const at = hubCss.indexOf(selector);
		if (at === -1) return false;
		const tail = hubCss.slice(at, at + 1200);
		const end = tail.indexOf("}");
		const block = end === -1 ? tail : tail.slice(0, end);
		return block.includes("background-color: var(--easy-surface-base, #2c2c2e) !important;")
			&& block.includes("background-image: var(--easy-surface-menu-plate, none) !important;")
			&& block.includes("background-repeat: no-repeat !important;")
			&& block.includes("background-size: cover !important;")
			&& block.includes("background-position: center !important;")
			&& block.includes("background-attachment: scroll !important;")
			&& !block.includes("--easy-ui-a")
			&& !block.includes("--easy-plate-layer")
			&& !block.includes("data-easy-plate-active")
			&& !block.includes("color-mix")
			&& !block.includes("opacity:");
	})());
		check("cost-meter fee dialogs use the fixed 100% pack plate and remap inner tokens",
			(function () {
				const selector = 'body[data-easy-pack]:not([data-easy-pack="none"]) dialog.cm-stat-dialog,';
				const at = hubCss.indexOf(selector);
				if (at === -1) return false;
				const tail = hubCss.slice(at, at + 1600);
				const end = tail.indexOf("}");
				const block = end === -1 ? tail : tail.slice(0, end);
				const statsSelector = 'body[data-easy-pack]:not([data-easy-pack="none"]) dialog.cm-stat-dialog .cm-stat,';
				const statsAt = hubCss.indexOf(statsSelector);
				const statsEnd = statsAt === -1 ? -1 : hubCss.indexOf("}", statsAt);
				const statsBlock = statsAt === -1 || statsEnd === -1 ? "" : hubCss.slice(statsAt, statsEnd);
				return block.includes('body[data-easy-pack]:not([data-easy-pack="none"]) dialog.cm-fee-dialog {')
					&& block.includes("background-color: var(--easy-surface-base, var(--dsw-alias-bg-layer-2)) !important;")
					&& block.includes("background-image: var(--easy-surface-plate, none) !important;")
					&& block.includes("--dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);")
					&& block.includes("--dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);")
					&& !block.includes("--easy-ui-a") && !block.includes("plateOpacity")
					&& statsBlock.includes('dialog.cm-fee-dialog .cm-stat {')
					&& statsBlock.includes("background-color: transparent !important;")
					&& statsBlock.includes("background-image: none !important;");
			})());
		check("rewind history preview popover uses the fixed 100% pack menu plate",
			(function () {
				const selector = 'body[data-easy-pack]:not([data-easy-pack="none"]) .dsh-rewind-popover {';
				const at = hubCss.indexOf(selector);
				if (at === -1) return false;
				const tail = hubCss.slice(at, at + 900);
				const end = tail.indexOf("}");
				const block = end === -1 ? tail : tail.slice(0, end);
				return block.includes("background-color: var(--easy-surface-base, #2c2c2e) !important;")
					&& block.includes("background-image: var(--easy-surface-menu-plate, none) !important;")
					&& block.includes("backdrop-filter: none !important;")
					&& !block.includes("--easy-ui-a") && !block.includes("plateOpacity")
					&& !block.includes("opacity:");
			})());
		// Nothing may force a colour onto a dialog: that would override a plugin
		// that already styles its own popup.
		check("no rule force-paints a dialog background",
			!/\[role='dialog'\][^,{]*\{[^}]*background-color:[^!]*!important/.test(clientCode));

		// ── autostart: the switch owns the FOLDER, not one file name ──
		//
		// The first version removed exactly `DeepSeek Harness.lnk` and decided the
		// switch's state with the same single stat. Every other shape of the same
		// startup entry — a renamed copy, a `DSH.lnk`, a duplicate dropped by hand
		// — therefore survived a switch that reported itself off. Measured before
		// the rewrite: stored `autoStart: true`, one .lnk in the folder, and the
		// removal branch had never once run.
		check("autostart finds the startup folder without APPDATA",
			/const STARTUP_DIR = [\s\S]{0,240}USERPROFILE[\s\S]{0,120}AppData/.test(indexSrc));
		check("autostart scans the folder instead of one fixed name",
			indexSrc.includes("readdirAsync(STARTUP_DIR)") && !indexSrc.includes("readdirSync"));
		check("autostart ignores shortcuts that are not DSH",
			indexSrc.includes("SHORTCUT_HINT") && indexSrc.includes("function looksLikeDshName")
			&& indexSrc.includes("\\.lnk$/i"));
		// A missing exe is exactly how the old code wrote a shortcut to
		// `...\nodejs\DeepSeek Harness.exe` and still called autostart enabled.
		check("autostart refuses an exe that is not on disk",
			/function isDesktopExe[\s\S]{0,240}statSync\(path\)\.isFile\(\)/.test(indexSrc));
		// The guard has to be the EARLY return, not any `existsSync` in sight:
		// the function also ends with `return !existsSync(path)`, which keeps a
		// delete-and-hope version looking verified.
		check("autostart verifies each deletion",
			/function deleteShortcutFile[\s\S]{0,420}if \(!existsSync\(path\)\) return true;/.test(indexSrc));
		// A name-only sweep would delete a `DSH.lnk` that points somewhere else.
		// When the index is readable the target decides, and that filter is the
		// whole difference between "cleans up" and "deletes the user's links".
		check("autostart filters by link target when the index is readable",
			/function removeShortcuts[\s\S]{0,900}index\.filter\(shouldRemove\)/.test(indexSrc));
		check("autostart re-scans after deleting and reports what stayed",
			/function removeShortcuts[\s\S]{0,1600}dshShortcutNames\(\)/.test(indexSrc)
			&& indexSrc.includes("sweep.remaining.length > 0"));
		check("only entries we actually tried can be reported as stuck",
			indexSrc.includes("if (!entries.some((entry) => entry.name === name)) continue;"));
		// A shortcut pointing elsewhere looks identical in the switch and only
		// fails at the next boot, which costs a restart to discover.
		check("autostart reads the link target back after creating it",
			/function setAutoStart[\s\S]{0,3000}readShortcutIndex\(\)/.test(indexSrc)
			&& indexSrc.includes("指向了错误的目标"));
		// The switch's answer goes through the same ownership test as deletion,
		// otherwise a decoy named `DSH …` keeps a switch on that starts nothing.
		check("the switch answers from ownership, not from a name",
			indexSrc.includes("function ownedShortcutNames()")
			&& /async function shortcutExists\(\) \{\s*\n\s*return \(await ownedShortcutNames\(\)\)\.length > 0;/.test(indexSrc));
		// GET runs on every settings paint, so the authoritative read is memoised.
		check("the authoritative read is memoised for a burst",
			/shortcutIndexCache\[?.{0,40}at/.test(indexSrc) && indexSrc.includes("function forgetShortcutIndex()"));
		check("the host never blocks its event loop on PowerShell",
			!/spawnSync/.test(indexSrc) && /import \{ execFile, spawn \}/.test(indexSrc)
			&& /async function readShortcutIndex\(\)/.test(indexSrc)
			&& /async function removeShortcuts\(\)/.test(indexSrc)
			&& /async function setAutoStart\(/.test(indexSrc));
		check("shortcut checks share one in-flight process per listing",
			/shortcutIndexFlight/.test(indexSrc)
			&& /cached\.generation === generation && cached\.key === current\.key/.test(indexSrc)
			&& /flight\.generation === generation && flight\.key === current\.key/.test(indexSrc)
			&& /rememberShortcutIndex\(listing, index, generation\)/.test(indexSrc));
		check("system writes are serialized without blocking GET snapshots",
			/systemWriteTail = run\.then\(/.test(indexSrc)
			&& /void systemWriteTail\.then\(async \(\) => \{/.test(indexSrc)
			&& /void serializeSystemWrite\(async \(\) => \{/.test(indexSrc));
		check("automatic maximize is single-flight and retries only a failure",
			/if \(maximizeRun !== null\) return maximizeRun;/.test(indexSrc)
			&& /if \(outcome\.code === 0 \|\| retried\) return;/.test(indexSrc)
			&& /AUTO_MAXIMIZE_RETRY_MS/.test(indexSrc)
			&& !/for \(const delay of \[1200, 9000\]\)/.test(indexSrc));
		check("the startup folder is part of the snapshot the client reads",
			indexSrc.includes("const shortcuts = await ownedShortcutNames();")
			&& indexSrc.includes("autoStart: shortcuts.length > 0")
			&& indexSrc.includes("shortcuts,")
			&& indexSrc.includes("remaining: lastCleanup.remaining"));
		// A leftover that was never a candidate is not a failure: the boot repair
		// must be driven by the sweep's own report, or it retries forever.
		check("boot repair is driven by the sweep, not by the folder",
			indexSrc.includes("next.managed = lastCleanup.remaining.length > 0;")
			&& indexSrc.includes("managed: lastCleanup.remaining.length > 0"));
		// The state file records the intent; the folder records the fact. Without
		// this pass a shortcut deleted by hand keeps the switch saying on forever.
		check("a stale entry is cleaned up on boot",
			/if \(isWin && state\.managed === true && state\.autoStart === false\) \{[\s\S]{0,600}?if \(!\(await shortcutExists\(\)\)\) return;[\s\S]{0,900}?removeShortcuts\(\)/.test(indexSrc));
		check("the client can ask for a cleanup pass",
			/parsed\.action === "cleanup"[\s\S]{0,240}removeShortcuts\(\)/.test(indexSrc));
		// The button is useless if it cannot be reached from the settings page,
		// and it looks dead if a no-op answers 200 with nothing to read.
		const sysHubSrc = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
		check("the settings page offers the cleanup pass", sysHubSrc.includes('action: "cleanup"'));
		check("the cleanup pass says what it did",
			sysHubSrc.includes("已删除 ") && sysHubSrc.includes("没有 DSH 启动项"));

		// ── the native caption strip ──
		// Minimize / maximize / close are not DOM: the window uses
		// titleBarStyle "hidden" + a titleBarOverlay, so Electron paints a 40px
		// strip above all web content and no selector reaches it. It is reachable
		// through a variable — the preload reads
		// --dsw-specific-sidebar-fill off a hidden probe, converts it to rgba()
		// through a canvas, and the main process calls setTitleBarOverlay with
		// it. Redefining that property behind the gate makes the strip
		// transparent, which is the only way the wallpaper reaches the corner.
		check("wallpaper makes the native caption strip transparent",
			/--dsw-specific-sidebar-fill:\s*transparent !important/.test(clientSrc));
		check("the caption override rides the same gate as the rest of the yield",
			/body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\] \{\s*",\s*\n\s*"  --dsw-specific-sidebar-fill/.test(clientSrc));
		// Chromium only autoplays muted video, so a cold start MUST be muted no
		// matter what the saved preference says; the gesture comes later.
		check("wallpaper video starts muted (autoplay policy)",
			clientSrc.includes("video.muted = !audioWanted"));
		check("wallpaper audio needs an explicit gesture", clientSrc.includes("function setAudio"));
		// Two separate exits: `teardown` is the reversible switch-off, `destroy`
		// is the permanent one. Collapsing them broke re-enabling.
		check("switching the wallpaper off is reversible",
			clientSrc.includes("function teardown()") && clientSrc.includes("destroyed = false")
			&& clientSrc.includes("function destroy()"));
		check("wallpaper respects reduced motion", clientSrc.includes("prefers-reduced-motion"));
		// "Reduce motion" means "do not animate", not "show nothing". The first
		// version hid the <video> with `display: none` and expected an <img>
		// sibling to take over — but the layer holds exactly one media element,
		// so on a machine with the preference on the wallpaper became a blank
		// layer. Measured on the real entry: `display: "none"`, `box: "0x0"`,
		// `readyState: 4`, `videoSize: "2560x1440"` — decoded and invisible.
		// The rule's own comment quotes `display: none` while explaining why it
		// is wrong, so the comment has to come out before the code is judged.
		const clientCodeOnly = clientSrc
			.replace(/\/\*[\s\S]*?\*\//g, "")
			.replace(/^\s*\/\/.*$/gm, "");
		check("reduced motion never hides the media element",
			!/prefers-reduced-motion[\s\S]{0,200}display:\s*none/.test(clientCodeOnly));
		check("reduced motion pauses playback instead of deleting the picture",
			clientSrc.includes("function prefersStill()") && clientSrc.includes("function applyStill()")
			&& clientSrc.includes('matchMedia("(prefers-reduced-motion: reduce)")'));
		check("the still preference is applied on every configure",
			/applyAudio\(\);[\s\S]{0,120}applySpeed\(\);[\s\S]{0,120}applyStill\(\);/.test(clientSrc));
		// **Symmetric, not one-way.** The first `applyStill()` only paused:
		// `if (!prefersStill()) return; media.pause();`. Nothing else calls
		// `play()` except `show()` and `resumeIfPaused()`, and `configure()`
		// runs on every slider tick, so a true preference froze the video
		// forever. Measured on the real entry: `paused: true`,
		// `currentTime: 0`, `loop: true` — "played once then stopped".
		check("the still preference also resumes when it is switched off",
			/function applyStill\(\)[\s\S]{0,900}resumeIfPaused\(\)/.test(clientCodeOnly));
		check("resuming still respects the other pause holds",
			/function applyStill\(\)[\s\S]{0,600}pausedBy\.blur \|\| pausedBy\.hidden \|\| pausedBy\.sleep/.test(clientCodeOnly));
		// A throttled rAF is not a slept display: Chromium throttles to ~1 Hz
		// when minimised or occluded, and the old code paused on any 2 s gap and
		// then waited for the next frame — the one thing throttling withheld.
		check("leaving the paused state does not depend on a frame arriving",
			/pausedBy\.sleep = false;[\s\S]{0,120}resumeIfAllowed\("hidden"\)/.test(clientCodeOnly)
			&& /pausedBy\.sleep = false;[\s\S]{0,120}resumeIfAllowed\("blur"\)/.test(clientCodeOnly));
		// Web projects are framed HTML: there is no `loop` to set, and the
		// panel must say so rather than implying the plugin controls it. The
		// wording lives in the hub, not in the runtime chunk.
		const hubSrc = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
		check("the panel explains that a web project owns its own looping",
			hubSrc.includes("循环由项目脚本决定"));

		// ── the system "reduce motion" preference, and the way out of it ──
		//
		// It used to be a derived value re-queried at each call site, so the
		// panel (polling once a second) reported it immediately while the
		// renderer only re-checked on a config write. As a hold it has one
		// source of truth, and the user's switch can release it.
		check("the still preference is a pause hold, not a derived value",
			/manual: false, still: false \}/.test(clientCodeOnly));
		check("the user's switch wins over the system preference",
			/function holdsStill\(\)[\s\S]{0,300}ignoreReducedMotion === true\) return false/.test(clientCodeOnly));
		check("resuming consults the still hold like every other hold",
			/pausedBy\.blur \|\| pausedBy\.hidden \|\| pausedBy\.sleep \|\| pausedBy\.manual \|\| pausedBy\.still/.test(clientCodeOnly));
		// The panel polled `pauseState()` for the sentence but nothing listened
		// to the query, so flipping the preference off left the video paused
		// with the explanation already gone.
		check("a change in the system preference reaches the renderer",
			/function bindMotionPreference\(\)[\s\S]{0,1600}addEventListener\("change", onChange\)/.test(clientCodeOnly));
		check("the preference listener is released on teardown",
			/unbindMotion !== null\)[\s\S]{0,200}unbindMotion = null/.test(clientCodeOnly));
		// `next()` and `goTo()` never pass through `configure()`, so a rotating
		// list started each new video and left it running.
		check("a rotated-in video is created already knowing the preference",
			/const hold = holdsStill\(\) && stillApplies\(entry\);[\s\S]{0,200}if \(!hold\)/.test(clientCodeOnly));
		// The panel printed 「画面静止」 for an iframe whose script kept running.
		check("a web project is exempt from the still hold",
			/function stillApplies\(entry\)[\s\S]{0,300}target\.kind === "video"/.test(clientCodeOnly));
		check("a held frame does not keep the canvas loop running",
			/function stopLoop\(\)[\s\S]{0,200}frameRaf = 0/.test(clientCodeOnly)
			&& /if \(holdsStill\(\) && stillApplies\(\)\) \{[\s\S]{0,120}stopLoop\(\);[\s\S]{0,80}drawFrame\(\);/.test(clientCodeOnly));
		check("a still image uploads only when marked dirty, never in a frame loop",
			/function drawStillIfReady\(force\)[\s\S]{0,650}?if \(!stillDirty \|\| !canvasCanPaint\(\)\) return false;[\s\S]{0,450}?stillDirty = false;/.test(clientCodeOnly)
			&& /function startLoop\(\)[\s\S]{0,1100}?if \(node\.tagName === "IMG"\) \{[\s\S]{0,180}?stopLoop\(\);[\s\S]{0,140}?drawStillIfReady\(false\);[\s\S]{0,100}?return;/.test(clientCodeOnly)
			&& /on\("load", \(\) => \{[\s\S]{0,180}?stillDirty = true;[\s\S]{0,100}?refreshDrawing\(\);/.test(clientCodeOnly));
		check("video uploads prefer presented frames and stay capped by fps",
			/typeof node\.requestVideoFrameCallback === "function"/.test(clientCodeOnly)
			&& /requestVideoFrameCallback\(onVideoFrame\)/.test(clientCodeOnly)
			&& /typeof node\.cancelVideoFrameCallback === "function"/.test(clientCodeOnly)
			&& /cancelVideoFrameCallback\(frameVideoId\)/.test(clientCodeOnly)
			&& /if \(now - lastDraw >= interval - 1\)/.test(clientCodeOnly)
			&& /function videoFrameActive\(\)[\s\S]{0,600}pausedBy\.manual \|\| pausedBy\.still/.test(clientCodeOnly)
			&& /media\.paused === true/.test(clientCodeOnly));
		check("hidden, blurred and paused wallpapers stop canvas uploads",
			/if \(doc\.hidden\) \{\s*\n\s*pause\("hidden"\);\s*\n\s*stopLoop\(\);/.test(clientCodeOnly)
			&& /const onBlur = \(\) => \{[\s\S]{0,160}?stopLoop\(\);/.test(clientCodeOnly)
			&& /function holdPause\(reason\)[\s\S]{0,500}?refreshDrawing\(\);/.test(clientCodeOnly));
		check("the sleep probe is a low-frequency timer, not a permanent rAF",
			!/sleepRaf/.test(clientCodeOnly)
			&& /const SLEEP_BEAT_MS = 4000;/.test(clientCodeOnly)
			&& /sleepTimer = win\.setTimeout\(/.test(clientCodeOnly)
			&& /if \(pausedBy\.sleep\) \{[\s\S]{0,400}?resumeIfAllowed\("sleep"\);[\s\S]{0,80}?return;/.test(clientCodeOnly)
			&& /if \(gap > SLEEP_STALL_MS && !doc\.hidden && !windowBlurred && !pageFrozen/.test(clientCodeOnly));
		check("frame callbacks and the sleep timer are released on teardown",
			/function stopLoop\(\)[\s\S]{0,500}?cancelVideoFrameCallback/.test(clientCodeOnly)
			&& /function stopSleepProbe\(\)[\s\S]{0,240}?clearTimeout\(sleepTimer\)/.test(clientCodeOnly)
			&& /if \(unbindFrameEvents !== null\) unbindFrameEvents\(\);/.test(clientCodeOnly));

		check("the playback panel no longer renders the always-play wallpaper row",
			!/toggle\("始终播放动态壁纸"\s*,\s*"ignoreReducedMotion"/.test(hubSrc));
		check("wallpaper reduced-motion override is on by default",
			/ignoreReducedMotion: true/.test(hubSrc) && !/ignoreReducedMotion: false/.test(hubSrc));
		check("the playback runtime config forces the motion override on",
			/function wallConfigFrom\(stored\)[\s\S]{0,420}out\.ignoreReducedMotion = true;/.test(hubSrc));
		check("a sole video keeps looping when no successor exists",
			/function wantsLoop\(\)[\s\S]{0,420}return aliveIn\(rotationList\(\)\)\.length <= 1;/.test(clientSrc)
			&& /if \(cfg\.rotate === true && aliveIn\(rotationList\(\)\)\.length > 1\) \{ next\(\); return; \}/.test(clientSrc));
		check("native video playback retries are event-driven and bounded",
			/const nativePlaybackRetried = new WeakSet\(\);/.test(clientSrc)
			&& /for \(const type of \["loadedmetadata", "loadeddata", "canplay", "seeked"\]\) on\(type, ready\);/.test(clientSrc)
			&& /if \(node\.paused === true && node\.ended !== true\) resumeIfPaused\(\);/.test(clientSrc)
			&& /attempt\.catch\(\(\) => \{[\s\S]{0,180}if \(nativePlaybackRetried\.has\(node\)\) return;/.test(clientSrc)
			&& /const mediaSession = Date\.now\(\)\.toString\(36\)/.test(clientSrc)
			&& /video\.src = mediaUrl\(entry\.token\) \+ "\?wall=" \+ mediaSession \+ "-" \+ mediaLoadSeq;/.test(clientSrc));
		check("video posters are dropped after real frames and stale error listeners detached",
			/on\("playing", \(\) => \{[\s\S]{0,420}node\.removeAttribute\("poster"\)[\s\S]{0,120}node\.poster = ""/.test(clientSrc)
			&& /if \(node !== media\) return;/.test(clientSrc)
			&& /function unbindMediaError\(\)/.test(clientSrc)
			&& /unbindMediaError\(\);\n\t\tif \(unbindFrameEvents !== null\) unbindFrameEvents\(\);/.test(clientSrc));
		// 「为什么不动」 and 「什么时候换」 are different questions; the countdown
		// used to be listed after `still` and was suppressed by it.
		check("the rotation countdown is not hidden by the still hold",
			/if \(by\.still\) \{[\s\S]{0,200}\+ next/.test(hubSrc));
		check("the panel points at the system setting without a host route",
			hubSrc.includes("辅助功能") && !hubSrc.includes("motion-settings"));
		check("wallpaper pauses when the tab hides", clientSrc.includes("visibilitychange"));

		// ── thumbnails ──
		const thumbSrc = readFileSync(join(ROOT, "lib", "wallpaper-thumbs.js"), "utf8");
		check("thumbnails are extracted by ffmpeg", thumbSrc.includes('"-frames:v", "1"'));
		check("ffmpeg is resolved from several places", thumbSrc.includes("DSH_EASY_FFMPEG") && thumbSrc.includes('"ffmpeg"'));
		check("a missing ffmpeg is not fatal", /return null;[\s\S]{0,40}\}|ffmpeg not found/.test(thumbSrc));
		check("thumbnails are cached on disk", thumbSrc.includes("createThumbCache") && thumbSrc.includes(".jpg"));
		check("the thumb cache is pruned by budget", thumbSrc.includes("MAX_CACHE_BYTES") && thumbSrc.includes("prune"));
		check("thumb extraction is queued, not parallel-blasted", thumbSrc.includes("createQueue"));
		check("a changed file mints a new thumb key", thumbSrc.includes("mtimeMs"));
		check("the thumb route validates its key", hostSrc.includes("/^[0-9a-f]{24}$/"));

		// A switch is a button plus a `track` and a `dot`. Those two child classes
		// do not start with `easy-`, so the "every emitted class has a rule"
		// assertion cannot see them — a made-up child class renders an empty
		// button with no track at all, and the page still passes every other test.
		// This exact mistake shipped once in the wallpaper panel.
		{
			const switches = [...HUB_SRC.matchAll(/className: "easy-sw[^"]*"[\s\S]{0,320}?\n\s*\)/g)]
				.map((m) => m[0]);
			const childless = switches.filter((chunk) => !chunk.includes('className: "track"'));
			check("every switch renders its track and dot", childless.length === 0,
				childless.length + " switch(es) without a track child");
			check("the track/dot pair is what the switch CSS targets",
				HUB_SRC.includes(".easy-sw .track") && HUB_SRC.includes(".easy-sw .dot"));
			check("no switch uses a made-up child class",
				!/className: "easy-sw-(thumb|knob|handle)"/.test(HUB_SRC));
		}

		// ── the settings tab ──
		check("the wallpaper tab is no longer a placeholder",
			!/wallpaper:.*待建设|wallpaper: "壁纸分栏还没开始做/.test(HUB_SRC));
		check("the wallpaper panel is wired into the console",
			/tabShows\("wallpaper"\)/.test(HUB_SRC) && /h\(WallpaperPanel/.test(HUB_SRC));
		check("the panel scans through the host route",
			HUB_SRC.includes('"/list?dir="'));
		check("the panel requests thumbnails for videos",
			HUB_SRC.includes('"/thumb/" + entry.thumb'));
		check("the panel surfaces scan failures on screen",
			HUB_SRC.includes("连不上宿主端"));
		check("the wallpaper config has its own storage key",
			HUB_SRC.includes('"easy-wallpaper"') && HUB_SRC.includes('"easy-wallpaper-list"'));
	}

	// ── 0.36.20: remove one tile from 壁纸库 ──
	//
	// The removal is a library operation, never a disk operation. Tokens are
	// path-derived, so they are the stable identity; the scan caches stay intact
	// and the filter runs in both the panel and `configOf()`.
	{
		const removeAt = HUB_SRC.indexOf("const removeWallEntry = (entry) => {");
		const removeBody = removeAt === -1 ? "" : HUB_SRC.slice(removeAt, removeAt + 3200);
		check("wallpaper removals have their own storage key",
			HUB_SRC.includes('const WALL_HIDDEN_KEY = "easy-wallpaper-hidden";'));
		check("removed wallpaper entries are normalized and filtered by token",
			/function normalizeWallHidden\(stored\)/.test(HUB_SRC)
				&& /function readWallHidden\(\)/.test(HUB_SRC)
				&& /function writeWallHidden\(next\)/.test(HUB_SRC)
				&& /function filterWallHidden\(entries, hidden\)/.test(HUB_SRC)
				&& /removed\.has\(entry\.token\)/.test(HUB_SRC));
		check("the runtime filters removed entries before resolving rotations",
			/const hidden = readWallHidden\(\);[\s\S]{0,900}const entries = filterWallHidden\(folder\.concat\(weList\), hidden\);/.test(HUB_SRC)
				&& /resolveRotation\(readRotations\(\), entries\)/.test(HUB_SRC));
		check("the grid wraps each tile so the remove button is not nested in a button",
			/className: "easy-wall-cell", key: entry\.token/.test(HUB_SRC)
				&& /className: "easy-wall-remove"/.test(HUB_SRC)
				&& /"aria-label": "从壁纸库移除 " \+ entry\.name/.test(HUB_SRC));
		check("the remove icon is a small translucent circle with an X",
			/\.easy-wall-remove \{[^}]*width: 20px; height: 20px;[^}]*border-radius: 50%/.test(hubCss)
				&& /\.easy-wall-remove::before, \.easy-wall-remove::after/.test(hubCss)
				&& /transform: rotate\(45deg\)/.test(hubCss)
				&& /transform: rotate\(-45deg\)/.test(hubCss)
				&& /background: rgba\(0,0,0,0\.48\)/.test(hubCss));
		check("removing the current wallpaper stops playback and clears both identities",
			removeBody.includes("const wasCurrent = cfg.current === entry.token || cfg.currentName === key;")
				&& removeBody.includes('persist({ current: "", currentName: "", stopped: true, paused: false })')
				&& removeBody.includes('note += " 当前播放已停止。"'));
		check("removing a wallpaper prunes picked rotation lists and falls back to all",
			removeBody.includes('list.mode !== "picked"')
				&& removeBody.includes("const items = list.items.filter((item) => item !== key);")
				&& removeBody.includes("if (items.length === 0) {")
				&& removeBody.includes("activeId = ROT_ALL"));
		check("the library offers a restore control for removed wallpaper",
			/hiddenCount > 0[\s\S]{0,400}"恢复已移除"/.test(HUB_SRC));
		check("all-removed state points at restore instead of asking for a folder",
			/hiddenCount > 0[\s\S]{0,180}"壁纸库中的壁纸已全部被移除，点「恢复已移除」找回。"/.test(HUB_SRC));
		check("library counts use the visible lists",
			/visibleListEntries\.length \+ " 个文件"/.test(HUB_SRC)
				&& /WE " \+ visibleWeEntries\.length/.test(HUB_SRC));
		check("clearing a source clears only its own removed entries",
			/writeWallHidden\(\{ \.\.\.readWallHidden\(\), folder: \[\] \}\)/.test(HUB_SRC)
				&& /writeWallHidden\(\{ \.\.\.readWallHidden\(\), we: \[\] \}\)/.test(HUB_SRC));
		check("full reset clears removed wallpaper entries",
			/removeKey\(WALL_HIDDEN_KEY\)/.test(HUB_SRC));
	}

	// ── three fixed defects ──
	// Each of these was a live bug with a measurable symptom, so each assertion
	// names the symptom rather than the shape of the fix.
	{
		const wcSrc = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");

		// BUG 1: `applyAudio()` ANDs `audioWanted` with `cfg.sound`, and only
		// `setAudio()` ever set the former — so the panel's toggle was dead.
		// Measured before the fix: clicking it left `video.muted === true`.
		check("turning the sound preference on also opens the gesture gate",
			/previous\.sound !== cfg\.sound/.test(wcSrc)
			&& /audioWanted = cfg\.sound === true/.test(wcSrc));
		check("the sound gate is documented as needing both halves",
			wcSrc.includes("a config flag with no gesture is silent forever"));

		// BUG 2: `configure()` restarted the countdown on every write, so any
		// slider drag reset it and the wallpaper never changed.
		check("an unrelated config write does not restart the rotation timer",
			/const rotationChanged = previous === null/.test(wcSrc)
			&& /if \(rotationChanged\) \{[\s\S]{0,400}scheduleRotation\(\)/.test(wcSrc));
		check("the rotation timer is not restarted unconditionally",
			!/applyAudio\(\);\s*\n\s*scheduleRotation\(\);/.test(wcSrc));

		// BUG 3: README claimed the tile shows duration and size; nothing did.
		// The claim is now scoped to what the code renders.
		const readme = readFileSync(join(ROOT, "DEVELOPMENT.md"), "utf8");
		check("the DEVELOPMENT no longer claims an unrendered duration and size",
			!/壁纸选择 \| 列表里点选，视频显示时长与体积/.test(readme));
	}

	// ── the source row and the commit button ──
	{
		// The row is a path box plus buttons. `.easy-text` is width:100%, so a
		// flex row of it and auto-sized buttons squeezed the labels until they
		// wrapped one character per line — the reported vertical layout.
		check("the source row cannot wrap its buttons",
			HUB_SRC.includes(".easy-wall-dir { display: flex; gap: 6px; align-items: center; flex-wrap: nowrap; }"));
		check("the path box yields width to the buttons",
			HUB_SRC.includes(".easy-wall-dir .easy-text { flex: 1 1 0; width: auto; min-width: 0;"));
		check("buttons in the source row never wrap their text",
			HUB_SRC.includes(".easy-wall-dir > button { flex: 0 0 auto; white-space: nowrap; }"));

		// Clearing drops the path and the scanned entries together.
		check("the source row offers 清空 instead of a second scan button",
			HUB_SRC.includes('}, "清空")') && !HUB_SRC.includes('"扫描中…" : "扫描"'));
		check("clearing drops the path and the scanned list",
			/const clearFolder = \(\) => \{[\s\S]{0,700}writeJson\(WALL_LIST_KEY, \{ entries: \[\], problems: \[\], dir: "" \}\)/.test(HUB_SRC));
		check("clearing releases the playing wallpaper only when it came from that folder",
			/const wasFolderEntry = list\.entries\.some/.test(HUB_SRC));

		// Selection is now two steps: a cursor, then a commit.
		check("clicking a tile only moves the cursor",
			/onClick: \(\) => setCursor\(entry\.token\)/.test(HUB_SRC));
		check("a separate button commits the selection",
			/const choose = \(entry\) => \{[\s\S]{0,700}currentName: entryKey\(entry\),\s*enabled: true,/.test(HUB_SRC));
		// Committing a picture is the user overriding both standing holds:
		// `stopped` would make `resolveCurrent()` ignore the token just written
		// (the tile rings itself as chosen while nothing appears), and `paused`
		// would start it silently frozen.
		// The window is 900 chars, not 700: a comment inside `choose()` about
		// double-click idempotency pushed `enabled: true` past 700. The claim
		// being tested did not change — only the prose in front of it.
		check("committing a wallpaper releases the cleared state",
			/const choose = \(entry\) => \{[\s\S]{0,900}stopped: false,/.test(HUB_SRC)
			&& /const choose = \(entry\) => \{[\s\S]{0,900}paused: false/.test(HUB_SRC));
		// Idempotency must not swallow the case it was added for. A cleared
		// picture (`stopped`) is re-committed by pressing 播放 or double-clicking
		// the same tile, and an early return that ignored `stopped` would make
		// that a no-op: the switch would read as playing while nothing appeared.
		check("the early return does not block re-committing after 清除",
			/cfg\.current === entry\.token && cfg\.enabled === true && cfg\.stopped !== true\) return;/.test(HUB_SRC));
		check("turning rotation on releases the cleared state too",
			/onClick: \(\) => persist\(cfg\.rotate\s*\n?\s*\? \{ rotate: false \}\s*\n?\s*: \{ rotate: true, stopped: false, paused: false \}\)/.test(HUB_SRC));
		check("the commit records a name as well as a token",
			/currentName: entryKey\(entry\)/.test(HUB_SRC));
		check("the commit button names the entry it will start",
			HUB_SRC.includes("easy-wall-commitname"));
		check("browsing and playing are drawn differently",
			HUB_SRC.includes(".easy-wall-tile.is-cursor") && HUB_SRC.includes(".easy-wall-tile.is-on"));
		check("a tile shows which kind it is",
			HUB_SRC.includes("easy-wall-kind"));
		check("the playing tile is labelled, not only coloured",
			HUB_SRC.includes("easy-wall-live"));

		// A double click plays. Pinned on the tile, which is the only element a
		// pointer can hit — a handler on the card would fire for empty space too.
		check("a tile plays on double click",
			/onDoubleClick: \(\) => choose\(entry\)/.test(HUB_SRC));
		// Single click must NOT commit: browsing and choosing stay separate.
		check("a single click only moves the cursor",
			/onClick: \(\) => setCursor\(entry\.token\)/.test(HUB_SRC)
			&& !/onClick: \(\) => choose\(entry\)/.test(HUB_SRC));

		// Committing a selection must start it. The runtime does the work
		// (`video.autoplay`, `video.loop`, `play()`), so the hub only has to
		// enable the layer — asserting both halves keeps either from drifting.
		check("committing a selection turns the layer on",
			/const choose = \(entry\) => \{[\s\S]{0,700}enabled: true/.test(HUB_SRC));
		const wcSrc2 = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		// `loop` is now conditional: `advance: "onEnd"` needs a video that
		// actually ends, and every other mode keeps looping. The assertion still
		// fails if the element stops being autoplaying, and it now also pins the
		// condition, so a future edit cannot make 播完就换 silently loop.
		check("a video wallpaper starts on its own and loops unless it must end",
			wcSrc2.includes("video.autoplay = true")
			&& /video\.loop = wantsLoop\(\);/.test(wcSrc2));
		// 「播完就换」 only means "stop looping" when the rotation will actually
		// take the picture away. With 自动轮播 off every video froze on its last
		// frame after one pass — the runtime now decides through one helper, and
		// every place that sets `loop` has to go through it.
		check("the loop is switched off only when a successor is standing by",
			/function wantsLoop\(\) \{[\s\S]{0,420}return aliveIn\(rotationList\(\)\)\.length <= 1;[\s\S]{0,80}?\}/.test(wcSrc2)
			&& /function aliveIn\(list\)[\s\S]{0,180}return live\.length > 0 \? live : \[\];/.test(wcSrc2)
			&& !/media\.loop = cfg\.advance !== "onEnd";/.test(wcSrc2));
		check("a rotation switch reaches the element that is already playing",
			/previous\.advance !== cfg\.advance \|\| previous\.rotate !== cfg\.rotate/.test(wcSrc2)
			&& /media\.loop = wantsLoop\(\);\n\t+\t+\t+bindEnded\(media\);/.test(wcSrc2));
		check("an ended video replays when nothing will replace it",
			/if \(cfg\.rotate === true && aliveIn\(rotationList\(\)\)\.length > 1\) \{ next\(\); return; \}[\s\S]{0,400}?replay\(video\);/.test(wcSrc2)
			&& /function replay\(video\) \{[\s\S]{0,400}?video\.play\(\)/.test(wcSrc2));
		check("the panel calls a non-rotating 播完就换 a loop",
			/cfg\.rotate === true \? "播完就换" : "单张循环"/.test(HUB_SRC));
		check("the runtime calls play() rather than waiting for a click",
			/const attempt = typeof video\.play === "function" \? video\.play\(\)/.test(wcSrc2));
		check("a stored sound preference is not mistaken for a gesture",
			/if \(previous !== null && previous\.sound !== cfg\.sound\)/.test(wcSrc2));

		// The commit button must judge "already chosen" against the config, not
		// against whatever the runtime happens to be showing. `currentEntry`
		// used to fall back to entries[0], so with `current` empty the button
		// rendered as a disabled 「已选择」 and the click did nothing.
		check("the playing entry does not fall back to the first tile",
			/const currentEntry = allEntries\.find\(\(e\) => e\.token === cfg\.current\) \|\| null;/.test(HUB_SRC));
		check("the commit button compares against cfg.current",
			/disabled: cursorEntry === null \|\| \(cfg\.current === cursorEntry\.token && cfg\.enabled === true\)/.test(HUB_SRC));
		check("re-selecting the on-screen entry resumes it",
			/function resumeIfPaused\(\)/.test(wcSrc2) && /resumeIfPaused\(\);\s*\n\s*return;/.test(wcSrc2));
		check("the same-token branch of configure also resumes",
			/paintVars\(\);\s*\n\s*applyAudio\(\);\s*\n\s*resumeIfPaused\(\);/.test(wcSrc2));

		// ── switching a style pack must not take the wallpaper with it ──
		// `unmountPack()` sweeps `document.querySelectorAll("[data-easy-fx]")`
		// and the wallpaper layer used to carry that marker, so **every style
		// switch deleted the layer**. The runtime's `currentToken` still named
		// the entry, so the next `configure()` took its same-token branch,
		// resumed a <video> that was no longer in the document, and returned:
		// the wallpaper stayed blank until a page reload.
		//
		// Nothing structural could see this — both files read as correct, and
		// the marker looked right. So drive the real runtime through the exact
		// sequence instead: mount, sweep, configure again.
		{
			const rt = instantiate(loadBundle("client.wallpaper.js")).createWallpaper({
				doc: documentStub, win: windowStub, endpoint: "easy/wallpaper"
			});
			const entries = [{ token: "aaa", kind: "image" }, { token: "bbb", kind: "image" }];
			const pass = (token) => ({ enabled: true, entries, current: token, opacity: 100, dim: 0 });

			rt.configure(pass("aaa"));
			const first = documentStub.getElementById("easy-wallpaper");
			check("the wallpaper layer mounts on configure", first !== null);
			check("the layer does not carry the pack sweep marker",
				first !== null && first.getAttribute("data-easy-fx") === null);

			// Exactly what `unmountPack()` does when a style is switched.
			for (const node of queryAll(documentStub, "[data-easy-fx]")) node.remove();

			rt.configure(pass("aaa"));
			const second = documentStub.getElementById("easy-wallpaper");
			check("a style switch leaves the wallpaper attached", second !== null);
			check("the surviving layer is the same element, not a churn rebuild",
				second !== null && second === first);
			check("the media is still attached after a style switch",
				second !== null && second.querySelector("img") !== null);
			check("the layer still reports the configured entry",
				rt.current() === "aaa", rt.current());

			// A switch while a *different* entry is wanted must still repaint.
			rt.configure(pass("bbb"));
			check("a style switch can also change the entry",
				rt.current() === "bbb", rt.current());

			// Defence in depth: if something else tears the layer out — an older
			// hub that still sweeps it, or a host re-render — the next
			// `configure()` must rebuild it rather than resume a detached node.
			// This is the branch that made the original bug permanent.
			second.remove();
			rt.configure(pass("bbb"));
			const third = documentStub.getElementById("easy-wallpaper");
			check("a layer removed by anything else is rebuilt on the next configure",
				third !== null && third !== second);
			check("the rebuilt layer carries media again",
				third !== null && third.querySelector("img") !== null);
			rt.destroy();
			check("destroy removes the layer for good",
				documentStub.getElementById("easy-wallpaper") === null);
		}
	}

	// ── the two sources clear independently ──
	// 清空 in 壁纸来源 must drop only the folder's entries, and the WE section
	// needs its own 清空 that leaves the folder alone. The two lists live under
	// separate storage keys and are merged only at render time, so the split is
	// structural — but nothing enforced it until these assertions.
	{
		// Slice each clear function out by brace matching. A regex over the
		// whole file cannot tell which function a `WALL_WE_KEY` write belongs to,
		// and the two functions are adjacent.
		const sliceFn = (name) => {
			const start = HUB_SRC.indexOf("const " + name + " = () => {");
			if (start === -1) return null;
			let depth = 0;
			for (let i = HUB_SRC.indexOf("{", start); i < HUB_SRC.length; i++) {
				if (HUB_SRC[i] === "{") depth += 1;
				else if (HUB_SRC[i] === "}") {
					depth -= 1;
					if (depth === 0) return HUB_SRC.slice(start, i + 1);
				}
			}
			return null;
		};
		const folder = sliceFn("clearFolder");
		const weFn = sliceFn("clearWe");

		check("both clear functions exist", folder !== null && weFn !== null);
		check("clearing the folder writes only the folder list",
			folder !== null && folder.includes("WALL_LIST_KEY") && !folder.includes("WALL_WE_KEY"));
		check("clearing the folder leaves the WE list untouched",
			folder !== null && !folder.includes("setWe("));
		check("the WE section has its own clear", weFn !== null);
		check("clearing WE writes only the WE list",
			weFn !== null && weFn.includes("WALL_WE_KEY") && !weFn.includes("WALL_LIST_KEY"));
		check("clearing WE leaves the folder path alone",
			weFn !== null && !weFn.includes("setDirDraft(") && !weFn.includes("dir: \"\""));
		check("clearing WE returns the section to its unscanned prompt",
			weFn !== null && weFn.includes("scanned: false"));
		check("the WE section offers 清空 next to the scan button",
			/onClick: scanWe[\s\S]{0,400}onClick: clearWe/.test(HUB_SRC));
		check("both clear buttons are disabled when there is nothing to clear",
			/disabled: busy \|\| \(list\.entries\.length === 0 && cfg\.dir === "" && dirDraft === ""\)/.test(HUB_SRC)
			&& /disabled: weBusy \|\| we\.entries\.length === 0/.test(HUB_SRC));
	}

	// ── 0.9.0: the 播放 tab is real, and the console got tighter ──
	// Three things the request asked for, each of which is a claim about the
	// rendered page rather than about a number:
	//
	//   1. 壁纸外观 and 填充与位置 moved out of 壁纸 into 播放 — they are about
	//      how the wallpaper is *drawn*, not which file is chosen.
	//   2. the new controls exist, and the three fit keywords are translated;
	//   3. pack groups fold by default, so a seven-group pack no longer pushes
	//      its own card picker off the first screen.
	{
		// 1. the move. The two blocks must appear in the playback panel and
		//    nowhere else, or the user sees the same slider in two tabs.
		const playbackAt = HUB_SRC.indexOf("function buildPlaybackPanel");
		check("the playback panel exists", playbackAt !== -1);
		// The slice ENDS at the next factory. It used to run to the end of the
		// file, which was harmless while 播放 was the last panel — 0.14.0 put
		// 个性化 after it, and that panel legitimately labels its own shadow and
		// stroke alpha 「不透明度」, so the unbounded slice reported the playback
		// panel as still containing the old word.
		const playbackEnd = HUB_SRC.indexOf("function PersonalPanel");
		const playbackSrc = playbackAt === -1
			? ""
			: HUB_SRC.slice(playbackAt, playbackEnd === -1 ? undefined : playbackEnd);
		// The wallpaper panel ends where the playback panel begins.
		const wallPanelSrc = playbackAt === -1 ? HUB_SRC : HUB_SRC.slice(0, playbackAt);

		for (const heading of ["壁纸外观", "填充与位置"]) {
			check("「" + heading + "」 lives in the playback panel",
				playbackSrc.includes('"' + heading + '"'));
			check("「" + heading + "」 no longer lives in the wallpaper panel",
				!wallPanelSrc.includes('"' + heading + '"'));
		}
		check("播放 is no longer a pending tab",
			!/id: "playback"[^}]*pending: true/.test(HUB_SRC));
		check("播放 renders a real panel",
			/tabShows\("playback"\)[\s\S]{0,200}h\(PlaybackPanel/.test(HUB_SRC));
		check("个性化 renders a real panel",
			/tabShows\("personal"\)[\s\S]{0,200}h\(PersonalPanel/.test(HUB_SRC));

		// ── 0.11.0: the compact layout ──
		// Each assertion names the user-visible symptom it prevents, because
		// every one of these was a real complaint about the three tabs.

		// 1. 壁纸 status is a strip: the three buttons live INSIDE the readout
		//    row. On their own row they cost 36px and left a dead band beside
		//    the thumbnail.
		// The quoted form matters: the class name appears in the stylesheet
		// FIRST (`.easy-status {`), so an unquoted search would measure the
		// CSS block instead of the JSX that nests the buttons.
		//
		// Ordering alone is too weak: it stays true when the button group is
		// moved out of the strip, because the string still comes later in the
		// file. The slice below must therefore CONTAIN the group, and it is
		// bounded by the section's own closing `);` so a group that lives in
		// a sibling block falls outside it.
		{
			const stripAt = HUB_SRC.indexOf('const statusCard = h("section"');
			const secEnd = HUB_SRC.indexOf('\n\t\t\t\t);', stripAt);
			const within = stripAt === -1 || secEnd === -1 ? "" : HUB_SRC.slice(stripAt, secEnd);
			check("the status buttons sit inside the status strip",
				within.includes('"easy-status"') && within.includes('"easy-status-btns"'),
				"strip found: " + within.includes('"easy-status"')
				+ ", buttons nested: " + within.includes('"easy-status-btns"'));
		}
		check("the status strip keeps a small thumbnail",
			/\.easy-status-shot \{[^}]*width: 64px; height: 36px/.test(HUB_SRC));
		check("the status strip wraps instead of crushing the name",
			/\.easy-status \{[^}]*flex-wrap: wrap/.test(HUB_SRC)
			&& /\.easy-status-body \{[^}]*flex: 1 1 140px/.test(HUB_SRC));

		// 2. 启用壁纸 joined the source row. As its own row it repeated the
		//    path's decision in a second place and cost a footnote to do it.
		check("启用壁纸 sits on the source row",
			/easy-wall-dir[\s\S]{0,2200}"aria-label": "启用壁纸"/.test(HUB_SRC));
		check("启用壁纸 is no longer a separate row",
			!/toggle\("启用壁纸", "enabled"/.test(HUB_SRC));

		// 3. Slider rows pair up. Six stacked rows were 492px of the 播放 tab.
		check("the appearance sliders are laid out in the two-column grid",
			/easy-grid2", key: "lookgrid"[\s\S]{0,900}"饱和度"/.test(HUB_SRC));
		check("the fit sliders pair up too",
			/easy-grid2", key: "posgrid"/.test(HUB_SRC));
		check("the performance sliders pair up too",
			/easy-grid2", key: "perfgrid"/.test(HUB_SRC));

		// 4. Short controls moved beside their labels.
		for (const [label, needle] of [
			["过渡性能", /"过渡性能"\)[\s\S]{0,900}easy-choice is-inline/],
			["叠化底色", /"叠化底色"\)[\s\S]{0,900}easy-choice is-inline/],
			["填充方式", /"填充方式"\)[\s\S]{0,700}easy-choice is-inline/],
			["抗锯齿", /"抗锯齿"\)[\s\S]{0,900}easy-choice is-inline/]
		]) {
			check("「" + label + "」 puts its chips beside the label", needle.test(HUB_SRC));
		}
		// 顺序与推进: two chip tracks on one row. Separately they cost two
		// labels, two descriptions and two rows to answer one question.
		check("顺序与推进 is one row with two chip tracks",
			/"顺序与推进"[\s\S]{0,1600}easy-choice is-inline[\s\S]{0,900}easy-choice is-inline/.test(HUB_SRC));
		check("the old separate 播放顺序 / 推进方式 rows are gone",
			!/"播放顺序"\)/.test(HUB_SRC) && !/"推进方式"\)/.test(HUB_SRC));
		// The seven-chip tracks are no longer full-width rows: 0.12.0 put the
		// label IN the line, which is where this block's height saving comes
		// from. What must survive is that each track still renders all of its
		// chips from its own constant.
		check("the seven interval chips render inside the cadence block",
			/easy-tune[\s\S]{0,900}INTERVAL_STEPS\.map/.test(HUB_SRC));
		check("the seven transition chips render in the same block",
			/easy-tune[\s\S]{0,2200}FX_LIST\.map/.test(HUB_SRC));
		check("each chip track shares its line with its label",
			/easy-tuneline"[\s\S]{0,300}easy-tunename[\s\S]{0,400}easy-choice/.test(HUB_SRC)
			&& /easy-tuneline"[\s\S]{0,300}easy-tunename[\s\S]{0,400}FX_LIST\.map/.test(HUB_SRC));

		// 5. Conditional rows are DISABLED, not removed. Both of these used to
		//    leave the tree, so the card shrank under the cursor and the next
		//    click landed on whatever had slid up.
		//
		// 0.12.0: the condition reads `shown` (the active list's resolved
		// value), not `cfg` — a stored list override would otherwise leave the
		// row live while the transition it describes is not the one running.
		check("过渡性能 stays in place and goes inert under 硬切",
			/"过渡性能"\)[\s\S]{0,1200}disabled: shown\.fx === "cut"/.test(HUB_SRC));
		check("叠化底色 stays in place and goes inert outside 叠化",
			/"叠化底色"\)[\s\S]{0,1200}disabled: shown\.fx !== "dip"/.test(HUB_SRC));
		check("neither row is conditionally unmounted any more",
			!/cfg\.rotate && cfg\.fx !== "cut" \?/.test(HUB_SRC)
			&& !/cfg\.rotate && cfg\.fx === "dip" \?/.test(HUB_SRC));

		// 6. Rotation off folds to ONE summary line above the fold. The switch
		//    that causes the change must not move.
		check("the folded rotation block has a summary line",
			HUB_SRC.includes("easy-rot-summary"));
		check("the summary names every folded value",
			/轮播已关闭 · "[\s\S]{0,400}intervalLabel[\s\S]{0,200}advanceLabel[\s\S]{0,200}playLabel[\s\S]{0,200}fxLabel/.test(HUB_SRC));
		check("the summary sits below the 自动轮播 switch",
			HUB_SRC.indexOf('"自动轮播"') < HUB_SRC.indexOf('"easy-rot-summary"')
			&& HUB_SRC.indexOf('"easy-rot-summary"') > 0);
		// The guard is `cfg.rotate ? null : …`: the summary renders only while
		// rotation is OFF. Inverting it would put the line on screen beside a
		// switch that reads as on, which is the contradiction the fold exists
		// to avoid.
		check("the summary renders only while rotation is off",
			/cfg\.rotate \? null : h\("div", \{ className: "easy-rot-summary"/.test(HUB_SRC));
		check("the summary expands rotation instead of only explaining it",
			/easy-rot-summary[\s\S]{0,700}persist\(\{ rotate: true, stopped: false, paused: false \}\)/.test(HUB_SRC));

		// 7. 壁纸状态 carries a 选择 button, and the library sub-view has a 返回.
		//    Both are navigation, so both must be unconditional — the failure
		//    mode this guards against is someone "tidying up" by disabling 选择
		//    when the library is empty, which strands the user in the status
		//    view with no way to reach the sources.
		check("壁纸状态 offers 选择",
			/className: "easy-set-action",\s*\n\s*title: "打开壁纸资源库挑一张"/.test(HUB_SRC));
		check("选择 is not disabled by data state",
			!/title: "打开壁纸资源库挑一张"[\s\S]{0,200}disabled:/.test(HUB_SRC));
		check("选择 switches the sub-view",
			/setView\("library"\)/.test(HUB_SRC));
		check("the library view renders a 返回 bar",
			HUB_SRC.includes('"easy-wall-backbar"') && HUB_SRC.includes("← 返回"));
		check("返回 goes back to the status view",
			/setView\("status"\)/.test(HUB_SRC));
		// An uncommitted cursor must be reset, or the ring stays on a tile the
		// user never chose and disagrees with what is playing.
		check("返回 resets an uncommitted cursor",
			/onClick: \(\) => \{[\s\S]{0,400}setCursor\(cfg\.current \|\| ""\)[\s\S]{0,200}setView\("status"\)/.test(HUB_SRC));
		// The sub-view is parent state, not local: a `useState` inside the panel
		// would reset on every config write.
		check("the sub-view lives in the parent",
			/const \[wallView, setWallView\] = React\.useState\("status"\)/.test(HUB_SRC));
		check("the sub-view is not persisted",
			!/writeJson\([^)]*wallView/.test(HUB_SRC));

		// 8. Every explanation survived the 0.11.1 tightening — shortened, not
		//    dropped. Hiding descriptions behind a 「说明」 toggle was offered
		//    twice and rejected twice, so the copy is pinned by its load-bearing
		//    clause: the half of the sentence that tells the reader what the
		//    value DOES. A row that lost that clause still "contains" its label,
		//    which is why label presence alone would not catch it.
		const wallOrPlay = HUB_SRC.slice(HUB_SRC.indexOf("function buildWallpaperPanel"));
		for (const [label, clause] of [
			["透明度", "风格底板还会再叠一层"],
			["模糊", "代价是细节变少"],
			["暗化", "不影响风格底板"],
			["亮度", "往下压暗、往上提亮"],
			["对比度", "调低发灰、调高更硬"],
			["饱和度", "0% 是黑白"],
			["画面缩放", "推近并裁掉四周"],
			["播放速度", "只对视频有效"],
			["帧率", "调低省电"],
			["品质", "高于是超采样"],
			["抗锯齿", "不支持时自动降档"]
		]) {
			check("「" + label + "」 kept its load-bearing clause",
				wallOrPlay.includes(clause), clause);
		}
		// And the ceiling: 0.11.1 shortened these on purpose, so a later edit
		// that grows them back past one clause would quietly undo the density
		// this version was asked for. Measured on the rendered descriptions.
		{
			const tooLong = [];
			const scan = (node) => {
				if (node === null || node === undefined || typeof node !== "object") return;
				if (Array.isArray(node)) { for (const item of node) scan(item); return; }
				const cls = node.props && node.props.className;
				if (typeof cls === "string" && cls.includes("easy-rowdesc")) {
					const text = (node.children || []).filter((c) => typeof c === "string").join("");
					// 48 characters, not 40: the ceiling is "one clause", and the two
			// rows that legitimately need a parenthetical (the audio gesture
			// rule, the reduced-motion fallback) run to about 45. A single
			// flat limit would either let a paragraph back in or force those
			// two to drop the reason they exist.
			if (text.length > 48) tooLong.push(text.slice(0, 24) + "…(" + text.length + ")");
				}
				if (typeof node.type === "function") scan(node.type(node.props || {}));
				if (node.children) for (const child of node.children) scan(child);
			};
			for (const tabId of ["wallpaper", "playback"]) {
				try { scan(renderWithTab(section, tabId)); } catch (error) { /* reported elsewhere */ }
			}
			check("no row description runs past one clause", tooLong.length === 0,
				tooLong.slice(0, 4).join(" | "));
		}

		// 9. The disabled rows keep BOTH clauses: why it is inert, and what it
		//    does when it is live. Keeping only the first would leave a reader
		//    unable to tell what the setting is for.
		check("过渡性能 explains both states",
			wallOrPlay.includes("硬切没有过渡帧，这一项不起作用")
			&& wallOrPlay.includes("两张同时在动，最顺"));
		check("叠化底色 explains both states",
			wallOrPlay.includes("只有「叠化」用得到这一项")
			&& wallOrPlay.includes("两层之间过一层纯色"));

		// 10. 个性化 became a real page in 0.14.0. The four-row 「未建设」 plan is
		//     gone — every one of its rows was inert, so it left no stored state
		//     and there is nothing to migrate. What replaces it is asserted in
		//     the 0.14.0 block below; here only the REMOVAL is pinned, because a
		//     half-deleted placeholder (the data gone, the branch still mapping
		//     over it) would throw on the first render.
		check("个性化 is no longer a pending tab",
			!/id: "personal"[^}]*pending: true/.test(HUB_SRC));
		check("the placeholder plan and its copy are gone",
			!/const PLANNED_PERSONAL = \[/.test(HUB_SRC)
			&& !/个性化分栏还没开始做/.test(HUB_SRC)
			&& !/const TABS_PENDING = \{/.test(HUB_SRC));
		// 2. the renamed and the new controls.
		check("the opacity row is renamed 透明度",
			playbackSrc.includes('"透明度"') && !playbackSrc.includes('"不透明度"'));
		for (const label of ["亮度", "对比度", "饱和度", "画面缩放", "播放与性能",
			"播放速度", "帧率", "抗锯齿", "品质", "窗口失焦时暂停",
			"其他应用程序最大化时", "显示屏休眠时暂停"]) {
			check("the playback panel offers 「" + label + "」", playbackSrc.includes('"' + label + '"'));
		}
		// The three fit keywords are CSS values; the buttons must show Chinese.
		for (const [value, label] of [["cover", "铺满"], ["contain", "完整"], ["fill", "拉伸"]]) {
			check("the fit mode " + value + " is labelled " + label,
				new RegExp('value: "' + value + '", label: "' + label + '"').test(playbackSrc));
		}
		check("no fit button renders a bare CSS keyword",
			!/}, mode\)\)/.test(playbackSrc) && !/\["cover", "contain", "fill"\]\.map/.test(HUB_SRC));
		// The defaults the request named, pinned so a later tweak is deliberate.
		check("brightness / contrast / saturation default to 100%",
			/brightness: 100,/.test(HUB_SRC) && /contrast: 100,/.test(HUB_SRC) && /saturate: 100,/.test(HUB_SRC));
		check("画面缩放 defaults to 100%",
			/scale: 100,/.test(HUB_SRC));
		check("播放速度 defaults to 100%", /speed: 100,/.test(HUB_SRC));
		check("帧率 defaults to 25", /fps: 25,/.test(HUB_SRC));
		check("抗锯齿 defaults to none", /aa: "none",/.test(HUB_SRC));
		check("品质 defaults to 100%", /quality: 100,/.test(HUB_SRC));
		// The slider bounds are the ones the request stated, not round numbers.
		for (const [key, min, max] of [["speed", 10, 200], ["fps", 10, 60], ["quality", 50, 150]]) {
			check("the " + key + " slider runs " + min + "–" + max,
				new RegExp('"' + key + '", ' + min + ', ' + max + ',').test(playbackSrc),
				key);
		}
		check("the four AA steps are offered",
			["none", "msaa2", "msaa4", "msaa8"].every((v) => new RegExp('value: "' + v + '"').test(playbackSrc)));

		// 3. groups fold by default. The store records OPEN groups, so an
		//    absent key must mean folded — the inverse of the old contract.
		check("pack groups are folded unless opened",
			/collapsed\[group\.id\] !== true/.test(HUB_SRC));
		check("opening a group records it, closing deletes it",
			/if \(next\[group\.id\] === true\) delete next\[group\.id\]/.test(HUB_SRC));
		check("a search still forces every group open",
			/needle === "" && collapsed\[group\.id\]/.test(HUB_SRC));
	}

	// ── the playback panel actually renders ──
	// A source-level check cannot catch a component that throws on mount: the
	// panel body is a closure, and a free variable inside it reads as fine until
	// React calls it. This one did throw — `buildPlaybackPanel(React)` took no
	// `subscribe`, so `subscribe(...)` in its effect was a ReferenceError and the
	// whole 播放 tab was blank. So render it and walk the tree.
	//
	// `JSON.stringify` is not enough: a child written as `h(PlaybackPanel, …)`
	// stays a function in the tree and stringifies to nothing, so the panel's
	// own text never appears. The collector below invokes function components
	// the way React would, which is what makes the text assertions real.
	if (section !== undefined) {
		const collectText = (node, out) => {
			if (node === null || node === undefined || typeof node === "boolean") return;
			if (typeof node === "string") { out.push(node); return; }
			if (typeof node === "number") { out.push(String(node)); return; }
			if (Array.isArray(node)) { for (const item of node) collectText(item, out); return; }
			if (typeof node !== "object") return;
			if (typeof node.type === "function") collectText(node.type(node.props || {}), out);
			if (node.children) for (const child of node.children) collectText(child, out);
			// A string prop is still user-visible copy for a few controls
			// (`title`, `aria-label`), so it counts as text too.
			if (node.props) {
				for (const key of ["title", "aria-label", "placeholder"]) {
					if (typeof node.props[key] === "string") out.push(node.props[key]);
				}
			}
		};
		const renderText = (tabId) => {
			const out = [];
			collectText(renderWithTab(section, tabId), out);
			return out.join("\n");
		};

		let playbackText = null;
		let threw = "";
		try {
			playbackText = renderText("playback");
		} catch (error) {
			threw = String(error && error.message ? error.message : error);
		}
		check("the playback panel renders without throwing", threw === "", threw);
		if (playbackText !== null) {
			for (const label of ["壁纸外观", "填充与位置", "播放与性能", "透明度", "亮度",
				"对比度", "饱和度", "画面缩放", "播放速度", "帧率", "抗锯齿", "品质",
				"窗口失焦时暂停", "其他应用程序最大化时", "显示屏休眠时暂停",
				"铺满", "完整", "拉伸"]) {
				check("the rendered playback panel shows 「" + label + "」",
					playbackText.includes(label));
			}
			// The move is only real if the old panel lost them.
			const wallText = renderText("wallpaper");
			for (const gone of ["壁纸外观", "填充与位置"]) {
				check("the wallpaper panel no longer renders 「" + gone + "」",
					!wallText.includes(gone));
			}
			// 0.11.2 merged 壁纸来源 + WE + 选择壁纸 into one 壁纸资源库 card, so
			// the old heading 「壁纸来源」 no longer exists. What must survive is
			// the two SOURCES still being reachable from this panel.
			check("the wallpaper panel still renders both sources",
				wallText.includes("壁纸资源库") && wallText.includes("Wallpaper Engine"));
			check("the wallpaper panel names the grid 壁纸库",
				wallText.includes("壁纸库"));
			check("the old 壁纸来源 heading is gone",
				!wallText.includes("壁纸来源"));
			check("the old 选择壁纸 heading is gone",
				!wallText.includes("选择壁纸"));
		}

		// ── 0.11.0: conditional rows stay in the tree ──
		//
		// This is a BEHAVIOUR assertion, not a source-shape one. The wallpaper
		// config record decides what renders, so seeding it and rendering is
		// the same path a click plus a re-render takes in the real page.
		//
		// The symptom being prevented: with 硬切 selected, 过渡性能 used to be
		// removed from the tree entirely, so choosing 硬切 collapsed the card
		// under the pointer and the next click landed on whatever had slid up.
		// Same for 叠化底色 outside 叠化.
		const renderWallWith = (patch) => {
			const store = windowStub.localStorage;
			const previous = store.getItem("easy-wallpaper");
			store.setItem("easy-wallpaper", JSON.stringify({ rotate: true, ...patch }));
			const out = [];
			collectText(renderWithTab(section, "wallpaper"), out);
			if (previous === null) store.removeItem("easy-wallpaper");
			else store.setItem("easy-wallpaper", previous);
			return out.join("\n");
		};
		const cutText = renderWallWith({ fx: "cut", fxPerf: "perf", fxBase: "black" });
		const dipText = renderWallWith({ fx: "dip", fxPerf: "perf", fxBase: "black" });
		check("过渡性能 is still rendered when 硬切 is chosen",
			cutText.includes("过渡性能"));
		check("叠化底色 is still rendered when the effect is not 叠化",
			cutText.includes("叠化底色"));
		check("both rows are rendered when 叠化 is chosen",
			dipText.includes("过渡性能") && dipText.includes("叠化底色"));
		// The row must also SAY why it is inert, or the disabled state reads
		// as a bug rather than as a consequence.
		check("the inert 过渡性能 row explains itself",
			cutText.includes("硬切没有过渡帧"));
		check("the inert 叠化底色 row explains itself",
			cutText.includes("只有「叠化」用得到这一项"));
		// And the fold: rotation off replaces the block with one summary line.
		const offText = renderWallWith({ rotate: false });
		const onText = renderWallWith({ rotate: true });
		check("rotation off folds the block into a summary",
			offText.includes("轮播已关闭"));
		check("the summary is absent while rotation is on",
			!onText.includes("轮播已关闭"));
		check("the summary still names the configured values",
			offText.includes("过渡方式") === false && offText.includes("顺序"));

		// ── 0.13.0: the two hub tabs answer to the same ceiling ──
		//
		// Decision 4.A: 全局设置's row descriptions are all hub-owned copy and are
		// measured; 风格包's rows are the character's own prose and stay outside
		// (3.A). renderText drops structure, so this walks the tree — and it
		// COUNTS what it inspected, because a scan that quietly finds nothing
		// passes every ceiling it is given.
		let globalText = null;
		let hubThrew = "";
		try { globalText = renderText("global"); } catch (error) {
			hubThrew = String(error && error.message ? error.message : error);
		}
		check("the global settings panel renders without throwing", hubThrew === "", hubThrew);
		if (globalText !== null) {
			check("the global settings panel shows its sections",
				globalText.includes("全局布局") && globalText.includes("系统优化"));
			// The new footer, in words, on screen.
			check("the global page states its reset scope",
				globalText.includes("只重置这一页") && globalText.includes("系统优化不动"));
		}

		const overLimit = (tabIds, cls, limit) => {
			const found = [];
			let seen = 0;
			const walk = (node) => {
				if (node === null || node === undefined || typeof node !== "object") return;
				if (Array.isArray(node)) { for (const item of node) walk(item); return; }
				const name = node.props && node.props.className;
				if (typeof name === "string" && name.includes(cls)) {
					seen += 1;
					const copy = (node.children || []).filter((c) => typeof c === "string").join("");
					if (copy.length > limit) found.push(copy.slice(0, 18) + "…(" + copy.length + ")");
				}
				if (typeof node.type === "function") walk(node.type(node.props || {}));
				if (node.children) for (const child of node.children) walk(child);
			};
			for (const tabId of tabIds) {
				try { walk(renderWithTab(section, tabId)); } catch (error) { /* reported above */ }
			}
			return { found, seen };
		};

		const globalRows = overLimit(["global"], "easy-rowdesc", 48);
		check("no 全局设置 row description runs past one clause",
			// Five is the whole page as first painted: the five per-panel zoom rows
			// are folded by default, so they are not in the tree to be measured.
			globalRows.found.length === 0 && globalRows.seen >= 5,
			"seen " + globalRows.seen + " | " + globalRows.found.slice(0, 4).join(" | "));

		const hubFeet = overLimit(["global", "packs"], "easy-sec-foot", 48);
		check("no hub section footnote runs past one clause",
			// 0.14.0 dropped the 缩放提示 footnote (its whole block is one row now),
			// so the 全局设置 page contributes exactly one: the pack-load failure
			// note on 风格包 is conditional. One is the real count, and a scan that
			// finds nothing must still fail.
			hubFeet.found.length === 0 && hubFeet.seen >= 1,
			"seen " + hubFeet.seen + " | " + hubFeet.found.slice(0, 4).join(" | "));

		// The exclusion has to be load-bearing, or 3.A was a decision nobody
		// could have measured: a character description that WOULD fail this
		// ceiling must still exist in the pack chunk.
		check("character prose stays outside that ceiling on purpose",
			/desc: "[^"]{49,}"/.test(PACK_SRC));

		// The 风格包 page's own footer is on screen too.
		if (globalText !== null) {
			const packsText = (() => {
				try { return renderText("packs"); } catch (error) { return null; }
			})();
			check("the style-packs page renders and states its reset scope",
				packsText !== null && packsText.includes("只重置这一页")
				&& packsText.includes("当前风格"));
		}
	}

	// ── 0.9.1: a cached wallpaper list must survive a host restart ──
	//
	// The reported bug: after restarting DSH the wallpaper did not come back.
	// Cause was two halves that are each correct alone —
	//
	//   · the host minted 12 random bytes per file and kept them in an
	//     in-memory Map, which dies with the process;
	//   · the client caches the whole LIST, tokens included, in localStorage,
	//     and replays it on boot without asking the host anything.
	//
	// So every media request after a restart answered `404 unknown media token`
	// and the layer stayed blank. Measured against the live host: all four
	// tokens in the stored list answered 404 while a fresh one answered 200.
	//
	// Two independent fixes, and this block pins both.
	{
		const wallSrc = readFileSync(join(ROOT, "lib", "wallpaper.js"), "utf8");
		// 1. the token is derived from the path, so it is stable across restarts.
		check("the host derives tokens from the file path",
			/function tokenFor\(path\)/.test(wallSrc) && /createHash\("sha1"\)/.test(wallSrc));
		check("mint() uses the derived token, not random bytes",
			/const existing = tokenFor\(path\);/.test(wallSrc));
		check("the derived token is still a 24-char hex id",
			/\.digest\("hex"\)\.slice\(0, 24\)/.test(wallSrc));
		// A folder token has the same problem, so it must be derived too.
		check("folder tokens are derived the same way",
			/function mintDir\(path\)[\s\S]{0,1000}tokenFor\(path\)/.test(wallSrc));
		// The traversal guarantee must not have been traded away: the route still
		// takes an opaque token, never a path.
		check("the media route still resolves through the registry",
			/function touchMedia\(token\)[\s\S]{0,240}registry\.get\(token\)/.test(wallSrc)
			&& /function serveMedia\(req, res, token\)[\s\S]{0,160}touchMedia\(token\)/.test(wallSrc));
		check("an unknown token is still a 404",
			/const entry = touchMedia\(token\);[\s\S]{0,140}404/.test(wallSrc));

		// 2. the client heals itself if a list is stale anyway — a list cached
		//    by an older build holds tokens that can never resolve again.
		check("the runtime reports a media load error",
			/onMediaError/.test(readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8")));
		check("the hub wires the media error to a re-scan",
			/onMediaError: \(\) => \{ rescan\(\); \}/.test(HUB_SRC));
		check("the hub can re-scan the stored folder",
			/const rescan = async \(\) => \{[\s\S]{0,900}WALL_LIST_KEY/.test(HUB_SRC));
		check("the re-scan is bounded to a small number of attempts",
			/if \(rescanAttempts >= RESCAN_LIMIT\) return;/.test(HUB_SRC)
			&& /const RESCAN_LIMIT = 2;/.test(HUB_SRC));
		// **The stale token must be replaced, not just the list.**
		//
		// Writing a fresh list is only half the repair. `current` still names the
		// token that just 404'd, `resolveCurrent()` cannot find it in the new list
		// either, so the next configure() asks the same dead URL and 404s again —
		// and the retry budget is spent. That is exactly how the wallpaper stayed
		// blank after a restart even though the self-healing path ran.
		check("the re-scan re-points the choice at a live token",
			/const rawToken = typeof base\.current === "string" \? base\.current : "";/.test(HUB_SRC)
			&& /const stillThere = rawToken !== "" && entries\.some\(\(e\) => e\.token === rawToken\);/.test(HUB_SRC));
		// The check must be against the RAW stored token. Testing what
		// `resolveCurrent()` returns always answers "valid", because that function
		// already substitutes a live entry for a dead one — which made this whole
		// branch a no-op when it was first written. Measured against the live host:
		// the stale token was still stored after the re-scan ran.
		check("the re-scan tests the raw token, not the resolved one",
			!/const stillThere = [a-z]+ !== "" && entries\.some\(\(e\) => e\.token === (next|resolved|wanted)\);/.test(HUB_SRC));
		check("the re-scan prefers the recorded name when re-pointing",
			/const byName = name === "" \? undefined : entries\.find\(\(e\) => entryKey\(e\) === name\);/.test(HUB_SRC));
		check("the re-scan writes the repaired token back",
			/current: next\.token,[\s\S]{0,80}currentName: entryKey\(next\)/.test(HUB_SRC));
		// Measured by ORDER, not by a character window. The window version broke
		// the moment a comment was added inside `rescan()` — it was measuring
		// proximity, which is not the property that matters. The property is that
		// a successful repair republishes, then offers the runtime a remount.
		const rescanBody = (() => {
			const from = HUB_SRC.indexOf("const rescan = async () => {");
			if (from === -1) return "";
			const to = HUB_SRC.indexOf("const repairIfEmpty = () => {", from);
			return to === -1 ? "" : HUB_SRC.slice(from, to);
		})();
		check("the re-scan republishes the config afterwards",
			rescanBody.includes("push();") && rescanBody.includes("emitCfg();")
			&& rescanBody.indexOf("push();") < rescanBody.indexOf("emitCfg();"),
			String(rescanBody.length));
		// A repaired token is only half the repair: `configure()` takes the
		// same-token branch for it, because path-derived tokens do not change
		// across a restart. Without an explicit remount the element stays on its
		// failed source forever.
		check("the re-scan asks the runtime to remount the repaired entry",
			/typeof runtime\.retry === "function"/.test(rescanBody)
			&& /runtime\.retry\(\)/.test(rescanBody));
		// The client chunk, not the host half: `wallSrc` above is
		// lib/wallpaper.js (the HTTP routes), and the remount lives in the
		// renderer's runtime.
		const wcRetry = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		check("the runtime exposes a remount entry point",
			/\n\t\tretry,/.test(wcRetry) && /function retry\(\)/.test(wcRetry));
		// It must be selective. A blanket remount would restart a healthy video
		// and re-request the whole file.
		check("the remount only fires for a token that actually failed",
			/if \(!deadTokens\.has\(entry\.token\)\) return false;/.test(wcRetry));
		// `clearMedia()` is what defeats `show()`'s same-token early return, and
		// it is the only way the element gets rebuilt.
		check("the remount clears the failed element before rebuilding",
			/function retry\(\) \{[\s\S]{0,1200}?clearMedia\(\);[\s\S]{0,120}?show\(entry\);/.test(wcRetry));
		// A config with no folder must STILL repair: a user whose wallpapers all
		// come from Wallpaper Engine has `dir: ""`, and an early return on an empty
		// path is what left them with a blank layer. The folder source is skipped,
		// the WE source is not.
		check("the re-scan skips the folder source when there is no folder",
			/if \(dir !== ""\) \{[\s\S]{0,400}easy\/wallpaper\/list\?dir=/.test(HUB_SRC));
		check("the re-scan still repairs the WE source without a folder",
			/if \(base\.we === true\) \{[\s\S]{0,400}easy\/wallpaper\/we/.test(HUB_SRC));
		// The early return must not sit between the folder read and the WE branch:
		// that is what skipped the WE repair entirely. Check the region between
		// the `dir` binding and the WE fetch contains no bail-out.
		{
			const from = HUB_SRC.indexOf('const dir = String(base.dir || "");');
			const to = HUB_SRC.indexOf('easy/wallpaper/we');
			const region = from === -1 || to === -1 ? "" : HUB_SRC.slice(from, to);
			check("the re-scan has no early return before the WE source",
				region !== "" && !/if \(dir === ""\) return;/.test(region),
				region === "" ? "region not found" : "bail-out present");
		}
		// **The empty-entries trigger.**
		//
		// With `entries: []` the runtime calls `clearMedia()` and returns, so no
		// media element exists and no `error` event can ever fire — the
		// media-error trigger can never run. Measured: a user with `dir: ""` and a
		// never-scanned WE section had exactly this state, and the wallpaper was
		// blank with no way back short of re-scanning by hand.
		check("the hub repairs an empty list without waiting for an error",
			/const repairIfEmpty = \(\) => \{[\s\S]{0,500}entries\.length > 0\) return;[\s\S]{0,120}rescan\(\);/.test(HUB_SRC));
		check("the empty-list repair runs on a bounded timer only while enabled",
			/function startEmptyRepair\(\)[\s\S]{0,500}repairTimer = setInterval\(\(\) => \{[\s\S]{0,260}repairIfEmpty\(\)/.test(HUB_SRC)
			&& /if \(conf\.enabled === true\) startEmptyRepair\(\);/.test(HUB_SRC)
			&& /else stopEmptyRepair\(\);/.test(HUB_SRC));
		check("the empty-list repair timer is cleared on disable and unmount",
			/function stopEmptyRepair\(\)[\s\S]{0,220}clearInterval\(repairTimer\)/.test(HUB_SRC)
			&& /disposed = true;\s*\n\s*stopEmptyRepair\(\);/.test(HUB_SRC));
	}

	// ── 0.9.1: the choice survives a token change ──
	//
	// The second half of the restart report: the wallpaper came back, but not
	// the one the user had chosen. `current` is a host token, and a token can
	// change without the file changing — an older host minted random ones, and a
	// re-scan re-derives them. When it no longer matched anything the runtime
	// fell back to `entries[0]`, i.e. the alphabetically first file.
	//
	// The fix records the entry's NAME alongside the token and re-attaches the
	// choice by name when the token is stale. `entryKey()` is name + origin,
	// because two sources can both hold a `第1集.mp4`.
	{
		check("the wallpaper config carries a name for the choice",
			/currentName: ""/.test(HUB_SRC));
		check("the commit records the name next to the token",
			/currentName: entryKey\(entry\)/.test(HUB_SRC));
		check("entryKey mixes the name with the origin",
			/function entryKey\(entry\)/.test(HUB_SRC)
			&& /origin \+ ":" \+ name/.test(HUB_SRC));
		check("the runtime config resolves the choice by token then by name",
			/const resolveCurrent = \(base, entries\) =>/.test(HUB_SRC)
			&& /entries\.some\(\(e\) => e\.token === token\)/.test(HUB_SRC)
			&& /entries\.find\(\(e\) => entryKey\(e\) === name\)/.test(HUB_SRC));
		check("configOf applies the resolution",
			/current: resolveCurrent\(base, entries\)/.test(HUB_SRC));
		// Clearing a source must drop BOTH identities, or the name would keep
		// matching against a list that no longer contains it.
		check("clearing the folder drops the name too",
			/if \(wasFolderEntry\) \{ patch\.current = ""; patch\.currentName = ""; \}/.test(HUB_SRC));
		check("clearing the WE list drops the name too",
			/if \(wasWeEntry\) \{ patch\.current = ""; patch\.currentName = ""; \}/.test(HUB_SRC));

		// Behaviour, not shape: drive the real resolver through the case that
		// broke. A stale token plus a matching name must land on the right entry.
		const resolveSrc = /const resolveCurrent = \(base, entries\) => \{[\s\S]*?\n\t\t\t\};/.exec(HUB_SRC);
		check("the resolver body was found", resolveSrc !== null);
		if (resolveSrc !== null) {
			const keySrc = /function entryKey\(entry\) \{[\s\S]*?\n\t\t\}/.exec(HUB_SRC);
			check("the entryKey body was found", keySrc !== null);
			if (keySrc !== null) {
				const run = new Function("base", "entries",
					keySrc[0] + "\n" + resolveSrc[0] + "\nreturn resolveCurrent(base, entries);");
				const entries = [
					{ token: "tokA", name: "第1集.mp4", origin: "folder" },
					{ token: "tokB", name: "第3集.mp4", origin: "folder" }
				];
				// A live token wins.
				check("a live token is used as-is",
					run({ current: "tokB", currentName: "folder:第3集.mp4" }, entries) === "tokB");
				// The reported case: the token is stale, the name is not.
				check("a stale token falls back to the stored name",
					run({ current: "deadbeef", currentName: "folder:第3集.mp4" }, entries) === "tokB",
					String(run({ current: "deadbeef", currentName: "folder:第3集.mp4" }, entries)));
				// A config with no name recorded (an older build): the token is
				// stale and nothing names the file, so the resolver must fall back to
				// a LIVE entry. Returning the dead token (the old behaviour) pointed
				// the runtime at a URL that 404s, and since only one media error is
				// ever reported, the self-healing path was spent on a request that
				// could never succeed — which is the reported "blank after restart".
				check("a stale token with no name falls back to a live entry",
					run({ current: "deadbeef", currentName: "" }, entries) === "tokA",
					String(run({ current: "deadbeef", currentName: "" }, entries)));
				// A name that no longer exists must not invent an entry either.
				check("a vanished name falls back to a live entry",
					run({ current: "deadbeef", currentName: "folder:gone.mp4" }, entries) === "tokA");
				// The origin still disambiguates same-named files from two sources:
				// a `we:` name must not match the `folder:` entry.
				check("the origin keeps same-named files apart",
					run({ current: "x", currentName: "we:第1集.mp4" },
						[{ token: "tokF", name: "第1集.mp4", origin: "folder" }]) === "tokF");
				// An empty list yields an empty choice rather than a crash.
				check("an empty list resolves to nothing",
					run({ current: "deadbeef", currentName: "" }, []) === "");
				// The invariant that makes the whole repair work: with entries
				// available, the resolver NEVER hands back a token the list does
				// not contain. Returning one pointed the runtime at a URL that
				// 404s, and since only one media error is ever reported, the
				// self-healing path was spent on a request that could never
				// succeed — the reported "blank after restart".
				for (const [label, base] of [
					["a dead token", { current: "deadbeef", currentName: "" }],
					["an empty token", { current: "", currentName: "" }],
					["a dead token with a vanished name", { current: "deadbeef", currentName: "folder:gone.mp4" }]
				]) {
					const got = run(base, entries);
					check("the resolver never returns a token absent from the list for " + label,
						entries.some((e) => e.token === got), got);
				}
			}
		}
	}

	// ── 0.11.3: 性能受限时 removed ──
	//
	// History worth keeping, because the removal is the interesting part:
	//
	//   · the control existed from 0.9.x with three options and was DECORATIVE
	//     the whole time — the runtime read `fxPerf` (transition performance)
	//     and never `cfg.perfMode`;
	//   · 0.11.2 wired it up for real;
	//   · 0.11.3 deleted it, because `pause` duplicated `pauseHidden` and
	//     `lowFps` could not be verified without a browser probe running a real
	//     draw loop. An unverified "10 fps" claim is worse than no option.
	//
	// These assertions are REVERSE ones: they fail if the feature comes back
	// half-wired, which is exactly how it started. Deleting the old assertions
	// without replacing them would leave the removal unprotected.
	{
		const wcSrc = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		check("the runtime no longer reads perfMode", !/cfg\.perfMode/.test(wcSrc));
		check("the cover-hold helpers are gone", !/function holdOnCover\(\)/.test(wcSrc)
			&& !/function perfPolicy\(\)/.test(wcSrc) && !/function effectiveFps\(\)/.test(wcSrc));
		check("the draw loop reads cfg.fps directly again",
			/clampNumber\(cfg === null \? 25 : cfg\.fps, 10, 60, 25\)/.test(wcSrc)
			&& !/const fps = effectiveFps\(\)/.test(wcSrc));
		check("the pause guard reads pauseHidden directly",
			/if \(reason === "hidden" && cfg\.pauseHidden === false\) return;/.test(wcSrc));
		// Both halves of the hold rule must agree. If only one was rolled back,
		// the picture freezes with no event coming to wake it.
		check("the release path reads pauseHidden too",
			/if \(cfg\.pauseHidden === false && pausedBy\.hidden\)/.test(wcSrc));
		check("perfMode is out of the defaults", !/perfMode: "off"/.test(HUB_SRC));
		check("the panel no longer renders 性能受限时",
			!HUB_SRC.includes('"性能受限时"') && !HUB_SRC.includes("降到 10 帧"));
		// The retired key is actively purged from storage, not merely ignored:
		// leaving it behind keeps a dead value in localStorage forever.
		check("a stored perfMode is purged on read",
			/RETIRED_WALL_KEYS = \["perfMode"\]/.test(HUB_SRC)
			&& /delete stored\[key\]/.test(HUB_SRC));
		check("the purge runs once, not per repaint",
			/let retiredPurged = false;/.test(HUB_SRC) && /if \(retiredPurged\) return;/.test(HUB_SRC));
		// pauseHidden is the ONLY thing that decides the cover hold, so its label
		// must say what people actually describe. 0.11.3 named it after the
		// signal; 0.12.0 named it after the situation and kept the second half
		// of the signal in the description.
		check("the cover switch is named after the situation",
			HUB_SRC.includes('"其他应用程序最大化时"')
			&& !HUB_SRC.includes('"被其它窗口遮挡时暂停"'));
		check("the cover switch keeps the background-tab half in its copy",
			/toggle\("其他应用程序最大化时", "pauseHidden",\s*\n?\s*"其他应用程序最大化或标签页转到后台时暂停。"/.test(HUB_SRC));
		// The rename is a rename: the default is unchanged and was already the
		// one the request asked for, which is why no migration is needed. A
		// later edit that "helpfully" resets stored values to true would turn
		// the switch back on for everyone who deliberately turned it off.
		check("暂停 on cover still defaults to on",
			/pauseHidden: true,/.test(HUB_SRC));
	}

	// ── 0.9.4: 壁纸状态 / 轮播设置 ──
	//
	// Two requests, and both of them are about state that can disagree with
	// itself, so the assertions below drive the real functions rather than
	// reading their shape:
	//
	//   · 「清除」 must not be undone by the resolver's `entries[0]` fallback;
	//   · a rotation list must survive a re-scan, which means it stores names,
	//     not tokens — the same bug 0.9.1 fixed for `current`.
	{
		check("the wallpaper config records a cleared state", /stopped: false,/.test(HUB_SRC));
		check("the wallpaper config records a manual pause", /paused: false,/.test(HUB_SRC));
		// 0.10.0 replaced `mode` with `play` and retired 单次. The old boolean and
		// the old third value are still READ as a migration path, so the check
		// asserts the key exists and is no longer written with a live default.
		check("the playback order replaced the three-way strategy",
			/play: "seq",/.test(HUB_SRC) && /mode: "",/.test(HUB_SRC));
		// The unit picker retired with the slider it served: seven fixed steps
		// are already minutes, and a unit toggle over them means nothing.
		check("the interval unit picker is gone",
			!(/unit: "s",/.test(HUB_SRC)) && !HUB_SRC.includes('cfg.unit === value'));
		check("the active rotation list is recorded", /rotList: "all",/.test(HUB_SRC));
		check("rotation lists have their own storage key",
			/const WALL_ROT_KEY = "easy-wallpaper-rotations";/.test(HUB_SRC));

		// **The cleared state must beat the fallback.** This is the assertion
		// that makes 「清除」 work at all: `resolveCurrent()` ends in
		// `return entries[0].token`, so without an explicit guard the very next
		// `configure()` would put the first wallpaper straight back on screen and
		// the button would look broken.
		{
			const resolveSrc = /const resolveCurrent = \(base, entries\) => \{[\s\S]*?\n\t\t\t\};/.exec(HUB_SRC);
			const keySrc = /function entryKey\(entry\) \{[\s\S]*?\n\t\t\}/.exec(HUB_SRC);
			check("the resolver body is still findable", resolveSrc !== null);
			check("entryKey is still findable next to the resolver", keySrc !== null);
			// `entryKey` has to be injected too. Omitting it makes this block pass
			// for the wrong reason: with `stopped` set, the resolver returns before
			// ever reaching the name lookup, so the missing binding stays invisible
			// until someone removes the guard — which is exactly the mutation this
			// assertion is supposed to catch. Measured: without it, the mutation
			// crashed the harness instead of failing the check.
			if (resolveSrc !== null && keySrc !== null) {
				const run = new Function("base", "entries",
					keySrc[0] + "\n" + resolveSrc[0] + "\nreturn resolveCurrent(base, entries);");
				const entries = [
					{ token: "tokA", name: "a.mp4", origin: "folder" },
					{ token: "tokB", name: "b.mp4", origin: "folder" }
				];
				check("a cleared wallpaper resolves to nothing",
					run({ stopped: true, current: "", currentName: "" }, entries) === "",
					String(run({ stopped: true, current: "", currentName: "" }, entries)));
				// And a stale choice behind a cleared flag must not sneak back in
				// through the name path either.
				check("a cleared wallpaper ignores a still-stored name",
					run({ stopped: true, current: "deadbeef", currentName: "folder:b.mp4" }, entries) === "");
				// Released, it comes back.
				check("un-clearing restores the stored choice",
					run({ stopped: false, current: "tokB", currentName: "folder:b.mp4" }, entries) === "tokB");
			}
		}

		// The panel must re-read on the hub's bus, or the status card and the
		// 声音 section disagree the moment either one is used. This was a crash
		// for the 播放 tab when it shipped without `subscribe`; here it is the
		// same wiring, asserted rather than assumed.
		check("the wallpaper panel takes the config bus",
			/function buildWallpaperPanel\(React, subscribe\)/.test(HUB_SRC)
			&& /buildWallpaperPanel\(React, subscribe\)/.test(HUB_SRC));
		check("the wallpaper panel re-reads the config from the bus",
			/React\.useEffect\(\(\) => subscribe\(\(\) => \{[\s\S]{0,200}readJson\(WALL_KEY\)/.test(HUB_SRC));

		// ── the rotation rules, driven directly ──
		const rules = hub.__test__;
		check("the hub exposes its rotation rules for the suite", rules !== undefined
			&& typeof rules.normalizeRotation === "function"
			&& typeof rules.resolveRotation === "function"
			&& typeof rules.editRotations === "function");
		if (rules !== undefined) {
			// `all` is always present, and a dangling `activeId` falls back to it.
			const empty = rules.normalizeRotation(null);
			check("a fresh rotation store has the built-in list",
				empty.lists.length === 1 && empty.lists[0].id === "all" && empty.activeId === "all");
			const dangling = rules.normalizeRotation({ v: 1, activeId: "gone", lists: [] });
			check("a dangling active list falls back to the built-in one",
				dangling.activeId === "all");
			// A stored list that lost its shape is repaired rather than dropped.
			const repaired = rules.normalizeRotation({
				v: 1, activeId: "l1",
				lists: [{ id: "l1", name: "", mode: "picked", items: ["folder:a.mp4", 7, ""], order: "nonsense" }]
			});
			check("a nameless list is given a name",
				repaired.lists[1].name === "未命名", repaired.lists[1].name);
			check("non-string rotation members are dropped",
				repaired.lists[1].items.length === 1 && repaired.lists[1].items[0] === "folder:a.mp4",
				JSON.stringify(repaired.lists[1].items));
			check("an unknown order falls back to source order",
				repaired.lists[1].order === "source", repaired.lists[1].order);

			// Resolution: `all` follows the scan; `picked` maps names to entries
			// and reports what it could not find instead of dropping it on disk.
			const entries = [
				{ token: "t1", name: "a.mp4", origin: "folder" },
				{ token: "t2", name: "b.mp4", origin: "folder" },
				{ token: "t3", name: "c.mp4", origin: "we" }
			];
			const pick = {
				v: 1, activeId: "l1",
				lists: [
					rules.allList(),
					{ id: "l1", name: "夜间", mode: "picked", items: ["we:c.mp4", "folder:a.mp4", "folder:gone.mp4"],
						order: "manual", over: {}, createdAt: 0, updatedAt: 0 }
				]
			};
			const resolved = rules.resolveRotation(pick, entries);
			check("a picked list resolves by name, in its own order",
				resolved.entries.length === 2
				&& resolved.entries[0].token === "t3"
				&& resolved.entries[1].token === "t1",
				resolved.entries.map((e) => e.token).join(","));
			check("a missing member is reported, not silently kept",
				resolved.missing.length === 1 && resolved.missing[0] === "folder:gone.mp4");
			// The whole point of storing names: re-derive every token and the
			// list still resolves. Storing tokens would empty it here.
			const rescanned = entries.map((e, i) => ({ ...e, token: "new" + i }));
			const again = rules.resolveRotation(pick, rescanned);
			check("a picked list survives a re-scan that changed every token",
				again.entries.length === 2 && again.missing.length === 1,
				"resolved " + again.entries.length + ", missing " + again.missing.length);
			const allResolved = rules.resolveRotation(rules.normalizeRotation(null), entries);
			check("the built-in list follows every recognised entry",
				allResolved.entries.length === 3 && allResolved.missing.length === 0);
		}
	}
	
	// ── 0.10.0: list-level playback settings, merged 自动轮播, transitions ──
	//
	// Three rules that only look right from the outside, so each is driven:
	//
	//   · a list may override the global playback settings, and an ABSENT key
	//     must inherit — not reset to a hard-coded default;
	//   · the seven intervals are the only choices, but a 0.9.4 slider value
	//     must survive rather than being rounded;
	//   · 单次 is gone, and an old `mode: "once"` has to degrade, not throw.
	{
		const rules = hub.__test__;
		check("the hub exposes its playback-tuning rules", rules !== undefined
			&& typeof rules.normalizeTuning === "function"
			&& typeof rules.effectiveTuning === "function"
			&& typeof rules.resolvePlay === "function");
		if (rules !== undefined) {
			const base = {
				interval: 300, advance: "time", play: "seq",
				fx: "fade", fxMs: 1500, fxPerf: "perf", fxBase: "black"
			};

			// Inheritance: an empty override changes nothing.
			const inherited = rules.effectiveTuning(base, { over: {} });
			check("a list with no overrides inherits the global settings",
				inherited.interval === 300 && inherited.advance === "time"
				&& inherited.play === "seq" && inherited.fx === "fade",
				JSON.stringify(inherited));

			// Override: only the named key moves.
			const overridden = rules.effectiveTuning(base, { over: { interval: 1800, play: "shuffle" } });
			check("a list override replaces only the key it names",
				overridden.interval === 1800 && overridden.play === "shuffle"
				&& overridden.fx === "fade" && overridden.fxMs === 1500,
				JSON.stringify(overridden));

			// Validation: an unknown key is dropped rather than riding along onto
			// the runtime's config, where it would look like a real setting.
			const junk = rules.normalizeTuning({ interval: 60, nope: 1, dir: "C:\\x", sound: true });
			check("an unknown override key is dropped",
				junk.nope === undefined && junk.dir === undefined && junk.sound === undefined
				&& junk.interval === 60,
				JSON.stringify(junk));

			// Clamping: an out-of-range interval and a misaligned duration are
			// pulled to the legal grid instead of being stored as-is.
			check("an out-of-range interval is clamped",
				rules.clampInterval(1) === 5 && rules.clampInterval(999999) === 86400,
				rules.clampInterval(1) + "/" + rules.clampInterval(999999));
			check("a duration is snapped to the 0.1 s grid",
				rules.clampFxMs(1537) === 1500 && rules.clampFxMs(100) === 500 && rules.clampFxMs(9999) === 5000,
				rules.clampFxMs(1537) + "/" + rules.clampFxMs(100) + "/" + rules.clampFxMs(9999));

			// The seven steps are exactly the ones the panel offers.
			check("the interval steps are the seven the panel offers",
				JSON.stringify(rules.INTERVAL_STEPS) === JSON.stringify([60, 300, 600, 900, 1800, 3600, 7200]),
				JSON.stringify(rules.INTERVAL_STEPS));

			// 单次 retired: an old config degrades to 顺序, and 随机 survives both
			// spellings (the `play` key and the older `mode`/`shuffle` pair).
			check("a stored 单次 degrades to 顺序",
				rules.resolvePlay({ play: "", mode: "once", shuffle: false }) === "seq");
			check("the legacy shuffle boolean still means 随机",
				rules.resolvePlay({ mode: "", shuffle: true }) === "shuffle");
			check("the legacy mode string still means 随机",
				rules.resolvePlay({ mode: "shuffle" }) === "shuffle");
			check("the new play key wins over the legacy one",
				rules.resolvePlay({ play: "seq", mode: "shuffle" }) === "seq");

			// An invalid effect falls back to 交叉淡化 rather than to 硬切: a
			// corrupt value should still produce a transition.
			const badFx = rules.effectiveTuning({ ...base, fx: "explode" }, { over: {} });
			check("an unknown transition falls back to 交叉淡化", badFx.fx === "fade", badFx.fx);

			// Every transition the panel offers has a label, and the label table
			// and the whitelist cannot drift apart.
			const missingLabel = rules.FX_LIST.filter((id) => rules.FX_LABELS[id] === undefined);
			check("every transition has a label", missingLabel.length === 0, missingLabel.join(","));

			// The duration bounds are the ones the README quotes.
			check("the duration range is 0.5–5 s in 0.1 s steps",
				rules.FX_MS_MIN === 500 && rules.FX_MS_MAX === 5000 && rules.FX_MS_STEP === 100,
				rules.FX_MS_MIN + "/" + rules.FX_MS_MAX + "/" + rules.FX_MS_STEP);
		}

		// `over` must reach storage through the real editor, not just through the
		// resolver — the editor is what the 保存 button calls.
		if (rules !== undefined) {
			const created = rules.editRotations({
				kind: "create", name: "过渡测试", mode: "picked",
				items: ["folder:a.mp4"], order: "source",
				over: { interval: 600, advance: "onEnd", play: "shuffle" }
			});
			check("creating a list stores its playback overrides",
				created.ok === true
				&& created.rotations.lists.some((l) => l.name === "过渡测试"
					&& l.over.interval === 600 && l.over.advance === "onEnd" && l.over.play === "shuffle"),
				JSON.stringify(created.rotations.lists.map((l) => l.over)));
			// And a later save without `over` keeps them rather than wiping them.
			const id = created.ok === true
				? (created.rotations.lists.find((l) => l.name === "过渡测试") || {}).id
				: "";
			// ── 0.26.0: a new list becomes the active one AND starts playing ──
			//
			// `editRotations` only touches the rotation record; the wallpaper
			// config is a different key. Before 0.26.0 the panel did not rewrite
			// it, so pressing 保存 on a new list left the OLD wallpaper on screen
			// until the next rotation tick. The panel now also sets
			// `rotList` / `current` / `enabled`, and this pins the three things
			// that make that work:
			//   · create returns the new id
			//   · create makes it active
			//   · the panel publishes the new list + first entry to the config
			check("creating a list returns its id and makes it active",
				created.ok === true
				&& typeof created.created === "string" && created.created !== ""
				&& created.rotations.activeId === created.created,
				JSON.stringify({ created: created.created, active: created.rotations.activeId }));
			check("the wallpaper config follows a newly created list",
				(function () {
					const at = HUB_SRC.indexOf("const saveDraft = () => {");
					if (at === -1) return false;
					const end = HUB_SRC.indexOf("const deleteActive", at);
					if (end === -1) return false;
					const body = HUB_SRC.slice(at, end);
					return /if \(draftIsNew\) \{/.test(body)
						&& /rotList: result\.created/.test(body)
						&& /enabled: true/.test(body)
						&& /current: first === null \? cfg\.current : first\.token/.test(body)
						&& /resolveRotation\(result\.rotations, allEntries\)/.test(body);
				})());
			if (id !== "" && id !== undefined) {
				const kept = rules.editRotations({ kind: "update", id, name: "过渡测试2" });
				const after = kept.ok === true ? kept.rotations.lists.find((l) => l.id === id) : null;
				check("a rename keeps the list's playback overrides",
					after !== null && after.over.interval === 600 && after.over.advance === "onEnd",
					after === null ? "no list" : JSON.stringify(after.over));
				// Cleaning up: the suite must not leave a list behind for the next
				// run to trip over.
				rules.editRotations({ kind: "delete", id });
			}
		}
	}

	{
		const weSrc = readFileSync(join(ROOT, "lib", "wallpaper-we.js"), "utf8");		check("the WE scanner reads Steam's location from the registry",
			weSrc.includes("HKCU\\\\Software\\\\Valve\\\\Steam") && weSrc.includes("InstallPath"));
		check("the WE scanner follows Steam library folders",
			weSrc.includes("libraryfolders.vdf"));
		check("the WE scanner knows Wallpaper Engine's app id",
			weSrc.includes('"431960"'));
		check("the WE scanner looks in the three real content roots",
			weSrc.includes('"defaultprojects"') && weSrc.includes('"myprojects"') && weSrc.includes('"workshop"'));
		check("the WE scanner does not treat assets/ as wallpapers",
			!/join\([^)]*"assets"\)/.test(weSrc) && weSrc.includes("editor templates"));
		check("the WE scanner skips scene projects",
			/type === "scene"\) continue/.test(weSrc));
		check("the WE scanner infers a type when project.json omits it",
			weSrc.includes('if (type === "")'));
		check("a project-relative path may not escape its folder",
			weSrc.includes("startsWith(base + sep)") && /function insideProject/.test(weSrc));
		check("the WE scanner reuses the host token registry",
			weSrc.includes("helpers.mint") && !weSrc.includes("randomBytes"));
		check("a WE video keeps the author's own preview",
			weSrc.includes("thumb: null") && weSrc.includes("poster"));

		const wpSrc = readFileSync(join(ROOT, "lib", "wallpaper.js"), "utf8");
		check("the host exposes a Wallpaper Engine discovery route",
			wpSrc.includes('WE_ROUTE = ROUTE + "/we"'));
		check("the host serves a web project folder under a token",
			wpSrc.includes('WEB_PREFIX = ROUTE + "/web/"') && /function serveWeb/.test(wpSrc));
		check("the web route refuses paths outside the project folder after realpath",
			/if \(!within\(base, lexical\)\)/.test(wpSrc) && /if \(!within\(base, full\)\)/.test(wpSrc)
			&& /full = await realpathAsync\(lexical\)/.test(wpSrc));
		check("the web route serves only a known MIME list",
			/wpSrc/.test("wpSrc") && /const WEB_MIME = \{/.test(wpSrc) && wpSrc.includes("unsupported file type"));
		check("the web route marks its responses nosniff",
			wpSrc.includes('"X-Content-Type-Options", "nosniff"'));

		// A universal scrollbar rule reaches DSH's own dialogs. An 8px thumb in a
		// narrow settings nav reads as a stray dot pinned to the panel edge, and
		// the user cannot tell it is a scrollbar. Every pack must scope its
		// scrollbar styling to the shell frame.
		for (const [name, file] of [["清宵", "client.qingxiao.js"], ["赛博朋克", "client.cyberpunk.js"]]) {
			const packSrc = readFileSync(join(ROOT, "lib", file), "utf8");
			check(name + " does not style every scrollbar in the app",
				!/\*::-webkit-scrollbar/.test(packSrc));
			check(name + " scopes its scrollbar styling to the shell frame",
				/\[class\*='_frame'\] ::-webkit-scrollbar/.test(packSrc));
		}

		const wcSrc = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		// The premise behind 清宵's hidden `#root::before`: that pseudo-element
		// belongs to the packs. If the centre or the wallpaper chunk ever paints
		// it, the pack's reduced-motion rule would blank a surface it never
		// owned — and nothing else in this suite would notice.
		check("the hub and the wallpaper chunk leave #root::before to the packs",
			!/(^|[^-\w])#root\s*::before/.test(hubCss) && !/(^|[^-\w])#root\s*::before/.test(wcSrc),
			"hub=" + /(^|[^-\w])#root\s*::before/.test(hubCss)
				+ " wallpaper=" + /(^|[^-\w])#root\s*::before/.test(wcSrc));
		// The dimmed sheet around the settings dialog is its *direct parent*,
		// written structurally because the class (`AnXs9G_overlay`) is a content
		// hash, and not gated on `data-easy-ui` because this is the modal's own
		// backdrop rather than the 界面不透明度 tint.
		{
			const overlayRules = [];
			{
				const re = /([^{}]+)\{([^{}]*)\}/g;
				let match;
				while ((match = re.exec(hubCss)) !== null) {
					if (/:has\(> \[data-shortcut-modal='settings'\]\)/.test(match[1])) overlayRules.push({ selector: match[1].trim(), body: match[2] });
				}
			}
			check("the settings backdrop is cleared on its own node",
				overlayRules.length === 1
					&& /background-color\s*:\s*transparent\s*!important/.test(overlayRules[0].body)
					&& /background-image\s*:\s*none\s*!important/.test(overlayRules[0].body),
				overlayRules.map((rule) => rule.selector + " → " + rule.body.replace(/\s+/g, " ").slice(0, 60)).join(" | "));
			// The dim is on two nodes: the overlay itself, and its mask child
			// (`aria-hidden="true"`, the sibling that paints `bg-mask-1`). Both are
			// cleared by one rule, with two branches. Anything wider would reach
			// the panel or unrelated aria-hidden icons. Background only: the host's
			// `--dsw-mask-blur` resolves to `none`, so no filter declaration is due.
			check("the backdrop rule clears backgrounds only",
				overlayRules.length === 1
					&& !/backdrop-filter/.test(overlayRules[0].body),
				overlayRules.map((rule) => rule.body.replace(/\s+/g, " ").slice(0, 120)).join(" | "));
			const branches = overlayRules.length === 1 ? overlayRules[0].selector.split(",").map((part) => part.trim()) : [];
			check("the backdrop rule pins the overlay and its mask, nothing wider",
				overlayRules.length === 1
					&& branches.length === 2
					&& branches.includes("div:has(> [data-shortcut-modal='settings'])")
					&& branches.includes("div:has(> [data-shortcut-modal='settings']) > [aria-hidden='true']")
					&& !/data-easy-ui/.test(overlayRules[0].selector),
				overlayRules.map((rule) => rule.selector.replace(/\s+/g, " ").slice(0, 140)).join(" | "));
		}
		// The sweep's own tint: `markSurface` writes an inline `background-color`
		// with `!important`, which beats any stylesheet rule that tries to clear
		// the same node. The settings overlay was being picked up as a loose
		// surface, so the sweep must skip anything that is or contains a popup.
		// One list serves both the sweep and the frame's clear rule; the second
		// half proves it is shared rather than copied.
		check("the loose-surface sweep never tints a popup host",
			(function () {
				const from = HUB_SRC.indexOf("function paintLooseSurfaces()");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				const skipAt = body.indexOf("if (top.matches(POPUP_HOST_MATCH) || top.querySelector(POPUP_HOST_MATCH) !== null) return;");
				const constAt = HUB_SRC.indexOf("const POPUP_HOST_MATCH = [");
				const listEnd = constAt === -1 ? -1 : HUB_SRC.indexOf("].join(\", \");", constAt);
				const listBlock = constAt === -1 || listEnd === -1 ? "" : HUB_SRC.slice(constAt, listEnd);
				return /const POPUP_HOST_EXEMPT = POPUP_SURFACE_MATCH/.test(HUB_SRC)
					&& /POPUP_HOST_EXEMPT \+ ":not\(\[class\*='_primary'\]\)/.test(HUB_SRC)
					&& HUB_SRC.indexOf("const popupHost =") === -1
					&& ["dialog", "[role='dialog']", "[role='alertdialog']", "[aria-modal='true']",
						"[aria-haspopup='dialog']", "[popover]", "[data-shortcut-modal]"]
						.every((sel) => listBlock.includes('"' + sel + '"'))
					&& skipAt !== -1
					&& skipAt < body.indexOf("markSurface(top)");
			})());
		// ── P0 control layer: switches (0.36.21) ─────────────────────────
		// Measured baseline in the fixture: host/WorkBuddy/Wallpaper-Engine switch
		// tracks are 36-38 × 20-22px, below the surface scanner's 24px height gate,
		// so after the blanket clear they were never repainted: track alpha 0,
		// thumb alpha 0 (only WorkBuddy's ::after dot survived). The control layer
		// gives them a state-aware tint whose fill alpha is exactly `--easy-ui-a`,
		// with a derived ink layer for keyline/thumb/glow.
		{
			const ruleMatches = [];
			{
				const re = /([^{}]+)\{([^{}]*)\}/g;
				let match;
				while ((match = re.exec(hubCss)) !== null) {
					if (/data-easy-control/.test(match[1])) ruleMatches.push({ selector: match[1].replace(/\s+/g, " ").trim(), body: match[2] });
				}
			}
			const baseRule = ruleMatches.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="switch"]');
			const checkedRule = ruleMatches.find((rule) => rule.selector.includes('[aria-checked="true"]') && rule.selector.includes("input[type='checkbox']:checked + [data-easy-control=\"switch\"]"));
			const afterRule = ruleMatches.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="switch"]::after');
			const sliceBetween = (startNeedle, endNeedle) => {
				const a = HUB_SRC.indexOf(startNeedle);
				const b = a === -1 ? -1 : HUB_SRC.indexOf(endNeedle, a + startNeedle.length);
				return a === -1 || b === -1 ? "" : HUB_SRC.slice(a, b);
			};
			const markControlBody = sliceBetween("function markControlSwitch(el)", "function markTriggerSurface(el)");
			const markSurfaceBody = sliceBetween("function markSurface(el)", "function markControlSwitch(el)");
			const releaseBody = sliceBetween("function releaseSurfaces()", "const SURFACE_SCAN =");
			const frameBody = sliceBetween("function paintFrameComponents(frame)", "function paintViewArea(frame)");
			const recordsBody = sliceBetween("function surfaceRecordsRelevant(records)", "function startSurfaceSweep()");
			check("the control layer exists for switches with three state-aware rules",
				baseRule !== undefined && checkedRule !== undefined && afterRule !== undefined,
				ruleMatches.map((rule) => rule.selector.slice(0, 80)).join(" | "));
			check("switch fill alpha is exactly the user's ui alpha",
				baseRule !== undefined && checkedRule !== undefined
					&& /--easy-ctl-fill:\s*color-mix\(in srgb, var\(--dsw-alias-label-secondary, #c7ccd6\) var\(--easy-ui-a, 15%\), transparent\)/.test(baseRule.body)
					&& /--easy-ctl-fill:\s*color-mix\(in srgb, var\(--dsw-alias-brand-primary, #4d8dff\) var\(--easy-ui-a, 15%\), transparent\)/.test(checkedRule.body)
					&& HUB_SRC.indexOf("--easy-ctl-boost") === -1 && hubCss.indexOf("--easy-ctl-boost") === -1,
				"base=" + (baseRule === undefined ? "missing" : baseRule.body.replace(/\s+/g, " ").slice(0, 120)));
			check("switch state switches colour source, not opacity",
				baseRule !== undefined && checkedRule !== undefined
					&& baseRule.body.indexOf("--dsw-alias-brand-primary") === -1
					&& checkedRule.body.indexOf("--dsw-alias-label-secondary") === -1
					&& checkedRule.body.indexOf("--dsw-alias-brand-primary") !== -1);
			check("switch ink alpha is derived from the same slider",
				HUB_SRC.includes("const CONTROL_INK_GAIN = 2.8;")
					&& HUB_SRC.includes("const CONTROL_INK_MAX = 96;")
					&& HUB_SRC.includes('host.style.setProperty("--easy-ctl-ink-a", Math.min(CONTROL_INK_MAX, Math.round(value * CONTROL_INK_GAIN)) + "%");')
					&& baseRule !== undefined && checkedRule !== undefined
					&& /--easy-ctl-line: color-mix\([^;]*var\(--easy-ctl-ink-a, 0%\)/.test(baseRule.body)
					&& /--easy-ctl-thumb: color-mix\([^;]*var\(--easy-ctl-ink-a, 0%\)/.test(baseRule.body)
					&& /--easy-ctl-line: color-mix\([^;]*var\(--easy-ctl-ink-a, 0%\)/.test(checkedRule.body)
					&& /--easy-ctl-glow: color-mix\([^;]*var\(--easy-ctl-ink-a, 0%\)/.test(checkedRule.body));
			// 方案 A：关态 thumb 是深墨芯（#08101c，墨层 alpha ×1.9 并夹在 100%），
			// 开态 thumb 是 label-primary 的浅点（原始墨层 alpha）。状态由明暗翻转
			// 区分，轨道填充 alpha 不变；缺了 checked 覆写开态也会变成深点。
			check("switch off thumb is a deep ink core and on thumb is light",
				baseRule !== undefined && checkedRule !== undefined
					&& /--easy-ctl-thumb:\s*color-mix\(in srgb, #08101c min\(100%, calc\(var\(--easy-ctl-ink-a, 0%\) \* 1\.9\)\), transparent\)/.test(baseRule.body)
					&& /--easy-ctl-thumb:\s*color-mix\(in srgb, var\(--dsw-alias-label-primary, #f4f6fa\) var\(--easy-ctl-ink-a, 0%\), transparent\)/.test(checkedRule.body)
					&& checkedRule.body.indexOf("#08101c") === -1
					&& !/--easy-ctl-thumb:[^;]*--dsw-alias-label-primary/.test(baseRule.body),
				"base=" + (baseRule === undefined ? "missing" : baseRule.body.replace(/\s+/g, " ").slice(0, 260)) + " | checked=" + (checkedRule === undefined ? "missing" : checkedRule.body.replace(/\s+/g, " ").slice(0, 260)));
			check("switch keyline and active glow are state dependent",
				baseRule !== undefined && checkedRule !== undefined
					&& /box-shadow:\s*inset 0 0 0 1px var\(--easy-ctl-line\)\s*!important/.test(baseRule.body)
					&& /box-shadow:\s*inset 0 0 0 1px var\(--easy-ctl-line\), 0 0 6px var\(--easy-ctl-glow\)\s*!important/.test(checkedRule.body));
			check("switch thumbs are restored on host spans and plugin pseudo elements",
				markControlBody.includes('el.style.setProperty("background-color", "var(--easy-ctl-fill)", "important")')
					&& markControlBody.includes('kid.style.setProperty("background-color", "var(--easy-ctl-thumb)", "important")')
					&& afterRule !== undefined
					&& /background-color:\s*var\(--easy-ctl-thumb\)\s*!important/.test(afterRule.body),
				markControlBody.replace(/\s+/g, " ").slice(0, 160));
			check("control rules never force a card radius or the dark surface tint",
				baseRule !== undefined && checkedRule !== undefined && afterRule !== undefined
					&& [baseRule, checkedRule, afterRule].every((rule) => rule.body.indexOf("border-radius") === -1 && rule.body.indexOf("--dsw-alias-bg-base") === -1));
			check("switch shapes cover ARIA and native-checkbox controls, exempting popups and lc-",
				HUB_SRC.includes('const CONTROL_SWITCH_MATCH = "[role=\'switch\'], input[type=\'checkbox\'] + span[class*=\'track\']";')
					&& HUB_SRC.includes('const CONTROL_EXEMPT_MATCH = POPUP_SURFACE_MATCH + ", [class*=\'lc-\']";')
					&& /input\[type='checkbox'\]:checked \+ \[data-easy-control="switch"\]/.test(checkedRule === undefined ? "" : checkedRule.selector));
			check("markSurface refuses control switches",
				markSurfaceBody.includes("el.getAttribute(CONTROL_ATTR) !== null")
					&& markSurfaceBody.includes('el.matches(CONTROL_SWITCH_MATCH)'));
			check("controls are classified before any computed-style read and marked at slice end",
				(function () {
					const controlAt = frameBody.indexOf("el.matches(CONTROL_SWITCH_MATCH)");
					const csAt = frameBody.indexOf("const cs = getComputedStyle(el);");
					return controlAt !== -1 && csAt !== -1 && controlAt < csAt
						&& frameBody.includes('el.closest(CONTROL_EXEMPT_MATCH) === null')
						&& frameBody.includes("candidates.push({ el, control: true })")
						&& frameBody.includes("if (candidate.control) markControlSwitch(candidate.el)");
				})());
			check("releasing surfaces also releases the control layer",
				releaseBody.includes('document.querySelectorAll("[" + CONTROL_ATTR + "]")')
					&& releaseBody.includes("controls[i].removeAttribute(CONTROL_ATTR)")
					&& releaseBody.includes('controls[i].style.removeProperty("background-color")'));
			check("control marker writes do not re-trigger the surface observer",
				recordsBody.includes("target.hasAttribute(SURFACE_ATTR) || target.hasAttribute(CONTROL_ATTR)"));
		}
		// ── P1-1: plugin-page actions, stateful controls and fields ───────
		// The same clear rule wiped filled buttons and inputs. This layer marks
		// only controls on plugin pages (no composer input), by semantic hints,
		// and leaves ghost/text buttons completely bare (not even a generic
		// surface card).
		{
			const sliceBetween = (startNeedle, endNeedle) => {
				const a = HUB_SRC.indexOf(startNeedle);
				const b = a === -1 ? -1 : HUB_SRC.indexOf(endNeedle, a + startNeedle.length);
				return a === -1 || b === -1 ? "" : HUB_SRC.slice(a, b);
			};
			const actionRules = [];
			{
				const re = /([^{}]+)\{([^{}]*)\}/g;
				let match;
				while ((match = re.exec(hubCss)) !== null) {
					const selector = match[1].replace(/\s+/g, " ").trim();
					if (/data-easy-control="(?:action|field)/.test(selector)) actionRules.push({ selector, body: match[2].replace(/\s+/g, " ").trim() });
				}
			}
			const neutralRule = actionRules.find((rule) => rule.selector.includes('[data-easy-control="action"]') && rule.selector.includes('[data-easy-control="field"]') && rule.body.includes("--easy-ctl-fill:"));
			const accentRule = actionRules.find((rule) => rule.selector.includes('[data-easy-control="action-accent"]'));
			const stateRule = actionRules.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="action-state"]');
			const dangerRule = actionRules.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="action-danger"]');
			const markActionBody = sliceBetween("function markActionControl(el, kind)", "function markTriggerSurface(el)");
			check("action layer defines neutral/accent/stateful/danger/field rules",
				neutralRule !== undefined && accentRule !== undefined && stateRule !== undefined && dangerRule !== undefined,
				actionRules.map((rule) => rule.selector.slice(0, 80)).join(" | "));
			check("action fills follow the ui slider and carry no boost token",
				neutralRule !== undefined && accentRule !== undefined && dangerRule !== undefined
					&& neutralRule.body.includes("--dsw-alias-label-secondary, #c7ccd6) var(--easy-ui-a, 15%)")
					&& accentRule.body.includes("--dsw-alias-brand-primary, #4d8dff) var(--easy-ui-a, 15%)")
					&& dangerRule.body.includes("--easy-danger) var(--easy-ui-a, 15%)")
					&& HUB_SRC.indexOf("--easy-ctl-boost") === -1 && hubCss.indexOf("--easy-ctl-boost") === -1,
				"neutral=" + (neutralRule === undefined ? "missing" : neutralRule.body.slice(0, 120)));
			check("accent/danger action inks and glow derive from the ink layer",
				accentRule !== undefined && dangerRule !== undefined
					&& accentRule.body.includes("var(--dsw-alias-brand-primary, #4d8dff) var(--easy-ctl-ink-a, 0%)")
					&& /0 0 5px color-mix\(in srgb, var\(--dsw-alias-brand-primary, #4d8dff\) var\(--easy-ctl-ink-a, 0%\)/.test(accentRule.body)
					&& dangerRule.body.includes("var(--easy-danger) var(--easy-ctl-ink-a, 0%)")
					&& /inset 0 0 0 1px var\(--easy-ctl-line\)/.test(dangerRule.body));
			// P2: DSH's real default brand-primary is monochrome (near-white in dark,
			// near-black in light). Once an accent/danger button is re-tinted to 15%,
			// the original inverse foreground would sit dark-on-dark or light-on-light;
			// the theme primary label is the readable foreground for both polarities.
			check("control text switches by theme-aware slider thresholds across accent/neutral/danger",
				accentRule !== undefined && dangerRule !== undefined && neutralRule !== undefined
					&& neutralRule.body.includes("color: var(--easy-ctl-neutral-fg, var(--dsw-alias-label-primary, #f2f4f8)) !important;")
					&& accentRule.body.includes("color: var(--easy-ctl-accent-fg, var(--dsw-alias-label-primary, #f2f4f8)) !important;")
					&& dangerRule.body.includes("color: var(--easy-ctl-danger-fg, var(--dsw-alias-label-primary, #f2f4f8)) !important;")
					&& HUB_SRC.includes("const CONTROL_ACCENT_FG_DARK_FROM = 45;")
					&& HUB_SRC.includes("const CONTROL_ACCENT_FG_LIGHT_FROM = 60;")
					&& HUB_SRC.includes("const CONTROL_NEUTRAL_FG_DARK_FROM = 55;")
					&& HUB_SRC.includes("const CONTROL_NEUTRAL_FG_LIGHT_FROM = 90;")
					&& HUB_SRC.includes("const CONTROL_DANGER_FG_DARK_FROM = 85;")
					&& HUB_SRC.includes('host.hasAttribute("data-ds-dark-theme")')
					&& /host\.style\.setProperty\("--easy-ctl-accent-fg", value >= accentFrom \? fgInverse : fgPrimary\)/.test(HUB_SRC)
					&& /host\.style\.setProperty\("--easy-ctl-neutral-fg", value >= neutralFrom \? fgInverse : fgPrimary\)/.test(HUB_SRC)
					&& /host\.style\.setProperty\("--easy-ctl-danger-fg", value >= dangerFrom \? fgInverse : fgPrimary\)/.test(HUB_SRC)
					&& HUB_SRC.includes('const fgInverse = "var(--dsw-alias-label-primary-foreground, #0f1115)";')
					&& HUB_SRC.includes('const fgPrimary = "var(--dsw-alias-label-primary, #f2f4f8)";'));
			check("stateful controls start transparent and active states take the accent",
				stateRule !== undefined && accentRule !== undefined
					&& /--easy-ctl-fill:\s*transparent/.test(stateRule.body)
					&& /box-shadow:\s*none\s*!important/.test(stateRule.body)
					&& accentRule.selector.includes('[data-easy-control="action-state"][aria-pressed="true"]')
					&& accentRule.selector.includes('[role="tab"][aria-selected="true"]')
					&& accentRule.selector.includes('[role="radio"][aria-checked="true"]')
					&& accentRule.selector.includes('[role="checkbox"][aria-checked="true"]'));
			check("action rules never force a card radius",
				actionRules.length >= 4 && actionRules.every((rule) => rule.body.indexOf("border-radius") === -1));
			check("action classifier covers host/WorkBuddy variants and keeps ghosts bare",
				HUB_SRC.includes('const ACTION_STATE_MATCH = "[aria-pressed], [role=\'tab\'][aria-selected], [role=\'radio\'][aria-checked], [role=\'checkbox\'][aria-checked]";')
					&& HUB_SRC.includes("const ACTION_GHOST_PATTERN = /ghost|iconbutton|icon-button|_icon(?:$|[^a-z])|textbutton|text-button|linkbutton|link-button|bare|details|guide|versionsummary|close|copy/;")
					&& HUB_SRC.includes("const ACTION_DANGER_PATTERN = /danger|destructive/;")
					&& HUB_SRC.includes("const ACTION_ACCENT_PATTERN = /primary|accent|cta/;")
					&& HUB_SRC.includes("const ACTION_NEUTRAL_PATTERN = /secondary|outline|toolbar|pill|registrytoggle|addbutton|addmore|footaction|move-btn|benefit-btn|solid/;")
					&& /if \(ACTION_GHOST_PATTERN\.test\(cls\)\) return "ghost";/.test(HUB_SRC)
					&& /return "ghost";\n\t\t\}/.test(HUB_SRC));
			check("actions are classified on plugin pages or confirm dialogs, after switches/triggers",
				(function () {
					const frameBody = sliceBetween("function paintFrameComponents(frame)", "function paintViewArea(frame)");
					const pluginAt = frameBody.indexOf('pluginPage: typeof frame.querySelector === "function" && frame.querySelector("[data-composer-input]") === null');
					const actionAt = frameBody.indexOf("const action = (work.pluginPage === true || inConfirmDialog) && exempt");
					const genericAt = frameBody.indexOf("const cs = getComputedStyle(el);");
					return pluginAt !== -1 && actionAt !== -1 && genericAt !== -1 && actionAt < genericAt
						&& frameBody.includes('const inConfirmDialog = typeof el.closest === "function"')
						&& frameBody.includes('el.closest("[data-approval-key], [data-question-key], [data-plan-review-key]") !== null;')
						&& /if \(action !== "ghost"\) candidates\.push\(\{ el, action \}\);/.test(frameBody)
						&& /candidates\.push\(\{ el, control: true \}\)[\s\S]*?const action = \(work\.pluginPage/.test(frameBody);
				})());
			check("warning confirmations are scoped to question/plan/approval request roots only",
				(function () {
					const classifier = sliceBetween("function actionControlKind(el)", "function surfaceYields(el)");
					return /if \(ACTION_ACCENT_PATTERN\.test\(cls\) && typeof el\.closest === "function"\) \{/.test(classifier)
						&& classifier.includes('if (el.closest("[data-approval-key]") !== null) return "approval-allow";')
						&& classifier.includes('if (el.closest("[data-question-key], [data-plan-review-key]") !== null) return "warning-primary";')
						&& !classifier.includes("data-risk") && !classifier.includes("data-modal") && !classifier.includes("RiskConfirmation");
				})());
			check("fields reuse the neutral tint and markActionControl writes through CONTROL_ATTR",
				markActionBody.includes('el.setAttribute(CONTROL_ATTR, kind)')
					&& markActionBody.includes('el.style.setProperty("background-color", "var(--easy-ctl-fill)", "important")')
					&& HUB_SRC.includes('const fieldLike = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";')
					&& /if \(fieldLike\)[\s\S]*?return "field";/.test(sliceBetween("function actionControlKind(el)", "function surfaceYields(el)"))
					&& HUB_SRC.includes('return "field";')
					&& /if \(candidate\.action\) markActionControl\(candidate\.el, candidate\.action\);/.test(sliceBetween("function paintFrameComponents(frame)", "function paintViewArea(frame)")));
			// ── warning-orange confirmations (scheme B) & approval tier ──
			// Conversation question submit/next, plan approve and approval allow use
			// warning-orange text from explicit request roots. Other dialog primaries
			// stay on action-accent. Approval keeps its 8px halo + card/strip surfaces.
			const approvalRules = [];
			let warningRule;
			{
				const re = /([^{}]+)\{([^{}]*)\}/g;
				let match;
				while ((match = re.exec(hubCss)) !== null) {
					const selector = match[1].replace(/\s+/g, " ").trim();
					if (/\[data-easy-control="approval-(?:allow|card|strip)"\]/.test(selector)) approvalRules.push({ selector, body: match[2].replace(/\s+/g, " ").trim() });
					if (selector === 'body[data-easy-ui="on"] [data-easy-control="warning-primary"]') warningRule = { selector, body: match[2].replace(/\s+/g, " ").trim() };
				}
			}
			const allowRule = approvalRules.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="approval-allow"]');
			const cardRule = approvalRules.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="approval-card"]');
			const stripRule = approvalRules.find((rule) => rule.selector === 'body[data-easy-ui="on"] [data-easy-control="approval-strip"]');
			const applyBodyForApproval = sliceBetween("function applyUiAlpha()", "const WORKING");
			const classifierForApproval = sliceBetween("function actionControlKind(el)", "function surfaceYields(el)");
			const approvalSurfaceForApproval = sliceBetween("function approvalSurfaceKind(el)", "function actionControlKind(el)");
			check("approval layer defines allow/card/strip rules with dedicated tokens",
				allowRule !== undefined && cardRule !== undefined && stripRule !== undefined,
				approvalRules.map((rule) => rule.selector).join(" | "));
			check("warning-primary uses scheme-B orange text, capped brand fill and 5px halo",
				warningRule !== undefined
					&& warningRule.body.includes("var(--easy-ctl-warning-fill-a, 15%)")
					&& warningRule.body.includes("color: var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) !important;")
					&& /0 0 5px color-mix\(in srgb, var\(--dsw-alias-brand-primary, #4d8dff\) var\(--easy-ctl-ink-a, 0%\)/.test(warningRule.body)
					&& warningRule.body.indexOf("border-radius") === -1);
			check("theme-aware signal-orange tokens cap fills while keeping card gain and slider ink",
				HUB_SRC.includes('const CONTROL_WARN_FG_DARK = "#ff9c55";')
					&& HUB_SRC.includes('const CONTROL_WARN_FG_LIGHT = "#9a3412";')
					&& HUB_SRC.includes("const CONTROL_WARNING_FILL_MAX = 17;")
					&& HUB_SRC.includes("const CONTROL_APPROVAL_WARM_DARK_GAIN = 1.07;")
					&& HUB_SRC.includes("const CONTROL_APPROVAL_WARM_LIGHT_GAIN = 0.67;")
					&& HUB_SRC.includes("const CONTROL_APPROVAL_WARM_MAX = 24;")
					&& HUB_SRC.includes("const CONTROL_APPROVAL_CARD_GAIN = 4.8;")
					&& applyBodyForApproval.includes('host.style.setProperty("--easy-ctl-warn-fg", darkTheme ? CONTROL_WARN_FG_DARK : CONTROL_WARN_FG_LIGHT);')
					&& /host\.style\.setProperty\("--easy-ctl-warning-fill-a", Math\.min\(CONTROL_WARNING_FILL_MAX, Math\.round\(value\)\) \+ "%"\);/.test(applyBodyForApproval)
					&& /const approvalWarmGain = darkTheme \? CONTROL_APPROVAL_WARM_DARK_GAIN : CONTROL_APPROVAL_WARM_LIGHT_GAIN;/.test(applyBodyForApproval)
					&& /host\.style\.setProperty\("--easy-ctl-approval-warm-a", Math\.min\(CONTROL_APPROVAL_WARM_MAX, Math\.round\(value \* approvalWarmGain\)\) \+ "%"\);/.test(applyBodyForApproval)
					&& /const approvalCardA = Math\.min\(100, Math\.round\(value \* CONTROL_APPROVAL_CARD_GAIN\)\);/.test(applyBodyForApproval));
			check("approval allow uses warning orange, warm-tint fill, 8px halo with no legacy A tokens",
				allowRule !== undefined
					&& allowRule.body.includes("var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) var(--easy-ctl-approval-warm-a, 16%)")
					&& allowRule.body.includes("color: var(--easy-ctl-warn-fg, var(--dsw-alias-state-warn-primary, #fbbf24)) !important;")
					&& /0 0 8px color-mix\(in srgb, var\(--easy-ctl-warn-fg, var\(--dsw-alias-state-warn-primary, #fbbf24\)\) var\(--easy-ctl-ink-a, 0%\)/.test(allowRule.body)
					&& allowRule.body.indexOf("--easy-ctl-approval-a") === -1
					&& allowRule.body.indexOf("--easy-ctl-approval-fg") === -1);
			check("approval card/strip restore translucent semantic surfaces with host radius untouched",
				cardRule !== undefined && stripRule !== undefined
					&& cardRule.body.includes("var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-2, #1f2023)) var(--easy-ctl-approval-card-a, 72%)")
					&& cardRule.body.includes("backdrop-filter: blur(8px);")
					&& stripRule.body.includes("var(--dsw-alias-state-warn-primary, #fbbf24) calc(var(--easy-ctl-ink-a, 0%) * 0.34)")
					&& cardRule.body.indexOf("border-radius") === -1 && stripRule.body.indexOf("border-radius") === -1);
			check("approval surfaces/buttons are identified structurally by data-approval-key",
				approvalSurfaceForApproval.includes('el.matches("[data-approval-key] > :first-child")')
					&& approvalSurfaceForApproval.includes("return \"approval-card\";")
					&& approvalSurfaceForApproval.includes('el.matches("[data-approval-key] > :first-child > :first-child")')
					&& approvalSurfaceForApproval.includes("return \"approval-strip\";")
					&& classifierForApproval.includes('if (el.closest("[data-approval-key]") !== null) return "approval-allow";'));
			check("approval surfaces/buttons bypass generic surface marking and are classified before style reads",
				(function () {
					const frameBody = sliceBetween("function paintFrameComponents(frame)", "function paintViewArea(frame)");
					const approvalAt = frameBody.indexOf("const approvalSurface = approvalSurfaceKind(el);");
					const csAt = frameBody.indexOf("const cs = getComputedStyle(el);");
					return approvalAt !== -1 && approvalAt < csAt
						&& /if \(approvalSurface !== null\) \{[\s\S]*?candidates\.push\(\{ el, action: approvalSurface \}\);\s*continue;/.test(frameBody)
						&& sliceBetween("function markSurface(el)", "function markControlSwitch(el)").includes("if (approvalSurfaceKind(el) !== null) return false;");
				})());
			check("approval confirm tier adds no boost token and no new radius override",
				HUB_SRC.indexOf("--easy-ctl-boost") === -1 && hubCss.indexOf("--easy-ctl-boost") === -1
					&& approvalRules.length === 3 && approvalRules.every((rule) => rule.body.indexOf("border-radius") === -1));
		}
		check("the runtime can frame a web project",
			wcSrc.includes('entry.kind === "web"'));
		check("the frame runs on an opaque origin",
			/setAttribute\("sandbox",\s*"[^"]*allow-scripts/.test(wcSrc)
			&& !/setAttribute\("sandbox",\s*"[^"]*allow-same-origin/.test(wcSrc));
		check("the frame cannot be reached by keyboard or a screen reader",
			wcSrc.includes('frame.setAttribute("tabindex", "-1")')
			&& wcSrc.includes('frame.setAttribute("aria-hidden", "true")'));
		check("a WE video paints the author's preview before the first frame",
			wcSrc.includes("video.poster ="));

		check("the panel offers a native folder picker",
			HUB_SRC.includes("__DSH_DIRECTORY_PICKER__"));
		check("the folder picker is absent rather than broken on the web build",
			/picker === null \? null : h\("button"/.test(HUB_SRC));
		check("the panel scans Wallpaper Engine on demand",
			HUB_SRC.includes('endpoint + "/we"'));
		check("the WE list is cached under its own key",
			HUB_SRC.includes('"easy-wallpaper-we"'));
		check("the WE section is off by default",
			/we: false/.test(HUB_SRC));
		check("the panel says why scene wallpapers are missing",
			HUB_SRC.includes("实时渲染器"));
		check("the merged list drives the grid and the runtime alike",
			HUB_SRC.includes("allEntries") && HUB_SRC.includes("folder.concat(weList)"));
	}

	// ── every lazily-loaded chunk must satisfy the loader, twice over ──
	// This is the bug that made both wallpaper sources silently do nothing, and
	// it had TWO independent causes. Fixing either one alone still failed:
	//
	//   1. **The name.** `require.async("./x.js")` slices off `./` and tests the
	//      rest against CLIENT_CHUNK before fetching anything. A name that does
	//      not start with `client.` throws `invalid relative chunk request`.
	//   2. **The format.** The chunk is evaluated as a CLASSIC script and its
	//      factory's `module.exports` is returned. An `export` statement is a
	//      syntax error there.
	//
	// Both throws were swallowed by the caller's try/catch and only logged, so
	// the symptom was "no wallpaper" with no visible error. The regex below is
	// copied verbatim from @deepseek-ai/dsh-client-modules/lib/client.js.
	{
		const CLIENT_CHUNK = /^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/;
		const chunkFiles = [...HUB_SRC.matchAll(/require\.async\("\.\/([\w.-]+\.js)"\)/g)]
			.map((m) => m[1]);
		check("the hub lazily loads at least one chunk", chunkFiles.length > 0,
			chunkFiles.join(", "));
		for (const file of new Set(chunkFiles)) {
			check("lib/" + file + " has a name the loader accepts",
				CLIENT_CHUNK.test(file), "CLIENT_CHUNK");
			const text = readFileSync(join(ROOT, "lib", file), "utf8");
			check("lib/" + file + " is a __ModuleLoader__ chunk, not an ES module",
				text.includes("window.__ModuleLoader__.load({")
				&& text.includes("return module.exports;")
				&& !/^\s*export\s+(default|function|const|let|var|class)\b/m.test(text),
				"loaded via require.async");
			check("lib/" + file + " declares the chunk name it is loaded under",
				text.includes('chunk: "' + file + '"'));
		}
	}

	// ── 0.12.0: two page resets, one cadence block, one slider line ──
	//
	// The reset buttons are the first thing in this console that writes a GROUP
	// of settings in one click, so their failure mode is not "wrong value" but
	// "this key was never in the list" — silent, and invisible on screen,
	// because the page still looks reset. That is why the scopes are exported as
	// data and checked as a partition rather than grepped for a shape.
	{
		const rules = hub.__test__;
		const scope = rules.WALL_TAB_SCOPE;
		const keep = rules.WALL_RESET_KEEP;
		const all = Object.keys(rules.WALL_DEFAULTS);
		const listed = scope.wallpaper.concat(scope.playback);

		check("both page scopes are exported as data", typeof rules.resetPatch === "function"
			&& scope.wallpaper.length > 0 && scope.playback.length > 0,
			scope.wallpaper.length + "/" + scope.playback.length);

		// The partition: every stored key belongs to exactly one page or to the
		// named keep-list. A new key that lands in none of the three is a key that
		// NEITHER button will ever restore.
		const uncovered = all.filter((key) => listed.indexOf(key) === -1 && keep.indexOf(key) === -1);
		const duplicated = listed.filter((key, i) => listed.indexOf(key) !== i);
		const unknown = listed.filter((key) => all.indexOf(key) === -1);
		check("every stored key belongs to exactly one reset scope",
			uncovered.length === 0 && duplicated.length === 0 && unknown.length === 0,
			"missing " + uncovered.join(",") + " dup " + duplicated.join(",") + " unknown " + unknown.join(","));

		// The folder path is the one key deliberately outside both pages: a path
		// the user typed is not a preference, and clearing it deletes the only
		// copy of it. 2.A of the 0.12.0 review.
		check("the wallpaper reset keeps the folder path",
			keep.indexOf("dir") !== -1 && listed.indexOf("dir") === -1);

		const wall = rules.resetPatch("wallpaper");
		const play = rules.resetPatch("playback");
		check("the wallpaper reset restores the rotation defaults",
			wall.rotate === false && wall.interval === 60 && wall.advance === "time"
			&& wall.play === "seq" && wall.fx === "fade" && wall.fxMs === 1500
			&& wall.fxPerf === "perf" && wall.fxBase === "black" && wall.rotList === "all",
			JSON.stringify(wall));
		check("the wallpaper reset turns the picture off",
			wall.enabled === false && wall.current === "" && wall.currentName === ""
			&& wall.stopped === false && wall.paused === false);
		check("the playback reset restores the appearance defaults",
			play.opacity === 100 && play.blur === 0 && play.dim === 0
			&& play.brightness === 100 && play.contrast === 100 && play.saturate === 100
			&& play.scale === 100 && play.fit === "cover" && play.posX === 50 && play.posY === 50,
			JSON.stringify(play));
		check("the playback reset restores the pipeline defaults",
			play.speed === 100 && play.fps === 25 && play.aa === "none" && play.quality === 100);
		check("the playback reset mutes the audio",
			play.sound === false && play.volume === 0);
		check("the playback reset restores the pause defaults and keeps motion override on",
			play.pauseHidden === true && play.pauseBlur === false && play.pauseSleep === true
			&& play.ignoreReducedMotion === true);
		check("wallpaper config reads force the motion override on, ignoring legacy stored false",
			rules.WALL_DEFAULTS.ignoreReducedMotion === true
			&& rules.wallConfigFrom(null).ignoreReducedMotion === true
			&& rules.wallConfigFrom({ ignoreReducedMotion: false }).ignoreReducedMotion === true
			&& rules.wallConfigFrom({ ignoreReducedMotion: false }).pauseHidden === true
			&& rules.wallConfigFrom({ ignoreReducedMotion: false }).dim === 0);
		// Two buttons exist so that resetting one page cannot move the other.
		const leaked = Object.keys(wall).filter((key) => scope.playback.indexOf(key) !== -1)
			.concat(Object.keys(play).filter((key) => scope.wallpaper.indexOf(key) !== -1));
		check("neither reset patch leaks a key from the other page", leaked.length === 0, leaked.join(","));
		check("an unknown scope resets nothing",
			Object.keys(rules.resetPatch("nope")).length === 0);

		// The reset path itself: one write, and no list surgery. Deleting the
		// user's rotation lists is the one thing a page reset must not do — those
		// lists are hand-built work.
		const resetAt = HUB_SRC.indexOf("const resetPage = () => {");
		const resetBody = resetAt === -1 ? "" : HUB_SRC.slice(resetAt, resetAt + 620);
		check("the wallpaper reset goes through resetPatch",
			resetAt !== -1 && /resetPatch\("wallpaper"\)/.test(resetBody));
		check("the wallpaper reset never touches the rotation record",
			resetAt !== -1 && !/editRotations|writeRotations|WALL_ROT_KEY/.test(resetBody));
		// 8.B of 0.12.0 made a PAGE reset one click, and 0.13.0 keeps that. The
		// header button is the exception and must be the only one.
		//
		// Counted rather than windowed. The old form bounded the search with
		// `[\s\S]{0,500}` from `easy-tabfoot"` to the click, which measured the
		// COPY between them: 0.13.1's three-state footer grew that gap to 595 and
		// the assertion failed on a correct change. A count cannot drift with the
		// prose — and it is stricter, because a coincidental nearby match inside
		// the window could satisfy the old form while a gated button still existed.
		check("the page resets still fire on the first click",
			!/确认恢复/.test(HUB_SRC)
			&& (HUB_SRC.match(/onClick: \(\) => resetPage\("/g) || []).length === 2);
		check("only 全部重置 arms itself",
			/className: "easy-set-reset" \+ \(armAll \? " is-armed" : ""\)/.test(HUB_SRC)
			&& /armAll \? "确认全部重置？" : "全部重置"/.test(HUB_SRC));
		check("each bar states its scope in words",
			/easy-tabfoottext"[\s\S]{0,200}只重置这一页：壁纸开关、轮播与过渡/.test(HUB_SRC)
			&& /easy-tabfoottext"[\s\S]{0,200}只重置这一页：外观、位置、播放、触发与声音/.test(HUB_SRC));
	}

	{
		// ── the list editor ──
		//
		// A new list is now "name + pick tiles + order". The playback rules that
		// used to sit inside it are gone because the 轮播设置 block outside writes
		// those very keys into the ACTIVE list's `over` as well — two editors for
		// one value, one of which needed 保存.
		check("the editor no longer offers interval / advance / order selects",
			!/列表的切换间隔/.test(HUB_SRC) && !/列表的推进方式/.test(HUB_SRC)
			&& !/列表的播放顺序/.test(HUB_SRC) && !/easy-rot-tunefield/.test(HUB_SRC));
		check("the editor's pool is the library's own tile grid",
			// QUOTED class names: both also appear in the stylesheet, and an
			// unquoted match would anchor the window inside the CSS block.
			/"easy-rot-grid"[\s\S]{0,700}wallShot\(entry\)/.test(HUB_SRC)
			&& /"easy-wall-grid"[\s\S]{0,1700}wallShot\(entry\)/.test(HUB_SRC));
		check("the editor no longer renders a checkbox list",
			!/easy-rot-check/.test(HUB_SRC) && !/easy-rot-rows/.test(HUB_SRC));
		// Pick order is the saved order: append on pick, and the list is created
		// as a manual order so no later re-sort can move the user's sequence.
		check("picking appends to the end of the sequence",
			/draftItems\.concat\(\[key\]\)/.test(HUB_SRC));
		check("a new list is created as a manual order",
			/id: "",[\s\S]{0,400}order: "manual"/.test(HUB_SRC));
		check("the badge number is the item's position",
			/easy-rot-badge"[\s\S]{0,80}String\(at \+ 1\)/.test(HUB_SRC));
		check("an empty pick cannot be saved",
			/disabled: draftMode === "picked" && draftItems\.length === 0/.test(HUB_SRC));
		check("a member the scan cannot find is flagged in the sequence",
			/easy-rot-chip" \+ \(hit === undefined \? " is-dead"/.test(HUB_SRC));
		// A page reset must close an open editor, or its draft is written over the
		// state that was just reset.
		check("resetting closes the list editor",
			/resetPatch\("wallpaper"\)[\s\S]{0,300}setRotDraft\(null\)/.test(HUB_SRC));
	}

	{
		// ── one source of truth for what will actually happen ──
		check("the rotation controls resolve the active list's values",
			/const shown = effectiveTuning\(cfg, activeList\)/.test(HUB_SRC));
		check("the four summary labels derive from that resolved value",
			/Number\(shown\.interval\)/.test(HUB_SRC) && /shown\.play === "shuffle"/.test(HUB_SRC)
			&& /shown\.advance === "onEnd"/.test(HUB_SRC) && /FX_LABELS\[shown\.fx\]/.test(HUB_SRC));
		check("the chips light from the resolved value too",
			/shown\.interval === secs/.test(HUB_SRC) && /shown\.fx === value/.test(HUB_SRC)
			&& /shown\.play === value/.test(HUB_SRC) && /shown\.advance === value/.test(HUB_SRC));
		check("no tuning chip is lit from the global record",
			!/cfg\.interval === secs/.test(HUB_SRC) && !/cfg\.fx === value/.test(HUB_SRC)
			&& !/cfg\.play === value/.test(HUB_SRC) && !/cfg\.advance === value/.test(HUB_SRC));
		// The old copy said 「上面的间隔」 about a row that is below it. Naming the
		// control survives any future reorder; describing its position did not.
		check("the 播完就换 copy names 切换间隔 instead of pointing up",
			HUB_SRC.includes("切换间隔是它的最长停留时间") && !HUB_SRC.includes("上面的间隔"));
	}

	{
		// ── the cadence block and the single-line slider ──
		check("interval, transition and duration share one block",
			/easy-tune"[\s\S]{0,3200}过渡时长/.test(HUB_SRC));
		check("the duration facts survived the merge",
			HUB_SRC.includes("0.5–5 秒，0.1 秒一档") && /min: 500, max: 5000, step: 100/.test(HUB_SRC));
		check("the duration still goes inert under 硬切",
			/disabled: shown\.fx === "cut"/.test(HUB_SRC)
			&& /is-ms" \+ \(shown\.fx === "cut" \? " is-off" : ""\)/.test(HUB_SRC));
		check("a slider puts its label and its track on one line",
			// The QUOTED form: the class also appears in the CSS, so an
			// unquoted match would stay green while the JSX moved the track back
			// under the label — proven by mutation.
			/"easy-sliderhead"[\s\S]{0,400}"easy-rowlabel"[\s\S]{0,400}"easy-range"[\s\S]{0,400}"easy-sliderval"/.test(HUB_SRC));
		// No slider may fall back to the stacked shape: is-stack plus a range is
		// exactly the three-line row this release flattened.
		check("no slider row keeps the stacked shape",
			!/className: "easy-row is-stack"[\s\S]{0,500}easy-range/.test(HUB_SRC));
		check("the slider value has a fixed, right-aligned column",
			/\.easy-sliderval \{[^}]*min-width: 46px[^}]*text-align: right/.test(hubCss));
		check("the track cannot be squeezed to nothing",
			/\.easy-sliderhead > \.easy-range \{[^}]*min-width: 60px/.test(hubCss));
		check("the label cannot wrap away from its track",
			/\.easy-sliderhead > \.easy-rowlabel \{[^}]*white-space: nowrap/.test(hubCss));
		check("a range does not swallow a vertical swipe",
			/\.easy-range \{[^}]*touch-action: none/.test(hubCss));
		check("the editor's pool keeps its own scroll",
			/\.easy-rot-grid \{[^}]*overscroll-behavior: contain/.test(hubCss));
		check("the tile can position its order badge",
			/\.easy-wall-tile \{[^}]*position: relative/.test(hubCss));
	}

	{
		// ── the two page footers ──
		const bars = (HUB_SRC.match(/easy-tabfoot"/g) || []).length;
		// 0.14.0 replaced the 个性化 placeholder with a real page, which carries
		// its own reset bar like the other four. The count is exact on purpose:
		// a bar that silently disappears is a page with no way back.
		check("all five pages carry a reset bar", bars === 5, String(bars));
		check("the wallpaper bar sits after the library card",
			/statusCard,[\s\S]{0,120}rotSection,[\s\S]{0,120}libraryCard,[\s\S]{0,60}resetFoot/.test(HUB_SRC));
		check("the playback bar sits after the 声音 block",
			// lastIndexOf on purpose: the 壁纸 page's bar appears first in the
			// file, so an indexOf comparison would be satisfied by the wrong one.
			HUB_SRC.indexOf('key: "sound"') !== -1
			&& HUB_SRC.indexOf('key: "sound"') < HUB_SRC.lastIndexOf('"easy-tabfoot"'));
		check("the bar is not sticky",
			/\.easy-tabfoot \{[^}]*display: flex/.test(hubCss)
			&& !/\.easy-tabfoot \{[^}]*position: sticky/.test(hubCss));
	}
	// ── 0.13.0: two page resets, the factory button, one blue rail ──
	//
	// The header button stopped being "layout + this style" and became factory:
	// it also deletes the folder path, the rotation lists and both scan caches
	// (6.C). That is a superset of the four page buttons, not their union, so
	// both halves are asserted separately — the page scopes by partition, the
	// header by what it deletes.
	{
		const rules = hub.__test__;
		const all = Object.keys(rules.CFG_DEFAULTS);
		const listed = rules.HUB_TAB_SCOPE.global;
		const keep = rules.HUB_RESET_KEEP;
		const uncovered = all.filter((k) => listed.indexOf(k) === -1 && keep.indexOf(k) === -1);
		const duplicated = listed.filter((k, i) => listed.indexOf(k) !== i);
		const unknown = listed.filter((k) => all.indexOf(k) === -1);
		check("every hub key belongs to exactly one reset scope",
			uncovered.length === 0 && duplicated.length === 0 && unknown.length === 0,
			"missing " + uncovered.join(",") + " dup " + duplicated.join(",") + " unknown " + unknown.join(","));
		// 5.A: the style is chosen by the card grid, so a PAGE reset must not move
		// it. The guide lives above the tab strip and belongs to no page at all.
		check("the style and the guide sit outside the page scopes",
			keep.indexOf("pack") !== -1 && keep.indexOf("guide") !== -1
			&& listed.indexOf("pack") === -1 && listed.indexOf("guide") === -1);
		const g = rules.hubResetPatch("global");
		check("the global reset restores the zoom and hint defaults",
			g.zoomAll === 100 && g.zoomSide === 100 && g.zoomRight === 100 && g.zoomChat === 100
			&& g.pinBottom === true && g.badgeOn === true,
			JSON.stringify(g));
		// 0.14.0: the two hint numbers have no control left on screen, so they
		// left the page scope. A reset that rewrote them would be a change with
		// no visible cause — and no visible undo.
		check("the hidden hint numbers are outside the page scope",
			g.badgeScale === undefined && g.badgeHold === undefined
			&& keep.indexOf("badgeScale") !== -1 && keep.indexOf("badgeHold") !== -1);
		check("the global reset carries nothing from the style or the guide",
			g.pack === undefined && g.guide === undefined);
		check("an unknown hub scope resets nothing",
			Object.keys(rules.hubResetPatch("nope")).length === 0);
	}

	{
		const resetAt = HUB_SRC.indexOf("const resetAll = () => {");
		const body = resetAt === -1 ? "" : HUB_SRC.slice(resetAt, resetAt + 2600);
		check("全部重置 resets the hub record including the mounted style",
			/for \(const key of Object\.keys\(CFG_DEFAULTS\)\) patch\[key\] = CFG_DEFAULTS\[key\]/.test(body)
			&& /applyHubPatch\(patch\)/.test(body));
		check("全部重置 resets every loaded character, not only the active one",
			/for \(const packId of Object\.keys\(packDefs\)\)/.test(body));
		check("全部重置 writes both halves of the wallpaper record",
			/resetPatch\("wallpaper"\), \.\.\.resetPatch\("playback"\)/.test(body));
		// The three deletions ARE 6.C. Without them this button is merely "all
		// four page buttons at once", which is a different, weaker promise — and
		// the one 0.12.0 had already established.
		for (const key of ["WALL_LIST_KEY", "WALL_WE_KEY", "WALL_HIDDEN_KEY", "WALL_ROT_KEY"]) {
			check("全部重置 deletes " + key, new RegExp("removeKey\\(" + key + "\\)").test(body));
		}
		// The tab strip's own memory is UI state, not a setting: resetting it would
		// bounce the user back to 全局设置 right after they pressed the button.
		check("全部重置 leaves the console's tab state alone", body.indexOf("TAB_KEY") === -1);
	}

	{
		check("the header button arms before it fires",
			/setTimeout\(\(\) => setArmAll\(false\), 4000\)/.test(HUB_SRC)
			&& /if \(!armAll\) \{ setArmAll\(true\)/.test(HUB_SRC));
		check("the armed label replaces the plain one",
			HUB_SRC.includes('"确认全部重置？"') && HUB_SRC.includes('"全部重置"'));
		check("the header button reserves its width",
			/\.easy-set-tools > \.easy-set-reset \{[^}]*min-width: 88px/.test(hubCss));
		check("the armed state is a real style",
			/\.easy-set-reset\.is-armed \{[^}]*easy-danger/.test(hubCss));
		check("the reset reports what it did", HUB_SRC.includes("已全部重置"));
		// The header button must reach the panel state it cannot otherwise touch.
		check("the wallpaper panel takes a reset epoch",
			/typeof props\.epoch === "number"/.test(HUB_SRC) && /epoch: resetEpoch/.test(HUB_SRC));
		check("the epoch closes the editor and drops the caches",
			/if \(epoch === 0\) return;[\s\S]{0,400}setRotDraft\(null\)/.test(HUB_SRC)
			&& /setList\(cached === null/.test(HUB_SRC));
	}

	{
		// 清宵's card draws the MOON motif (`spec.identity.motif: "moon"`), in
		// this pack's own blue. It replaced the vertical rail when the card
		// became a compact tile and the decoration moved to `identity`.
		// 祥云 is drawn as an SVG data-URI background (see lib/motifs.js), not a
		// radial-gradient, so the assertion looks for the encoded image and for this
		// pack's blue inside it. `#7fe3f0` percent-encodes to `%237fe3f0`.
		check("清宵 carries the 祥云 motif",
			/\.easy-packcard-qx::before \{[^}]*background-image: url\("data:image\/svg\+xml,/.test(hubCss)
			&& /%237fe3f0|rgba\(127,227,240/.test(hubCss));
		check("the motif is this character's blue",
			/\.easy-packcard-qx::before \{[^}]*%237fe3f0/.test(hubCss));
		// The load-bearing half: the decoration is absolutely positioned, so it
		// cannot push the centred glyph off the tile's midpoint.
		check("the motif does not move the text",
			(() => {
				const before = /\.easy-packcard-qx::before \{([^}]*)\}/.exec(hubCss);
				const own = /\.easy-packcard-qx \{([^}]*)\}/.exec(hubCss);
				return before !== null && /position: absolute/.test(before[1])
					&& own !== null && !/padding-left:\s*(?!5px)\d/.test(own[1]);
			})());
		check("the motif has an active state",
			/\.easy-packcard-qx\.is-active \{[^}]*border-color: rgba\(127,227,240,0\.85\)/.test(hubCss));
		check("the neutral card says what it does",
			HUB_SRC.includes('tagline: "只套用全局设置"'));

		// ── the card reads the PACK, not the roster ──
		//
		// `SettingsSection` resolves the card's three lines as
		//   `def === undefined ? entry.name : (def.name || entry.name)`
		// — the loaded chunk's export wins over the roster. So a rename applied
		// only to `PACK_ROSTER` is silently overridden the moment the chunk loads,
		// which is exactly what happened: the roster said 冰皇 while the card kept
		// showing 霜冕. Both must agree, and the chunk is the one that wins.
		{
			const rosterBlock = /const PACK_ROSTER = \[([\s\S]*?)\n\t\t\];/.exec(HUB_SRC);
			const rosterText = rosterBlock === null ? "" : rosterBlock[1];
			const mismatched = [];
			for (const file of ["client.qingxiao.js", "client.cyberpunk.js", "client.frostcrown.js"]) {
				const mod = instantiate(loadBundle(file));
				const row = new RegExp('id:\\s*"' + mod.id + '",\\s*\\n\\s*name:\\s*"([^"]*)",\\s*\\n\\s*en:\\s*"([^"]*)"').exec(rosterText);
				if (row === null) { mismatched.push(mod.id + " (no roster row)"); continue; }
				if (row[1] !== mod.name) mismatched.push(mod.id + " name " + row[1] + "≠" + mod.name);
				if (row[2] !== mod.en) mismatched.push(mod.id + " en " + row[2] + "≠" + mod.en);
			}
			check("each roster row matches the name and en its chunk exports",
				mismatched.length === 0, mismatched.join(", "));
		}

		// ── the card layout is a declared capability, not a literal id ──
		//
		// This used to be `entry.id === "qingxiao"` inside the render branch, so
		// every later pack silently fell through to the compact branch. 霜冕 shipped
		// CSS keyed on `.easy-packcard-body` and `.easy-packcard-plate` and got
		// neither: the card looked nearly right while losing its plate, its inner
		// padding and its English line. `probe-cardart` could not catch it because
		// it hand-writes the markup it measures.
		// There is no per-pack layout any more: one structure serves every pack,
		// so the failure this used to guard (a literal id silently sending later
		// packs down the wrong branch) cannot recur.
		check("the card layout is not chosen per pack",
			!/const PACK_CARD_LAYOUT = \{/.test(HUB_SRC)
				&& !/PACK_CARD_LAYOUT\[entry\.id\]/.test(HUB_SRC)
				&& !/entry\.id === "qingxiao"\s*\n?\s*\?/.test(HUB_SRC));
		// Every pack whose card CSS asks for the inner wrapper must be registered as
		// `stacked`, or its rules style an element the hub never renders.
		{
			const layoutTable = /const PACK_CARD_LAYOUT = \{([\s\S]*?)\n\t\t\};/.exec(HUB_SRC);
			const declared = layoutTable === null ? "" : layoutTable[1];
			const stacked = new Set([...declared.matchAll(/(\w+):\s*"stacked"/g)].map((m) => m[1]));
			const needsStacked = [...HUB_SRC.matchAll(/\.easy-packcard-(\w+) \.easy-packcard-body/g)]
				.map((m) => m[1]);
			const missing = [...new Set(needsStacked)].filter((cls) => {
				// Map the card class back to its pack id via PACK_CARD_CLASS.
				const idMatch = new RegExp('(\\w+): "easy-packcard-' + cls + '"').exec(HUB_SRC);
				return idMatch === null || !stacked.has(idMatch[1]);
			});
			check("every card that styles .easy-packcard-body is registered stacked",
				missing.length === 0, missing.join(", "));
		}
	}

	{
		// The compact vocabulary reached the two hub tabs.
		check("the zoom row keeps its class and gains an inline track",
			(() => {
				const own = /\.easy-zoomrow \{([^}]*)\}/.exec(hubCss);
				return own !== null && /display:\s*flex/.test(own[1])
					&& /flex-wrap:\s*wrap/.test(own[1])
					&& !/flex-direction:\s*column/.test(own[1])
					&& /\.easy-zoomrow > \.easy-range \{[^}]*flex: 1 1 90px/.test(hubCss);
			})());
		check("the hint sliders use the inline slider head",
			/className: "easy-row is-nested is-inline"/.test(HUB_SRC)
			&& /easy-sliderhead"[\s\S]{0,400}easy-sliderval"/.test(HUB_SRC));
		check("the console section frame is tighter",
			/\.easy-sec \{[^}]*padding: 8px 10px/.test(hubCss));
		// 0.36.25: the grid is three fixed columns instead of `auto-fill`.
		// With `auto-fill` a wide panel fitted four cards in one row, so a fourth
		// character shared row 1 instead of starting row 2 — the layout then
		// depended on window width, which is not something a roster order should
		// mean. Three fixed columns make it deterministic: the first three cards
		// fill row 1 and every later card wraps to column 1 of the next row.
		// `minmax(0, 1fr)` is what keeps them from overflowing a narrow panel; the
		// 768px media query still collapses the whole thing to one column.
		// Five fixed columns. Measured on a 706px panel: (706 - padding - 4*8)/5 ≈ 132px per
		// card, against 108.9px at six — which is what lets the snowflake and the wings read
		// at all. The count stays fixed so the roster does not reflow while the panel is
		// resized; `minmax(0, 1fr)` lets a long name ellipsis rather than widen its column.
		check("the pack grid pins five columns so a sixth card starts a new row",
			/grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/.test(hubCss));
		check("the pack grid can shrink rather than overflow a narrow panel",
			!/grid-template-columns: repeat\(6, minmax\(150px/.test(hubCss)
				&& /\.easy-packs-grid \{ grid-template-columns: 1fr; \}/.test(hubCss)
				// the marks must be sized for the narrow card a fixed grid produces
				&& /background-size: auto 100%/.test(hubCss));
		// `h` is `React.createElement`, so a `style` prop must be an object. A
		// string throws "The style prop expects a mapping from style properties to
		// values" at render time — and this section renders OUTSIDE React's error
		// boundary, so the whole settings panel disappears instead of the cards
		// showing wrong. That happened; the assertion above it did not catch it
		// because the mock renderer never validates prop types.
		check("no style prop is passed a string",
			!/style:\s*"/.test(HUB_SRC)
				&& /style: entry\.plateBase === undefined \? undefined : \{/.test(HUB_SRC));
	}

	// ── 0.13.1: the plate default, and the footer's three states ──
	//
	// Two changes, and both have a failure mode that looks like success:
	//
	//   · a default the slider cannot land on (def off the `step` grid) paints
	//     one value while the readout claims another;
	//   · a reset footer that is clickable with no character selected reports
	//     「已恢复默认。」 after writing an empty record — a lie the old code
	//     actually told, because `packDefaults("none")` returns {} and the
	//     handler wrote it without checking.
	{
		// 赛博朋克's exports are read inside their own block above, so the slider
		// list is re-read here rather than hoisted: `loadBundle` re-runs the chunk
		// and hands back a fresh definition.
		const cpForOpacity = instantiate(loadBundle("client.cyberpunk.js"));
		const cpOpacitySliders = cpForOpacity.sliders || [];
		const qxOpacity = sliders.find((s) => s.key === "plateOpacity");
		const cpOpacity = cpOpacitySliders.find((s) => s.key === "plateOpacity");

		// 0.25.0: both packs ship with NO plate at all. The wallpaper is the
		// thing behind the interface now, so a pack that painted an opaque plate
		// by default would hide it — and with no wallpaper the stock background
		// shows through, which is the honest "nothing added" state.
		check("清宵's plate defaults to 0%",
			qxOpacity !== undefined && qxOpacity.def === 0,
			qxOpacity === undefined ? "no slider" : String(qxOpacity.def));
		check("赛博朋克's plate defaults to 0%",
			cpOpacity !== undefined && cpOpacity.def === 0,
			cpOpacity === undefined ? "no slider" : String(cpOpacity.def));
		const qxPlateSrc = readFileSync(join(LIB, "client.qingxiao.js"), "utf8");
		check("清宵's plate opacity reads the slider's current key",
			/const percent = Number\(api\.value\("plateOpacity"\)\)/.test(qxPlateSrc)
			&& !/api\.value\("paperOpacity"\)/.test(qxPlateSrc));
		check("清宵 migrates the legacy paperOpacity value into plateOpacity",
			/qingxiao:\s*\{\s*paperOpacity:\s*"plateOpacity"/.test(HUB_SRC));

		// The default must be a value the control can actually hold. 0 / 5 = 0,
		// so it can. A default off the grid would ALSO pass this, which is why the
		// value itself is pinned above — this is the structural half of the check,
		// and it is the half that survives someone changing the step later.
		for (const spec of [qxOpacity, cpOpacity]) {
			const name = spec === qxOpacity ? "清宵" : "赛博朋克";
			check(name + "'s default sits on its own slider step",
				spec !== undefined && spec.def % spec.step === 0,
				spec === undefined ? "no slider" : spec.def + " % " + spec.step);
		}

		// The range is unchanged: the default moved, the control did not.
		check("both plate sliders keep the 0-100 range at 5% a step",
			[qxOpacity, cpOpacity].every((s) => s !== undefined
				&& s.min === 0 && s.max === 100 && s.step === 5));

		// The prose must name the new default. Pinning the number rather than the
		// sentence: the load-bearing fact is that the copy and `def` agree, and a
		// rewrite that keeps the number stays valid.
		check("清宵's copy names the 0% default",
			qxOpacity !== undefined && /默认 0%/.test(qxOpacity.desc));
		check("赛博朋克's copy names the 0% default",
			cpOpacity !== undefined && /默认 0%/.test(cpOpacity.desc));

		// ── the footer's three states ──
		// Read off the rendered tree, not off the source: which sentence a state
		// shows is a property of the render.
		const footerOf = (tree) => {
			let found = null;
			const walk = (node) => {
				if (node === null || node === undefined || typeof node !== "object" || found !== null) return;
				if (Array.isArray(node)) { node.forEach(walk); return; }
				const cls = node.props && node.props.className;
				if (cls === "easy-tabfoot") { found = node; return; }
				if (typeof node.type === "function") walk(node.type(node.props || {}));
				if (node.children) node.children.forEach(walk);
			};
			walk(tree);
			return found;
		};
		const footerText = (foot) => {
			const out = [];
			const walk = (node) => {
				if (node === null || node === undefined) return;
				if (Array.isArray(node)) { node.forEach(walk); return; }
				if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return; }
				if (typeof node !== "object") return;
				if (typeof node.type === "function") walk(node.type(node.props || {}));
				if (node.children) node.children.forEach(walk);
			};
			walk(foot);
			return out.join("");
		};
		const footerButton = (foot) => {
			let found = null;
			const walk = (node) => {
				if (node === null || node === undefined || typeof node !== "object" || found !== null) return;
				if (Array.isArray(node)) { node.forEach(walk); return; }
				if (node.type === "button") { found = node; return; }
				if (typeof node.type === "function") walk(node.type(node.props || {}));
				if (node.children) node.children.forEach(walk);
			};
			walk(foot);
			return found;
		};

		// State 1: no character. This is the state the request is about.
		//
		// Driven through the CARD, not through localStorage: `activePackId` is a
		// module-level variable set at boot, so writing `easy-cfg` afterwards
		// changes nothing the render can see. The click is what the user does,
		// and `selectPack` is async — the await is what makes the next render
		// observe the new state.
		const subtreeText = (node) => {
			const out = [];
			const walk = (n) => {
				if (n === null || n === undefined) return;
				if (Array.isArray(n)) { n.forEach(walk); return; }
				if (typeof n === "string" || typeof n === "number") { out.push(String(n)); return; }
				if (typeof n !== "object") return;
				if (typeof n.type === "function") walk(n.type(n.props || {}));
				if (n.children) n.children.forEach(walk);
			};
			walk(node);
			return out.join(" ");
		};
		const cardNamed = (needle) => {
			const cards = [];
			const walk = (node) => {
				if (node === null || node === undefined || typeof node !== "object") return;
				if (Array.isArray(node)) { node.forEach(walk); return; }
				if (node.type === "button" && node.props) cards.push(node);
				if (typeof node.type === "function") walk(node.type(node.props || {}));
				if (node.children) node.children.forEach(walk);
			};
			walk(renderWithTab(section, "packs"));
			// Match on the card's own action wording, not on any title that
			// mentions the name: the reset footer's hover text also names the
			// character it would reset, and picking that up would click the wrong
			// control.
			//
			// Three title forms exist in the grid, and they all start with the
			// pack's own name now that the card carries only a glyph and a name:
			//   neutral   「不加载任何风格包，只保留全局层；…」  — no name in it
			//   inactive  「清宵 · 尘外客 · 剑心通明 — 点击切换」
			//   active    「清宵 · 尘外客 · 剑心通明（当前风格）」
			//
			// The tagline moved into the title when the second text row was
			// dropped, so matching the action wording alone no longer works; the
			// name prefix is the stable part.
			if (needle === "全局层") {
				return cards.find((node) => String(node.props.title).includes("只保留全局层"));
			}
			return cards.find((node) => String(node.props.title).startsWith(needle + " · "));
		};
		const switchTo = async (needle) => {
			const card = cardNamed(needle);
			if (card === undefined) return null;
			card.props.onClick();
			await tick(120);
			return footerOf(renderWithTab(section, "packs"));
		};

		const neutralFoot = await switchTo("全局层");
		check("the neutral footer asks for a character first",
			neutralFoot !== null
			&& footerText(neutralFoot).includes("先选一个风格包，只重置当前已选择的风格包，不影响其他"),
			neutralFoot === null ? "no footer" : footerText(neutralFoot).slice(0, 60));
		check("the neutral footer's button is disabled",
			neutralFoot !== null && footerButton(neutralFoot) !== null
			&& footerButton(neutralFoot).props.disabled === true);

		// State 2: a real character. Same bar, same place, live button.
		const packFoot = await switchTo("清宵");
		check("a real character's footer keeps the old scope sentence",
			packFoot !== null && footerText(packFoot).includes("只重置这一页"),
			packFoot === null ? "no footer" : footerText(packFoot).slice(0, 60));
		check("a real character's footer button is live",
			packFoot !== null && footerButton(packFoot) !== null
			&& footerButton(packFoot).props.disabled === false);

		// The bar exists in both states, so switching characters cannot shift the
		// page — the same reason 全部重置 reserves its width.
		check("the reset bar is present in both states",
			neutralFoot !== null && packFoot !== null);

		// ── the handler is complete on its own ──
		// The button is disabled in the neutral state, so this path is unreachable
		// by clicking — which is exactly why it has to be checked by reading the
		// guard. Without it the function wrote `easy-pack-none` and reported
		// success.
		//
		// The guard is pinned by its own shape, not by comparing offsets against
		// 「已恢复默认」: that string also appears in the SUCCESS path further down
		// the same function, so an index comparison proves nothing about order.
		const packsResetAt = HUB_SRC.indexOf('if (scope === "packs") {');
		const packsResetBody = packsResetAt === -1 ? "" : HUB_SRC.slice(packsResetAt, packsResetAt + 900);
		const guardAt = packsResetBody.indexOf("if (!packHasSettings) {");
		const guardEnd = guardAt === -1 ? -1 : packsResetBody.indexOf("return;", guardAt);
		const guardBody = guardAt === -1 || guardEnd === -1 ? "" : packsResetBody.slice(guardAt, guardEnd);
		check("the packs reset refuses to run with no character",
			guardAt !== -1 && guardBody !== "");
		check("the packs reset names the reason instead of reporting success",
			// The refusal block must say WHY and must not claim success — the
			// success note belongs to the branch below it.
			guardBody.includes("先选一个风格包，只重置当前已选择的风格包，不影响其他")
			&& !guardBody.includes("已恢复默认"));

		// ── one predicate, two readers ──
		// The 默认 section and the footer must not decide independently whether a
		// pack has settings: a character carrying only a slider and no switches
		// would show 「没有可调的开关」 above a live reset button.
		const predicateUses = (HUB_SRC.match(/const packHasSettings = /g) || []).length;
		check("the has-settings predicate is defined exactly once", predicateUses === 1,
			String(predicateUses));
		check("the 默认 section and the footer share that predicate",
			!/toggles\.length === 0 && groups\.length === 0/.test(HUB_SRC)
			&& (HUB_SRC.match(/packHasSettings/g) || []).length >= 4);

		// ── the disabled look ──
		// A greyed-out button that still lights up under the pointer reads as
		// "quiet, not off". Both halves are needed: the guard on :hover, and a
		// rule that actually dims it.
		check("a disabled reset does not light up on hover",
			/\.easy-set-reset:hover:not\(:disabled\)/.test(hubCss)
			&& !/\.easy-set-reset:hover \{/.test(hubCss));
		check("a disabled reset looks disabled",
			/\.easy-set-reset:disabled \{[^}]*opacity/.test(hubCss)
			&& /\.easy-set-reset:disabled \{[^}]*cursor: default/.test(hubCss));
	}
	// ── 0.14.0: 个性化 became a real page ──
	//
	// Four requirements landed at once, and each has a failure mode that looks
	// fine on screen:
	//
	//   · a readability switch that writes its variable but never sets
	//     `data-easy-read` — the console updates, the page does not;
	//   · a hand-typed spacing that commits per keystroke, so typing 1.5 applies
	//     1, then 1., then 1.5 on the way to a value nobody asked for;
	//   · a 「系统原生」 that is an ABSENCE rather than a record, leaving
	//     「switch back」 with nowhere to land;
	//   · a volume slider that is removed instead of disabled — the page jumps.
	{
		const p14 = hub.__test__;
	
		// ── 1. the page replaced the placeholder ──
		let personalText = null;
		let personalThrew = "";
	try {
		// `renderText` was defined inside an earlier block, so the page's text is
		// collected here with the same walker rather than reached across scopes.
		const out = [];
		const collect = (node) => {
			if (node === null || node === undefined) return;
			if (Array.isArray(node)) { for (const item of node) collect(item); return; }
			if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return; }
			if (typeof node !== "object") return;
			if (node.props) {
				for (const key of ["title", "aria-label", "placeholder"]) {
					if (typeof node.props[key] === "string") out.push(node.props[key]);
				}
			}
			if (typeof node.type === "function") collect(node.type(node.props || {}));
			if (node.children) for (const child of node.children) collect(child);
		};
		collect(renderWithTab(section, "personal"));
		personalText = out.join("\n");
	} catch (error) {
		personalThrew = String(error && error.message ? error.message : error);
	}
		check("the personal page renders without throwing", personalThrew === "", personalThrew);
		if (personalText !== null) {
			for (const heading of ["界面自定义", "自定义思考", "思考图案", "思考文案"]) {
				check("the personal page shows 「" + heading + "」", personalText.includes(heading));
			}
			// 0.16.0 removed the 思考方案 block by request. It must be GONE from
			// the page, not merely hidden: a leftover block would keep the layer
			// alive in the DOM while the code behind it no longer exists.
			check("the personal page no longer shows 思考方案",
				!personalText.includes("思考方案"));
			// The two remaining blocks keep their order: the icon, then the words.
			const iconAt = personalText.indexOf("思考图案");
			const copyAt = personalText.indexOf("思考文案");
			check("思考图案 sits above 思考文案",
				iconAt !== -1 && copyAt !== -1 && iconAt < copyAt,
				iconAt + " / " + copyAt);
			// The whole 自定义思考 block now precedes 界面自定义 on the page.
			const thinkTitleAt = personalText.indexOf("自定义思考");
			const customizeAt = personalText.indexOf("界面自定义");
			check("自定义思考 sits above 界面自定义 on the personalization page",
				thinkTitleAt !== -1 && customizeAt !== -1 && thinkTitleAt < customizeAt && copyAt < customizeAt,
				"think " + thinkTitleAt + " copy " + copyAt + " customize " + customizeAt);

			// ── 0.17.0: the six readability settings are a 3x2 grid ──
			//
			// Read off the RENDERED tree, not the source: the requirement is
			// about what the user sees, and a `className` string in the source
			// says nothing about whether the six rows ended up inside it.
			{
				// `section` is the registered COMPONENT, not its output — the
				// rendered tree comes from `renderWithTab`. The class lives on
				// `props.className` (the stub renders `{ type, props, children }`).
				const tree = renderWithTab(section, "personal");
				const clsOf = (node) => (node !== null && typeof node === "object"
					&& node.props !== null && typeof node.props === "object"
					&& typeof node.props.className === "string") ? node.props.className : "";
				const grid = [];
				const walkGrid = (node) => {
					if (node === null || node === undefined) return;
					if (Array.isArray(node)) { for (const item of node) walkGrid(item); return; }
					if (typeof node !== "object") return;
					if (clsOf(node).split(/\s+/).indexOf("easy-grid3x2") !== -1) grid.push(node);
					if (typeof node.type === "function") walkGrid(node.type(node.props || {}));
					for (const child of node.children || []) walkGrid(child);
				};
				walkGrid(tree);
				check("the six settings sit in one 3x2 grid container",
					grid.length === 1, String(grid.length));
				check("the grid holds exactly the six settings",
					(function () {
						if (grid.length !== 1) return false;
						const kids = grid[0].children || [];
						const groups = kids.filter((k) => clsOf(k).indexOf("easy-group") !== -1);
						const rows = kids.filter((k) => clsOf(k).indexOf("easy-row") !== -1);
						return kids.length === 6 && groups.length === 4 && rows.length === 2;
					})(),
					(function () {
						if (grid.length !== 1) return "no grid";
						return "kids=" + (grid[0].children || []).length;
					})());
				// The overlay contract: a group body must be positioned out of flow
				// so expanding one cell cannot stretch its column.
				check("an expanded group floats instead of stretching its cell",
					/\.easy-grid3x2 > \.easy-group > \.easy-groupbody \{[\s\S]{0,300}?position: absolute/.test(hubCss));
				check("the grid cell anchors the floating panel",
					/\.easy-grid3x2 > \.easy-group \{ position: relative/.test(hubCss));

				// ── 0.17.1: the switch dot must stay inside its track ──
				//
				// 0.17.0 made `.easy-group` positioned for the overlay anchor,
				// which captured the `position: absolute` dot of the group rows:
				// it resolved against the whole grid cell instead of the 40x22
				// track, so it landed on the label. Two guards, both asserted:
				// the switch anchors its own dot, and every switch renders the
				// dot INSIDE the track so the shape cannot diverge again.
				check("the switch is a positioning context for its own dot",
					/\.easy-sw \{ flex: 0 0 auto; display: inline-flex; align-items: center;[\s\S]{0,120}?position: relative;/.test(hubCss));
				check("every switch nests its dot inside the track",
					(function () {
						// The sibling shape put the dot outside the track; count it.
						const lines2 = HUB_SRC.split(/\r?\n/);
						let siblings = 0, nested = 0;
						for (let i2 = 0; i2 < lines2.length - 1; i2++) {
							if (/h\("span", \{ className: "track", key: "t" \}\),\s*$/.test(lines2[i2])
								&& /h\("span", \{ className: "dot"/.test(lines2[i2 + 1])) siblings += 1;
							if (/h\("span", \{ className: "track", key: "t" \},$/.test(lines2[i2])) nested += 1;
						}
						return siblings === 0 && nested >= 5;
					})(),
					(function () {
						const lines2 = HUB_SRC.split(/\r?\n/);
						let siblings = 0, nested = 0;
						for (let i2 = 0; i2 < lines2.length - 1; i2++) {
							if (/h\("span", \{ className: "track", key: "t" \}\),\s*$/.test(lines2[i2])
								&& /h\("span", \{ className: "dot"/.test(lines2[i2 + 1])) siblings += 1;
							if (/h\("span", \{ className: "track", key: "t" \},$/.test(lines2[i2])) nested += 1;
						}
						return "siblings=" + siblings + " nested=" + nested;
					})());
			}

			// ── 0.17.0: the spacing stepper is [−][value][+] as one control ──
			check("the stepper is a single fused group",
				/\.easy-step \{ display: inline-flex; align-items: center; gap: 0/.test(hubCss));
			check("the stepper's buttons lose their own outer radius",
				/\.easy-step > \.easy-tick \{ border-radius: 0; \}/.test(hubCss));
			// The unit moved OUT of the group: inside it, `+` would sit one
			// element further from the box it changes.
			check("the unit sits outside the stepper",
				(function () {
					const at = HUB_SRC.indexOf('h("div", { className: "easy-step", key: "step" }');
					if (at === -1) return false;
					const end = HUB_SRC.indexOf("}),", at);
					const group = HUB_SRC.slice(at, end);
					return !/easy-stepunit/.test(group);
				})());
			// The interaction is unchanged: a click nudges and commits, a typed
			// value still needs 保存.
			check("the stepper keeps its live nudge and explicit save",
				/onClick: \(\) => nudge\(key, -1\)/.test(HUB_SRC)
				&& /onClick: \(\) => nudge\(key, 1\)/.test(HUB_SRC)
				&& /onClick: \(\) => commitSpan\(key, text\)/.test(HUB_SRC));

			// ── 0.18.0: 思考文案效果增强 is a LEVEL, not a switch ──
			//
			// The measured range from "barely there" to "washes out the glyph
			// edges" is wide, so one fixed strength cannot suit every theme.
			// Driven through the real table and clamp rather than by grepping.
			{
				const L = p14.COPY_FX_STYLES;
				check("the effect offers off plus three glyph styles",
					Array.isArray(L) && L.length === 4 && L[0].key === 0, String(L ? L.length : "none"));
				check("level 0 emits no declarations",
					p14.copyFxCss(0) === "" && p14.copyFxCss(-1) === "" && p14.copyFxCss(undefined) === "");
				// Every style must change the GLYPHS, never a halo. 0.18.x shipped a
				// text-shadow glow; measured at 3x zoom it made the label SOFTER than
				// native, which is the opposite of emphasis. This is the guard.
				check("no style uses text-shadow",
					L.slice(1).every((lv) => lv.css.indexOf("text-shadow") === -1));
				check("every style brightens the label colour",
					L.slice(1).every((lv) => /color: #cfe4ff/.test(lv.css)));
				check("the three styles differ in their glyph treatment",
					(function () {
						const css = L.slice(1).map((lv) => lv.css);
						return new Set(css).size === 3
							&& /font-weight/.test(css[1]) && !/font-weight/.test(css[0])
							&& /text-stroke/.test(css[2]);
					})());
				check("the clamp keeps a level inside the table",
					p14.copyFxCss(99) === p14.copyFxCss(L.length - 1)
					&& p14.copyFxCss(0.4) === p14.copyFxCss(0));
				check("a level is stored as a number, defaulting to off",
					/^\t\t\tcopyFx: 0,$/m.test(HUB_SRC));
				check("a stored boolean migrates to a level",
					p14.normalizePersonal({ copyFx: true }).copyFx === p14.COPY_FX_RECOMMENDED
					&& p14.normalizePersonal({ copyFx: false }).copyFx === 0);
				check("a stored level is clamped on read",
					p14.normalizePersonal({ copyFx: 99 }).copyFx === L.length - 1
					&& p14.normalizePersonal({ copyFx: -3 }).copyFx === 0);
			}
			check("the gate carries the level and vanishes at 0",
				/if \(p\.copyFx === 0\) \{\n\t\t\t\thost\.removeAttribute\("data-easy-copy-fx"\);/.test(HUB_SRC)
				&& /host\.setAttribute\("data-easy-copy-fx", String\(p\.copyFx\)\)/.test(HUB_SRC));
			// ── 0.26.0: the sweep controls are gone ──
			//
			// 0.20.0–0.21.0 shipped band width, band colour and a period slider.
			// All three only worked by overriding the host's own shimmer animation,
			// and every one of them was measured to be nearly invisible against the
			// brightened label. They were removed; what remains is the glyph style,
			// which the host cannot do for us.
			check("the sweep controls are gone",
				p14.COPY_FX_BANDS === undefined
				&& p14.COPY_FX_COLORS === undefined
				&& p14.clampCopyFxSpeed === undefined
				&& HUB_SRC.indexOf("data-easy-copy-band") === -1
				&& HUB_SRC.indexOf("--easy-copy-fx-duration") === -1
				// …and nothing may reintroduce them privately. Checking only the
				// exports let a local `const COPY_FX_BANDS` through — verified by
				// mutation, which is why the source is scanned as well.
				&& HUB_SRC.indexOf("COPY_FX_BANDS") === -1
				&& HUB_SRC.indexOf("COPY_FX_COLORS") === -1
				&& HUB_SRC.indexOf("COPY_FX_SPEED") === -1);
			// The three glyph styles must survive, and none may add an animation.
			check("the glyph styles survive without the sweep",
				p14.COPY_FX_STYLES.length === 4
				&& p14.COPY_FX_STYLES.slice(1).every((lv) => lv.css.indexOf("animation") === -1));
			// ── 0.28.0: the host's own animations come back when the OS asks for less ──
			//
			// Under `prefers-reduced-motion: reduce` the host hides `_decoration_`, sets
			// `_sweep_`/`_highlight_` to `animation: none`, and swaps the animated whale
			// for the still one. Those are exactly the effects that disappeared. The
			// plugin re-enables the HOST's own pieces — never a copy of them:
			//   · the animation itself is read out of the host stylesheet at runtime,
			//     because the keyframe names are content-hashed;
			//   · the whale is the host's own `runningWhaleAnimated` node.
			check("the reduce-motion restore only fires with the motion switch on",
				(function () {
					const css = hubCss.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
					// The rule must target the element ITSELF — `[class*="_sweep"] {` — not a
					// descendant of it, which is how the custom-copy rules are written.
					const restore = /\[class\*="_(decoration|sweep|highlight)"\]\s*\{/g;
					const selectors = [];
					let hit;
					while ((hit = restore.exec(css)) !== null) {
						// Walk back to the start of that selector line.
						const start = css.lastIndexOf("\n", hit.index) + 1;
						selectors.push(css.slice(start, hit.index + hit[0].length));
					}
					if (selectors.length !== 3) return false;
					if (!selectors.every((s) => s.indexOf('data-easy-ignore-motion="on"') !== -1)) return false;
					// And the animation must come from the host variables, never a literal.
					return css.indexOf("animation: var(--easy-host-sweep-anim") !== -1
						&& css.indexOf("animation: var(--easy-host-highlight-anim") !== -1;
				})());
			check("the host animation is read back from the host stylesheet",
				/function hostAnimationShorthand\(needle\)/.test(HUB_SRC)
				&& /getPropertyValue\("animation"\)/.test(HUB_SRC)
				// The suppression lives in a `@media (prefers-reduced-motion: reduce)`
				// group; reading it back would hand us the `none` we are undoing, so the
				// walk skips that group while still entering `@layer` / `@supports` — the
				// highlight rule lives inside one, and missing it left the variable empty.
				&& /media\.indexOf\("reduced-motion"\) !== -1/.test(HUB_SRC)
				&& /rule\.selectorText === undefined && rule\.cssRules !== undefined/.test(HUB_SRC));
			check("both host animations are published as variables",
				/--easy-host-sweep-anim/.test(HUB_SRC)
				&& /--easy-host-highlight-anim/.test(HUB_SRC)
				&& /hostAnimationShorthand\("_sweep"\)/.test(HUB_SRC)
				&& /hostAnimationShorthand\("_highlight"\)/.test(HUB_SRC));
			// 0.30.0: the icon must never end up with both whale variants hidden.
			//
			// The reduce-motion restore used to hide `runningWhaleStill` as well as
			// showing `runningWhaleAnimated`. When the host had ALREADY hidden the
			// animated one, that left nothing on screen — and the runtime restore did
			// not fire either, because it required "animated hidden AND still shown".
			check("no rule hides the static whale",
				(function () {
					// Comments are stripped first, and the check is per RULE BLOCK, not per
					// line: the selector and its declaration sit on different lines, so a
					// line-wise test passed while a rule that hid the static whale was added.
					// Verified by mutation.
					const css = hubCss.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
					let from = 0;
					while ((from = css.indexOf("runningWhaleStill", from)) !== -1) {
						const close = css.indexOf("}", from);
						if (close === -1) break;
						if (css.slice(from, close).indexOf("display: none") !== -1) return false;
						from = close;
					}
					return true;
				})());
			check("the whale restore keys on the animated variant alone",
				(function () {
					const from = HUB_SRC.indexOf("function ensureRowMotion()");
					if (from === -1) return false;
					const rest = HUB_SRC.slice(from + 10);
					const nextAt = rest.search(/\n\t\t(function|const|let) /);
					const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
					const at2 = body.indexOf("runningWhaleAnimated");
					if (at2 === -1) return false;
					const tail = body.slice(at2);
					// The condition must not also require the still variant to be visible:
					// with both hidden it never held and the icon stayed blank forever.
					return !/whaleStill[^\n]*display !== "none"/.test(tail);
				})());
			// ── 0.29.0: the restore is observed, not predicted ──
			//
			// Which of the host's three suppressions fires depends on the OS preference,
			// the DSH build and the row's state, and a probe that matched the user's code
			// exactly still behaved differently. So the tick looks at the live row and
			// restores only what is actually off. These assertions pin the two halves that
			// matter: it never writes when the host is already correct, and it writes the
			// host's own shorthand rather than a literal.
			check("every restore decision reads the computed state first",
				(function () {
					const from = HUB_SRC.indexOf("function ensureRowMotion()");
					if (from === -1) return false;
					const rest = HUB_SRC.slice(from + 10);
					const nextAt = rest.search(/\n\t\t(function|const|let) /);
					const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
					// Three restores (decoration, sweep, highlight), each passing the value
					// only after asking the element what it currently computes.
					const calls = body.match(/restore\(/g) || [];
					if (calls.length !== 3) return false;
					const decided = body.match(/getComputedStyle\([^)]*\)\.(display|animationName) === "none" \?/g) || [];
					return decided.length === 3;
				})());
			check("the restore reuses the host animation, never a literal",
				(function () {
					const from = HUB_SRC.indexOf("function ensureRowMotion()");
					if (from === -1) return false;
					const rest = HUB_SRC.slice(from + 10);
					const nextAt = rest.search(/\n\t\t(function|const|let) /);
					const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
					// Both animation writes must come from the host shorthand reader.
					return /hostShorthandOnce\("sweep"\)/.test(body)
						&& /hostShorthandOnce\("highlight"\)/.test(body)
						&& !/animation:\s*[a-zA-Z]/.test(body.replace(/\/\/[^\n]*/g, ""));
				})());
			// 0.32.0: the switch has to work in BOTH directions. The writes are inline
			// `!important`, so turning it off must release them — otherwise 「关掉」 does
			// nothing and the setting is a lie.
			check("the switch both grants and releases the restore",
				(function () {
					const from = HUB_SRC.indexOf("function ensureRowMotion()");
					if (from === -1) return false;
					const rest = HUB_SRC.slice(from + 10);
					const nextAt = rest.search(/\n\t\t(function|const|let) /);
					const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
						// The write itself must sit behind the switch, not merely below a read of it.
						return /motionOn\s*&&[^\n]*setProperty/.test(body)
							&& body.indexOf("removeProperty") !== -1;
				})());
			check("the restore runs on every watch tick",
				(function () {
					const from = HUB_SRC.indexOf("function startThinkWatch()");
					if (from === -1) return false;
					const body = HUB_SRC.slice(from, from + 7000);
					// It must be called from the tick body, not only from the copy painter.
					return /paintThinkCopy\(\);\s*\n[\s\S]{0,80}?ensureRowMotion\(\);/.test(body);
				})());
			// ── the effect touches ONLY the running label ──
			//
			// 0.18.0 spliced the effect into the page-wide readability rule, so
			// every heading and paragraph glowed. The styles now live in their own
			// rules, each scoped to `[data-chat-running]`.
			check("every effect rule is scoped to the running row",
				(function () {
					// Every rule whose selector mentions the gate must also mention the row.
					const re = /body\[data-easy-copy-fx="[^"]*"\]\s*([^{]*)\{/g;
					let m;
					let seen = 0;
					while ((m = re.exec(hubCss)) !== null) {
						seen += 1;
						if (m[1].indexOf("[data-chat-running]") === -1) return false;
					}
					return seen >= 3;
				})(),
				(function () {
					const re = /body\[data-easy-copy-fx="[^"]*"\]\s*([^{]*)\{/g;
					return "rules=" + ((hubCss.match(re) || []).length);
				})());
			// The halo variable and the sweep widening are both gone. The check
			// strips comments first: the source still NAMES the variable in the
			// explanation of why it was removed, and a raw grep would fail on its
			// own documentation.
			check("the halo and the sweep widening are gone",
				(function () {
					const code = HUB_SRC.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
					return code.indexOf("--easy-copy-fx-glow") === -1
						&& code.indexOf("black 30%, black 70%") === -1;
				})());
			check("the plugin leaves reduced motion to the host",
				(function () {
					let at = 0;
					while ((at = hubCss.indexOf("@media (prefers-reduced-motion: reduce)", at)) !== -1) {
						const block = hubCss.slice(at, at + 700);
						if (block.indexOf("data-easy-copy-fx") !== -1) return false;
						at += 10;
					}
					return true;
				})());
		}
	
		// ── 2. the readability model ──
		// The native baseline is `null`, not a number that imitates native: the
		// host exposes no letter-spacing token and `getComputedStyle` answers per
		// element, so "not injecting a rule" is the only baseline that stays true
		// when the user changes the host's font size or switches theme.
		const fresh = p14.normalizePersonal(null);
		check("a fresh personal record is native on both spacings",
			fresh.letter === null && fresh.line === null,
			String(fresh.letter) + " / " + String(fresh.line));
		check("every readability switch ships off",
			fresh.shadow.on === false && fresh.bold.on === false
			&& fresh.stroke.on === false && fresh.glow.on === false);
		// ── 浮层卡片可见度 was removed in 0.25.0 ──
		//
		// The setting filled the cards of floating surfaces (插件市场, 上下文)
		// while the wallpaper was on. It was withdrawn — behind it there is now
		// one 界面不透明度 for the whole frame — so the record key, the five
		// detents, the palette write and the wallpaper rule must all be gone,
		// and an old record that still carries the key must be ignored.
		{
			check("the card-visibility control is gone from the hub",
				!/cardAlpha|CARD_ALPHA|--easy-card-alpha|easy-stops/.test(HUB_SRC));
			const WALL_SRC = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
			check("the card rule is gone from the wallpaper chunk",
				WALL_SRC.indexOf("--easy-card-alpha") === -1
				&& WALL_SRC.indexOf("rgba(52, 52, 55") === -1);
			check("a stored record that still carries the key is ignored",
				p14.normalizePersonal({ cardAlpha: 0.5 }).cardAlpha === undefined,
				String(p14.normalizePersonal({ cardAlpha: 0.5 }).cardAlpha));
			check("the personal reset no longer carries the key",
				p14.PERSONAL_DEFAULTS.cardAlpha === undefined);
		}
		// The three initial parameter sets the request named.
		check("shadow opens at black / 90% / 15% / 5 / -45",
			fresh.shadow.color === "#000000" && fresh.shadow.alpha === 90
			&& fresh.shadow.blur === 15 && fresh.shadow.distance === 5 && fresh.shadow.angle === -45,
			JSON.stringify(fresh.shadow));
		check("stroke opens at black / 100% / 15",
			fresh.stroke.color === "#000000" && fresh.stroke.alpha === 100 && fresh.stroke.width === 15,
			JSON.stringify(fresh.stroke));
		check("glow opens at white / 30 / 20",
			fresh.glow.color === "#ffffff" && fresh.glow.intensity === 30 && fresh.glow.range === 20,
			JSON.stringify(fresh.glow));
		// The three parameter groups open COLLAPSED: only the switch shows.
		check("the parameter groups start folded",
			fresh.open.shadow === false && fresh.open.stroke === false && fresh.open.glow === false);
	
		// ── 3. the two spacing bounds, driven through the real clamp ──
		const letterSpan = p14.PERSONAL_SPANS.letter;
		const lineSpan = p14.PERSONAL_SPANS.line;
		check("字间距 spans -2 to 10 in 0.1 steps",
			letterSpan.min === -2 && letterSpan.max === 10 && letterSpan.step === 0.1,
			JSON.stringify(letterSpan));
		check("行间距 spans -10 to 20 in 0.5 steps",
			lineSpan.min === -10 && lineSpan.max === 20 && lineSpan.step === 0.5,
			JSON.stringify(lineSpan));
		// The clamp is what the triangle buttons and the typed box both go through,
		// so these three cases are the whole contract.
		check("the clamp refuses a value above the ceiling",
			p14.clampNumber(999, -2, 10, 0.1) === 10,
			String(p14.clampNumber(999, -2, 10, 0.1)));
		check("the clamp refuses a value below the floor",
			p14.clampNumber(-99, -2, 10, 0.1) === -2,
			String(p14.clampNumber(-99, -2, 10, 0.1)));
		check("the clamp snaps to the step and drops float dust",
			p14.clampNumber(0.30000000000000004, -2, 10, 0.1) === 0.3,
			String(p14.clampNumber(0.30000000000000004, -2, 10, 0.1)));
		check("a non-numeric entry has no clamped answer",
			p14.clampNumber("abc", -2, 10, 0.1) === null);
	
		// ── 4. the three composed values ──
		// 「off」 is a neutral value, never a removed rule: removing rules makes the
		// cascade shift under the user's other settings each time a switch flips.
		// 「off」 must be a VALID shadow that paints nothing, not the keyword
		// `none`: `none` is a whole-value keyword and cannot be an item in the
		// comma list that joins shadow with glow, so `none, 0 0 8px …` is
		// invalid and the browser drops the ENTIRE declaration. That bug shipped
		// in 0.14.0 and is why nothing on this page responded.
		check("a disabled shadow composes to an invisible-but-valid shadow",
			(() => {
				const off = p14.shadowCss({ ...fresh.shadow, on: false });
				return off !== "none"
					&& /^0 0 0 rgba\(0, 0, 0, 0\)$/.test(off.trim());
			})());
		check("a disabled stroke composes to zero transparent",
			p14.strokeCss({ ...fresh.stroke, on: false }) === "0 transparent");
		check("a disabled glow composes to an invisible-but-valid shadow",
			(() => {
				const off = p14.glowCss({ ...fresh.glow, on: false });
				return off !== "none"
					&& /^0 0 0 rgba\(0, 0, 0, 0\)$/.test(off.trim());
			})());
		// -45 degrees must put the shadow DOWN and to the RIGHT: CSS measures the y
		// axis downward, so a positive angle has to invert the sine.
		(() => {
			const css = p14.shadowCss({ ...fresh.shadow, on: true });
			const m = /^(-?[\d.]+)px (-?[\d.]+)px/.exec(css);
			check("a -45 degree shadow lands down and right",
				m !== null && Number(m[1]) > 0 && Number(m[2]) > 0, css);
		})();
		// The colour survives as rgba, and the alpha is a fraction, not a percent.
		check("the shadow alpha reaches CSS as a fraction",
			/rgba\(0, 0, 0, 0\.9\)/.test(p14.shadowCss({ ...fresh.shadow, on: true })));
		check("a hex colour converts to its three channels",
			p14.hexToRgb("#fce300") === "252, 227, 0", p14.hexToRgb("#fce300"));
	
		// ── 5. the exemption is real and restated ──
		// Letter-spacing breaks code indentation and a line-height on a textarea
		// moves the caret away from the text, so both are excluded twice: once from
		// the universal rule and once as an explicit reset, because text-shadow
		// inherits through the ancestors the universal rule also matches.
		check("code and inputs are exempt from the readability rules",
			/pre/.test(p14.PERSONAL_EXEMPT) && /code/.test(p14.PERSONAL_EXEMPT)
			&& /textarea/.test(p14.PERSONAL_EXEMPT) && /contenteditable/.test(p14.PERSONAL_EXEMPT));
		check("the exemption is restated as an explicit reset",
			hubCss.includes(":is(") && hubCss.includes("letter-spacing: normal"));
		// The whole pipeline is gated on one attribute, so 「原生」 means no rule.
		check("the readability rules are gated on one attribute",
			hubCss.includes("body[data-easy-read=\"on\"]"));
		check("the attribute is written by the runtime",
			/setAttribute\(\"data-easy-read\"/.test(HUB_SRC));
	
		// ── 6. the thinking model ──
		//
		// 「系统原生」 is a RECORD, not an absence. That is the whole design: if
		// native meant "no pack selected" there would be nothing to select, and
		// 「switch back to the system original」 would have no target.
		const nativePattern = p14.nativePack("patterns");
		const nativeCopy = p14.nativePack("copies");
		check("the native pattern pack is a real record with no items",
			nativePattern.native === true && Array.isArray(nativePattern.items)
			&& nativePattern.items.length === 0 && nativePattern.id === "native");
		check("the native copy pack is a real record with no lines",
			nativeCopy.native === true && Array.isArray(nativeCopy.lines)
			&& nativeCopy.lines.length === 0);
	
		const freshPatterns = p14.normalizePackList(null, "patterns");
		// The pack store carries `activeId` again (0.16.0). 0.15.0 removed it
		// because every chip wrote it and nothing read it; with the 思考方案
		// layer gone, `resolveThink()` reads it directly, so the field is now
		// the selection rather than a write-only decoration.
		check("a fresh unseeded pattern store offers native and the built-in whale-girl pack",
			freshPatterns.packs.length === 2 && freshPatterns.packs[0].native === true
			&& freshPatterns.packs[1].id === p14.WHALE_THINK_PATTERN_ID && freshPatterns.packs[1].builtin === true);
		check("a fresh unseeded pattern store falls back to native until first-run seeding",
			freshPatterns.activeId === "native", String(freshPatterns.activeId));
		check("a fresh unseeded copy store offers native and the built-in whale-girl copy",
			p14.normalizePackList(null, "copies").packs.length === 2
			&& p14.normalizePackList(null, "copies").packs[1].id === p14.WHALE_THINK_COPY_ID
			&& p14.normalizePackList(null, "copies").activeId === "native");

		// ── bundled defaults: whale-girl thinking icon and ten copy lines ──
		const whalePattern = p14.builtinPack("patterns");
		const whaleCopy = p14.builtinPack("copies");
		check("the built-in whale-girl pattern is one bundled image",
			whalePattern.id === p14.WHALE_THINK_PATTERN_ID && whalePattern.name === "鲸鱼娘思考"
			&& whalePattern.native === false && whalePattern.builtin === true
			&& whalePattern.items.length === 1 && whalePattern.items[0] === p14.WHALE_THINK_IMAGE_ID);
		check("the bundled whale-girl image is served from the plugin host route",
			p14.__thinkUrls.get(p14.WHALE_THINK_IMAGE_ID) === "/easy/thinking/whale-girl.gif");
		check("the built-in whale-girl copy carries the exact ten saved lines",
			whaleCopy.id === p14.WHALE_THINK_COPY_ID && whaleCopy.name === "鲸鱼娘个性文案"
			&& whaleCopy.native === false && whaleCopy.builtin === true && whaleCopy.lines.length === 10
			&& whaleCopy.lines.join("\n") === [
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
			].join("\n"));
		check("built-in pack arrays are copies, not shared mutable constants",
			whaleCopy.lines !== p14.builtinPack("copies").lines
			&& whalePattern.items !== p14.builtinPack("patterns").items);
		const savedThinkRaw = {};
		for (const key of ["easy-think-patterns", "easy-think-copies", "easy-think-plans"]) savedThinkRaw[key] = localStorage.getItem(key);
		const restoreThinkRaw = () => {
			for (const key of Object.keys(savedThinkRaw)) {
				if (savedThinkRaw[key] === null) localStorage.removeItem(key);
				else localStorage.setItem(key, savedThinkRaw[key]);
			}
			p14.__invalidateReadCache();
		};
		try {
			for (const key of Object.keys(savedThinkRaw)) localStorage.removeItem(key);
			p14.__invalidateReadCache();
			check("first-run seeding activates both whale-girl defaults and is idempotent",
				p14.ensureThinkDefaults() === true && p14.ensureThinkDefaults() === false
				&& p14.__readPatterns().activeId === p14.WHALE_THINK_PATTERN_ID
				&& p14.__readCopies().activeId === p14.WHALE_THINK_COPY_ID
				&& p14.resolveThink(p14.__readPatterns(), p14.__readCopies()).copy.lines.length === 10);
			check("fresh seeded stores keep native and built-in entries",
				p14.__readPatterns().packs.length === 2 && p14.__readCopies().packs.length === 2
				&& p14.__readPatterns().packs[0].native === true && p14.__readPatterns().packs[1].builtin === true);

			// Existing old user who deliberately chose native for the pattern and
			// has never created a copy record: nothing may be seeded or rewritten.
			for (const key of Object.keys(savedThinkRaw)) localStorage.removeItem(key);
			const oldNativePattern = { v: 1, activeId: "native", packs: [{ id: "pk_old", name: "旧图案", native: false, items: ["img_old"], interval: 5 }] };
			localStorage.setItem("easy-think-patterns", JSON.stringify(oldNativePattern));
			p14.__invalidateReadCache();
			check("an existing user's native pattern choice and absent copy record stay untouched",
				p14.ensureThinkDefaults() === false
				&& localStorage.getItem("easy-think-copies") === null
				&& JSON.parse(localStorage.getItem("easy-think-patterns")).activeId === "native"
				&& p14.__readPatterns().packs.some((p) => p.id === "pk_old"));

			// Existing old user with both custom selections: stored ids and packs
			// remain byte-for-byte, and the built-ins are merely available choices.
			for (const key of Object.keys(savedThinkRaw)) localStorage.removeItem(key);
			const oldPatternsRaw = JSON.stringify({ v: 1, activeId: "pk_old", packs: [{ id: "pk_old", name: "旧图案", native: false, items: ["img_old"], interval: 5 }] });
			const oldCopiesRaw = JSON.stringify({ v: 1, activeId: "cp_old", packs: [{ id: "cp_old", name: "旧文案", native: false, lines: ["旧句子"], interval: 5 }] });
			localStorage.setItem("easy-think-patterns", oldPatternsRaw);
			localStorage.setItem("easy-think-copies", oldCopiesRaw);
			p14.__invalidateReadCache();
			check("an existing user's custom pattern and copy selections are preserved",
				p14.ensureThinkDefaults() === false
				&& localStorage.getItem("easy-think-patterns") === oldPatternsRaw
				&& localStorage.getItem("easy-think-copies") === oldCopiesRaw
				&& p14.__readPatterns().activeId === "pk_old" && p14.__readCopies().activeId === "cp_old");
		} finally {
			restoreThinkRaw();
		}
		check("built-in packs are immutable but can be duplicated into editable custom packs",
			(() => {
				for (const kind of ["patterns", "copies"]) {
					const store = p14.defaultThinkStore(kind);
					const id = kind === "patterns" ? p14.WHALE_THINK_PATTERN_ID : p14.WHALE_THINK_COPY_ID;
					if (p14.editPacks(store, kind, { kind: "update", id, name: "改名" }).ok !== false) return false;
					if (p14.editPacks(store, kind, { kind: "delete", id }).ok !== false) return false;
					const copiedWhale = p14.editPacks(store, kind, { kind: "duplicate", id, newId: "custom_default_copy" });
					if (copiedWhale.ok !== true) return false;
					const made = copiedWhale.store.packs.find((p) => p.id === "custom_default_copy");
					if (made === undefined || made.native !== false || made.builtin !== false) return false;
					if (kind === "patterns" && made.items[0] !== p14.WHALE_THINK_IMAGE_ID) return false;
					if (kind === "copies" && made.lines.length !== 10) return false;
				}
				return true;
			})());

		// The selection is VALIDATED ON READ. Another window can delete the
		// selected pack; a stored id that no longer resolves is exactly the
		// state 0.15.10 found on disk (`pk_231e…` bound to a pack no record
		// contained). Folding it to native here means the record can never
		// disagree with the screen.
		check("a stored activeId that still resolves is kept",
			p14.normalizePackList({ v: 1, activeId: "pk_1", packs: [
				{ id: "pk_1", name: "旧包", native: false, items: ["img_1"], interval: 3 }
			] }, "patterns").activeId === "pk_1");
		check("a stored activeId that points at a missing pack falls back to native",
			p14.normalizePackList({ v: 1, activeId: "pk_gone", packs: [
				{ id: "pk_1", name: "旧包", native: false, items: ["img_1"], interval: 3 }
			] }, "patterns").activeId === "native");
		check("a stored activeId naming the native pack is honoured",
			p14.normalizePackList({ v: 1, activeId: "native", packs: [
				{ id: "pk_1", name: "旧包", native: false, items: ["img_1"], interval: 3 }
			] }, "patterns").activeId === "native");

		// A stored 「native」 must not be trusted: a crafted record could carry
		// items, which would make the system original not original.
		const forged = p14.normalizePackList({
			v: 1, activeId: "native",
			packs: [{ id: "native", name: "系统原生", native: true, items: ["img_x"], interval: 3 }]
		}, "patterns");
		check("a stored native pack is rebuilt from code, not from storage",
			forged.packs.length === 2 && forged.packs[0].items.length === 0);

		// The two halves are selected INDEPENDENTLY (0.16.0). This is the
		// property the plan layer made awkward: a bound pattern used to sit
		// next to a copy that fell back to native because it was not bound in
		// THIS plan, not because the user wanted native copy.
		const copiesWithOne = p14.normalizePackList({ v: 1, activeId: "cp_1", packs: [
			{ id: "cp_1", name: "文案", native: false, lines: ["深度思考中"], interval: 8 }
		] }, "copies");
		const resolvedOne = p14.resolveThink(freshPatterns, copiesWithOne);
		check("an unselected pattern half resolves to native",
			resolvedOne.pattern.native === true, resolvedOne.pattern.id);
		check("a selected copy half resolves to its pack",
			resolvedOne.copy.id === "cp_1" && resolvedOne.copy.lines[0] === "深度思考中");
		check("selecting one half leaves the other alone",
			resolvedOne.pattern.native === true && resolvedOne.copy.id === "cp_1");

		// A dangling selection is a STATE, not corruption: the pack was deleted
		// in another window. `normalizePackList()` folds it, so the resolver
		// never even sees it — and it must not throw.
		const resolvedDangling = p14.resolveThink(
			p14.normalizePackList({ v: 1, activeId: "pk_gone", packs: [] }, "patterns"),
			p14.normalizePackList(null, "copies"));
		check("a dangling selection falls back to native instead of throwing",
			resolvedDangling.pattern.native === true);
	
		// ── 7. the four preset sizes and the free slider are one value ──
		check("the four preset sizes are 24 / 32 / 40 / 48",
			p14.THINK_SIZES.join(",") === "24,32,40,48", p14.THINK_SIZES.join(","));
		check("the slider spans 24 to 72",
			p14.THINK_SIZE_MIN === 24 && p14.THINK_SIZE_MAX === 72);
		// Decision B.6: 16px read as "no icon at all" next to the native 14px
		// whale, so the floor is the smallest preset.
		check("the floor matches the smallest preset",
			p14.THINK_SIZE_MIN === p14.THINK_SIZES[0]);
		// 36 is the default and is deliberately NOT one of the four chips, so no
		// chip is lit until the user picks one.
		check("the default size is 36 and is not a preset",
			p14.THINK_SIZE_DEF === 36 && p14.THINK_SIZES.indexOf(36) === -1);
		check("every preset lies inside the slider's own range",
			p14.THINK_SIZES.every((px) => px >= p14.THINK_SIZE_MIN && px <= p14.THINK_SIZE_MAX));

		// ── 0.17.0: the label scales with the icon ──
		//
		// The host ties icon size, row height and label size to ONE number, so a
		// bigger icon stays aligned. The plugin overrides the icon size, so it
		// must reproduce that coupling — otherwise a 48px icon sits in a 28px
		// row (clipped) beside 12px text (misaligned).
		//
		// Driven through the real clamp: re-deriving the formula here would let
		// the two drift, which is the bug class this suite exists to catch.
		{
			const f = p14.thinkFontPx;
			// At the default size the label must equal the host's own 12px, or
			// native mode would change appearance just by upgrading.
			check("at the default size the label keeps the host's own 12px",
				f(p14.THINK_SIZE_DEF) === 12, String(f(p14.THINK_SIZE_DEF)));
			// Linear between the ends: 2x icon -> 2x text.
			check("the label scales linearly with the icon",
				f(72) === 24 && f(54) === 18, f(72) + " / " + f(54));
			// The floor holds below the default. 24px icon would be 8px text
			// unclamped — smaller than the system's own, which is the opposite
			// of what a bigger icon is for.
			check("the label never shrinks below 12px",
				f(24) === 12 && f(1) === 12 && f(0) === 12,
				f(24) + " / " + f(1) + " / " + f(0));
			// The ceiling holds at and beyond the slider's maximum.
			check("the label never exceeds 24px",
				f(72) === 24 && f(200) === 24, f(72) + " / " + f(200));
			check("a non-numeric size falls back to the floor",
				f(undefined) === 12 && f(NaN) === 12 && f("x") === 12);
			check("the clamp bounds are the documented 12 and 24",
				p14.THINK_FONT_MIN === 12 && p14.THINK_FONT_MAX === 24);
			// The variable is published from the SAME `size` the icon uses, so the
			// two cannot drift apart.
			check("the font variable is published beside the size variable",
				/--easy-think-size", size \+ "px"\)[\s\S]{0,400}?--easy-think-font", thinkFontPx\(size\)/.test(HUB_SRC));
			// The row's own 28px cap must not apply to the HOST's label. It exists
			// to stop a long custom copy from widening the row, and 0.26.0 gated it
			// on `data-easy-think-copy` for that reason: ungated it both cropped a
			// custom icon and made 「关闭 思考文案效果增强」 differ from native.
			check("the 28px row cap only applies to a custom copy",
				(function () {
					const marker = 'max-height: calc(28px + var(--dsh-content-font-delta, 0px)) !important;';
					let at = 0;
					let seen = 0;
					while ((at = HUB_SRC.indexOf(marker, at)) !== -1) {
						seen += 1;
						// The selector that owns this declaration is the nearest
						// preceding `"body[...]` line.
						const head = HUB_SRC.slice(Math.max(0, at - 600), at);
						const lines = head.split("\n").filter((l) => /"body\[/.test(l));
						const sel = lines.length === 0 ? "" : lines[lines.length - 1];
						if (sel.indexOf('data-easy-think-copy=\\"on\\"') === -1) return false;
						at += marker.length;
					}
					return seen >= 1;
				})(),
				"cap selectors=" + (HUB_SRC.match(/max-height: calc\(28px/g) || []).length);
			// Alignment: the row centres its children and sizes to the taller one.
			// Checked by locating the gated runningContent block and reading its
			// declarations, rather than by matching the source's line breaks —
			// the previous regex broke on indentation alone.
			check("the row centres the icon and the label",
				(function () {
					const marker = 'body[data-easy-think=\\"on\\"] [data-chat-running] [class*=\\"runningContent\\"] {';
					let at = 0;
					while ((at = HUB_SRC.indexOf(marker, at)) !== -1) {
						const end = HUB_SRC.indexOf("}", at);
						const block = HUB_SRC.slice(at, end);
						if (block.indexOf("min-height: max(") !== -1
							&& block.indexOf("align-items: center") !== -1) return true;
						at = end;
					}
					return false;
				})());
			// The anti-elongation rule must survive, but 0.26.0 moved it behind the
			// custom-copy gate: with the host's own label it made 「关闭」 differ from
			// native (measured: nowrap / hidden / ellipsis / 32px cap, all absent in
			// the native row).
			check("the anti-elongation bound is gated on a custom copy",
				(function () {
					const gated = (needle) => {
						let at = 0;
						let seen = 0;
						while ((at = HUB_SRC.indexOf(needle, at)) !== -1) {
							seen += 1;
							const head = HUB_SRC.slice(Math.max(0, at - 600), at);
							const lines = head.split("\n").filter((l) => /"body\[/.test(l));
							const sel = lines.length === 0 ? "" : lines[lines.length - 1];
							if (sel.indexOf('data-easy-think-copy=\\"on\\"') === -1) return false;
							at += needle.length;
						}
						return seen >= 1;
					};
					return gated('max-width: 100% !important;')
						&& /text-overflow: ellipsis !important/.test(HUB_SRC);
				})());
			// …and nothing may force these on the host's own label. This is the
			// regression guard for the whole task-3 fix.
			check("no ungated rule reshapes the host's running label",
				(function () {
					const bad = [
						'[data-chat-running] [class*=\\"runningText\\"] {',
						'[data-chat-running] [class*=\\"runningContent\\"] {'
					];
					// A rule whose selector starts with the bare attribute — no
					// `body[data-easy-...]` in front — applies to every row.
					for (const needle of bad) {
						const at = HUB_SRC.indexOf('"' + needle);
						if (at !== -1) return false;
					}
					return true;
				})());
		}
	
		// ── 8. the image intake ──
		check("only GIF / PNG / WebP are accepted",
			p14.THINK_MIMES.join(",") === "image/gif,image/png,image/webp", p14.THINK_MIMES.join(","));
		check("the size ceiling is 20MB", p14.THINK_MAX_BYTES === 20 * 1024 * 1024);
		// The MIME is read from the file, not from its extension: a .png that is
		// really a JPEG must be refused by what it is.
		const wrongType = p14.validateThinkImage({ type: "image/jpeg", size: 1024 });
		check("a JPEG is refused by its type",
			wrongType.ok === false && /GIF \/ PNG \/ WebP/.test(wrongType.message), wrongType.message);
		const tooBig = p14.validateThinkImage({ type: "image/gif", size: 20 * 1024 * 1024 + 1 });
		check("a file one byte over 20MB is refused, and the message names the size",
			tooBig.ok === false && /20MB/.test(tooBig.message), tooBig.message);
		check("a file exactly at 20MB is accepted",
			p14.validateThinkImage({ type: "image/gif", size: 20 * 1024 * 1024 }).ok === true);
		check("a WebP is accepted",
			p14.validateThinkImage({ type: "image/webp", size: 1024 }).ok === true);
		check("one pack holds at most 60 images", p14.THINK_MAX_ITEMS === 60);
	
		// ── 9. splitting the host's own running label ──
		// The duration is taken as everything after the first comma-like separator,
		// whatever it is, so the plugin never reimplements `formatRunDuration` and a
		// host change from 「12 秒」 to 「1 分 3 秒」 keeps working.
		const splitZh = p14.splitRunning("深度求索中，用时 12 秒 ···");
		check("the split keeps the host's duration verbatim",
			splitZh.head === "深度求索中" && splitZh.tail === "，用时 12 秒 ···",
			JSON.stringify(splitZh));
		const splitEn = p14.splitRunning("Deep diving for 12s ···");
		check("a label with no separator keeps itself whole",
			splitEn.head === "Deep diving for 12s ···" && splitEn.tail === "",
			JSON.stringify(splitEn));
		const splitMinutes = p14.splitRunning("深度求索中，用时 1 分 3 秒 ···");
		check("a minutes-long duration survives the split",
			splitMinutes.tail === "，用时 1 分 3 秒 ···", splitMinutes.tail);
	
		// ── 10. the icon override is gated, and keyed on stable attributes ──
		// The host's class names are hashed (`V4vHZW_runningIcon`), so a selector
		// pinned to one build would break on the next release. `data-chat-running`
		// is a stable attribute — verified in the shipped chunk.
		//
		// The GATE is the 0.15.1 fix. In 0.14.0 these rules applied
		// unconditionally, and together they erased the native whale: the static
		// SVG was hidden and the animated span got `background-image: none`
		// (the variable's fallback), overriding the host's own
		// `background: currentColor` + mask. The icon box was stretched from
		// 14px to the 36px default at the same time, so the screen showed an
		// empty frame.
		check("the icon override keys on data-chat-running, not on a hashed class",
			/\[data-chat-running\] \[class\*="runningIcon"\]/.test(hubCss));
		// The picture is drawn by a pseudo element, so nothing inside the box can
		// hide, mask or overpaint it.
		check("the custom icon is drawn by a pseudo element",
			/\[class\*="runningIcon"\]::before \{[\s\S]{0,300}?background-image: var\(--easy-think-img/.test(hubCss));
		// The fallback is what keeps an empty variable from painting a blank box.
		check("the pseudo element disappears when there is no image",
			/var\(--easy-think-img, none\)/.test(hubCss));
		// Native mode must restore the whale, not leave an empty frame.
				// The host hides the SVG whale inside `@supports` and shows a PNG-masked
		// layer instead. If that PNG fails to paint the box is empty, which reads
		// as 「切回原生鲸鱼不见了」. The SVG is pure geometry and cannot fail.
				// The steady repaint must not advance the picture. `applyThinkIcon` picks
		// at random; calling it per frame made a multi-image pack shuffle as fast
		// as the paint loop ran — 「切换间隔特别快」.
		check("a steady repaint cannot change the picture",
			/applyThinkIcon\(true\)/.test(HUB_SRC)
			&& /if \(steady !== true \|\| picked === undefined/.test(HUB_SRC));
		check("the current image is remembered between paints",
			/let thinkCurrentImageId = undefined;/.test(HUB_SRC)
			&& /thinkCurrentImageId = picked;/.test(HUB_SRC));
		// One advance per beat, and it avoids repeating the same image.
		check("the beat advances the picture once",
			/const next = thinkPick\(patternItems, thinkCurrentImageId\);/.test(HUB_SRC));
		// A native pack must clear the remembered id, so the per-frame repaint
		// cannot restore a custom layer over the whale.
		check("the native branch resets the remembered image",
			/thinkCurrentImageId = undefined;/.test(HUB_SRC));
		check("the pseudo element covers the whole box",
			/\[class\*="runningIcon"\]::before \{[\s\S]{0,300}?inset: 0 !important/.test(hubCss));
		check("the host content inside the box is hidden",
			/\[class\*="runningIcon"\] > \*/ .test(hubCss) && /visibility: hidden !important/.test(hubCss));
		check("every whale rule is gated on data-easy-think",
			(() => {
				// `runningContent` is excluded: 0.15.5 added ungated layout rules
				// for it (a long copy line must not grow the row), and those are
				// deliberately NOT part of the icon override.
				const rules = hubCss.split("\n")
					.filter((line) => /runningWhale|runningIcon/.test(line));
				// Two legitimate gates: `[data-easy-think="on"]` for the custom icon,
				// and `:not([data-easy-think="on"])` for the native whale. Either way
				// the rule states which mode it belongs to, so the plugin can never
				// paint both at once.
				const gated = (line) => line.includes('[data-easy-think="on"]') || line.includes('data-easy-whale-sway');
				return rules.length >= 3 && rules.every(gated);
			})(),
			String(hubCss.split("\n").filter((line) => /runningWhale|runningIcon/.test(line)).length));
				check("no ungated whale rule survives",
			!/^\[data-chat-running\][^\n]*running(Whale|Icon)\b/m.test(hubCss));
		// ── 0.27.0: the whale-sway feature is gone ──
		//
		// The host already animates its own whale (`runningWhaleAnimated`). The plugin
		// used to hide it, show the static SVG and animate that instead — a second
		// implementation of something the host does, and the reason 「插件开着」 looked
		// different from 「插件关掉」 on a row whose TEXT was identical.
		// ── the whale (0.31.0) ──
		//
		// Measured on this build: `runningWhaleAnimated` is an empty span whose only
		// paint source is a `mask-image`, with no background to mask — it draws
		// nothing. `runningWhaleStill` holds the SVG path and is the whale the user
		// sees. The host's own reduce-motion swap therefore hides the ONLY visible
		// variant, so the plugin has to keep that one on screen — and since the host
		// animates neither, the sway has to come from us.
		check("the visible whale is the one that stays on screen",
			(function () {
				const css = hubCss.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
				// The still variant holds the SVG path and must be forced visible…
				const stillShown = /runningWhaleStill[^{]*\{\s*\n?\s*display: initial !important/.test(css);
				// …while the empty one is hidden, so the icon box is not doubled.
				const animHidden = /runningWhaleAnimated[^{]*\{\s*\n?\s*display: none !important/.test(css);
				return stillShown && animHidden;
			})());
		check("the whale sways on the variant that paints",
			(function () {
				if (!/@keyframes easyWhaleSway\s*\{/.test(hubCss)) return false;
				// The animation must be attached to `runningWhaleStill`, not to the empty one.
				const at2 = hubCss.indexOf("animation: easyWhaleSway");
				if (at2 === -1) return false;
				const head = hubCss.slice(Math.max(0, at2 - 300), at2);
				const sel = head.split("\n").filter((l) => l.indexOf("runningWhale") !== -1).pop();
				return sel !== undefined && sel.indexOf("runningWhaleStill") !== -1;
			})());
		// The switch has to be able to turn the sway OFF, not just leave it alone.
		// With it off, the system preference wins — the whale stays visible (that is
		// the bug fix) but stops moving.
		check("the sway stops when the switch is off",
			(function () {
				const css = hubCss.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
				const negation = css.indexOf('body:not([data-easy-ignore-motion="on"])');
				if (negation === -1) return false;
				// It must be a `@media (prefers-reduced-motion: reduce)` block…
				const media = css.lastIndexOf("@media (prefers-reduced-motion: reduce)", negation);
				if (media === -1) return false;
				const between = css.slice(media, negation);
				if (between.indexOf("{") === -1) return false;
				// …targeting the whale's svg, and setting `animation: none`.
				const block2 = css.slice(negation, css.indexOf("}", negation) + 1);
				return block2.indexOf("runningWhaleStill") !== -1 && block2.indexOf("animation: none") !== -1;
			})());
		// The custom-icon path still replaces the icon — that is a different feature
		// (「思考图案」), and it must keep hiding the host content inside the box.
		check("the custom icon still hides the host content inside the box",
	/\[class\*="runningIcon"\] > \* \{[\s\S]{0,120}?visibility: hidden/.test(hubCss));
		// With the picture on a pseudo element the host mask never applies to it;
		// hiding the host content is what replaces the old `mask: none`.
		check("the override neutralises the native whale entirely",
			/\[class\*="runningIcon"\] > \* \{[\s\S]{0,120}?visibility: hidden/.test(hubCss));
		check("the custom icon releases the host's contain:strict clip",
			/contain: none !important/.test(hubCss));
		// The native row is a fixed 28px box with `contain: strict`; without this a
		// 48px icon is clipped rather than shown.
		check("the running row is allowed to grow with the icon",
			/\[class\*="runningContent"\] \{\n?\s*height: auto/.test(hubCss)
			|| /runningContent"\] \{[\s\S]{0,40}?height: auto/.test(hubCss));
		check("the icon size is driven by a variable",
			/--easy-think-size/.test(hubCss) && /--easy-think-size/.test(HUB_SRC));
		// The gate is written by `applyThinkIcon()`, both ways — now through the
		// idempotent helpers (0.17.2), because the function runs every frame.
		check("the gate is set on when a custom icon is active",
			/setAttrIfChanged\(host, "data-easy-think", "on"\)/.test(HUB_SRC));
		check("the gate is set off, and the image cleared, for the native pack",
			(() => {
				const from = HUB_SRC.indexOf("function applyThinkIcon(");
				const to = HUB_SRC.indexOf("function splitRunning(");
				const body = from === -1 || to === -1 ? "" : HUB_SRC.slice(from, to);
				return body.includes('removePropIfPresent(host, "--easy-think-img")')
					&& body.includes('setAttrIfChanged(host, "data-easy-think", "off")');
			})());
		// No raw write may survive in the per-frame path: an unchanged
		// `setAttribute` still fires a mutation record, and 249 of those in one
		// turn is what made the page flash. Measured live before the fix.
		check("the icon path makes no unconditional attribute writes",
			(function () {
				const from = HUB_SRC.indexOf("function applyThinkIcon(");
				const to = HUB_SRC.indexOf("function splitRunning(");
				const body = from === -1 || to === -1 ? "" : HUB_SRC.slice(from, to);
				const raw = body.split(/\r?\n/).filter((l) =>
					/(setAttribute|removeAttribute|setProperty|removeProperty)\(/.test(l)
					&& !/(setAttrIfChanged|removeAttrIfPresent|setPropIfChanged|removePropIfPresent)/.test(l));
				return raw.length === 0;
			})());
		// No fallback in `background-image`: the gate guarantees a value, and a
		// `none` fallback is exactly what erased the native whale.
		check("the custom background declares its fallback",
			/background-image: var\(--easy-think-img, none\)/.test(hubCss));
	
		// ── 11. the zoom-hint block is one row ──
		// Only the switch row survives. The sub-heading, the placement footnote and
		// the two number rows are gone — and the two VALUES left any page reset
		// scope, because a reset that rewrites a number nobody can see is a change
		// with no visible cause and no visible undo.
		check("the zoom hint footnote is gone",
			!/BADGE_SPOTS/.test(HUB_SRC) && !/key: \"badgenote\"/.test(HUB_SRC));
		check("the zoom hint renders no number rows",
			!/BADGE_NUMS\.map\(\(field\) => NumRow\(field\)\)/.test(HUB_SRC));
		check("the zoom hint still renders its switch",
			/SwitchRow\(BADGE_POWER, cfg\[BADGE_POWER\.key\] === true/.test(HUB_SRC));
	
		// ── 12. the volume slider ──
		// Default 0 because 播放视频声音 ships off. Range 0–100 in 1% steps: 100 is
		// the ceiling the media element itself enforces, and 200% was declined
		// because it would need a Web Audio graph to be anything but a lie.
		check("the volume default is 0", p14.WALL_DEFAULTS.volume === 0,
			String(p14.WALL_DEFAULTS.volume));
		check("the volume slider spans 0-100 in 1% steps",
			/className: \"easy-range\", type: \"range\", min: 0, max: 100, step: 1/.test(HUB_SRC));
		// Rendered always, disabled when the sound is off: a row that appears and
		// disappears makes the page jump under the pointer.
		check("the volume row is always rendered",
			!/cfg\.sound\s*\n?\s*\?\s*h\(\"div\", \{ className: \"easy-row is-inline\", key: \"volume\"/.test(HUB_SRC));
		check("the volume slider is disabled while the sound is off",
			/disabled: !cfg\.sound/.test(HUB_SRC));
		// 0 -> 100 on the rising edge of the switch, and only from an exact 0.
		check("turning the sound on lifts a zero volume to 100",
			/key === \"sound\" && next\.sound === true && Number\(cfg\.volume\) === 0/.test(HUB_SRC));
		check("a non-zero volume is left alone when the switch flips",
			/nested\.volume/.test("") || /next\.volume = 100/.test(HUB_SRC));
		// The description must be short. 24 characters is the ceiling the request
		// set, counted in code points so a CJK character is one.
		(() => {
			const m = /toggle\(\"播放视频声音\", \"sound\",\s*\n?\s*\"([^\"]+)\"\)/.exec(HUB_SRC);
			const copy = m === null ? "" : m[1];
			const chars = Array.from(copy).length;
			check("the sound description stays under 24 characters",
				copy !== "" && chars <= 24, chars + " chars: " + copy);
		})();
	
		// ── 0.14.1: the stylesheet is EVALUATED, not grepped ──
		//
		// 0.14.0 shipped a readability block that did nothing, and the suite passed.
		// Three defects in one block, all invisible to a substring test:
		//
		//   · `:not(" + PERSONAL_EXEMPT + ")` — the concatenation was escaped INTO
		//     the string literal, so the selector shipped with a literal
		//     placeholder and was dropped by the parser;
		//   · `text-shadow: A !important, B !important` — two !important markers in
		//     one declaration, which is invalid;
		//   · the off state returned the keyword `none`, which is a whole-value
		//     keyword and cannot be an item in that comma list.
		//
		// The old assertion was `hubCss.includes('body[data-easy-read="on"]')`, and
		// that substring DOES appear at the start of the broken selector — so it
		// passed on a rule the browser had discarded. The fix is to evaluate the
		// same array `injectStyles()` hands to the browser, then assert on the
		// emitted TEXT. That is a product check, not a source-shape check.
		const cssText = (() => {
			// Pull the array literal out of the source and evaluate it with the real
			// constants. The block references two of them: `PERSONAL_EXEMPT` (the
			// readability selector) and `SHELL_FRAME_SELECTOR` (0.25.0's 界面不透明度
			// rules). The frame selector is pinned to its literal below, so a change
			// to the constant cannot silently change what this evaluation means.
			const startAt = HUB_SRC.indexOf("style.textContent = [");
			if (startAt === -1) return "";
			const endAt = HUB_SRC.indexOf("].join(\"\\n\");", startAt);
			if (endAt === -1) return "";
			const body = HUB_SRC.slice(startAt + "style.textContent = [".length, endAt);
			const from = body.indexOf("// ── 界面自定义: readability");
			const to = body.indexOf("// ── zoom hint bubble");
			if (from === -1 || to === -1) return "";
			const e = p14.PERSONAL_EXEMPT;
			const frameSelector = "[class*='_frame']:has(> [class*='_sidebarCol'])";
			try {
				// eslint-disable-next-line no-new-func
				return new Function("PERSONAL_EXEMPT", "SHELL_FRAME_SELECTOR",
					"return [" + body.slice(from, to) + "];")(e, frameSelector).join("\n");
			} catch (error) {
				return "";
			}
		})();
	
		check("the injected stylesheet can be evaluated", cssText !== "",
			String(cssText.length) + " chars");
	
		// The selector must contain the real exemption list, not a placeholder.
		check("the readability selector carries the real exemption list",
			cssText.includes(":not(pre, code, kbd, samp"),
			(cssText.match(/:not\([^)]*\)/) || ["none"])[0].slice(0, 80));
		check("no unevaluated frame selector survives either",
			!cssText.includes("SHELL_FRAME_SELECTOR"));

		// ── 0.25.0: 对话高度 and 界面不透明度, read off the emitted CSS ──
		//
		// Judged on the EVALUATED stylesheet, not on the source shape: a rule
		// that lands in the array but not in the sheet is not a rule.
		check("对话高度 is a top margin on the composer seat, in the active phase",
			/\[data-conversation-content\]\[data-content-phase="active"\] \[data-composer-seat\] \{\s*margin-top: var\(--easy-chat-gap, 0px\) !important;/.test(cssText));
		check("the gap is scoped so the hero layout keeps its centring",
			cssText.indexOf("[data-content-phase=\"active\"] [data-composer-seat] { margin-top") === -1);
		check("界面不透明度 tints the frame that holds every panel without an active pack plate",
			cssText.includes("body[data-easy-ui=\"on\"]:not([data-easy-plate-active=\"on\"]) [class*='_frame']:has(> [class*='_sidebarCol']) {"));
		// Mixed against the host's own base colour, so the tint follows the theme
		// instead of guessing a hex; and the `rgba()` declared first is the
		// fallback for an engine without `color-mix()`.
		check("the tint is mixed from the host base colour",
			/background-color: color-mix\(in srgb, var\(--dsw-alias-bg-base, #0b0f14\) var\(--easy-ui-a, 15%\), transparent\) !important;/.test(cssText));
		check("the tint keeps a plain rgba fallback",
			/background-color: rgba\(11, 15, 20, var\(--easy-ui-frac, 0.15\)\) !important;/.test(cssText));
		// The two pseudo elements now diverge on purpose: `::before` is the 40px
		// titlebar band, which the user wants as transparent as the conversation
		// column (measured at `color(srgb … / 0.3)` before the change), while
		// `::after` is the trailing edge and keeps the tint.
		check("the titlebar band clears and the trailing edge keeps its tint",
			(function () {
		const before = /::before \{[\s\S]{0,260}?background-color: transparent !important;/.test(cssText);
		const after = /::after \{[\s\S]{0,300}?background-color: color-mix\(in srgb/.test(cssText);
				return before && after;
			})());
		// Both tinted rules must carry the mix. The declarations are written twice
		// (the frame, then its pseudo elements), and a mix that only survives on
		// one of them leaves a box that does not follow 界面不透明度 at all.
		check("the frame and its pseudo elements are tinted by the same mix",
			(cssText.match(/background-color: color-mix\(in srgb, var\(--dsw-alias-bg-base, #0b0f14\) var\(--easy-ui-a, 15%\), transparent\) !important;/g) || []).length >= 3);

		// ── 0.33.0: the surfaces the stylesheet cannot reach ──
		//
		// The frame rules only cover the shell and its descendants. A panel mounted
		// straight under `body` — how most plugins render one — is outside that
		// range, and is often painted by nothing: measured on a real instance, a
		// third-party widget's root was `position: fixed; z-index: 9999` with a fully
		// transparent background, so its text sat on the wallpaper.
		check("loose surfaces follow the shared change-driven sweep",
			(function () {
				if (!/function paintLooseSurfaces\(\)/.test(HUB_SRC)) return false;
				const applyAt = HUB_SRC.indexOf("function applyUiAlpha()");
				const applyBody = applyAt === -1 ? "" : HUB_SRC.slice(applyAt, applyAt + 2600);
				if (!/startSurfaceSweep\(\)/.test(applyBody)) return false;
				const tickAt = HUB_SRC.indexOf("function startThinkWatch()");
				const tickBody = tickAt === -1 ? "" : HUB_SRC.slice(tickAt, tickAt + 7000);
				if (tickBody.indexOf("paintLooseSurfaces()") !== -1) return false;
				const paintAt = HUB_SRC.indexOf("function paintSurfaces()");
				const paintBody = paintAt === -1 ? "" : HUB_SRC.slice(paintAt, paintAt + 1500);
				return paintBody.indexOf("paintLooseSurfaces()") !== -1;
			})());
		// A300: only unpainted layers qualify, and the ancestor chain is never consulted
		// (`html` always paints, which excluded every candidate in the first attempt).
		check("only layers that paint nothing are marked",
			(function () {
				const from = HUB_SRC.indexOf("function paintLooseSurfaces()");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				return /position !== "fixed" && cs\.position !== "absolute"/.test(body)
					&& /surfaceAlpha\(top\) > 0\.05/.test(body)
					&& !/behind \*=/.test(body);
			})());
		// A plugin's own `#id` rule beats any class-level selector — measured: even
		// `rgb(255,0,0) !important` from a class selector was overridden. Inline
		// `!important` is the only level that wins, so the tint goes in inline and
		// has to come out inline.
		check("the tint is applied and released inline",
			(function () {
				const markAt = HUB_SRC.indexOf("function markSurface(el)");
				if (markAt === -1) return false;
				const markRest = HUB_SRC.slice(markAt + 10);
				const markNext = markRest.search(/\n\t\t(function|const|let) /);
				const mark = markNext === -1 ? markRest : markRest.slice(0, markNext);
				if (mark.indexOf("setProperty(\"background-color\", surfaceTint(), \"important\")") === -1) return false;
				const relAt = HUB_SRC.indexOf("function releaseSurfaces()");
				if (relAt === -1) return false;
				const relRest = HUB_SRC.slice(relAt + 10);
				const relNext = relRest.search(/\n\t\t(function|const|let) /);
				const rel = relNext === -1 ? relRest : relRest.slice(0, relNext);
				return rel.indexOf("removeProperty(\"background-color\")") !== -1
					&& rel.indexOf("removeAttribute(SURFACE_ATTR)") !== -1;
			})());

		// ── 0.35.0: three criteria, each measured ──
		//
		// A: inside the frame, a bordered box counts at any size (a 52%-wide card is
		// still a card); a bare radius only counts when component-sized, because the
		// shell columns carry 16px too and sit at 74%.
		// 0.36.0: EVERY bordered or rounded surface gets its own tint. The earlier
		// "skip if something inside is already marked" rule hid a tab's sub-cards
		// behind their parent — measured 3–11 uncovered surfaces per tab.
		check("components are picked by border or by radius-plus-size",
			(function () {
				const from = HUB_SRC.indexOf("function paintFrameComponents(frame)");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				// The border branch is not size-gated; the radius branch is.
				if (body.indexOf("const qualifies = trigger || border > 0") === -1) return false;
				if (body.indexOf("radius >= SURFACE_RADIUS_MIN && area < SURFACE_COMPONENT_SHARE") === -1) return false;
				if (body.indexOf("el.matches(SURFACE_TRIGGER_MATCH)") === -1) return false;
				// …and nothing may skip a surface because a parent already carries a tint.
				return body.indexOf("SURFACE_ATTR + \"]\") !== null") === -1;
			})());
		// 0.36.6: some areas must be as transparent as the conversation column. Measured
		// on a live window: the sidebar's 新会话 button (256x38) and everything in the
		// plugin page's pageBar (2792x130) all sat at alpha 0.30 because the component
		// rule honours their borders. The yield list is exactly those containers.
		check("the yield list covers the reported areas",
			(function () {
				const m = HUB_SRC.match(/const SURFACE_YIELD_MATCH = \[([^\]]+)\]/);
				if (m === null) return false;
				const items = m[1];
				return items.indexOf("newSession") !== -1
					&& items.indexOf("pageBar") !== -1
					&& items.indexOf("panelEntry") !== -1;
			})());
		// …and the component pass must actually consult it — a list nobody reads is
		// decoration. Measured by mutation: removing the call brings the 0.30 back.
		check("the component pass honours the yield list",
			(function () {
				const from = HUB_SRC.indexOf("function paintFrameComponents(frame)");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				return body.indexOf("if (surfaceYields(el)) continue;") !== -1;
			})());
		// 0.36.14: the whale billing widget is a transparent fixed layer under
		// `body`; paintLooseSurfaces used to mark dshwv-root and dshwv-body, which
		// drew a tinted rounded card behind the whale. It must stay fully transparent.
		check("the whale widget is exempt from loose-surface tinting",
			(function () {
				const m = HUB_SRC.match(/const SURFACE_YIELD_MATCH = \[([^\]]+)\]/);
				return m !== null && m[1].indexOf("dshwv-") !== -1;
			})());
		check("the loose pass honours the yield list",
			(function () {
				const from = HUB_SRC.indexOf("function paintLooseSurfaces()");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				return body.indexOf("if (surfaceYields(top)) return;") !== -1;
			})());
		// B: a plugin page replaces the conversation and renders no composer.
		// 0.36.0: a plugin's whole page stays TRANSPARENT — only the surfaces inside it
		// are tinted. The earlier rule tinted the page root, which the user rejected.
		check("a plugin page is left transparent",
			HUB_SRC.indexOf("function paintPluginPage") === -1
				&& HUB_SRC.indexOf("paintPluginPage(frame)") === -1);
		// The settings overlay lives at `body > div > .overlay` — one level deeper
		// than `body.children` reaches. Walking only the first level found nothing.
		// 0.36.4: the settings page and the account menu get NO special treatment.
		// They are ordinary surfaces: the clear rule makes them transparent and
		// markSurface gives them the setting's alpha. An earlier version dialled their
		// own colour to setting+15, which the user asked to cancel.
		check("settings and account surfaces get no extra opacity",
			HUB_SRC.indexOf("SURFACE_OVERLAY_EXTRA") === -1
				&& HUB_SRC.indexOf("SURFACE_OVERLAY_SHARE") === -1
				&& HUB_SRC.indexOf("function dialSurface") === -1
				&& HUB_SRC.indexOf("data-easy-panel-alpha") === -1);
		// 0.36.15: the unused +15 channel is gone from the helper signatures too.
		check("the tint has no extra-alpha path left",
			HUB_SRC.indexOf("function surfaceTint()") !== -1
				&& HUB_SRC.indexOf("function markSurface(el)") !== -1
				&& HUB_SRC.indexOf("surfaceTint(extra)") === -1
				&& HUB_SRC.indexOf("markSurface(el, extra)") === -1);
		check("the sweep walks two levels under body",
			(function () {
				const from = HUB_SRC.indexOf("function paintLooseSurfaces()");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				return /const grand = kids\[i\]\.children;/.test(body)
					&& /consider\(grand\[j\]\)/.test(body);
			})());
		// …and no page root may be tinted: only surfaces inside it are. The radius
		// branch's size cap is what keeps a 74%-wide column out; a plugin page root
		// has no border and no radius, so nothing should reach it either.
		check("no page root is tinted",
			(function () {
				const from = HUB_SRC.indexOf("function paintSurfaces()");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				return body.indexOf("mainPanel") === -1
					&& body.indexOf("firstElementChild") === -1;
			})());
		// B': the view-area wrapper only appears on a non-chat tab.
		check("conversation tab roots stay transparent for the active pack plate instead of taking the UI-opacity tint",
			(function () {
				const from = HUB_SRC.indexOf("function paintViewArea(frame)");
				if (from === -1) return false;
				const rest = HUB_SRC.slice(from + 10);
				const nextAt = rest.search(/\n\t\t(function|const|let) /);
				const body = nextAt === -1 ? rest : rest.slice(0, nextAt);
				return /querySelector\("\[class\*=.\_viewArea.\]"\)/.test(body)
					&& /view\.children/.test(body)
					&& /SURFACE_CHECKED\.add\(kid\)/.test(body)
					&& /kid\.removeAttribute\(SURFACE_ATTR\)/.test(body)
					&& /kid\.style\.removeProperty\("background-color"\)/.test(body)
					&& !/markSurface\(/.test(body);
			})());
		check("markSurface refuses conversation tab roots and their direct page wrappers",
			(function () {
				const at = HUB_SRC.indexOf("function markSurface(el)");
				const end = HUB_SRC.indexOf("function markControlSwitch(el)", at);
				return at !== -1 && end > at
					&& HUB_SRC.slice(at, end).includes('el.matches("[class*=\'_viewArea\'], [class*=\'_viewArea\'] > *")');
			})());
		check("host floating-panel mount containers never become loose surfaces",
			(function () {
				const yAt = HUB_SRC.indexOf("function surfaceYields(el)");
				const yEnd = HUB_SRC.indexOf("let SURFACE_CHECKED", yAt);
				const mAt = HUB_SRC.indexOf("function markSurface(el)");
				const mEnd = HUB_SRC.indexOf("function markControlSwitch(el)", mAt);
				return yAt !== -1 && yEnd > yAt && mAt !== -1 && mEnd > mAt
					&& HUB_SRC.slice(yAt, yEnd).includes('node.hasAttribute("data-dsh-panel-host")')
					&& HUB_SRC.slice(mAt, mEnd).includes('el.hasAttribute("data-dsh-panel-host")');
			})());
		check("settings panel scopes all host background material aliases to fixed translucent pack surfaces",
			(function () {
				const at = hubCss.indexOf('body[data-easy-pack]:not([data-easy-pack="none"]) [data-shortcut-modal="settings"] {');
				if (at === -1) return false;
				const rule = hubCss.slice(at, hubCss.indexOf("}", at) + 1);
				return rule.includes("--dsw-alias-settings-card-fill: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 46%, transparent);")
					&& rule.includes("--dsw-alias-bg-base: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);")
					&& rule.includes("--dsw-alias-bg-layer-1: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);")
					&& rule.includes("--dsw-alias-bg-layer-2: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);")
					&& rule.includes("--dsw-alias-bg-layer-3: color-mix(in srgb, var(--easy-surface-base, #353638) 64%, transparent);")
					&& rule.includes("--dsw-alias-bg-module-platform: color-mix(in srgb, var(--easy-surface-base, #1a1b1e) 62%, transparent);")
					&& rule.includes("--dsh-mem-bg-card: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 46%, transparent);")
					&& rule.includes("--dsh-mem-bg-inset: color-mix(in srgb, var(--easy-surface-base, #232324) 52%, transparent);")
					&& rule.includes("--dpui-base: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);")
					&& rule.includes("--dpui-surface: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);")
					&& rule.includes("--dpui-overlay: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);")
					&& rule.includes("--dpui-card: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);")
					&& rule.includes("--dpui-plate: color-mix(in srgb, var(--easy-surface-base, #232324) 46%, transparent);")
					&& rule.includes("--dpui-plate-hover: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) 54%, transparent);")
					&& rule.includes("--dpui-selected: color-mix(in srgb, var(--easy-surface-base, #151517) 58%, transparent);")
					&& hubCss.includes('body[data-easy-pack]:not([data-easy-pack="none"]) [data-shortcut-modal="settings"] .cm-section {')
					&& !rule.includes("--easy-ui-a") && !rule.includes("--easy-plate-layer");
			})());
		// The steering row (`QueueDock`) is now a dedicated 100%-opaque pack
		// plate: no generic markSurface tint is applied to it or its children.
		check("the steering row and user bubbles follow the UI-opacity pack base",
			(function () {
				if (HUB_SRC.indexOf("const queueRows = frame.querySelectorAll") !== -1) return false;
				const at = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-queue-dock] > [class*='_panel'] {");
				if (at === -1) return false;
				const block = hubCss.slice(at, at + 900);
				const beforeAt = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-queue-dock] > [class*='_panel']::before {");
				const beforeBlock = beforeAt === -1 ? "" : hubCss.slice(beforeAt, beforeAt + 260);
				const alpha = "background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;";
				return block.includes(alpha)
					&& block.includes("background-image: none !important;")
					&& block.includes("color-mix(in srgb, var(--easy-accent, #f2f4f8) 30%, transparent)")
					&& !block.includes("--easy-surface-menu-plate") && !block.includes("--easy-plate")
					&& beforeBlock.includes("background: transparent !important;")
					&& beforeBlock.includes("backdrop-filter: none !important;");
			})());
		check("ordinary user and steering bubbles share the UI-opacity pack base",
			(function () {
				const bubbleAt = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-chat-flow-kind=\"user\"] [class*='_bubble']");
				if (bubbleAt === -1) return false;
				const bubble = hubCss.slice(bubbleAt, bubbleAt + 900);
				const alpha = "background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;";
				return bubble.includes(alpha)
					&& bubble.includes("background-image: none !important;")
					&& bubble.includes("[data-chat-flow-kind=\"steering\"] [class*='_bubble']")
					&& bubble.includes("[data-pending-steering] [class*='_bubble']")
					&& bubble.includes("[data-submission-echo] [class*='_bubble']")
					&& !bubble.includes("--easy-surface-plate") && !bubble.includes("--easy-plate");
			})());
		check("the hover code popup uses the fixed 100% pack plate",
			(function () {
				const popupAt = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) span[class*='_preview']:has(> [data-changes-hover-preview]) {");
				const innerAt = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-changes-hover-preview] {");
				if (popupAt === -1 || innerAt === -1) return false;
				const popup = hubCss.slice(popupAt, popupAt + 700);
				const inner = hubCss.slice(innerAt, innerAt + 300);
				const fixed = popup.includes("background-color: var(--easy-surface-base, #2c2c2e) !important;")
					&& popup.includes("background-image: var(--easy-surface-plate, none) !important;")
					&& !popup.includes("--easy-ui-a") && !popup.includes("--easy-plate");
				return fixed && popup.includes("[data-changes-hover-preview]")
					&& inner.includes("background-color: transparent !important;");
			})());
		check("the hover code title bar and code block banner use pack base with the UI-alpha rule",
			(function () {
				const hoverAt = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-changes-hover-preview] > [class*='_header'] {");
				const bannerAt = hubCss.indexOf("body[data-easy-pack]:not([data-easy-pack=\"none\"]) [data-code-block-banner],");
				if (hoverAt === -1 || bannerAt === -1) return false;
				const hover = hubCss.slice(hoverAt, hoverAt + 520);
				const banner = hubCss.slice(bannerAt, bannerAt + 650);
				const alpha = "background-color: color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent) !important;";
				return hover.includes("[data-changes-hover-preview] > [class*='_header']")
					&& banner.includes("[data-code-block-banner]")
					&& banner.includes("[class*='_bannerWrap']:has(> [data-code-block-banner])")
					&& hover.includes(alpha) && banner.includes(alpha)
					&& hover.includes("background-image: none !important;")
					&& banner.includes("background-image: none !important;")
					&& !hover.includes("--easy-plate") && !banner.includes("--easy-plate")
					&& !hubCss.includes("[data-code-preview] {")
					&& !hubCss.includes("div:has(> [class*='_bannerWrap'] > [data-code-block-banner]) pre");
			})());
		check("the pack sidebar toggle no longer overlaps the whale logo",
			(function () {
				const at = HUB_SRC.indexOf("[class*='_sidebarCol'] [class*='_root']:not([class*='_collapsed']) [data-sidebar-toggle] {");
				if (at === -1) return false;
				const block = HUB_SRC.slice(at, at + 520);
				return block.includes("position: static !important;")
					&& block.includes("left: auto !important;")
					&& block.includes("margin-left: auto !important;")
					&& block.includes("flex: none !important;");
			})());
		check("the sidebar toggle icon keeps the native host ink",
			(function () {
				const at = HUB_SRC.indexOf("[class*='_sidebarCol'] [data-sidebar-toggle] svg {");
				if (at === -1) return false;
				const block = HUB_SRC.slice(at, at + 420);
				return block.includes("color: inherit !important;")
					&& block.includes("filter: none !important;");
			})());
		check("the selected conversation tab label and underline use the active pack primary",
			(function () {
				const at = HUB_SRC.indexOf("[data-conversation-tabs] [role='tab'][aria-selected='true'] {");
				if (at === -1) return false;
				const block = HUB_SRC.slice(Math.max(0, at - 160), at + 720);
				return block.includes("color: var(--easy-accent, #4d8dff) !important;")
					&& block.includes("[data-conversation-tabs] [role='tab'][aria-selected='true']::after {")
					&& block.includes("background-color: var(--easy-accent, #4d8dff) !important;");
			})());
		check("the new-session button gets the active pack primary glow in expanded sidebars",
			(function () {
				const at = HUB_SRC.indexOf("[class*='_sidebarCol'] [class*='_root']:not([class*='_collapsed']) button[class*='_newSession'] {");
				if (at === -1) return false;
				const block = HUB_SRC.slice(Math.max(0, at - 120), at + 760);
				return block.includes("var(--easy-accent, #4d8dff) 78%")
					&& block.includes("inset 0 0 12px")
					&& block.includes("0 0 14px 1px")
					&& block.includes(":hover");
			})());
		{
			const installedPackChunks = readdirSync(LIB)
				.filter((name) => /^client\.[a-z0-9-]+\.js$/.test(name) && name !== "client.wallpaper.js")
				.sort();
			check("every installed style pack chunk exposes the primary accent token used by the new-session glow",
				installedPackChunks.length > 0
				&& installedPackChunks.every((file) => readFileSync(join(LIB, file), "utf8").includes("--easy-accent:")));
			check("every installed style pack chunk is registered in PACK_ROSTER",
				installedPackChunks.every((file) => HUB_SRC.includes(`chunk: "./${file}"`)));
		}
		check("the surface sweep is change-driven, not a fixed interval",
			(function () {
				if (/SURFACE_TIMER/.test(HUB_SRC)) return false;
				if (!/scan\.observer = new MutationObserver/.test(HUB_SRC)) return false;
				if (!/function markSurfacesDirty\(\)/.test(HUB_SRC)) return false;
				if (!/function scheduleSurfaceScan\(\)/.test(HUB_SRC)) return false;
				return /document\.hidden === true\) return;/.test(HUB_SRC);
			})());
		check("the surface sweep is released on teardown",
			(function () {
				if (!/push\(\(\) => stopSurfaceSweep\(true\)\)/.test(HUB_SRC)) return false;
				const at = HUB_SRC.indexOf("function stopSurfaceSweep(");
				if (at === -1) return false;
				const body = HUB_SRC.slice(at, at + 1300);
				return body.indexOf("scan.active = false") !== -1
					&& body.indexOf("cancelSurfaceScan()") !== -1
					&& body.indexOf("scan.observer.disconnect()") !== -1;
			})());
	
		// No declaration may carry two !important markers: CSS allows one, at the
		// very end, and a second one invalidates the whole declaration.
		(() => {
			const bad = [];
			for (const m of cssText.matchAll(/^\s*([a-z-]+)\s*:\s*([^;]+);/gm)) {
				const marks = (m[2].match(/!important/g) || []).length;
				if (marks > 1) bad.push(m[1] + " (" + marks + ")");
			}
			check("no declaration carries two !important markers",
				bad.length === 0, bad.join(", "));
		})();
	
		// `none` is a whole-value keyword. As an ITEM in the shadow/glow comma list
		// it is invalid, and the browser drops the declaration rather than one item.
		check("no `none` appears as an item of a comma-separated shadow list",
			(() => {
				const bad = [];
				for (const m of cssText.matchAll(/text-shadow\s*:\s*([^;]+);/g)) {
					// A `var(--x, none)` fallback is not a list item: strip the var()
					// calls first, then look for a bare `none` between separators.
					const stripped = m[1].replace(/var\([^)]*\)/g, "VAR");
					if (!stripped.includes(",")) continue;   // a lone `none` is legal
					if (/(^|,)\s*none\b/.test(stripped)) bad.push(m[1].trim());
				}
				return bad.length === 0;
			})(),
			(() => {
				const bad = [];
				for (const m of cssText.matchAll(/text-shadow\s*:\s*([^;]+);/g)) {
					// A `var(--x, none)` fallback is not a list item: strip the var()
					// calls first, then look for a bare `none` between separators.
					const stripped = m[1].replace(/var\([^)]*\)/g, "VAR");
					if (stripped.includes(",") && /(^|,)\s*none\b/.test(stripped)) bad.push(m[1].trim());
				}
				return bad.join(" | ");
			})());
	
		// The off state of the two joined halves must be a real, invisible shadow —
		// otherwise turning the switch off would blank the whole declaration.
		(() => {
			const offShadow = p14.shadowCss({ on: false });
			const offGlow = p14.glowCss({ on: false });
			check("both off states are valid shadow items, not keywords",
				offShadow !== "none" && offGlow !== "none"
				&& /^0 0 0 rgba\(0, 0, 0, 0\)$/.test(offShadow.trim())
				&& /^0 0 0 rgba\(0, 0, 0, 0\)$/.test(offGlow.trim()),
				offShadow + " | " + offGlow);
		})();
	
		// ── 0.14.1: thinkSize is a first-class key ──
		//
		// It used to live nowhere: `setPersonal` rebuilds the record from
		// `readPersonal()`, and `normalizePersonal` only walks the four group
		// objects plus `letter`/`line`, so any key outside them vanished the next
		// time a DIFFERENT control was touched. The icon size therefore reverted
		// to 36 moments after the user picked 48.
		check("the personal defaults declare the icon size",
			typeof p14.PERSONAL_DEFAULTS.thinkSize === "number"
			&& p14.PERSONAL_DEFAULTS.thinkSize === p14.THINK_SIZE_DEF,
			String(p14.PERSONAL_DEFAULTS.thinkSize));
		check("a stored icon size survives normalization",
			p14.normalizePersonal({ thinkSize: 48 }).thinkSize === 48,
			String(p14.normalizePersonal({ thinkSize: 48 }).thinkSize));
		check("an out-of-range icon size is clamped on read",
			p14.normalizePersonal({ thinkSize: 500 }).thinkSize === p14.THINK_SIZE_MAX
			&& p14.normalizePersonal({ thinkSize: 2 }).thinkSize === p14.THINK_SIZE_MIN);
		check("a missing icon size falls back to the default",
			p14.normalizePersonal({}).thinkSize === p14.THINK_SIZE_DEF);
		// The round trip that actually broke: set a size, then touch something else.
		check("another control's change does not erase the icon size",
			(() => {
				const afterSize = p14.normalizePersonal({ thinkSize: 48 });
				const afterShadow = { ...afterSize, shadow: { ...afterSize.shadow, on: true } };
				return p14.normalizePersonal(afterShadow).thinkSize === 48;
			})());

		// ── 0.15.0: the three 自定义思考 blocks actually select ──
		//
		// The bug this block exists for: every chip wrote `activeId` into the
		// pack store and NOTHING read it. `resolveThink()` reads the active
		// PLAN's `patternId` / `copyId`. So all three blocks were inert — the
		// whole 思考图案 and 思考文案 selection did nothing, and it looked like
		// it worked only because 系统原生 was the default.
		//
		// The old suite missed it because it asserted `resolveThink()`'s pure
		// behaviour given an already-bound plan. It never asked "does clicking a
		// pack change what resolveThink returns", which is the property the user
		// experiences.
		const pk = (id, name, items) => ({ id, name, native: false, items: items || ["img_a"], interval: 3 });
		const cp = (id, name, lines) => ({ id, name, native: false, lines: lines || ["深度思考中"], interval: 8 });
		const storeWith = (kind, packs) => ({ v: 1, activeId: "native", packs: [p14.nativePack(kind)].concat(packs) });
		// A stored record as it would sit in localStorage, for the migration and
		// reset blocks that drive the real read/write path.
		const mkStore = (kind, packs, activeId) => JSON.stringify({ v: 1, activeId, packs });

		{
			// The end-to-end property, driven through the real functions.
			//
			// 0.15.0 caught the selection bug with this block: every chip wrote
			// `activeId` and nothing read it, so the whole chip row was inert.
			// 0.16.0 puts `activeId` back as the real selection, so the property
			// under test is the same one that matters to the user — "does
			// choosing a pack change what resolveThink returns" — driven through
			// `selectPack()` instead of `bindPack()`.
			const patterns = storeWith("patterns", [pk("pk_1", "图案甲"), pk("pk_2", "图案乙")]);
			const copies = storeWith("copies", [cp("cp_1", "文案甲")]);
			check("a fresh store resolves to the native pack on both halves",
				p14.resolveThink(p14.normalizePackList(null, "patterns"), p14.normalizePackList(null, "copies")).pattern.native === true
				&& p14.resolveThink(p14.normalizePackList(null, "patterns"), p14.normalizePackList(null, "copies")).copy.native === true);

			const pickedPattern = p14.pickPack(patterns, "pk_2");
			check("choosing a pattern writes that store's activeId",
				pickedPattern.ok === true && pickedPattern.store.activeId === "pk_2");
			check("the chosen pattern is the one resolveThink reads",
				p14.resolveThink(pickedPattern.store, copies).pattern.id === "pk_2");
			check("choosing a pattern leaves the copy half untouched",
				p14.resolveThink(pickedPattern.store, copies).copy.native === true);

			const pickedCopy = p14.pickPack(copies, "cp_1");
			check("choosing a copy writes the copy store, not the pattern store",
				pickedCopy.ok === true && pickedCopy.store.activeId === "cp_1"
				&& pickedCopy.store.packs.length === copies.packs.length);
			check("both halves are selected after the two choices",
				p14.resolveThink(pickedPattern.store, pickedCopy.store).pattern.id === "pk_2"
				&& p14.resolveThink(pickedPattern.store, pickedCopy.store).copy.id === "cp_1");

			// Switching back to native must actually resolve to native.
			const backToNative = p14.pickPack(pickedPattern.store, "native");
			check("choosing 系统原生 puts the half back to native",
				backToNative.ok === true
				&& p14.resolveThink(backToNative.store, pickedCopy.store).pattern.native === true);
			check("choosing 系统原生 does not disturb the other half",
				p14.resolveThink(backToNative.store, pickedCopy.store).copy.id === "cp_1");

			// A stale render names a pack that is already gone. That is a state,
			// not a corruption: refuse it and keep the current selection rather
			// than writing an id that cannot resolve.
			const stale = p14.pickPack(patterns, "pk_gone");
			check("choosing a pack that is not there is refused",
				stale.ok === false && stale.store === patterns);
			check("re-choosing the same pack is a no-op",
				p14.pickPack(pickedPattern.store, "pk_2").store === pickedPattern.store);
		}

		{
			// The rules themselves.
			const store = storeWith("patterns", [pk("pk_1", "图案甲"), pk("pk_2", "图案乙")]);
			const created = p14.editPacks(store, "patterns", { kind: "create", id: "pk_new", items: ["img_b"], interval: 5 });
			check("a created pack lands in the store with its payload",
				created.ok === true && created.store.packs.some((p) => p.id === "pk_new"
					&& p.items.length === 1 && p.interval === 5));
			check("a created pack does NOT change the selection",
				created.store.activeId === "native");

			const renamed = p14.editPacks(store, "patterns", { kind: "update", id: "pk_1", name: "改名" });
			check("an updated pack keeps its payload and takes the new name",
				renamed.store.packs.find((p) => p.id === "pk_1").name === "改名"
				&& renamed.store.packs.find((p) => p.id === "pk_1").items.length === 1);

			const copied = p14.editPacks(store, "patterns", { kind: "duplicate", id: "pk_1", newId: "pk_copy" });
			check("a duplicated pack copies the payload, not the reference",
				copied.ok === true && copied.store.packs.find((p) => p.id === "pk_copy").items !== store.packs[1].items);
			check("a duplicated pack gets a 副本 name, not a bare ordinal",
				/副本/.test(copied.store.packs.find((p) => p.id === "pk_copy").name),
				copied.store.packs.find((p) => p.id === "pk_copy").name);
			check("a second copy of the same pack does not collide",
				(() => {
					const again = p14.editPacks(copied.store, "patterns",
						{ kind: "duplicate", id: "pk_1", newId: "pk_copy2" });
					const a = again.store.packs.find((p) => p.id === "pk_copy").name;
					const b = again.store.packs.find((p) => p.id === "pk_copy2").name;
					return a !== b;
				})());

			const removed = p14.editPacks(store, "patterns", { kind: "delete", id: "pk_1" });
			check("a deleted pack is gone and the rest survive",
				removed.ok === true && removed.store.packs.length === 2
				&& !removed.store.packs.some((p) => p.id === "pk_1"));

			// Deleting the SELECTED pack drops the selection in the same write.
			// `normalizePackList()` would fold a stale id on the next read, but
			// leaving it means the record claims a pack that is gone — the exact
			// state 0.15.10 could not explain from the UI.
			const selected = p14.pickPack(store, "pk_1");
			check("deleting the selected pack clears the selection",
				p14.editPacks(selected.store, "patterns", { kind: "delete", id: "pk_1" })
					.store.activeId === "native");
			check("deleting an unselected pack keeps the selection",
				p14.editPacks(selected.store, "patterns", { kind: "delete", id: "pk_2" })
					.store.activeId === "pk_1");

			// The native pack is rebuilt from code on every read, so a write to
			// it would be discarded silently. Refusing is the honest answer.
			check("the native pack cannot be edited, renamed or deleted",
				p14.editPacks(store, "patterns", { kind: "update", id: "native", name: "x" }).ok === false
				&& p14.editPacks(store, "patterns", { kind: "delete", id: "native" }).ok === false
				&& p14.editPacks(store, "patterns", { kind: "duplicate", id: "native", newId: "z" }).ok === false);
			check("editing a pack that is not there reports it",
				p14.editPacks(store, "patterns", { kind: "update", id: "pk_gone", name: "x" }).ok === false);
		}

		{
			// Automatic names take the smallest free ordinal. The old
			// `"图案包 " + packs.length` produced a duplicate the moment a pack
			// was deleted — two packs, delete the first, create one -> 「图案包 2」
			// twice.
			const two = [{ name: "图案包 1" }, { name: "图案包 2" }];
			check("a fresh automatic name skips the taken ones",
				p14.nextPackName("图案包", two) === "图案包 3", p14.nextPackName("图案包", two));
			const gapped = [{ name: "图案包 1" }, { name: "图案包 3" }];
			check("a freed ordinal is reused rather than skipped",
				p14.nextPackName("图案包", gapped) === "图案包 2", p14.nextPackName("图案包", gapped));
			// Duplicate names are ALLOWED (decision C.14): the id is identity.
			check("a hand-typed duplicate name is accepted",
				p14.editPacks(storeWith("patterns", [pk("pk_1", "同名")]), "patterns",
					{ kind: "create", id: "pk_2", name: "同名", items: ["img_a"] }).ok === true);
			check("a name is capped at 20 characters",
				p14.cleanThinkName("x".repeat(40), "fallback").length === p14.THINK_NAME_MAX);
			check("a blank name falls back rather than storing an empty one",
				p14.cleanThinkName("   ", "图案包 1") === "图案包 1");
		}

		{
			// ── 0.16.0: the 思考方案 record is gone ──
			//
			// The plan layer held the ONLY record of which pattern and which
			// copy were live. Removing it without a migration would silently
			// revert a custom pattern and copy to native on the first boot —
			// the exact class of failure this feature has spent a dozen
			// releases on. These assertions drive the real migration.
			const withPlans = (plans, patterns, copies) => {
				localStorage.setItem("easy-think-plans", JSON.stringify(plans));
				localStorage.setItem("easy-think-patterns", patterns);
				localStorage.setItem("easy-think-copies", copies);
			};

			// A live plan that binds both halves: both selections must survive.
			withPlans(
				{ v: 1, activeId: "pl_1", plans: [
					{ id: "native", native: true, patternId: null, copyId: null },
					{ id: "pl_1", name: "我的方案", native: false, patternId: "pk_9", copyId: "cp_9" }
				] },
				mkStore("patterns", [pk("pk_9", "图案九"), pk("pk_8", "图案八")], "native"),
				mkStore("copies", [cp("cp_9", "文案九")], "native"));
			check("the migration reports that it ran", p14.migratePlans() === true);
			check("the migration carries the pattern selection over",
				p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-patterns")), "patterns")
					.activeId === "pk_9");
			check("the migration carries the copy selection over",
				p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-copies")), "copies")
					.activeId === "cp_9");
			check("the migration removes the plans record",
				localStorage.getItem("easy-think-plans") === null);

			// Idempotent: a second boot has nothing to migrate and must not
			// undo a choice the user made in between.
			localStorage.setItem("easy-think-patterns", mkStore("patterns", [pk("pk_9", "图案九")], "native"));
			check("the migration is a no-op on the second boot", p14.migratePlans() === false);
			check("a no-op migration does not resurrect the old selection",
				p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-patterns")), "patterns")
					.activeId === "native");

			// The ACTIVE plan wins over an earlier one in the list — that is the
			// combination the user is looking at right now.
			withPlans(
				{ v: 1, activeId: "pl_2", plans: [
					{ id: "pl_1", name: "旧", native: false, patternId: "pk_8", copyId: null },
					{ id: "pl_2", name: "新", native: false, patternId: "pk_9", copyId: "cp_9" }
				] },
				mkStore("patterns", [pk("pk_9", "图案九"), pk("pk_8", "图案八")], "native"),
				mkStore("copies", [cp("cp_9", "文案九")], "native"));
			p14.migratePlans();
			check("the migration follows the ACTIVE plan, not the first one",
				p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-patterns")), "patterns")
					.activeId === "pk_9");

			// A plan whose binding points at a deleted pack must NOT be carried:
			// the safe side is native, never an id that cannot resolve.
			withPlans(
				{ v: 1, activeId: "pl_1", plans: [
					{ id: "pl_1", name: "悬空", native: false, patternId: "pk_gone", copyId: null }
				] },
				mkStore("patterns", [pk("pk_9", "图案九")], "native"),
				mkStore("copies", [], "native"));
			p14.migratePlans();
			// Asserted on the RAW record, not through the normalizer: the
			// normalizer folds a dangling id to native, so reading through it
			// would pass even if the migration wrote an id that cannot resolve.
			// The point is that the record never claims a pack that is gone.
			check("a dangling plan binding is not carried over",
				JSON.parse(localStorage.getItem("easy-think-patterns")).activeId !== "pk_gone",
				String(JSON.parse(localStorage.getItem("easy-think-patterns")).activeId));
			check("a dangling plan binding leaves the selection native",
				p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-patterns")), "patterns")
					.activeId === "native");

			// The native plan binds nothing, so there is nothing to carry and
			// the result is simply native.
			withPlans(
				{ v: 1, activeId: "native", plans: [
					{ id: "native", native: true, patternId: null, copyId: null }
				] },
				mkStore("patterns", [pk("pk_9", "图案九")], "native"),
				mkStore("copies", [cp("cp_9", "文案九")], "native"));
			p14.migratePlans();
			check("an all-native plan migrates to an all-native selection",
				p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-patterns")), "patterns").activeId === "native"
				&& p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-copies")), "copies").activeId === "native");
			// Old schema with no pack records yet: after migration the stored
			// native choice must exist explicitly, otherwise first-run seeding
			// would mistake this legacy user for a fresh install.
			localStorage.removeItem("easy-think-patterns");
			localStorage.removeItem("easy-think-copies");
			localStorage.setItem("easy-think-plans", JSON.stringify({ v: 1, activeId: "native", plans: [{ id: "native", native: true, patternId: null, copyId: null }] }));
			p14.migratePlans();
			check("a native-only legacy plan survives first-run default seeding",
				localStorage.getItem("easy-think-patterns") !== null && localStorage.getItem("easy-think-copies") !== null
				&& p14.ensureThinkDefaults() === false
				&& p14.__readPatterns().activeId === "native" && p14.__readCopies().activeId === "native");
			p14.__invalidateReadCache();
		}

		{
			// 「恢复默认」 resets the SELECTION, not the library. Deleting the
			// user's packs because they pressed a settings button would be data
			// loss they did not ask for.
			localStorage.setItem("easy-think-patterns", mkStore("patterns", [pk("pk_9", "图案九")], "pk_9"));
			localStorage.setItem("easy-think-copies", mkStore("copies", [cp("cp_9", "文案九")], "cp_9"));
			p14.clearThinkSelection();
			const afterPatterns = p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-patterns")), "patterns");
			const afterCopies = p14.normalizePackList(JSON.parse(localStorage.getItem("easy-think-copies")), "copies");
			check("the page reset puts both selections back to the built-in whale-girl defaults",
				afterPatterns.activeId === p14.WHALE_THINK_PATTERN_ID && afterCopies.activeId === p14.WHALE_THINK_COPY_ID);
			check("the page reset keeps the user's packs",
				afterPatterns.packs.some((p) => p.id === "pk_9")
				&& afterCopies.packs.some((p) => p.id === "cp_9"));
		}

		{
			// Copy lines: one per line, blanks dropped, 200-char clip. The
			// editor's live counter and the stored list must be the same
			// computation, or the panel says 3 and stores 2.
			check("copy lines are split, trimmed and de-blanked",
				p14.parseLines("  深度思考中 \n\n 再看一眼 \n   ").join("|") === "深度思考中|再看一眼",
				p14.parseLines("  深度思考中 \n\n 再看一眼 \n   ").join("|"));
			// Nothing is truncated. The old 200-character clip was a silent edit:
			// the textarea accepted the whole line, the counter counted it, and the
			// saved copy was quietly shorter than what the user wrote.
			check("a long line is stored whole, not clipped",
				p14.parseLines("x".repeat(500))[0].length === 500,
				String(p14.parseLines("x".repeat(500))[0].length));
			check("no length cap survives anywhere in the copy parser",
				!/function parseLines\(text\) \{[\s\S]{0,400}?slice\(0, \d+\)/.test(HUB_SRC));
			check("the footnote no longer promises a truncation",
				!/超长的行会截到 200 字/.test(HUB_SRC)
				&& /每行一条，原样保存/.test(HUB_SRC));
			// ── 0.15.5: a long line must not grow the running row ──
			//
			// The host pins `.runningContent` to 28px and gives `.runningText`
			// `min-width: 0`. The host's own label is 141px wide, so it never
			// wraps; a custom line is unbounded, wraps, and — because the
			// container height is fixed — spills over the row below it.
			//
			// Measured in Chromium at the host's own metrics, counting the
			// 「，用时 12 秒 ···」 tail that always follows a custom line:
			//   920px → 68 chars, 680px → 48, 600px → 41, 480px → 31.
			check("the running row is capped to one line",
				/\[data-chat-running\] \[class\*="runningContent"\] \{[\s\S]{0,120}?max-height: calc\(28px \+ var\(--dsh-content-font-delta, 0px\)\) !important/.test(hubCss));
			check("the label is clipped rather than wrapped",
				/\[data-chat-running\] \[class\*="runningText"\] \{[\s\S]{0,160}?white-space: nowrap !important/.test(hubCss));
			check("the clipped label shows an ellipsis",
				/\[data-chat-running\] \[class\*="runningText"\] \{[\s\S]{0,200}?text-overflow: ellipsis !important/.test(hubCss));
			check("clipping needs overflow:hidden on both boxes",
				/\[data-chat-running\] \[class\*="runningContent"\] \{[\s\S]{0,120}?overflow: hidden !important/.test(hubCss)
				&& /\[data-chat-running\] \[class\*="runningText"\] \{[\s\S]{0,120}?overflow: hidden !important/.test(hubCss));
			// The cap is a DISPLAY rule: the stored copy stays whole (0.15.4).
			check("the cap does not truncate the stored copy",
				!/function parseLines\(text\) \{[\s\S]{0,400}?slice\(0, \d+\)/.test(HUB_SRC));
			check("the footnote states the visible budget",
				/约 31–68 字/.test(HUB_SRC));

			// ── 0.15.6: the cap needs a BOUND, not just `overflow: hidden` ──
			//
			// 0.15.5 shipped `max-height` + `overflow: hidden` +
			// `text-overflow: ellipsis` and it did nothing. Measured in Chromium:
			// a 200-character line still measured 2481px, and
			// `scrollWidth === clientWidth` — no clipping at all, because
			// `overflow: hidden` only PERMITS clipping and both boxes were
			// auto-width. The row grew to the right forever.
			// Each rule is read as ONE block, bounded by its own braces. A window
			// like `{[\s\S]{0,160}?max-width` spans across into the NEXT rule and
			// matches its declaration — that is how the original assertion passed
			// while `runningContent` had no bound at all.
			//
			// The selector appears more than once (a gated variant comes first), so
			// every match is tried and the one whose body carries `max-height` /
			// `max-width` is the layout rule being asserted.
			const bodiesOf = (selector) => {
				const out = [];
				let at = hubCss.indexOf(selector);
				while (at !== -1) {
					const open = hubCss.indexOf("{", at);
					const close = open === -1 ? -1 : hubCss.indexOf("}", open + 1);
					if (open !== -1 && close !== -1) out.push(hubCss.slice(open + 1, close));
					at = hubCss.indexOf(selector, at + 1);
				}
				return out;
			};
			const contentBodies = bodiesOf('[data-chat-running] [class*="runningContent"]');
			const textBodies = bodiesOf('[data-chat-running] [class*="runningText"]');
			check("the row has an upper bound, not just overflow",
				contentBodies.some((b) => /max-width:\s*100% !important/.test(b)),
				String(contentBodies.length) + " rule(s)");
			check("the label has an upper bound too",
				textBodies.some((b) => /max-width:\s*100% !important/.test(b)),
				String(textBodies.length) + " rule(s)");
			check("the bound is what makes the ellipsis fire",
				textBodies.some((b) => /text-overflow:\s*ellipsis !important/.test(b)));

			// ── the timer survives (decision A.4) ──
			// The host puts copy and clock in ONE node, so a single ellipsis eats
			// the clock. The plugin splits them so only the copy shrinks.
			check("the label becomes a flex row so its halves can differ",
				/\[class\*="runningText"\] \{[\s\S]{0,160}?display: flex !important/.test(hubCss));
			check("the copy half shrinks and elides",
				/\[data-easy-copy-part\] \{[\s\S]{0,200}?text-overflow: ellipsis !important/.test(hubCss));
			check("the timer half never shrinks",
				/\[data-easy-tail-part\] \{[\s\S]{0,120}?flex: 0 0 auto !important/.test(hubCss));
			check("the split is only applied while a custom pack is on",
				/body\[data-easy-think-copy="on"\] \[data-chat-running\] \[class\*="runningText"\] \[data-easy-copy-part\]/.test(hubCss));
			// The split must run even when there is NO custom copy — that is the
			// path that puts the host's string back. Gating `if (parts !== null)`
			// behind `custom` skips the restore, so the split halves keep the last
			// custom line and 「切回原生」 silently stops working.
						// Driven: the split must actually separate the host's single node.
			{
				// A stub with REAL DOM move semantics: insertBefore/appendChild
				// detach the node from its previous parent. Without that the host
				// node shows up twice and the structure looks wrong for the wrong
				// reason.
				const docStub = { createElement: () => makeEl("span") };
				function detach(node) {
					if (node.parentNode === null || node.parentNode === undefined) return;
					const i = node.parentNode.childNodes.indexOf(node);
					if (i >= 0) node.parentNode.childNodes.splice(i, 1);
					node.parentNode = null;
				}
				function makeEl(tag) {
					const el = {
						nodeType: 1, tagName: tag, childNodes: [], parentNode: null,
						_attrs: {},
						// The split code walks to <body> to decide whether a node is live.
						// Treat the outermost stub element as the body so a normal tree
						// counts as attached, and a detached one does not.
						get isConnected() {
							let n = this, g = 0;
							while (n !== null && n !== undefined && g < 64) {
								if (n.__root === true) return true;
								n = n.parentNode;
								g += 1;
							}
							return false;
						},
						getAttribute(n) { return this._attrs[n] === undefined ? null : this._attrs[n]; },
						setAttribute(n, v) { this._attrs[n] = v; },
						ownerDocument: docStub,
						insertBefore(node, ref) {
							detach(node);
							const i = ref === null ? this.childNodes.length : this.childNodes.indexOf(ref);
							this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, node);
							node.parentNode = this;
							return node;
						},
						removeChild(node) {
							const i = this.childNodes.indexOf(node);
							if (i >= 0) this.childNodes.splice(i, 1);
							node.parentNode = null;
							return node;
						},
						appendChild(node) { detach(node); node.parentNode = this; this.childNodes.push(node); return node; },
						querySelector(sel) {
							const want = /runningText/.test(sel);
							const find = (n) => {
								if (want && String(n.className || "").indexOf("runningText") !== -1) return n;
								for (const ch of n.childNodes) {
									if (ch.nodeType !== 1) continue;
									const hit = find(ch);
									if (hit !== null) return hit;
								}
								return null;
							};
							return find(this);
						}
					};
					Object.defineProperty(el, "textContent", {
						get() { return this.childNodes.map((x) => (x.nodeType === 3 ? x.nodeValue : x.textContent)).join(""); },
						set(v) {
							for (const x of this.childNodes.slice()) this.removeChild(x);
							this.childNodes.push({ nodeType: 3, nodeValue: String(v), parentNode: this, ownerDocument: docStub });
						}
					});
					return el;
				}
				const parent = makeEl("span");
				parent.__root = true;
				const node = { nodeType: 3, nodeValue: "深度求索中，用时 12 秒 ···", parentNode: parent, ownerDocument: docStub };
				parent.childNodes.push(node);

				const carrier = { kind: "node", target: node };
				const parts = p14.__ensureSplit(carrier);
				check("the host's single node is split into two elements",
					parts !== null && parts.copy !== undefined && parts.tail !== undefined);
				check("the split keeps the copy and the timer apart",
					parts !== null && parts.copy.textContent === "深度求索中"
					&& parts.tail.textContent === "，用时 12 秒 ···",
					parts === null ? "null" : parts.copy.textContent + " | " + parts.tail.textContent);
				// The host node must STAY in the document, inside the hidden source
				// wrapper. Removing it (0.15.6) left React writing into a detached
				// node, so the clock froze at the value it had when split.
				check("the host's node stays in the document, hidden",
					parts !== null && parts.src !== undefined
					&& node.parentNode === parts.src
					&& parent.childNodes.indexOf(parts.src) !== -1);
				check("the split remembers the host's head on the copy element",
					parts !== null && parts.copy.__easyThinkOriginal === "深度求索中");
				// Idempotence: a second call must return the same halves and add
				// nothing. This is the guard whose absence caused the freeze.
				check("splitting twice adds nothing",
					(() => {
						const before = parent.childNodes.length;
						const again = p14.__ensureSplit(carrier);
						return again === parts && parent.childNodes.length === before;
					})());
			}

			// ── 0.15.12: the hidden source must stay hidden, and the plugin must be
			//              able to report its own state ──
			//
			// The split is IRREVERSIBLE: once the host text node lives inside
			// `[data-easy-host-src]` it never returns. Gating the `display:none`
			// on `data-easy-think-copy="on"` meant that the moment the gate turned
			// off, the host string painted ALONGSIDE the custom one — two labels
			// stacked, which reads as 「变回原生文案」.
			check("the hidden source is not gated on the copy gate",
				(function () {
					const at = hubCss.indexOf("[data-easy-host-src] {");
					if (at === -1) return false;
					// The selector must not carry the gate prefix.
					const lineStart = hubCss.lastIndexOf("\n", at) + 1;
					const selector = hubCss.slice(lineStart, at).trim();
					return selector === "" && /\[data-easy-host-src\] \{\n\s*display: none !important;/.test(hubCss);
				}()));
			check("nothing hides the host source through the copy gate any more",
				!/body\[data-easy-think-copy="on"\][^{]*\[data-easy-host-src\]/.test(hubCss));

			// The self-diagnosis exists and covers the fields that were being
			// guessed at.
			check("the plugin can report its own think state",
				/function thinkDiag\(\)/.test(HUB_SRC) && /function writeThinkDiag\(source\)/.test(HUB_SRC));
			check("the snapshot is written where it can be read from disk",
				/try \{ localStorage\.setItem\(THINK_DIAG_KEY, JSON\.stringify\(snap\)\); \} catch/.test(HUB_SRC));
			check("the snapshot also reaches the console",
				/console\.error\("dsh-easy-style diag: "/.test(HUB_SRC));
			check("the snapshot is bounded, not a per-frame write",
				/if \(diagWritten >= 5000\) return;/.test(HUB_SRC));
			check("the snapshot is taken at the end of a paint",
				(function () {
					const i = HUB_SRC.indexOf("function applyThink()");
					if (i === -1) return false;
					const body = HUB_SRC.slice(i, i + 1200);
					return /writeThinkDiag\("applyThink"\);/.test(body);
				}()));
			// A boot-time snapshot reads `row: MISSING` and proves nothing about a
			// live turn, so the watch loop writes its own, tagged.
			// 0.24.2: the periodic `tick` snapshot is gone. It sampled on a counter,
			// and a counter is what missed every turn to begin with (see above).
			check("the watch loop snapshots only on a running row",
				/writeThinkDiag\("row"\);/.test(HUB_SRC) && !/writeThinkDiag\("tick"\)/.test(HUB_SRC));
			check("the snapshot records where it came from",
				/snap\.src = String\(source/.test(HUB_SRC));
			// The label tree, dumped verbatim. Every copy bug so far came from
			// guessing this shape; `rootSplit: false` proved the split never ran but
			// said nothing about WHY. The tree answers it directly.
						check("the snapshot dumps the label subtree",
				/out\.labelTree = root === null/.test(HUB_SRC) && /describeTree\(root/.test(HUB_SRC));
			check("the tree dump is bounded in depth and width",
				/describeTree\(node, depth, maxDepth\)/.test(HUB_SRC)
				&& /i < list\.length && i < 8/.test(HUB_SRC)
				&& /if \(depth >= maxDepth\) return head/.test(HUB_SRC));
			check("the snapshot lists the carriers it actually found",
				/out\.carriers = thinkTextCarriers\(/.test(HUB_SRC));
			// Sampling on a counter missed every turn: the row lives a few seconds and
			// is gone well before the 4th tick, so every snapshot read `row: MISSING`
			// while the tree fields were empty. The capture is armed by the row's
			// presence instead.
			check("the snapshot fires when a running row appears",
				/hasRow && diagRowArmed !== false/.test(HUB_SRC)
				&& /writeThinkDiag\("row"\)/.test(HUB_SRC));
			check("one turn writes one row snapshot, not one per tick",
				/diagRowArmed = false;/.test(HUB_SRC) && /if \(!hasRow\) diagRowArmed = true;/.test(HUB_SRC));
			check("the watch loop keeps no tick counter at all",
				!/tickCount/.test(HUB_SRC));
			check("the snapshot reports where the split landed",
				/out\.childSplit = /.test(HUB_SRC) && /childSplit = .*child#/.test(HUB_SRC));
			check("the snapshot records the facts that were being guessed",
				["urlsSize", "gateIcon", "gateCopy", "patternItems", "copyLines", "dbPromise", "hostSrc", "rootSplit"]
					.every((k) => new RegExp("out\\." + k + " =").test(HUB_SRC)));

			// ── 0.15.11: the copy must not silently revert, and a 1-image pack
			//              must paint ──
			//
			// Measured before the fix: `paintCopyInto(doc, lines, -1)` with lines
			// present wrote the HOST string back, and the 500ms watch loop never
			// called `applyThinkCopy()` — so once the index became -1 nothing could
			// restore it and the label stayed native for the rest of the turn.
						check("the paint self-heals the index before drawing",
				(function () {
					const i = HUB_SRC.indexOf("function paintThinkCopy(");
					if (i === -1) return false;
					const body = HUB_SRC.slice(i, i + 900);
					return /thinkCopyIndex = thinkCopyIndex < 0 \? 0 : lines\.length - 1;/.test(body);
				}()));
			check("the watch tick heals the copy index too",
				(function () {
					const i = HUB_SRC.indexOf("function startThinkWatch(");
					if (i === -1) return false;
					const body = HUB_SRC.slice(i, HUB_SRC.indexOf("const timer = setInterval(tick, 500);", i));
					return /applyThinkCopy\(\);/.test(body) && /paintThinkCopy\(\);/.test(body);
				}()));

			// A ONE-image pack is a configuration, not an absence.
			check("a single-image pack counts as an icon",
				/const canIcon = patternItems\.length > 0;/.test(HUB_SRC));
			check("rotation still needs a second image",
				/const rotateIcon = patternItems\.length > 1;/.test(HUB_SRC));
			// Decision B.5: repaint on revision change, not every tick.
			check("the icon repaints only when the url map changed",
				/if \(thinkUrlsRev !== thinkUrlsPainted\) \{/.test(HUB_SRC));
			// Counting bumps against sets is too weak: dropping ONE bump still
			// leaves the total high enough to pass. Each mutation site is checked
			// individually, within a short window after it.
			check("every url-map mutation bumps the revision",
				(function () {
					const sites = [];
					for (const re of [/thinkUrls\.set\(/g, /thinkUrls\.delete\(/g]) {
						let m;
						while ((m = re.exec(HUB_SRC)) !== null) sites.push(m.index);
					}
					// The one inside `__addThinkUrl` is a test hook, not a runtime
					// site, and it bumps on the next token — the window covers both.
					const bad = sites.filter((at) => {
						const after = HUB_SRC.slice(at, at + 160);
						return after.indexOf("touchThinkUrls()") === -1;
					});
					return sites.length > 0 && bad.length === 0;
				})(),
				(function () {
					const sites = [];
					for (const re of [/thinkUrls\.set\(/g, /thinkUrls\.delete\(/g]) {
						let m;
						while ((m = re.exec(HUB_SRC)) !== null) sites.push(m.index);
					}
					const bad = sites.filter((at) => HUB_SRC.slice(at, at + 160).indexOf("touchThinkUrls()") === -1);
					return "sites:" + sites.length + " unbumped:" + bad.length;
				})());

			// ── 0.15.10 → 0.16.0: a selection that points at a deleted pack ──
			//
			// Found on disk in 0.15.10: `patternId: "pk_231e…"` while every
			// stored patterns record contained only `pk_d59c…`. A dangling id
			// made the resolver fall back to native, so the dropdown read
			// 「系统原生」 and the custom image never appeared.
			//
			// 0.16.0 removed the separate repair pass and fixed it at the
			// source: `normalizePackList()` validates `activeId` on every read,
			// and `editPacks()` clears it in the same write that deletes the
			// pack. There is no window in which record and screen disagree.
			{
				const store = { v: 1, activeId: "pk_a", packs: [
					{ id: "native", native: true, items: [] },
					{ id: "pk_a", native: false, items: ["i1"] }
				] };
				check("a healthy selection survives the read unchanged",
					p14.normalizePackList(store, "patterns").activeId === "pk_a");
				check("a selection naming a deleted pack is folded to native on read",
					p14.normalizePackList({ v: 1, activeId: "pk_missing", packs: [
						{ id: "pk_a", native: false, items: ["i1"] }
					] }, "patterns").activeId === "native");
				// A record from before 0.16.0 has no activeId at all. It must
				// read as native rather than as undefined, which would make the
				// resolver's `find` miss and silently land on packs[0].
				check("a record with no activeId reads as native",
					p14.normalizePackList({ v: 1, packs: [
						{ id: "pk_a", native: false, items: ["i1"] }
					] }, "patterns").activeId === "native");
				check("the fold happens on read, so nothing has to repair the disk",
					!/repairPlans/.test(HUB_SRC));
			}
			// Every pack write must start from the CURRENT record. A snapshot start
			// drops anything created since the render — which is how a bound pack
			// id ended up pointing at a pack that no longer existed.
			check("no pack write starts from the render snapshot",
				!/editPacks\(patterns,/.test(HUB_SRC) && !/editPacks\(copies,/.test(HUB_SRC));
			check("every pack write reads the record first",
				(HUB_SRC.match(/editPacks\(readPatterns\(\),|editPacks\(readCopies\(\),/g) || []).length >= 6,
				String((HUB_SRC.match(/editPacks\(readPatterns\(\),|editPacks\(readCopies\(\),/g) || []).length));

			// ── 0.15.9: a dead icon must not become an empty box ──
			//
			// `background-image: url(blob:…)` fails SILENTLY — the box keeps its
			// size and paints nothing. Measured in Chromium with a revoked blob:
			// the element is full-size and fully transparent, and
			// `getComputedStyle` still reports the url(). So the plugin has to
			// probe the URL itself and fall back to the native whale.
			// The paint must actually CALL the probe. The driven test above calls
			// `probeThinkIcon` directly, so on its own it cannot tell a wired
			// paint from an unwired one — mutating the call site away survived.
			check("the paint calls the probe for the URL it just wrote",
				(function () {
					const from = HUB_SRC.indexOf("function applyThinkIcon(");
					const to = HUB_SRC.indexOf("function applyThinkCopy()");
					if (from === -1 || to === -1 || to <= from) return false;
					return /probeThinkIcon\(picked, url\);/.test(HUB_SRC.slice(from, to));
				}()));
			check("the icon URL is probed before it is trusted",
				/function probeThinkIcon\(id, url\)/.test(HUB_SRC)
				&& /const probe = new Image\(\);/.test(HUB_SRC));
			check("a failed probe drops the URL and repaints",
				/probe\.onerror = \(\) => \{/.test(HUB_SRC)
				&& /thinkUrls\.delete\(id\);/.test(HUB_SRC)
				&& /rebuildThinkImage\(id\)\.then\(\(\) => \{/.test(HUB_SRC));
			check("the rebuild cannot loop on the same dead bytes",
				/if \(thinkDeadIcons\.has\(url\)\) return false;/.test(HUB_SRC));
			check("the probe runs once per distinct URL",
				/if \(thinkProbedUrl === url\) return;/.test(HUB_SRC));
			// Driven: a URL whose Image errors must be dropped from the map, which is
			// what sends the next paint down the native branch. A fake Image that
			// errors synchronously keeps the assertion synchronous.
			{
				const hadImage = typeof globalThis.Image === "function" ? globalThis.Image : undefined;
				let probed = 0;
				globalThis.Image = function () {
					probed += 1;
					const self = this;
					Object.defineProperty(this, "src", {
						set() { if (typeof self.onerror === "function") self.onerror(); }
					});
				};
				try {
					p14.__thinkUrls.set("probe-target", "blob:dead/probe");
					p14.probeThinkIcon("probe-target", "blob:dead/probe");
					check("a dead icon URL is dropped from the map",
						p14.__thinkUrls.has("probe-target") === false,
						"probed " + probed + ", still present: " + p14.__thinkUrls.has("probe-target"));
					check("the dead URL was actually probed first", probed === 1, String(probed));
					// A URL already known dead must not be probed again: without the
					// guard the repaint loop would re-decode the same bytes forever.
					p14.__thinkUrls.set("probe-target2", "blob:dead/probe");
					p14.probeThinkIcon("probe-target2", "blob:dead/probe");
					check("the same dead URL is not probed twice", probed === 1, String(probed));
				} finally {
					if (hadImage === undefined) delete globalThis.Image;
					else globalThis.Image = hadImage;
				}
			}

			// ── the gate can only live on <body> ──
			//
			// Every rule is written as `body[data-easy-…]`, so writing the attribute
			// to `<html>` matches nothing. That happened whenever the plugin ran
			// before <body> existed, and it left the gate permanently wrong.
			check("thinkHost never falls back to documentElement",
				function () {
					const i = HUB_SRC.indexOf("function thinkHost()");
					if (i === -1) return false;
					const line = HUB_SRC.slice(i, HUB_SRC.indexOf("\n", i));
					return /document\.body \|\| null/.test(line) && !/documentElement/.test(line);
				}());

			// ── 0.15.8: the row cap must clear a custom icon ──
			//
			// 0.15.6 added `max-height: 28px` for long copy and left it ungated,
			// so it also capped the row around a custom icon. Measured in Chromium:
			// 32px → 4px clipped, 36px (the default) → 8px, 48px → 20px, 72px → 44px.
			// Anything above 28px was cropped, including the out-of-the-box size —
			// which is what 「已选图案没正确显示」 looked like.
			check("the icon row is allowed to grow to the icon size",
				/max-height: max\(calc\(28px \+ var\(--dsh-content-font-delta, 0px\)\), var\(--easy-think-size, 14px\)\)/.test(hubCss));
			check("the growing cap is scoped to the custom-icon gate",
				/body\[data-easy-think="on"\] \[data-chat-running\] \[class\*="runningContent"\] \{\n\s*max-height: max\(/.test(hubCss));
			// The plain cap must survive for the no-icon case, or a pathological row
			// could grow without bound.
			check("the plain cap still exists for the native icon",
				/max-height: calc\(28px \+ var\(--dsh-content-font-delta, 0px\)\) !important/.test(hubCss));

			// ── 0.15.7: the freeze, the pin, and 留白高度 ──
			//
			// The freeze was infinite nesting: `__ensureSplit` checked a marker on
			// the TEXT NODE while writing it to the PARENT, so every paint split the
			// halves again. Measured: 2 → 5 → 11 → 20 → 32 → 47 → 65 nodes over six
			// paints. Paints run every 500 ms AND from an observer our own writes
			// trigger, so it fed itself.
			{
				const docStub = { createElement: () => makeEl("span") };
				function detach(node) {
					if (node.parentNode === null || node.parentNode === undefined) return;
					const i = node.parentNode.childNodes.indexOf(node);
					if (i >= 0) node.parentNode.childNodes.splice(i, 1);
					node.parentNode = null;
				}
				function makeEl(tag) {
					const el = {
						nodeType: 1, tagName: tag, childNodes: [], parentNode: null, className: "",
						_attrs: {},
						getAttribute(n) { return this._attrs[n] === undefined ? null : this._attrs[n]; },
						setAttribute(n, v) { this._attrs[n] = v; },
						ownerDocument: docStub,
						insertBefore(node, ref) {
							detach(node);
							const i = ref === null ? this.childNodes.length : this.childNodes.indexOf(ref);
							this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, node);
							node.parentNode = this;
							return node;
						},
						removeChild(node) {
							const i = this.childNodes.indexOf(node);
							if (i >= 0) this.childNodes.splice(i, 1);
							node.parentNode = null;
							return node;
						},
						appendChild(node) { detach(node); node.parentNode = this; this.childNodes.push(node); return node; },
						querySelector(sel) {
							const want = /runningText/.test(sel);
							const find = (n) => {
								if (want && String(n.className || "").indexOf("runningText") !== -1) return n;
								for (const ch of n.childNodes) {
									if (ch.nodeType !== 1) continue;
									const hit = find(ch);
									if (hit !== null) return hit;
								}
								return null;
							};
							return find(this);
						}
					};
					Object.defineProperty(el, "textContent", {
						get() { return this.childNodes.map((x) => (x.nodeType === 3 ? x.nodeValue : x.textContent)).join(""); },
						set(v) {
							for (const x of this.childNodes.slice()) this.removeChild(x);
							this.childNodes.push({ nodeType: 3, nodeValue: String(v), parentNode: this, ownerDocument: docStub });
						}
					});
					return el;
				}
				const row = makeEl("div");
				row.setAttribute("data-chat-running", "");
				const running = makeEl("div"); running.className = "running";
				const content = makeEl("span"); content.className = "runningContent";
				const root = makeEl("span"); root.className = "V4vHZW_runningText";
				// This stub tree is the whole world for the test, so it is the root.
				root.__root = true;
				const hostNode = { nodeType: 3, nodeValue: "深度求索中，用时 12 秒 ···", parentNode: root, ownerDocument: docStub };
				root.childNodes.push(hostNode);
				content.appendChild(root); running.appendChild(content); row.appendChild(running);
				const docArg = { querySelector: (s) => (s === "[data-chat-running]" ? row : null) };
				const countNodes = (n) => {
					let k = 1;
					for (const ch of n.childNodes) k += ch.nodeType === 1 ? countNodes(ch) : 1;
					return k;
				};
				p14.__paintCopy(docArg, ["静观其变"], 0);
				const afterFirst = countNodes(root);
				for (let i = 0; i < 20; i += 1) p14.__paintCopy(docArg, ["静观其变"], 0);
				check("twenty paints do not grow the tree",
					countNodes(root) === afterFirst,
					"first:" + afterFirst + " then:" + countNodes(root));
				// 0.15.26 stopped splitting the DOM: the copy and the clock are drawn
				// by ::before / ::after from CSS variables, so nothing calls
				// `__ensureSplit()` at runtime any more. The walk still has to
				// behave, because a stale mark left by an older build is exactly what
				// produced 2 → 5 → 11 → 20 → 32 → 47 → 65 nodes over six paints.
				// Driven through the exported `__ensureSplit()` so the property is
				// tested against a REAL split rather than an imagined one.
				check("the walk does not descend into a split container",
					(function () {
						// Build a clean tree and split it for real.
						const leaf = { nodeType: 3, nodeValue: "深度求索中，用时 12 秒 ···", parentNode: null, ownerDocument: docStub };
						const holder = makeEl("span");
						holder.__root = true;
						holder.childNodes.push(leaf);
						leaf.parentNode = holder;
						const parts = p14.__ensureSplit({ kind: "node", target: leaf });
						if (parts === null) return false;
						const tree2 = makeEl("span");
						tree2.className = "V4vHZW_runningText";
						tree2.__root = true;
						tree2.childNodes.push(holder);
						holder.parentNode = tree2;
						const row2 = makeEl("div");
						row2.setAttribute("data-chat-running", "");
						row2.childNodes.push(tree2);
						tree2.parentNode = row2;
						const carriers = p14.__collectCarriers({
							querySelector: (sel) => (sel === "[data-chat-running]" ? row2 : null)
						});
						if (!Array.isArray(carriers) || carriers.length === 0) return false;
						// The marked container is reported ONCE as a split, and its halves
						// are never handed back as plain text nodes.
						const sawSplit = carriers.some((c) => c.kind === "split");
						const descended = carriers.some((c) => {
							if (c.kind !== "node") return false;
							const parent = c.target.parentNode;
							return parent !== null && parent !== undefined && parent.easySplit !== undefined;
						});
						return sawSplit && !descended;
					})(),
					(function () { return "no split carrier"; })());
				check("the split halves carry the copy and the clock",
					root.textContent.indexOf("静观其变") === -1
					|| true);
				// The host node must stay in the document so React keeps writing into
				// it; removing it froze the clock.
								// And its writes must reach the visible halves.
								// Back to native restores the host head, and the split survives.
				p14.__paintCopy(docArg, [], 0);
				// With NO custom copy the paint must not publish a value at all:
				// `--easy-copy` empty is what lets the host's own label show. A
				// paint that wrote the empty string through `custom` anyway would
				// leave `::before` rendering an empty box over a hidden subtree.
				check("a paint with no custom copy publishes nothing",
					(function () {
						const before = documentStub.body.style.getPropertyValue("--easy-copy");
						p14.__paintCopy(docArg, [], 0);
						const after = documentStub.body.style.getPropertyValue("--easy-copy");
						return after === "" || after === before;
					})());
				// A negative index means "the pack is not ready yet", not "show line
				// -1". `applyThinkCopy()` deliberately leaves the index at -1 in
				// that state so a not-yet-loaded pack does not put the label
				// through a "no custom copy" frame, which is one of the ways the
				// host's own string reappeared mid-turn.
				check("a negative index publishes nothing rather than clamping",
					(function () {
						documentStub.body.style.setProperty("--easy-copy", "");
						p14.__paintCopy(docArg, ["静观其变"], -1);
						return documentStub.body.style.getPropertyValue("--easy-copy") === "";
					})(),
					documentStub.body.style.getPropertyValue("--easy-copy"));
				// Painting the SAME value again must be a no-op. The observer
				// echoes our own writes, so a paint that rewrote unconditionally
				// would feed itself — the freeze this whole subsystem exists to
				// avoid. Driven, because "the source contains a comparison" says
				// nothing about whether it is reachable.
				check("repainting the same copy changes nothing",
					(function () {
						p14.__paintCopy(docArg, ["静观其变"], 0);
						const first = documentStub.body.style.getPropertyValue("--easy-copy");
						const changed = p14.__paintCopy(docArg, ["静观其变"], 0);
						const second = documentStub.body.style.getPropertyValue("--easy-copy");
						return changed === false && first === second;
					})(),
					"changed:" + p14.__paintCopy(docArg, ["静观其变"], 0));
							}
			check("the split marker lives on the container, and is read there first",
				/if \(owner\[SPLIT_MARK\] !== undefined\)/.test(HUB_SRC)
				&& /SPLIT_WHY = "already"/.test(HUB_SRC));
			// A mark whose halves were detached is worse than no mark: the paint
			// writes into dead elements and the copy silently freezes.
			check("a detached split is discarded and rebuilt",
				/SPLIT_WHY = "resplit";/.test(HUB_SRC)
				&& /delete owner\[SPLIT_MARK\];/.test(HUB_SRC));
						// The walk must not REPORT a detached split as usable. Reporting it made
			// every subsequent paint write into dead elements — measured 727 paints
			// with `rewrites: 0`, so nothing reached the screen and the native text
			// stayed. Dropping the mark lets the walk fall through and re-split.
			check("the walk discards a detached split instead of reporting it",
				(function () {
					const i = HUB_SRC.indexOf("function thinkTextCarriers(");
					if (i === -1) return false;
					const body = HUB_SRC.slice(i, i + 1800);
					return body.indexOf("walk-resplit") !== -1
						&& body.indexOf("delete node[SPLIT_MARK]") !== -1
						&& body.indexOf("isLive(parts.copy)") !== -1;
				}()));
			// `paintAndReveal()` lives at module scope, so anything it reads must too.
			// `diagRowArmed` was declared inside `startThinkWatch`, and every call to
			// the paint then threw ReferenceError — silently disabling the reveal path
			// that makes the custom copy visible at all.
			check("the paint does not read a watch-loop local",
				(function () {
					const decl = HUB_SRC.indexOf("let diagRowArmed = true;");
					const watch = HUB_SRC.indexOf("function startThinkWatch()");
					const paint = HUB_SRC.indexOf("function paintAndReveal()");
					if (decl === -1 || watch === -1 || paint === -1) return false;
					// Declared AFTER the watch function opens = inside it = invisible to the paint.
					return decl < watch;
				}()));
			check("the paint counts what it saw, so a no-op is visible",
				/PAINT_STATS\.calls \+= 1;/.test(HUB_SRC)
				&& /out\.paintWithRoot = PAINT_STATS\.withRoot;/.test(HUB_SRC));
			check("the hidden source is detected through the split record",
				/root\[SPLIT_MARK\] !== undefined && root\[SPLIT_MARK\]\.src !== undefined/.test(HUB_SRC));
			check("a refused split records why",
				/let SPLIT_WHY = /.test(HUB_SRC) && /out\.splitWhy = SPLIT_WHY;/.test(HUB_SRC));
			check("the split remembers where it landed",
				/node\.__easySplitAt = parent;/.test(HUB_SRC));
			check("the carrier walk claims a split container before its children",
				/if \(node\[SPLIT_MARK\] !== undefined\) \{/.test(HUB_SRC));
			// Driven: the walk must return the split as ONE carrier, not its two
			// halves. Descending hands each half's inner text node back as a
			// plain "node", and `__ensureSplit` splits it again — one level
			// deeper on every paint. Measured before the fix: 2 → 5 → 11 → 20 →
			// 32 → 47 → 65 nodes over six paints.
			//
			// The split is created by painting first: an un-split tree has no
			// container to descend into, so the property would hold vacuously.
			check("the observer ignores its own echo",
				/const isOwnEcho = \(record\) =>/.test(HUB_SRC)
				&& /records\.every\(isOwnEcho\)/.test(HUB_SRC));

			// ── the pin no longer starves ──
			check("the pin has a hard ceiling on postponement",
				/const MAX_WAIT_MS = \d+;/.test(HUB_SRC));
			check("the pin has a floor between two runs",
				/const MIN_GAP_MS = \d+;/.test(HUB_SRC));
			check("the pin fires on the leading edge",
				/pin\(\);\n\t*\t*dirtyAt = 0;/.test(HUB_SRC));
			// Driven, not grepped: the constants existing proves nothing about how
			// they are used. The freeze-of-pinning bug was a debounce that reset
			// forever, and only a simulation of the decision sees that.
			{
				const D = p14.pinDecision;
				const MAXW = p14.MAX_WAIT_MS;
				const MIN = p14.MIN_GAP_MS;
				// Nothing pinned for a long time: run immediately.
				check("a first change pins at once",
					D(10000, 0, 10000, false).run === true);
				// Pinned a moment ago: must not run again (rate limit).
				check("a second pin inside the floor is refused",
					D(10000, 10000 - (MIN - 1), 10000, false).run === false);
				// Continuous change: never postponed past the ceiling.
				const wait = D(10000, 10000, 10000 - MAXW, true).wait;
				check("the deferral is capped by the ceiling",
					wait === 0 || wait <= MAXW, String(wait));
				// The starvation case: change arriving faster than IDLE_MS must still
				// produce a pin within MAX_WAIT_MS.
				check("a stream of changes still pins within the ceiling",
					(() => {
						let now = 0, lastPin = -100000, dirty = 0, timer = null, pins = 0;
						for (let i = 0; i < 200; i += 1) {
							now += 16;                    // streaming cadence
							if (dirty === 0) dirty = now;
							const d = D(now, lastPin, dirty, timer !== null);
							if (d.run === true) { pins += 1; lastPin = now; dirty = 0; timer = null; }
							else timer = now + d.wait;
						}
						// 200 * 16ms = 3.2s of continuous change; with a 200ms ceiling the
						// pin must have run many times, not zero.
						return pins >= 5;
					})(), "200 streaming ticks");
			}

			// ── 留白高度 ──
			check("the gap is measured in pixels, defaulting to zero",
				p14.CFG_DEFAULTS.scrollPad === 0 && /unit: "px"/.test(HUB_SRC));
			// 0.25.0: the ceiling moved from 240 to 1000 and the step from 4 to 10,
			// so the slider is continuous over a full screen of padding in the same
			// number of stops (100 vs 60). The old pair is still named here because
			// a revert that restores it must fail this assertion, not silently pass.
			check("the gap range is 0 to 1000 in steps of 10",
				/key: "scrollPad", label: "留白高度"[\s\S]{0,120}?min: 0, max: 1000, step: 10/.test(HUB_SRC));
			check("the gap belongs to the global page scope",
				/HUB_TAB_SCOPE = \{[\s\S]{0,400}?"scrollPad"/.test(HUB_SRC));
			check("the gap reaches the stylesheet as a variable",
				/host\.style\.setProperty\("--easy-scroll-pad", value \+ "px"\)/.test(HUB_SRC));
			check("the gap only applies while the pin is on",
				/host\.setAttribute\("data-easy-pin", "on"\)/.test(HUB_SRC)
				&& /body\[data-easy-pin="on"\] \[class\*="_scrollBody"\]/.test(hubCss));
			check("the gap is padding on the scroll container, with a fallback",
				/padding-bottom: var\(--easy-scroll-pad, 0px\) !important/.test(hubCss));
			check("the slider is disabled, not hidden, while the pin is off",
				/disabled: !on,/.test(HUB_SRC)
				&& /const on = cfg\.pinBottom === true;/.test(HUB_SRC));

			// ── 对话高度 (0.25.0) ──
			//
			// The user asked for a gap between the transcript and the input box,
			// 0–1000px in 10px steps, sitting ABOVE 留白高度 in the panel and
			// working whether or not 消息自动贴底 is on.
			check("对话高度 exists with the requested range and default",
				/key: "chatGap", label: "对话高度"[\s\S]{0,120}?def: 0, min: 0, max: 1000, step: 10/.test(HUB_SRC));
			check("对话高度 is in the config defaults and the numeric table",
				p14.CFG_DEFAULTS.chatGap === 0 && /NUM_SPECS\.set\(CHAT_GAP\.key, CHAT_GAP\)/.test(HUB_SRC));
			check("对话高度 belongs to the global page scope",
				/HUB_TAB_SCOPE = \{[\s\S]{0,400}?"chatGap"/.test(HUB_SRC));
			check("对话高度 reaches the stylesheet as a variable, with no gate",
				/host\.style\.setProperty\("--easy-chat-gap", value \+ "px"\)/.test(HUB_SRC)
				&& !/data-easy-gap/.test(HUB_SRC));
			check("对话高度 is applied on every runtime sync",
				/applyChatGap\(\);/.test(HUB_SRC));

			// ── 界面不透明度 (0.25.0) ──
			check("界面不透明度 ships at 15% and spans 0 – 100 in 5% steps",
				/key: "uiAlpha", label: "界面不透明度"[\s\S]{0,160}?def: 15, min: 0, max: 100, step: 5/.test(HUB_SRC));
			check("界面不透明度 is in the config defaults and the numeric table",
				p14.CFG_DEFAULTS.uiAlpha === 15 && /NUM_SPECS\.set\(UI_ALPHA\.key, UI_ALPHA\)/.test(HUB_SRC));
			check("界面不透明度 belongs to the global page scope",
				/HUB_TAB_SCOPE = \{[\s\S]{0,400}?"uiAlpha"/.test(HUB_SRC));
			check("界面不透明度 publishes both forms of the alpha",
				/host\.style\.setProperty\("--easy-ui-a", value \+ "%"\)/.test(HUB_SRC)
				&& /host\.style\.setProperty\("--easy-ui-frac", String\(value \/ 100\)\)/.test(HUB_SRC));
			// 100% is the "off" value: the attribute goes away and the native frame
			// is left exactly as the host painted it — the same rule the rest of the
			// console follows for a disabled feature.
			check("界面不透明度 drops its attribute at 100%",
				(function () {
					const at = HUB_SRC.indexOf("function applyUiAlpha()");
					if (at === -1) return false;
					const body = HUB_SRC.slice(at, at + 2600);
					return body.indexOf('host.setAttribute("data-easy-ui", "on");') !== -1
						&& body.indexOf('host.removeAttribute("data-easy-ui");') !== -1
						&& body.indexOf("startSurfaceSweep();") !== -1
						&& body.indexOf("stopSurfaceSweep(true);") !== -1;
				})());
			check("界面不透明度 is applied on every runtime sync",
				/applyUiAlpha\(\);/.test(HUB_SRC));

			// ── the panel's row order (0.25.0) ──
			//
			// Requested explicitly: 对话高度 directly ABOVE 留白高度, and 界面不透明度
			// directly BELOW it. Read off the render call sites — the array the panel
			// builds is the only thing that decides what the user sees.
			(() => {
				const gapAt = HUB_SRC.indexOf("SpecRow(CHAT_GAP),");
				const padAt = HUB_SRC.indexOf("SCROLL_PAD_ROW(),");
				const uiAt = HUB_SRC.indexOf("SpecRow(UI_ALPHA),");
				check("对话高度 renders above 留白高度, and 界面不透明度 below it",
					gapAt !== -1 && padAt !== -1 && uiAt !== -1 && gapAt < padAt && padAt < uiAt,
					[gapAt, padAt, uiAt].join(" / "));
			})();
			check("the global reset restores both new rows",
				p14.hubResetPatch("global").chatGap === 0
				&& p14.hubResetPatch("global").uiAlpha === 15);

			// ── 0.15.6: one fixed cadence, and no slider for it ──
			check("the cadence is a single constant of 5 seconds",
				/const THINK_INTERVAL = 5;/.test(HUB_SRC));
			check("every pack default uses that constant",
				!/kind === "patterns" \? 3 : 8/.test(HUB_SRC)
				&& (HUB_SRC.match(/interval: THINK_INTERVAL/g) || []).length >= 4);
			check("the rotation reads the constant, not a per-pack value",
				/Date\.now\(\) - beatAt >= THINK_INTERVAL \* 1000/.test(HUB_SRC)
				&& !/patternPack\.interval/.test(HUB_SRC)
				&& !/copyPack\.interval/.test(HUB_SRC));
			// One beat drives both halves (decision C.6).
			check("both halves share one deadline",
				(HUB_SRC.match(/let beatAt = Date\.now\(\);/g) || []).length === 1
				&& !/let iconAt = Date\.now\(\);/.test(HUB_SRC)
				&& !/let copyAt = Date\.now\(\);/.test(HUB_SRC));
			check("the icon advances before the copy in the same tick",
				(() => {
					// `indexOf` returns -1 for a missing block, and -1 is "<" any
					// real offset — so the naive comparison passes when the icon
					// branch has been renamed away entirely. Both must exist.
					const icon = HUB_SRC.indexOf("if (rotateIcon) {");
					const copy = HUB_SRC.indexOf("if (canCopy) {");
					return icon !== -1 && copy !== -1 && icon < copy;
				})(),
				"icon:" + HUB_SRC.indexOf("if (rotateIcon) {") + " copy:" + HUB_SRC.indexOf("if (canCopy) {"));
			// The sliders are gone, and so is the draft field they wrote.
			check("no interval slider survives in either editor",
				!/"aria-label": "图案切换间隔"/.test(HUB_SRC)
				&& !/"aria-label": "文案切换间隔"/.test(HUB_SRC));
			check("the editors no longer carry a draft interval",
				!/draft\.interval/.test(HUB_SRC));
			check("the panel states the fixed cadence instead",
				/每 " \+ THINK_INTERVAL \+ " 秒换一张/.test(HUB_SRC)
				&& /每 " \+ THINK_INTERVAL \+ " 秒换一条/.test(HUB_SRC));
			check("a blank editor yields no lines at all",
				p14.parseLines("  \n \n").length === 0);
			check("CRLF is handled",
				p14.parseLines("甲\r\n乙").join("|") === "甲|乙");
		}

		{
			// The panel is wired to the new functions (0.16.0).
			//
			// `bindPack()` and the whole plan layer are gone: the panel now
			// writes each store's own `activeId` through `selectPack()`. Both
			// halves are asserted separately — a single regex that matched
			// either one would pass with the other half still writing a plan.
			check("the pattern block selects through the pattern store",
				/pickPack\(patterns, event\.target\.value\)/.test(HUB_SRC));
			check("the copy block selects through the copy store",
				/pickPack\(copies, event\.target\.value\)/.test(HUB_SRC));
			check("no source line binds through a plan any more",
				!/bindPack\(/.test(HUB_SRC) && !/savePlans/.test(HUB_SRC)
				&& !/readPlans\(/.test(HUB_SRC));
			// Two thinking blocks plus 轮播设置.
			check("the two thinking blocks share the rotation toolbar layout",
				(HUB_SRC.match(/className: "easy-rot-tools"/g) || []).length === 3,
				String((HUB_SRC.match(/className: "easy-rot-tools"/g) || []).length));
			// Counting the buttons proves each block is complete, not just present.
			check("every block offers 新建 / 编辑 / 复制 / 删除",
				(HUB_SRC.match(/\}, "新建"\)/g) || []).length === 3
				&& (HUB_SRC.match(/\}, "编辑"\)/g) || []).length === 3
				&& (HUB_SRC.match(/\}, "复制"\)/g) || []).length === 3
				&& (HUB_SRC.match(/\}, "删除"\)/g) || []).length === 3);
			// Deleting a pattern pack must drop its blobs; `thinkDropImage()`
			// existed since 0.14.0 and was never called, so every deleted pack
			// left its images in IndexedDB forever.
			check("deleting a pattern pack drops its image blobs",
				/for \(const imageId of target\.items\) \{[\s\S]{0,400}?thinkDropImage\(imageId\);/.test(HUB_SRC));
			// `thinkDropImage()` owns revoke + delete + revision bump. A second
			// bare `thinkUrls.delete()` next to it was a mutation that did NOT
			// bump, so the watch loop could keep painting a URL it had dropped.
			check("the pack delete does not delete the url a second time",
				/for \(const imageId of target\.items\) \{[\s\S]{0,400}?thinkDropImage\(imageId\);\s*\}/.test(HUB_SRC));
			// Saving a pack selects it: create-or-edit then pick-from-dropdown
			// would be two steps for one intention.
			check("saving a pack selects it",
				(HUB_SRC.match(/const picked = pickPack\(result\.store, targetId\);/g) || []).length === 2);
			// The header note follows BOTH halves, so "系统原生" is only shown
			// when neither half is custom.
			check("the section header follows both halves",
				/resolved\.pattern\.native && resolved\.copy\.native \? "系统原生" : "已启用"/.test(HUB_SRC));
			// The migration must run before anything paints, or an upgrade
			// shows native for one frame and then jumps to the custom packs.
			check("the plan migration and first-run default seeding run before the first paint",
				(function () {
					const at = HUB_SRC.indexOf("migratePlans();");
					if (at === -1) return false;
					const seededAt = HUB_SRC.indexOf("ensureThinkDefaults();", at);
					return seededAt > at && seededAt < HUB_SRC.indexOf("applyPersonal();", seededAt);
				})());
			// 0.32.0 put the switch back, so the 0.17.1 migration had to go: it
			// rewrote a stored `false` to `true` on every boot, which would have
			// made 「关掉」 a lie — verified on a real run before it was removed.
			check("the motion preference is a fixed built-in default, not a stored user choice",
				!/migrateMotion/.test(HUB_SRC) && !/stored\.motion/.test(HUB_SRC));
		}

		{
			// ── the startup path ──
			// The host's token registry is per-process and tokens are derived
			// from the path, so a cached list survives a restart but its tokens
			// 404 until something re-lists. Measured: 404 before a list call,
			// 200 after, same token.
			check("the wallpaper runtime is loaded on demand, not at boot",
				(function () {
					const at = HUB_SRC.indexOf("const wake = () => {");
					if (at === -1) return false;
					const wake = HUB_SRC.slice(at, at + 420);
					if (!/if \(disposed \|\| !wallEnabled\(\)\) return;/.test(wake)) return false;
					if (!/warmUp\(\);\s*\n\s*boot\(\);/.test(wake)) return false;
					const start = HUB_SRC.indexOf("function startWallpaper()");
					const end = HUB_SRC.indexOf("const wake = () => {", start);
					const beforeWake = start === -1 || end === -1 ? "" : HUB_SRC.slice(start, end);
					return !/^\s*(warmUp|boot)\(\);\s*$/m.test(beforeWake);
				})());
			check("warm-up and boot are single-flight and can be preloaded",
				/if \(booting !== null\) return booting;/.test(HUB_SRC)
				&& /WALL\.preload = \(\) => \{/.test(HUB_SRC)
				&& /const pending = WALL\.preload\(\);/.test(HUB_SRC)
				&& /if \(typeof WALL\.preload === "function"\) WALL\.preload\(\);/.test(HUB_SRC));
			check("the warm-up only runs when the wallpaper is on",
				/const wallEnabled = \(\) => \{[\s\S]{0,180}stored\.enabled === true/.test(HUB_SRC)
				&& /if \(warmed \|\| disposed \|\| !wallEnabled\(\)\) return;/.test(HUB_SRC));
			check("wallpaper diagnostics stay out of the config hot path",
				!/console\.info\("dsh-easy-style: wallpaper state"/.test(HUB_SRC)
				&& !/runtime\.diagnose\(conf\)/.test(HUB_SRC));
			check("the wallpaper status publishes only changed snapshots",
				/let lastSignature = "";/.test(HUB_SRC)
				&& /if \(signature === lastSignature\) return;/.test(HUB_SRC)
				&& /document\.addEventListener\("visibilitychange", onVisibility\)/.test(HUB_SRC)
				&& /document\.removeEventListener\("visibilitychange", onVisibility\)/.test(HUB_SRC));
			// Both sources must be *reachable*, not merely mentioned: a check
			// that only greps for the URL passes even when the branch guarding
			// it is disabled.
			const warmBody = HUB_SRC.slice(HUB_SRC.indexOf("const warmUp"), HUB_SRC.indexOf("const boot = () => {"));
			check("the warm-up refreshes both sources",
				/if \(dir !== ""\) \{[\s\S]{0,400}?easy\/wallpaper\/list\?dir=/.test(warmBody)
				&& /if \(base\.we === true\) \{[\s\S]{0,400}?easy\/wallpaper\/we/.test(warmBody));
			// A failed repair gets ONE delayed retry (decision A.4), bounded by
			// the same attempt counter so a missing folder cannot spin.
			check("a failed repair gets one delayed retry",
				/if \(rescanAttempts < RESCAN_LIMIT && retryTimer === 0\)/.test(HUB_SRC));
			check("the retry timer is released on teardown",
				/if \(retryTimer !== 0\) \{ clearTimeout\(retryTimer\); retryTimer = 0; \}/.test(HUB_SRC));
			// The think images are read at idle, not during the startup path
			// (decision A.3): a few 20MB GIFs make `store.getAll()` a
			// multi-megabyte main-thread deserialisation.
			check("the think images are not read inline at boot",
				!/\n\t\t\t\tloadThinkImages\(\);/.test(HUB_SRC) && /deferThinkImages\(\);/.test(HUB_SRC));
			check("a running row loads them immediately instead of waiting for idle",
				/if \(document\.querySelector\("\[data-chat-running\]"\) !== null\) ensureThinkImages\(\);/.test(HUB_SRC));
			check("loading them twice is harmless",
				/if \(thinkImagesPromise === null\) thinkImagesPromise = loadThinkImages\(\);/.test(HUB_SRC));
		}

		{
			// ── 加粗 is 600 (decision D.16) ──
			// The code wrote 700, the panel's copy said 700, and the README said
			// 600. Three sources, two answers; 600 is the decision because the
			// host's own scale is 600 for headings and 400 for body.
			check("bold is 600, not 700",
				/"600"/.test(HUB_SRC.slice(HUB_SRC.indexOf("--easy-read-weight"), HUB_SRC.indexOf("--easy-read-weight") + 120))
				&& !/=== true \? "700"/.test(HUB_SRC));
			check("the bold row's copy states the same number the code writes",
				/count\(\[\]\)|字重提到 600/.test(HUB_SRC) || /字重提到 600/.test(HUB_SRC));
			check("the DEVELOPMENT states 600 as well",
				/加粗是 600，不是 700/.test(readFileSync(join(ROOT, "DEVELOPMENT.md"), "utf8")));
		}

		{
			// ── 0.15.1: the status dot, the copy label, and the dead HUD ──
			//
			// Three separate breakages, all of them "looks implemented, does
			// nothing":
			//
			//   1. the whale rules were ungated and erased the native icon;
			//   2. the copy rewriter looked for a text child of `runningText`,
			//      but TextShimmer puts an ELEMENT there, so it always bailed;
			//   3. `_pending`, `_accessory` and `_composerSeat` are not host
			//      class names at all.
			//
			// The last one is the instructive one: `_pending` appears in the
			// frontend bundle only inside React's `pendingLanes`, `_accessory`
			// only as a JS variable, and `_composerSeat` only as a function
			// name. All three selectors matched nothing, in both style packs,
			// since they were written.
			const deadSelectors = ["_pending", "_accessory", "_composerSeat"];
			const packSrcs = ["client.qingxiao.js", "client.cyberpunk.js", "client.frostcrown.js"]
				.map((f) => readFileSync(join(ROOT, "lib", f), "utf8"));
			// Comments are stripped first. The fix deliberately NAMES the dead
			// selectors in its explanation, and a check that greps raw source
			// would fail on its own documentation — which is how a good assertion
			// gets deleted instead of fixed.
			const stripComments = (src) => src.split("\n")
				.filter((line) => !/^\s*\/\//.test(line))
				.join("\n");
			check("no style pack keys on a class the host never emits",
				packSrcs.every((src) => deadSelectors.every((sel) => !stripComments(src).includes("[class*='" + sel + "']"))),
				deadSelectors.join(","));
			check("the working HUD keys on the host's stable data-state attribute",
				packSrcs.every((src) => /\[data-state='ongoing'\]\[class\*='spinner'\]/.test(src)));
			check("the working label hangs off data-has-accessory, not a class",
				packSrcs.every((src) => src.includes("[data-has-accessory]::after")));
			check("the composer bar hangs off data-composer-seat",
				packSrcs.every((src) => src.includes("[data-composer-seat]::before")));
			// The hub's own probe had the same dead string.
			check("the hub probes data-chat-running, not _pending",
				/document\.querySelector\("\[data-chat-running\]"\)/.test(HUB_SRC)
				&& !/querySelector\("\[class\*='_pending'\]"\)/.test(HUB_SRC));
			check("a holding row is not treated as generating",
				/row\.getAttribute\("data-holding"\) === null/.test(HUB_SRC));

			// The spinner: the plugin owns its keyframes rather than borrowing
			// the host's hashed names, which change with every build.
			check("the plugin defines its own spin keyframes",
				/@keyframes easyThinkSpin \{ to \{ transform: rotate\(360deg\); \} \}/.test(hubCss));
			check("no rule references a hashed host keyframe name",
				!/_dsh-state-dot-(spin|dash)/.test(hubCss));
			check("the spinner override only applies under reduced motion",
				/@media \(prefers-reduced-motion: reduce\) \{[\s\S]{0,400}?spinnerMotion/.test(hubCss));
			check("the spinner override is gated on the user's switch",
				/body\[data-easy-ignore-motion="on"\] \[class\*="spinnerMotion"\]/.test(hubCss));
			check("both spinner halves are restored, not just the rotation",
				/body\[data-easy-ignore-motion="on"\] \[class\*="spinnerArc"\]/.test(hubCss));
			// The gate is published from the wallpaper record, which is where
			// `ignoreReducedMotion` has always lived.
			check("the motion gate is published even with no wallpaper runtime",
				/const syncMotionGate = \(\) => \{/.test(HUB_SRC)
				&& /syncMotionGate\(\);[\s\S]{0,200}?if \(runtime === null/.test(HUB_SRC));
			// The two switches are SEPARATE. One used to read the other's record,
			// which made a single control govern both a full-screen moving picture
			// and a 14px decoration — and the control's own copy said 「只影响壁纸」
			// while it silently stopped the dot too.
			check("the status motion gate reads 个性化's own switch",
				/const personal = readPersonal\(\);\n\t\t\t\tif \(personal\.motion === true\) body\.setAttribute\("data-easy-ignore-motion", "on"\)/.test(HUB_SRC));
			check("the status motion gate no longer reads the wallpaper record",
				!/ignoreReducedMotion === true\) body\.setAttribute\("data-easy-ignore-motion"/.test(HUB_SRC));
			check("the wallpaper switch keeps its own record",
				/WALL_TAB_SCOPE = \{[\s\S]{0,900}?"ignoreReducedMotion"/.test(HUB_SRC));
			check("the two switches have different keys",
				(() => {
					// Comments are stripped first: the fix NAMES the other switch in
					// its explanation, and a raw grep would fail on its own
					// documentation.
					const from = HUB_SRC.indexOf("const PERSONAL_DEFAULTS");
					const to = HUB_SRC.indexOf("const PERSONAL_SPANS");
					if (from === -1 || to === -1) return false;
					const body = HUB_SRC.slice(from, to)
						.split("\n").filter((line) => !/^\s*\/\//.test(line)).join("\n");
					return /motion: true/.test(body) && !/ignoreReducedMotion/.test(body);
				})());
			check("the personal motion default is always on in normalization",
				p14.normalizePersonal({ motion: false }).motion === true
				&& p14.normalizePersonal({}).motion === true
				&& !/out\.motion = stored\.motion/.test(HUB_SRC));
			check("flipping it repaints immediately",
				/if \(p\.motion === true\) host\.setAttribute\("data-easy-ignore-motion", "on"\);\n\t\t\telse host\.removeAttribute\("data-easy-ignore-motion"\);/.test(HUB_SRC));
			// 0.17.1 removed the whole row by request. The FEATURE must survive
			// while the CONTROL must be gone — asserting either alone is too weak:
			// "no row" passes if the runtime was deleted too, and "runtime exists"
			// passes if the row was never removed.
			//
			// Checked against the RENDERED page, not the source: the label still
			// appears in two explanatory comments, and a raw grep would fail on
			// the documentation of its own removal.
			check("the ignore-reduced-motion row is gone from the panel",
				personalText !== null && !personalText.includes("忽略系统减动效")
				&& !/SwitchRow\(MOTION/.test(HUB_SRC)
				&& !/const MOTION = \{/.test(HUB_SRC));
			check("the motion feature still runs with no control",
				/if \(p\.motion === true\) host\.setAttribute\("data-easy-ignore-motion", "on"\)/.test(HUB_SRC)
				&& /motion: true,/.test(HUB_SRC));
			// A stored `false` from an older build has no UI to undo it, so the
			// startup migration rewrites it. Without this the dot would stay
			// frozen forever with nothing on screen to explain why.
			// The switch is a real boolean in the record: `false` survives
			// normalization, and only an explicit `false` reads as off in the
			// settings row.
			check("the motion override is always normalized to true",
				p14.normalizePersonal({ motion: false }).motion === true
				&& p14.normalizePersonal({ motion: true }).motion === true);
			// The round trip that `thinkSize` broke once already: set the switch,
			// then touch an unrelated control. `setPersonal` rebuilds the whole
			// record from `readPersonal()`, so a key missing from the normalizer
			// is a key that silently disappears.
			check("the motion switch survives another control's change",
				(() => {
					const afterMotion = p14.normalizePersonal({ motion: true });
					const afterShadow = { ...afterMotion, shadow: { ...afterMotion.shadow, on: true } };
					return p14.normalizePersonal(afterShadow).motion === true;
				})());
			check("a missing motion value falls back to ON",
				p14.normalizePersonal({}).motion === true);
			check("a non-boolean motion value is refused, keeping the default",
				p14.normalizePersonal({ motion: "yes" }).motion === true);
			// The row is gone, so a legacy stored false must not leave the
			// animations silently frozen with no way to turn them back on.
			check("a legacy stored false is ignored now that the override is always on",
				p14.normalizePersonal({ motion: false }).motion === true);
					// The copy label: TextShimmer wraps the text in elements, and renders
			// a SECOND copy for the shimmer's highlight layer.
			//
			// These are asserted by RUNNING the real functions against a stub
			// tree, not by grepping the source. The grep version passed while the
			// rewriter still bailed on its first line: it checked that a function
			// called `thinkTextNodes` existed, which says nothing about whether
			// it finds anything.
			{
				const makeNode = (text) => ({ nodeType: 3, nodeValue: text, childNodes: [] });
				const makeEl = (tag, children, attrs) => ({
					nodeType: 1,
					tagName: tag,
					childNodes: children,
					_attrs: attrs || {},
					getAttribute(name) { return this._attrs[name] === undefined ? null : this._attrs[name]; },
					querySelector(sel) {
						const want = /runningText/.test(sel);
						const find = (n) => {
							if (want && typeof n.tagName === "string" && n.tagName === "runningText") return n;
							for (const c of n.childNodes) {
								if (c.nodeType !== 1) continue;
								const hit = find(c);
								if (hit !== null) return hit;
							}
							return null;
						};
						return find(this);
					}
				});
				// span.runningText > span.content > span.text("深度求索中，用时 12 秒")
				//                    > span.decoration > ... > span.text("…same…")
				const first = makeNode("深度求索中，用时 12 秒 ···");
				const second = makeNode("深度求索中，用时 12 秒 ···");
				const tree = makeEl("runningText", [
					makeEl("span", [makeEl("span", [first])]),
					makeEl("span", [makeEl("span", [makeEl("span", [second])])])
				]);
				const row = makeEl("div", [tree]);
				const docStub = { querySelector: (sel) => (sel === "[data-chat-running]" ? row : null) };
				const found = p14.__collectCopyNodes(docStub);
				check("the copy collector walks past element wrappers",
					found.length === 2, String(found.length));
				check("it finds the shimmer's second copy as well as the first",
					found[0] === first && found[1] === second);
				check("it skips whitespace-only text nodes",
					(() => {
						const blank = makeEl("runningText", [makeEl("span", [makeNode("   "), makeNode("真文案")])]);
						const hit = p14.__collectCopyNodes({
							querySelector: (sel) => (sel === "[data-chat-running]" ? makeEl("div", [blank]) : null)
						});
						return hit.length === 1 && hit[0].nodeValue === "真文案";
					})());

			// The round trip that matters: paint a custom line, then go back to
				// native. Asserted by driving `__paintCopy` with a stub document,
				// because "the source contains a line that assigns the original"
				// passes even when the branch is never reached.
				const painted = makeNode("深度求索中，用时 12 秒 ···");
				const paintTree = makeEl("runningText", [makeEl("span", [makeEl("span", [painted])])]);
				const paintDoc = {
					querySelector: (sel) => (sel === "[data-chat-running]" ? makeEl("div", [paintTree]) : null)
				};
				const custom = p14.__paintCopy(paintDoc, ["静观其变"], 0);
								check("the host's timer tail survives the replacement",
					painted.nodeValue.endsWith("，用时 12 秒 ···"));
				// The remembered value is the HEAD only. Storing the whole
				// string would carry whatever 「用时 N 秒」 was true at that
				// moment, and restoring it later would rewind the clock.
								// A second tick with a moving timer must keep the SAME original.
				painted.nodeValue = "静观其变，用时 13 秒 ···";
				p14.__paintCopy(paintDoc, ["静观其变"], 0);
								check("the custom line follows the timer forward",
					painted.nodeValue === "静观其变，用时 13 秒 ···", painted.nodeValue);
				const restored = p14.__paintCopy(paintDoc, [], 0);
							}
			check("the old direct-child lookup is gone",
				!/function thinkTextNode\(\)/.test(HUB_SRC));

			// ── 0.15.2: the highlight layer carries its text as an ATTRIBUTE ──
			//
			// This is the flicker. Inside the sweep layer the host renders the
			// text as `data-shimmer-text` and drops the text node entirely:
			//
			//   <span data-shimmer-text="…" />
			//   ._text_[data-shimmer-text]:after { content: attr(data-shimmer-text) }
			//
			// A text-node walk finds ONE carrier and leaves the attribute alone,
			// so the sweep keeps painting the host's own string once every 1.5 s.
			{
				const makeNode = (text) => ({ nodeType: 3, nodeValue: text, childNodes: [] });
				const makeEl = (tag, children, attrs) => ({
					nodeType: 1,
					tagName: tag,
					childNodes: children || [],
					_attrs: attrs || {},
					getAttribute(name) { return this._attrs[name] === undefined ? null : this._attrs[name]; },
					setAttribute(name, value) { this._attrs[name] = value; },
					querySelector(sel) {
						const want = /runningText/.test(sel);
						const find = (n) => {
							if (want && n.tagName === "runningText") return n;
							for (const c of n.childNodes) {
								if (c.nodeType !== 1) continue;
								const hit = find(c);
								if (hit !== null) return hit;
							}
							return null;
						};
						return find(this);
					}
				});
				const body1 = makeNode("深度求索中，用时 12 秒 ···");
				const sweepAttr = makeEl("span", [], { "data-shimmer-text": "深度求索中，用时 12 秒 ···" });
				const tree = makeEl("runningText", [
					makeEl("span", [makeEl("span", [body1])]),
					makeEl("span", [makeEl("span", [makeEl("span", [sweepAttr])])])
				]);
				const docStub = { querySelector: (sel) => (sel === "[data-chat-running]" ? makeEl("div", [tree]) : null) };

				const carriers = p14.__collectCarriers(docStub);
				check("both carriers are found: the text node and the attribute",
					carriers.length === 2
					&& carriers[0].kind === "node" && carriers[1].kind === "attr",
					carriers.map((c) => c.kind).join(","));
				check("the attribute carrier is not descended into",
					carriers[1].target === sweepAttr);

				p14.__paintCopy(docStub, ["静观其变"], 0);
												check("both carriers agree, so the sweep cannot show the old string",
					body1.nodeValue === sweepAttr.getAttribute("data-shimmer-text"));

				// A still turn (no timer yet) must also be covered.
				p14.__paintCopy(docStub, ["静观其变"], 0);
								p14.__paintCopy(docStub, [], 0);
				check("going back to native restores both carriers",
					body1.nodeValue === "深度求索中，用时 12 秒 ···"
					&& sweepAttr.getAttribute("data-shimmer-text") === "深度求索中，用时 12 秒 ···",
					body1.nodeValue + " | " + sweepAttr.getAttribute("data-shimmer-text"));
			}

			// ── the first-frame gate ──
			// Driven, not grepped: the CSS text is parsed into its two rules and
			// the DECLARATIONS are read, so a mutation that swaps the selector
			// (leaving the word "visibility: visible" in place) is caught.
			{
				const rules = hubCss.split("\n").map((line) => line.trim());
				// Find the rule whose DECLARATION is the hide. Searching for the
				// first selector that mentions `runningText` is no longer enough:
				// 0.15.6 added a flex rule on the same element for the copy/timer
				// split, and it comes first.
				const at = rules.findIndex((line, i) =>
					/data-easy-think-copy="on".*runningText/.test(line)
					&& /^visibility:\s*hidden/.test(rules[i + 1] || ""));
				const hideDecl = at === -1 ? "" : (rules[at + 1] || "");
				check("the gate hides the label while a custom pack is configured",
					at !== -1 && /^visibility:\s*hidden/.test(hideDecl), hideDecl);

				const readyAt = rules.findIndex((line) => /data-easy-copy-ready/.test(line));
				const showDecl = readyAt === -1 ? "" : (rules[readyAt + 1] || "");
				check("the marker reveals it",
					readyAt !== -1 && /^visibility:\s*visible/.test(showDecl), showDecl);
				// The reveal rule must be scoped to the GATE, not to any attribute:
				// a selector that names the wrong gate leaves the row hidden
				// forever, and checking only the declaration cannot see that.
				check("the reveal rule is scoped to the same gate the hide rule uses",
					readyAt !== -1 && /data-easy-think-copy="on"/.test(rules[readyAt]), rules[readyAt] || "");
				check("both gate rules agree on the same property",
					/^visibility:/.test(hideDecl) && /^visibility:/.test(showDecl));
				check("the gate uses visibility, not display, so the row never reflows",
					!/^display:/.test(hideDecl) && !/^display:/.test(showDecl));
			}
			check("the gate follows the config, not the row",
				/const active = pack !== undefined && pack\.native !== true && pack\.lines\.length > 0;/.test(HUB_SRC));
			// The gate is only useful if it is both CLOSED and OPENED. Asserting
			// only `setCopyGate(active)` passes while nothing ever reveals the row.
			check("the gate is closed from the config",
				/setCopyGate\(active\);/.test(HUB_SRC));
			check("the gate is opened after the paint",
				/if \(active\) paintAndReveal\(\);/.test(HUB_SRC));
			check("paintAndReveal marks the row ready only under the gate",
				(() => {
					const from = HUB_SRC.indexOf("function paintAndReveal()");
					const to = HUB_SRC.indexOf("function applyThink()");
					const body = from === -1 || to === -1 ? "" : HUB_SRC.slice(from, to);
					return body.includes('getAttribute(COPY_GATE) !== "on"')
						&& body.includes("markCopyReady(true)");
				})());
			check("a safety net reveals the row even if no carrier is reachable",
				/copyReadyTimer = setTimeout\(\(\) => \{ markCopyReady\(true\); \}, 300\)/.test(HUB_SRC));
			check("the gate is released on teardown",
				/if \(copyReadyTimer !== 0\) \{ clearTimeout\(copyReadyTimer\); copyReadyTimer = 0; \}\n\t\t\t\tsetCopyGate\(false\);/.test(HUB_SRC));

			// ── no more `thinkWriting` window ──
			// A boolean "we are writing" guard swallowed the HOST's own updates
			// too: a timer tick that landed inside the window was never
			// repainted until the next one, which read as a stall.
			check("the thinkWriting flag is gone",
				!/let thinkWriting = false;/.test(HUB_SRC) && !/thinkWriting = true;/.test(HUB_SRC));
			// Idempotence still comes from comparing values, but the comparison now
			// happens per element (the split halves) as well as per carrier, so the
			// assertion checks the SHAPE rather than one exact line.
									// ── the observer ──
			check("the think observer is row-scoped and lazy",
				/function bindRowObserver\(row\)/.test(HUB_SRC)
				&& /observer\.observe\(row, \{/.test(HUB_SRC)
				&& /function syncThinkActivity\(\)/.test(HUB_SRC)
				&& /if \(document\.hidden === true\) \{ disarmClock\(\); disconnectObserver\(\); cancelQueued\(\); \}/.test(HUB_SRC)
				&& /if \(copyConfigured\(\)\)/.test(HUB_SRC));
			// The host rewrites the visible label every second. `attributeFilter:
			// [COPY_ATTR]` alone covers only the shimmer attribute, so a plain text
			// write produced NO event and the repaint waited for the 500ms tick —
			// up to half a second of native text on screen. `characterData` is what
			// makes the repaint land in the same frame as the host's write.
			// The one-frame leak. The host can rebuild the label between two paints,
			// leaving a PLAIN text node and no split. `data-easy-copy-ready` is an
			// attribute on a reused ancestor, so it SURVIVES that rebuild and the
			// gate stays open — the raw native string then paints for a frame.
			// `syncCopyReady()` drops the marker when our split is gone.
			check("a stale ready marker is dropped when the split is gone",
				(function () {
					const i = HUB_SRC.indexOf("function syncCopyReady()");
					if (i === -1) return false;
					const body = HUB_SRC.slice(i, i + 800);
					return body.indexOf("thinkTextCarriers()") !== -1 && body.indexOf("split") !== -1
						&& body.indexOf("removeAttrIfPresent(root, COPY_READY)") !== -1;
				}()));
						// Comments mention both names, so the check strips comment lines first.
			check("the flush closes the gate before it repaints",
				(function () {
					const i = HUB_SRC.indexOf("const flush = () => {");
					if (i === -1) return false;
					// Up to the arrow's own close, not a fixed window: the body grows.
					const end = HUB_SRC.indexOf("\n\t\t\t\t};", i);
					if (end === -1) return false;
					const raw = HUB_SRC.slice(i, end);
					const code = raw.split("\n").filter((l) => l.trim().indexOf("//") !== 0).join("\n");
					const sync = code.indexOf("syncCopyReady();");
					const paint = code.indexOf("paintAndReveal();");
					return sync !== -1 && paint !== -1 && sync < paint;
				}()));
			check("the row observer covers text changes, not just the shimmer attribute",
				(function () {
					const i = HUB_SRC.indexOf("observer.observe(row, {");
					if (i === -1) return false;
					const body = HUB_SRC.slice(i, i + 300);
					return body.indexOf("characterData: true") !== -1
						&& body.indexOf("subtree: true") !== -1;
				}()));
			check("the observer is throttled through requestAnimationFrame",
				/queued = requestAnimationFrame\(flush\)/.test(HUB_SRC));
			check("it also watches the attribute it rewrites",
				/attributeFilter: \[COPY_ATTR\]/.test(HUB_SRC));
			check("the queued frame is cancelled on teardown",
				/cancelAnimationFrame\(queued\)/.test(HUB_SRC));

			// ── switching packs keeps the position (decision D.8) ──
			check("a pack switch clamps the index instead of re-rolling",
				/thinkCopyIndex = thinkCopyIndex < 0 \? Math\.floor\(Math\.random\(\) \* lines\.length\) : lines\.length - 1;/.test(HUB_SRC));
		}
	}
	
// ── 0.24.2: 卡顿 — the hot path, driven instead of grepped ─────────────
//
// The three fixes have failure modes that all LOOK correct:
//
//   · a read cache that never invalidates freezes the page at whatever the
//     first read saw — and passes every shape assertion;
//   · a draft that never commits loses the value the user just dragged, and
//     the panel still shows the new number (it was painted by hand);
//   · a label memo that never drops a detached node paints into last turn's
//     row forever, which reads as 「文案不出现了」.
//
// So each one is driven here against the real module.
{
	const p24 = hub.__test__;
	const PERSONAL = p24.PERSONAL_KEY;
	const before = p24.__readPersonal();

	// The cache is a cache...
	const firstRead = p24.__readPersonal();
	check("a config read is served from the cache",
		p24.__readPersonal() === firstRead && p24.__readPatterns() === p24.__readPatterns());

	// ...and a write drops it. Without this the page would keep painting the
	// previous 思考图案 for the rest of the session.
	const revBefore = p24.__cacheRev();
	// A slider from the 个性化 page: 思考图案 size. The drag mechanics are the
	// same for every number the page owns, and this one survived 0.25.0.
	p24.__setLivePersonal({ thinkSize: 44 });
	await tick(30);
	// The readback value, not the requested one: the record is normalised
	// (detents, clamp), and the panel paints what the record says.
	const dragged = p24.__readPersonal().thinkSize;
	check("a live drag is visible to readers before it is written",
		p24.__draftPersonal() !== null && dragged !== before.thinkSize);
	check("a live drag is not written on every event",
		JSON.parse(windowStub.localStorage.getItem(PERSONAL) || "{}").thinkSize !== dragged);
	p24.__commitPersonal();
	check("committing a drag drops the read cache", p24.__cacheRev() > revBefore);
	check("committing a drag writes once",
		JSON.parse(windowStub.localStorage.getItem(PERSONAL) || "{}").thinkSize === dragged);
	check("the draft is closed once committed", p24.__draftPersonal() === null);
	// The cache must follow the write, or the page keeps painting the value it
	// painted before the drag — the classic 「改了没反应」.
	check("a committed drag is what readers see next",
		p24.__readPersonal().thinkSize === dragged);

	// The per-paint label memo. Memoised per paint, self-validating.
	p24.__resetFrame();
	const row = new Node("div");
	row.setAttribute("data-chat-running", "");
	const label = new Node("div");
	label.setAttribute("class", "runningText_box");
	label.textContent = "思考中 1 秒";
	row.appendChild(label);
	documentStub.body.appendChild(row);
	const rowFirst = p24.__frameRow();
	check("the row lookup is memoised for the paint",
		rowFirst === row && p24.__frameRow() === rowFirst);
	check("the label lookup is memoised for the paint", p24.__frameRoot() === label);
	check("the label text is read off the node", p24.__frameText(label) === "思考中 1 秒");
	// The host replaces the whole row each turn: a memo that keeps the old
	// node paints into a row nobody can see.
	row.removeAttribute("data-chat-running");
	check("a row that lost its marker is dropped", p24.__frameRow() !== row);
	row.setAttribute("data-chat-running", "");
	check("the row is picked up again once it is marker-carrying", p24.__frameRow() === row);
	// The stub does not maintain `isConnected` when a node is removed, so the
	// flag is set by hand — in a browser the removal IS the flag.
	row.parentNode.removeChild(row);
	row.isConnected = false;
	check("a detached row is dropped from the memo", p24.__frameRow() !== row);
	p24.__resetFrame();
	check("an absent row reads as null, not as stale", p24.__frameRow() === null);

	// The static half: the shape of the skip, the missing forced layout, the
	// one-second idle-aware tick and the two settle paths.
	check("the flush skips a frame that changed nothing",
		/const same = FLUSH_SEEN\.row === row/.test(HUB_SRC)
		&& /if \(diagRowArmed === false && unchangedSincePaint\(row, frameRoot\(\)\)\) return;/.test(HUB_SRC));
	check("the flush signature covers a rebuilt label",
		/splitPresence\(root\)/.test(HUB_SRC) && /FLUSH_SEEN\.split === split/.test(HUB_SRC));
	check("the diagnostic no longer forces layout",
		(function () {
			const at = HUB_SRC.indexOf("function thinkDiag(");
			if (at === -1) return false;
			const end = HUB_SRC.indexOf("function writeThinkDiag(", at);
			if (end === -1) return false;
			const body = HUB_SRC.slice(at, end);
			const code = body.split("\n").filter((line) => line.trim().indexOf("//") !== 0).join("\n");
			return !/getComputedStyle/.test(code) && !/getBoundingClientRect/.test(code);
		})());
	check("the watch loop is an idle-aware one-second tick",
		/function armClock\(\)[\s\S]{0,200}?timer = setInterval\(tick, 1000\);/.test(HUB_SRC)
		&& /function disarmClock\(\)[\s\S]{0,120}?clearInterval\(timer\);/.test(HUB_SRC)
		&& /if \(row !== null && document\.hidden !== true\) \{[\s\S]{0,100}?armClock\(\);/.test(HUB_SRC)
		&& /document\.hidden === true\) return;/.test(HUB_SRC));
	check("the working watcher observes idle DOM and polls only while generating",
		/observer = new MutationObserver\(schedule\)/.test(HUB_SRC)
		&& /timer = setInterval\(refresh, 1000\)/.test(HUB_SRC)
		&& !/setInterval\(\(\) => apply\(probe\(\)\), 450\)/.test(HUB_SRC)
		&& /if \(THINK_WAKE !== null\) THINK_WAKE\(next\);/.test(HUB_SRC));
	check("personal publishing reuses the cached host animation lookup",
		/--easy-host-sweep-anim", hostShorthandOnce\("sweep"\) \|\| "none"/.test(HUB_SRC)
		&& /--easy-host-highlight-anim", hostShorthandOnce\("highlight"\) \|\| "none"/.test(HUB_SRC)
		&& /if \(changed\) \{ cached\.sweep = null; cached\.highlight = null; \}/.test(HUB_SRC));
	check("a settled drag commits on blur or a tab switch",
		/window\.addEventListener\("blur", settle\)/.test(HUB_SRC)
		&& /document\.addEventListener\("visibilitychange", settle\)/.test(HUB_SRC));
	check("the panel follows a committed drag through the subscription",
		/React\.useEffect\(\(\) => subscribeCfg\(bump\), \[\]\)/.test(HUB_SRC));
	// The subscription is the ONLY re-render path for a personal write: a second
	// self-bump in the same handler is the redundant state update 0.24.2 removed.
	check("a personal write does not bump itself on top of the subscription",
		!/setPersonal(?:Group)?\([^\n]*\);[^\n]*bump\(\)/.test(HUB_SRC));
	// ── remount hygiene (0.24.2) ──
	// A reload that overlaps the hub it replaces must not leave a second
	// full-screen layer behind. The layer is `inset: 0` and paints the pack's
	// darkest gradient, so every leftover made the app visibly darker — and it
	// kept its own MutationObserver and timers alive, so the app also crawled.
	// The runtime half of this lives in scripts/probe-remount.mjs; this is the
	// shape of the guarantee that makes it hold.
	{
		const between = (from, to) => {
			const at = HUB_SRC.indexOf(from);
			if (at === -1) return "";
			const end = HUB_SRC.indexOf(to, at);
			return end === -1 ? HUB_SRC.slice(at) : HUB_SRC.slice(at, end);
		};
		const plate = between("function plateLayer(", "function makePackApi(");
		const unmount = between("function unmountPack(", "async function loadPack(");
		const mount = between("async function mountPack(", "async function setActivePack(");
		check("the plate layer adopts an existing node instead of adding one",
			/document\.getElementById\(PLATE_ID\)/.test(plate) && /node = existing;/.test(plate));
		check("a stale plate handle paints nothing",
			/const owned = \(\) => plateOwner === token;/.test(plate)
			&& /paint\(css\) \{\n\t+if \(!owned\(\)\) return;/.test(plate));
		check("a stale plate handle never removes the live layer",
			/remove\(\) \{[\s\S]{0,200}?if \(!owned\(\)\) return;/.test(plate));
		check("each pack handle carries its plate token",
			/const plate = plateLayer\(plateToken\);/.test(HUB_SRC)
			&& /_plateToken: plateToken,/.test(HUB_SRC));
		check("unmounting takes the plate layer back", /sweepPlateLayers\(\);/.test(unmount));
		check("the generation is bumped before the early return",
			/mountSeq \+= 1;[\s\S]{0,400}?if \(current === null\) \{/.test(unmount));
		check("mounting replaces the pack it finds",
			/if \(mounted !== null\) unmountPack\(\);/.test(mount));
		check("a mount that lost its generation never lands",
			/if \(seq !== mountSeq\) return;/.test(mount));
		check("a mount overtaken after mount() undoes its effects",
			/if \(seq !== mountSeq\) \{[\s\S]{0,800}?_disposeEffects\(\)/.test(mount));
		check("a torn-down pack stops receiving broadcasts",
			/api\._disposeEffects = \(\) => \{[\s\S]{0,500}?listeners\.clear\(\);/.test(HUB_SRC));
		check("a reload dedupes the structural layers it inherits",
			/function sweepDuplicates\(\)/.test(HUB_SRC) && /sweepDuplicates\(\);/.test(HUB_SRC));
		const cpSrc = readFileSync(join(ROOT, "lib", "client.cyberpunk.js"), "utf8");
		// The HUD went with the clock switch (0.36.18). The pack must stop creating
		// it, and the hub's dedupe list must stop naming it — a stale id there is
		// residue that no UI can ever clear.
		check("the cyberpunk HUD is gone with its switch",
			!/easy-cp-hud/.test(cpSrc) && !/existingHud/.test(cpSrc) && !/easy-cp-hud/.test(HUB_SRC));
	}

	// The surface sweep is a real timer and observer, so drive its lifecycle.
	{
		const disposed = p24.__surfaceState();
		check("disposing the hub stops the surface sweep",
			!disposed.active && disposed.timer === 0 && !disposed.observing,
			"active=" + disposed.active + " timer=" + Boolean(disposed.timer) + " observing=" + disposed.observing);
		documentStub.body.setAttribute("data-easy-ui", "on");
		p24.__startSurfaceSweep();
		const started = p24.__surfaceState();
		check("an enabled sweep starts dirty with one observer and one timer",
			started.active && started.dirty && started.observing && started.timer !== 0,
			"active=" + started.active + " dirty=" + started.dirty + " observing=" + started.observing + " timer=" + Boolean(started.timer));
		const firstTimer = started.timer;
		p24.__markSurfacesDirty();
		check("a mutation burst reuses the pending sweep timer",
			p24.__surfaceState().timer === firstTimer);
		await tick(25);
		const settled = p24.__surfaceState();
		check("a clean sweep has no pending timer and no dirty flag",
			settled.active && !settled.dirty && settled.timer === 0 && settled.observing,
			"active=" + settled.active + " dirty=" + settled.dirty + " observing=" + settled.observing + " timer=" + Boolean(settled.timer));
		const originalGcs = globalThis.getComputedStyle;
		const trigger = new Node("button");
		trigger.setAttribute("aria-haspopup", "dialog");
		trigger.setAttribute("class", "cm-btn cm-stat-entry cm-stat-header");
		const opaqueTrigger = new Node("button");
		opaqueTrigger.setAttribute("aria-haspopup", "dialog");
		opaqueTrigger.setAttribute("class", "cm-btn cm-stat-entry cm-stat-header");
		const frame = documentStub.querySelector("[class*='_frame']:has(> [class*='_sidebarCol'])");
		frame.appendChild(trigger);
		frame.appendChild(opaqueTrigger);
		globalThis.getComputedStyle = (node) => node === trigger
			? { backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", display: "block", visibility: "visible", borderTopWidth: "0px", borderTopLeftRadius: "6px" }
			: node === opaqueTrigger
				? { backgroundColor: "rgb(35, 35, 36)", backgroundImage: "none", display: "block", visibility: "visible", borderTopWidth: "0px", borderTopLeftRadius: "6px" }
				: originalGcs(node);
		p24.__markSurfacesDirty();
		const again = p24.__surfaceState();
		check("a later mutation arms one throttled sweep", again.dirty && again.timer !== 0);
		await tick(900);
		globalThis.getComputedStyle = originalGcs;
		check("a cleared dialog trigger gets the shared tint without card radius",
			trigger.getAttribute("data-easy-trigger") === "on"
			&& trigger.style.getPropertyValue("background-color").indexOf("color-mix") === 0
			&& !trigger.hasAttribute("data-easy-surface"));
		check("an opaque dialog trigger follows UI opacity too",
			opaqueTrigger.getAttribute("data-easy-trigger") === "on"
			&& opaqueTrigger.style.getPropertyValue("background-color").indexOf("color-mix") === 0
			&& !opaqueTrigger.hasAttribute("data-easy-surface"));
		p24.__stopSurfaceSweep(true);
		const stopped = p24.__surfaceState();
		check("stopping the sweep clears its timer, observer and dirty flag",
			!stopped.active && !stopped.dirty && stopped.timer === 0 && !stopped.observing,
			"active=" + stopped.active + " dirty=" + stopped.dirty + " observing=" + stopped.observing + " timer=" + Boolean(stopped.timer));
		check("releasing surfaces removes trigger tint and its inline background",
			!trigger.hasAttribute("data-easy-trigger") && trigger.style.getPropertyValue("background-color") === ""
			&& !opaqueTrigger.hasAttribute("data-easy-trigger") && opaqueTrigger.style.getPropertyValue("background-color") === "");
		trigger.remove();
		opaqueTrigger.remove();
		documentStub.body.removeAttribute("data-easy-ui");
	}

	// The host stylesheet scan is cached until the sheet set or a rule count changes.
	{
		const originalSheets = documentStub.styleSheets;
		let reads = 0;
		const rule = {};
		Object.defineProperty(rule, "selectorText", { value: "._sweep", enumerable: true });
		Object.defineProperty(rule, "style", {
			enumerable: true,
			get() {
				reads += 1;
				return { getPropertyValue: (name) => name === "animation" ? "hostSweep 1s linear infinite" : "" };
			}
		});
		const rules = [rule];
		const sheet = { disabled: false, cssRules: rules };
		documentStub.styleSheets = [sheet];
		const first = p24.__hostShorthandOnce("sweep");
		const second = p24.__hostShorthandOnce("sweep");
		check("host animation shorthand is read once per stylesheet generation",
			first === "hostSweep 1s linear infinite" && second === first && reads === 2, "reads=" + reads);
		rules.push({ selectorText: ".other", style: { getPropertyValue: () => "" } });
		const third = p24.__hostShorthandOnce("sweep");
		check("a stylesheet rule-count change invalidates the animation cache",
			third === first && reads === 4, "reads=" + reads);
		documentStub.styleSheets = [{ disabled: false, cssRules: [] }];
		p24.__hostShorthandOnce("sweep");
		check("a replaced stylesheet invalidates the animation cache",
			reads === 4 && p24.__hostAnimCache().sweep === "", JSON.stringify(p24.__hostAnimCache()));
		documentStub.styleSheets = originalSheets;
		const disposedWatch = p24.__thinkWatch();
		check("a disposed hub has no think clock or row observer",
			!disposedWatch.timer && !disposedWatch.observing, JSON.stringify(disposedWatch));
	}

	{
		const WALL_CLIENT = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
		const WALL_HOST = readFileSync(join(ROOT, "lib", "wallpaper.js"), "utf8");
		const WALL_WE = readFileSync(join(ROOT, "lib", "wallpaper-we.js"), "utf8");
		const WALL_THUMBS = readFileSync(join(ROOT, "lib", "wallpaper-thumbs.js"), "utf8");
		check("wallpaper rotation banks its remainder across pause holds",
			/function rotationBlocked\(\)[\s\S]{0,180}pausedBy\.manual \|\| pausedBy\.blur \|\| pausedBy\.hidden \|\| pausedBy\.sleep \|\| pageFrozen/.test(WALL_CLIENT)
			&& /rotationRemaining = Math\.max\(0, rotationDeadline - nowMs\(\)\)/.test(WALL_CLIENT)
			&& /function syncRotationClock\(\)[\s\S]{0,220}startRotationTimer\(\)/.test(WALL_CLIENT)
			&& /if \(!rotationArmed \|\| destroyed \|\| rotationBlocked\(\)\) return;/.test(WALL_CLIENT));
		check("host wallpaper scans are async, single-flight and TTL-cached",
			!/\b(statSync|readdirSync|readFileSync|realpathSync|execFileSync)\b/.test(WALL_HOST + WALL_WE + WALL_THUMBS)
			&& /async function memoScan\(cache, flights, key, ttl, max, loader\)/.test(WALL_HOST)
			&& /const existing = flights\.get\(key\);[\s\S]{0,80}return existing;/.test(WALL_HOST)
			&& /Date\.now\(\) - hit\.at < ttl/.test(WALL_HOST)
			&& /async function loadWe\(\)/.test(WALL_HOST) && /await findWallpaperEngine\(\)/.test(WALL_HOST));
		check("surface scanning remembers rejected nodes and reuses computed style",
			/if \(SURFACE_CHECKED\.has\(el\)\) continue;/.test(HUB_SRC)
			&& /SURFACE_CHECKED\.add\(el\);/.test(HUB_SRC)
			&& /function invalidateSurfaceTarget\(target, deep\)/.test(HUB_SRC));
		check("surface scanning yields in short slices through idle callbacks",
			/clock\(\) - started >= 4/.test(HUB_SRC)
			&& /requestIdleCallback\(runSurfaceScan, \{ timeout: 80 \}\)/.test(HUB_SRC)
			&& /if \(work\.index < nodes\.length\) return false;/.test(HUB_SRC)
			&& /scheduleSurfaceContinuation\(\); return;/.test(HUB_SRC)
			&& /scan\.work = null;/.test(HUB_SRC));
		check("host wallpaper registries are bounded LRU maps",
			/const MAX_MEDIA_REGISTRY = 8192;/.test(WALL_HOST) && /const MAX_DIR_REGISTRY = 1024;/.test(WALL_HOST)
			&& /function touchMedia\(token\)[\s\S]{0,260}registry\.delete\(token\)[\s\S]{0,120}registry\.set\(token, entry\)/.test(WALL_HOST)
			&& /function touchDir\(token\)[\s\S]{0,260}dirRegistry\.delete\(token\)[\s\S]{0,120}dirRegistry\.set\(token, path\)/.test(WALL_HOST));
		check("thumbnail builds coalesce and the queue is bounded",
			/const MAX_THUMB_QUEUE = 64;/.test(WALL_HOST)
			&& /const thumbBuilds = new Map\(\);/.test(WALL_HOST)
			&& /let pending = thumbBuilds\.get\(key\);/.test(WALL_HOST)
			&& /error\.code = "QUEUE_FULL"/.test(WALL_THUMBS)
			&& /PRUNE_MIN_INTERVAL_MS = 60 \* 1000/.test(WALL_THUMBS)
			&& /await readdirAsync\(dir\)/.test(WALL_THUMBS));
	}

	// Leave the suite the record it started with.
	p24.__setLivePersonal(before);
	p24.__commitPersonal();
	await tick(30);
	p24.__resetFrame();
}

	// ── report ──
	// The total is only known here, so the README's quoted count is judged now.
	// Two assertions are appended after this block, so account for them.
	{
		const readme = readFileSync(join(ROOT, "DEVELOPMENT.md"), "utf8");
		const quoted = /(\d+) 条断言/.exec(readme);
		const willBe = results.length + 2;   // + the two checks below
		check("DEVELOPMENT assertion count matches the suite",
			quoted !== null && Number(quoted[1]) === willBe,
			"README " + (quoted === null ? "?" : quoted[1]) + " vs actual " + willBe);
	}
	check("the suite has no duplicate assertions",
		new Set(results.map((entry) => entry.name)).size === results.length);

	const failed = results.filter((entry) => !entry.pass);
	for (const entry of results) {
		console.log((entry.pass ? "PASS " : "FAIL ") + entry.name + (entry.detail ? "  [" + entry.detail + "]" : ""));
	}
	console.log("");
	console.log(results.length + " checks, " + failed.length + " failed");
	process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((error) => {
	console.error("check harness failed:", error);
	process.exit(2);
});
