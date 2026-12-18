// dsh-easy-style — video first-frame cache.
//
// A `<video>` inside the picker would give a thumbnail for free, but each one
// costs a decoder and a network round trip, so a folder of 200 clips would
// freeze the settings page. The host extracts one JPEG per video instead and
// caches it on disk; the picker then loads plain images.
//
// ffmpeg is resolved in this order, and the *reason* for the order matters:
//
//   1. `DSH_EASY_FFMPEG` — an explicit override for a machine with a custom
//      build. Checked first because it is a deliberate statement of intent.
//   2. `ffmpeg` on PATH — the normal case on a developer machine.
//   3. Common install locations — a winget/choco/ffmpeg.org install often lands
//      outside PATH for the DSH process, which inherits the launcher's env.
//
// A missing ffmpeg is **not** an error: the listing falls back to a "no
// thumbnail" entry and the picker shows a placeholder. Wallpapers still work;
// only the picture is missing. That is the right trade — the alternative is a
// hard dependency on an external program for a cosmetic feature.

import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir as mkdirAsync, readFile as readFileAsync, readdir as readdirAsync, stat as statAsync, unlink as unlinkAsync } from "node:fs/promises";
import { join } from "node:path";

const THUMB_WIDTH = 320;
const THUMB_TIMEOUT_MS = 20000;
// Two at a time: ffmpeg is CPU-bound and a folder listing should not pin every
// core while the settings page waits for its list.
const CONCURRENCY = 2;
const MAX_CACHE_BYTES = 256 * 1024 * 1024;
const MAX_QUEUE_WAITING = 64;
const PRUNE_MIN_INTERVAL_MS = 60 * 1000;

let ffmpegPath = null;
let ffmpegChecked = false;

function candidates() {
	const list = [];
	const env = process.env.DSH_EASY_FFMPEG;
	if (typeof env === "string" && env !== "") list.push(env);
	list.push("ffmpeg");
	if (process.platform === "win32") {
		const roots = [
			process.env.LOCALAPPDATA,
			process.env.ProgramFiles,
			process.env["ProgramFiles(x86)"]
		].filter((v) => typeof v === "string" && v !== "");
		for (const root of roots) {
			list.push(join(root, "Programs", "ffmpeg", "bin", "ffmpeg.exe"));
			list.push(join(root, "ffmpeg", "bin", "ffmpeg.exe"));
		}
		list.push("C:\\ffmpeg\\bin\\ffmpeg.exe");
	} else {
		list.push("/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg");
	}
	return list;
}

// `-version` is the cheapest proof that the binary actually runs (a stale PATH
// entry or a half-installed ffmpeg would otherwise fail later, per file).
function probe(bin) {
	return new Promise((resolve) => {
		let settled = false;
		const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
		let child;
		try {
			child = spawn(bin, ["-version"], { stdio: ["ignore", "ignore", "ignore"], windowsHide: true });
		} catch (error) {
			done(false);
			return;
		}
		const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* gone */ } done(false); }, 4000);
		child.on("error", () => { clearTimeout(timer); done(false); });
		child.on("exit", (code) => { clearTimeout(timer); done(code === 0); });
		child.unref();
	});
}

export async function findFfmpeg() {
	if (ffmpegChecked) return ffmpegPath;
	ffmpegChecked = true;
	for (const bin of candidates()) {
		if (bin !== "ffmpeg" && !existsSync(bin)) continue;
		// eslint-disable-next-line no-await-in-loop
		if (await probe(bin)) { ffmpegPath = bin; return ffmpegPath; }
	}
	ffmpegPath = null;
	return null;
}

function cacheKey(path, size, mtimeMs) {
	// Content identity, not path identity: replacing a file in place must not
	// serve the old thumbnail forever.
	return createHash("sha1").update(path + "|" + size + "|" + mtimeMs).digest("hex").slice(0, 24);
}

export function createThumbCache(cacheRoot) {
	const dir = join(cacheRoot, "thumbs");
	let dirTask = null;
	let lastPruneAt = 0;
	let pruneFlight = null;
	let pruneTimer = null;

	function ensureDir() {
		if (dirTask === null) {
			dirTask = mkdirAsync(dir, { recursive: true }).catch(() => { dirTask = null; });
		}
		return dirTask;
	}

	function targetFor(key) {
		return join(dir, key + ".jpg");
	}

	async function fileInfo(key) {
		const path = targetFor(key);
		try {
			const info = await statAsync(path);
			return info.isFile() && info.size > 0 ? { path, size: info.size, mtimeMs: info.mtimeMs } : null;
		} catch (error) {
			return null;
		}
	}

	async function runPrune() {
		if (pruneFlight !== null) return pruneFlight;
		lastPruneAt = Date.now();
		pruneFlight = (async () => {
			let names;
			try {
				names = await readdirAsync(dir);
			} catch (error) {
				return;
			}
			const entries = [];
			for (const name of names) {
				if (!name.endsWith(".jpg")) continue;
				try {
					// eslint-disable-next-line no-await-in-loop
					const info = await statAsync(join(dir, name));
					if (info.isFile()) entries.push({ name, size: info.size, at: info.mtimeMs });
				} catch (error) { /* vanished */ }
			}
			let total = 0;
			for (const entry of entries) total += entry.size;
			if (total <= MAX_CACHE_BYTES) return;
			entries.sort((a, b) => a.at - b.at);
			for (const entry of entries) {
				if (total <= MAX_CACHE_BYTES) break;
				try {
					// eslint-disable-next-line no-await-in-loop
					await unlinkAsync(join(dir, entry.name));
					total -= entry.size;
				} catch (error) { /* locked */ }
			}
		})().finally(() => { pruneFlight = null; });
		return pruneFlight;
	}

	// Successful builds only schedule pruning. The first one runs soon, later
	// requests inside the interval coalesce into one trailing run instead of
	// rescanning every cached file once per thumbnail.
	function schedulePrune() {
		if (pruneFlight !== null) return;
		const elapsed = Date.now() - lastPruneAt;
		if (lastPruneAt === 0 || elapsed >= PRUNE_MIN_INTERVAL_MS) {
			void runPrune();
			return;
		}
		if (pruneTimer !== null) return;
		pruneTimer = setTimeout(() => {
			pruneTimer = null;
			void runPrune();
		}, Math.max(1, PRUNE_MIN_INTERVAL_MS - elapsed));
		if (typeof pruneTimer.unref === "function") pruneTimer.unref();
	}

	const cache = {
		dir,
		keyOf: cacheKey,
		// Metadata only: used by GET/HEAD cache hits and by post-build checks.
		stat: fileInfo,
		// Compatibility helpers; the HTTP route streams from stat().path instead
		// of reading a whole JPEG into the event loop.
		async lookup(key) {
			const info = await fileInfo(key);
			return info === null ? null : info.path;
		},
		async read(key) {
			const info = await fileInfo(key);
			if (info === null) return null;
			try { return await readFileAsync(info.path); } catch (error) { return null; }
		},
		// Extracts one frame. Resolves to the path, or null on any failure —
		// callers treat null as "no picture", never as an error.
		async build(bin, source, key, durationSec) {
			const target = targetFor(key);
			// Seek a little past the start: frame 0 is often a black fade-in.
			const seek = durationSec > 2 ? Math.min(2, durationSec * 0.1) : 0;
			await ensureDir();
			const ok = await run(bin, [
				"-y", "-hide_banner", "-loglevel", "error",
				"-ss", String(seek.toFixed(2)),
				"-i", source,
				"-frames:v", "1",
				"-vf", "scale=" + THUMB_WIDTH + ":-2",
				"-q:v", "4",
				target
			]);
			if (!ok) return null;
			try {
				const info = await statAsync(target);
				if (!info.isFile() || info.size === 0) return null;
			} catch (error) {
				return null;
			}
			schedulePrune();
			return target;
		}
	};
	return cache;
}

// Runs one ffmpeg invocation. Resolves to a boolean; never throws.
function run(bin, args) {
	return new Promise((resolve) => {
		let settled = false;
		const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
		let child;
		try {
			child = spawn(bin, args, { stdio: ["ignore", "ignore", "ignore"], windowsHide: true });
		} catch (error) {
			done(false);
			return;
		}
		const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* gone */ } done(false); }, THUMB_TIMEOUT_MS);
		child.on("error", () => { clearTimeout(timer); done(false); });
		child.on("exit", (code) => { clearTimeout(timer); done(code === 0); });
		child.unref();
	});
}

// Bounded work queue: at most `limit` running jobs and `maxWaiting` pending
// jobs. Extra misses fail immediately with code QUEUE_FULL so a burst cannot
// grow an unbounded promise queue.
export function createQueue(limit, maxWaiting = MAX_QUEUE_WAITING) {
	const activeLimit = Math.max(1, Math.floor(Number(limit) || 1));
	const waitingLimit = Math.max(0, Math.floor(Number(maxWaiting) || 0));
	let active = 0;
	const waiting = [];
	const next = () => {
		while (active < activeLimit && waiting.length > 0) {
			active += 1;
			const job = waiting.shift();
			Promise.resolve()
				.then(job.fn)
				.then(job.resolve, job.reject)
				.finally(() => {
					active -= 1;
					next();
				});
		}
	};
	return (fn) => new Promise((resolve, reject) => {
		if (active >= activeLimit && waiting.length >= waitingLimit) {
			const error = new Error("thumbnail queue full");
			error.code = "QUEUE_FULL";
			reject(error);
			return;
		}
		waiting.push({ fn, resolve, reject });
		next();
	});
}

export const __test__ = { cacheKey, candidates, CONCURRENCY, MAX_CACHE_BYTES, MAX_QUEUE_WAITING, PRUNE_MIN_INTERVAL_MS };
