// Mutation test for the dangling-selection rule.
//
// Originally written for 0.15.10, when a plan's `patternId` / `copyId` could
// point at a pack that no longer existed and a separate `repairPlans()` pass
// cleaned it up after the fact. 0.16.0 removed both the plan layer and the
// repair pass: `normalizePackList()` now validates `activeId` on every read and
// `editPacks()` clears it in the same write that deletes the pack.
//
// The mutations were rewritten rather than deleted — the PROPERTY still
// matters (a record must never claim a selection that cannot resolve), only
// the mechanism moved.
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
		name: "a dangling selection is no longer folded on read",
		from: "out.activeId = out.packs.some((p) => p.id === wanted) ? wanted : native.id;",
		to: "out.activeId = wanted === \"\" ? native.id : wanted;"
	},
	{
		name: "an absent activeId reads as native without being set",
		from: "out.activeId = out.packs.some((p) => p.id === wanted) ? wanted : native.id;",
		to: "out.activeId = wanted;"
	},
	{
		name: "the migration carries a binding that no longer resolves",
		from: "if (!store.packs.some((p) => p.id === packId)) continue;",
		to: "if (false) continue;"
	},
	{
		name: "the migration is not idempotent and re-runs forever",
		from: "\t\t\tremoveKey(THINK_PLANS_KEY);",
		to: "\t\t\tvoid THINK_PLANS_KEY;"
	},
	{
		name: "the migration runs after the first paint instead of before",
		from: "migratePlans();\n\t\t\t\t// 0.17.1: the motion row is gone, so a stored `false` would be\n\t\t\t\t// unreachable. Rewrite it before anything reads the record.\n\t\t\t\tapplyPersonal();",
		to: "applyPersonal();\n\t\t\t\t// 0.17.1: the motion row is gone, so a stored `false` would be\n\t\t\t\t// unreachable. Rewrite it before anything reads the record.\n\t\t\t\tmigratePlans();"
	},
	{
		name: "a pack write goes back to the render snapshot",
		from: "const result = editPacks(readPatterns(), \"patterns\", action);",
		to: "const result = editPacks(patterns, \"patterns\", action);"
	},
	{
		name: "the duplicate path goes back to the snapshot",
		from: "const result = editPacks(readPatterns(), \"patterns\", {\n\t\t\t\t\t\t\t\t\tkind: \"duplicate\"",
		to: "const result = editPacks(patterns, \"patterns\", {\n\t\t\t\t\t\t\t\t\tkind: \"duplicate\""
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
