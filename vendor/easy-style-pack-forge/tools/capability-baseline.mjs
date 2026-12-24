// Record what each pack currently carries, as the baseline for "did a capability
// disappear?".
//
// Why a committed snapshot rather than a cross-pack comparison: packs legitimately
// choose different subsets — 赛博朋克 has no plate gradient animation, 冰皇 has no
// glitch. Comparing packs to each other would flag those choices as defects. What
// matters is whether a pack LOST something it used to have, which needs a
// known-good reference for that pack alone.
//
//   node tools/capability-baseline.mjs          rewrite the baseline
//   node tools/capability-baseline.mjs --check  report differences, write nothing

import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { capabilitiesOf, packSources } from "../lib/capabilities.js";

const PLUGIN_LIB = "D:\\My AI\\Plugin\\dsh-easy-style\\lib";
const OUT_DIR = "out";
const FILE = "capability-baseline.json";

const packs = packSources(PLUGIN_LIB, OUT_DIR);
const next = {};
for (const [id, meta] of packs) {
	next[id] = capabilitiesOf(readFileSync(meta.path, "utf8"));
}

if (process.argv.includes("--check")) {
	if (!existsSync(FILE)) {
		console.log("baseline: MISSING");
		process.exit(1);
	}
	const was = JSON.parse(readFileSync(FILE, "utf8"));
	let drift = 0;
	for (const id of Object.keys(next)) {
		const lost = (was[id] || []).filter((c) => !next[id].includes(c));
		const gained = next[id].filter((c) => !(was[id] || []).includes(c));
		if (lost.length > 0 || gained.length > 0) {
			console.log(id + ':');
			if (lost.length > 0) { console.log('  lost  : ' + lost.join(', ')); drift += 1; }
			if (gained.length > 0) console.log('  gained: ' + gained.join(', '));
		}
	}
	console.log(drift === 0 ? "baseline: no capability lost" : "baseline: " + drift + " pack(s) lost a capability");
	process.exit(drift === 0 ? 0 : 1);
}

writeFileSync(FILE, JSON.stringify(next, null, 2) + "\n", "utf8");
console.log("baseline written: " + Object.keys(next).length + " packs");
for (const [id, caps] of Object.entries(next)) {
	console.log("  " + id.padEnd(12) + caps.length + " capabilities");
}
