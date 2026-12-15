// Inspect the desktop shell's localStorage for the wallpaper keys. Read-only.
//
//   node scripts/probe-storage-peek.mjs                    # keys + summaries
//   node scripts/probe-storage-peek.mjs --context <key>    # raw record windows
//
// The reader lives in `lib-storage.mjs`; see that file for why a naive one
// reports a present key as absent.

import { readKey, leveldbDir, loadStorage } from "./lib-storage.mjs";

const want = process.argv.includes("--context") ? process.argv[process.argv.indexOf("--context") + 1] : null;
const raw = loadStorage();
if (raw === null) {
	console.log("cannot read " + leveldbDir());
	process.exit(1);
}

if (want === null) {
	const ascii = raw.toString("latin1").replace(/\u0000/g, "");
	const keys = new Set();
	for (const m of ascii.matchAll(/easy-[a-z][a-z0-9-]*/g)) keys.add(m[0]);
	console.log("keys: " + [...keys].sort().join(", "));
	console.log("");
	for (const key of ["easy-wallpaper", "easy-wallpaper-list", "easy-wallpaper-we", "easy-wallpaper-rotations"]) {
		const value = readKey(raw, key);
		if (value === null) { console.log(key + ": absent"); continue; }
		const summary = [];
		for (const [k, v] of Object.entries(value)) {
			if (Array.isArray(v)) summary.push(k + "[" + v.length + "]");
			else if (typeof v === "object" && v !== null) summary.push(k + "{...}");
			else summary.push(k + "=" + JSON.stringify(v));
		}
		console.log(key + ": " + summary.join(" "));
	}
	process.exit(0);
}

// Raw windows, so a shifted record can be told from a missing one.
const at0 = raw.indexOf(Buffer.from(want, "latin1"));
if (at0 === -1) { console.log("not found"); process.exit(0); }
console.log("--- @" + at0 + " (utf16le view)");
console.log(JSON.stringify(Buffer.from(raw).slice(at0, at0 + 240).toString("utf16le").slice(0, 120)));
console.log("--- @" + at0 + " (latin1 view)");
console.log(JSON.stringify(Buffer.from(raw).slice(at0, at0 + 240).toString("latin1").replace(/\u0000/g, "").slice(0, 120)));
