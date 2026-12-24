// Render a pack's identity layer into a standalone HTML page, so the look can be
// judged before it goes anywhere near the app.
//
// This is not a mock: the page loads the ACTUAL generated chunk, mounts it
// through the same `api` shape the hub provides, and applies the result to real
// DOM that imitates the host's class names. What you see is what the CSS does.
//
//   node tools/render-preview.mjs out/client.frostcrown.js
//
// Writes out/preview-<id>.html — open it in a browser.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import vm from "node:vm";

const chunkPath = process.argv[2];
if (chunkPath === undefined) {
	console.error("usage: node tools/render-preview.mjs <chunk.js> [--plate N]");
	process.exit(2);
}
// The plate slider defaults to 0% in every shipped pack, which is correct for
// the product (a live wallpaper must show through untouched) and useless for a
// preview — at 0% there is no character colour on screen at all. `--plate N`
// paints the plate at N% the way `api.plate()` would at runtime, so the intended
// look can actually be judged.
const plateArg = process.argv.indexOf("--plate");
const platePercent = plateArg > 0 && process.argv[plateArg + 1] !== undefined
	? Number(process.argv[plateArg + 1])
	: 0;
// A headless screenshot lands wherever the animation happens to be. The top-edge
// sweep spends its first and last frames at `opacity: 0`, so a screenshot taken
// at t=0 shows nothing and reads as "the feature is missing". `--anim-phase`
// offsets every animation by a fraction of its cycle so a still frame lands on
// the visible part — a capture aid, not a change to the pack.
const phaseArg = process.argv.indexOf("--anim-phase");
const animPhase = phaseArg > 0 && process.argv[phaseArg + 1] !== undefined
	? Number(process.argv[phaseArg + 1])
	: 0;
// `--working` puts the page into the host's generating state (`body.easy-working`),
// which is the only state in which the progress bar, the HUD label and the
// spinner exist at all. Without it those three switches have nothing to show.
const showWorking = process.argv.includes("--working");
const source = readFileSync(resolve(chunkPath), "utf8");

// ── extract the pack's export block by running it with a stub ──────────
let captured = null;
const noop = () => {};
const sandbox = {
	window: { __ModuleLoader__: { load(def) { captured = def; } } },
	document: {
		createElement: () => ({ setAttribute: noop, appendChild: noop, remove: noop, style: {}, textContent: "" }),
		head: { appendChild: noop },
		documentElement: { appendChild: noop },
		body: null,
		getElementById: () => null,
		querySelector: () => null,
		querySelectorAll: () => [],
		title: ""
	},
	MutationObserver: class { observe() {} disconnect() {} },
	setInterval: () => 0,
	clearInterval: noop,
	setTimeout: () => 0,
	clearTimeout: noop,
	console
};
vm.runInNewContext(source, sandbox, { filename: "pack.js" });
if (captured === null) {
	console.error("could not load the pack");
	process.exit(1);
}
const pack = captured.factory(() => { throw new Error("no require"); });

// ── build the sheet exactly as mount() would ───────────────────────────
// The chunk's own `identityCss(g)` is the source of truth; calling it with the
// hub's guard shape gives the real sheet, including every gated rule.
const guardOf = (key, selector) => {
	const guard = 'body[data-easy-pack="' + pack.id + '"]:not(.easy-off-' + key + ')';
	return String(selector).split(",").map((part) => {
		const b = part.trim();
		if (b === "") return "";
		const bodyLead = b === "body" || /^body[\s.:>+~[]/.test(b);
		return bodyLead ? guard + b.slice(4) : guard + " " + b;
	}).filter(Boolean).join(", ");
};

// `identityCss` is not exported; recover it by re-reading the factory source and
// evaluating the array it builds. Simpler and more faithful: drive mount() with a
// document stub that captures the textContent it assigns.
let sheetText = "";
const stubDoc = {
	createElement: (tag) => {
		const node = {
			tagName: String(tag).toUpperCase(),
			attrs: new Map(),
			style: {},
			textContent: "",
			setAttribute(n, v) { this.attrs.set(n, String(v)); },
			getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; },
			hasAttribute(n) { return this.attrs.has(n); },
			removeAttribute(n) { this.attrs.delete(n); },
			appendChild() {},
			remove() {},
			get id() { return this.getAttribute("id") || ""; },
			set id(v) { this.setAttribute("id", v); }
		};
		Object.defineProperty(node, "textContent", {
			get() { return this._text || ""; },
			set(v) {
				this._text = String(v);
				if (String(tag).toUpperCase() === "STYLE" && String(v).includes("--easy-ink")) sheetText = String(v);
			}
		});
		return node;
	},
	head: { appendChild() {} },
	documentElement: { style: {}, appendChild() {} },
	body: { hasAttribute: () => false, setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {}, contains: () => false } },
	getElementById: () => null,
	querySelector: () => null,
	querySelectorAll: () => [],
	title: "DSH"
};

const state = {};
for (const t of pack.toggles || []) state[t.key] = t.def;
const values = {};
for (const s of pack.sliders || []) values[s.key] = s.def;
for (const f of pack.fields || []) values[f.key] = f.def;

let plateCss = "";
const api = {
	id: pack.id,
	get: (k) => state[k] === true,
	set: (k, v) => { state[k] = v === true; },
	value: (k) => values[k],
	setValue: (k, kind, v) => { values[k] = v; },
	guard: guardOf,
	plate: (css) => { plateCss = css; },
	clearPlate: () => { plateCss = ""; },
	subscribe: () => () => {},
	effect: (fn) => fn(),
	notify: () => {},
	isActive: () => true,
	working: () => false
};

// Turn the plate switch on at the requested opacity BEFORE mounting, so the
// captured gradient is the one the runtime would paint.
if (platePercent > 0) {
	for (const key of Object.keys(state)) if (/plate|inkPaper/i.test(key)) state[key] = true;
	for (const key of Object.keys(values)) if (/opacity/i.test(key)) values[key] = platePercent;
}

const mountSandbox = {
	...sandbox,
	document: stubDoc,
	window: { __ModuleLoader__: { load() {} }, document: stubDoc }
};
// Run the factory's mount against the stub document.
let captured2 = null;
vm.runInNewContext(source, { ...mountSandbox, window: { __ModuleLoader__: { load(d) { captured2 = d; } } } }, { filename: "pack2.js" });
const pack2 = captured2.factory(() => { throw new Error("no require"); });
try {
	pack2.mount(api, null);
} catch (error) {
	console.error("mount() threw while rendering the preview: " + error.message);
}

if (sheetText === "") {
	console.error("could not capture the identity sheet");
	process.exit(1);
}

// ── the preview page ───────────────────────────────────────────────────
// Class names imitate the host's real ones (`_frame`, `_sidebarCol`,
// `_sessionRow`, `_title`, `_primary`, `_dock`, `_notice`, `logoRow`, ...) so the
// pack's own selectors match. The host's layout CSS is NOT reproduced — the point
// is the pack's paint, not the app's geometry.
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const swatches = (pack.swatches || []).map((c) => '<span class="sw" style="background:' + esc(c) + '"></span>').join("");

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>${esc(pack.name)} · preview</title>
<style>
  /* The host's own baseline: a neutral dark console the pack is meant to re-ink.
     Kept deliberately plain so any colour on screen came from the pack. */
  :root { color-scheme: dark; }
  body { margin: 0; font: 14px/1.5 system-ui, sans-serif; background: #14161a; color: #d6dae1; }
  .frame { display: grid; grid-template-columns: 232px 1fr 210px; height: 100vh; }
  ._sidebarCol { border-right: 1px solid rgba(255,255,255,.08); padding: 12px 10px; display: flex; flex-direction: column; gap: 4px; }
  .logoRow { font-weight: 700; font-size: 15px; padding: 6px 4px 14px; }
  ._sessionRow { padding: 7px 10px; border-radius: 6px; cursor: pointer; font-size: 13px; }
  ._title { font-weight: 500; }
  .footArea { margin-top: auto; padding-top: 10px; font-size: 12px; opacity: .7; }
  ._centerCol { display: flex; flex-direction: column; min-width: 0; }
  ._chatBody { flex: 1; overflow: auto; padding: 20px 26px; display: flex; flex-direction: column; gap: 14px; }
  h1 { font-size: 22px; margin: 0 0 6px; }
  h2 { font-size: 15px; margin: 14px 0 6px; }
  pre { margin: 0; padding: 10px 12px; border-radius: 6px; overflow: auto; background: #0e1014; font-size: 12px; }
  code { font-size: 12px; }
  blockquote { margin: 0; padding: 4px 12px; opacity: .85; }
  ._dock { margin: 0 26px; padding: 8px 12px; border-radius: 6px; font-size: 12px; }
  ._dock ._label { font-weight: 600; }
  [data-composer-seat] { padding: 12px 26px 20px; position: relative; }
  ._card { border: 1px solid rgba(255,255,255,.12); border-radius: 10px; padding: 10px; display: flex; gap: 10px; align-items: flex-end; }
  textarea { flex: 1; background: transparent; border: 0; color: inherit; font: inherit; resize: none; outline: none; min-height: 40px; }
  ._row { display: flex; gap: 8px; align-items: center; }
  button { font: inherit; padding: 6px 14px; border-radius: 8px; border: 1px solid rgba(255,255,255,.16); background: #23262c; color: inherit; cursor: pointer; }
  button._primary { border: 0; }
  ._rightbarCol { border-left: 1px solid rgba(255,255,255,.08); padding: 14px 12px; font-size: 12px; }
  ._notice { margin: 0 26px 8px; padding: 9px 12px; border-radius: 6px; font-size: 12px; }
  ._noticeError { margin: 0 26px 8px; padding: 9px 12px; border-radius: 6px; font-size: 12px; }
  ._composerHero { text-align: center; padding: 40px 0 20px; }
  ._strip { font-size: 11px; opacity: .6; padding: 6px 26px; }
  ._spinner { width: 14px; height: 14px; }
  ._spinnerMotion { transform-origin: 50% 50%; }
  ._card:focus-within { outline: none; }
  ._rightbarCol [class*='_rightbarCol'] { }
  .sw { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 4px; vertical-align: -1px; }
  .banner { position: fixed; right: 12px; bottom: 10px; font-size: 11px; opacity: .55; pointer-events: none; }
  .working { --x: 0; }
</style>
<style id="pack-sheet">
${sheetText}
</style>
${animPhase === 0 ? "" : `<style id="anim-phase">
  /* Capture aid: shift every animation into its visible phase so a still frame
     is representative. Never shipped — this file is a preview.
     The pseudo-element selectors are listed explicitly: a star selector does not
     reach ::before / ::after, and the progress bar, the send hint and the
     error stripe all live there. */
  body[data-easy-pack="${esc(pack.id)}"] *,
  body[data-easy-pack="${esc(pack.id)}"] *::before,
  body[data-easy-pack="${esc(pack.id)}"] *::after,
  body[data-easy-pack="${esc(pack.id)}"] #root::before,
  body[data-easy-pack="${esc(pack.id)}"] #root::after { animation-delay: -${animPhase}s !important; }
</style>`}
</head>
<body data-easy-pack="${esc(pack.id)}"${showWorking ? ' class="easy-working"' : ""}>
${plateCss === "" ? "" : '<div id="easy-plate-layer" aria-hidden="true" style="position:fixed;inset:0;z-index:0;pointer-events:none;background-image:' + esc(plateCss) + '"></div>'}
<div id="root" style="position:relative;z-index:1">
<div class="frame _frame">
  <aside class="_sidebarCol">
    <div class="logoRow">${esc(pack.name)} <span style="opacity:.5;font-size:11px">${esc(pack.en)}</span></div>
    <div class="_sessionRow" aria-selected="true"><span class="_title">${esc(pack.tagline)}</span></div>
    <div class="_sessionRow"><span class="_title">第二段会话 · 样式样本</span></div>
    <div class="_sessionRow"><span class="_title">第三段会话 · 样式样本</span></div>
    <div class="_sessionRow"><span class="_title">第四段会话 · 样式样本</span></div>
    <div class="_sessionRow"><span class="_title">第五段会话 · 样式样本</span></div>
    <div class="footArea">设置 · 反馈 · 退出</div>
  </aside>

  <main class="_centerCol">
    <div class="_dock"><span class="_label">当前目标</span>　对比这套风格在真实界面上的表现</div>
    <div class="_chatBody">
      <h1>${esc(pack.tagline)}</h1>
      <h2>一、标题与正文</h2>
      <p>这一段用于观察正文的字体、行距与颜色层级。标题的辉光质感是这一版最容易辨认的差异点：宽柔光晕与紧凑冷光在同样的字号下观感完全不同。</p>
      <h2>二、代码块</h2>
      <pre><code>const style = {
  topEdge:  "窗口顶边的处理方式",
  hover:    "悬停会话行的揭示",
  rowMark:  "选中行的宣告方式",
  light:    "光的质感"
};</code></pre>
      <p>行内代码：<code>api.guard(key, selector)</code>，引用：</p>
      <blockquote>「这一段用于观察引用块的左边线与字色。」</blockquote>
      <div class="_notice">普通通知：素材已归档至 <code>01_官方立绘</code></div>
      <div class="_noticeError"><span class="_turnErrorTitle">错误：</span>素材来源链接已失效，请复核</div>
    </div>

    <div class="_strip">3 个来源 · 19 个文件 · 26.2 MB</div>

    <div data-composer-seat>
      <div class="_card">
        <textarea placeholder="输入一段话…">这一行用于观察光标颜色与输入框聚焦描边。</textarea>
      </div>
      <div class="_row" style="margin-top:10px;justify-content:flex-end">
        <button>取消</button>
        <button class="_primary">发送</button>
      </div>
    </div>
  </main>

  <aside class="_rightbarCol">
    <div style="font-weight:600;margin-bottom:8px">会话信息</div>
    <div>模型　DeepSeek</div>
    <div>上下文　12.4k</div>
    <div style="margin-top:14px;opacity:.7">色板<br>${swatches}</div>
    <div style="margin-top:14px;opacity:.55;font-size:11px">${esc(pack.tagline)}</div>
  </aside>
</div>
</div>
<div class="banner">${esc(pack.name)} ${esc(pack.en)} · plate ${platePercent}% · identity layer only</div>
</body></html>
`;

const out = resolve(dirname(resolve(chunkPath)), "preview-" + pack.id + ".html");
writeFileSync(out, html, "utf8");
console.log("wrote " + out);
console.log("  " + sheetText.length + " bytes of pack CSS, " + (pack.toggles || []).length + " switches");
