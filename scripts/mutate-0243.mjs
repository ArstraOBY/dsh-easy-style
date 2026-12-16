// Mutation test for the 0.24.2 卡顿 fixes (A/B/C).
//
// Every one of these is a fix that still LOOKS right after removal: a cache
// that never clears, a memo that never validates, a tick that samples again,
// a draft that writes on every event, a commit that writes nothing, and the
// two settle paths the panel leans on. A survivor means the assertion is
// decorative.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "the read cache survives a write",
		file: "lib/client.js",
		from: "\t\t\t// here: this is the one place the stored value can change.\n\t\t\tif (key === THINK_PATTERNS_KEY || key === THINK_COPIES_KEY || key === PERSONAL_KEY) invalidateReadCache();",
		to: "\t\t\t// here: this is the one place the stored value can change.",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a row that lost its marker stays in the memo",
		file: "lib/client.js",
		from: "\t\t\t\t&& typeof cached.getAttribute === \"function\"\n\t\t\t\t&& cached.getAttribute(\"data-chat-running\") !== null;",
		to: "\t\t\t\t&& typeof cached.getAttribute === \"function\";",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the watch loop goes back to sampling twice a second",
		file: "lib/client.js",
		from: "\t\t\tconst timer = setInterval(tick, 1000);\n\t\t\tstops.push(() => clearInterval(timer));",
		to: "\t\t\tconst timer = setInterval(tick, 500);\n\t\t\tstops.push(() => clearInterval(timer));",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a drag writes storage on every event again",
		file: "lib/client.js",
		from: "\t\t\tpersonalLive.record = next;\n\t\t\tpersonalLive.dirty = true;\n\t\t\tapplyPersonal(next);",
		to: "\t\t\tpersonalLive.record = next;\n\t\t\tpersonalLive.dirty = true;\n\t\t\twritePersonal(next);\n\t\t\tapplyPersonal(next);",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a drag is committed without ever being persisted",
		file: "lib/client.js",
		from: "\t\t\twritePersonal(record);\n\t\t\temitCfg();\n\t\t\treturn true;",
		to: "\t\t\temitCfg();\n\t\t\treturn true;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a drag is left unsaved when the window loses focus",
		file: "lib/client.js",
		from: "\t\t\twindow.addEventListener(\"blur\", settle);\n",
		to: "",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the panel stops hearing about a committed drag",
		file: "lib/client.js",
		from: "\t\t\t\tReact.useEffect(() => subscribeCfg(bump), []);",
		to: "\t\t\t\tReact.useEffect(() => {}, []);",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the flush signature forgets where the split landed",
		file: "lib/client.js",
		from: "\t\t\t\t\t\t&& FLUSH_SEEN.split === split;",
		to: "\t\t\t\t\t\t&& true;",
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a personal write bumps itself as well as the subscription",
		file: "lib/client.js",
		from: "onClick: () => { setPersonal({ thinkSize: px }); }",
		to: "onClick: () => { setPersonal({ thinkSize: px }); bump(); }",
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
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
