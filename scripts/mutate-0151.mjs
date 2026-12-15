// Mutation test for the 0.15.1 assertions.
//
// Each mutation breaks exactly one thing; the script reports whether the suite
// caught it. A crash counts as caught — an earlier version of this harness only
// counted "FAIL " lines and scored a crashing mutation as undetected.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHECK = join(ROOT, "scripts", "check.mjs");
const HUB = "lib/client.js";
const QX = "lib/client.qingxiao.js";
const CP = "lib/client.cyberpunk.js";
const BAKS = [HUB + ".mutbak", QX + ".mutbak", CP + ".mutbak"];

const MUTATIONS = [
	{
		name: "the whale rules lose their gate",
		file: HUB,
		from: '"body:not([data-easy-think=\\"on\\"]) [data-chat-running] [class*=\\"runningWhaleStill\\"] {"',
		to: '"[data-chat-running] [class*=\\"runningWhaleStill\\"] {"'
	},
	{
		name: "one whale rule stays ungated",
		file: HUB,
		from: '"body[data-easy-think=\\"on\\"] [data-chat-running] [class*=\\"runningIcon\\"] {"',
		to: '"[data-chat-running] [class*=\\"runningIcon\\"] {"'
	},
	{
		name: "the gate is never turned off for the native pack",
		file: HUB,
		from: 'setAttrIfChanged(host, "data-easy-think", "off")',
		to: 'void 0'
	},
	{
		name: "the gate is never turned on",
		file: HUB,
		from: 'setAttrIfChanged(host, "data-easy-think", "on")',
		to: 'void 0'
	},
	{
		name: "the background keeps a `none` fallback",
		file: HUB,
		from: '"  background-image: var(--easy-think-img, none) !important;",',
		to: '"  background-image: var(--easy-think-img) !important;",'
	},
	{
		name: "contain:strict is left in place",
		file: HUB,
		from: '"  contain: none !important;",',
		to: '"  contain: strict !important;",'
	},
	{
		name: "the copy collector only looks at direct children",
		file: HUB,
		from: "\t\t\t\t\t\tcontinue;\n\t\t\t\t\t}\n\t\t\t\t\twalk(child);",
		to: "\t\t\t\t\t\tcontinue;\n\t\t\t\t\t}\n\t\t\t\t\tvoid child;"
	},
	{
		name: "the collector stops after the first node",
		file: HUB,
		from: "\t\t\t\t\t\tif (String(child.nodeValue).trim() !== \"\") {\n\t\t\t\t\t\t\tout.push({ kind: \"node\", target: child });\n\t\t\t\t\t\t}",
		to: "\t\t\t\t\t\tif (String(child.nodeValue).trim() !== \"\" && out.length === 0) {\n\t\t\t\t\t\t\tout.push({ kind: \"node\", target: child });\n\t\t\t\t\t\t}"
	},
	{
		name: "the original string is not remembered",
		file: HUB,
		from: "copy.__easyThinkOriginal = split.head;",
		to: "void carrier;"
	},
	{
		name: "switching back to native does not restore",
		file: HUB,
		from: "if (setPropIfChanged(host, \"--easy-copy\", next)) {",
		to: "void next;"
	},
	{
		name: "the working probe goes back to _pending",
		file: HUB,
		from: 'const row = document.querySelector("[data-chat-running]");\n\t\t\t\treturn row !== null && row.getAttribute("data-holding") === null;',
		to: 'return document.querySelector("[class*=\'_pending\']") !== null;'
	},
	{
		name: "a holding row counts as generating again",
		file: HUB,
		from: 'return row !== null && row.getAttribute("data-holding") === null;',
		to: 'return row !== null;'
	},
	{
		name: "the spinner borrows the host's hashed keyframes",
		file: HUB,
		from: "animation: easyThinkSpin 1.5s linear infinite !important;",
		to: "animation: _dsh-state-dot-spin_1i3xo_1 1.5s linear infinite !important;"
	},
	{
		name: "the spinner override ignores the user's switch",
		file: HUB,
		from: '"  body[data-easy-ignore-motion=\\"on\\"] [class*=\\"spinnerMotion\\"] {",',
		to: '"  [class*=\\"spinnerMotion\\"] {",'
	},
	{
		name: "the arc half of the spinner is left frozen",
		file: HUB,
		from: '"  body[data-easy-ignore-motion=\\"on\\"] [class*=\\"spinnerArc\\"] {",',
		to: '"  body[data-easy-ignore-motion=\\"never\\"] [class*=\\"spinnerArc\\"] {",'
	},
	{
		name: "the motion gate is never published",
		file: HUB,
		from: "syncMotionGate();\n\t\t\t\tif (runtime === null || disposed) return;",
		to: "if (runtime === null || disposed) return;"
	},
	{
		name: "the motion gate reads a different key",
		file: HUB,
		from: "if (personal.motion === true) body.setAttribute(\"data-easy-ignore-motion\", \"on\");",
		to: "if (personal.letter === true) body.setAttribute(\"data-easy-ignore-motion\", \"on\");"
	},
	{
		name: "qingxiao's HUD goes back to _pending",
		file: QX,
		from: 'g("workingHud", "[data-state=\'ongoing\'][class*=\'spinner\']") + " {",',
		to: 'g("workingHud", "body.easy-working [class*=\'_pending\']") + " {",'
	},
	{
		name: "qingxiao's composer goes back to _composerSeat",
		file: QX,
		from: 'g("composer", "[data-composer-seat] textarea, [class*=\'_centerCol\'] textarea") + " {",',
		to: 'g("composer", "[class*=\'_composerSeat\'] textarea, [class*=\'_centerCol\'] textarea") + " {",'
	},
	{
		name: "qingxiao's label goes back to _accessory",
		file: QX,
		from: 'g("workingHud", "body.easy-working [data-has-accessory]::after") + " {",',
		to: 'g("workingHud", "body.easy-working [class*=\'_accessory\']::after") + " {",'
	},
	{
		name: "cyberpunk's HUD goes back to _pending",
		file: CP,
		from: 'g("workingHud", "[data-state=\'ongoing\'][class*=\'spinner\']") + " {",',
		to: 'g("workingHud", "body.easy-working [class*=\'_pending\']") + " {",'
	},
	{
		name: "cyberpunk's composer goes back to _composerSeat",
		file: CP,
		from: 'g("composer", "[data-composer-seat] textarea, [class*=\'_centerCol\'] textarea") + " {",',
		to: 'g("composer", "[class*=\'_composerSeat\'] textarea, [class*=\'_centerCol\'] textarea") + " {",'
	},
	{
		name: "the reduced-motion squash stops excluding the dot",
		file: CP,
		from: "*:not([data-state='ongoing'], [class*='spinner'])",
		to: "*"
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

copyFileSync(HUB, BAKS[0]);
copyFileSync(QX, BAKS[1]);
copyFileSync(CP, BAKS[2]);

const dead = [];
try {
	for (const m of MUTATIONS) {
		const original = readFileSync(m.file, "utf8");
		if (!original.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			continue;
		}
		writeFileSync(m.file, original.replace(m.from, m.to), "utf8");
		let caught = false;
		try { caught = run().caught; } finally { writeFileSync(m.file, original, "utf8"); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	copyFileSync(BAKS[0], HUB);
	copyFileSync(BAKS[1], QX);
	copyFileSync(BAKS[2], CP);
	for (const b of BAKS) { try { unlinkSync(b); } catch (e) { /* gone */ } }
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
