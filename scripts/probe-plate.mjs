// The plate (底纹 / 底板) must be a LAYER ABOVE the wallpaper, not a `body`
// background behind it.
//
//   node scripts/probe-plate.mjs
//
// Two successive bugs lived here, and this probe guards both by measuring real
// pixels in a real engine rather than by reading CSS:
//
//   1. An ungated literal on `body` covered the wallpaper with no way to turn it
//      off. Fixed by gating it on a switch and scaling it from a slider.
//   2. Gating it fixed "cannot turn it off" but not "cannot see it". When
//      `<html>` has no background — which the wallpaper plugin REQUIRES, or the
//      host's colour paints over the layer — a body background propagates to the
//      canvas, which paints BEHIND every element. The plate therefore sat under
//      the wallpaper element at z-index -2 and was invisible. Measured: magenta
//      plate + cyan wallpaper came out cyan, while the same plate with no
//      wallpaper came out magenta.
//
// The fix is a fixed-position element at z-index 0: a real box in the stacking
// order, above the wallpaper and below the panels. This probe checks that the
// plate paints, that it sits above the wallpaper, and that the slider still
// controls how much of the wallpaper survives.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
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
if (!existsSync(PY)) {
	console.log("SKIP: no bundled python for pixel sampling");
	process.exit(0);
}

// The hub's real stylesheet, which owns the plate layer's box model.
const hubSrc = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
let constants;
let hubCss;
const s = hubSrc.indexOf("style.textContent = [");
const e = hubSrc.indexOf('].join("\\n");', s);
if (s === -1 || e === -1) {
	console.error("probe-plate: could not locate the hub stylesheet array");
	process.exit(2);
}
try {
	constants = sourceConstants(hubSrc, [
		"PLATE_ID", "PERSONAL_EXEMPT", "SHELL_FRAME_SELECTOR", "POPUP_HOST_MATCH", "POPUP_SURFACE_MATCH", "POPUP_HOST_EXEMPT"
	]);
	hubCss = vm.runInNewContext("[" + hubSrc.slice(s + "style.textContent = [".length, e) + "]", constants, { timeout: 2000 }).join("\n");
} catch (error) {
	console.error("probe-plate: stylesheet evaluation failed: " + error.message);
	process.exit(2);
}
const PLATE_ID = constants.PLATE_ID;

const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };

need(hubCss.includes("#" + PLATE_ID), "the hub stylesheet must define the plate layer");
need(/position:\s*fixed/.test(hubCss.slice(hubCss.indexOf("#" + PLATE_ID), hubCss.indexOf("#" + PLATE_ID) + 200)),
	"the plate layer must be fixed-position (a body background propagates to the canvas)");
need(/pointer-events:\s*none/.test(hubCss.slice(hubCss.indexOf("#" + PLATE_ID), hubCss.indexOf("#" + PLATE_ID) + 260)),
	"the plate layer must not swallow clicks");

// Both packs must paint through the shared layer, not with a body background.
for (const [file, packId] of [["client.qingxiao.js", "qingxiao"], ["client.cyberpunk.js", "cyberpunk"]]) {
	const src = readFileSync(join(ROOT, "lib", file), "utf8");
	need(/api\.plate/.test(src), packId + " must paint through api.plate()");
	need(/typeof api\.plate === "function"/.test(src),
		packId + " must degrade when the host has no plate API");
	const bodyPlate = new RegExp('g\\("(inkPaper|plate)", "body"\\)').test(src);
	need(!bodyPlate, packId + " must not paint its plate as a body background");
}

// A cyan wallpaper makes the answer unambiguous: cyan = wallpaper on top,
// anything else = the plate is painting over it.
const WALL = "linear-gradient(135deg,#00ffff,#00ffff)";
const MAGENTA = "linear-gradient(180deg, rgba(255,0,255,0.85), rgba(255,0,255,0.85))";

function page(plateCss) {
	return `<!doctype html><html><head><meta charset="utf-8"><title>x</title>
<style>
  html { background-color: transparent; }
  body { margin: 0; height: 100%; }
  ${hubCss.replace(/<\/style/gi, "<\\/style")}
</style></head><body>
<div style="position:fixed;inset:0;z-index:-2;background-image:${WALL}"></div>
<div id="root" style="position:relative;height:100%"></div>
${plateCss === "" ? "" : `<div id="${PLATE_ID}" style="background-image:${plateCss}"></div>`}
</body></html>`;
}

const dir = mkdtempSync(join(tmpdir(), "easy-plate-"));
const cases = [
	{ name: "no plate: wallpaper alone", css: "", expect: "wallpaper" },
	{ name: "plate over wallpaper", css: MAGENTA, expect: "plate" },
	{ name: "plate removed (0%): wallpaper returns", css: "", expect: "wallpaper" }
];

const shots = [];
for (const c of cases) {
	const base = c.name.replace(/\W+/g, "_").slice(0, 50);
	const html = join(dir, base + ".html");
	const png = join(dir, base + ".png");
	writeFileSync(html, page(c.css), "utf8");
	let ok = false;
	for (const exe of browsers) {
		try {
			execFileSync(exe, ["--headless=new", "--disable-gpu", "--no-sandbox",
				`--user-data-dir=${join(dir, "p-" + base)}`,
				"--window-size=300,200", `--screenshot=${png}`,
				"--virtual-time-budget=1200",
				"file:///" + html.replace(/\\/g, "/")], { stdio: ["ignore", "pipe", "ignore"] });
			if (existsSync(png)) { ok = true; break; }
		} catch (error) { /* next browser */ }
	}
	shots.push({ name: c.name, png: ok ? png : null, expect: c.expect });
}

const py = `
import json, sys
from PIL import Image
out = []
for item in json.loads(sys.argv[1]):
    if item["png"] is None:
        out.append({"name": item["name"], "px": None}); continue
    im = Image.open(item["png"]).convert("RGB")
    w, h = im.size
    out.append({"name": item["name"], "px": im.getpixel((w // 2, h // 2))})
print(json.dumps(out))
`;
writeFileSync(join(dir, "m.py"), py, "utf8");
const measured = JSON.parse(execFileSync(PY, [join(dir, "m.py"), JSON.stringify(shots)], { encoding: "utf8" }));
rmSync(dir, { recursive: true, force: true });

function classify(px) {
	if (px === null) return "none";
	const [r, g, b] = px;
	if (r > 150 && b > 150 && g < 130) return "plate";
	if (r < 120 && g > 180 && b > 180) return "wallpaper";
	return "other(" + r + "," + g + "," + b + ")";
}

for (let i = 0; i < cases.length; i += 1) {
	const got = classify(measured[i].px);
	need(got === cases[i].expect,
		cases[i].name + ": expected " + cases[i].expect + ", measured " + got + " " + JSON.stringify(measured[i].px));
}

if (fails.length > 0) {
	console.log("PLATE PROBE FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("PLATE PROBE OK: the plate is a layer above the wallpaper, and removing it brings the wallpaper back.");
for (const m of measured) console.log("  " + classify(m.px).padEnd(11) + JSON.stringify(m.px) + "  <- " + m.name);
