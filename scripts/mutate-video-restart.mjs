// Mutation checks for native video restart recovery.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const RUNTIME = "lib/client.wallpaper.js";

const MUTATIONS = [
	{
		name: "a sole video stops looping when rotate and onEnd are stored",
		file: RUNTIME,
		from: "return aliveIn(rotationList()).length <= 1;",
		to: "return false;",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	},
	{
		name: "an ended sole video calls next() without replaying itself",
		file: RUNTIME,
		from: "if (cfg.rotate === true && aliveIn(rotationList()).length > 1) { next(); return; }",
		to: "if (cfg.rotate === true) { next(); return; }",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	},
	{
		name: "readiness events stop nudging a paused native video",
		file: RUNTIME,
		from: "for (const type of [\"loadedmetadata\", \"loadeddata\", \"canplay\", \"seeked\"]) on(type, ready);",
		to: "for (const type of [\"loadedmetadata\", \"loadeddata\", \"canplay\", \"seeked\"]) on(type, () => { if (current()) refreshDrawing(); });",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	},
	{
		name: "the guarded second chance after rejected play() is disabled",
		file: RUNTIME,
		from: "if (nativePlaybackRetried.has(node)) return;",
		to: "if (true) return;",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	},
	{
		name: "the low-resolution poster stays assigned after real frames play",
		file: RUNTIME,
		from: "try { node.poster = \"\"; } catch (error) { /* readonly */ }",
		to: "/* poster property left armed */",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	},
	{
		name: "video retries reuse the same cacheable URL instead of a fresh nonce",
		file: RUNTIME,
		from: "video.src = mediaUrl(entry.token) + \"?wall=\" + mediaSession + \"-\" + mediaLoadSeq;",
		to: "video.src = mediaUrl(entry.token);",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	},
	{
		name: "the old media error listener is never unbound",
		file: RUNTIME,
		from: "if (mediaErrorNode !== null && mediaErrorHandler !== null) {",
		to: "if (false) {",
		scripts: ["scripts/probe-wallpaper-client.mjs"]
	}
];

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
if (!beginMutation(RUNTIME)) {
	console.error("a .mutbak already exists for " + RUNTIME + "; refusing to start");
	process.exit(2);
}

function run(scripts) {
	for (const script of scripts) {
		try {
			execFileSync(process.execPath, [join(ROOT, script)], {
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000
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
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
			dead.push(m.name);
			continue;
		}
		if (hits > 1) {
			console.log("DEAD    " + m.name + "  [ANCHOR AMBIGUOUS x" + hits + "]");
			dead.push(m.name);
			continue;
		}
		write(m.file, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(m.scripts); } finally { write(m.file, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	restore(RUNTIME);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " video-restart mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const name of dead) console.log("  - " + name);
process.exit(1);
