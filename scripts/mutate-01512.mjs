// Mutation test for 0.15.12: the ungated hidden source and the self-diagnosis.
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
		name: "the hidden source is gated on the copy gate again",
		from: '"[data-easy-host-src] {",\n\t\t\t\t"  display: none !important;",',
		to: '"body[data-easy-think-copy=\\"on\\"] [data-chat-running] [data-easy-host-src] {",\n\t\t\t\t"  display: none !important;",'
	},
	{
		name: "the diagnostic never runs",
		from: '\t\t\twriteThinkDiag("applyThink");\n\t\t\tif (THINK_WAKE !== null) THINK_WAKE();\n\t\t}',
		to: "\t\t\tif (THINK_WAKE !== null) THINK_WAKE();\n\t\t}"
	},
	{
		name: "the diagnostic stops writing to storage",
		from: '\t\t\ttry { localStorage.setItem(THINK_DIAG_KEY, JSON.stringify(snap)); } catch (error) { /* quota */ }',
		to: '\t\t\ttry { localStorage.getItem(THINK_DIAG_KEY); } catch (error) { /* quota */ }'
	},
	{
		name: "the diagnostic stops reaching the console",
		from: '\t\t\t\tconsole.error("dsh-easy-style diag: " + JSON.stringify(snap));',
		to: "\t\t\t\tvoid snap;"
	},
	{
		name: "the diagnostic is unbounded (a write storm)",
		from: "\t\t\tif (diagWritten >= 5000) return;",
		to: "\t\t\tif (false) return;"
	},
	{
		name: "the diagnostic drops the url-map size",
		from: "\t\t\t\tout.urlsSize = thinkUrls.size;",
		to: "\t\t\t\tout.urlsSizeMissing = 1;"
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
