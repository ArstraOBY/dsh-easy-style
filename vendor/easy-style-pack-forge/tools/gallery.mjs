#!/usr/bin/env node
// gallery — build a per-feature HTML preview sheet for a generated pack.
//
//   node tools/gallery.mjs <spec.json> <chunk.js>
//
// Writes out/gallery-<id>.html: every toggle (all 23 slots) as its own card,
// in group order, each with number, label, description, default state and a
// thumbnail cut from out/preview-<id>.png (run render-preview + shot-cdp first).
// This is the deliverable the fast-mode flow shows the user before they decide
// whether to install the pack into the plugin.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const HERE = dirname(fileURLToPath(import.meta.url));
const FW = resolve(HERE, "..");
const args = process.argv.slice(2);
if (args.length < 2) {
	console.error("usage: node tools/gallery.mjs <spec.json> <chunk.js>");
	process.exit(2);
}
const spec = JSON.parse(readFileSync(resolve(args[0]), "utf8"));
const chunkPath = resolve(args[1]);
const source = readFileSync(chunkPath, "utf8");

let captured = null;
const noop = () => {};
const sandbox = {
	window: { __ModuleLoader__: { load(def) { captured = def; } } },
	document: {
		createElement: () => ({ setAttribute: noop, appendChild: noop, remove: noop, style: {}, textContent: "" }),
		head: { appendChild: noop }, documentElement: { appendChild: noop }, body: null,
		getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], title: ""
	},
	MutationObserver: class { observe() {} disconnect() {} },
	setInterval: () => 0, clearInterval: noop, setTimeout: () => 0, clearTimeout: noop,
	console
};
vm.runInNewContext(source, sandbox, { filename: "pack.js" });
if (captured === null) { console.error("could not load the pack"); process.exit(1); }
const pack = captured.factory(() => { throw new Error("no require"); });
const toggles = pack.toggles || [];
const fields = pack.fields || [];
const sliders = pack.sliders || [];

const GROUPS = { base: "底座层", overlay: "叠层与氛围", sidebar: "左侧栏", chat: "对话区", notice: "通知与弹窗", motion: "任务栏标签页" };
const GORDER = ["base", "overlay", "sidebar", "chat", "notice", "motion"];
const roles = spec.roles || {};
const primary = (roles.primary && roles.primary.hex) || (spec.palette && spec.palette.accent) || "#7fe3f0";
const secondary = (roles.secondary && roles.secondary.hex) || "#c8ecdf";
const ink = (spec.palette && spec.palette.ink) || "#0b1424";
const paper = (spec.palette && spec.palette.paper) || "#f2efe6";
const previewPng = "preview-" + spec.id + ".png";
const previewHtml = "preview-" + spec.id + ".html";
const hasShot = existsSync(join(FW, "out", previewPng));

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const byGroup = GORDER.map((g) => ({
	group: g,
	label: GROUPS[g] || g,
	items: toggles.map((t, i) => ({ t, i })).filter((x) => x.t.group === g)
})).filter((g) => g.items.length > 0);

let n = 0;
const cards = byGroup.map((g) => `
<section class="group">
	<h2>${esc(g.label)} <span class="gid">${esc(g.group)}</span></h2>
	<div class="grid">
	${g.items.map(({ t }) => {
		n += 1;
		return `<article class="item" data-key="${esc(t.key)}">
			<div class="thumb"${hasShot ? ` style="background-image:url('${esc(previewPng)}')"` : ""}>
				${hasShot ? "" : `<span class="noshot">${esc(t.en || "")}</span>`}
				<span class="idx">${n}</span>
			</div>
			<div class="body">
				<div class="head"><span class="label">${esc(t.label)}</span><span class="en">${esc(t.en || "")}</span><span class="state ${t.def ? "on" : "off"}">${t.def ? "默认开启" : "默认关闭"}</span></div>
				<p class="desc">${esc(t.desc || "")}</p>
			</div>
		</article>`;
	}).join("\n")}
	</div>
</section>`).join("\n");

const extra = [];
if (fields.length) extra.push(`<p class="extra"><b>文本框</b>：${fields.map((f) => esc(f.label + "（默认 " + f.def + "）")).join("；")}</p>`);
if (sliders.length) extra.push(`<p class="extra"><b>滑杆</b>：${sliders.map((s) => esc(s.label + "（默认 " + s.def + s.unit + "）")).join("；")}</p>`);

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(spec.name)} · 功能预览</title>
<style>
	*{box-sizing:border-box}
	body{margin:0;background:${ink};color:${paper};font-family:"Microsoft YaHei","PingFang SC",sans-serif}
	header{padding:26px 30px 18px;background:linear-gradient(120deg,${primary}22,transparent 60%)}
	h1{margin:0;font-size:24px;letter-spacing:.08em}
	h1 small{font-size:13px;opacity:.6;margin-left:10px;letter-spacing:.14em;font-family:Consolas,monospace}
	.tagline{margin:6px 0 0;font-size:13px;color:${secondary};opacity:.85}
	.sw{display:flex;gap:6px;margin-top:12px}
	.sw i{width:22px;height:12px;border-radius:2px;display:block}
	.meta{font-size:11px;opacity:.55;margin-top:8px}
	.group{padding:8px 30px 0}
	h2{font-size:14px;margin:18px 0 8px;color:${primary};letter-spacing:.1em}
	h2 .gid{font-size:10px;opacity:.4;font-family:Consolas,monospace;margin-left:6px}
	.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
	.item{display:flex;gap:12px;border:1px solid ${primary}33;border-radius:10px;padding:10px;background:${primary}0d}
	.thumb{position:relative;flex:0 0 200px;height:74px;border-radius:8px;background-color:#0d1b2a;background-size:cover;background-position:center;border:1px solid ${primary}33;overflow:hidden}
	.idx{position:absolute;left:6px;top:6px;font-size:10px;padding:1px 5px;border-radius:4px;background:${ink}cc;color:${primary};font-family:Consolas,monospace}
	.noshot{display:flex;align-items:center;justify-content:center;height:100%;font-size:11px;color:${primary};opacity:.6}
	.body{min-width:0}
	.head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
	.label{font-size:14px;font-weight:600}
	.en{font-size:10px;letter-spacing:.1em;opacity:.5;font-family:Consolas,monospace}
	.state{font-size:10px;padding:1px 6px;border-radius:4px;border:1px solid currentColor;margin-left:auto}
	.state.on{color:${secondary}}
	.state.off{opacity:.5}
	.desc{margin:5px 0 0;font-size:11.5px;line-height:1.55;opacity:.78}
	.extra{padding:0 30px;font-size:12px;opacity:.7}
	.link{padding:20px 30px 30px;font-size:12px}
	.link a{color:${primary}}
</style></head>
<body>
<header>
	<h1>${esc(spec.name)}<small>${esc(spec.en || "")}</small></h1>
	<p class="tagline">${esc(spec.tagline || "")}</p>
	<div class="sw">${(spec.swatches || []).map((c) => `<i style="background:${esc(c)}"></i>`).join("")}</div>
	<div class="meta">id: ${esc(spec.id)} · ${toggles.length} 项功能 · 预览图 ${hasShot ? "来自 " + esc(previewPng) : "待生成"}</div>
</header>
${cards}
${extra.join("\n")}
<div class="link">整包实时预览：<a href="${esc(previewHtml)}">${esc(previewHtml)}</a></div>
</body></html>`;

const outPath = join(FW, "out", "gallery-" + spec.id + ".html");
writeFileSync(outPath, html, "utf8");
console.log("wrote " + outPath + " (" + toggles.length + " items)");