// Dump the design-bearing declarations for every slot of a pack, in slot order.
// This is the evidence behind the comparison table: each row quotes what the
// generated chunk actually paints, not a paraphrase.
//
//   node tools/slot-dump.mjs out/client.qingxiao.js

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";

const path = process.argv[2];
if (path === undefined) {
	console.error("usage: node tools/slot-dump.mjs <chunk.js>");
	process.exit(2);
}

let entry = null;
let sheet = "";
const stub = {
	createElement: (tag) => {
		const node = {
			attrs: new Map(), style: {}, _text: "",
			setAttribute(n, v) { this.attrs.set(n, String(v)); },
			getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; },
			hasAttribute(n) { return this.attrs.has(n); },
			removeAttribute(n) { this.attrs.delete(n); },
			appendChild() {}, remove() {},
			get id() { return this.getAttribute("id") || ""; },
			set id(v) { this.setAttribute("id", v); }
		};
		Object.defineProperty(node, "textContent", {
			get() { return this._text; },
			set(v) {
				this._text = String(v);
				if (String(tag).toUpperCase() === "STYLE" && String(v).includes("--easy-ink")) sheet = String(v);
			}
		});
		return node;
	},
	head: { appendChild() {} },
	documentElement: { style: {}, appendChild() {} },
	body: { hasAttribute: () => false, setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {}, contains: () => false } },
	getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], title: ""
};
const sandbox = {
	window: { __ModuleLoader__: { load(d) { entry = d; } }, document: stub },
	document: stub,
	MutationObserver: class { observe() {} disconnect() {} },
	setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
	console
};
vm.runInNewContext(readFileSync(resolve(path), "utf8"), sandbox, { filename: path });
const pack = entry.factory(() => { throw new Error("no require"); });

const state = {};
for (const t of pack.toggles || []) state[t.key] = t.def;
const values = {};
for (const s of pack.sliders || []) values[s.key] = s.def;
for (const f of pack.fields || []) values[f.key] = f.def;

const api = {
	id: pack.id, get: (k) => state[k] === true, set: (k, v) => { state[k] = v === true; },
	value: (k) => values[k], setValue: (k, kind, v) => { values[k] = v; },
	guard: (k, sel) => {
		const guard = 'body[data-easy-pack="' + pack.id + '"]:not(.easy-off-' + k + ')';
		return String(sel).split(",").map((part) => {
			const b = part.trim();
			if (b === "") return "";
			const bodyLead = b === "body" || /^body[\s.:>+~[]/.test(b);
			return bodyLead ? guard + b.slice(4) : guard + " " + b;
		}).filter(Boolean).join(", ");
	},
	plate: () => {}, clearPlate: () => {}, subscribe: () => () => {},
	effect: (fn) => fn(), notify: () => {}, isActive: () => true, working: () => false
};
pack.mount(api, null);

console.log("pack: " + pack.id + " (" + pack.name + ")");
console.log("");

for (const t of pack.toggles || []) {
	const bodies = [];
	const re = new RegExp('\\.easy-off-' + t.key + '\\)\\s*([^{]*)\\{([^}]*)\\}', "g");
	let m;
	while ((m = re.exec(sheet)) !== null) bodies.push({ sel: m[1].trim(), body: m[2].replace(/\s+/g, " ").trim() });
	if (bodies.length === 0) {
		console.log("── " + t.key + " (" + t.label + ")  [no CSS rule — JS-driven]");
		continue;
	}
	console.log("── " + t.key + " (" + t.label + ")");
	for (const b of bodies) {
		// Print only the design-bearing declarations, trimmed.
		const keep = [];
		const grab = (re2) => { const mm = re2.exec(b.body); if (mm !== null) keep.push(mm[0].trim()); };
		grab(/animation:[^;]+/);
		grab(/clip-path:[^;]+/);
		grab(/box-shadow:[^;]+/);
		grab(/text-shadow:[^;]+/);
		grab(/border-left:[^;]+/);
		grab(/background:[^;]+/);
		grab(/border-radius:[^;]+/);
		grab(/font-size:[^;]+/);
		grab(/letter-spacing:[^;]+/);
		grab(/line-height:[^;]+/);
		grab(/padding:[^;]+/);
		grab(/width:\s*\d+px[^;]*/);
		grab(/opacity:[^;]+/);
		console.log("   " + b.sel.slice(-52).padEnd(52) + " | " + keep.join(" ; ").slice(0, 190));
	}
}
