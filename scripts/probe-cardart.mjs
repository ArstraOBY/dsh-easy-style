// Render the three pack cards from the REAL hub stylesheet and measure them.
//
// The class-name mismatch that broke the first attempt (`.easy-packcard-qingxiao`
// emitted against `.easy-packcard-qx` in CSS) passed every structural assertion,
// so a rendered check is the only thing that proves the silhouettes exist.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
const PY = "C:\\Users\\neko9\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe";

function sourceConstants(src, names) {
	const found = names.map((name) => {
		const match = new RegExp("\\bconst\\s+" + name + "\\s*=").exec(src);
		if (match === null) throw new Error("missing declaration for " + name);
		return { name, at: match.index };
	}).sort((a, b) => a.at - b.at);
	const blocks = found.map(({ name, at }) => {
		let depth = 0;
		let quote = "";
		for (let i = at; i < src.length; i += 1) {
			const ch = src[i];
			const next = src[i + 1];
			if (quote !== "") {
				if (ch === "\\") i += 1;
				else if (ch === quote) quote = "";
				continue;
			}
			if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
			if (ch === "/" && next === "/") { i = src.indexOf("\n", i) - 1; continue; }
			if (ch === "/" && next === "*") {
				const end = src.indexOf("*/", i + 2);
				if (end === -1) throw new Error("unterminated comment in " + name);
				i = end + 1;
				continue;
			}
			if ("([{".includes(ch)) depth += 1;
			else if (")]}".includes(ch)) depth -= 1;
			else if (ch === ";" && depth === 0) return src.slice(at, i + 1);
		}
		throw new Error("unterminated declaration for " + name);
	});
	const code = "(() => {\n" + blocks.join("\n") + "\nreturn {" + names.join(", ") + "};\n})()";
	return vm.runInNewContext(code, Object.create(null), { timeout: 1000 });
}

const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));
if (browsers.length === 0) {
	console.log("SKIP: no Chromium-family browser available");
	process.exit(0);
}

// Pull the whole `style.textContent = [ ... ]` array out of the hub and evaluate
// it with the same helpers the real code uses.
function hubSheet() {
	const start = HUB.indexOf("style.textContent = [");
	if (start === -1) return null;
	const bodyStart = HUB.indexOf("[", start);
	// Walk brackets to find the matching close.
	let depth = 0;
	let end = -1;
	for (let i = bodyStart; i < HUB.length; i++) {
		const ch = HUB[i];
		if (ch === "[") depth++;
		else if (ch === "]") { depth--; if (depth === 0) { end = i; break; } }
	}
	if (end === -1) return null;
	const literal = HUB.slice(bodyStart + 1, end);
	try {
		const constants = sourceConstants(HUB, [
			"PLATE_ID", "PERSONAL_EXEMPT", "SHELL_FRAME_SELECTOR", "POPUP_HOST_MATCH", "POPUP_SURFACE_MATCH", "POPUP_HOST_EXEMPT"
		]);
		return vm.runInNewContext("[" + literal + "]", constants, { timeout: 1000 })
			.join("\n").replace(/\}\s*,/g, "}");
	} catch (error) {
		console.error("probe-cardart: stylesheet extraction failed: " + error.message);
		return null;
	}
}

const sheetRaw = hubSheet();
if (sheetRaw === null) {
	console.log("could not extract the hub stylesheet");
	process.exit(2);
}

// The real sheet is built with `.concat(packCardCss())`; reproduce those rules
// by taking them straight from the source instead of re-typing them.
function packCardBlock() {
	const a = HUB.indexOf("// ── per-pack card identity");
	const b = HUB.indexOf("\"  background: #0a0e18; box-shadow: inset 0 0 0 1px rgba(252,227,0,.85); }\"");
	if (a === -1 || b === -1) return "";
	const seg = HUB.slice(a, b + 200);
	// Re-evaluate only the string literals in that region.
	const lits = [...seg.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\"/g, '"'));
	return lits.join("\n");
}

const css = sheetRaw + "\n" + packCardBlock();

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8">
<style>
  html, body { margin: 0; background: #14141a; }
  body { --easy-paper: #e9e9ef; --easy-text: #dcdce4; --easy-text-dim: #8a8a99;
    --easy-line: rgba(255,255,255,.10); --easy-line-strong: rgba(255,255,255,.22);
    --easy-panel: rgba(30,30,38,.72); --easy-panel-2: rgba(36,36,46,.9);
    --easy-accent: #5a86fe; --easy-danger: #ff5d73;
    --easy-mono: ui-monospace, Consolas, monospace;
    --dsw-radius-lg: 16px; --dsw-radius-md: 12px; --dsw-radius-xs: 4px;
    --easy-zoom-sidebar: 1; margin: 0; font-family: system-ui, sans-serif; }
  .easy-packs-grid { padding: 20px; }
</style>
<style id="hub">${css.replace(/<\/style/gi, "<\\/style")}</style>
</head><body>
<div class="easy-packs-grid" id="grid">
  <button class="easy-packcard is-plain easy-packcard-none" id="c-none">
    <span class="easy-packcard-top">
      <span class="easy-packcard-hole"></span>
      <span class="easy-packcard-name">默认</span>
      <span class="easy-packcard-en">DEFAULT</span>
    </span>
  </button>
  <button class="easy-packcard easy-packcard-qx" id="c-qx">
    <span class="easy-packcard-plate"></span>
    <span class="easy-packcard-body">
      <span class="easy-packcard-top"><span class="easy-packcard-name">清宵</span></span>
      <span class="easy-packcard-tagline">尘外客 · 剑心通明</span>
      <span class="easy-packcard-en">QINGXIAO</span>
    </span>
  </button>
  <button class="easy-packcard easy-packcard-cp" id="c-cp">
    <span class="easy-packcard-top">
      <span class="easy-packcard-name">赛博朋克</span>
      <span class="easy-packcard-en">CYBERPUNK</span>
    </span>
    <span class="easy-packcard-tagline">夜之城 · 永不落幕</span>
  </button>
</div>
<script>
  const read = (id) => {
    const el = document.getElementById(id);
    const cs = getComputedStyle(el);
    const name = el.querySelector(".easy-packcard-name");
    const plate = el.querySelector(".easy-packcard-plate");
    const mock = el.querySelector(".easy-packcard-hole");
    return {
      h: Math.round(el.getBoundingClientRect().height),
      w: Math.round(el.getBoundingClientRect().width),
      clip: cs.clipPath === "none" ? "none" : "poly",
      dash: cs.borderTopStyle,
      nameFont: name === null ? null : getComputedStyle(name).fontFamily.split(",")[0].replace(/"/g, ""),
      nameColor: name === null ? null : getComputedStyle(name).color,
      nameTracking: name === null ? null : getComputedStyle(name).letterSpacing,
      // The moon ring lives on the plate's ::before.
      moonRing: plate === null ? null : getComputedStyle(plate, "::before").borderTopColor,
      moonBg: plate === null ? null : getComputedStyle(plate, "::before").backgroundImage.slice(0, 24),
      hole: mock === null ? null : getComputedStyle(mock).borderRadius,
      before: getComputedStyle(el, "::before").backgroundColor
    };
  };
  document.title = JSON.stringify({ none: read("c-none"), qx: read("c-qx"), cp: read("c-cp") });
<\/script></body></html>`;

const dir = mkdtempSync(join(tmpdir(), "easy-cards-"));
const html = join(dir, "c.html");
const png = join(dir, "c.png");
writeFileSync(html, PAGE, "utf8");

let dom = "";
for (const exe of browsers) {
	try {
		dom = execFileSync(exe, ["--headless=new", "--disable-gpu", "--no-sandbox",
			`--user-data-dir=${join(dir, "p")}`, "--window-size=800,240",
			`--screenshot=${png}`, "--dump-dom", "--virtual-time-budget=1500",
			"file:///" + html.replace(/\\/g, "/")], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
		break;
	} catch (e) { /* next */ }
}

const t = /<title>([\s\S]*?)<\/title>/.exec(dom);
if (t === null) {
	console.log("no result from any engine");
	rmSync(dir, { recursive: true, force: true });
	process.exit(2);
}
const data = JSON.parse(t[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));

const failures = [];
const need = (c, m) => { if (!c) failures.push(m); };

console.log("card geometry (800px viewport, real hub stylesheet):\n");
for (const [k, v] of Object.entries(data)) {
	console.log("  " + k.padEnd(5) + " " + String(v.w) + "x" + String(v.h)
		+ "  clip=" + v.clip
		+ "  font=" + String(v.nameFont).padEnd(12)
		+ "  track=" + String(v.nameTracking).padEnd(8)
		+ "  color=" + String(v.nameColor));
}

// 默认: a hollow ring and a dashed ghost frame, no plate.
need(data.none.hole === "50%", "the neutral ring did not render as a circle: " + data.none.hole);
need(data.none.dash === "dashed", "the neutral card is not a dashed ghost: " + data.none.dash);
need(data.none.clip === "none", "the neutral card must not be chamfered");
need(data.none.moonRing === null || !/127, 227, 240/.test(String(data.none.moonRing)),
	"the neutral card must not carry the moon ring");

// 清宵: the moon disc on the plate, serif name, gold romanised line.
need(data.qx.moonRing === "rgba(127, 227, 240, 0.22)",
	"清宵's moon ring is missing or wrong: " + data.qx.moonRing);
need(/gradient/.test(String(data.qx.moonBg)), "清宵's moon has no interior wash: " + data.qx.moonBg);
need(/Songti|SimSun|Georgia|serif/.test(String(data.qx.nameFont)), "清宵's name is not serif: " + data.qx.nameFont);
need(parseFloat(data.qx.nameTracking) > 1.5, "清宵's name has too little letter-spacing: " + data.qx.nameTracking);
need(data.qx.clip === "none", "清宵 must not be chamfered");

// 赛博朋克: chamfer, yellow rail via ::before, mono name.
need(data.cp.clip === "poly", "the cyberpunk card is not chamfered");
need(data.cp.before === "rgb(252, 227, 0)", "the yellow rail did not render: " + data.cp.before);
need(/mono|Consolas|SF Mono/.test(String(data.cp.nameFont)), "the cyberpunk name is not mono: " + data.cp.nameFont);

// All three must sit at the same height so one grid row stays tidy.
const heights = [data.none.h, data.qx.h, data.cp.h];
need(Math.max(...heights) - Math.min(...heights) <= 2,
	"the three cards are not the same height: " + heights.join(" / "));

if (failures.length > 0) {
	console.log("\nCARD PROBE FAILED:");
	for (const f of failures) console.log("  - " + f);
	rmSync(dir, { recursive: true, force: true });
	process.exit(1);
}

const py = "import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nprint(im.size, list(im.convert('RGB').getpixel((40,40))))\n";
try {
	console.log("\nscreenshot:", execFileSync(PY, ["-c", py, png], { encoding: "utf8" }).trim());
} catch (e) { /* optional */ }

rmSync(dir, { recursive: true, force: true });
console.log("\nCARD PROBE OK: all three silhouettes render, and they share one height.");
process.exit(0);
