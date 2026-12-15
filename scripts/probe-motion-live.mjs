// Does the real chunk, in a real browser, actually play when the user says so?
//
// `probe-wallpaper-client.mjs` proves the state machine against a DOM stub, but
// a stub's `play()` is a one-line promise — it cannot show that Chromium obeys.
// The whole complaint was about a picture that does not move, so this drives
// the shipped chunk in a headless browser with a real `<video>` and reads the
// element's own `paused` flag.
//
// Three environment facts shape the design, all measured on this machine:
//
//   · `--dump-dom` returns nothing (Edge's launcher detaches; `headless=old`
//     refuses the flag). The answer therefore comes back through a screenshot.
//   · the screenshot is taken as the first frame after load, so the page has to
//     decide synchronously. `applyStill()` pauses synchronously and Chromium
//     flips `paused` synchronously inside `play()`, so the answer is already
//     final at that point; only the promise's settlement is deferred.
//   · the video layer is `position: fixed; inset: 0`, so it covers the whole
//     viewport and a centre-pixel sample would read the clip's own picture —
//     measured: every case returned the same colour. The verdict is painted
//     into a strip along the top instead, above the layer, and that strip is
//     what gets sampled.
//   · headless Edge reports `prefers-reduced-motion: reduce` by default, so the
//     preference is injected rather than inherited — otherwise the "no
//     preference" case would silently exercise the wrong branch.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHUNK = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");
const PY = "C:\\Users\\neko9\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe";

const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };

const dir = mkdtempSync(join(tmpdir(), "easy-motion-"));
const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
].filter((p) => existsSync(p));

if (browsers.length === 0 || !existsSync(PY)) {
	console.log("MOTION LIVE SKIPPED: no browser or no python");
	rmSync(dir, { recursive: true, force: true });
	process.exit(0);
}

// ── the fixture tree ──
//
//   <dir>/easy/media/tok-v   the clip, reached as endpoint + "/media/" + token
//   <dir>/chunk.js           the shipped runtime chunk
//   <dir>/page-<tag>.html    one page per case
const site = join(dir, "site");
mkdirSync(join(site, "easy", "media"), { recursive: true });
writeFileSync(join(site, "chunk.js"), CHUNK, "utf8");

let hasVideo = false;
const clipPath = join(site, "easy", "media", "tok-v");
try {
	// Written with an extension first: ffmpeg infers the muxer from it and
	// refuses to write to a bare token. The runtime's URL has no suffix, so the
	// file is renamed afterwards — the host's media route does the same.
	const tmpClip = join(dir, "clip.mp4");
	execFileSync("ffmpeg", [
		"-y", "-hide_banner", "-loglevel", "error",
		"-f", "lavfi", "-i", "testsrc=size=320x180:rate=25:duration=6",
		"-pix_fmt", "yuv420p", "-movflags", "+faststart", tmpClip
	], { stdio: ["ignore", "ignore", "ignore"], timeout: 60000 });
	if (existsSync(tmpClip)) {
		writeFileSync(clipPath, readFileSync(tmpClip));
		hasVideo = existsSync(clipPath);
	}
} catch (error) {
	hasVideo = false;
}

if (!hasVideo) {
	console.log("MOTION LIVE SKIPPED: ffmpeg produced no clip");
	rmSync(dir, { recursive: true, force: true });
	process.exit(0);
}

function fileUrl(path) {
	return "file:///" + path.replace(/\\/g, "/");
}

// One flat colour per outcome, far apart in RGB so a colour-managed screenshot
// cannot confuse them.
const SWATCH = {
	playing: "0,200,0",       // green: the element is not paused
	held: "200,0,0",          // red: the element is paused
	novideo: "0,0,200",       // blue: nothing mounted
	threw: "255,128,0",       // orange: an exception
	stuckStill: "0,255,255",  // cyan: paused, but `still` is false
	stuckMoving: "255,255,0"  // yellow: playing, but `still` is true
};

function writePage(tag, reduce, ignore) {
	const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>motion ${tag}</title>
<style>
html,body{margin:0;height:100%;background:#111;overflow:hidden}
/* Above the wallpaper layer, which is z-index -2 but fixed and inset:0. */
#verdict{position:fixed;z-index:2147483647;top:0;left:0;width:100%;height:40px;background:#111}
</style>
</head><body>
<div id="verdict"></div>
<script>
// Controlled, not inherited: the headless default is "reduce".
var REDUCE = ${reduce ? "true" : "false"};
var realMatch = window.matchMedia ? window.matchMedia.bind(window) : null;
function fake(q) {
	return { matches: false, media: String(q),
		addEventListener: function () {}, removeEventListener: function () {},
		addListener: function () {}, removeListener: function () {} };
}
window.matchMedia = function (query) {
	if (String(query).indexOf("reduced-motion") >= 0) {
		var m = fake(query);
		m.matches = REDUCE;
		return m;
	}
	return realMatch ? realMatch(query) : fake(query);
};
window.__ModuleLoader__ = { load: function (def) { window.__chunk = def; } };
</script>
<script src="chunk.js" charset="utf-8"></script>
<script>
var strip = document.getElementById("verdict");
function paint(rgb) { strip.style.background = "rgb(" + rgb + ")"; }
try {
	var exports = window.__chunk.factory(function () { return {}; });
	var wp = exports.createWallpaper({
		doc: document, win: window, endpoint: ${JSON.stringify(fileUrl(join(site, "easy")))}
	});
	wp.configure({
		enabled: true,
		entries: [{ token: "tok-v", kind: "video", name: "a.mp4", size: 1, ext: "mp4" }],
		current: "tok-v",
		fit: "cover", posX: 50, posY: 50,
		opacity: 100, blur: 0, dim: 0,
		brightness: 100, contrast: 100, saturate: 100, scale: 100,
		speed: 100, fps: 25, aa: "none", quality: 100,
		rotate: false, interval: 60, mode: "seq", rotList: "all",
		sound: false, volume: 50, paused: false,
		ignoreReducedMotion: ${ignore ? "true" : "false"}
	});
	var layer = document.getElementById("easy-wallpaper");
	var v = layer === null ? null : layer.querySelector("video");
	if (v === null) {
		paint("${SWATCH.novideo}");
	} else {
		// Decided synchronously: the screenshot is the first frame after load.
		var st = wp.pauseState();
		var paused = v.paused;
		var still = st.still;
		// The readout must agree with the element, in both directions: a
		// sentence that disagrees with the picture is the bug being fixed.
		if (paused === true && still !== true) { paint("${SWATCH.stuckStill}"); }
		else if (paused !== true && still === true) { paint("${SWATCH.stuckMoving}"); }
		else { paint(paused === true ? "${SWATCH.held}" : "${SWATCH.playing}"); }
	}
} catch (error) {
	paint("${SWATCH.threw}");
}
</script>
</body></html>`;
	const path = join(site, "page-" + tag + ".html");
	writeFileSync(path, html, "utf8");
	return path;
}

function sample(pagePath, tag) {
	const shot = join(dir, "shot-" + tag + ".png");
	const profile = join(dir, "prof-" + tag);
	for (const exe of browsers) {
		try {
			execFileSync(exe, [
				"--headless=new", "--disable-gpu", "--no-sandbox",
				"--user-data-dir=" + profile, "--no-first-run",
				"--allow-file-access-from-files",
				"--autoplay-policy=no-user-gesture-required",
				"--window-size=320,180",
				"--screenshot=" + shot,
				fileUrl(pagePath)
			], { stdio: ["ignore", "ignore", "ignore"], timeout: 45000 });
			if (existsSync(shot)) break;
		} catch (error) { /* next browser */ }
	}
	if (!existsSync(shot)) return null;
	// Sampled inside the strip, near its left edge: the clip paints below it.
	const px = execFileSync(PY, ["-c", [
		"import sys",
		"from PIL import Image",
		"im = Image.open(sys.argv[1]).convert('RGB')",
		"print(','.join(str(v) for v in im.getpixel((20, 20))))"
	].join("\n"), shot], { encoding: "utf8", timeout: 20000 }).trim();
	return px.split(",").map(Number);
}

function classify(rgb) {
	if (rgb === null) return "none";
	let best = "unknown";
	let bestD = Infinity;
	for (const [name, value] of Object.entries(SWATCH)) {
		const ref = value.split(",").map(Number);
		const d = (rgb[0] - ref[0]) ** 2 + (rgb[1] - ref[1]) ** 2 + (rgb[2] - ref[2]) ** 2;
		if (d < bestD) { bestD = d; best = name; }
	}
	return best;
}

const cases = [
	{ tag: "a", name: "无系统偏好", reduce: false, ignore: false, want: "playing" },
	{ tag: "b", name: "偏好开 · 开关关", reduce: true, ignore: false, want: "held" },
	{ tag: "c", name: "偏好开 · 开关开", reduce: true, ignore: true, want: "playing" },
	{ tag: "d", name: "偏好关 · 开关开", reduce: false, ignore: true, want: "playing" }
];

const rows = [];
for (const c of cases) {
	const path = writePage(c.tag, c.reduce, c.ignore);
	const rgb = sample(path, c.tag);
	const got = classify(rgb);
	rows.push({ name: c.name, got, rgb: rgb === null ? "-" : rgb.join(","), want: c.want });
	need(rgb !== null, c.name + ": no screenshot was produced");
	need(got === c.want, c.name + ": expected " + c.want + ", measured " + got + " (" + (rgb === null ? "-" : rgb.join(",")) + ")");
}

rmSync(dir, { recursive: true, force: true });

console.log("case".padEnd(22) + "实测".padEnd(12) + "像素".padEnd(16) + "期望");
for (const r of rows) {
	console.log(String(r.name).padEnd(22) + String(r.got).padEnd(12) + String(r.rgb).padEnd(16) + r.want);
}
console.log("");

if (fails.length > 0) {
	console.log("MOTION LIVE FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("MOTION LIVE OK: the switch decides, and the real element follows.");
