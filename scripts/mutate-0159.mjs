// Mutation test for 0.15.9: the dead-icon fallback and the body-only gate.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const HUB = "lib/client.js";
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
if (!beginMutation(HUB)) {
	console.error("a .mutbak already exists for " + HUB + "; refusing to start");
	process.exit(2);
}

const MUTATIONS = [
	{
		name: "the gate goes back to documentElement (matches nothing)",
		from: "function thinkHost() { return document.body || null; }",
		to: "function thinkHost() { return document.body || document.documentElement; }"
	},
	{
		name: "the dead URL is no longer dropped",
		from: "\t\t\t\tthinkUrls.delete(id);\n\t\t\t\ttouchThinkUrls();",
		to: "\t\t\t\tvoid id;\n\t\t\t\ttouchThinkUrls();"
	},
	{
		name: "the probe never fires, so a blank box stays",
		from: "\t\t\tprobe.src = url;",
		to: "\t\t\tvoid url;"
	},
	{
		name: "the once-per-URL guard is removed",
		from: "\t\t\tif (thinkProbedUrl === url) return;",
		to: "\t\t\tif (false) return;"
	},
	{
		name: "the rebuild loops on the same dead bytes",
		from: "\t\t\t\t\tif (thinkDeadIcons.has(url)) return false;",
		to: "\t\t\t\t\tvoid url;"
	},
	{
		name: "the paint stops probing entirely",
		from: "\t\t\tprobeThinkIcon(picked, url);",
		to: "\t\t\tvoid picked;"
	}
];

function run() {
	try {
		execFileSync(process.execPath, [CHECK], {
			encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000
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
		const src = read(HUB);
		if (!src.includes(m.from)) { dead.push(m.name + "  [ANCHOR MISSING]"); console.log("DEAD    " + m.name + "  [ANCHOR MISSING]"); continue; }
		write(HUB, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(); } finally { write(HUB, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	restore(HUB);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
