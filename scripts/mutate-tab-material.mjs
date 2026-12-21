// Mutation test for the conversation-tab pack material fix.
//
// The tab material must follow the active pack even when the plate layer is
// absent (0% default), and qingxiao must read/migrate the real plateOpacity key.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "conversation tab lc-root material regresses to the plate-active gate",
		file: "lib/client.js",
		from: `"body[data-easy-ui=\\"on\\"][data-easy-pack]:not([data-easy-pack=\\"none\\"]) [class*='_viewArea'] .lc-root {"`,
		to: `"body[data-easy-ui=\\"on\\"][data-easy-plate-active=\\"on\\"] [class*='_viewArea'] .lc-root {"`
	},
	{
		name: "view-area tab roots stop clearing their host background",
		file: "lib/client.js",
		from: `"body[data-easy-ui=\\"on\\"][data-easy-pack]:not([data-easy-pack=\\"none\\"]) [class*='_viewArea'] > *:not([class*='lc-']) {"`,
		to: `"body[data-easy-ui=\\"on\\"][data-easy-pack]:not([data-easy-pack=\\"none\\"]) [class*='_viewArea'] > .never-match {"`
	},
	{
		name: "qingxiao reads the deleted paperOpacity key again",
		file: "lib/client.qingxiao.js",
		from: 'const percent = Number(api.value("plateOpacity"));',
		to: 'const percent = Number(api.value("paperOpacity"));'
	},
	{
		name: "qingxiao stops migrating legacy paperOpacity values",
		file: "lib/client.js",
		from: 'paperOpacity: "plateOpacity", ',
		to: ''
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

function run() {
	try {
		execFileSync(process.execPath, [join(ROOT, "scripts", "check.mjs")], {
			encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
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
		try { caught = run(); } finally { write(m.file, src); }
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
