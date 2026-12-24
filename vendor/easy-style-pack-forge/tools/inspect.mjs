// Diagnostic: render a spec's sheet and report the rules the plugin's own
// assertions look for. Not part of the framework — a debugging aid.
import { readFileSync } from "node:fs";
import { normalize } from "../lib/spec.js";
import { resolveRoles } from "../lib/palette.js";
import { generateSegments, renderCss } from "../lib/generate.js";

const file = process.argv[2];
const spec = normalize(JSON.parse(readFileSync(file, "utf8")));
const roles = resolveRoles(spec.palette, spec.roles);
const id = spec.id;
const g = (key, selector) => 'body[data-easy-pack="' + id + '"]:not(.easy-off-' + key + ') ' + selector;
const css = renderCss(generateSegments(spec, roles), g);

const rules = [];
const re = /([^{}]+)\{([^{}]*)\}/g;
let m;
while ((m = re.exec(css)) !== null) rules.push({ selector: m[1].trim(), body: m[2].trim() });

for (const key of ["focusRing", "swordLight", "hazard", "qiHint", "executeHint", "selectedInk", "selectedGlow", "primaryBreath", "primaryPulse"]) {
	const hits = rules.filter((r) => r.selector.includes(".easy-off-" + key));
	if (hits.length === 0) continue;
	console.log("── " + key + " (" + hits.length + " rules)");
	for (const h of hits) console.log("   " + h.selector.slice(-70) + "  ⟶  " + h.body.slice(0, 90));
}
