// 对话高度 / 界面不透明度 / 留白高度: the three layout numbers 0.25.0 moved,
// measured in a real engine rather than grepped out of the source.
//
//   node scripts/probe-ui-layout.mjs
//
// Why a browser: the rules live in a stylesheet, and a stylesheet can be
// discarded without the source looking wrong — an invalid selector or an
// unsupported function costs one warning the build never sees. The probe
// builds the host's own shape (`_frame > _sidebarCol` for the frame,
// `data-conversation-content[data-content-phase=active] > data-composer-seat`
// for the gap), applies the plugin, and reads `getComputedStyle`.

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
	const errs = [];
	// The host's own shape: the frame rule is [class*='_frame']:has(>
	// [class*='_sidebarCol']), so the sidebar column is a direct child.
	const frame = document.createElement("div");
	frame.className = "wtg9ga_frame";
	const side = document.createElement("div");
	side.className = "wtg9ga_sidebarCol";
	frame.appendChild(side);
	document.body.appendChild(frame);
	// The composer seat sits beside the scroll body inside the conversation
	// shell, and only the active phase may be given a gap.
	const shell = document.createElement("div");
	shell.setAttribute("data-conversation-content", "");
	shell.setAttribute("data-content-phase", "active");
	const seat = document.createElement("div");
	seat.setAttribute("data-composer-seat", "");
	shell.appendChild(seat);
	document.body.appendChild(shell);
	const hero = document.createElement("div");
	hero.setAttribute("data-conversation-content", "");
	hero.setAttribute("data-content-phase", "hero");
	const heroSeat = document.createElement("div");
	heroSeat.setAttribute("data-composer-seat", "");
	hero.appendChild(heroSeat);
	document.body.appendChild(hero);

	// Alpha out of any computed colour form, without a regular expression:
	// this text is embedded in a template literal, where a backslash is eaten.
	const alphaOf = function (css) {
		if (!css || css === "transparent" || css === "none") return 0;
		const open = css.indexOf("(");
		const close = css.lastIndexOf(")");
		if (open < 0 || close <= open) return 1;
		const body = css.slice(open + 1, close);
		if (css.indexOf("color(") === 0) {
			const slash = body.lastIndexOf("/");
			if (slash < 0) return 1;
			return Number(body.slice(slash + 1).trim());
		}
		const parts = body.split(",");
		if (parts.length >= 4) return Number(parts[3].trim());
		return 1;
	};
	const read = function () {
		return {
			frameBg: getComputedStyle(frame).backgroundColor,
			frameAlpha: alphaOf(getComputedStyle(frame).backgroundColor),
			seatMargin: getComputedStyle(seat).marginTop,
			heroMargin: getComputedStyle(heroSeat).marginTop
		};
	};
	const requireStub = function (spec) { throw new Error("no sync require: " + spec); };
	requireStub.async = function () { return Promise.reject(new Error("no async require")); };
	console.error = function () { errs.push(Array.prototype.map.call(arguments, function (a) { return String(a && a.stack || a); }).join(" ")); };
	const applyWith = function (next) {
		localStorage.setItem("easy-cfg", JSON.stringify(next));
		const list = [];
		const ctx = {
			theme: null,
			effect: function (fn) { list.push(fn()); },
			slots: { inject: function () {}, register: function () {} },
			dispose: function () { list.splice(0).forEach(function (d) { if (typeof d === "function") d(); }); }
		};
		mod.apply(ctx);
		return ctx;
	};
	const vars = function () {
		const s = document.body.style;
		return {
			uiA: s.getPropertyValue("--easy-ui-a"),
			uiFrac: s.getPropertyValue("--easy-ui-frac"),
			gap: s.getPropertyValue("--easy-chat-gap"),
			pad: s.getPropertyValue("--easy-scroll-pad"),
			uiAttr: document.body.getAttribute("data-easy-ui"),
			pinAttr: document.body.getAttribute("data-easy-pin")
		};
	};
	var mod = null;
	try {
		mod = window.__SPEC.factory(requireStub);
		// 1. The shipped defaults.
		localStorage.removeItem("easy-cfg");
		var c1 = applyWith({});
		out.fresh = read();
		out.freshVars = vars();
		c1.dispose();
		// 2. Every number non-default, with the pin on.
		var c2 = applyWith({ uiAlpha: 100, chatGap: 120, scrollPad: 60, pinBottom: true });
		out.off = read();
		out.offVars = vars();
		c2.dispose();
		// 3. The bottom of both ranges: a fully clear frame, no gap.
		var c3 = applyWith({ uiAlpha: 0, chatGap: 0 });
		out.zero = read();
		out.zeroVars = vars();
		c3.dispose();
		out.errors = errs.slice(0, 5);
	} catch (error) {
		out.error = String(error && error.stack || error);
		out.errors = errs.slice(0, 5);
	}
	document.title = "RESULT:" + JSON.stringify(out);
})();
<\/script>`;
const page = [
	"<!doctype html>",
	"<html><head><meta charset=\"utf-8\"><title>pending</title></head><body>",
	"<script>window.__ModuleLoader__ = { load: function (spec) { window.__SPEC = spec; } };<\/script>",
	"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "<\/script>",
	DRIVER,
	"</body></html>"
].join("\n");

const dir = mkdtempSync(join(tmpdir(), "easy-ui-layout-"));
const file = join(dir, "probe.html");
writeFileSync(file, page, "utf8");

let dom = "";
try {
	const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
		"--user-data-dir=" + join(dir, "profile"), "--virtual-time-budget=8000", "--dump-dom",
		"file:///" + file.replace(/\\/g, "/")];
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

// ── the shipped defaults ──
need(out.freshVars.uiAttr === "on", "界面不透明度 must gate the stylesheet at its 15% default (data-easy-ui)");
need(out.freshVars.uiA === "15%", "--easy-ui-a must be 15% by default (got " + out.freshVars.uiA + ")");
need(out.freshVars.uiFrac === "0.15", "--easy-ui-frac must be 0.15 by default (got " + out.freshVars.uiFrac + ")");
need(out.freshVars.gap === "0px", "--easy-chat-gap must be 0px by default (got " + out.freshVars.gap + ")");
need(out.freshVars.pad === "0px", "--easy-scroll-pad must be 0px by default (got " + out.freshVars.pad + ")");
// The frame is what the panels sit on, so the tint has to reach it. 15% of the
// host base colour over the page is the shipped look; a transparent frame here
// means the rule was discarded (an unsupported function costs one warning the
// build never sees).
need(out.fresh.frameAlpha > 0.05 && out.fresh.frameAlpha < 0.25,
	"the frame must be tinted to roughly 15% at the default (got " + out.fresh.frameBg + ")");
need(out.fresh.seatMargin === "0px", "the composer seat has no gap at 0px (got " + out.fresh.seatMargin + ")");
need(out.fresh.heroMargin === "0px", "the hero layout is never given the gap (got " + out.fresh.heroMargin + ")");

// ── every number at a non-default ──
need(out.offVars.uiAttr === null, "100% must drop the gate, leaving the native frame untouched (got " + out.offVars.uiAttr + ")");
need(out.offVars.uiA === "100%", "--easy-ui-a must read 100% (got " + out.offVars.uiA + ")");
need(out.off.frameAlpha === 0, "100% must paint no tint at all (got " + out.off.frameBg + ")");
need(out.off.seatMargin === "120px", "对话高度 120 must reach the composer seat (got " + out.off.seatMargin + ")");
need(out.off.heroMargin === "0px", "the gap must stay out of the hero layout (got " + out.off.heroMargin + ")");
need(out.offVars.pad === "60px", "留白高度 60 must still be published (got " + out.offVars.pad + ")");
need(out.offVars.pinAttr === "on", "the pin must follow 消息自动贴底 (got " + out.offVars.pinAttr + ")");

// ── the bottom of the ranges ──
need(out.zeroVars.uiAttr === "on", "0% still gates the stylesheet (the frame is fully clear)");
need(out.zeroVars.uiA === "0%", "--easy-ui-a must read 0% (got " + out.zeroVars.uiA + ")");
need(out.zeroVars.uiFrac === "0", "--easy-ui-frac must read 0 (got " + out.zeroVars.uiFrac + ")");
need(out.zero.frameAlpha === 0, "0% must leave the frame fully transparent (got " + out.zero.frameBg + ")");
need(out.zero.seatMargin === "0px", "a 0 gap must put the seat back (got " + out.zero.seatMargin + ")");

if (fails.length > 0) {
	console.error("probe result: " + JSON.stringify(out));
	console.error("FAIL");
	for (const f of fails) console.error("  - " + f);
	process.exit(1);
}
console.log("UI LAYOUT RUNTIME OK — frame tint, chat gap, scroll pad and their gates");
