// Pixel evidence for the send-button glow: render both mechanisms side by side
// on the host's real button shape and measure the halo each one actually puts
// outside the button, against the page background.
//
//   node scripts/probe-primary-glow-pixels.mjs [--keep]

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PY = "C:/Users/neko9/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe";

const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));
if (browsers.length === 0) { console.log("SKIP: no browser"); process.exit(0); }

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>glow</title>
<style>
  html, body { margin: 0; background: #05070d; }
  .stage { display: flex; align-items: center; gap: 120px; padding: 80px; }
  button {
    width: 32px; height: 32px; border: 0; border-radius: 8px;
    background: #fce300; color: #05070d; flex: 0 0 auto;
  }
  /* 清宵 primaryBreath at its 50% keyframe */
  #qx { box-shadow: 0 0 0 3px rgba(127,227,240,0.16), 0 0 16px rgba(127,227,240,0.22); }
  /* 赛博 primaryPulse at its 50% keyframe */
  #cp { filter: drop-shadow(0 0 12px rgba(252,227,0,0.55)); }
  /* 赛博 colour, 清宵 mechanism */
  #cpRing { box-shadow: 0 0 0 3px rgba(252,227,0,0.16), 0 0 16px rgba(252,227,0,0.22); }
  /* 赛博 mechanism, no opaque fill (outline only) */
  #cpHollow { background: transparent; border: 2px solid #fce300; filter: drop-shadow(0 0 12px rgba(252,227,0,0.55)); }
</style></head>
<body><div class="stage">
  <button id="qx"></button>
  <button id="cp"></button>
  <button id="cpRing"></button>
  <button id="cpHollow"></button>
</div></body></html>`;

const dir = mkdtempSync(join(tmpdir(), "easy-glow-px-"));
const file = join(dir, "page.html");
writeFileSync(file, PAGE, "utf8");
const shot = join(dir, "glow.png");

try {
	execFileSync(browsers[0], [
		"--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
		"--user-data-dir=" + join(dir, "profile"), "--virtual-time-budget=4000",
		"--window-size=900,240", "--screenshot=" + shot,
		"file:///" + file.replace(/\\/g, "/")
	], { encoding: "utf8", timeout: 60000 });
} catch (error) {
	console.error("screenshot failed: " + String(error && error.message || error));
	process.exit(2);
}

const measure = `
import sys
from PIL import Image
im = Image.open(r"${shot}").convert("RGB")
w, h = im.size
px = im.load()
print("image", w, h)

# Locate the four buttons by scanning for the bright fill columns.
bg = px[2, 2]
print("background", bg)

def row_bands(y):
    bands, run = [], None
    for x in range(w):
        r, g, b = px[x, y]
        bright = (r + g + b) / 3 > 120
        if bright and run is None:
            run = x
        elif not bright and run is not None:
            bands.append((run, x - 1))
            run = None
    if run is not None:
        bands.append((run, w - 1))
    return bands

# Find a y that crosses all four buttons (their vertical centre).
best = None
for y in range(h):
    bands = [b for b in row_bands(y) if b[1] - b[0] > 20]
    if best is None or len(bands) > len(best[1]):
        best = (y, bands)
y0, bands = best
print("scan row", y0, "bands", bands)

def halo_profile(xc, yc, name):
    # Walk upward from the button's top edge and report luminance by distance.
    top = None
    for y in range(yc, 0, -1):
        r, g, b = px[xc, y]
        if (r + g + b) / 3 < 120:
            top = y
            break
    if top is None:
        print(name, "no top edge")
        return
    vals = []
    for d in range(0, 22):
        y = top - d
        if y < 0:
            break
        r, g, b = px[xc, y]
        vals.append((d, round((r + g + b) / 3 - (bg[0] + bg[1] + bg[2]) / 3, 2)))
    print(name, "top edge y=" + str(top), "halo lift above bg by distance:", vals)

for (x0, x1) in bands:
    xc = (x0 + x1) // 2
    name = "band@" + str(x0) + "-" + str(x1)
    halo_profile(xc, y0, name)
`;

const pyFile = join(dir, "measure.py");
writeFileSync(pyFile, measure, "utf8");

let out = "";
try {
	out = execFileSync(PY, ["-X", "utf8", pyFile], { encoding: "utf8", timeout: 60000 });
} catch (error) {
	out = String(error.stdout || "") + String(error.stderr || "");
}
console.log(out);

const keep = process.argv.includes("--keep");
if (keep) console.log("kept: " + shot);
else { try { rmSync(dir, { recursive: true, force: true }); } catch { /* lock */ } }
