// Copy the framework into the easy-style plugin's `vendor/` directory.
//
// The easy-style plugin is the only home of the style-pack-forge Skill now:
// `skills/easy-style-pack-forge/` holds the Skill documents and
// `vendor/easy-style-pack-forge/` holds this framework snapshot. Both ships
// together in the GitHub repository `ArstraOBY/dsh-easy-style`.
//
// `forge` calls the same routine after every successful generation, so this
// command is mainly for the cases forge cannot cover: a docs-only edit, or a
// snapshot that drifted by hand.
//
//   node tools/sync-vendor.mjs                 write into the plugin vendor path
//   node tools/sync-vendor.mjs --check         report whether vendor/ is current
//   node tools/sync-vendor.mjs --dest <dir>    write elsewhere

import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { expectedVendor, DEFAULT_VENDOR_DEST } from "../lib/vendor-manifest.js";
import { syncVendor } from "../lib/vendor-sync.js";

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const destIndex = args.indexOf("--dest");
const DEST = destIndex > 0 && args[destIndex + 1] !== undefined
	? resolve(args[destIndex + 1])
	: DEFAULT_VENDOR_DEST;

if (checkOnly) {
	const manifest = expectedVendor().manifest;
	const target = join(DEST, "VENDOR.json");
	if (!existsSync(target)) {
		console.log("vendor: MISSING (" + DEST + ")");
		process.exit(1);
	}
	const have = JSON.parse(readFileSync(target, "utf8"));
	const same = have.version === manifest.version && have.files === manifest.files;
	console.log("vendor: " + (same ? "current" : "STALE") + " — " + DEST);
	console.log("  vendor  " + have.version + "  " + have.files + " files  " + (have.bytes / 1024).toFixed(1) + " KB");
	console.log("  source  " + manifest.version + "  " + manifest.files + " files  " + (manifest.bytes / 1024).toFixed(1) + " KB");
	process.exit(same ? 0 : 1);
}

const result = syncVendor(DEST);
if (result.reason === "no-bundle") {
	console.log("vendor: skipped — no easy-style plugin at " + DEST);
	process.exit(0);
}
if (!result.changed) {
	console.log("vendor: already current (" + result.skipped + " files)");
	process.exit(0);
}
console.log("vendored forge " + result.manifest.version + " → " + DEST);
console.log("  wrote " + result.written + ", removed " + result.removed
	+ ", unchanged " + result.skipped + "  (" + result.manifest.files + " files, "
	+ (result.manifest.bytes / 1024).toFixed(1) + " KB)");
