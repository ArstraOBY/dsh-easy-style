// Mutation test for the 0.24.2 wallpaper loop fix.
//
// 「播完就换」 only stops the loop when the rotation is on and something will
// actually replace the picture. Each mutation puts one half of that rule back
// the way it was — the mount-time decision, the helper that both call sites
// read, the configure() refresh, the ended fallback, and the label — and the
// offline suite has to notice. A survivor means the assertion is decorative.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "the mount decision goes back to reading advance alone",
		file: "lib/client.wallpaper.js",
		from: 'video.loop = wantsLoop();',
		to: 'video.loop = advanceMode() !== "onEnd";',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the loop helper ignores whether a successor is alive",
		file: "lib/client.wallpaper.js",
		from: 'return aliveIn(rotationList()).length <= 1;',
		to: 'return false;',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a rotation switch no longer reaches the running element",
		file: "lib/client.wallpaper.js",
		from: 'if (previous !== null && (previous.advance !== cfg.advance || previous.rotate !== cfg.rotate)) {',
		to: 'if (previous !== null && previous.advance !== cfg.advance) {',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "an ended sole video calls next instead of replaying itself",
		file: "lib/client.wallpaper.js",
		from: 'if (cfg.rotate === true && aliveIn(rotationList()).length > 1) { next(); return; }',
		to: 'if (cfg.rotate === true) { next(); return; }',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the panel promises a switch that cannot happen",
		file: "lib/client.js",
		from: ': (cfg.rotate === true ? "播完就换" : "单张循环");',
		to: ': "播完就换";',
		scripts: ["scripts/check.mjs"]
	}
];

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
const files = Array.from(new Set(MUTATIONS.map((m) => m.file)));
for (const file of files) {
	if (!beginMutation(file)) {
		console.error("a .mutbak already exists for " + file + "; refusing to start");
		process.exit(2);
	}
}

function run(scripts) {
	for (const script of scripts) {
		try {
			execFileSync(process.execPath, [join(ROOT, script)], {
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
			});
		} catch (error) {
			return true;
		}
	}
	return false;
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(m.file);
		if (!src.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
			continue;
		}
		write(m.file, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(m.scripts); } finally { write(m.file, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	for (const file of files) restore(file);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);