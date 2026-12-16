// Runtime check that the panel-zoom rules really scale the regions the settings
// page claims, and that the scope rule is respected: a custom property written
// on `html` must not override a declaration on `body`.
//
//   node scripts/probe-zoom.mjs
//
// Skips (exit 0) when no Chromium-family browser is available.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// Pull the shipped stylesheet out of the array literal the hub builds.
function extractCss() {
	const src = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
	const start = src.indexOf("style.textContent = [");
	const end = src.indexOf('].join("\\n");', start);
	if (start === -1 || end === -1) return "";
	const literal = src.slice(start + "style.textContent = [".length, end);
	// Evaluate the literal: the sheet mixes quote styles and has apostrophes in
	// comments, which a hand-rolled splitter mis-parses.
	return vm.runInNewContext("[" + literal + "]", {
		PLATE_ID: "easy-plate-layer",
		PERSONAL_EXEMPT: "pre, code, kbd, samp, textarea, [contenteditable], [class*='monaco']",
		// 界面不透明度 (0.25.0) builds its selector from this constant.
		SHELL_FRAME_SELECTOR: "[class*='_frame']:has(> [class*='_sidebarCol'])"
	}, { timeout: 1000 }).join("\n");
}

// Only the rules that drive panel zoom. Bare custom-property declaration lines
// from the skeleton are excluded: injected without their enclosing rule they are
// invalid CSS and the parser drops them, which would make this probe lie.
function zoomRules(css) {
	return css.split("\n").filter((line) =>
		/\{\s*zoom: var\(--easy-zoom-(sidebar|chat)\)/.test(line)
		|| /shortcut-modal/.test(line)
		|| /zoom: var\(--easy-zoom-settings\)/.test(line)
		|| /max-(width|height): calc\(\(100v[hw] - 48px\)/.test(line)
	).join("\n");
}

function page(rules) {
	return `<!doctype html>
<html><head><meta charset="utf-8">
<style id="hub"></style>
<style>
  /* Fixed-size boxes with no parent stretching, so getBoundingClientRect
     reports the zoom's own effect. */
  .x_sidebarCol { width: 100px; height: 50px; background: #bbb; }
  .x_centerCol { width: 100px; height: 50px; background: #ccc; }
  #modal { width: 200px; height: 100px; background: #eee; }
</style></head><body>
<div class="x_sidebarCol" id="side"></div>
<div class="x_centerCol" id="center"></div>
<div id="modal" data-shortcut-modal="settings"></div>
<script>
  document.getElementById("hub").textContent = ${JSON.stringify(rules)};
  const w = (id) => Math.round(document.getElementById(id).getBoundingClientRect().width * 100) / 100;
  const z = (id) => Number(getComputedStyle(document.getElementById(id)).zoom);
  const out = [];
  const read = (label) => out.push({
    case: label,
    sideZoom: z("side"), sidePx: w("side"),
    centerZoom: z("center"), centerPx: w("center"),
    modalZoom: z("modal"), modalPx: w("modal")
  });

  // What the hub does: write the values where the skeleton declares them.
  const host = document.body;
  host.style.setProperty("--easy-zoom-sidebar", "1.5");
  host.style.setProperty("--easy-zoom-chat", "1.4");
  host.style.setProperty("--easy-zoom-settings", "1.2");
  read("written on body");

  // A write on html must not win over a declaration further down the tree.
  document.documentElement.style.setProperty("--easy-zoom-sidebar", "2");
  read("also written on html");

  // The low end of the range must shrink, not just fail to grow.
  document.documentElement.style.removeProperty("--easy-zoom-sidebar");
  host.style.setProperty("--easy-zoom-sidebar", "0.8");
  host.style.setProperty("--easy-zoom-chat", "0.8");
  read("zoomed out to 80%");

  document.title = JSON.stringify(out);
<\/script></body></html>`;
}

function run() {
	const rules = zoomRules(extractCss());
	if (!/zoom: var\(--easy-zoom-sidebar\)/.test(rules)) {
		console.error("could not extract the panel-zoom rules from lib/client.js");
		return 2;
	}

	const browsers = [
		"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
	].filter((p) => existsSync(p));
	if (browsers.length === 0) {
		console.log("SKIP: no Chromium-family browser available");
		return 0;
	}

	const dir = mkdtempSync(join(tmpdir(), "easy-zoom-"));
	const file = join(dir, "probe.html");
	writeFileSync(file, page(rules), "utf8");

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
		} catch (error) { /* try the next browser */ }
	}
	rmSync(dir, { recursive: true, force: true });

	const title = /<title>([\s\S]*?)<\/title>/.exec(dom);
	if (title === null) {
		console.error("no result from any engine");
		return 2;
	}
	const data = JSON.parse(title[1].replace(/&quot;/g, '"'));

	const ok = data.find((d) => d.case === "written on body");
	const after = data.find((d) => d.case === "also written on html");
	const small = data.find((d) => d.case === "zoomed out to 80%");

	const failures = [];
	const need = (cond, msg) => { if (!cond) failures.push(msg); };

	need(Math.abs(ok.sideZoom - 1.5) < 1e-6, "sidebar zoom should be 1.5, got " + ok.sideZoom);
	need(Math.abs(ok.sidePx - 150) < 1, "sidebar should paint 150px, got " + ok.sidePx);
	need(Math.abs(ok.centerZoom - 1.4) < 1e-6, "chat zoom should be 1.4, got " + ok.centerZoom);
	need(Math.abs(ok.centerPx - 140) < 1, "chat should paint 140px, got " + ok.centerPx);
	need(Math.abs(ok.modalZoom - 1.2) < 1e-6, "settings modal should zoom, got " + ok.modalZoom);
	need(Math.abs(ok.modalPx - 240) < 1, "settings modal should paint 240px, got " + ok.modalPx);
	// Scope: the later html write must not have replaced the body value.
	need(Math.abs(after.sideZoom - 1.5) < 1e-6,
		"an html-side write must not override the body declaration (got " + after.sideZoom + ")");
	// The low end has to shrink too, or "80%" would be a dead slider position.
	need(Math.abs(small.sideZoom - 0.8) < 1e-6, "sidebar should zoom out to 0.8, got " + small.sideZoom);
	need(Math.abs(small.sidePx - 80) < 1, "sidebar should paint 80px at 80%, got " + small.sidePx);
	need(Math.abs(small.centerPx - 80) < 1, "chat should paint 80px at 80%, got " + small.centerPx);

	if (failures.length > 0) {
		console.log("ZOOM PROBE FAILED:");
		for (const f of failures) console.log("  - " + f);
		console.log("\nobserved:", JSON.stringify(data, null, 2));
		return 1;
	}
	console.log("ZOOM PROBE OK: sidebar / chat / settings all scale.");
	console.log("  sidebar 1.5 → " + ok.sidePx + "px   chat 1.4 → " + ok.centerPx
		+ "px   settings 1.2 → " + ok.modalPx + "px");
	console.log("  scope respected: an html-side write left the panel at " + after.sideZoom);
	console.log("  zoom-out works: 0.8 → " + small.sidePx + "px sidebar, " + small.centerPx + "px chat");
	return 0;
}

process.exit(run());
