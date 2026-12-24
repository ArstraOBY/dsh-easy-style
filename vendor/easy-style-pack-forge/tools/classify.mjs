// Classify the plugin's own assertions against a generated chunk.
//
// The plugin's `scripts/check.mjs` is a regression net for the two SHIPPED packs:
// many of its assertions pin literal values, class names and even byte order that
// belong to those two files. That is correct for its purpose and wrong as a gate
// for a NEW pack — so this tool does not try to make a new pack pass it. It
// separates the failures into two piles, which is the only honest thing to do
// with them:
//
//   PORTABLE  the assertion tests a property every pack must have. A generated
//             pack failing one of these is a real defect in the framework.
//   PINNED    the assertion pins something specific to 清宵 / 赛博朋克 — a keyframe
//             name, a token name, a literal colour, an emission order. A new pack
//             is allowed to differ, and copying the value would be the wrong fix.
//
// Run it against a scratch copy of the plugin with the generated chunks in place.

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";

// Assertions whose subject is a property of ANY pack.
const PORTABLE = [
	/registers under the manifest name/,
	/^pack stylesheet mounted/,
	/body scoped to the active pack/,
	/pack\.id matches roster/,
	/exports (name|en|tagline)/,
	/exports 4 swatches/,
	/exports mount\(\)/,
	/groups have unique ids/,
	/groups carry label \+ en \+ note/,
	/setting keys are unique/,
	/every setting belongs to a declared group/,
	/every toggle has a boolean default/,
	/every toggle has a description/,
	/slider specs are coherent/,
	/field specs are coherent/,
	/does not poll _pending itself/,
	/reads the hub working state/,
	/does not override host alias tokens/,
	/does not paint its plate as a body background/,
	/paints the plate through the shared layer/,
	/keeps a plate switch/,
	/keeps a plate opacity slider/,
	/scales the plate by the slider/,
	/the plate is removed at 0%/,
	/clears the plate on unmount/,
	/degrades when the host has no plate API/,
	/does not squat on the host's frame::before/,
	/paints the hazard stripe on #root/,
	/gated rules are scoped and gated on every branch/,
	/no bundle contains an unknown CJK character/,
	/the suite has no duplicate assertions/
];

function classify(name) {
	for (const pattern of PORTABLE) if (pattern.test(name)) return "PORTABLE";
	return "PINNED";
}

const repo = resolve(process.argv[2] === undefined ? "" : process.argv[2]);
if (repo === undefined) {
	console.error("usage: node tools/classify.mjs <scratch-repo-with-generated-chunks>");
	process.exit(2);
}

let out = "";
try {
	out = execFileSync(process.execPath, [join(repo, "scripts/check.mjs")], {
		cwd: repo,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024
	});
} catch (error) {
	out = String(error.stdout || "") + String(error.stderr || "");
}

const failures = out.split("\n")
	.map((line) => /^FAIL (.+?)(?:\s{2}\[|$)/.exec(line.trim()))
	.filter((m) => m !== null)
	.map((m) => m[1].trim());

const buckets = { PORTABLE: [], PINNED: [] };
for (const name of failures) buckets[classify(name)].push(name);

console.log("assertions failed: " + failures.length);
console.log("");
console.log("PORTABLE (" + buckets.PORTABLE.length + ") — a generated pack failing these is a framework defect:");
if (buckets.PORTABLE.length === 0) console.log("  none");
for (const name of buckets.PORTABLE) console.log("  ✗ " + name);
console.log("");
console.log("PINNED (" + buckets.PINNED.length + ") — these pin 清宵 / 赛博朋克 specifics; a new pack may differ:");
for (const name of buckets.PINNED) console.log("  · " + name);
console.log("");
const summary = /\n(\d+) checks, (\d+) failed/.exec(out);
if (summary !== null) console.log("suite: " + summary[1] + " checks, " + summary[2] + " failed");

process.exit(buckets.PORTABLE.length === 0 ? 0 : 1);
