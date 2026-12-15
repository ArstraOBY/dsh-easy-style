// Mutation test for 0.15.8: the row cap must clear a custom icon.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const HUB = "lib/client.js";
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
if (!beginMutation(HUB)) {
	console.error("a .mutbak already exists for " + HUB + "; refusing to start");
	process.exit(2);
}

const MUTATIONS = [
	{
		name: "the cap stops clearing the icon (the clipping returns)",
		from: '"  max-height: max(calc(28px + var(--dsh-content-font-delta, 0px)), var(--easy-think-size, 14px)) !important;",',
		to: '"  max-height: calc(28px + var(--dsh-content-font-delta, 0px)) !important;",'
	},
	{
		name: "the growing cap loses its gate",
		from: '"body[data-easy-think=\\"on\\"] [data-chat-running] [class*=\\"runningContent\\"] {",\n\t\t\t\t"  max-height: max(',
		to: '"[data-chat-running] [class*=\\"runningContent\\"] {",\n\t\t\t\t"  max-height: max('
	},
	{
		name: "the plain cap is deleted along with the growing one",
		from: '"body:not([data-easy-think=\\\"on\\\"]) [data-chat-running] [class*=\\\"runningContent\\\"] {",',
		to: '"[data-chat-running] [class*=\\\"runningContent\\\"] {",'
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
		const src = read(HUB);
		if (!src.includes(m.from)) { dead.push(m.name + "  [ANCHOR MISSING]"); console.log("DEAD    " + m.name + "  [ANCHOR MISSING]"); continue; }
		write(HUB, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(); } finally { write(HUB, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	restore(HUB);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
