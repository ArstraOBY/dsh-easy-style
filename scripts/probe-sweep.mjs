// The sword sweep must paint the window's top edge and nothing else.
//
//   node scripts/probe-sweep.mjs
//
// Two regressions are guarded here:
//
//  1. `[class*='_frame']` is a substring match. This DSH build ships eleven
//     distinct `_frame` classes (the shell frame plus chat, attachment,
//     subagent and document-preview frames), so the sweep used to appear on
//     every nested panel. Only the shell frame carries a direct `_sidebarCol`
//     child, so the selector is pinned with `:has()`.
//  2. On Windows the host owns `.frame::before` (its caption row). Painting a
//     second `::before` on the same element replaced it and the title bar lost
//     its background. The paint moved to `#root`, which the host leaves alone.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PACK_SRC = readFileSync(join(ROOT, "lib", "client.qingxiao.js"), "utf8");

const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));

function extractSheet() {
	const fnStart = PACK_SRC.indexOf("function identityCss");
	if (fnStart === -1) return null;
	const start = PACK_SRC.indexOf("return [", fnStart);
	if (start === -1) return null;
	const end = PACK_SRC.indexOf('].join("\\n")', start);
	if (end === -1) return null;
	const body = PACK_SRC.slice(start + "return [".length, end);
	// The literal calls `g(key, selector)`. Reproduce that helper exactly: the
	// real one wraps the selector in the pack scope, which is what decides
	// whether a rule lands on one element or on eleven.
	const sandbox = Object.create(null);
	sandbox.g = (key, selector) => {
		const guard = 'body[data-easy-pack="qingxiao"]:not(.easy-off-' + key + ')';
		return String(selector).split(",").map((part) => {
			const branch = part.trim();
			if (branch === "") return "";
			const bodyLead = branch === "body" || /^body[\s.:>+~[]/.test(branch);
			return bodyLead ? guard + branch.slice(4) : guard + " " + branch;
		}).filter(Boolean).join(", ");
	};
	sandbox.SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";
	sandbox.PACK_ID = "qingxiao";
	try {
		return vm.runInNewContext("[" + body + "]", sandbox, { timeout: 2000 }).join("\n");
	} catch (error) {
		return null;
	}
}

const css = extractSheet();
if (css === null) {
	console.error("could not extract the pack stylesheet");
	process.exit(2);
}

// The real nesting: one shell frame with a sidebar, and three nested panels
// that merely have `_frame` in their hashed class name.
const PAGE = `<!doctype html>
<html><head><meta charset="utf-8">
<style>
  html, body { margin: 0; height: 100%; }
  #root { height: 100%; }
  .shell { height: 420px; display: grid;
    grid-template-columns: 200px minmax(0,1fr) 120px; position: relative; }
  .col { height: 100%; background: #f6f6f8; position: relative; }
  .panel { height: 50px; margin: 6px; background: #e8e8ee; position: relative; }
</style>
<style id="pack">${css.replace(/<\/style/gi, "<\\/style")}</style>
</head><body data-easy-pack="qingxiao">
<div id="root">
  <div class="mP3x-q_frame shell">
    <div class="mP3x-q_sidebarCol col"></div>
    <div class="mP3x-q_centerCol col">
      <div class="V4vHZW_frame panel"></div>
      <div class="n-Yh7q_frame panel"></div>
    </div>
    <div class="mP3x-q_rightbarCol col">
      <div class="KNiR_a_frame panel"></div>
    </div>
  </div>
</div>
<script>
  const anyFrame = [...document.querySelectorAll("[class*='_frame']")];
  const shellOnly = [...document.querySelectorAll("[class*='_frame']:has(> [class*='_sidebarCol'])")];
  const styleOf = (el, pseudo) => {
    const cs = getComputedStyle(el, pseudo || null);
    return { content: cs.content, position: cs.position, height: cs.height,
      animation: cs.animationName, zIndex: cs.zIndex };
  };
  const shell = shellOnly[0];
  const root = document.getElementById("root");
  const out = {
    anyFrame: anyFrame.length,
    shellOnly: shellOnly.length,
    shellBefore: shell === undefined ? null : styleOf(shell, "::before"),
    rootBefore: styleOf(root, "::before"),
    // The panels must stay clean.
    panelBefores: anyFrame.filter((el) => el !== shell).map((el) => styleOf(el, "::before").content)
  };
  document.title = JSON.stringify(out);
<\/script>
</body></html>`;

if (browsers.length === 0) {
	console.log("SKIP: no Chromium-family browser available");
	process.exit(0);
}

const dir = mkdtempSync(join(tmpdir(), "easy-sweep-"));
const file = join(dir, "sweep.html");
writeFileSync(file, PAGE, "utf8");

let dom = "";
for (const exe of browsers) {
	try {
		dom = execFileSync(exe, [
			"--headless=new", "--disable-gpu", "--no-sandbox",
			`--user-data-dir=${join(dir, "profile")}`,
			"--dump-dom", "--virtual-time-budget=2500",
			"file:///" + file.replace(/\\/g, "/")
		], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
		if (dom.includes("<title>")) break;
	} catch (error) { /* next */ }
}
rmSync(dir, { recursive: true, force: true });

const title = /<title>([\s\S]*?)<\/title>/.exec(dom);
if (title === null) {
	console.error("no result from any engine");
	process.exit(2);
}
const data = JSON.parse(title[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));

const failures = [];
const need = (cond, msg) => { if (!cond) failures.push(msg); };

need(data.shellOnly === 1, "the shell selector does not resolve to exactly one element: " + data.shellOnly);
need(data.anyFrame > 1, "the test page does not model the substring hazard");
// The sweep lives on #root now, and animates.
need(data.rootBefore.content === '""', "the sweep pseudo-element is not on #root: " + JSON.stringify(data.rootBefore.content));
need(data.rootBefore.position === "fixed", "the sweep is not pinned to the viewport: " + data.rootBefore.position);
need(data.rootBefore.animation === "qxSweepThread", "the sweep is not animating: " + data.rootBefore.animation);
// And it must NOT be on the shell frame, whose ::before belongs to the host.
need(data.shellBefore === null || data.shellBefore.content === "none",
	"the sweep still occupies the host's frame::before: " + JSON.stringify(data.shellBefore));
// No nested panel may carry it.
need(data.panelBefores.every((c) => c === "none" || c === "normal"),
	"a nested panel still paints the sweep: " + JSON.stringify(data.panelBefores));

if (failures.length > 0) {
	console.log("SWEEP PROBE FAILED:");
	for (const f of failures) console.log("  - " + f);
	console.log("\ncomputed:", JSON.stringify(data, null, 2));
	process.exit(1);
}
console.log("SWEEP PROBE OK: the sweep paints the window's top edge only.");
console.log("  frames on the page: " + data.anyFrame + ", resolved to the shell: " + data.shellOnly);
console.log("  #root::before  " + data.rootBefore.position + " " + data.rootBefore.height + " " + data.rootBefore.animation);
console.log("  frame::before  " + JSON.stringify(data.shellBefore === null ? null : data.shellBefore.content) + " (left to the host)");
process.exit(0);
