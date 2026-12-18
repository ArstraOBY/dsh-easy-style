// Mutation test for 0.15.6: the row bound, the copy/timer split, the fixed cadence.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const HUB = "lib/client.js";
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");

// Repair anything a killed previous run left behind, then refuse to start if it
// still cannot get a clean backup.
const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
if (!beginMutation(HUB)) {
	console.error("a .mutbak already exists for " + HUB + "; refusing to start");
	process.exit(2);
}

const MUTATIONS = [
	// ── the bound that makes clipping possible ──
	{
		name: "the row loses its max-width and grows forever again",
		from: '[data-chat-running] [class*=\\"runningContent\\"] {",\n\t\t\t\t"  max-width: 100% !important;",',
		to: '[data-chat-running] [class*=\\"runningContent\\"] {",',
	},
	{
		name: "the label loses its max-width",
		from: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningText\\"] {",\n\t\t\t\t"  max-width: 100% !important;",',
		to: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningText\\"] {",'
	},
	// ── the copy/timer split ──
	{
		name: "the label stays a single node, so the ellipsis eats the clock",
		from: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningText\\"] {",\n\t\t\t\t"  display: flex !important;",',
		to: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningText\\"] {",\n\t\t\t\t"  display: block !important;",'
	},
	{
		name: "the timer half is allowed to shrink",
		from: '[data-easy-tail-part] {",\n\t\t\t\t"  flex: 0 0 auto !important;",',
		to: '"[data-easy-tail-part] {",\n\t\t\t\t"  flex: 1 1 auto !important;",'
	},
	{
		name: "the copy half stops eliding",
		from: '[data-easy-copy-part] {",\n\t\t\t\t"  min-width: 0 !important;",\n\t\t\t\t"  overflow: hidden !important;",\n\t\t\t\t"  white-space: nowrap !important;",\n\t\t\t\t"  text-overflow: ellipsis !important;",',
		to: '"[data-easy-copy-part] {",\n\t\t\t\t"  min-width: 0 !important;",\n\t\t\t\t"  overflow: visible !important;",\n\t\t\t\t"  white-space: nowrap !important;",\n\t\t\t\t"  text-overflow: clip !important;",'
	},
	{
		name: "a negative index is painted as if it were a real line",
		from: "const custom = Array.isArray(lines) && lines.length > 0 && index >= 0;\n\t\t\tif (Array.isArray(lines) && lines.length > 0 && index < 0) { PAINT_STATS.emptyCarriers += 1; return false; }",
		to: "const custom = Array.isArray(lines) && lines.length > 0;"
	},
	// ── the fixed cadence ──
	{
		name: "the cadence goes back to 3 seconds",
		from: "const THINK_INTERVAL = 5;",
		to: "const THINK_INTERVAL = 3;"
	},
	{
		name: "one pack default drifts off the constant",
		from: "interval: THINK_INTERVAL,\n\t\t\t\t\tcreatedAt: now,",
		to: "interval: 8,\n\t\t\t\t\tcreatedAt: now,"
	},
	{
		name: "the rotation reads a per-pack interval again",
		from: "Date.now() - beatAt >= THINK_INTERVAL * 1000",
		to: "Date.now() - beatAt >= (Number(patternPack.interval) || 5) * 1000"
	},
	{
		name: "the two halves get independent deadlines again",
		from: "let beatAt = Date.now();",
		to: "let beatAt = Date.now();\n\t\t\tlet iconAt = Date.now();\n\t\t\tlet copyAt = Date.now();"
	},
	{
		name: "the copy advances before the icon",
		from: "\t\t\t\t\tif (rotateIcon) {\n\t\t\t\t\t\t// One advance per beat.",
		to: "\t\t\t\t\tif (canCopy) {\n\t\t\t\t\t\t// One advance per beat.",
	}
];

function run() {
	try {
		// Absolute, and with an explicit cwd. `"scripts/check.mjs"` resolves
		// against `process.cwd()`, so the same harness launched from `scripts/`
		// would fail to find the suite, count that failure as "not caught", and
		// report mutations as DEAD when they had in fact been caught.
		execFileSync(process.execPath, [CHECK], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT });
		return false;
	} catch (error) {
		const text = String(error.stdout || "") + String(error.stderr || "");
		return (text.match(/^FAIL /gm) || []).length > 0 || /harness failed|SyntaxError|ReferenceError/.test(text);
	}
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(HUB);
		if (!src.includes(m.from)) { dead.push(m.name + "  [ANCHOR MISSING]"); continue; }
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
