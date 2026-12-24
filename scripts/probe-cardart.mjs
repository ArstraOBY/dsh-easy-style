// Render the three pack cards from the REAL hub stylesheet and measure them.
//
// The class-name mismatch that broke the first attempt (`.easy-packcard-qingxiao`
// emitted against `.easy-packcard-qx` in CSS) passed every structural assertion,
// so a rendered check is the only thing that proves the silhouettes exist.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    <span class="easy-packcard-name" data-name-len="2">默认</span>
    <span class="easy-packcard-en">DEFAULT</span>
  </button>
  <button class="easy-packcard easy-packcard-qx" id="c-qx"
    style="background-color:#061019;background-image:radial-gradient(130% 90% at 10% 0%, rgba(30,111,168,0.24), transparent 66%),linear-gradient(180deg, rgba(8,22,31,0.985), rgba(6,16,25,1) 80%);background-size:cover;">
    <span class="easy-packcard-name" data-name-len="2">清宵</span>
    <span class="easy-packcard-en">QINGXIAO</span>
  </button>
  <button class="easy-packcard easy-packcard-cp" id="c-cp"
    style="background-color:#05070d;background-image:radial-gradient(130% 90% at 10% 0%, rgba(0,240,255,0.12), transparent 66%),linear-gradient(180deg, rgba(5,7,13,0.985), rgba(8,11,19,1) 80%);background-size:cover;">
    <span class="easy-packcard-name" data-name-len="4">赛博朋克</span>
    <span class="easy-packcard-en">CYBERPUNK</span>
  </button>
  <button class="easy-packcard easy-packcard-fc" id="c-fc"
    style="background-color:#060b1e;background-image:radial-gradient(130% 90% at 10% 0%, rgba(143,208,238,0.24), transparent 66%),linear-gradient(180deg, rgba(8,14,38,0.985), rgba(6,11,30,1) 80%);background-size:cover;">
    <span class="easy-packcard-name" data-name-len="4">冰之女皇</span>
    <span class="easy-packcard-en">ANASTASYA</span>
  </button>
  <button class="easy-packcard easy-packcard-rm" id="c-rm"
    style="background-color:#0d0a16;background-image:radial-gradient(130% 90% at 10% 0%, rgba(240,140,174,0.24), transparent 66%),linear-gradient(180deg, rgba(11,9,19,0.985), #0d0a16 80%);background-size:cover;">
    <span class="easy-packcard-name" data-name-len="4">蕾米埃尔</span>
    <span class="easy-packcard-en">REMIELLE</span>
  </button>
</div>
<script>
  const read = (id) => {
    const el = document.getElementById(id);
    const cs = getComputedStyle(el);
    const name = el.querySelector(".easy-packcard-name");
    const en = el.querySelector(".easy-packcard-en");
    const enCs = en === null ? null : getComputedStyle(en);
    const nameCs = name === null ? null : getComputedStyle(name);
    // The motif lives on the CARD's ::before. The plate/body wrappers are gone:
    // the card is one centred stack of glyph + name.
    const before = getComputedStyle(el, "::before");
    return {
      h: Math.round(el.getBoundingClientRect().height),
      w: Math.round(el.getBoundingClientRect().width),
      clip: cs.clipPath === "none" ? "none" : "poly",
      dash: cs.borderTopStyle,
      enText: en === null ? null : en.textContent,
      enSize: en === null ? null : enCs.fontSize,
      enCx: en === null ? null : Math.round(en.getBoundingClientRect().left + en.getBoundingClientRect().width / 2),
      nameCx: name === null ? null : Math.round(name.getBoundingClientRect().left + name.getBoundingClientRect().width / 2),
      cardCx: Math.round(el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2),
      // A card carries its own plate as an inline background.
      plateBg: cs.backgroundImage.slice(0, 40),
      plateColor: cs.backgroundColor,
      nameFont: name === null ? null : nameCs.fontFamily.split(",")[0].replace(/"/g, ""),
      nameColor: name === null ? null : nameCs.color,
      nameTracking: name === null ? null : nameCs.letterSpacing,
      nameSize: name === null ? null : nameCs.fontSize,
      nameLine: name === null ? null : nameCs.lineHeight,
      // The motif's paint, read off the card's own ::before.
      motifBg: before.backgroundImage.slice(0, 60),
      // the whole background, needed because the encoded SVG is long
      motifFull: before.backgroundImage,
      motifClip: before.clipPath,
      motifPosition: before.position,
      motifWidth: before.width,
      motifBorder: before.borderTopWidth + " " + before.borderTopColor
    };
  };
  document.title = JSON.stringify({ none: read("c-none"), qx: read("c-qx"), cp: read("c-cp"), fc: read("c-fc"), rm: read("c-rm") });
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

// `EASY_KEEP_PNG=<path>` keeps the screenshot. The probe normally discards it, but
// a card is a visual object: the numbers can be right while the picture is wrong,
// and the only way to judge a motif is to look at it.
if (typeof process.env.EASY_KEEP_PNG === "string" && process.env.EASY_KEEP_PNG !== "") {
	try {
		copyFileSync(png, process.env.EASY_KEEP_PNG);
		console.log("kept screenshot: " + process.env.EASY_KEEP_PNG);
	} catch (e) {
		console.error("could not keep screenshot: " + e.message);
	}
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

// 默认: a ghost frame (dashed, no plate). It carries the same two name rows as
// every other card, so "empty" is said by the frame alone — there is no glyph.
need(data.none.dash === "dashed", "the neutral card is not a dashed ghost: " + data.none.dash);
need(data.none.enText === "DEFAULT", "the neutral card has no English row: " + data.none.enText);
need(!/data:image/.test(String(data.none.motifFull)), "the neutral card must not carry a motif");

// Every card is the same tile now, so size is asserted once for all five.
const sizes = [data.none, data.qx, data.cp, data.fc, data.rm]
	.map((c) => String(c.w) + "x" + String(c.h));
need(new Set(sizes).size === 1, "the cards are not all one size: " + sizes.join(" / "));
need(data.qx.h === 58, "the card height is not the pinned 58px: " + data.qx.h);

// Every pack's mark is now an SVG background. One shared shape check, then colour.
for (const [name, card, hex] of [
	["清宵", data.qx, "%237fe3f0"],
	["赛博朋克", data.cp, "%23fce300"],
	["冰之女皇", data.fc, "%23edf7ff"],
	["蕾米埃尔", data.rm, "%23f08cae"]
]) {
	need(/data:image\/svg\+xml/.test(String(card.motifFull)),
		name + "'s mark is not an SVG background: " + String(card.motifFull).slice(0, 50));
	need(String(card.motifFull).includes(hex),
		name + "'s mark is not in this pack's colour (" + hex + "): "
			+ String(card.motifFull).slice(0, 80));
	need(card.motifPosition === "absolute",
		name + "'s mark is not absolutely positioned, so it can shift the text: " + card.motifPosition);
}

// The load-bearing part: every card shares ONE type scale, and the text is outlined
// because the mark now spans the whole tile.
const scales = [data.qx, data.cp, data.fc, data.rm]
	.map((c) => c.nameSize + "/" + c.nameLine + "/" + c.enSize);
const sx = data.qx;
const near = (v, target) => Math.abs(parseFloat(v) - target) < 0.05;
need([data.cp, data.fc, data.rm].every((c) => near(c.nameSize, parseFloat(sx.nameSize))
	&& near(c.nameLine, parseFloat(sx.nameLine)) && near(c.enSize, parseFloat(sx.enSize))),
	"the type scale differs between cards: " + scales.join(" / "));
need(near(sx.nameSize, 14), "the card name is not 14px: " + sx.nameSize);
need(near(sx.nameLine, 16), "the card name line-height is not 16px: " + sx.nameLine);
need(near(sx.enSize, 12), "the English row is not 12px: " + sx.enSize);

// Both rows centred on the card's vertical axis, and each on the other's.
const centring = [data.none, data.qx, data.cp, data.fc, data.rm];
need(centring.every((c) => c.nameCx === c.cardCx),
	"a name row is not horizontally centred: "
		+ centring.map((c) => c.nameCx + "/" + c.cardCx).join(" "));
need(centring.every((c) => c.enCx === c.cardCx),
	"an English row is not horizontally centred: "
		+ centring.map((c) => c.enCx + "/" + c.cardCx).join(" "));

// Each card carries its own plate as an inline background, so a grid of twelve is
// twelve different colours rather than one repeated tile.
const plates = [data.qx, data.cp, data.fc, data.rm].map((c) => c.plateColor);
need(new Set(plates).size === plates.length, "two cards share a plate colour: " + plates.join(" / "));

// Every character card must sit at the same height so one grid row stays tidy.
// 冰皇 is measured too: it shares row 2 with nothing, but a taller card would
// still break the column rhythm.
const heights = [data.none.h, data.qx.h, data.cp.h, data.fc.h, data.rm.h];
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
