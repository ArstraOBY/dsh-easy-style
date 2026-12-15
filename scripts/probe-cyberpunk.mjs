// 赛博朋克's two full-window overlays must not replace each other, and the
// hazard stripe must not squat on the host's caption row.
//
//   node scripts/probe-cyberpunk.mjs
//
// Three things are checked in a real engine, because none of them is visible
// from source alone:
//
//  1. The hazard stripe lands on `#root::before` with the tape gradient, and
//     the scanlines on `#root::after`. They share `#root`, so if both had picked
//     the same pseudo-element one would silently win and the other would vanish
//     — no error, just a missing layer.
//  2. `.frame::before` stays `none`. On Windows the host paints its caption row
//     there; a second `::before` on that element replaces it and the title bar
//     loses its background.
//  3. The scanline layer is actually a repeating-gradient stack, not a flat
//     fill, and it is pointer-transparent so it cannot eat clicks.
//
// The page models the real nesting: one shell frame with a sidebar, and nested
// panels that merely have `_frame` in their hashed class name.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PACK_SRC = readFileSync(join(ROOT, "lib", "client.cyberpunk.js"), "utf8");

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
	const sandbox = Object.create(null);
	sandbox.g = (key, selector) => {
		const guard = 'body[data-easy-pack="cyberpunk"]:not(.easy-off-' + key + ')';
		return String(selector).split(",").map((part) => {
			const branch = part.trim();
			if (branch === "") return "";
			const bodyLead = branch === "body" || /^body[\s.:>+~[]/.test(branch);
			return bodyLead ? guard + branch.slice(4) : guard + " " + branch;
		}).filter(Boolean).join(", ");
	};
	sandbox.SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";
	sandbox.SETTINGS_MODAL = "[data-shortcut-modal='settings']";
	sandbox.PACK_ID = "cyberpunk";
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
</head><body data-easy-pack="cyberpunk" data-ds-dark-theme>
<div id="root">
  <div class="mP3x-q_frame shell">
    <div class="mP3x-q_sidebarCol col"></div>
    <div class="mP3x-q_centerCol col">
      <div class="V4vHZW_frame panel"></div>
    </div>
    <div class="mP3x-q_rightbarCol col"></div>
  </div>
</div>
<script>
  const root = document.getElementById("root");
  const shell = document.querySelector("[class*='_frame']:has(> [class*='_sidebarCol'])");
  const styleOf = (el, pseudo) => {
    const cs = getComputedStyle(el, pseudo || null);
    return { content: cs.content, position: cs.position, height: cs.height,
      background: cs.backgroundImage, pointerEvents: cs.pointerEvents,
      animation: cs.animationName, zIndex: cs.zIndex };
  };
  // Both pseudo-elements of the same element: if the pack had assigned both
  // rules to ::before, the cascade would keep one and the reported
  // background would only ever describe a single layer.
  const out = {
    rootBefore: styleOf(root, "::before"),
    rootAfter: styleOf(root, "::after"),
    shellBefore: styleOf(shell, "::before"),
    // The right panel carries the two HUD brackets.
    rightBefore: styleOf(document.querySelector("[class*='_rightbarCol']"), "::before"),
    rightAfter: styleOf(document.querySelector("[class*='_rightbarCol']"), "::after")
  };
  document.title = JSON.stringify(out);
<\/script>
</body></html>`;

if (browsers.length === 0) {
	console.log("SKIP: no Chromium-family browser available");
	process.exit(0);
}

const dir = mkdtempSync(join(tmpdir(), "easy-cp-"));
const file = join(dir, "cp.html");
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
	} catch (error) { /* next browser */ }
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

// 1. Hazard stripe on #root::before.
need(data.rootBefore.content === '""',
	"the hazard stripe is not on #root::before: " + JSON.stringify(data.rootBefore.content));
need(data.rootBefore.position === "fixed",
	"the hazard stripe is not pinned to the viewport: " + data.rootBefore.position);
need(data.rootBefore.height === "3px",
	"the hazard stripe is not 3px tall: " + data.rootBefore.height);
need(/repeating-linear-gradient/.test(data.rootBefore.background),
	"the hazard stripe is not the tape gradient: " + data.rootBefore.background.slice(0, 80));
need(data.rootBefore.pointerEvents === "none",
	"the hazard stripe would eat clicks: " + data.rootBefore.pointerEvents);

// 2. Scanlines on #root::after, and distinct from the stripe.
need(data.rootAfter.content === '""',
	"the scanlines are not on #root::after: " + JSON.stringify(data.rootAfter.content));
need(data.rootAfter.position === "fixed",
	"the scanlines are not pinned to the viewport: " + data.rootAfter.position);
need(/repeating-linear-gradient/.test(data.rootAfter.background),
	"the scanlines are not a gradient stack: " + data.rootAfter.background.slice(0, 80));
need(data.rootAfter.pointerEvents === "none",
	"the scanlines would eat clicks: " + data.rootAfter.pointerEvents);
need(data.rootBefore.background !== data.rootAfter.background,
	"the two #root overlays resolved to the same layer — one replaced the other");

// 3. The host's caption row survives.
need(data.shellBefore === null || data.shellBefore.content === "none",
	"the pack occupies the host's frame::before: " + JSON.stringify(data.shellBefore === null ? null : data.shellBefore.content));

// 4. The right panel carries the two brackets.
need(data.rightAfter.content === '""',
	"the top-right bracket is missing: " + JSON.stringify(data.rightAfter.content));
need(data.rightBefore.content === '""',
	"the bottom-left bracket is missing: " + JSON.stringify(data.rightBefore.content));

if (failures.length > 0) {
	console.log("CYBERPUNK PROBE FAILED:");
	for (const f of failures) console.log("  - " + f);
	console.log("\ncomputed:", JSON.stringify(data, null, 2));
	process.exit(1);
}
console.log("CYBERPUNK PROBE OK: the two full-window overlays coexist and the caption row is untouched.");
console.log("  #root::before  " + data.rootBefore.position + " " + data.rootBefore.height + " tape");
console.log("  #root::after   " + data.rootAfter.position + " scanlines");
console.log("  frame::before  " + JSON.stringify(data.shellBefore === null ? null : data.shellBefore.content) + " (left to the host)");
console.log("  rightbar brack  top=" + JSON.stringify(data.rightAfter.content) + " bottom=" + JSON.stringify(data.rightBefore.content));
process.exit(0);
