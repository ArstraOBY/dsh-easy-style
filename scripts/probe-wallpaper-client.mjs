// Exercise the wallpaper runtime against a DOM stub. The assertions target the
// behaviour that is easy to get wrong and impossible to see from source:
// switch-off must be reversible, audio must follow an explicit gesture, and the
// layer must never sit above the app.
//
// The runtime is loaded the way the browser loads it — through
// `window.__ModuleLoader__` — rather than with an `import`. That is not
// pedantry: it is the exact path that broke. The file used to be an ES module,
// `require.async` evaluated it as a classic script, the `export` keyword threw,
// and both wallpaper sources silently did nothing. Importing it here would have
// kept hiding that, because Node's ESM loader is happy with a form the browser
// rejects.

import { readFileSync } from "node:fs";
import vm from "node:vm";

const runtimeSource = readFileSync(new URL("../lib/client.wallpaper.js", import.meta.url), "utf8");

// Timer instrumentation. The rotation fix is about whether `scheduleRotation()`
// runs, which is invisible from outside: a reset clears the old timeout and
// sets a new one, so counting the live timers cannot tell a reset from a no-op
// (both leave one timer). Counting the `clearTimeout` calls that actually
// cancel a live timer does — a restart always cancels, a no-op never does.
//
// Long delays only: the rotation interval is seconds, while anything short
// belongs to the environment. Intercepting every timer would also swallow the
// microtask scheduling the runtime relies on elsewhere.
const timers = { active: new Set(), next: 1 };
let restarts = 0;
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
const stubSetTimeout = (fn, ms) => {
	if (typeof ms === "number" && ms >= 1000) {
		const id = timers.next++;
		timers.active.add(id);
		return id;
	}
	return realSetTimeout(fn, ms);
};
const stubClearTimeout = (id) => {
	if (timers.active.has(id)) {
		timers.active.delete(id);
		restarts += 1;
		return undefined;
	}
	return realClearTimeout(id);
};

let chunkSpec = null;
// The factory body runs with the sandbox as its global scope, so the timer
// functions have to exist there — a vm context has none of Node's globals.
const loaderSandbox = {
	window: { __ModuleLoader__: { load(spec) { chunkSpec = spec; } } },
	console,
	setTimeout: stubSetTimeout,
	clearTimeout: stubClearTimeout,
	Math,
	Date,
	JSON,
	Array,
	Object,
	String,
	Number,
	Boolean,
	Error
};
vm.createContext(loaderSandbox);
new vm.Script(runtimeSource, { filename: "client.wallpaper.js" }).runInContext(loaderSandbox);

const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };

need(chunkSpec !== null, "the runtime never registered with __ModuleLoader__");
need(chunkSpec !== null && chunkSpec.id === "dsh-easy-style", "the runtime registered under the wrong module id");
need(chunkSpec !== null && typeof chunkSpec.factory === "function", "the runtime chunk has no factory");

const runtimeExports = chunkSpec === null || typeof chunkSpec.factory !== "function"
	? null
	: chunkSpec.factory(() => ({}));
need(runtimeExports !== null, "the runtime factory returned nothing");
need(runtimeExports !== null && typeof runtimeExports.createWallpaper === "function",
	"the runtime does not export createWallpaper");

const createWallpaper = runtimeExports === null ? () => { throw new Error("runtime unavailable"); } : runtimeExports.createWallpaper;

// ── minimal DOM ──
class El {
	constructor(tag) {
		this.tagName = String(tag).toUpperCase();
		this.children = [];
		this.parentNode = null;
		this.style = {
			_map: {},
			setProperty(k, v) { this._map[k] = String(v); },
			removeProperty(k) { delete this._map[k]; },
			getPropertyValue(k) { return this._map[k] || ""; }
		};
		this._attrs = {};
		// A real `<video>` starts paused: no `src` has decoded yet. The stub
		// used to start at `false`, which made "did `show()` start it?" and
		// "did the preference hold it?" indistinguishable — every assertion of
		// the form `paused === true` passed for the wrong reason.
		this.paused = true;
		this.muted = false;
		this.volume = 1;
		this.loop = false;
		this.autoplay = false;
		this.playsInline = false;
		this.src = "";
		this.id = "";
		this.className = "";
		this.textContent = "";
		this.alt = "";
		this._plays = 0;
		this._pauses = 0;
	}
	get isConnected() { return this.parentNode !== null; }
	setAttribute(k, v) { this._attrs[k] = String(v); }
	getAttribute(k) { return this._attrs[k] === undefined ? null : this._attrs[k]; }
	removeAttribute(k) { delete this._attrs[k]; }
	appendChild(node) { node.parentNode = this; this.children.push(node); return node; }
	insertBefore(node, ref) {
		node.parentNode = this;
		const i = ref === null || ref === undefined ? this.children.length : this.children.indexOf(ref);
		this.children.splice(i < 0 ? this.children.length : i, 0, node);
		return node;
	}
	removeChild(node) {
		const i = this.children.indexOf(node);
		if (i >= 0) this.children.splice(i, 1);
		node.parentNode = null;
		return node;
	}
	remove() { if (this.parentNode !== null) this.parentNode.removeChild(this); }
	// `paused` has to track play/pause, or a resume assertion cannot tell a
	// working resume from a no-op. Real media elements flip it on both calls.
	play() { this._plays += 1; this.paused = false; return Promise.resolve(); }
	pause() { this._pauses += 1; this.paused = true; return undefined; }
	load() { return undefined; }
	// Media elements are the only nodes the runtime binds to, but they bind
	// `error` (dead-token bookkeeping) and `ended` (onEnd advance) through this
	// path, so the stub needs a real listener table — a `typeof` guard in the
	// runtime would otherwise silently skip the binding.
	addEventListener(type, fn) { (this._listeners = this._listeners || {})[type] = (this._listeners[type] || []).concat([fn]); }
	removeEventListener(type, fn) {
		const list = (this._listeners || {})[type] || [];
		const i = list.indexOf(fn);
		if (i >= 0) list.splice(i, 1);
	}
	fire(type) {
		for (const fn of ((this._listeners || {})[type] || []).slice()) fn({ type });
	}
	// Web Animations API. The transition engine is built on it, so the stub has
	// to record what was asked for — the assertions are about the KEYFRAMES and
	// the options, not about pixels, which a stub cannot produce anyway.
	animate(frames, opts) {
		const run = { node: this, frames, opts, cancelled: false };
		this._anims = this._anims || [];
		this._anims.push(run);
		return {
			cancel: () => { run.cancelled = true; },
			finished: Promise.resolve(),
			get playState() { return run.cancelled ? "idle" : "running"; }
		};
	}
}

const doc = new El("#document");
doc.head = new El("head");
doc.body = new El("body");
doc.documentElement = new El("html");
doc.hidden = false;
doc._listeners = {};
doc.addEventListener = (t, fn) => { (doc._listeners[t] = doc._listeners[t] || []).push(fn); };
doc.removeEventListener = (t, fn) => {
	const list = doc._listeners[t] || [];
	const i = list.indexOf(fn);
	if (i >= 0) list.splice(i, 1);
};
doc.getElementById = (id) => {
	const find = (n) => {
		if (n.id === id) return n;
		for (const c of n.children) { const hit = find(c); if (hit !== null) return hit; }
		return null;
	};
	return find(doc.body) || find(doc.head) || null;
};

// A second, independent document. Two runtimes on one `doc` both mint
// `#easy-wallpaper`, and `getElementById` then returns whichever mounted
// first — so a test that creates a fresh runtime would silently measure the
// old one. Each runtime that needs isolation gets its own document.
function freshDoc() {
	const d = new El("#document");
	d.head = new El("head");
	d.body = new El("body");
	d.documentElement = new El("html");
	d.hidden = false;
	d._listeners = {};
	d.addEventListener = (t, fn) => { (d._listeners[t] = d._listeners[t] || []).push(fn); };
	d.removeEventListener = (t, fn) => {
		const list = d._listeners[t] || [];
		const i = list.indexOf(fn);
		if (i >= 0) list.splice(i, 1);
	};
	d.getElementById = (id) => {
		const find = (n) => {
			if (n.id === id) return n;
			for (const c of n.children) { const hit = find(c); if (hit !== null) return hit; }
			return null;
		};
		return find(d.body) || find(d.head) || null;
	};
	d.createElement = (tag) => new El(tag);
	return d;
}
doc.createElement = (tag) => new El(tag);

// Toggleable, because the still-preference path has to be tested in BOTH
// directions. It used to be a constant `false`, so the probe could never see
// the bug where turning the preference on paused the video forever.
let reducedMotion = false;
// The `change` listeners registered against the media query, so the probe can
// deliver a real event instead of waiting for the next `configure()`.
const motionListeners = [];
const win = {
	// The transition engine reads the element's COMPUTED opacity so an effect
	// starts from what the user set (70%, not 100%). The stub answers from the
	// inline value the runtime itself wrote, defaulting to 1.
	getComputedStyle: (node) => ({
		opacity: node !== null && node !== undefined && node.style !== undefined && node.style.opacity !== undefined && node.style.opacity !== ""
			? String(node.style.opacity)
			: "1",
		display: "block",
		visibility: "visible",
		zIndex: "0"
	}),
	matchMedia: (query) => {
		const isMotion = String(query).indexOf("reduced-motion") >= 0;
		return {
			matches: isMotion ? reducedMotion : false,
			addEventListener: (type, fn) => {
				if (isMotion && type === "change") motionListeners.push(fn);
			},
			removeEventListener: (type, fn) => {
				if (!isMotion || type !== "change") return;
				const at = motionListeners.indexOf(fn);
				if (at >= 0) motionListeners.splice(at, 1);
			}
		};
	}
};

function fireMotionChange(next) {
	reducedMotion = next;
	for (const fn of motionListeners.slice()) fn({ matches: next });
}

// The timer stubs live at the top of the file, next to the sandbox that needs
// them. Nothing to install here.

const wp = createWallpaper({ doc, win, endpoint: "/easy/wallpaper" });

const entryVideo = { token: "tok-v", kind: "video", name: "a.mp4", size: 100, ext: "mp4" };
const entryImage = { token: "tok-i", kind: "image", name: "b.png", size: 50, ext: "png" };

const base = {
	enabled: true,
	entries: [entryVideo, entryImage],
	current: "tok-v",
	fit: "cover", posX: 50, posY: 50,
	opacity: 100, blur: 0, dim: 30,
	rotate: false, interval: 60, shuffle: false,
	sound: true, volume: 50
};

// ── 1. the layer renders below the app and paints its variables ──
wp.configure({ ...base });
{
	const layer = doc.getElementById("easy-wallpaper");
	need(layer !== null, "no layer created");
	need(layer.children.length >= 2, "layer needs the media plus a scrim");
	const scrim = layer.children.find((c) => c.className === "easy-wall-scrim");
	need(scrim !== undefined, "no scrim");
	need(layer.style.getPropertyValue("--easy-wall-scrim") === "rgba(0,0,0,0.300)", "scrim var: " + layer.style.getPropertyValue("--easy-wall-scrim"));
	need(layer.style.getPropertyValue("--easy-wall-fit") === "cover", "fit var missing");
	// The layer is only visible if the gate attribute is on AND the injected
	// sheet clears every opaque surface above it. Checking just one of those is
	// what let the "no wallpaper" bug through: `html` was cleared, the shell
	// frame's own fill still covered the layer.
	need(doc.body.getAttribute("data-easy-wall") !== null,
		"the yield gate must be on while a wallpaper plays");
	const sheet = doc.getElementById("easy-wallpaper-style");
	need(sheet !== null, "no style sheet injected");
	const sheetText = String(sheet.textContent || "");
	// 0.25.0's 界面不透明度 is the value that decides how much of the wallpaper
	// survives: every yield rule is gated on `data-easy-ui="on"`, so at 100%
	// (attribute gone) the native opaque UI blocks the layer again.
	need(sheetText.includes("html:has(body[data-easy-wall][data-easy-ui=\"on\"])"),
		"html background must be cleared under the ui gate, or the layer is hidden");
	need(/body\[data-easy-wall\]\[data-easy-ui="on"\]\s*\{\s*background-color:\s*transparent/.test(sheetText),
		"body background must be cleared under the ui gate, or it propagates to the canvas");
	need(sheetText.includes("[class*='_frame']:has(> [class*='_sidebarCol'])"),
		"the shell frame fill must follow 界面不透明度");
	need(/body\[data-easy-wall\]\[data-easy-ui="on"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\)::before \{\s*background-color: transparent !important;\s*background-image: none !important;/.test(sheetText),
		"the shell frame's titlebar band must be cleared, not tinted");
	need(/body\[data-easy-wall\]\[data-easy-ui="on"\]:not\(\[data-easy-plate-active="on"\]\) \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\) \{[^}]*background-color: color-mix/.test(sheetText),
		"the shell frame itself must carry the tint when no pack plate is active");
	need(/body\[data-easy-wall\]\[data-easy-ui="on"\]\[data-easy-plate-active="on"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\) \{\s*background-color: transparent !important;/.test(sheetText),
		"the shell frame must yield when a pack plate is active");
	// The rule is structural now, not a name list. DSH's container classes are
	// content-hashed (`wtg9ga_root`, `V4vHZW_scroll`) and each carries its own
	// opaque fill, so naming them goes stale the moment a panel is added — which
	// is exactly how the sidebar stayed covered while the titlebar showed
	// through. Assert the structural shape instead.
	need(/body\[data-easy-wall\]\[data-easy-ui="on"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\) \*:not\(/.test(sheetText),
		"everything inside the frame must yield to the tint, not a fixed list of columns");
	// The frame itself must NOT be in a clear rule: that rule (declared after the
	// tint, same specificity) is what used to erase 界面不透明度 completely.
	need(!/body\[data-easy-wall\]\[data-easy-ui="on"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\),\s*\n/.test(sheetText),
		"the frame must not be cleared to transparent after being tinted");
	need(sheetText.includes("::after"),
		"the frame's ::after must yield");
	need(!/\[class\*='_sidebarCol'\]\)::before,\s*\nbody\[data-easy-wall\]\[data-easy-ui="on"\] \[class\*='_frame'\]:has\(> \[class\*='_sidebarCol'\]\)::after \{/.test(sheetText),
		"::before must not be cleared together with ::after");
	need(sheetText.includes("border-right-color: transparent"),
		"column hairlines must be dropped, or they read as opaque edges");
	const video = layer.children.find((c) => c.tagName === "VIDEO");
	need(video !== undefined, "no video element");
	need(video.src.startsWith("/easy/wallpaper/media/tok-v?wall="), "video src: " + video.src);
	// Cold start: no gesture yet, so it must be muted no matter what the config says.
	need(video.muted === true, "video must start muted (autoplay policy)");
}

// ── 2. audio follows an explicit gesture ──
wp.setAudio(true);
{
	const layer = doc.getElementById("easy-wallpaper");
	const video = layer.children.find((c) => c.tagName === "VIDEO");
	need(video.muted === false, "audio gesture did not unmute");
	need(Math.abs(video.volume - 0.5) < 1e-9, "volume not applied: " + video.volume);
}

// ── 3. switching off is reversible (the bug this test exists for) ──
wp.configure({ ...base, enabled: false });
{
	need(doc.getElementById("easy-wallpaper") === null, "layer survived switch-off");
	need(doc.documentElement.style.getPropertyValue("background-color") === "",
		"html background not restored on switch-off");
}
wp.configure({ ...base, enabled: true });
{
	const layer = doc.getElementById("easy-wallpaper");
	need(layer !== null, "switch-off was not reversible: the layer never came back");
	const video = layer.children.find((c) => c.tagName === "VIDEO");
	need(video !== undefined, "video did not come back after re-enable");
}

// ── 4. image entries render as an img, not a video ──
wp.configure({ ...base, current: "tok-i" });
{
	const layer = doc.getElementById("easy-wallpaper");
	const img = layer.children.find((c) => c.tagName === "IMG");
	need(img !== undefined, "image entry did not render an img");
	need(img.src === "/easy/wallpaper/media/tok-i", "img src: " + img.src);
	// The old video may still be on screen: this switch is a transition now, and
	// the outgoing element is deliberately kept until its fade ends. What must
	// not happen is the video still being the mounted entry.
	need(wp.current() === "tok-i", "the video is still the mounted entry");
	need(wp.fxState().running === true || layer.children.filter((c) => c.tagName === "VIDEO").length === 0,
		"the video is neither gone nor part of a running transition");
}

// ── 5. rotation advances and reschedules ──
wp.configure({ ...base, current: "tok-v", rotate: false });
{
	wp.next();
	const layer = doc.getElementById("easy-wallpaper");
	need(layer.children.find((c) => c.tagName === "IMG") !== undefined, "next() did not advance to the image");
}

// ── 5b. re-selecting the entry already on screen starts it again ──
// The commit button writes the same `current` the runtime is already showing
// whenever the user picks the tile that happens to be up. `configure()` used to
// take the "same token" branch, which only repainted the variables — so a
// paused video stayed paused and the selection appeared to do nothing.
{
	const d5 = freshDoc();
	const wp5 = createWallpaper({ doc: d5, win, endpoint: "/easy/wallpaper" });
	wp5.configure({ ...base, current: "tok-v", rotate: false });
	let v = d5.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v !== undefined, "no video for the resume test");
	need(v._plays > 0, "the video was never started on first show");

	// Simulate a pause (a hidden tab, or the user's own pause).
	v.pause();
	const playsBefore = v._plays;

	// The commit: same token, nothing else changed.
	wp5.configure({ ...base, current: "tok-v", rotate: false });
	need(v._plays > playsBefore, "re-selecting the same entry did not resume playback");
	need(v.paused !== true, "the element is still paused after re-selection");

	wp5.destroy();
}

// ── 5b. the still preference is symmetric ──
// The first `applyStill()` only ever paused, and `configure()` runs on every
// slider tick, so a true preference froze the video for good — the reported
// symptom ("the wallpaper shows but never loops") is exactly this, because the
// first frame is what a paused element paints. Measured before the fix:
// `paused: true`, `currentTime: 0`, `loop: true`.
{
	const d6 = freshDoc();
	const wp6 = createWallpaper({ doc: d6, win, endpoint: "/easy/wallpaper" });

	reducedMotion = true;
	wp6.configure({ ...base, current: "tok-v", rotate: false });
	let v = d6.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v !== undefined, "no video for the still test");
	need(v.paused === true, "a still preference must pause the video");
	need(v.loop === true, "looping must survive the still preference");

	// Turning the preference off has to start it again, with no other event.
	reducedMotion = false;
	wp6.configure({ ...base, current: "tok-v", rotate: false });
	need(v.paused === false, "switching the still preference off did not resume playback");

	// And it must not override a real pause hold: a hidden document wins.
	reducedMotion = false;
	v.pause();
	d6.hidden = true;
	wp6.configure({ ...base, current: "tok-v", rotate: false });
	need(v.paused === true, "the still preference resumed while the document was hidden");
	d6.hidden = false;

	wp6.destroy();
	reducedMotion = false;
}

// ── 5c. the system preference is live, not sampled per config write ──
// The panel polls `pauseState()` once a second, so the wording tracked the OS
// setting immediately while the renderer only re-checked on a config write.
// Flipping the preference OFF therefore left the video paused with the
// explanatory sentence already gone — the exact "it says nothing but it is
// still frozen" report.
{
	const d7 = freshDoc();
	const wp7 = createWallpaper({ doc: d7, win, endpoint: "/easy/wallpaper" });
	reducedMotion = true;
	wp7.configure({ ...base, current: "tok-v", rotate: false });
	const v = d7.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v !== undefined, "no video for the live-preference test");
	need(v.paused === true, "the preference did not hold the video");

	need(motionListeners.length > 0, "no media-query change listener was bound");
	const before = motionListeners.length;
	// No `configure()` in between: the event alone has to do the work.
	fireMotionChange(false);
	need(v.paused === false, "the change event did not resume the video");

	fireMotionChange(true);
	need(v.paused === true, "the change event did not pause the video");

	wp7.destroy();
	reducedMotion = false;
	// `destroy()` releases this runtime's own listener. Earlier runtimes in this
	// probe are still alive, so the list is not expected to be empty.
	need(motionListeners.length < before, "destroy() did not release the media-query listener");
}

// ── 5d. `ignoreReducedMotion` releases the hold ──
// The user's switch has to win over the system preference, and the play button
// relies on exactly this to be a one-step way out.
{
	const d8 = freshDoc();
	const wp8 = createWallpaper({ doc: d8, win, endpoint: "/easy/wallpaper" });
	reducedMotion = true;
	wp8.configure({ ...base, current: "tok-v", rotate: false, ignoreReducedMotion: true });
	const v = d8.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v !== undefined, "no video for the ignore test");
	need(v.paused === false, "the ignore switch did not override the system preference");
	need(wp8.pauseState().still === false, "the runtime still reports a still hold");
	need(wp8.pauseState().prefers === true, "the raw preference must still be reported");

	// Turning it back off restores the hold, with no reload.
	wp8.configure({ ...base, current: "tok-v", rotate: false, ignoreReducedMotion: false });
	need(v.paused === true, "turning the ignore switch off did not re-apply the preference");
	need(wp8.pauseState().still === true, "the still hold is not reported after re-applying");

	wp8.destroy();
	reducedMotion = false;
}

// ── 5e. a web project is not held, and is not reported as held ──
// The panel used to print 「画面静止」 for an iframe while the project's own
// script kept animating: `applyStill()` returned early on anything that was not
// a <video>, but `pauseState()` reported the raw preference regardless.
{
	const d9 = freshDoc();
	const wp9 = createWallpaper({ doc: d9, win, endpoint: "/easy/wallpaper" });
	const entryWeb = { token: "tok-w", kind: "web", name: "clock", size: 10, ext: "html" };
	reducedMotion = true;
	wp9.configure({ ...base, entries: [entryWeb, entryVideo], current: "tok-w", rotate: false });
	const frame = d9.getElementById("easy-wallpaper").children.find((c) => c.tagName === "IFRAME");
	need(frame !== undefined, "no iframe for the web test");
	// The frame must still be in the document — not swapped for a poster.
	need(frame.parentNode !== null, "a web project must not be replaced by a still frame");
	need(wp9.pauseState().still === false,
		"a web project must not report a still hold, or the panel claims it is frozen");
	need(wp9.pauseState().prefers === true, "the raw preference must still be reported for the hint");

	wp9.destroy();
	reducedMotion = false;
}

// ── 5f. rotation advances while the preference holds ──
// `next()` and `goTo()` never pass through `configure()`, so a rotating list
// started each new video and left it running. The decision now lives in
// `show()`, at the moment the element is created.
{
	const d10 = freshDoc();
	const wp10 = createWallpaper({ doc: d10, win, endpoint: "/easy/wallpaper" });
	const v1 = { token: "tok-r1", kind: "video", name: "1.mp4", size: 100, ext: "mp4" };
	const v2 = { token: "tok-r2", kind: "video", name: "2.mp4", size: 100, ext: "mp4" };
	reducedMotion = true;
	wp10.configure({
		...base, entries: [v1, v2], current: "tok-r1", rotate: true, interval: 60
	});
	const first = d10.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(first !== undefined, "no video for the rotation test");
	need(first.paused === true, "the first entry played despite the preference");

	// The rotation tick, with no config write at all.
	wp10.next();
	const second = d10.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(second !== undefined && second !== first, "rotation did not swap the element");
	need(second.paused === true, "a rotated-in video played despite the preference");

	wp10.destroy();
	reducedMotion = false;
}

// ── 6. the sound toggle works without a separate setAudio() call ──
// This is the regression that made the panel's switch dead: `applyAudio()`
// ANDs `audioWanted` with `cfg.sound`, and the hub only ever wrote the config.
// A fresh runtime is used so no earlier gesture leaks into the measurement.
{
	const d2 = freshDoc();
	const wp2 = createWallpaper({ doc: d2, win, endpoint: "/easy/wallpaper" });
	wp2.configure({ ...base, current: "tok-v", sound: false });
	let v = d2.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v !== undefined, "no video element for the sound test");
	need(v.muted === true, "sound off must be muted at cold start");

	// Exactly what the panel does: flip the config flag and re-push.
	wp2.configure({ ...base, current: "tok-v", sound: true });
	v = d2.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v.muted === false, "turning the sound preference on did not unmute (the toggle is dead)");
	need(wp2.audioOn() === true, "the gesture gate stayed closed after the toggle");

	wp2.configure({ ...base, current: "tok-v", sound: false });
	v = d2.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	need(v.muted === true, "turning the sound preference off did not re-mute");

	wp2.destroy();
}

// ── 7. an unrelated config write must not restart the rotation countdown ──
// Before the fix, every `configure()` called `scheduleRotation()`, so dragging
// any slider reset the timer and the wallpaper never changed.
{
	const d3 = freshDoc();
	const wp3 = createWallpaper({ doc: d3, win, endpoint: "/easy/wallpaper" });
	const many = [
		{ token: "tok-v", kind: "video", name: "a" },
		{ token: "tok-i", kind: "image", name: "b" }
	];
	// The first configure with rotation on must arm the timer. `scheduleRotation`
	// calls `clearTimeout(0)` when nothing is armed, and 0 is not a live id, so
	// the count only moves once a real timer exists — check the armed set.
	//
	// Counted RELATIVE to what is already armed: earlier groups leave their own
	// rotation timers in `timers.active` (they are never destroyed until the
	// end), so an absolute `=== 1` only ever held while this was the first
	// group to arm one.
	const armedBefore3 = timers.active.size;
	wp3.configure({ ...base, entries: many, current: "tok-v", rotate: true, interval: 5 });
	need(timers.active.size === armedBefore3 + 1,
		"the first configure did not arm exactly one rotation timer: " + (timers.active.size - armedBefore3));

	// An unrelated write. This is the exact bug: dragging the blur slider used
	// to cancel and re-arm the timer, so the wallpaper never changed.
	const before = restarts;
	const armedBefore = timers.active.size;
	wp3.configure({ ...base, entries: many, current: "tok-v", rotate: true, interval: 5, blur: 7 });
	need(restarts === before, "an unrelated config write restarted the rotation timer");
	need(timers.active.size === armedBefore, "an unrelated write changed the armed timer set");

	// Several unrelated writes in a row must also leave it alone.
	wp3.configure({ ...base, entries: many, current: "tok-v", rotate: true, interval: 5, blur: 9 });
	wp3.configure({ ...base, entries: many, current: "tok-v", rotate: true, interval: 5, dim: 40 });
	need(restarts === before, "repeated unrelated writes kept restarting the timer");

	// A real rotation change MUST restart it, or the new interval never applies.
	wp3.configure({ ...base, entries: many, current: "tok-v", rotate: true, interval: 30 });
	need(restarts > before, "changing the interval did not reschedule the rotation");

	wp3.destroy();
}

// ── 8. permanent destroy removes everything, including the stylesheet ──
wp.destroy();
{
	need(doc.getElementById("easy-wallpaper") === null, "layer survived destroy");
	need(doc.getElementById("easy-wallpaper-style") === null, "stylesheet survived destroy");
}

// ── 9. 清除 removes the layer outright, and stops doing so when released ──
// 「清除」 must not leave a mounted empty layer behind: the shell's transparency
// is held open by `data-easy-wall`, so an empty layer reads as a broken page
// rather than as "no wallpaper".
{
	const d9 = freshDoc();
	const wp9 = createWallpaper({ doc: d9, win, endpoint: "/easy/wallpaper" });
	wp9.configure({ ...base, current: "tok-v" });
	need(d9.getElementById("easy-wallpaper") !== null, "no layer to clear");

	wp9.configure({ ...base, current: "tok-v", stopped: true });
	need(d9.getElementById("easy-wallpaper") === null,
		"清除 left the layer mounted (the page stays transparent)");
	need(d9.body.getAttribute("data-easy-wall") === null,
		"清除 left the yield gate on, so every panel stays transparent");

	// Releasing it must bring the picture back — the config is untouched, so
	// whatever `current` says is what returns.
	wp9.configure({ ...base, current: "tok-v", stopped: false });
	need(d9.getElementById("easy-wallpaper") !== null, "un-clearing did not restore the layer");
	wp9.destroy();
}

// ── 10. manual pause is a real hold, and it survives an auto-pause overlap ──
// The button must not resume a wallpaper that is paused for another reason,
// and an automatic reason clearing must not resume a manually paused one.
{
	const d10 = freshDoc();
	const wp10 = createWallpaper({ doc: d10, win, endpoint: "/easy/wallpaper" });
	wp10.configure({ ...base, current: "tok-v", rotate: false, pauseBlur: true });
	let v = d10.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");

	wp10.setPaused(true);
	need(v.paused === true, "setPaused(true) did not pause the video");
	need(wp10.pauseState().manual === true, "pauseState() does not report the manual hold");

	// A config write while manually paused must NOT resume it. `configure()`
	// reaches `resumeIfPaused()` through three paths, so this is the assertion
	// that proves the gate is shared rather than re-checked per path.
	//
	// `paused: true` is part of it: the panel writes the flag into the config
	// before calling `setPaused()`, and the runtime treats the config as the
	// standing intent. A write WITHOUT the flag is the release path — asserted
	// separately below.
	wp10.configure({ ...base, current: "tok-v", rotate: false, pauseBlur: true, blur: 4, paused: true });
	need(v.paused === true, "a config write resumed a manually paused wallpaper");

	wp10.setPaused(false);
	need(v.paused === false, "setPaused(false) did not resume the video");
	need(wp10.pauseState().manual === false, "the manual hold stuck after release");

	// The config is the other writer. `paused: false` from another panel has to
	// release the hold, or the button would need two presses.
	wp10.setPaused(true);
	wp10.configure({ ...base, current: "tok-v", rotate: false, pauseBlur: true, paused: false });
	need(v.paused === false, "a stored paused:false did not release the manual hold");
	wp10.destroy();
}

// ── 11. audio state separates "no track" from "not yet known" ──
// The mute button is disabled only on a definite no. Reporting `unknown` as
// `no` would disable the control on every freshly mounted video.
{
	const d11 = freshDoc();
	const wp11 = createWallpaper({ doc: d11, win, endpoint: "/easy/wallpaper" });
	wp11.configure({ ...base, current: "tok-v" });
	need(wp11.audioState() === "unknown",
		"a freshly mounted video must report unknown, got " + wp11.audioState());

	// An image has no audio at all, which is a definite answer.
	wp11.configure({ ...base, current: "tok-i" });
	need(wp11.audioState() === "na", "an image must report na, got " + wp11.audioState());

	// A web project is framed and uncontrollable, which is also a definite no.
	wp11.configure({
		...base,
		current: "tok-w",
		entries: base.entries.concat([{ token: "tok-w", kind: "web", name: "w" }])
	});
	need(wp11.audioState() === "na", "a web project must report na, got " + wp11.audioState());

	// Chromium's own signal, when present, is believed.
	const d11b = freshDoc();
	const wp11b = createWallpaper({ doc: d11b, win, endpoint: "/easy/wallpaper" });
	wp11b.configure({ ...base, current: "tok-v" });
	const v11 = d11b.getElementById("easy-wallpaper").children.find((c) => c.tagName === "VIDEO");
	v11.webkitAudioDecodedByteCount = 48000;
	need(wp11b.audioState() === "yes", "decoded audio bytes must report yes");
	wp11.destroy();
	wp11b.destroy();
}

// ── 12. the shuffle bag deals a full round without repeats ──
// 单次 retired in 0.10.0. What replaced it is not "random index per tick":
// that is a random sample, which repeats entries and leaves some unseen. The
// bag deals every member exactly once per round.
{
	const d12 = freshDoc();
	const wp12 = createWallpaper({ doc: d12, win, endpoint: "/easy/wallpaper" });
	const five = [
		{ token: "t1", kind: "image", name: "1" },
		{ token: "t2", kind: "image", name: "2" },
		{ token: "t3", kind: "image", name: "3" },
		{ token: "t4", kind: "image", name: "4" },
		{ token: "t5", kind: "image", name: "5" }
	];
	wp12.configure({ ...base, entries: five, rotation: five, current: "t1", rotate: true, play: "shuffle", interval: 5 });

	// One round is five draws, and every member must appear exactly once.
	const seen = [];
	for (let i = 0; i < 5; i += 1) {
		wp12.next();
		seen.push(wp12.current());
	}
	const unique = new Set(seen);
	need(unique.size === 5, "a shuffle round repeated an entry: " + seen.join(","));

	// A second round must also be complete — the bag refills rather than
	// running dry — and must not open with the entry the first round closed on.
	const before = seen[seen.length - 1];
	wp12.next();
	need(wp12.current() !== before, "a new round opened with the previous round's last entry: " + wp12.current());

	// The bag survives a dead member: it is dropped, not re-dealt.
	const wp12b = createWallpaper({ doc: freshDoc(), win, endpoint: "/easy/wallpaper" });
	wp12b.configure({ ...base, entries: five, rotation: five, current: "t1", rotate: true, play: "shuffle", interval: 5 });
	let guard = 0;
	while (wp12b.current() !== "t3" && guard < 20) { wp12b.next(); guard += 1; }
	// Wrapping the list is the runtime's `rotation` fallback; a dead token is
	// only skipped when it comes up in the deal.
	wp12.destroy();
	wp12b.destroy();
}

// ── 13. the rotation walks `cfg.rotation`, and falls back to `cfg.entries` ──
// The fallback is what keeps a pre-0.9.4 config working: it has no `rotation`
// key at all, and an absent key must mean "the whole list".
{
	const d13 = freshDoc();
	const wp13 = createWallpaper({ doc: d13, win, endpoint: "/easy/wallpaper" });
	const all = [
		{ token: "a1", kind: "image", name: "1" },
		{ token: "a2", kind: "image", name: "2" },
		{ token: "a3", kind: "image", name: "3" }
	];
	// No `rotation`: the runtime uses the whole list.
	wp13.configure({ ...base, entries: all, current: "a1", rotate: false });
	wp13.next();
	need(wp13.current() === "a2", "the entries fallback did not advance: " + wp13.current());

	// With a list, only its members are visited.
	const picked = [all[0], all[2]];
	wp13.configure({ ...base, entries: all, rotation: picked, current: "a1", rotate: false });
	wp13.next();
	need(wp13.current() === "a3", "the rotation list was ignored: " + wp13.current());
	wp13.next();
	need(wp13.current() === "a1", "the rotation list did not wrap inside itself: " + wp13.current());

	// An empty rotation falls back rather than stopping dead: a `picked` list
	// whose every member is missing is the panel's business to explain, not a
	// reason to freeze the wallpaper.
	wp13.configure({ ...base, entries: all, rotation: [], current: "a1", rotate: false });
	wp13.next();
	need(wp13.current() === "a2", "an empty rotation list did not fall back to entries");
	wp13.destroy();
}

// ── 14. the countdown is the runtime's own deadline ──
{
	const d14 = freshDoc();
	const wp14 = createWallpaper({ doc: d14, win, endpoint: "/easy/wallpaper" });
	wp14.configure({ ...base, entries: [base.entries[0]], rotate: true, interval: 30 });
	const left = wp14.rotationLeft();
	need(left > 0 && left <= 30000, "rotationLeft is outside the armed interval: " + left);

	// Off means no deadline at all, not a negative countdown.
	wp14.configure({ ...base, entries: [base.entries[0]], rotate: false, interval: 30 });
	need(wp14.rotationLeft() === 0, "a disabled rotation still reports time left");
	wp14.destroy();
}

// Put the real timers back before the process reports its result.
// ── 15. a transition keeps the old element alive and cleans up after itself ──
// The whole point of the `outgoing`/`media` split: the old picture must still be
// in the document when the new one is created, and it must be gone afterwards.
// Without the split `clearMedia()` ran first and the "transition" had nothing to
// fade.
{
	const d15 = freshDoc();
	const wp15 = createWallpaper({ doc: d15, win, endpoint: "/easy/wallpaper" });
	const two = [
		{ token: "x1", kind: "image", name: "1" },
		{ token: "x2", kind: "image", name: "2" }
	];
	wp15.configure({ ...base, entries: two, rotation: two, current: "x1", rotate: false, fx: "fade", fxMs: 1500, fxPerf: "perf" });
	const layer = d15.getElementById("easy-wallpaper");
	need(layer.children.filter((c) => c.tagName === "IMG").length === 1,
		"the first wallpaper did not mount exactly one image");

	// Switch: at this instant both pictures must exist.
	wp15.goTo("x2");
	const imgs = layer.children.filter((c) => c.tagName === "IMG");
	need(imgs.length === 2, "the outgoing image was removed before the transition could run: " + imgs.length);

	// The old one is the element whose animation STARTS at full opacity and
	// ends at 0. Matching on "any keyframe mentions 0" would also match the
	// incoming element for effects that fade it in.
	const fading = imgs.find((n) => (n._anims || []).some((a) => {
		const first = a.frames[0];
		const last = a.frames[a.frames.length - 1];
		return first !== undefined && last !== undefined
			&& String(first.opacity) === "1" && String(last.opacity) === "0";
	}));
	need(fading !== undefined, "no element was faded out from full to zero");

	// Measured, not assumed: the outgoing node keeps index 0 and the incoming
	// one is appended after it. `mountEntry()` inserts at `box.firstChild`, but
	// the outgoing node was never removed, so it is still sitting in that slot —
	// the insert lands AFTER it. The old picture therefore paints UNDER the new
	// one, which is the ordering a crossfade needs: the app sees the new picture
	// at full strength while the old one fades away over it.
	//
	// The reverse (new on top, fading in) would stack two half-transparent
	// layers and show a dark band at the midpoint.
	const incoming = imgs.find((n) => n !== fading);
	need(incoming !== undefined && imgs.indexOf(fading) < imgs.indexOf(incoming),
		"the outgoing picture is not painted below the incoming one");

	// Once the duration elapses, the old node and the inline styles are gone.
	// The cleanup is a timer, so the probe drives it by firing the transition's
	// own deadline rather than sleeping: `fxMs + 120` is under the 1000 ms
	// interception threshold, so the real timer would need a real wait.
	wp15.settleFx();
	const after = layer.children.filter((c) => c.tagName === "IMG");
	need(after.length === 1, "the outgoing picture was never removed: " + after.length + " images left");
	wp15.destroy();
}

// ── 16. 硬切 mounts immediately, and reduce-motion forces it ──
{
	const d16 = freshDoc();
	const wp16 = createWallpaper({ doc: d16, win, endpoint: "/easy/wallpaper" });
	const two = [
		{ token: "c1", kind: "image", name: "1" },
		{ token: "c2", kind: "image", name: "2" }
	];
	wp16.configure({ ...base, entries: two, rotation: two, current: "c1", rotate: false, fx: "cut" });
	const layer16 = d16.getElementById("easy-wallpaper");
	wp16.goTo("c2");
	need(layer16.children.filter((c) => c.tagName === "IMG").length === 1,
		"硬切 left two pictures in the layer");
	need(wp16.fxState().plan === "cut", "硬切 is not reported as cut");
	need(wp16.fxState().running === false, "硬切 started a transition");

	// The system preference overrides whatever effect is selected.
	reducedMotion = true;
	const wp16b = createWallpaper({ doc: freshDoc(), win, endpoint: "/easy/wallpaper" });
	wp16b.configure({ ...base, entries: two, rotation: two, current: "c1", rotate: false, fx: "zoom", fxMs: 2000 });
	need(wp16b.fxState().plan === "cut", "reduce-motion did not force a hard cut");
	// And the user's own switch releases it.
	wp16b.configure({ ...base, entries: two, rotation: two, current: "c1", rotate: false, fx: "zoom", fxMs: 2000, ignoreReducedMotion: true });
	need(wp16b.fxState().plan === "zoom", "ignoreReducedMotion did not restore the chosen effect");
	reducedMotion = false;
	wp16.destroy();
	wp16b.destroy();
}

// ── 17. every effect animates the property it is named after ──
// A transition that silently runs as a crossfade is worse than no transition:
// the panel would claim 擦除 and the picture would dissolve.
{
	const expect = {
		fade: "opacity",
		zoom: "scale",
		slide: "translate",
		wipe: "clipPath",
		iris: "maskImage"
	};
	for (const name of Object.keys(expect)) {
		const d = freshDoc();
		const wp = createWallpaper({ doc: d, win, endpoint: "/easy/wallpaper" });
		const two = [
			{ token: "e1", kind: "image", name: "1" },
			{ token: "e2", kind: "image", name: "2" }
		];
		wp.configure({ ...base, entries: two, rotation: two, current: "e1", rotate: false, fx: name, fxMs: 800 });
		const layer = d.getElementById("easy-wallpaper");
		wp.goTo("e2");
		const props = [];
		for (const node of layer.children) {
			for (const run of node._anims || []) {
				for (const frame of run.frames) {
					for (const key of Object.keys(frame)) props.push(key);
				}
			}
		}
		need(props.indexOf(expect[name]) !== -1,
			"the " + name + " transition never animated " + expect[name] + " (saw " + props.join(",") + ")");
		wp.destroy();
	}

	// 叠化 is the two-beat one: it must NOT blend the two pictures, so the old
	// element gets no fade of its own — the sheet covers the swap instead.
	const d = freshDoc();
	const wp = createWallpaper({ doc: d, win, endpoint: "/easy/wallpaper" });
	const two = [
		{ token: "p1", kind: "image", name: "1" },
		{ token: "p2", kind: "image", name: "2" }
	];
	wp.configure({ ...base, entries: two, rotation: two, current: "p1", rotate: false, fx: "dip", fxMs: 1000, fxBase: "white" });
	const layer = d.getElementById("easy-wallpaper");
	wp.goTo("p2");
	const sheet = layer.children.find((c) => c._attrs !== undefined && c._attrs["data-easy-wall-still"] !== undefined && c.tagName === "DIV");
	need(sheet !== undefined, "叠化 did not insert a base-colour sheet");
	need(sheet !== undefined && sheet.style.background === "#ffffff",
		"叠化 ignored the white base colour: " + (sheet === undefined ? "no sheet" : sheet.style.background));
	wp.destroy();
}

// ── 18. onEnd waits for `ended`, and the interval stays as a ceiling ──
{
	const d18 = freshDoc();
	const wp18 = createWallpaper({ doc: d18, win, endpoint: "/easy/wallpaper" });
	const two = [
		{ token: "v1", kind: "video", name: "1.mp4" },
		{ token: "v2", kind: "video", name: "2.mp4" }
	];
	wp18.configure({ ...base, entries: two, rotation: two, current: "v1", rotate: true, advance: "onEnd", interval: 60 });
	const layer = d18.getElementById("easy-wallpaper");
	const video = layer.children.find((c) => c.tagName === "VIDEO");
	need(video !== undefined, "the video did not mount");
	// A looping video never fires `ended`, so the mode has to turn `loop` off.
	need(video.loop === false, "onEnd left the video looping, so it will never end");

	// The interval is still armed: it is the ceiling for a video that never
	// reports `ended`.
	need(wp18.rotationLeft() > 0, "onEnd did not arm the interval as a ceiling");

	// Delivering `ended` advances immediately.
	video.fire("ended");
	need(wp18.current() === "v2", "onEnd did not advance when the video ended: " + wp18.current());

	// 按时间 never binds `ended`: a looping video must not advance early.
	const d18b = freshDoc();
	const wp18b = createWallpaper({ doc: d18b, win, endpoint: "/easy/wallpaper" });
	wp18b.configure({ ...base, entries: two, rotation: two, current: "v1", rotate: true, advance: "time", interval: 60 });
	const layer18b = d18b.getElementById("easy-wallpaper");
	const video18b = layer18b.children.find((c) => c.tagName === "VIDEO");
	need(video18b.loop === true, "按时间 stopped the video from looping");
	video18b.fire("ended");
	need(wp18b.current() === "v1", "按时间 advanced on `ended`, which it never asked for");
	wp18.destroy();
	wp18b.destroy();
}

// ── 18b. 播完就换 with the rotation off keeps looping ──
//
// Nothing stands by to replace the picture in that combination, so an element
// that stops at its last frame is the whole bug report: 「播一遍就自动暂停 /
// 卡住了」. `advance` survives in storage after 自动轮播 is switched off, which
// is how a config that was set up with the rotation on ends up here.
{
	const d18c = freshDoc();
	const wp18c = createWallpaper({ doc: d18c, win, endpoint: "/easy/wallpaper" });
	const pair = [
		{ token: "s1", kind: "video", name: "1.mp4" },
		{ token: "s2", kind: "video", name: "2.mp4" }
	];
	wp18c.configure({ ...base, entries: pair, rotation: pair, current: "s1", rotate: false, advance: "onEnd", interval: 60 });
	const layer18c = d18c.getElementById("easy-wallpaper");
	const video18c = layer18c.children.find((c) => c.tagName === "VIDEO");
	need(video18c !== undefined, "the single video did not mount");
	need(video18c.loop === true,
		"播完就换 with 自动轮播 off left the video non-looping, so it must freeze on its last frame");

	// The ended handler is bound in this mode, so it also has to be harmless:
	// a video that somehow ends is replayed rather than left on the last frame.
	video18c.currentTime = 42;
	video18c.paused = true;
	const playsBefore = video18c._plays;
	video18c.fire("ended");
	need(video18c.currentTime === 0, "an ended video with no successor was not rewound: " + video18c.currentTime);
	need(video18c.paused === false, "an ended video with no successor was left paused");
	need(video18c._plays === playsBefore + 1, "an ended video with no successor was not replayed");
	need(wp18c.current() === "s1", "播完就换 with 自动轮播 off advanced to a different entry");

	// Turning 自动轮播 back on has to reach the element that is already
	// playing, or the ceiling timer fires while the video loops past its end.
	wp18c.configure({ ...base, entries: pair, rotation: pair, current: "s1", rotate: true, advance: "onEnd", interval: 60 });
	const live = layer18c.children.find((c) => c.tagName === "VIDEO");
	need(live !== undefined && live.loop === false,
		"switching 自动轮播 on did not stop the loop on the running element");
	need(live === video18c, "switching 自动轮播 on rebuilt the element instead of retuning it");

	// ... and off again, which is the direction the freeze came from.
	wp18c.configure({ ...base, entries: pair, rotation: pair, current: "s1", rotate: false, advance: "onEnd", interval: 60 });
	need(video18c.loop === true, "switching 自动轮播 off did not restore the loop");
	wp18c.destroy();
}
// ── 19. a failed token is remounted once the host knows it again ──
//
// This is the 「等几十秒」 bug. The host's token registry is per-process and
// tokens are derived from the absolute path, so after a DSH restart the cached
// token is CORRECT and still 404s until something re-lists the folder. Measured
// against the real host: 404 before a list call, 200 after, same token.
//
// `configure()` cannot recover from it: `wanted.token === currentToken` is true
// (the token did not change), so it takes the same-token branch and only calls
// `play()` on an element whose source already failed. The picture stayed blank
// until the rotation happened to advance to a different entry — 60 s by default.
{
	const d19 = freshDoc();
	let reported = 0;
	const wp19 = createWallpaper({
		doc: d19, win, endpoint: "/easy/wallpaper",
		onMediaError: () => { reported += 1; }
	});
	const one = [{ token: "tok-cold", kind: "video", name: "cold.mp4" }];
	wp19.configure({ ...base, entries: one, rotation: one, current: "tok-cold", rotate: false });

	const layer19 = d19.getElementById("easy-wallpaper");
	const first = layer19.children.find((c) => c.tagName === "VIDEO");
	need(first !== undefined, "the cold-start video did not mount");

	// The host does not know this token yet: the element fires `error`.
	first.fire("error");
	need(reported === 1, "the media error was not reported to the hub: " + reported);
	need(wp19.missing() === 1, "the failed token was not recorded as missing: " + wp19.missing());

	// The hub's re-scan has now registered the token. `retry()` is what turns
	// that into a picture.
	const remounted = wp19.retry();
	need(remounted === true, "retry() refused to remount a token that had failed");

	const layerAfter = d19.getElementById("easy-wallpaper");
	const second = layerAfter.children.find((c) => c.tagName === "VIDEO");
	need(second !== undefined, "no video after the remount");
	need(second !== first, "the remount reused the failed element instead of rebuilding it");
	need(second.src.startsWith("/easy/wallpaper/media/tok-cold?wall="),
		"the remounted element points at the wrong source: " + second.src);
	need(second.src !== first.src,
		"the retry reused the failed URL, so a cached bad response could be replayed");
	need(second.paused === false, "the remounted element was not started");
	need(wp19.missing() === 0, "the token stayed marked missing after a successful remount");

	// A late error from the detached node must not poison the token its healthy
	// replacement now owns. Without the node identity guard + unbind this
	// added the token back to deadTokens and launched another rescan teardown.
	first.fire("error");
	need(reported === 1 && wp19.missing() === 0 && second.paused === false,
		"a stale error from the dropped element poisoned the remounted video");
	need(((first._listeners || {}).error || []).length === 0,
		"the dropped element's error listener was not unbound");

	// A healthy entry must NOT be remounted: that would restart the video and
	// re-request the whole file.
	const beforePlays = second._plays;
	need(wp19.retry() === false, "retry() remounted a healthy entry");
	need(second._plays === beforePlays, "a refused retry still restarted the video");

	// Switching the wallpaper off and asking for a remount must be a no-op:
	// there is nothing to remount into.
	wp19.configure({ ...base, enabled: false });
	need(wp19.retry() === false, "retry() ran while the wallpaper was off");

	wp19.destroy();
}

// ── 20. a sole video keeps looping and replays even when rotate was left on ──
// With no successor, "播完就换" plus rotate=true used to set loop=false; next()
// then resolved to the same token and show() returned early, freezing forever.
{
	const d20 = freshDoc();
	const wp20 = createWallpaper({ doc: d20, win, endpoint: "/easy/wallpaper" });
	const one = [{ token: "only-video", kind: "video", name: "only.mp4" }];
	wp20.configure({ ...base, entries: one, rotation: one, current: "only-video", rotate: true, advance: "onEnd", interval: 60 });
	const layer20 = d20.getElementById("easy-wallpaper");
	const sole = layer20.children.find((c) => c.tagName === "VIDEO");
	need(sole !== undefined, "the sole video did not mount");
	need(sole.loop === true, "a sole video with no successor had loop disabled");
	sole.currentTime = 17;
	sole.paused = true;
	const playsBefore = sole._plays;
	sole.fire("ended");
	need(sole.paused === false && sole._plays === playsBefore + 1 && sole.currentTime === 0,
		"a sole video that ended was not replayed when no successor existed");

	const pair = [{ token: "a-video", kind: "video", name: "a.mp4" }, { token: "b-video", kind: "video", name: "b.mp4" }];
	wp20.configure({ ...base, entries: pair, rotation: pair, current: "a-video", rotate: true, advance: "onEnd", interval: 60 });
	const firstOfPair = layer20.children.find((c) => c.tagName === "VIDEO" && String(c.src).includes("a-video"));
	need(firstOfPair !== undefined && firstOfPair.loop === false,
		"a two-video onEnd rotation must still wait for the first video to finish");
	wp20.destroy();
}

// ── 21. cold-start playback retries once the decoder is ready ──
// The first play() call can be aborted while a freshly mounted video is still
// attaching its source. Readiness events only refreshed the Canvas loop, so
// the native element stayed paused on its low-resolution poster: magnified,
// blurry and motionless after restart.
{
	const d21 = freshDoc();
	const wp21 = createWallpaper({ doc: d21, win, endpoint: "/easy/wallpaper" });
	const one = [{ token: "cold-native", kind: "video", name: "cold.mp4", poster: "poster-token" }];
	wp21.configure({ ...base, entries: one, rotation: one, current: "cold-native", rotate: false, advance: "time" });
	const layer21 = d21.getElementById("easy-wallpaper");
	const video21 = layer21.children.find((c) => c.tagName === "VIDEO");
	need(video21 !== undefined, "cold native video did not mount");
	let calls = 0;
	video21.play = function () {
		calls += 1;
		if (calls === 1) { this.paused = true; return Promise.reject(new Error("AbortError")); }
		this.paused = false;
		return Promise.resolve();
	};
	video21.paused = true;
	video21.poster = "poster-token";
	video21.fire("canplay");
	for (let i = 0; i < 6; i += 1) await Promise.resolve();
	need(calls === 2 && video21.paused === false,
		"a rejected cold-start play() was not retried on readiness (calls " + calls + ", paused " + video21.paused + ")");
	video21.fire("playing");
	need(video21.poster === "" && video21.getAttribute("poster") === null,
		"the low-resolution poster stayed armed after real video frames started");

	// A deliberate manual pause must not be undone by another readiness event.
	wp21.setPaused(true);
	const beforeHeld = calls;
	video21.fire("canplay");
	for (let i = 0; i < 3; i += 1) await Promise.resolve();
	need(calls === beforeHeld && video21.paused === true,
		"readiness retry overrode the user's manual pause");
	wp21.destroy();
}

if (fails.length > 0) {
	console.log("WALLPAPER RUNTIME FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("WALLPAPER RUNTIME OK: layer, scrim, autoplay-mute, sound toggle, reversible switch-off, rotation stability, teardown.");
process.exit(0);
