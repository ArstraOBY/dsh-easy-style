// Emit the roster fields the six-column grid needs: glyph, plateBase, plate.
//
// Why these must live in the roster: the plate variables are declared under
// `body[data-easy-pack="<id>"]`, so they exist only while THAT pack is active. A
// grid showing twelve cards cannot read eleven inactive packs' plates from CSS.
// The roster is the one thing available before any chunk loads — the same reason
// `swatches` is duplicated there.
//
// `plate` here is the MENU variant (alpha .24/.16), not the panel one: a 113x58
// card is a small surface, and the chunk comment says the menu plates exist so a
// small surface "keeps visible corner glows".
//
//   node tools/roster-fields.mjs <插件目录> [spec目录]

import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const PLUGIN = resolve(process.argv[2] || "D:/My AI/Plugin/dsh-easy-style");
const SPECS = process.argv[3] || "spec";

const IDS = ["qingxiao", "cyberpunk", "frostcrown", "remielle"];

for (const id of IDS) {
	// glyph from the spec's identity (the author's own declaration)
	let glyph = null;
	const specPath = join(SPECS, id + ".spec.json");
	if (existsSync(specPath)) {
		const spec = JSON.parse(readFileSync(specPath, "utf8"));
		glyph = spec.identity && spec.identity.glyphs ? spec.identity.glyphs.main : null;
	}

	// plates from the chunk (what the pack actually ships)
	let base = null;
	let menu = null;
	const chunkPath = join(PLUGIN, "lib", "client." + id + ".js");
	if (existsSync(chunkPath)) {
		const src = readFileSync(chunkPath, "utf8");
		const grab = (n) => {
			const m = new RegExp("--" + n + ":\\s*([^;]+);").exec(src);
			return m === null ? null : m[1].trim();
		};
		base = grab("easy-surface-base");
		menu = grab("easy-surface-menu-plate");
	}

	if (glyph === null || base === null || menu === null) {
		console.log("// " + id + ": INCOMPLETE (glyph=" + glyph + " base=" + base + " menu=" + (menu === null ? "null" : "ok") + ")");
		continue;
	}

	console.log('\t\t\t\tglyph: ' + JSON.stringify(glyph) + ",");
	console.log('\t\t\t\tplateBase: ' + JSON.stringify(base) + ",");
	console.log('\t\t\t\tplate: ' + JSON.stringify(menu));
	console.log("");
}