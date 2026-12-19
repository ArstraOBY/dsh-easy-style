// Why is the cyberpunk send-button glow weaker than 清宵's?
//
// Both packs animate `[class*='_primary']`, but with different mechanisms:
//   清宵 primaryBreath : box-shadow 0 0 0 3px ring + 16px halo   (paints OUTSIDE)
//   赛博 primaryPulse  : filter: drop-shadow(0 0 3px → 12px)     (paints outside
//                        the element's own paint, but is clipped by clip-path
//                        and is invisible on an opaque square fill)
//
// This probe builds the host's real button shape (an opaque filled square with
// a radius) and reads what each mechanism actually produces, with and without
// a clip-path, at both animation endpoints.
//
//   node scripts/probe-primary-glow.mjs

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));
if (browsers.length === 0) { console.log("SKIP: no Chromium-family browser available"); process.exit(0); }

const DRIVER = `
<script>
(function () {
	const out = {};
	const errs = [];
	console.error = function () { errs.push(Array.prototype.map.call(arguments, String).join(" ")); };

	// A 32px opaque primary button, the shape the host actually renders.
	function makeButton(id) {
		const b = document.createElement("button");
		b.id = id;
		b.className = "O0EOaW_primary";
		b.style.cssText = "width:32px;height:32px;border:0;border-radius:8px;background:#fce300;color:#05070d;margin:40px;";
		document.body.appendChild(b);
		return b;
	}

	const qxRing = makeButton("qxRing");
	const cpDrop = makeButton("cpDrop");
	const cpDropClipped = makeButton("cpDropClipped");
	const cpRing = makeButton("cpRing");

	// 清宵's actual declarations, pinned to the animation's 50% keyframe.
	qxRing.style.boxShadow = "0 0 0 3px rgba(127,227,240,0.16), 0 0 16px rgba(127,227,240,0.22)";

	// 赛博's actual declaration, pinned to the animation's 50% keyframe.
	cpDrop.style.filter = "drop-shadow(0 0 12px rgba(252,227,0,0.55))";

	// Same, but with the chamfer clip the pack also ships.
	cpDropClipped.style.filter = "drop-shadow(0 0 12px rgba(252,227,0,0.55))";
	cpDropClipped.style.clipPath = "polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px)";

	// 赛博's colour driven through the box-shadow mechanism instead.
	cpRing.style.boxShadow = "0 0 0 3px rgba(252,227,0,0.16), 0 0 16px rgba(252,227,0,0.22)";

	const cs = (el) => getComputedStyle(el);
	out.qx = { boxShadow: cs(qxRing).boxShadow, filter: cs(qxRing).filter };
	out.cpDrop = { boxShadow: cs(cpDrop).boxShadow, filter: cs(cpDrop).filter };
	out.cpDropClipped = { boxShadow: cs(cpDropClipped).boxShadow, filter: cs(cpDropClipped).filter, clipPath: cs(cpDropClipped).clipPath };
	out.cpRing = { boxShadow: cs(cpRing).boxShadow, filter: cs(cpRing).filter };

	// Pixel evidence: sample 3px outside each button's edge. A visible ring
	// raises those pixels above the page background.
	function sampleOutside(el) {
		const r = el.getBoundingClientRect();
		const pts = [
			[r.left + r.width / 2, r.top - 3],
			[r.left + r.width / 2, r.top - 9],
			[r.left + r.width / 2, r.bottom + 3],
			[r.left + r.width / 2, r.bottom + 9]
		];
		return pts;
	}
	out.samplePoints = {
		qx: sampleOutside(qxRing).map(([x, y]) => [Math.round(x), Math.round(y)]),
		cpDrop: sampleOutside(cpDrop).map(([x, y]) => [Math.round(x), Math.round(y)]),
		cpRing: sampleOutside(cpRing).map(([x, y]) => [Math.round(x), Math.round(y)])
	};

	out.errors = errs.slice(0, 5);
	document.title = "RESULT:" + JSON.stringify(out);
})();
<\/script>`;

const page = [
	"<!doctype html>",
	"<html><head><meta charset=\"utf-8\"><title>pending</title>",
	"<style>html,body{margin:0;background:#05070d;}</style>",
	"</head><body>",
	DRIVER,
	"</body></html>"
].join("\n");

const dir = mkdtempSync(join(tmpdir(), "easy-primary-glow-"));
const file = join(dir, "probe.html");
writeFileSync(file, page, "utf8");

let dom = "";
try {
	const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
		"--user-data-dir=" + join(dir, "profile"), "--virtual-time-budget=6000", "--dump-dom",
		"file:///" + file.replace(/\\/g, "/")];
	dom = execFileSync(browsers[0], args, { encoding: "utf8", timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
} catch (error) {
	console.error("browser run failed: " + String(error && error.message || error));
	process.exit(2);
} finally {
	try { rmSync(dir, { recursive: true, force: true }); } catch { /* windows lock */ }
}

const found = /RESULT:(\{[^<]*\})/.exec(dom);
if (found === null) { console.error("no result"); console.error(dom.slice(0, 1500)); process.exit(2); }
console.log(JSON.stringify(JSON.parse(found[1]), null, 1));
