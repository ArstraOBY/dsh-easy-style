// Mutation checks for the P0 steady-state reductions. Each mutation restores
// one old cost or removes one guard; the targeted suite must turn red.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = "lib/client.js";
const WALL = "lib/client.wallpaper.js";
const HOST = "lib/index.js";

const MUTATIONS = [
	{
		name: "surface sweep is no longer stopped on teardown",
		file: HUB,
		from: "\t\t\t\tpush(() => stopSurfaceSweep(true));\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the surface sweep is painted from the think tick again",
		file: HUB,
		from: "\t\t\t\tensureRowMotion();\n\t\t\t\t// Snapshots must be taken WHILE the row exists.",
		to: "\t\t\t\tensureRowMotion();\n\t\t\t\tpaintLooseSurfaces();\n\t\t\t\t// Snapshots must be taken WHILE the row exists.",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a dirty burst arms a second surface timer",
		file: HUB,
		from: "if (!scan.active || !scan.dirty || scan.timer !== 0) return;",
		to: "if (!scan.active || !scan.dirty) return;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the wallpaper runtime loads while disabled",
		file: HUB,
		from: "if (disposed || !wallEnabled()) return;",
		to: "if (disposed) return;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "wallpaper diagnostics return to every configure",
		file: HUB,
		from: "\t\t\t\t\truntime.configure(conf);\n",
		to: "\t\t\t\t\truntime.configure(conf);\n\t\t\t\t\tconsole.info(\"dsh-easy-style: wallpaper state\", runtime.diagnose(conf));\n",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the wallpaper panel publishes unchanged snapshots",
		file: HUB,
		from: "if (signature === lastSignature) return;",
		to: "if (false) return;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a static image falls through to the video frame loop",
		file: WALL,
		from: "\t\tif (node.tagName === \"IMG\") {\n\t\t\tstopLoop();\n\t\t\tdrawStillIfReady(false);\n\t\t\treturn;\n\t\t}\n\t\tif (node.tagName !== \"VIDEO\") {\n\t\t\tstopLoop();\n\t\t\treturn;\n\t\t}",
		to: "\t\tif (node.tagName === \"IMG\") {\n\t\t\tstopLoop();\n\t\t\tdrawStillIfReady(false);\n\t\t}\n\t\tif (false) {\n\t\t\tstopLoop();\n\t\t\treturn;\n\t\t}",
		scripts: ["scripts/probe-wallpaper-p0.mjs"]
	},
	{
		name: "presented video frames bypass the fps cap",
		file: WALL,
		from: "\t\t\t\tif (now - lastDraw >= interval - 1) {\n\t\t\t\t\tlastDraw = now;\n\t\t\t\t\tdrawFrame();\n\t\t\t\t}\n\t\t\t\tif (scheduleVideo !== null) scheduleVideo();",
		to: "\t\t\t\tif (true) {\n\t\t\t\t\tlastDraw = now;\n\t\t\t\t\tdrawFrame();\n\t\t\t\t}\n\t\t\t\tif (scheduleVideo !== null) scheduleVideo();",
		scripts: ["scripts/probe-wallpaper-p0.mjs"]
	},
	{
		name: "the sleep heartbeat returns to a high-frequency timer",
		file: WALL,
		from: "const SLEEP_BEAT_MS = 4000;",
		to: "const SLEEP_BEAT_MS = 16;",
		scripts: ["scripts/probe-wallpaper-p0.mjs"]
	},
	{
		name: "automatic maximize loses its single-flight guard",
		file: HOST,
		from: "if (maximizeRun !== null) return maximizeRun;",
		to: "if (false) return maximizeRun;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the shortcut cache ignores its fingerprint",
		file: HOST,
		from: "if (cached.generation === generation && cached.key === current.key) {",
		to: "if (cached.generation === generation && true) {",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the host entry reintroduces synchronous PowerShell",
		file: HOST,
		from: "function runPowerShell(script, timeout = 20000) {",
		to: "// spawnSync\nfunction runPowerShell(script, timeout = 20000) {",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the surface scanner forgets every rejected node",
		file: HUB,
		from: "if (SURFACE_CHECKED.has(el)) continue;",
		to: "if (false) continue;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the surface scanner consumes the whole frame in one blocking slice",
		file: HUB,
		from: "clock() - started >= 4",
		to: "false",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "cleared dialog trigger buttons lose their tint qualification",
		file: HUB,
		from: "const qualifies = trigger || border > 0",
		to: "const qualifies = border > 0",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "aria-haspopup trigger buttons become popup surfaces again",
		file: HUB,
		from: "const POPUP_SURFACE_MATCH = POPUP_HOST_MATCH\n\t\t\t.split(\", \")\n\t\t\t.filter((sel) => sel !== \"[aria-haspopup='dialog']\")\n\t\t\t.join(\", \");",
		to: "const POPUP_SURFACE_MATCH = POPUP_HOST_MATCH;",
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
			const text = String(error.stdout || "") + String(error.stderr || "");
			return (text.match(/^FAIL /gm) || []).length > 0
				|| /PROBE|FAILED|NOT caught|harness failed|SyntaxError|ReferenceError|AssertionError/.test(text)
				|| error.status !== 0;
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
	console.log("all " + MUTATIONS.length + " P0 mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
