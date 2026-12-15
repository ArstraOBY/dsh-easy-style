// Snapshot the plugin into ../_backups/<id>-v<version>/ and prove the copy.
//
//   node scripts/snapshot.mjs            # write a new snapshot
//   node scripts/snapshot.mjs --dry-run  # check for blockers, write nothing
//   node scripts/snapshot.mjs --force    # snapshot anyway despite residue
//
// Why this exists rather than a copy command:
//
//   1. The directory name must match what `restore.ps1` looks for
//      (`dsh-easy-style-*`). A typo there makes a snapshot the restore script
//      cannot see, which is only discovered when it is needed.
//
//   2. A snapshot taken while the tree is mid-mutation is worse than no
//      snapshot: it captures a broken file and labels it a release. That has
//      already happened once — an aborted mutation left `lib/client.js` in a
//      mutated state next to its `.mutbak`. This refuses to run in that state
//      and says what to remove.
//
//   3. A copy that silently drops a file is indistinguishable from a good one
//      until it is restored. Every file is hashed against the source and a
//      mismatched snapshot is deleted rather than left on disk.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BACKUPS = join(dirname(ROOT), "_backups");

const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry-run");
const FORCE = args.has("--force");

const ID = "dsh-easy-style";

// Leftovers that mean the tree is not in a releasable state. Each one has a
// specific cause; none is harmless:
//
//   *.mutbak        a mutation run was killed before its `finally` restored
//   tmp-*.mjs       a scratch script was never cleaned up
//   *.bak-<stamp>   an editor or a patch left a side-by-side copy
function residue() {
	const found = [];
	const walk = (dir) => {
		for (const name of readdirSync(dir)) {
			if (name === "_backups") continue;
			const full = join(dir, name);
			const st = statSync(full);
			if (st.isDirectory()) {
				// The backup root lives beside the plugin, not inside it.
				if (full === BACKUPS) continue;
				walk(full);
				continue;
			}
			if (/\.mutbak$/.test(name) || /^tmp-.*\.mjs$/.test(name) || /\.bak-/.test(name) || /\.bak$/.test(name)) {
				found.push(relative(ROOT, full).split("\\").join("/"));
			}
		}
	};
	walk(ROOT);
	return found.sort();
}

function walkFiles(dir, out, base = dir) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		const st = statSync(full);
		if (st.isDirectory()) walkFiles(full, out, base);
		else out.push(full);
	}
	return out;
}

function hashOf(path) {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function fail(message) {
	console.error("snapshot: " + message);
	process.exit(1);
}

const pkgPath = join(ROOT, "package.json");
if (!existsSync(pkgPath)) fail("no package.json at " + ROOT);
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
const version = String(pkg.version || "");
if (version === "") fail("package.json has no version");

console.log(ID + " v" + version);
console.log("source: " + ROOT);

// ── 1. refuse to snapshot a tree that is mid-edit ──
const dirty = residue();
if (dirty.length > 0) {
	console.log("");
	console.log("residue found (" + dirty.length + "):");
	for (const f of dirty) console.log("  " + f);
	if (!FORCE) {
		console.log("");
		fail("the tree is not in a releasable state. Remove the files above, or re-run with --force to snapshot anyway.");
	}
	console.log("");
	console.log("--force given: continuing with residue present.");
}

// ── 2. the directory name must match what restore.ps1 looks for ──
const name = ID + "-v" + version;
const dest = join(BACKUPS, name);
console.log("target: " + dest);

if (existsSync(dest)) {
	if (!FORCE) fail("a snapshot for v" + version + " already exists. Move it aside, or re-run with --force to replace it.");
	console.log("--force given: replacing the existing snapshot.");
}

if (DRY) {
	console.log("");
	console.log("--dry-run: no files written. Everything checks out.");
	process.exit(0);
}

// ── 3. copy ──
if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
mkdirSync(BACKUPS, { recursive: true });
cpSync(ROOT, dest, { recursive: true });

// ── 4. prove the copy ──
const sourceFiles = walkFiles(ROOT, []).sort();
const bad = [];
const missing = [];

for (const src of sourceFiles) {
	const rel = relative(ROOT, src);
	const copy = join(dest, rel);
	if (!existsSync(copy)) { missing.push(rel); continue; }
	if (hashOf(src) !== hashOf(copy)) bad.push(rel);
}

if (missing.length > 0 || bad.length > 0) {
	for (const f of missing) console.error("  missing: " + f);
	for (const f of bad) console.error("  differs: " + f);
	// A snapshot that is wrong is worse than none: remove it rather than leave
	// something that looks restorable.
	rmSync(dest, { recursive: true, force: true });
	fail("copy did not verify; the partial snapshot was removed");
}

// ── 5. manifest, so a later comparison needs no source tree ──
const lines = [];
lines.push("# " + ID + " v" + version);
lines.push("time: " + new Date().toISOString());
lines.push("source: " + ROOT);
lines.push("files: " + sourceFiles.length);
lines.push("");
lines.push("## path | bytes | sha256 (first 12)");
for (const src of sourceFiles) {
	const rel = relative(ROOT, src).split("\\").join("/");
	const buf = readFileSync(src);
	lines.push(rel + " | " + buf.length + " | " + hashOf(src).slice(0, 12).toUpperCase());
}
writeFileSync(join(dest, "MANIFEST.txt"), lines.join("\r\n"), "utf8");

const total = sourceFiles.reduce((sum, f) => sum + statSync(f).size, 0);
const mb = (total / (1024 * 1024)).toFixed(2);
console.log("");
console.log("verified: " + sourceFiles.length + " files, " + mb + " MB, every hash matched");
console.log("snapshot: " + dest);
console.log("restore : .\\restore.ps1 -Name " + name);
