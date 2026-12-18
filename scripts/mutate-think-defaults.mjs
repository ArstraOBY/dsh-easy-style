// Mutation checks for built-in whale-girl thinking defaults, the always-on
// reduced-motion overrides and the personalization panel order.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = "lib/client.js";
const HOST = "lib/index.js";

const MUTATIONS = [
	{
		name: "first-run default seeding is removed from startup",
		file: HUB,
		from: "\t\t\t\tensureThinkDefaults();\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "first-run seeding overwrites an existing user's records",
		file: HUB,
		from: "if (localStorage.getItem(key) !== null) return false;",
		to: "if (false) return false;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the built-in whale-girl copy loses one of its ten lines",
		file: HUB,
		from: "\t\t\t\"幻方鱼塘吐泡泡，正在测算最优路径\",\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "built-in packs become directly editable and deletable",
		file: HUB,
		from: "if (target.builtin === true && (action.kind === \"update\" || action.kind === \"delete\")) {",
		to: "if (false) {",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a legacy stored motion=false disables the hidden override again",
		file: HUB,
		from: "\t\t\tconst out = JSON.parse(JSON.stringify(PERSONAL_DEFAULTS));\n\t\t\tif (stored === null || typeof stored !== \"object\") return out;",
		to: "\t\t\tconst out = JSON.parse(JSON.stringify(PERSONAL_DEFAULTS));\n\t\t\tif (stored !== null && typeof stored === \"object\" && typeof stored.motion === \"boolean\") out.motion = stored.motion;\n\t\t\tif (stored === null || typeof stored !== \"object\") return out;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the bundled whale-girl asset is served with the wrong MIME type",
		file: HOST,
		from: "type: \"image/gif\"",
		to: "type: \"image/png\"",
		scripts: ["scripts/probe-system-host.mjs"]
	},
	{
		name: "wallpaper reduced-motion override returns to off by default",
		file: HUB,
		from: "\t\t\tignoreReducedMotion: true,\n\t\t\trotate: false,",
		to: "\t\t\tignoreReducedMotion: false,\n\t\t\trotate: false,",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "wallpaper config reads stop forcing the reduced-motion override on",
		file: HUB,
		from: "\t\t\tout.ignoreReducedMotion = true;",
		to: "\t\t\tout.ignoreReducedMotion = out.ignoreReducedMotion === true;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the hidden always-play wallpaper row returns to playback settings",
		file: HUB,
		from: "\t\t\t\t\th(\"section\", { className: \"easy-sec\", key: \"sound\" },",
		to: "\t\t\t\t\ttoggle(\"始终播放动态壁纸\", \"ignoreReducedMotion\", \"旧行\"),\n\t\t\t\t\th(\"section\", { className: \"easy-sec\", key: \"sound\" },",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "custom thinking disappears from the top of the personalization page",
		file: HUB,
		from: "\t\t\t\t\th(ThinkPanel, { key: \"think\", onChange: bump }),\n",
		to: "",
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
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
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
	console.log("all " + MUTATIONS.length + " default/layout mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
