// Runtime proof that the hub's token skeleton actually inherits DSH's theme.
//
// This cannot be done by reading source: `var()` on a custom property resolves
// at the element that *declares* it, so a skeleton on `:root` silently loses to
// its own fallbacks when the host defines `--dsw-alias-*` on `body` (which this
// DSH build does). This script extracts the real skeleton, renders it in a
// headless engine against a stand-in host theme, and reads computed values.
//
//   node scripts/probe-tokens.mjs
//
// Skips (exit 0) when no Chromium-family browser is available.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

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

// ── pull the skeleton out of lib/client.js exactly as the browser sees it ──
function extractSkeleton() {
	const src = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
	const start = src.indexOf("style.textContent = [");
	const end = src.indexOf('].join("\\n");', start);
	if (start === -1 || end === -1) {
		console.error("probe-tokens: could not locate the hub stylesheet array");
		return null;
	}
	const literal = src.slice(start + "style.textContent = [".length, end);

	// Evaluate the array literal instead of hand-parsing quotes: the sheet mixes
	// single- and double-quoted lines and contains apostrophes in comments, which
	// any regex-based splitter gets wrong.
	let css;
	try {
		const constants = sourceConstants(src, [
			"PLATE_ID", "PERSONAL_EXEMPT", "SHELL_FRAME_SELECTOR", "POPUP_HOST_MATCH", "POPUP_SURFACE_MATCH", "POPUP_HOST_EXEMPT"
		]);
		css = vm.runInNewContext("[" + literal + "]", constants, { timeout: 1000 }).join("\n");
	} catch (error) {
		console.error("probe-tokens: stylesheet evaluation failed: " + error.message);
		return null;
	}

	// The skeleton block plus any theme-scoped overrides that follow it.
	const from = css.search(/(?:^|\n)\s*(?:body|:root)\s*\{/);
	if (from === -1) return null;
	const rest = css.slice(from);
	const darkAt = rest.search(/(?:^|\n)\s*body\[[^\]]+\]\s*\{/);
	if (darkAt === -1) {
		const close = rest.indexOf("\n}");
		return close === -1 ? rest : rest.slice(0, close + 2);
	}
	const afterDark = rest.slice(darkAt);
	const darkClose = afterDark.indexOf("\n}");
	const sliceEnd = darkClose === -1 ? rest.length : darkAt + darkClose + 2;
	return rest.slice(0, sliceEnd);
}

const STAND_IN = `
  /* Mirrors DSH's design-platform.css: alias tokens are declared on body. */
  body {
    --dsw-alias-bg-base: rgb(255, 255, 255);
    --dsw-alias-bg-layer-1: rgb(248, 248, 250);
    --dsw-alias-bg-layer-2: rgb(240, 240, 244);
    --dsw-alias-border-l1: rgb(230, 230, 235);
    --dsw-alias-border-l2: rgb(214, 214, 220);
    --dsw-alias-border-l4: rgb(180, 180, 190);
    --dsw-alias-label-primary: rgb(20, 20, 24);
    --dsw-alias-label-secondary: rgb(80, 80, 90);
    --dsw-alias-label-tertiary: rgb(130, 130, 140);
    --dsw-alias-label-caption: rgb(150, 150, 160);
    --dsw-alias-brand-primary: rgb(20, 20, 24);
    --dsw-alias-brand-primary-new-colorprimary-new-color: rgb(37, 99, 235);
    --dsw-static-deepseek-300: rgb(183, 200, 254);
    --dsw-static-deepseek-400: rgb(122, 170, 255);
    --dsw-static-deepseek-450: rgb(86, 134, 254);
    --dsw-alias-state-error-primary: rgb(200, 40, 60);
    --dsw-alias-interactive-bg-hover: rgba(0, 0, 0, 0.05);
    --dsw-alias-button-ghost-active-fill: rgba(0, 0, 0, 0.09);
    --dsw-alias-bg-mask-1: rgba(0, 0, 0, 0.5);
    --dsw-alias-bg-mask-2: rgba(0, 0, 0, 0.45);
    --dsw-radius-sm: 8px;
    --dsw-font-family: "Probe Sans", sans-serif;
    --ds-font-family-code: "Probe Mono", monospace;
  }
  body[data-ds-dark-theme] {
    --dsw-alias-bg-base: rgb(16, 16, 20);
    --dsw-alias-bg-layer-2: rgb(32, 32, 38);
    --dsw-alias-label-primary: rgb(240, 240, 245);
    --dsw-alias-label-secondary: rgb(180, 180, 190);
    --dsw-alias-label-tertiary: rgb(150, 150, 160);
    --dsw-alias-label-caption: rgb(130, 130, 140);
    --dsw-alias-brand-primary-new-colorprimary-new-color: rgb(120, 170, 255);
  }
`;

function buildPage(skeleton) {
	return `<!doctype html>
<html><head><meta charset="utf-8">
<style>${STAND_IN}</style>
<style id="plug">${skeleton.replace(/<\/style/gi, "<\\/style")}</style>
</head><body><div id="o"></div>
<script>
  const read = () => {
    const cs = getComputedStyle(document.body);
    const g = (n) => cs.getPropertyValue(n).trim();
    return { ink: g("--easy-ink"), panel2: g("--easy-panel-2"), text: g("--easy-text"),
      textDim: g("--easy-text-dim"), paper: g("--easy-paper"), accent: g("--easy-accent"),
      accent3: g("--easy-accent-3"), mono: g("--easy-mono") };
  };
  const light = read();
  document.body.setAttribute("data-ds-dark-theme", "");
  const dark = read();
  document.title = JSON.stringify({ light, dark });
<\/script>
</body></html>`;
}

function run() {
	const skeleton = extractSkeleton();
	if (skeleton === null) {
		console.error("could not find the token skeleton in lib/client.js");
		return 2;
	}

	const browsers = [
		"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
		"C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
	].filter((p) => existsSync(p));
	if (browsers.length === 0) {
		console.log("SKIP: no Chromium-family browser available for a runtime probe");
		return 0;
	}

	const dir = mkdtempSync(join(tmpdir(), "easy-probe-"));
	const file = join(dir, "probe.html");
	writeFileSync(file, buildPage(skeleton), "utf8");

	let dom = "";
	for (const exe of browsers) {
		try {
			dom = execFileSync(exe, [
				"--headless=new", "--disable-gpu", "--no-sandbox",
				`--user-data-dir=${join(dir, "profile")}`,
				"--dump-dom", "--virtual-time-budget=3000",
				"file:///" + file.replace(/\\/g, "/")
			], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
			if (dom.includes("<title>")) break;
		} catch (error) { /* try the next browser */ }
	}
	rmSync(dir, { recursive: true, force: true });

	const title = /<title>([\s\S]*?)<\/title>/.exec(dom);
	if (title === null) {
		console.error("no result from any engine");
		return 2;
	}
	const data = JSON.parse(title[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));

	const failures = [];
	const need = (cond, msg) => { if (!cond) failures.push(msg); };

	// Host values must win; a losing skeleton returns its own dark fallbacks.
	need(data.light.ink.includes("255, 255, 255"), "ink should be the light host base");
	need(data.light.panel2.includes("240, 240, 244"), "panel should be the light host layer");
	need(data.light.text.includes("80, 80, 90"), "body text should be the host secondary tier");
	need(data.dark.text.includes("180, 180, 190"), "body text should follow dark mode");
	need(data.light.paper.includes("20, 20, 24"), "headings should be the host primary tier");
	// The accent is a host blue step, and it must shift per theme: the lighter
	// step on dark, a mid step on light, so text stays readable on both.
	need(data.light.accent.includes("86, 134, 254"), "light accent should be the mid host step");
	need(data.dark.accent.includes("183, 200, 254"), "dark accent should be the palest host step");
	need(data.light.accent !== data.dark.accent, "the accent should differ between themes");
	console.log("   accent light " + data.light.accent + "  dark " + data.dark.accent);
	// The console inherits the host's sans stack directly (`font-family: inherit`),
	// so what must survive here is the code stack the hint bubble uses.
	need(data.light.mono.includes("Probe Mono"), "code font should come from the host");

	// Three text tiers must stay distinct in both themes.
	need(data.light.text !== data.light.paper, "heading and body collapse (light)");
	need(data.light.text !== data.light.textDim, "body and dim collapse (light)");
	need(data.dark.text !== data.dark.paper, "heading and body collapse (dark)");
	need(data.dark.text !== data.dark.textDim, "body and dim collapse (dark)");

	if (failures.length > 0) {
		console.log("PROBE FAILED:");
		for (const f of failures) console.log("  - " + f);
		console.log("\ncomputed (light):", JSON.stringify(data.light));
		return 1;
	}
	console.log("PROBE OK: the skeleton inherits the host theme in both modes.");
	console.log("  light:", data.light.paper, "/", data.light.text, "/", data.light.textDim, " accent", data.light.accent);
	console.log("  dark: ", data.dark.paper, "/", data.dark.text, "/", data.dark.textDim, " accent", data.dark.accent);
	return 0;
}

process.exit(run());
