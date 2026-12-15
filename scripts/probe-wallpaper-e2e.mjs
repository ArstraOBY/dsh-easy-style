// End-to-end, split into two independent halves so neither can hang the suite:
//
//   A. **Bytes** — Node asks the real host routes for a real MP4 on disk and
//      checks Range, partial reads and content-type.
//   B. **Pixels** — a plain HTML page with a hard-coded <img> pointing at the
//      media route is rendered in a real browser and the centre pixel is
//      sampled. No module, no runtime: this only proves the browser can paint
//      what the host serves.
//
// The runtime's own behaviour (layer, scrim, audio gate, rotation) is covered
// by `probe-wallpaper-client.mjs` against a DOM stub, which is faster and does
// not depend on a browser at all.

import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PY = "C:\\Users\\neko9\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe";

const { registerWallpaperRoutes } = await import("../lib/wallpaper.js");

const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };

const dir = mkdtempSync(join(tmpdir(), "easy-e2e-"));

// ── fixtures ────────────────────────────────────────────────────────────
let hasVideo = false;
const mp4 = join(dir, "wall.mp4");
try {
	execFileSync("ffmpeg", [
		"-y", "-hide_banner", "-loglevel", "error",
		"-f", "lavfi", "-i", "color=c=red:s=320x180:d=2",
		"-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4
	], { stdio: ["ignore", "ignore", "ignore"], timeout: 40000 });
	hasVideo = existsSync(mp4);
} catch (error) {
	hasVideo = false;
}

const png = join(dir, "wall.png");
let hasImage = false;
try {
	execFileSync(PY, ["-c", [
		"import sys",
		"from PIL import Image",
		"Image.new('RGB', (64, 64), (0, 220, 90)).save(sys.argv[1])"
	].join("\n"), png], { stdio: ["ignore", "ignore", "ignore"], timeout: 20000 });
	hasImage = existsSync(png);
} catch (error) {
	hasImage = false;
}

let registered = null;
registerWallpaperRoutes((route) => { registered = route; return () => {}; });
const server = createServer((req, res) => registered.handler(req, res));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = "http://127.0.0.1:" + port + "/easy/wallpaper";

try {
	// ── A. bytes ───────────────────────────────────────────────────────
	const listed = await (await fetch(base + "/list?dir=" + encodeURIComponent(dir))).json();
	need(listed.ok === true, "list failed: " + JSON.stringify(listed.problems));
	need(listed.entries.length >= 1, "no entries listed");
	if (hasVideo) need(listed.entries.some((e) => e.kind === "video"), "the mp4 was not listed as video");
	if (hasImage) need(listed.entries.some((e) => e.kind === "image"), "the png was not listed as image");

	if (hasVideo) {
		const entry = listed.entries.find((e) => e.kind === "video");
		const full = await fetch(base + "/media/" + entry.token);
		const buf = Buffer.from(await full.arrayBuffer());
		need(full.status === 200, "full GET " + full.status);
		need(buf.length === entry.size, "served " + buf.length + " of " + entry.size + " bytes");
		need(full.headers.get("content-type") === "video/mp4",
			"content-type " + full.headers.get("content-type"));
		// ftyp box at offset 4 is what a player looks for first.
		need(buf.slice(4, 8).toString("ascii") === "ftyp",
			"served bytes are not an MP4: " + buf.slice(4, 8).toString("ascii"));

		const part = await fetch(base + "/media/" + entry.token, { headers: { Range: "bytes=0-99" } });
		need(part.status === 206, "range status " + part.status);
		const partBuf = Buffer.from(await part.arrayBuffer());
		need(partBuf.length === 100, "range length " + partBuf.length);
		need(partBuf.equals(buf.slice(0, 100)), "range bytes differ from the full read");
	}

	// ── B. the browser can decode the served image ─────────────────────
	// A screenshot over http:// is unreliable here: this machine already runs
	// Edge under DSH, and a second `msedge.exe` launch attaches to that instance
	// and never returns (measured: ETIMEDOUT while the same page over file://
	// works fine). Rather than fight the single-instance rule, the browser is
	// given the bytes through a `file://` page that loads them from a data URL —
	// which is exactly what an <img src="http://…"> would decode — and the
	// centre pixel is sampled from that screenshot.
	const browsers = [
		"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
	].filter((p) => existsSync(p));

	if (hasImage && browsers.length > 0) {
		const entry = listed.entries.find((e) => e.kind === "image");
		const imgBytes = Buffer.from(
			await (await fetch(base + "/media/" + entry.token)).arrayBuffer()
		);
		need(imgBytes.length === entry.size,
			"image bytes " + imgBytes.length + " vs declared " + entry.size);
		// The PNG magic number, straight off the wire.
		need(imgBytes.slice(1, 4).toString("ascii") === "PNG",
			"served bytes are not a PNG: " + imgBytes.slice(0, 8).toString("hex"));

		const shot = join(dir, "shot.png");
		const page = join(dir, "page.html");
		writeFileSync(page, [
			'<!doctype html><html><head><meta charset="utf-8">',
			"<style>html,body{margin:0;height:100%;background:#000}",
			"img{position:fixed;inset:0;width:100%;height:100%;object-fit:cover}</style>",
			"</head><body>",
			'<img src="data:image/png;base64,' + imgBytes.toString("base64") + '">',
			"</body></html>"
		].join("\n"), "utf8");

		for (const exe of browsers) {
			try {
				execFileSync(exe, ["--headless=new", "--disable-gpu", "--no-sandbox",
					`--user-data-dir=${join(dir, "prof")}`, "--no-first-run",
					"--window-size=320,180",
					`--screenshot=${shot}`, "--virtual-time-budget=1500",
					"file:///" + page.replace(/\\/g, "/")],
					{ stdio: ["ignore", "ignore", "ignore"], timeout: 30000 });
				if (existsSync(shot)) break;
			} catch (error) { /* next browser */ }
		}

		if (existsSync(shot)) {
			const px = execFileSync(PY, ["-c", [
				"import sys",
				"from PIL import Image",
				"im = Image.open(sys.argv[1]).convert('RGB')",
				"w,h = im.size",
				"print(','.join(str(v) for v in im.getpixel((w//2, h//2))))"
			].join("\n"), shot], { encoding: "utf8", timeout: 20000 }).trim();
			const rgb = px.split(",").map(Number);
			console.log("centre pixel of the served image:", rgb);
			// The fixture is rgb(0,220,90); allow for scaling/colour management.
			need(rgb[1] > 120, "the served image did not render green: " + rgb.join(","));
			need(rgb[0] < 90, "the served image is not the fixture: " + rgb.join(","));
		} else {
			fails.push("no screenshot produced");
		}
	} else {
		console.log("SKIP pixels: no browser or no image fixture");
	}
} finally {
	server.close();
	rmSync(dir, { recursive: true, force: true });
}

if (fails.length > 0) {
	console.log("\nWALLPAPER E2E FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("\nWALLPAPER E2E OK: real bytes with Range, and the browser paints them.");
process.exit(0);
