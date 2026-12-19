// Mutation test for the 0.15.0 assertions.
//
// A passing assertion proves nothing unless it FAILS when the behaviour it
// describes is removed. Each mutation below breaks exactly one thing and the
// script reports whether the suite caught it.
//
// A crash counts as caught: an earlier version of this script only counted
// lines starting with "FAIL ", so a mutation that made the harness throw scored
// as "dead" when it had in fact been detected.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");
const HUB = "lib/client.js";
const WALL = "lib/client.wallpaper.js";
const HUB_BAK = "lib/client.js.mutbak";
const WALL_BAK = "lib/client.wallpaper.js.mutbak";

const MUTATIONS = [
	{
		// 0.16.0: `activeId` is the selection again, so the 0.15.0 mutation
		// (re-adding a dead field) no longer has anything to prove. What matters
		// now is the opposite: the field must be VALIDATED, or a deleted pack
		// leaves the record claiming a selection that cannot resolve.
		name: "the stored activeId is trusted without checking it resolves",
		file: HUB,
		from: "out.activeId = out.packs.some((p) => p.id === wanted) ? wanted : native.id;",
		to: "out.activeId = wanted === \"\" ? native.id : wanted;"
	},
	{
		name: "fresh defaults silently select native instead of the built-in whale-girl pack",
		file: HUB,
		from: "activeId: kind === \"patterns\" ? WHALE_THINK_PATTERN_ID : WHALE_THINK_COPY_ID,",
		to: "activeId: \"native\","
	},
	{
		name: "pickPack writes nothing instead of the choice",
		file: HUB,
		from: "return { ok: true, store: { ...store, activeId: packId } };",
		to: "return { ok: true, store };"
	},
	{
		name: "pickPack accepts a pack that is not in the store",
		file: HUB,
		from: "if (!store.packs.some((p) => p.id === packId)) {",
		to: "if (false) {"
	},
	{
		name: "the native pack becomes editable",
		file: HUB,
		from: "if (target.native === true) return { ok: false, error: \"系统原生不能编辑。\", store };",
		to: "if (false) return { ok: false, error: \"系统原生不能编辑。\", store };"
	},
	{
		name: "deleting the selected pack leaves the selection dangling",
		file: HUB,
		from: "const activeId = store.activeId === target.id ? \"native\" : store.activeId;",
		to: "const activeId = store.activeId;"
	},
	{
		name: "deleting an unselected pack clears the selection anyway",
		file: HUB,
		from: "const activeId = store.activeId === target.id ? \"native\" : store.activeId;",
		to: "const activeId = \"native\";"
	},
	{
		name: "automatic names go back to `base + packs.length`",
		file: HUB,
		from: "const used = new Set(packs.map((p) => String(p.name)));\n\t\t\tfor (let n = 1; n <= packs.length + 2; n += 1) {\n\t\t\t\tconst candidate = base + \" \" + n;\n\t\t\t\tif (!used.has(candidate)) return candidate;\n\t\t\t}\n\t\t\treturn base + \" \" + (packs.length + 2);",
		to: "return base + \" \" + packs.length;"
	},
	{
		name: "copy lines keep their blank rows",
		file: HUB,
		from: ".filter((line) => line !== \"\")",
		to: ".filter(() => true)"
	},
	{
		name: "copy lines are clipped to 200 characters again",
		file: HUB,
		from: "\t\t\t\t.filter((line) => line !== \"\");",
		to: "\t\t\t\t.filter((line) => line !== \"\")\n\t\t\t\t.map((line) => line.slice(0, 200));"
	},
	{
		name: "a duplicated pack shares its payload array",
		file: HUB,
		from: "[field]: Array.isArray(target[field]) ? target[field].slice() : [],",
		to: "[field]: Array.isArray(target[field]) ? target[field] : [],"
	},
	{
		name: "deleting a pack leaves its blobs behind",
		file: HUB,
		from: "for (const imageId of target.items) {",
		to: "for (const imageId of []) {"
	},
	{
		name: "the warm-up is never called",
		file: HUB,
		from: "\t\t\t\twarmUp();\n\t\t\t\tboot();",
		to: "\t\t\t\tboot();"
	},
	{
		name: "the warm-up runs after boot",
		file: HUB,
		from: "\t\t\t\twarmUp();\n\t\t\t\tboot();",
		to: "\t\t\t\tboot();\n\t\t\t\twarmUp();"
	},
	{
		name: "the warm-up ignores the enabled switch",
		file: HUB,
		from: "if (warmed || disposed || !wallEnabled()) return;",
		to: "if (warmed || disposed) return;"
	},
	{
		name: "the warm-up skips the Wallpaper Engine source",
		file: HUB,
		from: "if (base.we === true) {",
		to: "if (base.we === true && false) {"
	},
	{
		name: "the failed repair gets no retry",
		file: HUB,
		from: "if (rescanAttempts < RESCAN_LIMIT && retryTimer === 0) {",
		to: "if (false) {"
	},
	{
		name: "the retry timer is never released",
		file: HUB,
		from: "if (retryTimer !== 0) { clearTimeout(retryTimer); retryTimer = 0; }\n\t\t\t\ttry { unsubscribe(); }",
		to: "try { unsubscribe(); }"
	},
	{
		name: "the re-scan never asks the runtime to remount",
		file: HUB,
		from: "try { runtime.retry(); } catch (error) { /* logged by push */ }",
		to: "void 0;"
	},
	{
		name: "the think images load inline again",
		file: HUB,
		from: "\t\t\t\tdeferThinkImages();",
		to: "\t\t\t\tloadThinkImages();"
	},
	{
		name: "a running row does not load them early",
		file: HUB,
		from: "if (document.querySelector(\"[data-chat-running]\") !== null) ensureThinkImages();",
		to: "void 0;"
	},
	{
		name: "loading twice is not idempotent",
		file: HUB,
		from: "if (thinkImagesPromise === null) thinkImagesPromise = loadThinkImages();",
		to: "thinkImagesPromise = loadThinkImages();"
	},
	{
		name: "bold goes back to 700",
		file: HUB,
		from: "p.bold.on === true ? \"600\" : \"inherit\"",
		to: "p.bold.on === true ? \"700\" : \"inherit\""
	},
	{
		name: "the runtime stops exporting retry",
		file: WALL,
		from: "\t\tretry,\n",
		to: ""
	},
	{
		name: "retry remounts a healthy entry too",
		file: WALL,
		from: "if (!deadTokens.has(entry.token)) return false;",
		to: "if (false) return false;"
	},
	{
		name: "retry does not clear the failed element",
		file: WALL,
		from: "\t\tclearMedia();\n\t\tshow(entry);\n\t\treturn true;",
		to: "\t\tshow(entry);\n\t\treturn true;"
	}
];

function run() {
	try {
		const out = execFileSync(process.execPath, [CHECK], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000 });
		return { failed: 0, caught: false, text: out };
	} catch (error) {
		if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return { caught: true, text: "" };
		const text = String(error.stdout || "") + String(error.stderr || "");
		const fails = (text.match(/^FAIL /gm) || []).length;
		const crashed = /check harness failed|SyntaxError|ReferenceError|TypeError/.test(text);
		return { failed: fails, caught: fails > 0 || crashed, text };
	}
}

copyFileSync(HUB, HUB_BAK);
copyFileSync(WALL, WALL_BAK);

const dead = [];
try {
	for (const m of MUTATIONS) {
		const path = m.file;
		const original = readFileSync(path, "utf8");
		if (!original.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			continue;
		}
		writeFileSync(path, original.replace(m.from, m.to), "utf8");
		let caught = false;
		try {
			const result = run();
			caught = result.caught;
		} finally {
			writeFileSync(path, original, "utf8");
		}
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	copyFileSync(HUB_BAK, HUB);
	copyFileSync(WALL_BAK, WALL);
	unlinkSync(HUB_BAK);
	unlinkSync(WALL_BAK);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " mutations were NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
