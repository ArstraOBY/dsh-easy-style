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
//
// The end anchor used to be 赛博朋克's last declaration, which silently truncated
// the block the moment a third card was appended after it — the probe kept
// passing while measuring only two of three cards. It now ends at the plate-layer
// comment that follows the whole card section, so every card is included however
// many there are.
function packCardBlock() {
	const a = HUB.indexOf("// ── per-pack card identity");
	const b = HUB.indexOf("// ── the plate layer", a);
	if (a === -1 || b === -1) return "";
	const seg = HUB.slice(a, b);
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
  <button class="easy-packcard easy-packcard-fc" id="c-fc">
    <span class="easy-packcard-plate"></span>
    <span class="easy-packcard-body">
      <span class="easy-packcard-top"><span class="easy-packcard-name">冰皇</span></span>
      <span class="easy-packcard-tagline">霜冕昭苏 · 慈爱与冷酷并存</span>
      <span class="easy-packcard-en">ANASTASYA</span>
    </span>
  </button>
</div>
<script>
  const read = (id) => {
    const el = document.getElementById(id);
    const cs = getComputedStyle(el);
    const name = el.querySelector(".easy-packcard-name");
    const plate = el.querySelector(".easy-packcard-plate");
    const body = el.querySelector(".easy-packcard-body");
    const mock = el.querySelector(".easy-packcard-hole");
    const nameCs = name === null ? null : getComputedStyle(name);
    return {
      h: Math.round(el.getBoundingClientRect().height),
      w: Math.round(el.getBoundingClientRect().width),
      clip: cs.clipPath === "none" ? "none" : "poly",
      dash: cs.borderTopStyle,
      nameFont: name === null ? null : nameCs.fontFamily.split(",")[0].replace(/"/g, ""),
      nameColor: name === null ? null : nameCs.color,
      nameTracking: name === null ? null : nameCs.letterSpacing,
      // The type scale a card must share with its neighbours.
      nameSize: name === null ? null : nameCs.fontSize,
      nameLine: name === null ? null : nameCs.lineHeight,
      bodyPad: body === null ? null : getComputedStyle(body).padding,
      // The moon ring (清宵) or the crystal (冰皇) lives on the plate's ::before.
      moonRing: plate === null ? null : getComputedStyle(plate, "::before").borderTopColor,
      moonBg: plate === null ? null : getComputedStyle(plate, "::before").backgroundImage.slice(0, 24),
      plateShape: plate === null ? null : getComputedStyle(plate, "::before").clipPath,
      hole: mock === null ? null : getComputedStyle(mock).borderRadius,
      before: getComputedStyle(el, "::before").backgroundColor,
      // A gradient rail reports rgba(0,0,0,0) for backgroundColor; the paint is
      // in backgroundImage. 清宵 and 冰皇 both use a gradient rail, 赛博朋克 a flat
      // colour, so the assertions read whichever one the card actually uses.
      beforeImage: getComputedStyle(el, "::before").backgroundImage
    };
  };
  document.title = JSON.stringify({ none: read("c-none"), qx: read("c-qx"), cp: read("c-cp"), fc: read("c-fc") });
<\/script></body></html>`;

const dir = mkdtempSync(join(tmpdir(), "easy-cards-"));
const html = join(dir, "c.html");
const png = join(dir, "c.png");
writeFileSync(html, PAGE, "utf8");

// `EASY_KEEP_HTML=<path>` keeps the rendered page, with the hub's stylesheet
// already inlined, so the cards can be looked at. A measurement can be right
// while the picture is wrong, and a card is a visual object.
if (typeof process.env.EASY_KEEP_HTML === "string" && process.env.EASY_KEEP_HTML !== "") {
	writeFileSync(process.env.EASY_KEEP_HTML, PAGE, "utf8");
	console.log("kept page: " + process.env.EASY_KEEP_HTML);
}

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

// 冰皇: the same stacked composition and type scale as 清宵 — that is the point
// of the card, so the assertions compare against 清宵's measured values rather
// than against 冰皇's own numbers. A card that invents its own padding or line
// heights is what made an earlier version 61px tall beside three 79px neighbours.
need(data.fc.clip === "poly", "the icequeen card is not chamfered");
need(/143,\s*208,\s*238/.test(String(data.fc.beforeImage)),
	"the frost rail did not render: " + data.fc.beforeImage);
need(/Georgia|Songti|SimSun|serif/.test(String(data.fc.nameFont)), "the icequeen name is not serif: " + data.fc.nameFont);
need(data.fc.nameTracking === data.qx.nameTracking,
	"the icequeen name tracking differs from 清宵: " + data.fc.nameTracking + " vs " + data.qx.nameTracking);
need(data.fc.nameSize === data.qx.nameSize,
	"the icequeen name size differs from 清宵: " + data.fc.nameSize + " vs " + data.qx.nameSize);
need(data.fc.nameLine === data.qx.nameLine,
	"the icequeen name line-height differs from 清宵: " + data.fc.nameLine + " vs " + data.qx.nameLine);
need(data.fc.bodyPad === data.qx.bodyPad,
	"the icequeen body padding differs from 清宵: " + data.fc.bodyPad + " vs " + data.qx.bodyPad);
// The plate's crystals: 清宵 paints a ring on ::before and curls on ::after;
// 冰皇 paints two hexagons. Both are `clip-path` shapes with a hairline border.
need(/polygon/.test(String(data.fc.plateShape)), "the icequeen crystal is not a hexagon: " + data.fc.plateShape);

// Every character card must sit at the same height so one grid row stays tidy.
// 冰皇 is measured too: it shares row 2 with nothing, but a taller card would
// still break the column rhythm.
const heights = [data.none.h, data.qx.h, data.cp.h, data.fc.h];
need(Math.max(...heights) - Math.min(...heights) <= 2,
	"the character cards are not the same height: " + heights.join(" / "));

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
console.log("\nCARD PROBE OK: all four silhouettes render, and they share one height.");
process.exit(0);
