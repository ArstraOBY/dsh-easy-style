// Mutation test for the 0.25.0 界面不透明度 fix.
//
// The slider was inert while a wallpaper played: the wallpaper chunk's
// structural clear (later in document order, same specificity) cleared the
// frame and its ::before to `transparent` after the tint rule, and the plate
// layer sat at z-index 0 — ABOVE the interface — so 100% could not hide it.
//
// Every mutation below reverts one piece of the fix and must be caught by
// check.mjs (static shape). A survivor means the guard is decorative.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const WALL = "lib/client.wallpaper.js";
const HUB = "lib/client.js";
const GATE = "[data-easy-ui=\\\"on\\\"]";

const MUTATIONS = [
	{ name: "the wallpaper structural clear puts the frame back in its clear list", file: WALL, from: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \" *:not([class*='lc-'])\" + POPUP_EXEMPT + \" {\",", to: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \",\",\n\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \" *:not([class*='lc-'])\" + POPUP_EXEMPT + \" {\",", scripts: ["scripts/check.mjs"] },
	{ name: "the wallpaper titlebar band goes back to carrying the tint", file: WALL, from: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \"::before {\",\n\t\t\t\"  background-color: transparent !important;\",", to: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \"::before {\",\n\t\t\t\"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;\",", scripts: ["scripts/check.mjs"] },
	{ name: "the wallpaper frame tint falls back to the old 100% default", file: WALL, from: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \" {\",\n\t\t\t\"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 15%), transparent) !important;\",", to: "\t\t\t\"body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"] \" + SHELL_FRAME + \" {\",\n\t\t\t\"  background-color: color-mix(in srgb, var(--dsw-alias-bg-base, #0b0f14) var(--easy-ui-a, 100%), transparent) !important;\",", scripts: ["scripts/check.mjs"] },
	{ name: "the wallpaper yield rules stop being gated on the ui attribute", file: WALL, from: "\t\t\t\"html:has(body[\" + HOST_ATTR + \"][data-easy-ui=\\\"on\\\"]) {\",", to: "\t\t\t\"html:has(body[\" + HOST_ATTR + \"]]) {\",", scripts: ["scripts/check.mjs"] },
	{ name: "the plate layer sits above the interface again (z-index 0)", file: HUB, from: "\t\t\t\t\"#\" + PLATE_ID + \" { position: fixed; inset: 0; z-index: -1;\",", to: "\t\t\t\t\"#\" + PLATE_ID + \" { position: fixed; inset: 0; z-index: 0;\",", scripts: ["scripts/check.mjs"] },
	{ name: "the plate yield rule drops its ui gate", file: HUB, from: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \" *:not([class*='lc-']):not(dialog, dialog *):not([role='dialog'], [role='dialog'] *):not([role='alertdialog'], [role='alertdialog'] *):not([aria-modal='true'], [aria-modal='true'] *):not([aria-haspopup='dialog'], [aria-haspopup='dialog'] *):not([popover], [popover] *):not([data-shortcut-modal], [data-shortcut-modal] *) {\",", to: "\t\t\t\t\"body:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \" *:not([class*='lc-']):not(dialog, dialog *):not([role='dialog'], [role='dialog'] *):not([role='alertdialog'], [role='alertdialog'] *):not([aria-modal='true'], [aria-modal='true'] *):not([aria-haspopup='dialog'], [aria-haspopup='dialog'] *):not([popover], [popover] *):not([data-shortcut-modal], [data-shortcut-modal] *) {\",", scripts: ["scripts/check.mjs"] },
	{ name: "the plate yield rule drops its popup exemption", file: HUB, from: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \" *:not([class*='lc-']):not(dialog, dialog *):not([role='dialog'], [role='dialog'] *):not([role='alertdialog'], [role='alertdialog'] *):not([aria-modal='true'], [aria-modal='true'] *):not([aria-haspopup='dialog'], [aria-haspopup='dialog'] *):not([popover], [popover] *):not([data-shortcut-modal], [data-shortcut-modal] *) {\",", to: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \" * {\",", scripts: ["scripts/check.mjs"] },
	{ name: "the plate yield rule clears the frame box itself too", file: HUB, from: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \" *:not([class*='lc-']):not(dialog, dialog *):not([role='dialog'], [role='dialog'] *):not([role='alertdialog'], [role='alertdialog'] *):not([aria-modal='true'], [aria-modal='true'] *):not([aria-haspopup='dialog'], [aria-haspopup='dialog'] *):not([popover], [popover] *):not([data-shortcut-modal], [data-shortcut-modal] *) {\",", to: "\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \",\",\n\t\t\t\t\"body[data-easy-ui=\\\"on\\\"]:has(#\" + PLATE_ID + \") \" + SHELL_FRAME_SELECTOR + \" *:not([class*='lc-']):not(dialog, dialog *):not([role='dialog'], [role='dialog'] *):not([role='alertdialog'], [role='alertdialog'] *):not([aria-modal='true'], [aria-modal='true'] *):not([aria-haspopup='dialog'], [aria-haspopup='dialog'] *):not([popover], [popover] *):not([data-shortcut-modal], [data-shortcut-modal] *) {\",", scripts: ["scripts/check.mjs"] }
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
