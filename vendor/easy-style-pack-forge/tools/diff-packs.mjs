// Compare two packs feature by feature, straight from their generated CSS.
//
// The point is to answer "are these two the same design with different colours?"
// with evidence rather than impression. For each of the 23 slots it extracts the
// declarations that carry the *design* (motion curve, duration, geometry, edge
// treatment) and reports where the two agree and where they differ.
//
//   node tools/diff-packs.mjs out/client.qingxiao.js out/client.frostcrown.js

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";

function loadPack(path) {
	let captured = null;
	const sandbox = {
		window: { __ModuleLoader__: { load(def) { captured = def; } } },
		document: {
			createElement: () => ({ setAttribute() {}, appendChild() {}, remove() {}, style: {}, textContent: "" }),
			head: { appendChild() {} },
			documentElement: { appendChild() {} },
			body: { hasAttribute: () => false, setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } },
			getElementById: () => null,
			querySelector: () => null,
			querySelectorAll: () => [],
			title: ""
		},
		MutationObserver: class { observe() {} disconnect() {} },
		setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
		console
	};
	vm.runInNewContext(readFileSync(resolve(path), "utf8"), sandbox, { filename: path });
	if (captured === null) throw new Error("could not load " + path);

	// Capture the identity sheet by driving mount() with a stub document.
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
		getElementById: () => null,
		querySelector: () => null,
		querySelectorAll: () => [],
		title: ""
	};
	const sandbox2 = {
		window: { __ModuleLoader__: { load(d) { captured = d; } }, document: stub },
		document: stub,
		MutationObserver: class { observe() {} disconnect() {} },
		setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
		console
	};
	let entry = null;
	vm.runInNewContext(readFileSync(resolve(path), "utf8"), { ...sandbox2, window: { __ModuleLoader__: { load(d) { entry = d; } } } }, { filename: path });
	const pack = entry.factory(() => { throw new Error("no require"); });

	const state = {};
	for (const t of pack.toggles || []) state[t.key] = t.def;
	const values = {};
	for (const s of pack.sliders || []) values[s.key] = s.def;
	for (const f of pack.fields || []) values[f.key] = f.def;

	const api = {
		id: pack.id,
		get: (k) => state[k] === true,
		set: (k, v) => { state[k] = v === true; },
		value: (k) => values[k],
		setValue: (k, kind, v) => { values[k] = v; },
		guard: (k, sel) => {
			const guard = 'body[data-easy-pack="' + pack.id + '"]:not(.easy-off-' + k + ')';
			return String(sel).split(",").map((part) => {
				const b = part.trim();
				if (b === "") return "";
				const bodyLead = b === "body" || /^body[\s.:>+~[]/.test(b);
				return bodyLead ? guard + b.slice(4) : guard + " " + b;
			}).filter(Boolean).join(", ");
		},
		plate: () => {}, clearPlate: () => {},
		subscribe: () => () => {}, effect: (fn) => fn(), notify: () => {},
		isActive: () => true, working: () => false
	};
	pack.mount(api, null);
	return { pack, sheet };
}

// Pull the design-bearing declarations out of a rule body.
function designBits(body) {
	const out = [];
	const grab = (re, label) => {
		const m = re.exec(body);
		if (m !== null) out.push(label + "=" + m[1].trim());
	};
	grab(/animation:\s*([^;]+)/, "anim");
	grab(/clip-path:\s*([^;]+)/, "clip");
	grab(/border-radius:\s*([^;]+)/, "radius");
	grab(/font-family:\s*([^;]+)/, "font");
	grab(/letter-spacing:\s*([^;]+)/, "track");
	grab(/font-size:\s*([^;]+)/, "size");
	grab(/background:\s*(conic|radial|linear|repeating)[^;]*/, "bgkind");
	// Whether a rule paints a coloured bloom at all is a *design* fact, not a
	// colour fact: `box-shadow: none` versus `box-shadow: 0 0 6px …` is the
	// difference between a lit filament and a solid crystal edge.
	out.push("glow=" + (/box-shadow:\s*none/.test(body) ? "none" : /box-shadow:/.test(body) ? "lit" : "-"));
	out.push("shadow=" + (/text-shadow:\s*0 0 2px/.test(body) ? "tight"
		: /text-shadow:\s*0 0 1[2-9]px/.test(body) ? "wide" : /text-shadow:/.test(body) ? "other" : "none"));
	return out;
}

function slotBodies(sheet, key) {
	const bodies = [];
	const re = new RegExp('\\.easy-off-' + key + '\\)\\s*([^{]*)\\{([^}]*)\\}', "g");
	let m;
	while ((m = re.exec(sheet)) !== null) bodies.push({ sel: m[1].trim(), body: m[2] });
	return bodies;
}

const [, , pathA, pathB] = process.argv;
if (pathA === undefined || pathB === undefined) {
	console.error("usage: node tools/diff-packs.mjs <a.js> <b.js>");
	process.exit(2);
}

const A = loadPack(pathA);
const B = loadPack(pathB);

console.log("A = " + A.pack.id + " (" + A.pack.name + ")");
console.log("B = " + B.pack.id + " (" + B.pack.name + ")");
console.log("");

const keysA = (A.pack.toggles || []).map((t) => t.key);
const keysB = (B.pack.toggles || []).map((t) => t.key);

let same = 0;
let differ = 0;
const identical = [];

for (let i = 0; i < Math.max(keysA.length, keysB.length); i += 1) {
	const ka = keysA[i];
	const kb = keysB[i];
	const bitsA = ka === undefined ? [] : slotBodies(A.sheet, ka).flatMap((r) => designBits(r.body));
	const bitsB = kb === undefined ? [] : slotBodies(B.sheet, kb).flatMap((r) => designBits(r.body));

	// Compare the design-bearing bits only: `anim` and `clip` are what a user
	// perceives; colours are deliberately excluded (that is the whole question).
	const pick = (bits, label) => bits.filter((b) => b.startsWith(label + "=")).map((b) => b.slice(label.length + 1)).join(" | ");
	const shape = (bits) => ["anim", "clip", "radius", "font", "track", "size", "bgkind", "glow", "shadow"]
		.map((label) => label + ":" + pick(bits, label)).join(" ; ");

	const sa = shape(bitsA);
	const sb = shape(bitsB);
	// Animation names carry the pack prefix; strip it so `qxSweep 8s` and
	// `fcSweep 8s` compare as the same motion rather than as different strings.
	const norm = (s) => s.replace(/\b[a-z]{2}(?=[A-Z])/g, "").replace(/[a-z]{2}(Sweep|LogoBreath|HoverSweep|Breath|Spin|Qi|HintSheen|ToastIn|Blink)/g, "$1");
	const na = norm(sa);
	const nb = norm(sb);

	if (na === nb) {
		same += 1;
		identical.push((ka || "") + " / " + (kb || ""));
	} else {
		differ += 1;
	}
	console.log(String(i + 1).padStart(2) + ". " + String(ka).padEnd(16) + " vs " + String(kb).padEnd(16)
		+ (na === nb ? "  SAME" : "  DIFF"));
	if (na !== nb) {
		console.log("      A: " + na);
		console.log("      B: " + nb);
	}
}

console.log("");
console.log("slots with identical design: " + same + " / " + (same + differ));
console.log("slots that actually differ:  " + differ + " / " + (same + differ));
if (differ === 0) {
	console.log("");
	console.log("VERDICT: the two packs are the same design with a different palette.");
}
