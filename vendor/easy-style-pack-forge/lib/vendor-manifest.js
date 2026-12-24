// What the vendor snapshot should contain, computed from the framework itself.
//
// Shared by `sync-vendor.mjs` (which writes the snapshot) and `selfcheck.mjs`
// (which verifies it). Both must count the same way: if the copier and the checker
// disagree about which files belong in the snapshot, the check produces noise
// instead of a verdict.

import { readdirSync, statSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FORGE_VERSION } from "./version.js";

// `fileURLToPath`, not `new URL().pathname`: on Windows the latter keeps the
// leading slash and percent-encodes the space in "My AI", so every path below
// resolves to something that does not exist and the walk returns nothing.
export const FRAMEWORK_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Directories and files copied verbatim. `spec/` matters: a new pack is made by
// copying a reference spec, and without the shipped ones a fresh user has no
// starting point.
export const INCLUDE = ["lib", "tools", "spec", "integrations", "FRAMEWORK.md", "README.md"];

// Anything under these names is skipped wherever it appears. `out/` is generated
// chunks and screenshots, `.tmp/` is rollback snapshots — neither is source.
export const SKIP = new Set([".tmp", "out", "node_modules", ".git", ".cdp-bar", ".cdp-shot"]);

// The easy-style plugin embeds the Skill documents and a snapshot of the
// framework (`skills/easy-style-pack-forge/` + `vendor/easy-style-pack-forge/`).
// There is no separate Skill bundle any more: this is the one destination that
// `sync-vendor.mjs` and `forge` write to.
export const PLUGIN_ROOT = "D:\\My AI\\Plugin\\dsh-easy-style";
export const DEFAULT_VENDOR_DEST = join(PLUGIN_ROOT, "vendor", "easy-style-pack-forge");
export const PLUGIN_SKILL_DIR = join(PLUGIN_ROOT, "skills", "easy-style-pack-forge");

function walk(rel) {
	const abs = join(FRAMEWORK_ROOT, rel);
	const st = statSync(abs);
	if (st.isFile()) return [{ rel: rel.replace(/\\/g, "/"), abs, size: st.size }];
	const out = [];
	for (const name of readdirSync(abs)) {
		if (SKIP.has(name)) continue;
		out.push(...walk(join(rel, name)));
	}
	return out;
}

/**
 * The file list and manifest the snapshot should have right now.
 *
 * The manifest carries the framework version, the file count and the total byte
 * size. Those three are enough to tell "the snapshot is stale" from "the snapshot
 * is current" without hashing 35 files on every selfcheck.
 */
export function expectedVendor() {
	const files = [];
	for (const entry of INCLUDE) {
		if (!existsSync(join(FRAMEWORK_ROOT, entry))) continue;
		files.push(...walk(entry));
	}
	return {
		files,
		manifest: {
			framework: "easy-style-pack-forge",
			version: FORGE_VERSION,
			files: files.length,
			bytes: files.reduce((n, f) => n + f.size, 0)
		}
	};
}
