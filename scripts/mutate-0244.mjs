// Mutation test for the 0.24.2 remount hygiene fixes.
//
// Each of these is a line that still LOOKS right after removal or neutering:
// a layer that adopts nothing, a stale handle that keeps painting, an unmount
// that forgets to take the layer back, a boot with no generation check, a
// listener set that outlives its pack. A survivor means the assertion is
// decorative — the exact failure mode that let the darkness ship.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "the plate layer adds a node even when one is already there",
		file: "lib/client.js",
		from: "\t\t\t\t\tconst existing = document.getElementById(PLATE_ID);\n",
		to: "\t\t\t\t\tconst existing = null;\n",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a stale plate handle paints into the page anyway",
		file: "lib/client.js",
		from: "\t\t\t\tpaint(css) {\n\t\t\t\t\tif (!owned()) return;\n",
		to: "\t\t\t\tpaint(css) {\n",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a stale plate handle removes the live layer",
		file: "lib/client.js",
		from: "\t\t\t\t\tif (!owned()) return;\n\t\t\t\t\tif (node !== null && node.parentNode !== null) node.parentNode.removeChild(node);\n\t\t\t\t\tnode = null;",
		to: "\t\t\t\t\tif (node !== null && node.parentNode !== null) node.parentNode.removeChild(node);\n\t\t\t\t\tnode = null;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "unmounting forgets to sweep the plate layer",
		file: "lib/client.js",
		from: "\t\t\tplateOwner = null;\n\t\t\tsweepPlateLayers();\n",
		to: "\t\t\tplateOwner = null;\n",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "unmounting never invalidates a boot in flight",
		file: "lib/client.js",
		from: "\t\t\tmountSeq += 1;\n\t\t\tif (current === null) {\n",
		to: "\t\t\tif (current === null) {\n",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a mount that lost its generation lands anyway",
		file: "lib/client.js",
		from: "\t\t\tif (seq !== mountSeq) return;\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "mounting stacks on top of the pack it finds",
		file: "lib/client.js",
		from: "\t\t\tif (mounted !== null) unmountPack();\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a mount overtaken afterwards keeps its effects",
		file: "lib/client.js",
		from: "\t\t\tif (seq !== mountSeq) {\n\t\t\t\t// A mount slow enough",
		to: "\t\t\tif (false) {\n\t\t\t\t// A mount slow enough",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a torn-down pack keeps receiving broadcasts",
		file: "lib/client.js",
		from: "\t\t\t\tlisteners.clear();\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a reload no longer dedupes inherited layers",
		file: "lib/client.js",
		from: "\t\t\t\tsweepDuplicates();\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the cyberpunk HUD stops adopting its predecessor",
		file: "lib/client.cyberpunk.js",
		from: "\t\t\tconst existingHud = document.getElementById(\"easy-cp-hud\");\n",
		to: "\t\t\tconst existingHud = null;\n",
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
		const hits = src.split(m.from).length - 1;
		if (hits !== 1) {
			dead.push(m.name + "  [ANCHOR " + (hits === 0 ? "MISSING" : "AMBIGUOUS x" + hits) + "]");
			console.log("DEAD    " + m.name + "  [ANCHOR " + (hits === 0 ? "MISSING" : "AMBIGUOUS x" + hits) + "]");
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