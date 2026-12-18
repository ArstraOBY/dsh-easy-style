// Mutation test for 0.25.0's six settings changes.
//
// Each of these reverts one decision that still LOOKS right when undone: a
// range quietly back at its old ceiling, a default back at 30, two rows
// swapped, a gate that is never dropped, a rule that no longer names the
// composer seat, a tint no longer mixed from the theme, a wallpaper frame
// cleared to transparent so the tint stops reaching it, and a style pack
// painting its plate again by default. A survivor means the assertion is
// decorative.
//
// An anchor that appears more than once is reported as AMBIGUOUS instead of
// mutating whatever came first: a silent wrong-site replacement passes the
// suite and proves nothing (that is how the 0.24.2 sweep once measured the
// wrong function).
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "留白高度 keeps its old 240px ceiling",
		file: "lib/client.js",
		from: "key: \"scrollPad\", label: \"留白高度\", en: \"GAP\", def: 0, min: 0, max: 1000, step: 10, unit: \"px\",",
		to: "key: \"scrollPad\", label: \"留白高度\", en: \"GAP\", def: 0, min: 0, max: 240, step: 4, unit: \"px\",",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "对话高度 opens at a visible 16px",
		file: "lib/client.js",
		from: "key: \"chatGap\", label: \"对话高度\", en: \"CHAT GAP\", def: 0,",
		to: "key: \"chatGap\", label: \"对话高度\", en: \"CHAT GAP\", def: 16,",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "界面不透明度 opens on a solid frame",
		file: "lib/client.js",
		from: "key: \"uiAlpha\", label: \"界面不透明度\", en: \"UI OPACITY\", def: 15,",
		to: "key: \"uiAlpha\", label: \"界面不透明度\", en: \"UI OPACITY\", def: 100,",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "对话高度 is rendered below 留白高度",
		file: "lib/client.js",
		from: "\t\t\t\t\t\t\tSpecRow(CHAT_GAP),\n\t\t\t\t\t\t\tSCROLL_PAD_ROW(),",
		to: "\t\t\t\t\t\t\tSCROLL_PAD_ROW(),\n\t\t\t\t\t\t\tSpecRow(CHAT_GAP),",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "界面不透明度 is rendered above 对话高度",
		file: "lib/client.js",
		from: "\t\t\t\t\t\t\tSpecRow(CHAT_GAP),",
		to: "\t\t\t\t\t\t\tSpecRow(UI_ALPHA),\n\t\t\t\t\t\t\tSpecRow(CHAT_GAP),",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a 100% interface never drops the tint rule",
		file: "lib/client.js",
		from: "if (value < 100) {\n\t\t\t\thost.setAttribute(\"data-easy-ui\", \"on\");\n\t\t\t\tif (!SURFACE_SCAN.active) startSurfaceSweep();\n\t\t\t} else {\n\t\t\t\thost.removeAttribute(\"data-easy-ui\");\n\t\t\t\tstopSurfaceSweep(true);\n\t\t\t}",
		to: "host.setAttribute(\"data-easy-ui\", \"on\");\n\t\t\tif (!SURFACE_SCAN.active) startSurfaceSweep();",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the gap rule no longer names the composer seat",
		file: "lib/client.js",
		from: "\"[data-conversation-content][data-content-phase=\\\"active\\\"] [data-composer-seat] {\"",
		to: "\"[data-conversation-content] [data-composer-seat] {\"",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the frame stops mixing its tint from the theme colour",
		file: "lib/client.js",
		from: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME_SELECTOR + \" {\",\n\t\t\t\t\"  background-color: rgba(11, 15, 20, var(--easy-ui-frac, 0.15)) !important;\",\n\t\t\t\t\"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;\",",
		to: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME_SELECTOR + \" {\",\n\t\t\t\t\"  background-color: rgba(11, 15, 20, var(--easy-ui-frac, 0.15)) !important;\",\n\t\t\t\t\"  background-color: rgba(11, 15, 20, 0.3) !important;\",",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the wallpaper frame clears to transparent again",
		file: "lib/client.wallpaper.js",
		from: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \" {\",\n\t\t\t\"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;\",",
		to: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \" {\",\n\t\t\t\"  background-color: transparent !important;\",",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "清宵 paints its paper again by default",
		file: "lib/client.qingxiao.js",
		from: "en: \"PAPER OPACITY\",\n\t\t\t  def: 0,",
		to: "en: \"PAPER OPACITY\",\n\t\t\t  def: 30,",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "赛博朋克 paints its plate again by default",
		file: "lib/client.cyberpunk.js",
		from: "en: \"PLATE OPACITY\",\n\t\t\t  def: 0,",
		to: "en: \"PLATE OPACITY\",\n\t\t\t  def: 30,",
		scripts: ["scripts/check.mjs"]
	}
];

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
const files = Array.from(new Set(MUTATIONS.map((m) => m.file)));
for (const file of files) {
	if (!beginMutation(file)) {
		console.error("a .mutbak already exists for " + file + "; refusing to start");
		process.exit(2);
	}
}

function run(scripts) {
	for (const script of scripts) {
		try {
			execFileSync(process.execPath, [join(ROOT, script)], {
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
			});
		} catch (error) {
			return true;
		}
	}
	return false;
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
		try { caught = run(m.scripts); } finally { write(m.file, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	for (const file of files) restore(file);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
