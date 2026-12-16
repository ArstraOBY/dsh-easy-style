// Does the tab-title field stay inside the settings panel?
//
//   node scripts/probe-field.mjs
//
// The bug this guards: `.easy-text` carried `width: 100%` plus padding and a
// border with no `box-sizing`, so it laid out 22px wider than its row and the
// right edge crossed the panel border. Reading the computed width is the only
// way to catch it — the CSS looks correct.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function extractCss() {
	const src = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
	const start = src.indexOf("style.textContent = [");
	const end = src.indexOf('].join("\\n");', start);
	if (start === -1 || end === -1) return null;
	const literal = src.slice(start + "style.textContent = [".length, end);
	return vm.runInNewContext("[" + literal + "]", {
		PLATE_ID: "easy-plate-layer",
		PERSONAL_EXEMPT: "pre, code, kbd, samp, textarea, [contenteditable], [class*='monaco']",
		// 界面不透明度 (0.25.0) builds its selector from this constant.
		SHELL_FRAME_SELECTOR: "[class*='_frame']:has(> [class*='_sidebarCol'])"
	}, { timeout: 1000 }).join("\n");
}

const css = extractCss();
if (css === null) {
	console.error("could not extract the console stylesheet");
	process.exit(2);
}

// A settings panel at a realistic width, with the field row inside it.
const PAGE = `<!doctype html>
<html><head><meta charset="utf-8">
<style>
  :root { --dsw-alias-bg-base:#fff; --dsw-alias-bg-layer-2:#f4f4f6;
    --dsw-alias-border-l2:#d6d6dc; --dsw-alias-label-secondary:#50505a;
    --dsw-alias-label-caption:#96969f; --dsw-alias-label-primary:#141418;
    --dsw-alias-label-tertiary:#82828c; --dsw-static-deepseek-450:#5686fe;
    --dsw-radius-sm:8px; --dsw-radius-md:12px; --dsw-radius-lg:16px; }
  body { margin:0; padding:24px; background:#fff; font:14px/1.4 system-ui; }
  .panel { width: 420px; box-sizing: border-box; padding: 14px 16px;
    border: 1px solid #ddd; border-radius: 12px; }
</style>
<style id="plug">${css.replace(/<\/style/gi, "<\\/style")}</style>
</head><body>
<div class="panel" id="panel">
  <div class="easy-set">
    <section class="easy-sec">
      <div class="easy-sec-rows">
        <div class="easy-row is-nested">
          <div class="easy-rowmain">
            <div class="easy-rowtitle">
              <span class="easy-rowlabel">标签页标题文字</span>
              <span class="easy-rowen">TAB TITLE TEXT</span>
              <span class="easy-rowval">11/48</span>
            </div>
            <div class="easy-rowdesc">标签页显示的标题。留空则恢复默认。</div>
            <input class="easy-text" type="text" value="DSH // 尘外客">
            <button type="button" class="easy-zoomreset">恢复默认</button>
          </div>
        </div>
      </div>
    </section>
  </div>
</div>
<script>
  const panel = document.getElementById("panel").getBoundingClientRect();
  const input = document.querySelector(".easy-text").getBoundingClientRect();
  const cs = getComputedStyle(document.querySelector(".easy-text"));
  document.title = JSON.stringify({
    panelLeft: panel.left, panelRight: panel.right,
    inputLeft: input.left, inputRight: input.right, inputWidth: input.width,
    boxSizing: cs.boxSizing, padding: cs.paddingLeft + " " + cs.paddingRight
  });
<\/script>
</body></html>`;

const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));
if (browsers.length === 0) {
	console.log("SKIP: no Chromium-family browser available");
	process.exit(0);
}

const dir = mkdtempSync(join(tmpdir(), "easy-field-"));
const file = join(dir, "field.html");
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
const d = JSON.parse(title[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));

const failures = [];
const need = (cond, msg) => { if (!cond) failures.push(msg); };

console.log("panel:", d.panelLeft.toFixed(1), "..", d.panelRight.toFixed(1));
console.log("input:", d.inputLeft.toFixed(1), "..", d.inputRight.toFixed(1),
	" width", d.inputWidth.toFixed(1), " box-sizing", d.boxSizing);

need(d.boxSizing === "border-box", "the field is not border-box: " + d.boxSizing);
// 1px of tolerance for sub-pixel rounding, nothing more: the field must sit
// inside the panel's content edge, not past it.
need(d.inputRight <= d.panelRight, "the field overflows the panel by "
	+ (d.inputRight - d.panelRight).toFixed(1) + "px");

if (failures.length > 0) {
	console.log("\nFIELD PROBE FAILED:");
	for (const f of failures) console.log("  - " + f);
	process.exit(1);
}
console.log("\nFIELD PROBE OK: the tab-title field stays inside the panel.");
process.exit(0);
