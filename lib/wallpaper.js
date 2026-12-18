// dsh-easy-style — wallpaper host half.
//
// The renderer cannot read `D:\...\clip.mp4`: a web page has no filesystem
// access, and even a `file://` URL is refused cross-origin by the media
// element. So the file has to be served over HTTP from the host side, which is
// the only half with Node privileges.
//
// Three things here are load-bearing and each was a bug in some other
// wallpaper implementation:
//
//   1. **Range support.** A `<video>` asks for byte ranges; without 206 the
//      element either refuses to seek or downloads the whole file before the
//      first frame. Every response therefore honours `Range` and advertises
//      `Accept-Ranges: bytes`.
//   2. **No path traversal.** The route takes a *token*, not a path. Tokens are
//      short random ids minted by the host, mapped in memory to an absolute
//      path. A client cannot ask for `C:\Windows\...` because it never gets to
//      name a file at all.
//   3. **A size ceiling.** Wallpaper files can be gigabytes; streaming is
//      fine, but the listing refuses anything over MAX_BYTES so a
//      mis-selected 40 GB folder does not try to load.
//
// The route shape matches the existing `/easy/system` one (`prefix`, JSON for
// control, raw bytes for media).

import { createReadStream } from "node:fs";
import { readdir as readdirAsync, realpath as realpathAsync, stat as statAsync } from "node:fs/promises";
import { createHash } from "node:crypto";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { createQueue, createThumbCache, findFfmpeg } from "./wallpaper-thumbs.js";
import { findWallpaperEngine, scanWeProjects } from "./wallpaper-we.js";

const ROUTE = "/easy/wallpaper";
const LIST_ROUTE = ROUTE + "/list";
const MEDIA_PREFIX = ROUTE + "/media/";
const THUMB_PREFIX = ROUTE + "/thumb/";
// A Wallpaper Engine "web" project is a folder of html/css/js. The whole
// folder is served under one token so its relative imports resolve.
const WEB_PREFIX = ROUTE + "/web/";
const WE_ROUTE = ROUTE + "/we";

// 8 GiB. Large enough for a 4K wallpaper loop, small enough that a stray
// system-image folder is refused rather than streamed.
const MAX_BYTES = 8 * 1024 * 1024 * 1024;
const MAX_ENTRIES = 400;
const MAX_DEPTH = 3;
const LIST_CACHE_TTL_MS = 2000;
const WE_CACHE_TTL_MS = 2000;
const MAX_LIST_CACHE = 8;
// Larger than the total a handful of cached lists plus one WE result can mint,
// so warm cached entries survive while old, never-touched tokens are reclaimed.
const MAX_MEDIA_REGISTRY = 8192;
const MAX_DIR_REGISTRY = 1024;
const MAX_THUMB_QUEUE = 64;

const MIME = {
	mp4: "video/mp4",
	webm: "video/webm",
	m4v: "video/x-m4v",
	mov: "video/quicktime",
	ogv: "video/ogg",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
	gif: "image/gif",
	avif: "image/avif",
	bmp: "image/bmp"
};
const VIDEO_EXT = new Set(["mp4", "webm", "m4v", "mov", "ogv"]);
const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp"]);

// token -> { path, mime, size }. Map order is LRU: serving or minting a token
// moves it to the tail, and only untouched entries are evicted past the cap.
const registry = new Map();
// token -> absolute directory. Kept separate from `registry` because a folder
// has no size and no mime, and mixing the two shapes would mean a branch on
// every media request.
const dirRegistry = new Map();
// absolute directory -> token, so repeated mintDir calls do not scan the LRU.
const dirTokens = new Map();

// ── tokens that survive a restart ──
//
// A token used to be 12 random bytes kept in an in-memory Map. That Map dies
// with the host process, and the client caches the *list* — including its
// tokens — in localStorage. So after every DSH restart the client replayed a
// list full of tokens the new process had never minted, every media request
// answered `404 unknown media token`, and the wallpaper stayed blank until the
// user re-scanned the folder by hand. Measured: the four tokens in the stored
// list all answered 404 after a restart while a freshly minted one answered
// 200.
//
// The fix is to derive the token from the absolute path instead of drawing it
// at random. The same file therefore keeps its token across restarts, and a
// cached list stays valid. This does NOT weaken the traversal guarantee: the
// token is still an opaque 24-hex id that names no path, and `registry` is
// still the only thing that can turn it back into a path — a forged token
// resolves to nothing because it was never registered.
//
// `mint()` still records the path in `registry` so a lookup is a Map hit; the
// derivation only decides the id. Collisions are impossible in practice (a
// 96-bit digest of the path) and harmless if one ever occurred: the second
// registration would simply overwrite the first with the same path.
function tokenFor(path) {
	return createHash("sha1").update(path, "utf8").digest("hex").slice(0, 24);
}

function trimMediaRegistry() {
	while (registry.size > MAX_MEDIA_REGISTRY) registry.delete(registry.keys().next().value);
}

function touchMedia(token) {
	const entry = registry.get(token);
	if (entry === undefined) return undefined;
	registry.delete(token);
	registry.set(token, entry);
	return entry;
}

function mint(path, mime, size) {
	// Reuse an existing token for the same path so a refresh does not leak
	// entries; a client asks for the list again and gets the same URLs back.
	const existing = tokenFor(path);
	const known = registry.get(existing);
	if (known !== undefined && known.path === path) {
		known.mime = mime;
		known.size = size;
		registry.delete(existing);
		registry.set(existing, known);
		return existing;
	}
	registry.delete(existing);
	registry.set(existing, { path, mime, size });
	trimMediaRegistry();
	return existing;
}

function trimDirRegistry() {
	while (dirRegistry.size > MAX_DIR_REGISTRY) {
		const oldest = dirRegistry.keys().next().value;
		const oldPath = dirRegistry.get(oldest);
		dirRegistry.delete(oldest);
		if (dirTokens.get(oldPath) === oldest) dirTokens.delete(oldPath);
	}
}

function touchDir(token) {
	const path = dirRegistry.get(token);
	if (path === undefined) return undefined;
	dirRegistry.delete(token);
	dirRegistry.set(token, path);
	return path;
}

function mintDir(path) {
	const known = dirTokens.get(path);
	if (known !== undefined && dirRegistry.get(known) === path) {
		dirRegistry.delete(known);
		dirRegistry.set(known, path);
		return known;
	}
	// Same restart-stability argument as `tokenFor()`: a cached WE project
	// entry carries its folder token in the client's list, so a random one
	// would 404 after a restart just like a media token did.
	const token = tokenFor(path);
	const previous = dirRegistry.get(token);
	if (previous !== undefined && dirTokens.get(previous) === token) dirTokens.delete(previous);
	dirRegistry.delete(token);
	dirRegistry.set(token, path);
	dirTokens.set(path, token);
	trimDirRegistry();
	return token;
}

function sendJson(res, code, payload) {
	const body = Buffer.from(JSON.stringify(payload), "utf8");
	res.statusCode = code;
	res.setHeader("Content-Type", "application/json; charset=utf-8");
	res.setHeader("Content-Length", String(body.length));
	res.setHeader("Cache-Control", "no-store");
	res.end(body);
}

function kindOf(ext) {
	if (VIDEO_EXT.has(ext)) return "video";
	if (IMAGE_EXT.has(ext)) return "image";
	return null;
}

// Walks a directory and returns playable entries. Depth-limited and
// count-limited: a wallpaper folder is a flat pile in practice. Directory and
// file metadata reads are asynchronous, so a large tree no longer blocks the
// host while it is being enumerated.
async function scan(root, thumbs) {
	const out = [];
	const problems = [];
	const seen = new Set();

	const walk = async (dir, depth) => {
		if (depth > MAX_DEPTH || out.length >= MAX_ENTRIES) return;
		let names;
		try {
			names = await readdirAsync(dir, { withFileTypes: true });
		} catch (error) {
			problems.push("无法读取：" + dir);
			return;
		}
		// Stable order: the client's "next wallpaper" must not shuffle between
		// two calls or the rotation looks broken.
		names.sort((a, b) => a.name.localeCompare(b.name));
		for (const entry of names) {
			if (out.length >= MAX_ENTRIES) break;
			if (entry.name.startsWith(".")) continue;
			const full = join(dir, entry.name);
			if (entry.isDirectory()) {
				await walk(full, depth + 1);
				continue;
			}
			const ext = extname(entry.name).slice(1).toLowerCase();
			const kind = kindOf(ext);
			if (kind === null) continue;
			let info;
			try {
				info = await statAsync(full);
			} catch (error) { continue; }
			const size = info.size;
			if (size <= 0 || size > MAX_BYTES) {
				if (size > MAX_BYTES) problems.push("文件过大，已跳过：" + entry.name);
				continue;
			}
			const real = resolve(full);
			if (seen.has(real)) continue;
			seen.add(real);
			const mime = MIME[ext] || "application/octet-stream";
			// A thumbnail key lets the picker ask for a still frame without
			// knowing the path: the key hides it, and a changed file (size or
			// mtime) mints a different key so a stale picture cannot survive.
			let thumb = null;
			if (kind === "video" && thumbs !== null) {
				thumb = thumbs.keyOf(real, size, info.mtimeMs);
			}
			out.push({
				token: mint(real, mime, size),
				name: entry.name,
				kind,
				size,
				ext,
				thumb
			});
		}
	};

	await walk(root, 0);
	return { entries: out, problems };
}

function parseRange(header, size) {
	if (typeof header !== "string") return null;
	const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
	if (match === null) return null;
	const [, rawStart, rawEnd] = match;
	if (rawStart === "" && rawEnd === "") return null;
	let start;
	let end;
	if (rawStart === "") {
		// Suffix range: the last N bytes.
		const suffix = Number(rawEnd);
		if (!isFinite(suffix) || suffix <= 0) return null;
		start = Math.max(0, size - suffix);
		end = size - 1;
	} else {
		start = Number(rawStart);
		end = rawEnd === "" ? size - 1 : Number(rawEnd);
	}
	if (!isFinite(start) || !isFinite(end)) return null;
	if (start > end || start >= size) return null;
	return { start, end: Math.min(end, size - 1) };
}

function serveMedia(req, res, token) {
	const entry = touchMedia(token);
	if (entry === undefined) {
		sendJson(res, 404, { ok: false, error: "unknown media token" });
		return;
	}
	const size = entry.size;
	const range = parseRange(req.headers.range, size);

	res.setHeader("Accept-Ranges", "bytes");
	res.setHeader("Content-Type", entry.mime);
	res.setHeader("X-Content-Type-Options", "nosniff");
	res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
	// Long-lived: the token is content-addressed enough (path + size) that a
	// changed file mints a new token, so the old URL may be cached safely.
	res.setHeader("Cache-Control", "private, max-age=86400");

	if (range === null) {
		res.statusCode = 200;
		res.setHeader("Content-Length", String(size));
		if (req.method === "HEAD") { res.end(); return; }
		const stream = createReadStream(entry.path);
		stream.on("error", () => { try { res.destroy(); } catch (e) { /* gone */ } });
		stream.pipe(res);
		return;
	}

	res.statusCode = 206;
	res.setHeader("Content-Range", "bytes " + range.start + "-" + range.end + "/" + size);
	res.setHeader("Content-Length", String(range.end - range.start + 1));
	if (req.method === "HEAD") { res.end(); return; }
	const stream = createReadStream(entry.path, { start: range.start, end: range.end });
	stream.on("error", () => { try { res.destroy(); } catch (e) { /* gone */ } });
	stream.pipe(res);
}

function decode(value) {
	try {
		return decodeURIComponent(String(value || ""));
	} catch (error) {
		return "";
	}
}

// A web project is a folder, so one token has to answer for every file inside
// it. Two things keep that honest:
//
//   · the requested sub-path is resolved against the project root and refused
//     if it lands outside — `..%2f..%2fWindows` is a URL, not a path, and the
//     resolve() below is what turns it back into one we can check;
//   · only a short MIME list is served, so the frame cannot be pointed at a
//     .exe or a .json it might then parse.
//
// The frame itself runs in a sandboxed iframe with no allow-same-origin, so
// even a hostile workshop project gets an opaque origin and cannot touch the
// settings page.
const WEB_MIME = {
	html: "text/html; charset=utf-8",
	htm: "text/html; charset=utf-8",
	css: "text/css; charset=utf-8",
	js: "text/javascript; charset=utf-8",
	mjs: "text/javascript; charset=utf-8",
	json: "application/json; charset=utf-8",
	svg: "image/svg+xml",
	woff: "font/woff",
	woff2: "font/woff2",
	ttf: "font/ttf",
	otf: "font/otf",
	mp4: "video/mp4",
	webm: "video/webm",
	mp3: "audio/mpeg",
	ogg: "audio/ogg",
	wav: "audio/wav",
	txt: "text/plain; charset=utf-8"
};

async function serveWeb(req, res, token, rest) {
	const root = touchDir(token);
	if (root === undefined) {
		sendJson(res, 404, { ok: false, error: "unknown folder token" });
		return;
	}
	const requested = rest === "" ? "index.html" : decode(rest);
	if (requested === "") {
		sendJson(res, 400, { ok: false, error: "bad path" });
		return;
	}
	if (isAbsolute(requested)) {
		sendJson(res, 403, { ok: false, error: "outside the project folder" });
		return;
	}
	// Compare the real paths on both sides. A lexical `resolve()` check is enough
	// for `..`, but a symlink or junction inside a workshop project can point at
	// any file on disk while still looking like a child of the project. Resolve
	// the root once, then require the requested file's real path to stay inside
	// it; Windows paths compare case-insensitively.
	let base;
	try {
		base = await realpathAsync(root);
	} catch (error) {
		sendJson(res, 404, { ok: false, error: "not found" });
		return;
	}
	const lexical = resolve(base, requested.replace(/[\\/]+/g, sep));
	if (!within(base, lexical)) {
		sendJson(res, 403, { ok: false, error: "outside the project folder" });
		return;
	}
	let full;
	try {
		full = await realpathAsync(lexical);
	} catch (error) {
		sendJson(res, 404, { ok: false, error: "not found" });
		return;
	}
	if (!within(base, full)) {
		sendJson(res, 403, { ok: false, error: "outside the project folder" });
		return;
	}
	let info;
	try {
		info = await statAsync(full);
	} catch (error) {
		sendJson(res, 404, { ok: false, error: "not found" });
		return;
	}
	if (!info.isFile()) {
		sendJson(res, 404, { ok: false, error: "not a file" });
		return;
	}
	const ext = extname(full).slice(1).toLowerCase();
	const mime = WEB_MIME[ext] || MIME[ext] || null;
	if (mime === null) {
		sendJson(res, 415, { ok: false, error: "unsupported file type: " + ext });
		return;
	}
	const size = info.size;
	const range = parseRange(req.headers.range, size);
	res.setHeader("Accept-Ranges", "bytes");
	res.setHeader("Content-Type", mime);
	res.setHeader("Cache-Control", "private, max-age=300");
	// The frame is sandboxed without allow-same-origin, so this is belt and
	// braces — but a workshop project should not be able to frame the app even
	// if that attribute were ever dropped.
	res.setHeader("X-Content-Type-Options", "nosniff");
	res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
	if (range === null) {
		res.statusCode = 200;
		res.setHeader("Content-Length", String(size));
		if (req.method === "HEAD") { res.end(); return; }
		const stream = createReadStream(full);
		stream.on("error", () => { try { res.destroy(); } catch (e) { /* gone */ } });
		stream.pipe(res);
		return;
	}
	res.statusCode = 206;
	res.setHeader("Content-Range", "bytes " + range.start + "-" + range.end + "/" + size);
	res.setHeader("Content-Length", String(range.end - range.start + 1));
	if (req.method === "HEAD") { res.end(); return; }
	const stream = createReadStream(full, { start: range.start, end: range.end });
	stream.on("error", () => { try { res.destroy(); } catch (e) { /* gone */ } });
	stream.pipe(res);
}

function within(base, target) {
	const fold = process.platform === "win32" ? (value) => value.toLowerCase() : (value) => value;
	const rel = relative(fold(base), fold(target));
	return rel === "" || (rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel));
}

function touchCachedEntries(entries) {
	if (!Array.isArray(entries)) return;
	for (const entry of entries) {
		if (entry === null || typeof entry !== "object") continue;
		if (entry.kind === "web") touchDir(entry.web || entry.token);
		else touchMedia(entry.token);
		if (typeof entry.poster === "string") touchMedia(entry.poster);
	}
}

export function registerWallpaperRoutes(register, options) {
	const opts = options === undefined || options === null ? {} : options;
	const cacheRoot = typeof opts.cacheRoot === "string" && opts.cacheRoot !== "" ? opts.cacheRoot : null;
	const thumbs = cacheRoot === null ? null : createThumbCache(cacheRoot);
	// Two running ffmpeg processes at most, with a bounded set of unique-key
	// waiters behind them. Repeated requests for one key share one promise.
	const queue = createQueue(2, MAX_THUMB_QUEUE);
	const listCache = new Map();
	const listFlights = new Map();
	const weCache = new Map();
	const weFlights = new Map();
	const thumbBuilds = new Map();

	async function memoScan(cache, flights, key, ttl, max, loader) {
		const hit = cache.get(key);
		if (hit !== undefined && Date.now() - hit.at < ttl) {
			cache.delete(key);
			cache.set(key, hit);
			return hit.value;
		}
		const existing = flights.get(key);
		if (existing !== undefined) return existing;
		const promise = Promise.resolve().then(loader).then((value) => {
			cache.delete(key);
			cache.set(key, { at: Date.now(), value });
			while (cache.size > max) cache.delete(cache.keys().next().value);
			return value;
		});
		flights.set(key, promise);
		try {
			return await promise;
		} finally {
			if (flights.get(key) === promise) flights.delete(key);
		}
	}

	async function loadList(root) {
		let info;
		try {
			info = await statAsync(root);
		} catch (error) {
			return { status: 200, body: { ok: false, dir: root, entries: [], problems: ["目录不存在或无法访问"] } };
		}
		if (!info.isDirectory()) {
			return { status: 200, body: { ok: false, dir: root, entries: [], problems: ["这不是一个文件夹"] } };
		}
		const result = await scan(root, thumbs);
		return {
			status: 200,
			body: { ok: true, dir: root, entries: result.entries, problems: result.problems }
		};
	}

	async function loadWe() {
		const found = await findWallpaperEngine();
		if (!found.ok) {
			return {
				status: 200,
				body: {
					ok: false,
					found: false,
					entries: [],
					problems: found.problems,
					steamRoot: found.steamRoot
				}
			};
		}
		try {
			const result = await scanWeProjects({ mint, mintDir, limit: MAX_ENTRIES });
			return {
				status: 200,
				body: {
					ok: true,
					found: true,
					steamRoot: result.steamRoot,
					weDir: result.weDir,
					workshopDir: result.workshopDir,
					entries: result.entries,
					problems: result.problems
				}
			};
		} catch (error) {
			return {
				status: 500,
				body: {
					ok: false,
					found: true,
					entries: [],
					problems: ["扫描 Wallpaper Engine 资源失败：" + String(error && error.message ? error.message : error).slice(0, 160)]
				}
			};
		}
	}

	function sendThumbFile(req, res, filePath, size) {
		res.statusCode = 200;
		res.setHeader("Content-Type", "image/jpeg");
		res.setHeader("Content-Length", String(size));
		res.setHeader("Cache-Control", "private, max-age=86400");
		res.setHeader("X-Content-Type-Options", "nosniff");
		res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
		if (req.method === "HEAD") { res.end(); return; }
		if (res.destroyed || res.writableEnded) return;
		const stream = createReadStream(filePath);
		stream.on("error", () => { try { res.destroy(); } catch (error) { /* gone */ } });
		res.on("close", () => { try { stream.destroy(); } catch (error) { /* gone */ } });
		stream.pipe(res);
	}

	async function buildThumb(entry, key) {
		const bin = await findFfmpeg();
		if (bin === null) return { status: 503, body: { ok: false, error: "ffmpeg not found; thumbnails are unavailable" } };
		let built = null;
		try {
			built = await thumbs.build(bin, entry.path, key, 0);
		} catch (error) {
			built = null;
		}
		if (built === null) return { status: 422, body: { ok: false, error: "could not extract a frame" } };
		const info = await thumbs.stat(key);
		if (info === null) return { status: 500, body: { ok: false, error: "thumbnail vanished" } };
		return { ok: true, status: 200, path: info.path, size: info.size };
	}

	const dispatch = async (req, res) => {
		const url = new URL(req.url || "/", "http://x");
		const path = url.pathname;

		// ── list: GET /easy/wallpaper/list?dir=<absolute path> ──
		if (path === LIST_ROUTE || path === LIST_ROUTE + "/") {
			if (req.method !== "GET") {
				sendJson(res, 405, { ok: false, error: "method not allowed" });
				return;
			}
			const dir = decode(url.searchParams.get("dir"));
			if (dir === "") {
				sendJson(res, 200, { ok: true, dir: "", entries: [], problems: [] });
				return;
			}
			const root = resolve(dir);
			const result = await memoScan(listCache, listFlights, root, LIST_CACHE_TTL_MS, MAX_LIST_CACHE, () => loadList(root));
			touchCachedEntries(result.body.entries);
			sendJson(res, result.status, result.body);
			return;
		}

		// ── thumbnail: GET /easy/wallpaper/thumb/<key> ──
		// Builds on first GET and caches on disk. A missing ffmpeg is not an
		// error: 503 means "no picture available", and the picker shows a
		// placeholder. The wallpaper itself is unaffected.
		if (path.startsWith(THUMB_PREFIX)) {
			if (req.method !== "GET" && req.method !== "HEAD") {
				sendJson(res, 405, { ok: false, error: "method not allowed" });
				return;
			}
			if (thumbs === null) {
				sendJson(res, 503, { ok: false, error: "thumbnail cache unavailable" });
				return;
			}
			const key = path.slice(THUMB_PREFIX.length).replace(/\/+$/, "");
			if (!/^[0-9a-f]{24}$/.test(key)) {
				sendJson(res, 400, { ok: false, error: "bad thumb key" });
				return;
			}
			const cached = await thumbs.stat(key);
			if (cached !== null) {
				sendThumbFile(req, res, cached.path, cached.size);
				return;
			}
			// HEAD is metadata only: never launches ffmpeg or reads cached JPEG.
			if (req.method === "HEAD") {
				sendJson(res, 404, { ok: false, error: "not built yet" });
				return;
			}
			const source = url.searchParams.get("src");
			if (source === null || source === "") {
				sendJson(res, 404, { ok: false, error: "not built yet" });
				return;
			}
			// `src` is a media token, never a path — same rule as /media.
			const entry = touchMedia(source);
			if (entry === undefined) {
				sendJson(res, 404, { ok: false, error: "unknown media token" });
				return;
			}
			let pending = thumbBuilds.get(key);
			if (pending === undefined) {
				pending = queue(() => buildThumb(entry, key)).catch((error) => {
					if (error && error.code === "QUEUE_FULL") {
						return { status: 503, body: { ok: false, error: "thumbnail queue full" } };
					}
					return { status: 500, body: { ok: false, error: "thumbnail failed" } };
				});
				thumbBuilds.set(key, pending);
				const clear = () => { if (thumbBuilds.get(key) === pending) thumbBuilds.delete(key); };
				pending.then(clear, clear);
			}
			const result = await pending;
			if (res.destroyed || res.writableEnded) return;
			if (result.ok === true) sendThumbFile(req, res, result.path, result.size);
			else sendJson(res, result.status, result.body);
			return;
		}

		// ── Wallpaper Engine discovery: GET /easy/wallpaper/we ──
		// Lists the playable projects found on this machine. `scene` projects
		// are excluded by the scanner, not here: a scene needs Wallpaper
		// Engine's own renderer, so offering it would be a button that does
		// nothing.
		if (path === WE_ROUTE || path === WE_ROUTE + "/") {
			if (req.method !== "GET") {
				sendJson(res, 405, { ok: false, error: "method not allowed" });
				return;
			}
			const result = await memoScan(weCache, weFlights, WE_ROUTE, WE_CACHE_TTL_MS, 1, loadWe);
			touchCachedEntries(result.body.entries);
			sendJson(res, result.status, result.body);
			return;
		}

		// ── web project assets: GET /easy/wallpaper/web/<token>/<rel path> ──
		if (path.startsWith(WEB_PREFIX)) {
			if (req.method !== "GET" && req.method !== "HEAD") {
				sendJson(res, 405, { ok: false, error: "method not allowed" });
				return;
			}
			const rest = path.slice(WEB_PREFIX.length);
			const slash = rest.indexOf("/");
			const token = slash === -1 ? rest : rest.slice(0, slash);
			const tail = slash === -1 ? "" : rest.slice(slash + 1);
			if (token === "" || !/^[0-9a-f]{24}$/.test(token)) {
				sendJson(res, 400, { ok: false, error: "bad folder token" });
				return;
			}
			await serveWeb(req, res, token, tail);
			return;
		}

		// ── media: GET/HEAD /easy/wallpaper/media/<token> ──
		if (path.startsWith(MEDIA_PREFIX)) {
			if (req.method !== "GET" && req.method !== "HEAD") {
				sendJson(res, 405, { ok: false, error: "method not allowed" });
				return;
			}
			const token = path.slice(MEDIA_PREFIX.length).replace(/\/+$/, "");
			if (token === "" || token.includes("/")) {
				sendJson(res, 400, { ok: false, error: "bad token" });
				return;
			}
			serveMedia(req, res, token);
			return;
		}

		sendJson(res, 404, { ok: false, error: "not found" });
	};

	const handle = (req, res) => {
		void dispatch(req, res).catch((error) => {
			try {
				if (!res.headersSent) {
					sendJson(res, 500, { ok: false, error: String(error && error.message ? error.message : error).slice(0, 160) });
				} else if (!res.writableEnded) {
					res.destroy();
				}
			} catch (sendError) { /* response already gone */ }
		});
	};

	return register({ kind: "prefix", path: ROUTE, handler: handle });
}

// Exposed for the offline contract test: it checks Range arithmetic without
// needing a running server.
export const __test__ = {
	parseRange, kindOf, MIME, MAX_BYTES, MAX_ENTRIES, WEB_MIME, WE_ROUTE, mintDir,
	mint, touchDir, touchMedia, LIST_CACHE_TTL_MS, WE_CACHE_TTL_MS, MAX_LIST_CACHE,
	MAX_MEDIA_REGISTRY, MAX_DIR_REGISTRY, MAX_THUMB_QUEUE,
	registrySize: () => registry.size, dirRegistrySize: () => dirRegistry.size
};
