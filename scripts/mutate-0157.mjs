// Mutation test for 0.15.7: the freeze, the pin starvation, and 留白高度.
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
		name: "the split marker goes back to the text node (the freeze)",
		from: "if (owner[SPLIT_MARK] !== undefined) {",
		to: "if (node.__easySplit !== undefined) return owner[SPLIT_MARK];"
	},
	{
		name: "the split stops recording where it landed",
		from: "node.__easySplitAt = parent;",
		to: "void parent;"
	},
	{
		name: "the walk stops checking for a split container before descending",
		from: "\t\t\t\tif (node[SPLIT_MARK] !== undefined) {\n\t\t\t\t\tconst parts = node[SPLIT_MARK];",
		to: "\t\t\t\tif (false) {\n\t\t\t\t\tconst parts = node[SPLIT_MARK];",
	},
	{
		name: "the host node is removed instead of kept",
		from: "\t\t\tparent.insertBefore(src, node);\n\t\t\tsrc.appendChild(node);",
		to: "\t\t\tparent.insertBefore(src, node);\n\t\t\tparent.removeChild(node);"
	},
	{
		// The clock must come from the HOST's own string. Reading it back out of
		// the variable we just wrote makes it self-referential: it stops
		// advancing, which is the 0.15.6 「计时器不走」 symptom.
		name: "the tail is read from our own output again",
		from: "if (root !== null) liveText = String(root.textContent === null ? \"\" : root.textContent);",
		to: "liveText = host.style.getPropertyValue(\"--easy-clock\");"
	},
	{
		name: "the observer stops ignoring its own echo",
		from: "if (records.length > 0 && records.every(isOwnEcho)) return;",
		to: "void isOwnEcho;"
	},
	{
		name: "the pin loses its ceiling and starves again",
		from: "const MAX_WAIT_MS = 200;",
		to: "const MAX_WAIT_MS = 100000;"
	},
	{
		name: "the pin loses its leading edge",
		from: "if (coolEnough && (overdue || !hasTimer)) return { run: true, wait: 0 };",
		to: "if (false) return { run: true, wait: 0 };"
	},
	{
		name: "the gap is no longer clamped by the ceiling",
		from: "const wait = Math.max(0, Math.min(IDLE_MS, MAX_WAIT_MS - (now - dirtyAt)));",
		to: "const wait = IDLE_MS;"
	},
	{
		name: "the gap defaults to something other than zero",
		from: 'key: "scrollPad", label: "留白高度", en: "GAP", def: 0,',
		to: 'key: "scrollPad", label: "留白高度", en: "GAP", def: 16,'
	},
	{
		name: "the gap is not gated on the pin switch",
		from: 'body[data-easy-pin=\\"on\\"] [class*=\\"_scrollBody\\"]',
		to: '[class*=\\"_scrollBody\\"]'
	},
	{
		name: "the gap stops being applied to the stylesheet",
		from: 'host.style.setProperty("--easy-scroll-pad", value + "px");',
		to: "void value;"
	},
	{
		name: "the slider stays usable while the pin is off",
		from: "disabled: !on,",
		to: "disabled: false,"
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
			|| /harness failed|SyntaxError|ReferenceError|Maximum call stack/.test(text);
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
