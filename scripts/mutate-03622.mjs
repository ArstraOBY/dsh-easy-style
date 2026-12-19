// Mutation test for the send-button glow mechanism in client.cyberpunk.js.
//
// The ring must be a `box-shadow` with a zero-blur spread step. `filter:
// drop-shadow` has no such step, so its halo starts fading at the first pixel
// outside the edge (measured lift 31 → 25 → 21 → 15, no break) while 清宵's
// box-shadow drops 41 → 12 at 3px. That step is what the eye reads as a rim;
// without it the pulse is a smudge, which is the defect being fixed.
//
// Every mutation below reverts one piece of that contract and must be caught by
// check.mjs. A survivor means the guard is decorative and the glow can silently
// regress to the blur-only version.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CP = "lib/client.cyberpunk.js";

const MUTATIONS = [
	{
		name: "the pulse goes back to a blur-only drop-shadow",
		file: CP,
		from: '"  50% { box-shadow: 0 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(0,240,255,0.28); }",',
		to: '"  50% { filter: drop-shadow(0 0 12px rgba(252,227,0,0.55)); }",'
	},
	{
		name: "the ring loses its zero-blur spread step",
		file: CP,
		from: '"  50% { box-shadow: 0 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(0,240,255,0.28); }",',
		to: '"  50% { box-shadow: 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(0,240,255,0.28); }",'
	},
	{
		name: "the outer halo is painted yellow, losing the pack's two-tone",
		file: CP,
		from: '"  50% { box-shadow: 0 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(0,240,255,0.28); }",',
		to: '"  50% { box-shadow: 0 0 0 3px rgba(252,227,0,0.18), 0 0 18px rgba(252,227,0,0.28); }",'
	},
	{
		name: "the primary rule adds a drop-shadow of its own",
		file: CP,
		from: '"  animation: cpPulse 2.8s ease-in-out infinite;",',
		to: '"  animation: cpPulse 2.8s ease-in-out infinite;",\n\t\t\t\t"  filter: drop-shadow(0 0 8px rgba(252,227,0,0.4));",'
	},
	{
		name: "the pulse keyframes are deleted entirely",
		file: CP,
		from: '"@keyframes cpPulse {",',
		to: '"@keyframes cpPulseGone {",'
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
