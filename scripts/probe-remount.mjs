// Remount hygiene: a style pack that is replaced while its async boot is
// still in flight must not leave a second full-screen plate layer behind.
//
//   node scripts/probe-remount.mjs
//
// Why this exists: the plate is `position: fixed; inset: 0` and paints the
// pack's darkest gradient. `plateLayer()` used to create + append its own
// node unconditionally, and `unmountPack()` deliberately never swept it
// (it carries no `data-easy-fx`, so a style switch cannot delete the layer
// the next pack is about to repaint). Together that meant every mount that
// landed after its own cleanup left one more layer in the page — the画面
// getting darker and darker, one reload at a time.
//
// The browser is the only honest engine for this: the defect is a DOM
// side effect of a race, and a source-level grep cannot see it.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = readFileSync(join(ROOT, "lib", "client.js"), "utf8");

const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));
if (browsers.length === 0) {
	console.log("SKIP: no Chromium-family browser available");
	process.exit(0);
}

const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

const DRIVER = `
<script>
(function () {
	const out = {};
	const PACK_ID = "qingxiao";
	const PLATE = "linear-gradient(180deg, rgba(8,22,31,0.97), rgba(6,16,25,1))";
	let pending = [];
	function makeRequire() {
		const req = function (spec) { throw new Error("no sync require: " + spec); };
		req.async = function () {
			return new Promise(function (resolve) {
				pending.push(function () {
					resolve({ default: {
						id: PACK_ID,
						mount: function (api) {
							api.plate(PLATE);
							return function () { api.clearPlate(); };
						}
					} });
				});
			});
		};
		return req;
	}
	const layers = function () { return document.querySelectorAll("#easy-plate-layer").length; };
	const delay = function () { return new Promise(function (r) { setTimeout(r, 60); }); };
	const settle = async function () { pending.splice(0).forEach(function (fn) { fn(); }); await delay(); };
	const disposeNow = function () { pending.splice(0).forEach(function (fn) { fn(); }); };
	function ctxOf() {
		const list = [];
		return {
			theme: null,
			effect: function (fn) { list.push(fn()); },
			slots: { inject: function () {}, register: function () {} },
			dispose: function () { list.splice(0).forEach(function (d) { if (typeof d === "function") d(); }); }
		};
	}
	try { localStorage.setItem("easy-cfg", JSON.stringify({ pack: PACK_ID })); } catch (error) { out.storage = String(error); }
	const errs = [];
	console.error = function () { errs.push(Array.prototype.map.call(arguments, function (a) { return String(a && a.stack || a); }).join(" ")); };
	const mod = window.__SPEC.factory(makeRequire());
	(async function () {
		// 1. A mount that lands after its own cleanup has already run.
		const c1 = ctxOf();
		mod.apply(c1);
		disposeNow();
		c1.dispose();
		await delay();
		out.afterLate = layers();
		// 2. Two applies overlapping, then both mounts landing together.
		const c2 = ctxOf();
		mod.apply(c2);
		const c3 = ctxOf();
		mod.apply(c3);
		await settle();
		out.overlap = layers();
		c2.dispose();
		c3.dispose();
		out.afterOverlapCleanup = layers();
		// 3. The ordinary path: apply, mount, dispose, apply again.
		const c4 = ctxOf();
		mod.apply(c4);
		await settle();
		out.normal = layers();
		c4.dispose();
		out.cleaned = layers();
		out.errors = errs.slice(0, 5);
		document.title = "RESULT:" + JSON.stringify(out);
	}()).catch(function (error) {
		document.title = "RESULT:" + JSON.stringify({ error: String(error && error.stack || error) });
	});
})();
<\/script>`;
const page = [
	"<!doctype html>",
	"<html><head><meta charset=\"utf-8\"><title>pending</title></head><body>",
	"<div id=\"app\"></div>",
	"<script>window.__ModuleLoader__ = { load: function (spec) { window.__SPEC = spec; } };<\/script>",
	"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "<\/script>",
	DRIVER,
	"</body></html>"
].join("\n");

const dir = mkdtempSync(join(tmpdir(), "easy-remount-"));
const file = join(dir, "probe.html");
writeFileSync(file, page, "utf8");

let dom = "";
try {
	const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
		"--user-data-dir=" + join(dir, "profile"), "--virtual-time-budget=8000", "--dump-dom", "file:///" + file.replace(/\\/g, "/")];
	dom = execFileSync(browsers[0], args, { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
} catch (error) {
	console.error("browser run failed: " + String(error && error.message || error));
	process.exit(2);
} finally {
	try { rmSync(dir, { recursive: true, force: true }); } catch (error) { /* windows lock */ }
}

const found = /RESULT:(\{[^<]*\})/.exec(dom);
if (found === null) {
	console.error("the probe page produced no result");
	console.error(dom.slice(0, 2000));
	process.exit(2);
}
const out = JSON.parse(found[1]);
if (out.error !== undefined) {
	console.error("the probe page threw: " + out.error);
	process.exit(2);
}

// A mount that lands after its cleanup must leave nothing behind: the layer
// is the pack's, and the pack is gone.
need(out.afterLate === 0, "a mount landing after its own cleanup must not paint a layer (got " + out.afterLate + ")");
// Two applies overlapping must still own exactly one plate layer.
need(out.overlap === 1, "two overlapping applies must not stack plate layers (got " + out.overlap + ")");
// Cleaning both up must take the layer with them.
need(out.afterOverlapCleanup === 0, "unmounting both applies must leave no plate layer (got " + out.afterOverlapCleanup + ")");
// The ordinary path still paints exactly one.
need(out.normal === 1, "an ordinary reload must paint exactly one plate layer (got " + out.normal + ")");
need(out.cleaned === 0, "unmounting must remove the plate layer (got " + out.cleaned + ")");
if (fails.length > 0) {
	console.error("probe result: " + JSON.stringify(out));
	console.error("FAIL");
	for (const f of fails) console.error("  - " + f);
	process.exit(1);
}
console.log("REMOUNT RUNTIME OK — one plate layer across a late mount and two reloads");