// Mutation test for the right-column bracket gate in client.cyberpunk.js.
//
// The two corner brackets are 16px boxes at `left: 10px` on the right column.
// While that column is closed its track is 0px, so both boxes hang 28px past
// the frame's right edge. The frame is `overflow: hidden`, which still scrolls
// programmatically, so that slack let the whole shell slide left and stay
// there — measured: frame.scrollLeft = 28 put the sidebar at left:-28px, and
// switching sessions never reset it.
//
// Every mutation below reverts one piece of the gate and must be caught by
// check.mjs. A survivor means the guard is decorative and the defect can come
// back unnoticed.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const CP = "lib/client.cyberpunk.js";
const GATED = "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']";

const MUTATIONS = [
	{
		name: "the ::before bracket is painted while the right column is closed",
		file: CP,
		from: 'g("hazard", "' + GATED + '::before")',
		to: 'g("hazard", "[class*=\'_rightbarCol\']::before")'
	},
	{
		name: "the ::after bracket is painted while the right column is closed",
		file: CP,
		from: 'g("hazard", "' + GATED + '::after")',
		to: 'g("hazard", "[class*=\'_rightbarCol\']::after")'
	},
	{
		name: "the gate is inverted, painting only while closed",
		file: CP,
		from: "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::before",
		to: "[class*='_frame'][data-rightbar-collapsed] [class*='_rightbarCol']::before"
	},
	{
		name: "the gate names a marker the frame never carries",
		file: CP,
		from: "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::after",
		to: "[class*='_frame']:not([data-rightbar-empty]) [class*='_rightbarCol']::after"
	},
	{
		name: "both brackets are deleted instead of gated",
		file: CP,
		from: 'g("hazard", "' + GATED + '::before")',
		to: '""'
	}
];

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));

if (!beginMutation(CP)) {
	console.error("a .mutbak already exists for " + CP + "; refusing to start");
	process.exit(2);
}

function run() {
	try {
		execFileSync(process.execPath, [join(ROOT, "scripts", "check.mjs")], {
			encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
		});
		return false;
	} catch (error) {
		if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return true;
		const text = String(error.stdout || "") + String(error.stderr || "");
		return (text.match(/^FAIL /gm) || []).length > 0
			|| /harness failed|SyntaxError|ReferenceError/.test(text);
	}
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(m.file);
		const hits = src.split(m.from).length - 1;
		if (hits === 0) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
			continue;
		}
		if (hits > 1) {
			dead.push(m.name + "  [ANCHOR AMBIGUOUS x" + hits + "]");
			console.log("DEAD    " + m.name + "  [ANCHOR AMBIGUOUS x" + hits + "]");
			continue;
		}
		write(m.file, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(); } finally { write(m.file, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	restore(CP);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
