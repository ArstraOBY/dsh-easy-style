// 界面不透明度 under BOTH stylesheets: the wallpaper chunk and the hub.
//
//   node scripts/probe-ui-cascade.mjs
//
// Why this exists: `probe-ui-layout.mjs` loads only the hub's stylesheet, so it
// measured the frame tint in isolation and stayed green while the real page had
// the wallpaper chunk's stylesheet loaded AFTER it. That chunk's structural
// clear (same specificity, later in document order) cleared the frame and its
// ::before to `transparent`, so with a wallpaper playing the slider did nothing
// at any value. This probe loads the real host layout rules, the real hub
// stylesheet and the real wallpaper stylesheet in that order — the way the page
// actually composes them — and reads computed colours off the live DOM.
//
// It also covers the pack plate (底板): it must sit BELOW the interface so
// 100% hides it and 0% lets it through, and while a plate exists the frame's
// inner surfaces must yield under the ui gate.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
const WALL = readFileSync(join(ROOT, "lib", "client.wallpaper.js"), "utf8");

function sourceConstants(src, names) {
	const found = names.map((name) => {
		const match = new RegExp("\\bconst\\s+" + name + "\\s*=").exec(src);
		if (match === null) throw new Error("missing declaration for " + name);
		return { name, at: match.index };
	}).sort((a, b) => a.at - b.at);
	const blocks = found.map(({ name, at }) => {
		let depth = 0;
		let quote = "";
		for (let i = at; i < src.length; i += 1) {
			const ch = src[i];
			const next = src[i + 1];
			if (quote !== "") {
				if (ch === "\\") i += 1;
				else if (ch === quote) quote = "";
				continue;
			}
			if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
			if (ch === "/" && next === "/") { i = src.indexOf("\n", i) - 1; continue; }
			if (ch === "/" && next === "*") {
				const end = src.indexOf("*/", i + 2);
				if (end === -1) throw new Error("unterminated comment in " + name);
				i = end + 1;
				continue;
			}
			if ("([{".includes(ch)) depth += 1;
			else if (")]}".includes(ch)) depth -= 1;
			else if (ch === ";" && depth === 0) return src.slice(at, i + 1);
		}
		throw new Error("unterminated declaration for " + name);
	});
	const code = "(() => {\n" + blocks.join("\n") + "\nreturn {" + names.join(", ") + "};\n})()";
	return vm.runInNewContext(code, Object.create(null), { timeout: 1000 });
}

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

function extractHubCss() {
	const start = HUB.indexOf("style.textContent = [");
	const end = HUB.indexOf('].join("\\n");', start);
	if (start === -1 || end === -1) {
		console.error("probe-ui-cascade: could not locate the hub stylesheet array");
		return null;
	}
	const literal = HUB.slice(start + "style.textContent = [".length, end);
	try {
		const constants = sourceConstants(HUB, [
			"PLATE_ID", "PERSONAL_EXEMPT", "SHELL_FRAME_SELECTOR", "POPUP_HOST_MATCH", "POPUP_SURFACE_MATCH", "POPUP_HOST_EXEMPT"
		]);
		return vm.runInNewContext("[" + literal + "]", constants, { timeout: 3000 }).join("\n");
	} catch (error) {
		console.error("probe-ui-cascade: hub stylesheet evaluation failed: " + error.message);
		return null;
	}
}

function extractWallCss() {
	const start = WALL.indexOf("node.textContent = [");
	const end = WALL.indexOf('].join("\\n");', start);
	if (start === -1 || end === -1) {
		console.error("probe-ui-cascade: could not locate the wallpaper stylesheet array");
		return null;
	}
	const literal = WALL.slice(start + "node.textContent = [".length, end);
	try {
		const constants = sourceConstants(WALL, [
			"LAYER_ID", "STYLE_ID", "SHELL_FRAME", "POPUP_MATCH", "POPUP_EXEMPT", "HOST_ATTR"
		]);
		return vm.runInNewContext("[" + literal + "]", constants, { timeout: 3000 }).join("\n");
	} catch (error) {
		console.error("probe-ui-cascade: wallpaper stylesheet evaluation failed: " + error.message);
		return null;
	}
}

const hubCss = extractHubCss();
const wallCss = extractWallCss();
if (hubCss === null || wallCss === null) {
	console.error("could not extract the hub or wallpaper stylesheet");
	process.exit(2);
}

// The host rules that decide the surfaces this plugin sits on. Copied from
// DSH's AppFrame.module.css + design-platform.css (the parts that paint or
// clear a background); the point of the probe is the CASCADE, not DSH itself.
const HOST_CSS = `
  html, body, #root { height: 100%; margin: 0; }
  body[data-ds-dark-theme] {
    --dsw-alias-bg-base: rgb(21, 21, 23);
    --dsw-alias-bg-layer-1: rgb(35, 35, 36);
    --dsw-alias-bg-layer-2: rgb(44, 44, 46);
    --dsw-alias-label-primary: rgb(240, 240, 245);
    --dsw-alias-label-secondary: rgb(180, 180, 190);
    --dsw-alias-label-tertiary: rgb(150, 150, 160);
    --dsw-alias-label-caption: rgb(130, 130, 140);
    --dsw-alias-border-l2: rgba(255,255,255,0.12);
    --dsw-alias-border-l4: rgba(255,255,255,0.2);
    --dsw-alias-state-error-primary: rgb(240,114,141);
    --dsw-static-deepseek-450: rgb(86,134,254);
    --dsw-static-deepseek-300: rgb(183,200,254);
    --dsw-specific-sidebar-fill: rgb(27, 27, 28);
  }
  body { background-color: var(--dsw-alias-bg-base); }
  .mP3x-q_frame {
    position: relative; display: grid; grid-template-rows: minmax(0, 1fr) auto;
    height: 100%; box-sizing: border-box; overflow: hidden;
    background: var(--dsw-alias-bg-base);
  }
  [data-windows-titlebar] .mP3x-q_frame {
    box-sizing: border-box; padding-top: var(--dsh-windows-titlebar-height);
    background: var(--dsw-specific-sidebar-fill);
  }
  [data-windows-titlebar] .mP3x-q_frame::before {
    content: ''; position: absolute; inset: 0 0 auto;
    height: var(--dsh-windows-titlebar-height);
    background: var(--dsw-specific-sidebar-fill);
  }
  [data-windows-titlebar] .mP3x-q_centerCol { background: var(--dsw-alias-bg-base); }
  .mP3x-q_sidebarCol { background: var(--dsw-specific-sidebar-fill); }
  .mP3x-q_centerCol { display: flex; flex-direction: column; overflow: hidden; }
  .wtg9ga_root { height: 100%; background: var(--dsw-specific-sidebar-fill); }
  .conv-root { height: 100%; background: var(--dsw-alias-bg-base); }
`;

const DRIVER = `
<script>
(function () {
	const out = {};
	const frame = document.querySelector(".mP3x-q_frame");
	const side = document.querySelector(".mP3x-q_sidebarCol");
	const root = document.querySelector(".wtg9ga_root");
	const center = document.querySelector(".mP3x-q_centerCol");
	const conv = document.querySelector(".conv-root");
	const body = document.body;

	const alphaOf = function (css) {
		if (!css || css === "transparent" || css === "none") return 0;
		const open = css.indexOf("(");
		const close = css.lastIndexOf(")");
		if (open < 0 || close <= open) return 1;
		const inner = css.slice(open + 1, close);
		if (css.indexOf("color(") === 0) {
			const slash = inner.lastIndexOf("/");
			if (slash < 0) return 1;
			return Number(inner.slice(slash + 1).trim());
		}
		const parts = inner.split(",");
		if (parts.length >= 4) return Number(parts[3].trim());
		return 1;
	};

	const setUi = function (value) {
		body.style.setProperty("--easy-ui-a", value + "%");
		body.style.setProperty("--easy-ui-frac", String(value / 100));
		if (value < 100) body.setAttribute("data-easy-ui", "on");
		else body.removeAttribute("data-easy-ui");
	};
	const setWall = function (on) {
		if (on) body.setAttribute("data-easy-wall", "");
		else body.removeAttribute("data-easy-wall");
	};
	let plate = null;
	const setPlate = function (on) {
		if (on && plate === null) {
			plate = document.createElement("div");
			plate.id = "easy-plate-layer";
			plate.setAttribute("aria-hidden", "true");
			plate.style.backgroundImage = "linear-gradient(180deg, rgba(255,0,255,0.8), rgba(255,0,255,0.8))";
			document.body.appendChild(plate);
			document.body.setAttribute("data-easy-plate-active", "on");
		} else if (!on && plate !== null) {
			plate.remove();
			plate = null;
			document.body.removeAttribute("data-easy-plate-active");
		}
	};
	const read = function () {
		const fs = getComputedStyle(frame);
		return {
			frameA: alphaOf(fs.backgroundColor),
			beforeA: alphaOf(getComputedStyle(frame, "::before").backgroundColor),
			afterA: alphaOf(getComputedStyle(frame, "::after").backgroundColor),
			sideA: alphaOf(getComputedStyle(side).backgroundColor),
			rootA: alphaOf(getComputedStyle(root).backgroundColor),
			centerA: alphaOf(getComputedStyle(center).backgroundColor),
			convA: alphaOf(getComputedStyle(conv).backgroundColor),
			plateZ: plate === null ? null : getComputedStyle(plate).zIndex,
			uiAttr: body.getAttribute("data-easy-ui"),
			wallAttr: body.getAttribute("data-easy-wall")
		};
	};

	setPlate(false);
	setWall(true);
	setUi(30); out.wallOn_30 = read();
	setUi(0); out.wallOn_0 = read();
	setUi(100); out.wallOn_100 = read();

	setWall(false);
	setPlate(true);
	setUi(30); out.plateOn_30 = read();
	setUi(0); out.plateOn_0 = read();
	setUi(100); out.plateOn_100 = read();

	setPlate(false);
	setUi(30); out.none_30 = read();

	setWall(true);
	setPlate(true);
	setUi(0); out.both_0 = read();
	setUi(100); out.both_100 = read();

	document.title = "RESULT:" + JSON.stringify(out);
})();
<\/script>`;

const page = [
	"<!doctype html>",
	"<html data-windows-titlebar style=\"--dsh-windows-titlebar-height:40px\">",
	"<head><meta charset=\"utf-8\"><title>pending</title>",
	"<style id=\"host\">" + HOST_CSS + "</style>",
	"<style id=\"hub\">" + hubCss.replace(/<\/style/gi, "<\\/style") + "</style>",
	"<style id=\"wall\">" + wallCss.replace(/<\/style/gi, "<\\/style") + "</style>",
	"</head><body data-ds-dark-theme data-easy-pack=\"qingxiao\">",
	"<div id=\"root\"><div data-slot=\"root\" style=\"height:100%;display:contents\">",
	"  <div class=\"mP3x-q_frame\">",
	"    <div class=\"mP3x-q_sidebarCol\"><div class=\"wtg9ga_root\">sidebar</div></div>",
	"    <div class=\"mP3x-q_centerCol\"><div class=\"conv-root\">center</div></div>",
	"  </div>",
	"</div></div>",
	"<div id=\"easy-wallpaper\" aria-hidden=\"true\"><div class=\"easy-wall-scrim\"></div></div>",
	DRIVER,
	"</body></html>"
].join("\n");

const dir = mkdtempSync(join(tmpdir(), "easy-ui-cascade-"));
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

const near = (value, expected) => typeof value === "number" && Math.abs(value - expected) < 0.02;
const clear = (state) => state.sideA === 0 && state.rootA === 0 && state.centerA === 0 && state.convA === 0;
const opaque = (state) => state.sideA === 1 && state.rootA === 1 && state.centerA === 1 && state.convA === 1;

// ── wallpaper on: the frame carries the tint at 30, clear at 0, native at 100 ──
need(near(out.wallOn_30.frameA, 0.3), "wallpaper on, 30%: frame must be tinted to ~0.3 (got " + out.wallOn_30.frameA + ")");
need(out.wallOn_30.beforeA === 0, "wallpaper on, 30%: titlebar band must be transparent (got " + out.wallOn_30.beforeA + ")");
need(clear(out.wallOn_30), "wallpaper on, 30%: inner surfaces must yield (got " + JSON.stringify(out.wallOn_30) + ")");
need(out.wallOn_0.frameA === 0 && out.wallOn_0.beforeA === 0, "wallpaper on, 0%: frame and band must be fully clear");
need(clear(out.wallOn_0), "wallpaper on, 0%: inner surfaces must yield");
need(out.wallOn_100.uiAttr === null, "wallpaper on, 100%: the ui gate must be dropped");
need(opaque(out.wallOn_100), "wallpaper on, 100%: native opaque UI must hide the wallpaper (got " + JSON.stringify(out.wallOn_100) + ")");
need(near(out.wallOn_100.frameA, 1), "wallpaper on, 100%: frame must be native opaque (got " + out.wallOn_100.frameA + ")");
need(near(out.wallOn_100.beforeA, 1), "wallpaper on, 100%: titlebar band must be native opaque (got " + out.wallOn_100.beforeA + ")");

// ── pack plate without wallpaper: below the interface, and the UI yields ──
need(out.plateOn_30.plateZ === "-1", "the plate layer must sit at z-index -1 (got " + out.plateOn_30.plateZ + ")");
need(out.plateOn_30.frameA === 0, "plate on, 30%: frame must yield to the plate (got " + out.plateOn_30.frameA + ")");
need(out.plateOn_30.beforeA === 0, "plate on, 30%: titlebar band must be transparent (got " + out.plateOn_30.beforeA + ")");
need(clear(out.plateOn_30), "plate on, 30%: inner surfaces must yield to the plate (got " + JSON.stringify(out.plateOn_30) + ")");
need(out.plateOn_0.frameA === 0 && out.plateOn_0.beforeA === 0, "plate on, 0%: frame and band must be clear");
need(clear(out.plateOn_0), "plate on, 0%: inner surfaces must yield");
need(opaque(out.plateOn_100), "plate on, 100%: native opaque UI must hide the plate (got " + JSON.stringify(out.plateOn_100) + ")");
need(near(out.plateOn_100.frameA, 1), "plate on, 100%: frame must be native opaque (got " + out.plateOn_100.frameA + ")");

// ── no wallpaper, no plate: the native opaque UI stays untouched ──
need(near(out.none_30.frameA, 0.3), "no plate: frame still carries the 30% tint");
need(opaque(out.none_30), "no plate: inner surfaces keep their native fill (got " + JSON.stringify(out.none_30) + ")");

// ── both layers at once ──
need(out.both_0.frameA === 0 && clear(out.both_0), "both layers, 0%: frame and inner surfaces must be clear");
need(out.both_100.uiAttr === null && opaque(out.both_100), "both layers, 100%: native opaque UI must hide both");

if (fails.length > 0) {
	console.error("probe result: " + JSON.stringify(out));
	console.error("FAIL");
	for (const f of fails) console.error("  - " + f);
	process.exit(1);
}
console.log("UI CASCADE RUNTIME OK — 界面不透明度 survives both stylesheets, and the plate sits below the interface");
