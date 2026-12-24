// Write the vendor snapshot into the easy-style plugin. Shared by the CLI
// (`sync-vendor.mjs`) and by `forge`, which syncs automatically after a
// successful generation.
//
// Why one implementation: the CLI and the auto-sync must produce byte-identical
// snapshots, or `--check` reports drift that no command can fix. Keeping the
// writing here and the counting in `vendor-manifest.js` means both callers agree
// by construction.

import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { expectedVendor, DEFAULT_VENDOR_DEST } from "./vendor-manifest.js";

function sameFile(a, b) {
	try {
		const sa = statSync(a);
		const sb = statSync(b);
		if (sa.size !== sb.size) return false;
		return readFileSync(a).equals(readFileSync(b));
	} catch {
		return false;
	}
}

/**
 * Bring the snapshot up to date.
 *
 * Incremental on purpose. `forge` calls this after every successful generation,
 * and rewriting 340 KB each time is wasteful — worse, a full delete-and-copy can
 * momentarily leave the plugin without its framework while DSH is reading it.
 * Files are compared by size then bytes; only differences are written, and
 * files that no longer exist upstream are removed.
 *
 * Returns { changed, written, removed, skipped } so a caller can stay quiet when
 * there was nothing to do.
 */
export function syncVendor(dest) {
	const target = dest === undefined ? DEFAULT_VENDOR_DEST : dest;
	const { files, manifest } = expectedVendor();

	// No plugin on this machine: nothing to keep in step, and creating a
	// directory tree at a default path that does not exist would be surprising.
	if (!existsSync(dirname(target))) {
		return { changed: false, written: 0, removed: 0, skipped: files.length, reason: "no-bundle" };
	}

	mkdirSync(target, { recursive: true });

	let written = 0;
	let skipped = 0;
	const wanted = new Set();

	for (const f of files) {
		const to = join(target, f.rel);
		wanted.add(f.rel.replace(/\\/g, "/"));
		if (sameFile(f.abs, to)) {
			skipped += 1;
			continue;
		}
		mkdirSync(dirname(to), { recursive: true });
		writeFileSync(to, readFileSync(f.abs));
		written += 1;
	}

	// Remove files that no longer exist upstream, so a deleted tool does not linger
	// in the snapshot and shadow the one the framework actually has.
	let removed = 0;
	const walk = (dir, rel) => {
		for (const name of readdirSafe(dir)) {
			const abs = join(dir, name);
			const r = (rel === "" ? name : rel + "/" + name);
			if (statSync(abs).isDirectory()) {
				walk(abs, r);
				// Drop the directory if it became empty.
				if (readdirSafe(abs).length === 0) rmSync(abs, { recursive: true, force: true });
			} else if (name !== "VENDOR.json" && !wanted.has(r)) {
				rmSync(abs, { force: true });
				removed += 1;
			}
		}
	};
	walk(target, "");

	const manifestPath = join(target, "VENDOR.json");
	const manifestText = JSON.stringify(manifest, null, 2) + "\n";
	let manifestChanged = true;
	try {
		manifestChanged = readFileSync(manifestPath, "utf8") !== manifestText;
	} catch {
		manifestChanged = true;
	}
	if (manifestChanged) writeFileSync(manifestPath, manifestText, "utf8");

	return {
		changed: written > 0 || removed > 0 || manifestChanged,
		written,
		removed,
		skipped,
		manifest
	};
}

function readdirSafe(dir) {
	try {
		return readdirSync(dir);
	} catch {
		return [];
	}
}
