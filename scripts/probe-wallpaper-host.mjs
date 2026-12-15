// Exercise the wallpaper host half without a running DSH: stand up a tiny HTTP
// server on the registered handler and drive it with real requests.
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { registerWallpaperRoutes, __test__ } = await import("../lib/wallpaper.js");

const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };

// ── Range arithmetic, pure ──
{
	const { parseRange } = __test__;
	const size = 1000;
	need(JSON.stringify(parseRange("bytes=0-99", size)) === JSON.stringify({ start: 0, end: 99 }), "range 0-99");
	need(JSON.stringify(parseRange("bytes=100-", size)) === JSON.stringify({ start: 100, end: 999 }), "open-ended range");
	need(JSON.stringify(parseRange("bytes=-100", size)) === JSON.stringify({ start: 900, end: 999 }), "suffix range");
	need(parseRange("bytes=1000-", size) === null, "start past EOF must be refused");
	need(parseRange("bytes=99-50", size) === null, "inverted range must be refused");
	need(parseRange("bytes=0-5000", size) !== null && parseRange("bytes=0-5000", size).end === 999, "end clamped to EOF");
	need(parseRange("nonsense", size) === null, "malformed header refused");
	need(parseRange(undefined, size) === null, "missing header means full body");
}

// ── live route behaviour ──
const dir = mkdtempSync(join(tmpdir(), "easy-wp-"));
const cacheRoot = mkdtempSync(join(tmpdir(), "easy-wp-cache-"));
writeFileSync(join(dir, "a.mp4"), Buffer.alloc(2048, 7));
writeFileSync(join(dir, "b.png"), Buffer.alloc(512, 3));
writeFileSync(join(dir, "notes.txt"), "ignore me");

let registered = null;
registerWallpaperRoutes((route) => { registered = route; return () => {}; }, { cacheRoot });
need(registered !== null, "route was not registered");
need(registered.kind === "prefix", "route must be a prefix route");
need(registered.path === "/easy/wallpaper", "route path: " + registered.path);

const server = createServer((req, res) => registered.handler(req, res));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = "http://127.0.0.1:" + port;

async function get(path, headers) {
	const res = await fetch(base + path, { headers: headers || {} });
	const buf = Buffer.from(await res.arrayBuffer());
	return { status: res.status, headers: res.headers, body: buf };
}

try {
	// list
	const listed = await get("/easy/wallpaper/list?dir=" + encodeURIComponent(dir));
	const json = JSON.parse(listed.body.toString("utf8"));
	need(listed.status === 200, "list status " + listed.status);
	need(json.ok === true, "list not ok: " + JSON.stringify(json.problems));
	need(json.entries.length === 2, "expected 2 playable files, got " + json.entries.length);
	need(json.entries.some((e) => e.kind === "video"), "no video entry");
	need(json.entries.some((e) => e.kind === "image"), "no image entry");
	need(!json.entries.some((e) => e.name === "notes.txt"), "non-media file leaked into the list");

	const video = json.entries.find((e) => e.kind === "video");

	// full body
	const full = await get("/easy/wallpaper/media/" + video.token);
	need(full.status === 200, "full GET status " + full.status);
	need(full.body.length === 2048, "full body size " + full.body.length);
	need(full.headers.get("accept-ranges") === "bytes", "missing Accept-Ranges");
	need(full.headers.get("content-type") === "video/mp4", "content-type " + full.headers.get("content-type"));
	need(full.headers.get("x-content-type-options") === "nosniff", "media missing nosniff");
	need(full.headers.get("cross-origin-resource-policy") === "same-origin", "media missing CORP");

	// range
	const part = await get("/easy/wallpaper/media/" + video.token, { Range: "bytes=100-199" });
	need(part.status === 206, "range status " + part.status);
	need(part.body.length === 100, "range length " + part.body.length);
	need(part.headers.get("content-range") === "bytes 100-199/2048",
		"content-range " + part.headers.get("content-range"));

	// suffix range (what a video element asks for when seeking near the end)
	const tail = await get("/easy/wallpaper/media/" + video.token, { Range: "bytes=-64" });
	need(tail.status === 206 && tail.body.length === 64, "suffix range " + tail.status + " " + tail.body.length);

	// HEAD
	const head = await fetch(base + "/easy/wallpaper/media/" + video.token, { method: "HEAD" });
	need(head.status === 200, "HEAD status " + head.status);

	// unknown token
	const bad = await get("/easy/wallpaper/media/deadbeef");
	need(bad.status === 404, "unknown token must 404, got " + bad.status);

	// method guard on media
	const post = await fetch(base + "/easy/wallpaper/media/" + video.token, { method: "POST" });
	need(post.status === 405, "POST must 405, got " + post.status);

	// path traversal attempt through the token slot
	const traversal = await get("/easy/wallpaper/media/..%2F..%2Fwindows%2Fwin.ini");
	need(traversal.status === 404 || traversal.status === 400,
		"traversal must not resolve: " + traversal.status);

	// missing directory is a soft error, not a crash
	const missing = await get("/easy/wallpaper/list?dir=" + encodeURIComponent("Z:\\nope\\nope"));
	const missingJson = JSON.parse(missing.body.toString("utf8"));
	need(missing.status === 200, "missing dir status " + missing.status);
	need(missingJson.ok === false, "missing dir must report ok:false");
	need(Array.isArray(missingJson.problems) && missingJson.problems.length > 0, "missing dir needs a reason");

	// ── web projects: containment, headers and Range ──
	{
		const webDir = mkdtempSync(join(tmpdir(), "easy-web-"));
		const outsideDir = mkdtempSync(join(tmpdir(), "easy-web-outside-"));
		try {
			writeFileSync(join(webDir, "index.html"), "<!doctype html><title>easy</title><p>hello</p>");
			writeFileSync(join(outsideDir, "secret.txt"), "outside secret");
			try { symlinkSync(outsideDir, join(webDir, "escape"), process.platform === "win32" ? "junction" : "dir"); } catch (error) { /* skip symlink check when the OS refuses */ }
			const token = __test__.mintDir(webDir);
			const page = await get("/easy/wallpaper/web/" + token + "/");
			need(page.status === 200, "web index status " + page.status);
			need(page.body.toString("utf8").includes("hello"), "web index body");
			need(page.headers.get("x-content-type-options") === "nosniff", "web missing nosniff");
			need(page.headers.get("cross-origin-resource-policy") === "same-origin", "web missing CORP");
			need(page.headers.get("cache-control") === "private, max-age=300", "web cache-control " + page.headers.get("cache-control"));
			const partial = await get("/easy/wallpaper/web/" + token + "/", { Range: "bytes=0-9" });
			need(partial.status === 206 && partial.body.length === 10, "web range " + partial.status + " " + partial.body.length);
			need(partial.headers.get("content-range") === "bytes 0-9/" + page.body.length, "web content-range " + partial.headers.get("content-range"));
			const head = await fetch(base + "/easy/wallpaper/web/" + token + "/", { method: "HEAD" });
			need(head.status === 200 && (await head.arrayBuffer()).byteLength === 0, "web HEAD status " + head.status);
			const absolute = await get("/easy/wallpaper/web/" + token + "/" + encodeURIComponent("/Windows/win.ini"));
			need(absolute.status === 403, "web absolute path must 403, got " + absolute.status);
			const absoluteInside = await get("/easy/wallpaper/web/" + token + "/" + encodeURIComponent(join(webDir, "index.html")));
			need(absoluteInside.status === 403, "web absolute path inside the project must 403, got " + absoluteInside.status);
			const escape = await get("/easy/wallpaper/web/" + token + "/escape/secret.txt");
			need(escape.status === 403, "web symlink escape must 403, got " + escape.status);
			const traversal = await get("/easy/wallpaper/web/" + token + "/..%2F..%2Fsecret.txt");
			need(traversal.status === 403, "web traversal must 403, got " + traversal.status);
		} finally {
			rmSync(webDir, { recursive: true, force: true });
			rmSync(outsideDir, { recursive: true, force: true });
		}
	}

	// ── cached thumbnail response headers ──
	{
		const key = "0123456789abcdef01234567";
		mkdirSync(join(cacheRoot, "thumbs"), { recursive: true });
		writeFileSync(join(cacheRoot, "thumbs", key + ".jpg"), Buffer.from([255, 216, 255, 217]));
		const thumb = await get("/easy/wallpaper/thumb/" + key);
		need(thumb.status === 200, "thumb status " + thumb.status);
		need(thumb.headers.get("content-type") === "image/jpeg", "thumb content-type");
		need(thumb.headers.get("x-content-type-options") === "nosniff", "thumb missing nosniff");
		need(thumb.headers.get("cross-origin-resource-policy") === "same-origin", "thumb missing CORP");
	}

	// ── the token survives a host restart ──
	//
	// This is the bug the user hit: tokens were 12 random bytes kept in an
	// in-memory Map, and the client caches the LIST (tokens included) in
	// localStorage. After every DSH restart the client replayed tokens the new
	// process had never minted, every media request answered
	// `404 unknown media token`, and the wallpaper stayed blank until the folder
	// was re-scanned by hand.
	//
	// A fresh module instance is exactly what a restart produces: empty
	// registries, same code. Asking it for the same folder must yield the same
	// tokens, and those tokens must resolve.
	{
		const second = await import("../lib/wallpaper.js?restart=1");
		let handler2 = null;
		second.registerWallpaperRoutes((route) => { handler2 = route; return () => {}; });
		need(handler2 !== null, "second instance did not register");
		const server2 = createServer((req, res) => handler2.handler(req, res));
		await new Promise((r) => server2.listen(0, "127.0.0.1", r));
		const base2 = "http://127.0.0.1:" + server2.address().port;
		try {
			const res = await fetch(base2 + "/easy/wallpaper/list?dir=" + encodeURIComponent(dir));
			const after = await res.json();
			need(after.ok === true, "second instance could not list: " + JSON.stringify(after.problems));
			const before = new Map(json.entries.map((e) => [e.name, e.token]));
			let same = 0;
			for (const e of after.entries) if (before.get(e.name) === e.token) same += 1;
			need(same === json.entries.length,
				"tokens must survive a restart: " + same + "/" + json.entries.length + " identical");
			// And a token minted before the restart must still serve bytes.
			const served = await fetch(base2 + "/easy/wallpaper/media/" + video.token);
			need(served.status === 200,
				"a pre-restart token must still resolve, got " + served.status);
			const body = Buffer.from(await served.arrayBuffer());
			need(body.length === 2048, "pre-restart token served " + body.length + " bytes");
		} finally {
			server2.close();
		}
	}
} finally {
	server.close();
	rmSync(dir, { recursive: true, force: true });
	rmSync(cacheRoot, { recursive: true, force: true });
}

if (fails.length > 0) {
	console.log("WALLPAPER HOST FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("WALLPAPER HOST OK: list, Range, HEAD, traversal guard and error paths all behave.");
process.exit(0);
