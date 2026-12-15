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
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const THUMB_WIDTH = 320;
const THUMB_TIMEOUT_MS = 20000;
// Two at a time: ffmpeg is CPU-bound and a folder listing should not pin every
// core while the settings page waits.
const CONCURRENCY = 2;
const MAX_CACHE_BYTES = 256 * 1024 * 1024;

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

	function ensureDir() {
		try { mkdirSync(dir, { recursive: true }); } catch (error) { /* exists, or read-only */ }
	}

	function pathFor(key) {
		ensureDir();
		return join(dir, key + ".jpg");
	}

	// Prunes the oldest files once the cache outgrows its budget. Cheap and
	// approximate on purpose: a thumbnail cache has no correctness requirement,
	// only a "do not fill the disk" one.
	function prune() {
		let entries;
		try {
			entries = [];
			for (const name of readdirSync(dir)) {
				try {
					const stat = statSync(join(dir, name));
					entries.push({ name, size: stat.size, at: stat.mtimeMs });
				} catch (error) { /* vanished */ }
			}
		} catch (error) {
			return;
		}
		let total = 0;
		for (const e of entries) total += e.size;
		if (total <= MAX_CACHE_BYTES) return;
		entries.sort((a, b) => a.at - b.at);
		for (const e of entries) {
			if (total <= MAX_CACHE_BYTES) break;
			try {
				unlinkSync(join(dir, e.name));
				total -= e.size;
			} catch (error) { /* locked */ }
		}
	}

	return {
		dir,
		keyOf: cacheKey,
		// Returns the JPEG path, or null when this video has no thumbnail yet.
		lookup(key) {
			const p = join(dir, key + ".jpg");
			try {
				const stat = statSync(p);
				return stat.size > 0 ? p : null;
			} catch (error) {
				return null;
			}
		},
		// Extracts one frame. Resolves to the path, or null on any failure —
		// callers treat null as "no picture", never as an error.
		async build(bin, source, key, durationSec) {
			const target = pathFor(key);
			// Seek a little past the start: frame 0 is often a black fade-in.
			const seek = durationSec > 2 ? Math.min(2, durationSec * 0.1) : 0;
			ensureDir();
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
				const stat = statSync(target);
				if (stat.size === 0) return null;
			} catch (error) {
				return null;
			}
			prune();
			return target;
		},
		read(key) {
			const p = this.lookup(key);
			if (p === null) return null;
			try { return readFileSync(p); } catch (error) { return null; }
		}
	};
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

// A tiny queue so a folder scan does not spawn 200 ffmpeg processes at once.
export function createQueue(limit) {
	let active = 0;
	const waiting = [];
	const next = () => {
		if (active >= limit || waiting.length === 0) return;
		active += 1;
		const job = waiting.shift();
		Promise.resolve()
			.then(job.fn)
			.then(job.resolve, job.reject)
			.finally(() => { active -= 1; next(); });
	};
	return (fn) => new Promise((resolve, reject) => {
		waiting.push({ fn, resolve, reject });
		next();
	});
}

export const __test__ = { cacheKey, candidates, CONCURRENCY, MAX_CACHE_BYTES };
