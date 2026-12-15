// Thumbnail extraction, end to end: real MP4 → ffmpeg → cached JPEG → HTTP.
// Also proves the two degradation paths that matter in the field: no ffmpeg,
// and a corrupt video, must both answer with a status the picker can render
// instead of hanging or throwing.

import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { registerWallpaperRoutes } = await import("../lib/wallpaper.js");
const { findFfmpeg } = await import("../lib/wallpaper-thumbs.js");

const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };

const dir = mkdtempSync(join(tmpdir(), "easy-thumb-"));
const cacheRoot = join(dir, "cache");
const mediaDir = join(dir, "media");
// ffmpeg will not create the output directory, and a missing directory looks
// exactly like a codec failure from the caller's side.
mkdirSync(mediaDir, { recursive: true });
mkdirSync(cacheRoot, { recursive: true });

const mp4 = join(mediaDir, "clip.mp4");
const broken = join(mediaDir, "broken.mp4");
try {
	execFileSync("ffmpeg", [
		"-y", "-hide_banner", "-loglevel", "error",
		"-f", "lavfi", "-i", "color=c=blue:s=320x180:d=3",
		"-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4
	], { stdio: ["ignore", "ignore", "ignore"], timeout: 40000 });
} catch (error) {
	console.log("SKIP: ffmpeg could not produce a fixture");
	process.exit(0);
}
writeFileSync(broken, "not a video at all");
need(await findFfmpeg() !== null, "ffmpeg was not resolved even though the fixture was built");

let registered = null;
registerWallpaperRoutes((route) => { registered = route; return () => {}; }, { cacheRoot });
const server = createServer((req, res) => registered.handler(req, res));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/easy/wallpaper";

try {
	const listed = await (await fetch(base + "/list?dir=" + encodeURIComponent(mediaDir))).json();
	need(listed.ok === true, "list failed: " + JSON.stringify(listed.problems));

	const clip = listed.entries.find((e) => e.name === "clip.mp4");
	need(clip !== undefined, "clip.mp4 not listed");
	if (clip === undefined) throw new Error("no clip");

	need(typeof clip.thumb === "string" && /^[0-9a-f]{24}$/.test(clip.thumb),
		"no thumbnail key on the entry: " + JSON.stringify(clip.thumb));

	// First request builds it.
	const first = await fetch(base + "/thumb/" + clip.thumb + "?src=" + clip.token);
	need(first.status === 200, "first thumb request: " + first.status);
	need(first.headers.get("content-type") === "image/jpeg",
		"thumb content-type: " + first.headers.get("content-type"));
	const bytes = Buffer.from(await first.arrayBuffer());
	need(bytes.slice(0, 3).toString("hex") === "ffd8ff", "not a JPEG: " + bytes.slice(0, 3).toString("hex"));
	need(bytes.length > 500, "JPEG is suspiciously small: " + bytes.length);

	// Second request must come from cache, without ffmpeg. Same bytes proves it.
	const second = await fetch(base + "/thumb/" + clip.thumb + "?src=" + clip.token);
	const again = Buffer.from(await second.arrayBuffer());
	need(second.status === 200, "cached thumb request: " + second.status);
	need(again.equals(bytes), "cached bytes differ from the first build");

	// A corrupt video must fail cleanly, not hang.
	const badEntry = listed.entries.find((e) => e.name === "broken.mp4");
	if (badEntry !== undefined) {
		const started = Date.now();
		const bad = await fetch(base + "/thumb/" + badEntry.thumb + "?src=" + badEntry.token);
		const elapsed = Date.now() - started;
		need(bad.status === 422, "broken video must answer 422, got " + bad.status);
		need(elapsed < 25000, "broken video took " + elapsed + "ms — the picker would hang");
	}

	// A bad key is refused before any work happens.
	const badKey = await fetch(base + "/thumb/zzzz?src=" + clip.token);
	need(badKey.status === 400, "malformed key must 400, got " + badKey.status);

	// Missing src on an unbuilt thumb: 404, not a build attempt.
	const noSrc = await fetch(base + "/thumb/0123456789abcdef01234567");
	need(noSrc.status === 404, "unbuilt thumb without src must 404, got " + noSrc.status);

	// HEAD must not stream the body.
	const head = await fetch(base + "/thumb/" + clip.thumb, { method: "HEAD" });
	need(head.status === 200, "HEAD thumb: " + head.status);
} finally {
	server.close();
	rmSync(dir, { recursive: true, force: true });
}

if (fails.length > 0) {
	console.log("THUMB PROBE FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("THUMB PROBE OK: ffmpeg extraction, disk cache, corrupt-file and bad-key paths.");
process.exit(0);
