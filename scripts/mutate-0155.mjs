// Mutation test for the 0.15.5 row-cap fix.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");
const HUB = "lib/client.js";
const BAK = HUB + ".mutbak";

const MUTATIONS = [
	{
		name: "the row cap is removed",
		from: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningContent\\"] {",',
		to: '"[data-chat-running] [class*=\\"runningContent\\"] {",'
	},
	{
		name: "the label is allowed to wrap again",
		from: '"  white-space: nowrap !important;",',
		to: '"  white-space: normal !important;",'
	},
	{
		name: "the ellipsis is dropped",
		from: '"  text-overflow: ellipsis !important;",',
		to: '"  text-overflow: clip !important;",'
	},
	{
		name: "the label stops clipping its overflow",
		from: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningText\\"] {",\n\t\t\t\t"  max-width: 100% !important;",\n\t\t\t\t"  overflow: hidden !important;",',
		to: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [class*=\\"runningText\\"] {",\n\t\t\t\t"  overflow: visible !important;",'
	},
	{
		name: "the footnote stops stating the budget",
		from: "\u7ea6 31\u201368 \u5b57\uff0c\u770b\u7a97\u53e3\u5bbd\u5ea6\uff09\u3002",
		to: "\uff09\u3002"
	}
];

function run() {
	try {
		execFileSync(process.execPath, [CHECK], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000 });
		return false;
	} catch (error) {
		if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return { caught: true, text: "" };
		const text = String(error.stdout || "") + String(error.stderr || "");
		return (text.match(/^FAIL /gm) || []).length > 0 || /harness failed|SyntaxError/.test(text);
	}
}

copyFileSync(HUB, BAK);
const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = readFileSync(HUB, "utf8");
		if (!src.includes(m.from)) { dead.push(m.name + "  [ANCHOR MISSING]"); continue; }
		writeFileSync(HUB, src.replace(m.from, m.to), "utf8");
		let caught = false;
		try { caught = run(); } finally { writeFileSync(HUB, src, "utf8"); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	copyFileSync(BAK, HUB);
	try { unlinkSync(BAK); } catch (error) { /* gone */ }
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
