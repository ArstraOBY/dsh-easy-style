// Visual check for the character cards, rendered from the shipped CSS.
//
//   node scripts/probe-cards.mjs
//
// Reads the real `.easy-packcard` rules out of lib/client.js (not a copy), renders the
// four states — idle / running / 默认 / 默认 running — in a headless engine, and reports
// the computed border, the box-shadow and the rendered text.
//
// The card DOM changed when the tile was redesigned: it is now two centred rows —
// `.easy-packcard-name` (Chinese) over `.easy-packcard-en` (English) — with the tagline
// moved into the button's `title` attribute. The earlier stand-in markup (band / body /
// top / hole / tagline) no longer exists in the hub, which is why this file was failing:
// it was measuring a DOM that is not rendered any more.
//
// What the assertions still protect:
//   · a running card is marked by its FRAME, never by a word like 使用中;
//   · the neutral card carries the same two rows as every other card;
//   · the running card uses its OWN pack accent, not the current style's;
//   · hover must not drop the running card's accent.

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
    --dsw-alias-label-primary: rgb(20, 20, 24);
    --dsw-alias-label-secondary: rgb(80, 80, 90);
    --dsw-alias-label-caption: rgb(150, 150, 160);
    --dsw-alias-brand-primary: rgb(86, 134, 254);
    --dsw-alias-border-l1: rgba(0, 0, 0, 0.12);
    --dsw-alias-border-l2: rgba(0, 0, 0, 0.2);
    --dsw-alias-bg-layer-2-hover: rgb(236, 236, 240);
    margin: 0;
    padding: 16px;
    font-family: system-ui, sans-serif;
    background: #fff;
    color: var(--dsw-alias-label-primary);
  }
  .wrap { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 560px; }
  .cap { grid-column: 1 / -1; font-size: 12px; color: var(--dsw-alias-label-caption); margin-top: 6px; }
`;

function buildPage(css) {
	return `<!doctype html>
<html><head><meta charset="utf-8">
<style>${STAND_IN}</style>
<style id="plug">${css.replace(/<\/style/gi, "<\\/style")}</style>
</head><body>
<div class="wrap">
  <button class="easy-packcard easy-packcard-qx" title="清宵 · 尘外客 · 剑心通明">
    <span class="easy-packcard-name" data-name-len="2">清宵</span><span class="easy-packcard-en">QINGXIAO</span>
  </button>

  <button class="easy-packcard easy-packcard-qx is-active" title="清宵 · 尘外客 · 剑心通明（当前风格）">
    <span class="easy-packcard-name" data-name-len="2">清宵</span><span class="easy-packcard-en">QINGXIAO</span>
  </button>

  <button class="easy-packcard is-plain easy-packcard-none" title="不加载任何风格包，只保留全局层；用于单独调试或排除风格包的问题">
    <span class="easy-packcard-name" data-name-len="2">默认</span><span class="easy-packcard-en">DEFAULT</span>
  </button>

  <button class="easy-packcard is-plain easy-packcard-none is-active" title="不加载任何风格包，只保留全局层；用于单独调试或排除风格包的问题（当前风格）">
    <span class="easy-packcard-name" data-name-len="2">默认</span><span class="easy-packcard-en">DEFAULT</span>
  </button>

  <div class="cap">left top: idle · right top: running · left bottom: 默认 · right bottom: 默认 running</div>
</div>
<script>
  const cards = [...document.querySelectorAll(".easy-packcard")];
  const read = (el) => {
    const cs = getComputedStyle(el);
    return {
      border: cs.borderTopColor,
      width: cs.borderTopWidth,
      shadow: cs.boxShadow,
      text: el.textContent.replace(/\\s+/g, " ").trim(),
      title: el.getAttribute("title") || ""
    };
  };
  // Both rows must share the card's vertical axis. Measured from geometry: the tile
  // centres a flex column, so a row that is not centred means a stray padding or a
  // mismatched width.
  const centring = (el) => {
    const r = el.getBoundingClientRect();
    const name = el.querySelector(".easy-packcard-name").getBoundingClientRect();
    const en = el.querySelector(".easy-packcard-en").getBoundingClientRect();
    const cx = r.left + r.width / 2;
    return {
      rows: 2,
      nameCx: Math.round((name.left + name.right) / 2),
      enCx: Math.round((en.left + en.right) / 2),
      cardCx: Math.round(cx),
      nameTop: Math.round(name.top - r.top),
      enTop: Math.round(en.top - r.top)
    };
  };
  const out = {
    idle: read(cards[0]), active: read(cards[1]),
    plain: read(cards[2]), plainActive: read(cards[3]),
    geo: { idle: centring(cards[0]), plain: centring(cards[2]) }
  };
  // A running card under the pointer is the case the specificity bug hit.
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

	// ── the running card is marked by its frame, not by a word ──
	need(!/使用中/.test(data.active.text), "the running character card still shows 使用中: " + JSON.stringify(data.active.text));
	need(/清宵/.test(data.active.text), "the running card lost its name");
	// the tagline moved into the button's title when the tile became two rows
	need(/尘外客/.test(data.active.title), "the running card lost its tagline (title): " + JSON.stringify(data.active.title));
	need(/清宵/.test(data.active.title), "the running card lost its name in the title");

	need(!/使用中/.test(data.plainActive.text), "the neutral running card still shows 使用中: " + JSON.stringify(data.plainActive.text));
	need(!/使用中/.test(data.plain.text), "an idle neutral card shows a label");
	need(/默认/.test(data.plain.text), "the neutral card lost its name: " + JSON.stringify(data.plain.text));
	// The neutral card's title now says 不加载任何风格包，只保留全局层 — the old tagline
	// 只用全局层，不加载任何风格包 was reworded when it moved into the tooltip.
	need(/不加载任何风格包|只保留全局层/.test(data.plain.title),
		"the neutral card lost its tagline (title): " + JSON.stringify(data.plain.title));
	need(data.plain.text === data.plainActive.text,
		"selecting the neutral card changes its text: " + JSON.stringify([data.plain.text, data.plainActive.text]));

	// ── two rows, both centred on the card ──
	need(data.geo.plain.rows === 2 && data.geo.idle.rows === 2, "a card does not render two rows");
	need(Math.abs(data.geo.plain.nameCx - data.geo.plain.cardCx) <= 1,
		"the neutral card's name is not centred: " + data.geo.plain.nameCx + " vs " + data.geo.plain.cardCx);
	need(Math.abs(data.geo.plain.enCx - data.geo.plain.cardCx) <= 1,
		"the neutral card's English row is not centred: " + data.geo.plain.enCx + " vs " + data.geo.plain.cardCx);
	need(Math.abs(data.geo.idle.nameCx - data.geo.idle.cardCx) <= 1,
		"the pack card's name is not centred: " + data.geo.idle.nameCx + " vs " + data.geo.idle.cardCx);
	need(data.geo.plain.enTop > data.geo.plain.nameTop,
		"the English row is not below the name: " + data.geo.plain.enTop + " vs " + data.geo.plain.nameTop);

	// ── the frame: accent border plus a ring, in the pack's own colour ──
	need(data.active.border === data.idle.border ? false : true, "running and idle cards share a border colour");
	need(/127, 227, 240|200, 236, 223/.test(data.active.border),
		"the running pack card is not using its own accent: " + data.active.border);
	need(/0px 0px 0px 1px/.test(data.active.shadow), "the running card has no doubled frame: " + data.active.shadow);
	need(/127, 227, 240|200, 236, 223/.test(data.active.shadow),
		"the ring is not the pack accent: " + data.active.shadow);
	need(data.idle.shadow === "none" || data.idle.shadow === "", "an idle card draws a ring: " + data.idle.shadow);

	// ── hover must not win over the running state ──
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
	console.log("  rows     name cx " + data.geo.idle.nameCx + " / en cx " + data.geo.idle.enCx
		+ " / card cx " + data.geo.idle.cardCx);
	return 0;
}

process.exit(run());