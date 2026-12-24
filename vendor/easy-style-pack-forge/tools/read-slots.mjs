// Read the live slot list out of the installed plugin.
//
// The confirmation gate used to carry a hardcoded 23-slot list. The plugin moved
// to 25 switches without anyone noticing, which means the gate was asking about a
// shape that no longer existed. This tool is the fix's foundation: it reads the
// authoritative list from the chunks themselves, so the gate follows the plugin
// instead of a constant someone forgot to update.
//
//   node tools/read-slots.mjs <plugin-repo>

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import vm from "node:vm";

const repo = resolve(process.argv[2] || "D:\\My AI\\Plugin\\dsh-easy-style");
const lib = join(repo, "lib");

const manifest = JSON.parse(readFileSync(join(repo, "package.json"), "utf8"));

// Load a chunk and return its exports. A pack registers itself with the host's
// module loader; a bare stub is enough to capture the factory.
function loadPack(file) {
	let entry = null;
	const sandbox = {
		window: { __ModuleLoader__: { load(d) { entry = d; } } },
		document: {
			createElement: () => ({ setAttribute() {}, appendChild() {}, remove() {}, style: {}, textContent: "" }),
			head: { appendChild() {} },
			documentElement: { appendChild() {} },
			body: { hasAttribute: () => false, setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } },
			getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], title: ""
		},
		MutationObserver: class { observe() {} disconnect() {} },
		setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
		console
	};
	vm.runInNewContext(readFileSync(join(lib, file), "utf8"), sandbox, { filename: file });
	if (entry === null) throw new Error(file + " registered no module");
	return entry.factory(() => { throw new Error("no require"); });
}

// Which chunks exist, according to the roster in the centre.
const hubSource = readFileSync(join(lib, "client.js"), "utf8");
const roster = [...hubSource.matchAll(/chunk:\s*"\.\/(client\.[a-z0-9-]+\.js)"/g)].map((m) => m[1]);

const packs = [];
for (const file of roster) {
	const pack = loadPack(file);
	packs.push({
		file,
		id: pack.id,
		name: pack.name,
		en: pack.en,
		toggles: (pack.toggles || []).map((t) => ({ key: t.key, group: t.group, def: t.def, label: t.label })),
		sliders: (pack.sliders || []).map((s) => s.key),
		fields: (pack.fields || []).map((f) => f.key),
		groups: (pack.groups || []).map((g) => g.id)
	});
}

// The union of every key any pack declares, plus per-pack differences. A gate
// that asks about the union is right even when two packs diverge: a slot that
// only one pack has is still a slot the user may need to decide on.
const union = [];
for (const pack of packs) {
	for (const t of pack.toggles) if (!union.includes(t.key)) union.push(t.key);
}

console.log(JSON.stringify({
	pluginVersion: manifest.version,
	packs: packs.map((p) => ({
		id: p.id, name: p.name, en: p.en, file: p.file,
		toggleCount: p.toggles.length,
		sliders: p.sliders, fields: p.fields, groups: p.groups,
		keys: p.toggles.map((t) => t.key)
	})),
	union,
	unionSize: union.length,
	// Packs that disagree about which keys exist — the case a fixed list cannot
	// represent at all.
	divergent: packs.length < 2 ? [] : (() => {
		const base = new Set(packs[0].toggles.map((t) => t.key));
		const out = [];
		for (const pack of packs.slice(1)) {
			const mine = new Set(pack.toggles.map((t) => t.key));
			const missing = [...base].filter((k) => !mine.has(k));
			const extra = [...mine].filter((k) => !base.has(k));
			if (missing.length > 0 || extra.length > 0) {
				out.push({ pack: pack.id, missing, extra });
			}
		}
		return out;
	})()
}, null, 2));
