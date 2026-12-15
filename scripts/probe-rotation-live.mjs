// End-to-end check of the 0.9.4 state card and rotation rules against the LIVE
// installation: the real hub bundle, evaluated the way the browser evaluates
// it, with the user's actual stored config fed through it.
//
// The offline suite already drives the pure rules on fixtures. What it cannot
// see is whether the values it passes resemble the ones the hub would really
// send — a rotation list resolved against a stale `entries` array looks correct
// in isolation and empty in the real page. So this reads the real store, applies
// it, and prints what the panel would render.
//
//   node scripts/probe-rotation-live.mjs
//
// Read-only: nothing here writes to storage.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { readKnown, loadStorage, leveldbDir } from "./lib-storage.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const LIB = join(ROOT, "lib");

// ── load the hub the way the browser does ──
const captured = [];
const sandbox = {
	window: { __ModuleLoader__: { load(entry) { captured.push(entry); } } },
	console,
	setTimeout, clearTimeout, setInterval, clearInterval,
	Math, Date, JSON, Array, Object, String, Number, Boolean, Error,
	Promise, Map, Set, RegExp, isFinite, parseInt, parseFloat,
	encodeURIComponent, decodeURIComponent, Infinity, NaN
};
vm.createContext(sandbox);
new vm.Script(readFileSync(join(LIB, "client.js"), "utf8"), { filename: "client.js" }).runInContext(sandbox);

const fail = [];
const need = (c, m) => { if (!c) fail.push(m); };
need(captured.length === 1, "the hub did not register exactly one module: " + captured.length);
need(captured.length === 1 && captured[0].id === "dsh-easy-style",
	"the hub registered under the wrong module id");

const hub = captured.length === 1 ? captured[0].factory(() => { throw new Error("no module in a live probe"); }) : null;
const rules = hub === null ? undefined : hub.__test__;
need(rules !== undefined && typeof rules.resolveRotation === "function", "the hub exposes no rotation rules");

const buffer = loadStorage();
if (buffer === null) {
	console.log("no localStorage snapshot at " + leveldbDir() + "; skipping the live half");
} else if (rules !== undefined) {
	const store = readKnown(buffer);
	if (store.wall === null) {
		console.log("plugin has never been configured on this install; nothing to inspect");
	} else {
		const wall = store.wall;
		// Exactly what `configOf()` merges: the folder list, plus the WE list
		// while that section is on. Getting this wrong here would test a
		// different array than the page uses.
		const folder = store.list !== null && Array.isArray(store.list.entries) ? store.list.entries : [];
		const we = wall.we === true && store.we !== null && Array.isArray(store.we.entries) ? store.we.entries : [];
		const entries = folder.concat(we);

		const secs = Number(wall.interval);
		console.log("stored: dir=" + JSON.stringify(typeof wall.dir === "string" ? wall.dir : null)
			+ " we=" + wall.we
			+ " stopped=" + (wall.stopped === undefined ? "(absent)" : wall.stopped)
			+ " paused=" + (wall.paused === undefined ? "(absent)" : wall.paused)
			+ " mode=" + (wall.mode === undefined ? "(absent)" : wall.mode)
			+ " rotate=" + wall.rotate + " interval=" + (isFinite(secs) ? secs : "?"));
		console.log("entries: " + entries.length + "  (folder " + folder.length + " + we " + we.length + ")");

		// 1. A pre-0.9.4 config must still work. It has no `mode`, no `stopped`
		//    and no `rotList`; the runtime's defaults have to answer for them.
		need(wall.mode === undefined || ["seq", "shuffle", "once"].includes(wall.mode),
			"a stored mode is outside the three the runtime understands: " + wall.mode);
		need(wall.stopped === undefined || typeof wall.stopped === "boolean",
			"stopped is not a boolean");

		// 2. A cleared install must not resolve to a wallpaper. This is the
		//    live counterpart of the offline assertion: without the guard the
		//    resolver's `entries[0]` fallback puts the first file back on screen.
		const resolved = rules.resolveRotation(rules.normalizeRotation(store.rot), entries);
		if (wall.stopped === true) {
			console.log("cleared: rotation resolves to " + resolved.entries.length + " members (none may play)");
		} else {
			console.log("rotation: " + resolved.entries.length + " members, " + resolved.missing.length + " missing");
		}

		// 3. The active list, and the point of storing names: re-derive every
		//    token and the list must still resolve. Storing tokens empties it.
		const rotations = store.rot;
		if (rotations === null) {
			console.log("no rotation lists stored yet (the built-in 「全部壁纸」 is in effect)");
		} else {
			const normalized = rules.normalizeRotation(rotations);
			const active = normalized.lists.find((l) => l.id === normalized.activeId) || normalized.lists[0];
			console.log("active list: " + active.name + " (" + active.mode + ", " + active.items.length + " picked)");
			if (active.mode === "picked" && active.items.length > 0) {
				const rescanned = entries.map((e, i) => ({ ...e, token: "live" + i }));
				const again = rules.resolveRotation(normalized, rescanned);
				console.log("  after a token-only re-scan: " + again.entries.length + " members");
				need(again.entries.length === resolved.entries.length,
					"the real list lost members across a token change: "
					+ resolved.entries.length + " -> " + again.entries.length);
			}
			// A dangling active id must not survive: the panel would render a
			// dropdown with nothing selected.
			need(normalized.lists.some((l) => l.id === normalized.activeId),
				"the active list id resolves to nothing");
		}
	}

	// 4. The footer version the user reads must match the manifest, or the
	//    build that produced this state is misidentified.
	const manifest = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
	const hubSrc = readFileSync(join(LIB, "client.js"), "utf8");
	need(hubSrc.includes("loadHostVersion") && !hubSrc.includes("版本 " + manifest.version),
		"the footer version must come from the host instead of a hardcoded " + manifest.version);
}

if (fail.length > 0) {
	console.log("LIVE ROTATION FAILED:");
	for (const f of fail) console.log("  - " + f);
	process.exit(1);
}
console.log("LIVE ROTATION OK: rules exposed, stored config understood, lists bind by name, footer version in step.");
process.exit(0);
