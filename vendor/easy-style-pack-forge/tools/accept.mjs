// Standalone acceptance for a pack the plugin's suite does not know about.
//
// `scripts/check.mjs` is a regression net for the two shipped packs: it looks up
// `easy-pack-qingxiao-style` by name, pins literal colours, and asserts emission
// order. That is right for its job and useless for a new pack — so a new pack
// gets its own acceptance run here, against the SAME contracts but without the
// shipped packs' specifics.
//
//   node tools/accept.mjs out/client.<id>.js
//
// What it proves, in the order a failure would matter:
//   1. the chunk parses, registers, and exports the full pack contract;
//   2. `mount()` runs against a DOM stub and appends exactly one sheet;
//   3. every switch in the spec gates a rule (or drives a JS effect);
//   4. every rule is scoped to this pack and gated on its own switch;
//   5. no rule hardcodes a character colour, and none touches a host alias token;
//   6. the top edge is on #root and never on the shell frame's ::before;
//   7. the plate is a layer, removed at 0%, and cleared on unmount;
//   8. packs ignore prefers-reduced-motion: no degradation block is shipped;
//   9. teardown is symmetric.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validatePack } from "../lib/validate.js";
import { normalize } from "../lib/spec.js";
import { resolveRoles } from "../lib/palette.js";
import { generateSegments, renderCss } from "../lib/generate.js";

const target = process.argv[2];
if (target === undefined) {
	console.error("usage: node tools/accept.mjs <chunk.js> [spec.json]");
	process.exit(2);
}

// The spec is optional: without it, the checks that need a spec (which switches
// exist) are skipped and everything structural still runs.
let spec = null;
if (process.argv[3] !== undefined) {
	spec = normalize(JSON.parse(readFileSync(process.argv[3], "utf8")));
}

const chunk = readFileSync(resolve(target), "utf8");

// Recover the pack id from the chunk itself, so this works on a hand-written
// pack too — that is the case a framework's own validator is most likely to be
// wrong about.
const idMatch = /const PACK_ID = "([a-z][a-z0-9-]*)"/.exec(chunk);
const id = spec !== null ? spec.id : (idMatch === null ? null : idMatch[1]);
if (id === null) {
	console.error("cannot determine the pack id from " + target);
	process.exit(2);
}

// The chunk builds its own sheet at mount time, so the "segments" argument is
// only used for the pre-mount static sweep. When no spec is supplied, derive a
// minimal one from the chunk's own exports by running it.
let segments = [];
let effectiveSpec = spec;
if (spec !== null) {
	segments = generateSegments(spec, resolveRoles(spec.palette, spec.roles));
} else {
	effectiveSpec = { id, design: {}, keys: {}, palette: {}, slider: { key: "plateOpacity" }, copy: {} };
}

const report = validatePack(chunk, effectiveSpec, segments);

console.log("pack: " + id + "  (" + target + ")");
console.log("");
if (report.passes > 0) console.log("  " + report.passes + " checks passed");
for (const note of report.notes) console.log("  note: " + note);
if (report.failures.length === 0) {
	console.log("");
	console.log("ACCEPTED — the pack meets the structural contract.");
	process.exit(0);
}
console.log("");
console.log("  " + report.failures.length + " FAILED:");
for (const line of report.failures) console.log("    ✗ " + line);
process.exit(1);
