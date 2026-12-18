// In-memory regression probe for the P0 wallpaper drawing scheduler.
// Self-contained: reads only lib/client.wallpaper.js and uses VM stubs. It writes
// no files, starts no external processes and makes no network requests.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../lib/client.wallpaper.js", import.meta.url), "utf8");
const fails = [];
let checks = 0;
let scenario = "";

function check(condition, message) {
	checks += 1;
	if (!condition) fails.push(scenario + ": " + message);
}

function createEnvironment({ withVideoFrames = true } = {}) {
	const fake = {
		time: 10000,
		now() { return this.time; }
	};
	const clock = { now: () => fake.now() };
	const stats = { uploads: 0, draws: 0 };
	const rafQueue = new Map();
	const timers = new Map();
	const videoFrames = new Map();
	let nextRaf = 0;
	let nextTimer = 0;
	let nextVideoFrame = 0;

	const gl = new Proxy({
		VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
		ARRAY_BUFFER: 5, STATIC_DRAW: 6, TEXTURE_2D: 7, TEXTURE_MIN_FILTER: 8,
		TEXTURE_MAG_FILTER: 9, TEXTURE_WRAP_S: 10, TEXTURE_WRAP_T: 11, LINEAR: 12,
		CLAMP_TO_EDGE: 13, UNPACK_FLIP_Y_WEBGL: 14, RGBA: 15, UNSIGNED_BYTE: 16,
		FRAMEBUFFER: 17, COLOR_BUFFER_BIT: 18, TRIANGLE_STRIP: 19, FLOAT: 20,
		TEXTURE0: 21, READ_FRAMEBUFFER: 22, DRAW_FRAMEBUFFER: 23, NEAREST: 24, MAX_SAMPLES: 25,
		createShader: () => ({}), getShaderParameter: () => true,
		createProgram: () => ({}), getProgramParameter: () => true,
		createBuffer: () => ({}), createTexture: () => ({}),
		texImage2D() { stats.uploads += 1; }, getAttribLocation: () => 0,
		getUniformLocation: () => ({}), getParameter: () => 4,
		getExtension: () => ({ loseContext() {} }),
		drawArrays() { stats.draws += 1; }, checkFramebufferStatus: () => 1
	}, {
		get(target, key) { return key in target ? target[key] : () => {}; }
	});

	class El {
		constructor(tag) {
			this.tagName = tag === "#document" ? "#DOCUMENT" : tag.toUpperCase();
			this.children = [];
			this.parentNode = null;
			this._attrs = {};
			this._listeners = {};
			this.style = {
				_m: {},
				setProperty(key, value) { this._m[key] = String(value); },
				getPropertyValue(key) { return this._m[key] || ""; }
			};
			this.paused = true;
			this.ended = false;
			this.seeking = false;
			this.error = null;
			this.muted = false;
			this.volume = 1;
			this.playbackRate = 1;
			this.loop = false;
			this.autoplay = false;
			this.complete = false;
			this.clientWidth = 1280;
			this.clientHeight = 720;
			this.videoWidth = 1920;
			this.videoHeight = 1080;
			this.naturalWidth = 1280;
			this.naturalHeight = 720;
			this.readyState = 4;
			this.width = 300;
			this.height = 150;
			this._plays = 0;
			this._pauses = 0;
		}
		get isConnected() { return this.parentNode !== null; }
		setAttribute(key, value) { this._attrs[key] = String(value); }
		getAttribute(key) { return this._attrs[key] === undefined ? null : this._attrs[key]; }
		removeAttribute(key) { delete this._attrs[key]; }
		hasAttribute(key) { return key in this._attrs; }
		appendChild(node) { node.parentNode = this; this.children.push(node); return node; }
		insertBefore(node, ref) {
			node.parentNode = this;
			const at = ref === null || ref === undefined ? this.children.length : this.children.indexOf(ref);
			this.children.splice(at < 0 ? this.children.length : at, 0, node);
			return node;
		}
		removeChild(node) {
			const at = this.children.indexOf(node);
			if (at >= 0) this.children.splice(at, 1);
			node.parentNode = null;
			return node;
		}
		remove() { if (this.parentNode !== null) this.parentNode.removeChild(this); }
		addEventListener(type, fn) { (this._listeners[type] || (this._listeners[type] = [])).push(fn); }
		removeEventListener(type, fn) {
			const list = this._listeners[type] || [];
			const at = list.indexOf(fn);
			if (at >= 0) list.splice(at, 1);
		}
		fire(type) { for (const fn of (this._listeners[type] || []).slice()) fn({ type }); }
		play() { this._plays += 1; this.paused = false; return Promise.resolve(); }
		pause() { this._pauses += 1; this.paused = true; }
		load() {}
		animate() { return { cancel() {} }; }
		getContext(kind) { return kind === "webgl2" ? gl : null; }
		requestVideoFrameCallback(fn) {
			const id = ++nextVideoFrame;
			videoFrames.set(id, { fn, node: this });
			return id;
		}
		cancelVideoFrameCallback(id) { videoFrames.delete(id); }
		getBoundingClientRect() { return { width: 1280, height: 720 }; }
	}

	const doc = new El("#document");
	doc.head = new El("head");
	doc.body = new El("body");
	doc.documentElement = new El("html");
	doc.hidden = false;
	doc.createElement = (tag) => {
		const node = new El(tag);
		if (!withVideoFrames && node.tagName === "VIDEO") {
			node.requestVideoFrameCallback = undefined;
			node.cancelVideoFrameCallback = undefined;
		}
		return node;
	};
	doc.getElementById = (id) => {
		const find = (node) => {
			if (node.id === id) return node;
			for (const child of node.children) {
				const hit = find(child);
				if (hit !== null) return hit;
			}
			return null;
		};
		return find(doc.body) || find(doc.head);
	};

	const win = {
		_l: {},
		getComputedStyle: () => ({ opacity: "1", display: "block", visibility: "visible", zIndex: "0" }),
		matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
		addEventListener(type, fn) { (win._l[type] || (win._l[type] = [])).push(fn); },
		removeEventListener(type, fn) {
			const list = win._l[type] || [];
			const at = list.indexOf(fn);
			if (at >= 0) list.splice(at, 1);
		},
		requestAnimationFrame(fn) {
			const id = ++nextRaf;
			rafQueue.set(id, fn);
			return id;
		},
		cancelAnimationFrame(id) { rafQueue.delete(id); },
		setTimeout(fn, ms) {
			const id = ++nextTimer;
			timers.set(id, { fn, ms, due: clock.now() + ms });
			return id;
		},
		clearTimeout(id) { timers.delete(id); },
		ResizeObserver: null
	};

	let spec = null;
	const sandbox = {
		window: { __ModuleLoader__: { load(value) { spec = value; } } },
		console, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout,
		Math, Date, JSON, Array, Object, String, Number, Boolean, Error, isFinite, performance: { now: () => clock.now() }
	};
	vm.createContext(sandbox);
	new vm.Script(source, { filename: "client.wallpaper.js" }).runInContext(sandbox);
	if (spec === null || typeof spec.factory !== "function") throw new Error("wallpaper chunk did not register its factory");
	const runtimeExports = spec.factory(() => ({}));
	if (runtimeExports === null || typeof runtimeExports.createWallpaper !== "function") {
		throw new Error("wallpaper chunk did not export createWallpaper");
	}

	return {
		doc, win, stats, rafQueue, videoFrames, timers, clock,
		createWallpaper(extra = {}) {
			return runtimeExports.createWallpaper({ doc, win, endpoint: "/easy/wallpaper", ...extra });
		},
		advance(ms) { fake.time += ms; },
		runDueTimers() {
			let fired = 0;
			for (const [id, timer] of [...timers.entries()]) {
				if (timer.due > fake.time) continue;
				timers.delete(id);
				fired += 1;
				timer.fn();
			}
			return fired;
		},
		fireNextVideoFrame() {
			const first = videoFrames.entries().next();
			if (first.done) throw new Error("no pending requestVideoFrameCallback");
			const [id, record] = first.value;
			videoFrames.delete(id);
			record.fn();
		},
		fireNextRaf() {
			const first = rafQueue.entries().next();
			if (first.done) throw new Error("no pending requestAnimationFrame");
			const [id, fn] = first.value;
			rafQueue.delete(id);
			fn();
		}
	};
}

const IMAGE = { token: "tok-i", kind: "image", name: "still.png", size: 50, ext: "png" };
const VIDEO = { token: "tok-v", kind: "video", name: "loop.mp4", size: 100, ext: "mp4" };
const BASE = {
	enabled: true, entries: [IMAGE, VIDEO], current: "tok-i",
	fit: "cover", posX: 50, posY: 50, opacity: 100, blur: 0, dim: 0,
	rotate: false, fx: "cut", fps: 30, quality: 80, aa: "none", pauseBlur: true
};

function runScenario(name, fn) {
	scenario = name;
	const beforeChecks = checks;
	const beforeFails = fails.length;
	try {
		fn();
	} catch (error) {
		fails.push(name + ": unexpected exception: " + String(error && error.stack ? error.stack : error));
	}
	const ok = fails.length === beforeFails;
	console.log((ok ? "PASS " : "FAIL ") + name + " (" + (checks - beforeChecks) + " checks)");
}

runScenario("IMG canvas: one-shot paint, redraw on config/resize, no loop", () => {
	const env = createEnvironment();
	const rt = env.createWallpaper({ onMediaError() {} });
	try {
		rt.configure({ ...BASE, current: IMAGE.token, fps: 30, quality: 80 });
		const layer = env.doc.getElementById("easy-wallpaper");
		const img = layer === null ? undefined : layer.children.find((node) => node.tagName === "IMG");
		check(img !== undefined, "image element was not mounted");
		if (img === undefined) return;
		check(env.stats.uploads === 0, "unloaded image uploaded " + env.stats.uploads + " time(s)");
		check(env.rafQueue.size === 0, "image configure armed rAF");
		check(env.videoFrames.size === 0, "image configure armed a video-frame callback");
		check(env.timers.size === 1 && [...env.timers.values()][0].ms === 4000,
			"expected exactly one 4s heartbeat, got " + JSON.stringify([...env.timers.values()].map((t) => t.ms)));

		img.complete = true;
		img.fire("load");
		check(env.stats.uploads === 1, "image load should upload exactly once, got " + env.stats.uploads);
		check(env.rafQueue.size === 0, "image load armed rAF");

		env.advance(100);
		rt.configure({ ...BASE, current: IMAGE.token, fps: 30, quality: 80, blur: 2 });
		check(env.stats.uploads === 2, "config change should add one upload, total " + env.stats.uploads);
		check(env.rafQueue.size === 0, "config change armed rAF for a still image");

		const idleBefore = env.stats.uploads;
		env.advance(5000);
		const beats = env.runDueTimers();
		check(beats === 1, "expected one low-frequency heartbeat during idle, got " + beats);
		check(env.stats.uploads === idleBefore, "idle heartbeat re-uploaded an unchanged image");
		check(env.rafQueue.size === 0, "idle image still has a recurring rAF");

		env.fireWin = (type) => { for (const fn of (env.win._l[type] || []).slice()) fn({ type }); };
		env.fireWin("resize");
		check(env.stats.uploads === idleBefore + 1, "resize should repaint the held image once, got delta "
			+ (env.stats.uploads - idleBefore));
		check(env.rafQueue.size === 0, "resize started a recurring rAF for an image");

		rt.destroy();
		check(env.rafQueue.size === 0 && env.videoFrames.size === 0, "destroy left frame callbacks behind");
		check(env.timers.size === 0, "destroy left the heartbeat armed");
	} finally {
		rt.destroy();
	}
});

runScenario("VIDEO rVFC: preferred, fps-throttled, manual/hidden cancel and repaint", () => {
	const env = createEnvironment();
	const rt = env.createWallpaper({ onMediaError() {} });
	try {
		rt.configure({ ...BASE, current: VIDEO.token, fps: 10, quality: 80 });
		const layer = env.doc.getElementById("easy-wallpaper");
		const video = layer === null ? undefined : layer.children.find((node) => node.tagName === "VIDEO");
		check(video !== undefined, "video element was not mounted");
		if (video === undefined) return;
		check(video.paused === false, "stub video was not started");
		check(env.stats.uploads === 1, "initial playing frame should draw once, got " + env.stats.uploads);
		check(env.videoFrames.size === 1, "rVFC was not preferred/registered");
		check(env.rafQueue.size === 0, "rAF was used even though rVFC exists");
		check(env.timers.size === 1 && [...env.timers.values()][0].ms === 4000,
			"sleep probe is not a single low-frequency heartbeat");
		check(env.stats.draws === env.stats.uploads, "draw count diverged from upload count");

		rt.setPaused(true);
		check(video.paused === true && rt.pauseState().manual === true, "manual pause did not hold playback");
		check(env.videoFrames.size === 0 && env.rafQueue.size === 0, "manual pause did not cancel frame callbacks");
		const pausedUploads = env.stats.uploads;
		env.advance(1000);
		env.runDueTimers();
		check(env.stats.uploads === pausedUploads, "paused video uploaded while held");
		check(env.videoFrames.size === 0 && env.rafQueue.size === 0, "paused video re-armed a loop");

		rt.setPaused(false);
		check(video.paused === false && rt.pauseState().manual === false, "manual resume did not restart playback");
		check(env.videoFrames.size === 1 && env.rafQueue.size === 0, "manual resume did not re-arm rVFC only");
		check(env.stats.uploads === pausedUploads + 1, "manual resume did not repaint the held frame once");

		env.advance(5);
		env.fireNextVideoFrame();
		check(env.stats.uploads === pausedUploads + 1, "5ms callback ignored the 10fps upload cap");
		check(env.videoFrames.size === 1, "throttled rVFC callback did not schedule the next presented frame");
		env.advance(105);
		env.fireNextVideoFrame();
		check(env.stats.uploads === pausedUploads + 2, "callback after >=100ms did not upload");
		check(env.videoFrames.size === 1 && env.rafQueue.size === 0, "active callback lost its rVFC chain or leaked rAF");

		const beforeHide = env.stats.uploads;
		env.doc.hidden = true;
		env.doc.fire("visibilitychange");
		check(video.paused === true, "hidden document did not pause video");
		check(env.videoFrames.size === 0 && env.rafQueue.size === 0, "hidden document did not cancel callbacks");
		env.advance(500);
		env.runDueTimers();
		check(env.stats.uploads === beforeHide, "hidden video uploaded while invisible");

		env.doc.hidden = false;
		env.doc.fire("visibilitychange");
		check(video.paused === false, "visible document did not resume playback");
		check(env.videoFrames.size === 1 && env.rafQueue.size === 0, "visible resume did not restore exactly one rVFC");
		check(env.stats.uploads === beforeHide + 1, "visible resume did not repaint once, got delta "
			+ (env.stats.uploads - beforeHide));

		rt.destroy();
		check(env.videoFrames.size === 0 && env.rafQueue.size === 0 && env.timers.size === 0,
			"destroy left callbacks or heartbeat behind");
	} finally {
		rt.destroy();
	}
});

runScenario("VIDEO fallback: rAF carries frames when rVFC is unavailable", () => {
	const env = createEnvironment({ withVideoFrames: false });
	const rt = env.createWallpaper({ onMediaError() {} });
	try {
		rt.configure({ ...BASE, entries: [VIDEO], current: VIDEO.token, fps: 10, quality: 80 });
		const layer = env.doc.getElementById("easy-wallpaper");
		const video = layer === null ? undefined : layer.children.find((node) => node.tagName === "VIDEO");
		check(video !== undefined && video.paused === false, "fallback video was not mounted/started");
		if (video === undefined) return;
		check(env.videoFrames.size === 0, "fallback environment unexpectedly registered rVFC");
		check(env.rafQueue.size === 1 && env.stats.uploads === 1, "fallback did not arm one rAF after initial paint");

		env.advance(105);
		env.fireNextRaf();
		check(env.stats.uploads === 2, "105ms rAF callback did not upload");
		check(env.rafQueue.size === 1, "rAF fallback did not re-arm while playing");
		env.advance(5);
		env.fireNextRaf();
		check(env.stats.uploads === 2, "5ms rAF callback ignored the fps cap");
		check(env.rafQueue.size === 1, "throttled rAF callback did not re-arm");

		rt.setPaused(true);
		check(video.paused === true && env.rafQueue.size === 0, "manual pause did not cancel fallback rAF");
		const heldUploads = env.stats.uploads;
		env.advance(1000);
		env.runDueTimers();
		check(env.stats.uploads === heldUploads && env.rafQueue.size === 0, "paused fallback kept uploading or ticking");

		rt.destroy();
		check(env.rafQueue.size === 0 && env.timers.size === 0, "fallback destroy left rAF or heartbeat behind");
	} finally {
		rt.destroy();
	}
});

runScenario("Sleep: low-frequency heartbeat takes and releases the sleep hold", () => {
	const env = createEnvironment();
	const rt = env.createWallpaper({ onMediaError() {} });
	try {
		rt.configure({ ...BASE, entries: [VIDEO], current: VIDEO.token, fps: 10, quality: 80 });
		const video = env.doc.getElementById("easy-wallpaper").children.find((node) => node.tagName === "VIDEO");
		const timerBefore = env.timers.size === 1 ? [...env.timers.values()][0] : null;
		check(timerBefore !== null && timerBefore.ms === 4000, "heartbeat period is not 4000ms");
		check(env.rafQueue.size === 0, "sleep detection is still using rAF while rVFC is available");
		check(env.videoFrames.size === 1 && video.paused === false, "video not active before sleep simulation");
		if (timerBefore === null) return;

		// No callback or timer fires during the gap: this is the display/system stall.
		env.advance(9000);
		env.fireNextVideoFrame();
		check(video.paused === true && rt.pauseState().by.sleep === true, "stalled frame callback did not take the sleep hold");
		check(env.videoFrames.size === 0 && env.rafQueue.size === 0, "sleep hold left frame callbacks armed");
		check(env.timers.size === 1, "heartbeat disappeared when the sleep hold was taken");
		const heldUploads = env.stats.uploads;

		// Even if the first wake-up heartbeat itself arrives very late, the next
		// beat must release the hold rather than waiting for a "normal" gap.
		env.advance(30000);
		const fired = env.runDueTimers();
		check(fired === 1, "expected the existing heartbeat to fire once on wake, got " + fired);
		check(rt.pauseState().by.sleep === false, "pausedBy.sleep stuck after heartbeat wake-up");
		check(video.paused === false, "heartbeat did not resume the video");
		check(env.videoFrames.size === 1 && env.rafQueue.size === 0, "heartbeat recovery did not re-arm rVFC only");
		check(env.stats.uploads === heldUploads + 1, "heartbeat recovery did not repaint once");
		check(env.timers.size === 1, "heartbeat did not re-arm after recovery");
		const rearmed = env.timers.size === 1 ? [...env.timers.values()][0] : null;
		check(rearmed !== null && rearmed.ms === 4000 && rearmed.due === env.clock.now() + 4000,
			"heartbeat was not re-armed at the low-frequency cadence");

		rt.destroy();
		check(env.videoFrames.size === 0 && env.rafQueue.size === 0 && env.timers.size === 0,
			"destroy after sleep recovery left callbacks behind");
	} finally {
		rt.destroy();
	}
});

if (fails.length > 0) {
	console.log("\nWALLPAPER P0 PROBE FAILED (" + fails.length + " failure(s), " + checks + " checks):");
	for (const failure of fails) console.log("  - " + failure);
	process.exitCode = 1;
} else {
	console.log("\nWALLPAPER P0 PROBE OK: " + checks + " checks, 4 scenarios; no files written, no network used.");
}
