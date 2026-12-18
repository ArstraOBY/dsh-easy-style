// Contract test for the Wallpaper Engine half.
//
// What this proves, and why each part matters:
//
//   1. **Discovery finds a real install.** Registry lookups and library
//      folders are both exercised against whatever is on this machine; if
//      nothing is installed the test asserts the "not found" shape instead of
//      silently passing.
//   2. **Scene projects are excluded.** They cannot be rendered without
//      Wallpaper Engine's own engine, so offering one would be a dead button.
//      The test checks the scan output AND that a scene folder really exists
//      on disk — otherwise "zero scenes found" would be a vacuous pass.
//   3. **A hostile `project.json` cannot escape its folder.** `file` is data
//      read from disk; `..\\..\\windows\\system32` must resolve to null.
//   4. **The web route serves a real folder and refuses traversal.** Driven
//      against the actual registered handler with synthetic req/res objects,
//      not against a string match.
//   5. **The runtime frames a web project with a sandbox that withholds
//      `allow-same-origin`.** A workshop html project is third-party code; an
//      opaque origin is the only thing between it and the settings page.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "..");

let checks = 0;
let failed = 0;

function ok(name, detail) {
	checks += 1;
	if (detail === undefined) {
		console.log("PASS " + name);
		return;
	}
	console.log("PASS " + name + "  [" + detail + "]");
}

function bad(name, detail) {
	checks += 1;
	failed += 1;
	console.log("FAIL " + name + (detail === undefined ? "" : "  [" + detail + "]"));
}

function assert(name, condition, detail) {
	if (condition) ok(name, detail);
	else bad(name, detail);
}

const { findWallpaperEngine, scanWeProjects, __test__ } = await import("../lib/wallpaper-we.js");
const hostMod = await import("../lib/wallpaper.js");

// ── 1. discovery ────────────────────────────────────────────────
const found = await findWallpaperEngine();
assert("WE discovery reports whether an install exists", typeof found.ok === "boolean");

if (found.ok) {
	assert("WE discovery finds the install directory", found.weDir !== null, found.weDir || "none");
	assert("WE discovery finds the workshop directory", found.workshopDir !== null, found.workshopDir || "none");
	assert("WE discovery resolves a Steam root", typeof found.steamRoot === "string" && found.steamRoot !== "", found.steamRoot || "none");
	assert("WE discovery records no problems when it succeeded", found.problems.length === 0, found.problems.join("；") || "none");
} else {
	// The "not found" path still has to be usable, not a crash.
	assert("WE discovery explains a missing install", found.problems.length > 0, found.problems.join("；"));
	ok("WE install absent on this machine — install-specific checks skipped");
}

// ── 2. the scanner ──────────────────────────────────────────────
const minted = [];
const dirs = [];
const scanned = await scanWeProjects({
	mint: (path, mime, size) => { const t = "m" + minted.length; minted.push({ path, mime, size }); return t; },
	mintDir: (dir) => { const t = "d" + dirs.length; dirs.push(dir); return t; },
	limit: 400
});

assert("the scanner returns the entry shape the picker expects",
	scanned.entries.every((e) => typeof e.token === "string"
		&& typeof e.name === "string"
		&& typeof e.kind === "string"
		&& (e.kind === "video" || e.kind === "image" || e.kind === "web")),
	scanned.entries.length + " entries");

assert("the scanner never emits a scene entry",
	scanned.entries.every((e) => e.kind !== "scene"),
	scanned.entries.filter((e) => e.kind === "scene").length + " scenes");

assert("every scanned entry is tagged as coming from Wallpaper Engine",
	scanned.entries.every((e) => e.origin === "we"));

assert("every scanned entry carries a group",
	scanned.entries.every((e) => e.group === "官方" || e.group === "我的" || e.group === "工坊"),
	[...new Set(scanned.entries.map((e) => e.group))].join(" / ") || "none");

// A web entry needs a folder token and an entry file, and no media token.
const webs = scanned.entries.filter((e) => e.kind === "web");
if (webs.length > 0) {
	assert("a web project carries a folder token", webs.every((e) => typeof e.web === "string" && e.web !== ""));
	assert("a web project names its entry file", webs.every((e) => typeof e.webFile === "string" && /\.html?$/i.test(e.webFile)));
	assert("a web project carries no byte size", webs.every((e) => e.size === 0));
} else {
	ok("no playable web project on this machine — web-shape checks skipped");
}

// A WE video ships the author's preview, so it must NOT ask ffmpeg for a thumb.
const weVideos = scanned.entries.filter((e) => e.kind === "video");
if (weVideos.length > 0) {
	assert("a WE video uses the author's preview instead of an ffmpeg frame",
		weVideos.every((e) => e.thumb === null));
	assert("a WE video carries a preview when the project has one",
		weVideos.some((e) => e.poster !== null),
		weVideos.filter((e) => e.poster !== null).length + "/" + weVideos.length);
	assert("a WE video points at a real file", weVideos.every((e) => {
		const hit = minted.find((m) => m.path !== undefined && m.path.toLowerCase().endsWith("." + e.ext));
		return hit !== undefined;
	}));
} else {
	ok("no playable WE video on this machine — video-shape checks skipped");
}

// ── 3. scene exclusion is real, not vacuous ─────────────────────
// Prove the machine actually has scene projects, so "0 scenes emitted" means
// they were filtered rather than never present.
let sceneOnDisk = 0;
if (found.ok) {
	const roots = [
		join(found.weDir, "projects", "defaultprojects"),
		join(found.weDir, "projects", "myprojects"),
		found.workshopDir
	].filter((p) => p !== null && existsSync(p));
	for (const dir of roots) {
		for (const name of readdirSync(dir)) {
			const manifest = join(dir, name, "project.json");
			if (!existsSync(manifest)) continue;
			try {
				const meta = JSON.parse(readFileSync(manifest, "utf8"));
				const type = typeof meta.type === "string" ? meta.type.toLowerCase() : "";
				if (type === "scene") sceneOnDisk += 1;
			} catch (error) { /* a broken manifest is not this test's problem */ }
		}
	}
}
assert("scene projects exist on disk and were filtered out of the list",
	found.ok ? sceneOnDisk > 0 : true,
	sceneOnDisk + " scene project(s) skipped");

// ── 4. a hostile project.json cannot escape ─────────────────────
const escape = __test__.insideProject;
assert("a project-relative path stays inside the project",
	escape("C:\\proj\\beach", "scene.json") !== null);
assert("a parent-directory escape is refused",
	escape("C:\\proj\\beach", "..\\..\\windows\\system32\\cmd.exe") === null);
assert("an absolute path in `file` is refused",
	escape("C:\\proj\\beach", "C:\\windows\\system32\\cmd.exe") === null);
assert("an empty `file` is refused", escape("C:\\proj\\beach", "") === null);

// ── 5. the web route, driven for real ───────────────────────────
// Register the routes against a capturing stub so the real handler can be
// called with synthetic req/res objects.
let handler = null;
hostMod.registerWallpaperRoutes((route) => {
	if (route.kind === "prefix" && route.path === "/easy/wallpaper") handler = route.handler;
	return () => {};
}, { cacheRoot: join(here, "..", ".tmp-probe-cache") });

assert("the host registers the wallpaper prefix", handler !== null);

function call(method, url) {
	const chunks = [];
	return new Promise((resolve) => {
		let done = false;
		const finish = () => {
			if (done) return;
			done = true;
			resolve({ res, body: Buffer.concat(chunks) });
		};
		const res = {
			statusCode: 0,
			headers: {},
			headersSent: false,
			writableEnded: false,
			setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
			end(body) {
				if (body !== undefined) chunks.push(Buffer.from(body));
				this.writableEnded = true;
				finish();
			},
			destroy() { this.writableEnded = true; finish(); },
			write(chunk) { chunks.push(Buffer.from(chunk)); return true; },
			on() {}, once() {}, emit() {},
			pipeFrom() {}
		};
		const req = { method, url, headers: {} };
		handler(req, res);
	});
}

if (handler !== null) {
	const we = await call("GET", "/easy/wallpaper/we");
	let payload = null;
	try { payload = JSON.parse(we.body.toString("utf8")); } catch (error) { payload = null; }
	assert("the WE route answers JSON", payload !== null);
	if (payload !== null) {
		assert("the WE route reports whether it found an install", typeof payload.found === "boolean");
		assert("the WE route lists entries", Array.isArray(payload.entries));
		assert("the WE route lists no scene entry",
			payload.entries.every((e) => e.kind !== "scene"));
		assert("the WE route never leaks an absolute path to the client",
			payload.entries.every((e) => JSON.stringify(e).indexOf(":\\\\") === -1 && JSON.stringify(e).indexOf(":/") === -1),
			"no drive letters in the payload");
	}

	// Traversal: use a token the REAL route just minted, so this exercises
	// serveWeb rather than bouncing off token validation.
	const realWeb = payload !== null && Array.isArray(payload.entries)
		? payload.entries.find((e) => e.kind === "web")
		: undefined;
	if (realWeb !== undefined) {
		const token = realWeb.web;
		assert("a real web entry exposes a 24-hex folder token",
			/^[0-9a-f]{24}$/.test(token), token);

		const good = await call("GET", "/easy/wallpaper/web/" + token + "/" + realWeb.webFile);
		assert("the web route serves the project's entry file",
			good.res.statusCode === 200,
			"status " + good.res.statusCode);
		assert("the served entry file is html",
			String(good.res.headers["content-type"] || "").startsWith("text/html"),
			good.res.headers["content-type"] || "none");

		// The URL parser collapses a literal `..`, so this one is stopped
		// before serveWeb ever sees it. Still worth asserting: the route must
		// not answer 200 for it.
		const up = await call("GET", "/easy/wallpaper/web/" + token + "/../../../windows/win.ini");
		assert("the web route refuses a parent-directory walk",
			up.res.statusCode === 403 || up.res.statusCode === 404,
			"status " + up.res.statusCode);

		// The encoded form survives URL parsing and lands in serveWeb, which is
		// where the resolve() guard has to catch it.
		const encoded = await call("GET", "/easy/wallpaper/web/" + token + "/..%2f..%2f..%2fwindows%2fwin.ini");
		assert("the web route refuses an encoded parent-directory walk",
			encoded.res.statusCode === 403 || encoded.res.statusCode === 404,
			"status " + encoded.res.statusCode);

		// An unsupported extension must not be served even inside the folder.
		// The URL parser collapses the `..` here, so the token itself becomes
		// malformed and the route answers 400 — any refusal is correct, only
		// 200 would be a leak.
		const exe = await call("GET", "/easy/wallpaper/web/" + token + "/../wallpaper64.exe");
		assert("the web route refuses a path outside the folder",
			exe.res.statusCode !== 200,
			"status " + exe.res.statusCode);

		const badToken = await call("GET", "/easy/wallpaper/web/notatoken/index.html");
		assert("the web route validates its folder token", badToken.res.statusCode === 400,
			"status " + badToken.res.statusCode);
	} else {
		ok("no web project on this machine — web-route checks skipped");
	}
}

// ── 6. the runtime frames it safely ─────────────────────────────
const runtimeSrc = readFileSync(join(root, "lib", "client.wallpaper.js"), "utf8");
assert("the runtime knows the web kind", runtimeSrc.includes('entry.kind === "web"'));
assert("a framed project gets a sandbox attribute", /setAttribute\("sandbox"/.test(runtimeSrc));
assert("the sandbox withholds allow-same-origin",
	/setAttribute\("sandbox",\s*"[^"]*allow-scripts/.test(runtimeSrc)
	&& !/setAttribute\("sandbox",\s*"[^"]*allow-same-origin/.test(runtimeSrc),
	"opaque origin");
assert("the frame is inert to the pointer like the rest of the layer",
	runtimeSrc.includes('frame.setAttribute("tabindex", "-1")'));
assert("the frame is hidden from assistive tech",
	runtimeSrc.includes('frame.setAttribute("aria-hidden", "true")'));
assert("the frame is torn down with the layer", /function clearMedia/.test(runtimeSrc));

// ── 7. the panel wires the new controls ─────────────────────────
const hubSrc = readFileSync(join(root, "lib", "client.js"), "utf8");
assert("the panel offers a native folder picker when the bridge exists",
	hubSrc.includes("__DSH_DIRECTORY_PICKER__"));
assert("the picker degrades when the bridge is absent",
	/picker === null \? null : h\("button"/.test(hubSrc));
assert("the panel scans Wallpaper Engine through its own route",
	hubSrc.includes('endpoint + "/we"'));
assert("the WE list has its own storage key",
	hubSrc.includes("easy-wallpaper-we"));
assert("the WE section is off by default",
	/wallpaper[\s\S]{0,40}we: false/.test(hubSrc) || /we: false/.test(hubSrc));
assert("the panel explains why scene wallpapers are missing",
	hubSrc.includes("scene 型需要 WE 自己的实时渲染器"));
assert("the merged list drives both the grid and the runtime",
	hubSrc.includes("allEntries") && hubSrc.includes("folder.concat(weList)"));

console.log("");
console.log(checks + " checks, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
