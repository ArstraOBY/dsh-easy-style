// Mutation test for the 0.15.2 flicker fix.
//
// The flicker came from the shimmer's highlight layer carrying its text as an
// ATTRIBUTE rather than a text node. Every mutation below removes one half of
// the fix; a passing assertion must notice.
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
		name: "the attribute carrier is not collected (the original bug)",
		file: HUB,
		from: "\t\t\t\t\tif (typeof child.getAttribute === \"function\"\n\t\t\t\t\t\t&& child.getAttribute(COPY_ATTR) !== null) {\n\t\t\t\t\t\tout.push({ kind: \"attr\", target: child, attr: COPY_ATTR });\n\t\t\t\t\t\tcontinue;\n\t\t\t\t\t}",
		to: "\t\t\t\t\tvoid COPY_ATTR;"
	},
	{
		name: "the host label is left visible under the custom copy",
		file: HUB,
		from: "\"body[data-easy-think-copy=\\\"on\\\"] [data-chat-running] [class*=\\\"runningText\\\"] {\",\n\t\t\t\t\"  visibility: hidden;\",",
		to: "\"body[data-easy-think-copy=\\\"on\\\"] [data-chat-running] [class*=\\\"runningText\\\"] {\",\n\t\t\t\t\"  visibility: visible;\",",
	},

	{
		name: "the original is stored whole, so the restore rewinds the clock",
		file: HUB,
		from: "copy.__easyThinkOriginal = split.head;",
		to: "copy.__easyThinkOriginal = split.head + split.tail;"
	},
	{
		// The clock is re-read from the host's own output on every paint. Taking
		// it from our previous value instead would freeze it at whatever the
		// first paint saw.
		name: "the clock is cached instead of re-read from the host",
		file: HUB,
		from: "const clockNext = split.tail === \"\" ? \"\" : JSON.stringify(split.tail);",
		to: "const clockNext = host.style.getPropertyValue(\"--easy-clock\");"
	},
	{
		name: "the first-frame gate is never opened",
		file: HUB,
		from: "\t\t\tsetCopyGate(active);\n\t\t\tif (active) paintAndReveal();",
		to: "\t\t\tvoid active;"
	},
	{
		name: "the gate is never released on teardown",
		file: HUB,
		from: "\t\t\t\tif (copyReadyTimer !== 0) { clearTimeout(copyReadyTimer); copyReadyTimer = 0; }\n\t\t\t\tsetCopyGate(false);",
		to: "\t\t\t\tif (copyReadyTimer !== 0) { clearTimeout(copyReadyTimer); copyReadyTimer = 0; }"
	},
	{
		name: "the safety net is removed",
		file: HUB,
		from: "copyReadyTimer = setTimeout(() => { markCopyReady(true); }, 300);",
		to: "void 0;"
	},
	{
		name: "the gate hides with display instead of visibility",
		file: HUB,
		from: "\"body[data-easy-think-copy=\\\"on\\\"] [data-chat-running] [class*=\\\"runningText\\\"] {\",\n\t\t\t\t\"  visibility: hidden;\",",
		to: "\"body[data-easy-think-copy=\\\"on\\\"] [data-chat-running] [class*=\\\"runningText\\\"] {\",\n\t\t\t\t\"  display: none;\","
	},
	{
		name: "the marker never reveals",
		file: HUB,
		from: "\"body[data-easy-think-copy=\\\"on\\\"] [data-chat-running] [class*=\\\"runningText\\\"][data-easy-copy-ready] {\",\n\t\t\t\t\"  visibility: visible;\",",
		to: "\"body[data-easy-think-copy=\\\"off\\\"] [data-chat-running] [class*=\\\"runningText\\\"][data-easy-copy-ready] {\",\n\t\t\t\t\"  visibility: visible;\","
	},
	{
		name: "the observer is pinned back to the whole document",
		file: HUB,
		from: "\t\t\t\tobserver.observe(row, {\n\t\t\t\t\tsubtree: true,\n\t\t\t\t\tcharacterData: true,",
		to: "\t\t\t\tobserver.observe(document.body, {\n\t\t\t\t\tsubtree: true,\n\t\t\t\t\tcharacterData: true,"
	},
	{
		name: "the observer is not throttled",
		file: HUB,
		from: "\t\t\t\t\tif (typeof requestAnimationFrame === \"function\") {\n\t\t\t\t\t\tqueuedIsTimeout = false;\n\t\t\t\t\t\tqueued = requestAnimationFrame(flush);\n\t\t\t\t\t} else {\n\t\t\t\t\t\tqueuedIsTimeout = true;\n\t\t\t\t\t\tqueued = setTimeout(flush, 0);\n\t\t\t\t\t}",
		to: "\t\t\t\t\tflush();"
	},
	{
		name: "the attribute is not watched",
		file: HUB,
		from: "attributeFilter: [COPY_ATTR]",
		to: "attributeFilter: []",
	},
	{
		name: "a pack switch re-rolls the line instead of clamping",
		file: HUB,
		from: "thinkCopyIndex = thinkCopyIndex < 0 ? Math.floor(Math.random() * lines.length) : lines.length - 1;",
		to: "thinkCopyIndex = Math.floor(Math.random() * lines.length);"
	},
	{
		name: "the value comparison is dropped, so every tick rewrites",
		file: HUB,
		all: true,
		// The split branch's own guard. `if (current !== next)` appears twice in
		// `paintCopyInto` (native restore, custom paint), so mutating it would only
		// hit the first and leave the second to satisfy the assertion — the
		// mutation would be reported DEAD without testing anything. This anchor is
		// unique and guards the same property: write only on a real difference.
		from: "if (el.style.getPropertyValue(name) === value) return false;",
		to: "if (false) return false;"
	}
];

function run() {
	try {
		const out = execFileSync(process.execPath, [CHECK], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000 });
		return { caught: false, text: out };
	} catch (error) {
		if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return { caught: true, text: "" };
		const text = String(error.stdout || "") + String(error.stderr || "");
		const fails = (text.match(/^FAIL /gm) || []).length;
		const crashed = /check harness failed|SyntaxError|ReferenceError|TypeError/.test(text);
		return { caught: fails > 0 || crashed, text };
	}
}

copyFileSync(HUB, BAK);
const dead = [];
try {
	for (const m of MUTATIONS) {
		const original = readFileSync(HUB, "utf8");
		if (!original.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			continue;
		}
		// `m.all === true` replaces every occurrence. Without it a pattern that
		// appears twice (the split branch and the plain-node branch share the
		// same guard line) is only half-mutated, the surviving copy satisfies the
		// assertion, and the mutation is reported DEAD without testing anything.
		const mutated = m.all === true
			? original.split(m.from).join(m.to)
			: original.replace(m.from, m.to);
		writeFileSync(HUB, mutated, "utf8");
		let caught = false;
		try { caught = run().caught; } finally { writeFileSync(HUB, original, "utf8"); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	copyFileSync(BAK, HUB);
	try { unlinkSync(BAK); } catch (e) { /* gone */ }
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
