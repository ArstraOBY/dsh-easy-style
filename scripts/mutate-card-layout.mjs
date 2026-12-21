// Mutation harness for the card-layout contract.
//
// The two assertions added in 0.36.26 exist to stop one specific regression: the
// card render branch falling back to a literal id, which silently strips a pack's
// plate layer and inner wrapper. A check that cannot fail is not a check, so this
// reintroduces the defect and confirms the suite goes red.
//
//   node scripts/mutate-card-layout.mjs

import { readFileSync, writeFileSync, copyFileSync, unlinkSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const TARGET = join(ROOT, "lib", "client.js");
const BACKUP = join(ROOT, ".tmp", "mutate-card-layout.bak");

const MUTATIONS = [
	{
		name: "the stacked branch goes back to a literal qingxiao id",
		from: ': PACK_CARD_LAYOUT[entry.id] === "stacked"',
		to: ': entry.id === "qingxiao"',
		expect: "capability table"
	},
	{
		name: "the icequeen card loses its stacked registration",
		from: 'frostcrown: "stacked"',
		to: 'frostcrown: "inline"',
		expect: "registered stacked"
	},
	{
		name: "the capability table is removed entirely",
		from: "const PACK_CARD_LAYOUT = {",
		to: "const PACK_CARD_LAYOUT_UNUSED = {",
		// Renaming the table makes the render branch throw (`PACK_CARD_LAYOUT` is no
		// longer defined), so the suite dies before it can print a FAIL. A crash is
		// still a catch — the defect cannot ship — but it is reported by a different
		// signal, so this mutation accepts either.
		expect: "capability table",
		acceptCrash: true
	}
];

if (!existsSync(join(ROOT, ".tmp"))) {
	console.error("no .tmp directory — nothing to restore into");
	process.exit(2);
}

const original = readFileSync(TARGET, "utf8");
copyFileSync(TARGET, BACKUP);

let caught = 0;
let missed = 0;

try {
	for (const mutation of MUTATIONS) {
		if (!original.includes(mutation.from)) {
			console.log("SKIP  " + mutation.name);
			console.log("      anchor not found — re-anchor this mutation");
			missed += 1;
			continue;
		}
		writeFileSync(TARGET, original.replace(mutation.from, mutation.to), "utf8");

		let output = "";
		let failed = false;
		try {
			output = execFileSync(process.execPath, [join(ROOT, "scripts", "check.mjs")], {
				cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024
			});
		} catch (error) {
			failed = true;
			output = String(error.stdout || "") + String(error.stderr || "");
		}

		const hit = output.split("\n").filter((line) => line.startsWith("FAIL")
			&& line.includes(mutation.expect));
		// A hard crash counts too when the mutation is expected to break the render
		// path itself: the suite cannot report a named FAIL for code that no longer
		// runs, but a red suite still blocks the change.
		const crashed = /is not defined|TypeError|ReferenceError|check harness failed/.test(output);
		if (failed && (hit.length > 0 || (mutation.acceptCrash === true && crashed))) {
			caught += 1;
			console.log("CAUGHT  " + mutation.name);
			console.log("        → " + (hit.length > 0 ? hit[0].trim().slice(0, 100) : "the suite crashed on the broken render path"));
		} else {
			missed += 1;
			console.log("MISSED  " + mutation.name);
			console.log("        expected a FAIL mentioning «" + mutation.expect + "»");
		}
	}
} finally {
	// Always restore: a mutation left in place would ship a broken card.
	copyFileSync(BACKUP, TARGET);
	unlinkSync(BACKUP);
}

console.log("");
console.log(caught + "/" + MUTATIONS.length + " mutations caught");
process.exit(missed === 0 ? 0 : 1);
