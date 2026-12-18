// Mutation checks for P1: main-thread watchers, host-style cache, wallpaper
// rotation banking and asynchronous host wallpaper I/O.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = "lib/client.js";
const WALL = "lib/client.wallpaper.js";
const HOST = "lib/wallpaper.js";
const THUMBS = "lib/wallpaper-thumbs.js";

const MUTATIONS = [
	{
		name: "the think watcher leaves its observer attached while hidden",
		file: HUB,
		from: "if (document.hidden === true) { disarmClock(); disconnectObserver(); cancelQueued(); }",
		to: "if (document.hidden === true) { disarmClock(); cancelQueued(); }",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the think clock runs without a running row",
		file: HUB,
		from: "if (row !== null && document.hidden !== true) {",
		to: "if (true) {",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the host animation cache is never read",
		file: HUB,
		from: "if (cached !== null) return cached;",
		to: "if (false) return cached;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the host animation cache never invalidates",
		file: HUB,
		from: "if (changed) { cached.sweep = null; cached.highlight = null; }",
		to: "if (false) { cached.sweep = null; cached.highlight = null; }",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the working fallback poll returns to 450ms",
		file: HUB,
		from: "timer = setInterval(refresh, 1000);",
		to: "timer = setInterval(refresh, 450);",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a paused rotation forgets its banked remainder",
		file: WALL,
		from: "rotationRemaining = Math.max(0, rotationDeadline - nowMs());",
		to: "rotationRemaining = 0;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "manual pause stops holding the rotation clock",
		file: WALL,
		from: "pausedBy.manual || pausedBy.blur || pausedBy.hidden || pausedBy.sleep || pageFrozen",
		to: "pausedBy.blur || pausedBy.hidden || pausedBy.sleep || pageFrozen",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the host list ignores its cache TTL",
		file: HOST,
		from: "Date.now() - hit.at < ttl",
		to: "false",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "concurrent thumbnail misses stop sharing a build",
		file: HOST,
		from: "let pending = thumbBuilds.get(key);",
		to: "let pending;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the thumbnail queue becomes unbounded",
		file: THUMBS,
		from: "error.code = \"QUEUE_FULL\";",
		to: "error.code = \"OTHER\";",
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
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000
			});
		} catch (error) {
			if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return true;
			return true;
		}
	}
	return false;
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(m.file);
		if (!src.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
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
	console.log("all " + MUTATIONS.length + " P1 mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
