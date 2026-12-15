// Mutation test for 0.15.11: the copy revert and the one-image pack.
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
		name: "a bad index writes the native string back (the reported bug)",
		from: "const custom = Array.isArray(lines) && lines.length > 0 && index >= 0;",
		to: "if (false) return false;"
	},
	{
		name: "the paint stops self-healing the index",
		from: "\t\t\tif (lines.length > 0 && (thinkCopyIndex < 0 || thinkCopyIndex >= lines.length)) {\n\t\t\t\tthinkCopyIndex = thinkCopyIndex < 0 ? 0 : lines.length - 1;\n\t\t\t}",
		to: "\t\t\tif (false) { thinkCopyIndex = 0; }"
	},
	{
		name: "the tick stops healing the copy index",
		from: "\t\t\t\tapplyThinkCopy();\n\t\t\t\tpaintThinkCopy();",
		to: "\t\t\t\tpaintThinkCopy();"
	},
	{
		name: "a single-image pack is treated as no icon again",
		from: "const canIcon = patternItems.length > 0;",
		to: "const canIcon = patternItems.length > 1;"
	},
	{
		name: "rotation loses its second-image guard",
		from: "const rotateIcon = patternItems.length > 1;",
		to: "const rotateIcon = patternItems.length > 0;"
	},
	{
		name: "the icon repaints every tick again",
		from: "if (thinkUrlsRev !== thinkUrlsPainted) {",
		to: "if (true) {"
	},
	{
		name: "a late blob no longer bumps the revision",
		from: "\t\t\t\t\ttry { thinkUrls.set(row.id, URL.createObjectURL(row.blob)); touchThinkUrls(); } catch (error) { /* revoked or unsupported */ }",
		to: "\t\t\t\t\ttry { thinkUrls.set(row.id, URL.createObjectURL(row.blob)); } catch (error) { /* revoked or unsupported */ }"
	},
	{
		name: "the size floor drops back to 16",
		from: "\t\tconst THINK_SIZE_MIN = 24;",
		to: "\t\tconst THINK_SIZE_MIN = 16;"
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
