// Guard for the mutation harnesses.
//
// A mutation script writes the mutated file, runs the suite, and restores in a
// `finally`. If the PROCESS is killed — a tool-call timeout, an aborted call —
// `finally` never runs and the mutated file is left on disk with its `.mutbak`
// beside it. That has now happened twice, and both times the next turn started
// from a silently broken file.
//
// This module makes the failure visible instead:
//   - `beginMutation(file)` records a backup and a marker;
//   - `restoreAll()` puts every recorded file back;
//   - `sweep()` runs FIRST at the start of any harness and repairs leftovers.
import { readFileSync, writeFileSync, existsSync, unlinkSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SUFFIX = ".mutbak";
// Resolved from THIS file, not from `process.cwd()`. A relative path works when
// the harness is launched from the project root and silently finds nothing when
// it is launched from `scripts/` — which is exactly how a sweep reported
// "nothing to repair" while a corrupted file sat on disk.
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function abs(file) {
	return join(ROOT, file);
}

// Repair whatever a previous run left behind. Safe to call at any time.
export function sweep() {
	const repaired = [];
	// `lib/index.js` is listed too: the host half now carries logic worth
	// mutating (the autostart sweep), and a killed run there would leave the
	// server entry broken with nothing to repair it.
	// The release workflow and the publishing guide are listed for the same
	// reason: the release-pipeline contract mutates them, and a killed run
	// would otherwise ship a workflow that can no longer publish.
	for (const file of [
		"lib/client.js",
		"lib/client.qingxiao.js",
		"lib/client.cyberpunk.js",
		"lib/client.wallpaper.js",
		"lib/index.js",
		".github/workflows/release.yml",
		"PUBLISHING.md"
	]) {
		const bak = abs(file) + SUFFIX;
		if (!existsSync(bak)) continue;
		copyFileSync(bak, abs(file));
		unlinkSync(bak);
		repaired.push(file);
	}
	return repaired;
}

export function beginMutation(file) {
	const bak = abs(file) + SUFFIX;
	if (existsSync(bak)) return false;   // an earlier run never restored
	copyFileSync(abs(file), bak);
	return true;
}

export function restore(file) {
	const bak = abs(file) + SUFFIX;
	if (!existsSync(bak)) return;
	copyFileSync(bak, abs(file));
	unlinkSync(bak);
}

export function read(file) {
	return readFileSync(abs(file), "utf8");
}

export function write(file, text) {
	writeFileSync(abs(file), text, "utf8");
}

// Runs the assertion suite and answers "did it fail?".
//
// Absolute paths and an explicit `cwd`. A relative `"scripts/check.mjs"`
// resolves against `process.cwd()`, so the same harness launched from
// `scripts/` cannot find the suite — the spawn throws, the throw is counted as
// "not caught", and the harness reports mutations as DEAD when they had in fact
// been caught. That happened while verifying 0.15.6.
export function makeRunner() {
	const check = join(ROOT, "scripts", "check.mjs");
	return function run() {
		try {
			execFileSync(process.execPath, [check], {
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
				cwd: ROOT,
				// A mutation can turn a finite loop into an infinite one. Without
				// this the spawn never returns and the whole harness hangs — which
				// is what killed two runs while verifying 0.15.6.
				timeout: 120000
			});
			return false;
		} catch (error) {
			// A hang IS a detection: the mutated code could not even finish.
			if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return true;
			const text = String(error.stdout || "") + String(error.stderr || "");
			return (text.match(/^FAIL /gm) || []).length > 0
				|| /harness failed|SyntaxError|ReferenceError|Maximum call stack/.test(text);
		}
	};
}
