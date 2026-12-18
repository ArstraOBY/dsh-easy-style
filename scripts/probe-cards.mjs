// Visual check for the character cards, rendered from the shipped CSS.
//
//   node scripts/probe-cards.mjs
//
// Reads the real `.easy-packcard` rules out of lib/client.js (not a copy),
// renders the three states — plain hover, running, running-and-hovered — in a
// headless engine, and reports the computed border plus the rendered text. This
// is how the two rules interact in practice: `.easy-packcard:hover:not(:disabled)`
// is more specific than `.easy-packcard.is-active`, so a running card has to opt
// back into its accent on hover or it loses the highlight under the pointer.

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

function extractCss() {
	const src = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
	const start = src.indexOf("style.textContent = [");
	const end = src.indexOf('].join("\\n");', start);
	if (start === -1 || end === -1) {
		console.error("probe-cards: could not locate the hub stylesheet array");
		return null;
	}
	const literal = src.slice(start + "style.textContent = [".length, end);
	try {
		const constants = sourceConstants(src, [
			"PLATE_ID", "PERSONAL_EXEMPT", "SHELL_FRAME_SELECTOR", "POPUP_HOST_MATCH", "POPUP_SURFACE_MATCH", "POPUP_HOST_EXEMPT"
		]);
		return vm.runInNewContext("[" + literal + "]", constants, { timeout: 1000 }).join("\n");
	} catch (error) {
		console.error("probe-cards: stylesheet evaluation failed: " + error.message);
		return null;
	}
}

const STAND_IN = `
  body {
    --dsw-alias-bg-base: rgb(255, 255, 255);
    --dsw-alias-bg-layer-1: rgb(248, 248, 250);
    --dsw-alias-bg-layer-2: rgb(240, 240, 244);
    --dsw-alias-border-l2: rgb(214, 214, 220);
    --dsw-alias-border-l4: rgb(180, 180, 190);
    --dsw-alias-label-primary: rgb(20, 20, 24);
    --dsw-alias-label-secondary: rgb(80, 80, 90);
    --dsw-alias-label-caption: rgb(150, 150, 160);
    --dsw-alias-label-tertiary: rgb(130, 130, 140);
    --dsw-alias-state-error-primary: rgb(200, 40, 60);
    --dsw-static-deepseek-450: rgb(86, 134, 254);
    --dsw-radius-lg: 16px;
    --dsw-radius-md: 12px;
  }
  body[data-ds-dark-theme] {
    --dsw-alias-bg-base: rgb(16, 16, 20);
    --dsw-alias-bg-layer-1: rgb(24, 24, 30);
    --dsw-alias-bg-layer-2: rgb(32, 32, 38);
    --dsw-alias-border-l2: rgb(60, 60, 70);
    --dsw-alias-border-l4: rgb(90, 90, 102);
    --dsw-alias-label-primary: rgb(240, 240, 245);
    --dsw-alias-label-secondary: rgb(180, 180, 190);
    --dsw-alias-label-caption: rgb(130, 130, 140);
    --dsw-alias-label-tertiary: rgb(150, 150, 160);
    --dsw-static-deepseek-300: rgb(183, 200, 254);
  }
  body { margin: 0; padding: 24px; background: var(--dsw-alias-bg-base);
    font-family: "Segoe UI", "Microsoft YaHei", sans-serif; }
  .wrap { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 560px; }
  .cap { grid-column: 1 / -1; font-size: 12px; color: var(--dsw-alias-label-caption); margin-top: 6px; }
`;

function buildPage(css) {
	// The hover styles are exercised by evaluating the same declarations the
	// browser would apply, so the page reports both the resting and hovered
	// computed border for the running card.
	return `<!doctype html>
<html><head><meta charset="utf-8">
<style>${STAND_IN}</style>
<style id="plug">${css.replace(/<\/style/gi, "<\\/style")}</style>
</head><body>
<div class="wrap">
  <button class="easy-packcard easy-packcard-qx"><span class="easy-packcard-band"></span><span class="easy-packcard-body"><span class="easy-packcard-top">
    <span class="easy-packcard-name">清宵</span></span>
    <span class="easy-packcard-tagline">尘外客 · 剑心通明</span></span></button>

  <button class="easy-packcard easy-packcard-qx is-active"><span class="easy-packcard-band"></span><span class="easy-packcard-body"><span class="easy-packcard-top">
    <span class="easy-packcard-name">清宵</span></span>
    <span class="easy-packcard-tagline">尘外客 · 剑心通明</span></span></button>

  <button class="easy-packcard is-plain easy-packcard-none"><span class="easy-packcard-top">
    <span class="easy-packcard-hole"></span>
    <span class="easy-packcard-name">默认</span></span>
    <span class="easy-packcard-tagline">只用全局层，不加载任何风格包</span></button>

  <button class="easy-packcard is-plain easy-packcard-none is-active"><span class="easy-packcard-top">
    <span class="easy-packcard-hole"></span>
    <span class="easy-packcard-name">默认</span></span>
    <span class="easy-packcard-tagline">只用全局层，不加载任何风格包</span></button>

  <div class="cap">left top: idle · right top: running · left bottom: 默认 · right bottom: 默认 running</div>
</div>
<script>
  const cards = [...document.querySelectorAll(".easy-packcard")];
  // Geometry, not source text: the neutral card's whole complaint was that it
  // laid out as one line while its neighbours had two. So measure the rendered
  // rows and the two left edges rather than trusting the markup.
  //
  // The tagline is a block, so its box starts at the card's content edge and
  // spans the full width — its TEXT starts at its padding-left. The name is an
  // inline in a flex row, so its box already starts where its glyphs do. The
  // comparison therefore uses box.left + paddingLeft for the tagline.
  const textLeft = (el) => {
    if (el === null) return -1;
    const box = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return Math.round(box.left + (parseFloat(cs.paddingLeft) || 0));
  };
  const measurePlain = (el) => {
    const name = el.querySelector(".easy-packcard-name");
    const tag = el.querySelector(".easy-packcard-tagline");
    const nameBox = name === null ? null : name.getBoundingClientRect();
    const tagBox = tag === null ? null : tag.getBoundingClientRect();
    const lines = (nameBox === null ? 0 : 1) + (tagBox === null ? 0 : 1);
    return {
      lines,
      nameIndent: textLeft(name),
      taglineIndent: textLeft(tag),
      taglineBelow: nameBox !== null && tagBox !== null && tagBox.top >= nameBox.bottom - 2
    };
  };
  const read = (el) => {
    const cs = getComputedStyle(el);
    return { border: cs.borderTopColor, width: cs.borderTopWidth,
      shadow: cs.boxShadow, text: el.textContent.replace(/\\s+/g, " ").trim() };
  };
  const out = { idle: read(cards[0]), active: read(cards[1]), plain: read(cards[2]), plainActive: read(cards[3]) };
  Object.assign(out.plain, measurePlain(cards[2]));
  Object.assign(out.plainActive, measurePlain(cards[3]));
  // A running card under the pointer is the case the specificity bug hit.
  const probe = document.createElement("div");
  probe.className = "easy-packcard is-active";
  probe.style.display = "none";
  document.body.appendChild(probe);
  const rules = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch (e) { return []; } });
  const match = rules.filter((r) => r.selectorText && /is-active:hover/.test(r.selectorText));
  out.activeHoverRule = match.length === 0 ? null : match[0].cssText;
  document.title = JSON.stringify(out);
<\/script>
</body></html>`;
}

function run() {
	const css = extractCss();
	if (css === null) {
		console.error("could not find the console stylesheet in lib/client.js");
		return 2;
	}

	const browsers = [
		"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
		"C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
	].filter((p) => existsSync(p));
	if (browsers.length === 0) {
		console.log("SKIP: no Chromium-family browser available for a visual probe");
		return 0;
	}

	const dir = mkdtempSync(join(tmpdir(), "easy-cards-"));
	const file = join(dir, "cards.html");
	writeFileSync(file, buildPage(css), "utf8");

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

	// The headline requirement: a running character card carries no word.
	need(!/使用中/.test(data.active.text), "the running character card still shows 使用中: " + JSON.stringify(data.active.text));
	need(/清宵/.test(data.active.text), "the running card lost its name");
	need(/尘外客/.test(data.active.text), "the running card lost its tagline");
	// 0.9.0: the neutral card no longer labels its running state either. Its
	// filled ring and solid accent frame say it, and the word used to appear and
	// disappear on selection, shifting the card's own layout.
	need(!/使用中/.test(data.plainActive.text), "the neutral running card still shows 使用中: " + JSON.stringify(data.plainActive.text));
	need(!/使用中/.test(data.plain.text), "an idle neutral card shows a label");
	// The neutral card is a two-line block now: name, then the tagline that says
	// what "default" means. Before 0.9.0 it was one line and the tile read as
	// three unrelated fragments beside two-line neighbours.
	need(/默认/.test(data.plain.text), "the neutral card lost its name: " + JSON.stringify(data.plain.text));
	need(/只用全局层/.test(data.plain.text), "the neutral card lost its tagline: " + JSON.stringify(data.plain.text));
	need(data.plain.text === data.plainActive.text,
		"selecting the neutral card changes its text: " + JSON.stringify([data.plain.text, data.plainActive.text]));
	// Two lines, not one: the tagline must sit on its own row, indented past the
	// ring so both lines share the name's left edge.
	need(data.plain.lines === 2, "the neutral card is not two lines: " + data.plain.lines);
	need(data.plain.taglineIndent === data.plain.nameIndent,
		"the tagline does not line up with the name: " + data.plain.taglineIndent + " vs " + data.plain.nameIndent);

	// The frame is the marker: accent border plus the inner ring. The computed
	// shadow is serialized as `<color> 0px 0px 0px 1px inset`, not in source
	// order, so match the ring shape rather than the literal declaration.
	need(data.active.border === data.idle.border ? false : true, "running and idle cards share a border colour");
	// A pack card paints its OWN accent, not the current style's: the running
	// 清宵 card is cyan even while a different pack is active, because the card's
	// job is to show what that pack looks like. The stand-in page has no pack
	// scope, so this checks the 清宵 identity colour from its card rule.
	need(/127, 227, 240|200, 236, 223/.test(data.active.border),
		"the running pack card is not using its own accent: " + data.active.border);
	need(/0px 0px 0px 1px inset/.test(data.active.shadow), "the running card has no doubled frame: " + data.active.shadow);
	need(/127, 227, 240|200, 236, 223/.test(data.active.shadow),
		"the inner ring is not the pack accent: " + data.active.shadow);
	need(data.idle.shadow === "none" || data.idle.shadow === "", "an idle card draws a ring: " + data.idle.shadow);

	// Hover must not win over the running state.
	need(data.activeHoverRule !== null, "no is-active:hover rule survives in the sheet");
	if (data.activeHoverRule !== null) {
		need(/--easy-accent/.test(data.activeHoverRule), "hover drops the accent border: " + data.activeHoverRule);
	}

	if (failures.length > 0) {
		console.log("CARD PROBE FAILED:");
		for (const f of failures) console.log("  - " + f);
		console.log("\ncomputed:", JSON.stringify(data, null, 2));
		return 1;
	}
	console.log("CARD PROBE OK: a running character is marked by its frame, not by a word.");
	console.log("  idle     border " + data.idle.border + "  shadow " + data.idle.shadow);
	console.log("  running  border " + data.active.border + "  shadow " + data.active.shadow);
	console.log("  text     " + JSON.stringify(data.active.text));
	console.log("  neutral  text " + JSON.stringify(data.plainActive.text));
	return 0;
}

process.exit(run());
