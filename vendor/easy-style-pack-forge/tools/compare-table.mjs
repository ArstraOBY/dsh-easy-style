// Build the feature-by-feature comparison table the user reviews before a pack
// redesign is accepted.
//
// It reads both generated chunks and, for each of the 23 slots, prints what each
// pack actually paints — motion curve and duration, edge treatment, glow quality,
// geometry — plus a plain-language note on the visual consequence. Colour is
// deliberately excluded: the whole question is whether the two differ beyond hue.
//
//   node tools/compare-table.mjs out/client.qingxiao.js out/client.frostcrown.js > out/compare.md

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";

function loadPack(path) {
	let entry = null;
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
	let sheet = "";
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
	return { pack, sheet };
}

// Human-readable summary of what a slot paints.
function describe(sheet, key) {
	const bodies = [];
	const re = new RegExp('\\.easy-off-' + key + '\\)\\s*([^{]*)\\{([^}]*)\\}', "g");
	let m;
	while ((m = re.exec(sheet)) !== null) bodies.push(m[2]);
	const all = bodies.join("\n");
	const bits = [];
	const anim = /animation:\s*([a-zA-Z]+)\s+([\d.]+)s\s+([^;]+)/.exec(all);
	if (anim !== null) {
		const kind = /steps\((\d+)\)/.test(anim[3]) ? "步进 " + /steps\((\d+)\)/.exec(anim[3])[1] + " 帧" : "平滑";
		bits.push(kind + " " + anim[2] + "s");
	}
	if (/infinite/.test(all)) bits.push("循环");
	else if (/\s1;/.test(all)) bits.push("单次");
	if (/clip-path:\s*polygon/.test(all)) bits.push("切角");
	if (/box-shadow:\s*none/.test(all)) bits.push("无光晕");
	else if (/box-shadow:/.test(all)) bits.push("有光晕");
	if (/text-shadow:\s*0 0 2px/.test(all)) bits.push("紧凑冷光");
	else if (/text-shadow:\s*0 0 1[2-9]px/.test(all)) bits.push("宽柔光晕");
	if (/conic-gradient/.test(all)) bits.push("棱面分光");
	else if (/repeating-linear-gradient/.test(all)) bits.push("重复斜纹");
	else if (/radial-gradient/.test(all)) bits.push("径向柔光");
	if (/inset 0 0 0 1px/.test(all) && !/background:/.test(all)) bits.push("仅描边");
	if (/border-left:\s*2px solid/.test(all)) bits.push("硬边竖条");
	if (/linear-gradient\(90deg/.test(all)) bits.push("左侧渐隐");
	return bits.length === 0 ? "静态色块" : bits.join(" · ");
}

const [, , pathA, pathB] = process.argv;
if (pathA === undefined || pathB === undefined) {
	console.error("usage: node tools/compare-table.mjs <a.js> <b.js>");
	process.exit(2);
}

const A = loadPack(pathA);
const B = loadPack(pathB);

const rows = [];
const keysA = (A.pack.toggles || []).map((t) => t.key);
const keysB = (B.pack.toggles || []).map((t) => t.key);

console.log("| # | 清宵 | 冰皇 | 是否不同 |");
console.log("|---|---|---|---|");
for (let i = 0; i < keysA.length; i += 1) {
	const da = describe(A.sheet, keysA[i]);
	const db = describe(B.sheet, keysB[i]);
	const same = da === db;
	rows.push({ n: i + 1, a: keysA[i], b: keysB[i], da, db, same });
	console.log("| " + (i + 1) + " | " + da + " | " + db + " | " + (same ? "相同" : "**不同**") + " |");
}

const diff = rows.filter((r) => !r.same).length;
console.log("");
console.log("差异项 " + diff + " / " + rows.length);
