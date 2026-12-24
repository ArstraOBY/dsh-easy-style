// Mutation harness: prove the validator actually catches defects.
//
// A check that cannot fail is not a check. This takes the generated chunk and
// introduces one deliberate defect at a time, then asserts the validator rejects
// it. Each mutation names the contract it is meant to break, so a mutation that
// slips through points at a hole in the checker rather than at the pack.
//
//   node tools/mutate.mjs out/client.<id>.js spec/<id>.spec.json

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validatePack } from "../lib/validate.js";
import { normalize } from "../lib/spec.js";
import { resolveRoles } from "../lib/palette.js";
import { generateSegments } from "../lib/generate.js";

const chunkPath = process.argv[2];
const specPath = process.argv[3];
if (chunkPath === undefined || specPath === undefined) {
	console.error("usage: node tools/mutate.mjs <chunk.js> <spec.json>");
	process.exit(2);
}

const spec = normalize(JSON.parse(readFileSync(resolve(specPath), "utf8")));
const roles = resolveRoles(spec.palette, spec.roles);
const segments = generateSegments(spec, roles);
const original = readFileSync(resolve(chunkPath), "utf8");

// Anchors are built from the spec's OWN key names, never hardcoded. A pack is
// free to rename any slot (霜冕 calls its plate `polarPlate` and its top edge
// `aurora`), so a literal anchor would silently skip on the next pack and the
// harness would report a smaller number as if the checker had regressed.
const K = spec.keys;

// Each mutation is a targeted rewrite plus the check it should trip. The
// `find` strings are taken from the emitted chunk, so a rename in the generator
// makes the mutation fail loudly instead of silently passing.
const MUTATIONS = [
	{
		name: "paint the top edge on the shell frame's ::before",
		contract: "the host owns .frame::before for its Windows caption row",
		find: 'g("' + K.topEdge + '", "#root::before")',
		replace: 'g("' + K.topEdge + '", "[class*=\'_frame\']:has(> [class*=\'_sidebarCol\'])::before")'
	},
	{
		name: "poll _pending inside the pack",
		contract: "the centre owns that one observer",
		find: "const stops = [];",
		replace: 'const stops = []; document.querySelector("[class*=\'_pending\']");'
	},
	{
		name: "hardcode a character colour in a rule",
		contract: "a hex literal is how a palette drifts",
		find: "caret-color: " + "var(--easy-" + roles.primary.name + ") !important;",
		replace: "caret-color: #ff0000 !important;"
	},
	{
		name: "paint the plate as a body background",
		contract: "with a transparent <html> it lands behind the wallpaper",
		find: 'g("' + K.plate + '", "#root")',
		replace: 'g("' + K.plate + '", "body")'
	},
	{
		name: "scope the scrollbar to *",
		contract: "a universal rule also reaches DSH's own dialogs",
		find: "g(\"scrollbar\", \"[class*='_frame'] ::-webkit-scrollbar\")",
		replace: 'g("scrollbar", "* ::-webkit-scrollbar")'
	},
	{
		name: "reintroduce a reduced-motion degradation block",
		contract: "packs ignore prefers-reduced-motion; every effect always shows",
		find: "style.textContent = css;",
		replace: 'style.textContent = css + "\\n@media (prefers-reduced-motion: reduce) { body[data-easy-pack] * { animation: none !important; } }";'
	},
	{
		name: "drop the plate-API degradation",
		contract: "a pack must survive a host that predates api.plate",
		find: 'const paint = typeof api.plate === "function" ? api.plate : null;',
		replace: "const paint = api.plate;"
	},
	{
		name: "leave the ink observer connected on unmount",
		contract: "teardown must be symmetric",
		find: "push(() => observer.disconnect());",
		replace: "void 0;"
	},
	{
		name: "forget to clear the plate on unmount",
		contract: "the layer is the hub's; a pack that forgets leaks it",
		find: 'if (typeof api.clearPlate === "function") api.clearPlate();',
		replace: "void 0;"
	},
	{
		name: "stop gating one rule on its switch",
		contract: "a rule with no guard paints regardless of its switch",
		find: 'g("' + K.topEdge + '", "#root")',
		replace: '"#root"'
	}];

let caught = 0;
let missed = 0;

for (const mutation of MUTATIONS) {
	if (!original.includes(mutation.find)) {
		console.log("SKIP  " + mutation.name);
		console.log("      the anchor is gone from the chunk — the mutation needs re-anchoring");
		missed += 1;
		continue;
	}
	const mutated = original.replace(mutation.find, mutation.replace);
	const report = validatePack(mutated, spec, segments);
	if (report.failures.length > 0) {
		caught += 1;
		console.log("CAUGHT  " + mutation.name);
		console.log("        → " + report.failures[0].slice(0, 110));
	} else {
		missed += 1;
		console.log("MISSED  " + mutation.name);
		console.log("        the validator accepted a chunk that breaks: " + mutation.contract);
	}
}

console.log("");
console.log(caught + "/" + MUTATIONS.length + " mutations caught");
process.exit(missed === 0 ? 0 : 1);
