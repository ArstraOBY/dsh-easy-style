// Mutation test for 0.23.0: autostart must own the startup FOLDER.
//
// Each mutation undoes one half of the rewrite and must turn the suite red.
// The ones that matter most are the two the old code got wrong: matching by a
// single fixed name, and trusting an exe path without looking at the disk.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const HOST = "lib/index.js";
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
if (!beginMutation(HOST)) {
	console.error("a .mutbak already exists for " + HOST + "; refusing to start");
	process.exit(2);
}

const MUTATIONS = [
	{
		name: "the startup folder never falls back to USERPROFILE",
		from: '\t\t|| (process.env.USERPROFILE ? join(process.env.USERPROFILE, "AppData", "Roaming") : "");',
		to: '\t\t|| "";'
	},
	{
		name: "the folder scan goes back to one fixed name",
		from: "\t\tconst names = (await readdirAsync(STARTUP_DIR)).filter(looksLikeDshName).sort((a, b) => a.localeCompare(b));",
		to: "\t\tconst names = existsSync(shortcutPath()) ? [SHORTCUT_NAME] : [];"
	},
	{
		name: "a name that is not even a .lnk counts as an entry",
		from: "/\\.lnk$/i.test(name)",
		to: "/\\.lnk/i.test(name)"
	},
	{
		name: "the exe check stops looking at the disk",
		from: "\t\treturn statSync(path).isFile();",
		to: "\t\treturn true;"
	},
	{
		name: "the deletion stops verifying",
		from: "\t\tif (!existsSync(path)) return true;",
		to: "\t\treturn true;"
	},
	{
		name: "a failed delete is never reported",
		from: "\t\tif (sweep.remaining.length > 0) {",
		to: "\t\tif (false) {"
	},
	{
		name: "the created shortcut is never read back",
		from: "\tconst index = await readShortcutIndex();\n\tconst created = index === null",
		to: "\tconst index = null;\n\tconst created = index === null"
	},
	{
		name: "the sweep deletes by name instead of reading the target",
		from: "\t\t: index.filter(shouldRemove);",
		to: "\t\t: names.map((name) => ({ name, path: join(STARTUP_DIR, name), target: \"\" }));"
	},
	{
		name: "the snapshot stops shipping the folder",
		from: "\t\tshortcuts,\n",
		to: "\t\tshortcuts: [],\n"
	},
	{
		name: "the switch counts a decoy name as an entry",
		from: "\treturn (await ownedShortcutNames()).length > 0;",
		to: "\treturn (await dshShortcutNames()).length > 0;"
	},
	{
		name: "a leftover that was never a candidate is reported as a failure",
		from: "\t\tif (!entries.some((entry) => entry.name === name)) continue;",
		to: "\t\tif (false) continue;"
	},
	{
		name: "boot no longer repairs a stale entry",
		from: "\tif (isWin && state.managed === true && state.autoStart === false) {",
		to: "\tif (false) {"
	},
	{
		name: "the client cannot ask for a cleanup pass",
		from: '\t\tif (parsed.action === "cleanup" && isWin) {',
		to: "\t\tif (false) {"
	}
];

function run() {
	try {
		execFileSync(process.execPath, [CHECK], {
			encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000
		});
		return false;
	} catch (error) {
		if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return true;
		const text = String(error.stdout || "") + String(error.stderr || "");
		return (text.match(/^FAIL /gm) || []).length > 0
			|| /harness failed|SyntaxError|ReferenceError/.test(text);
	}
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(HOST);
		if (!src.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
			continue;
		}
		write(HOST, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(); } finally { write(HOST, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	restore(HOST);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
