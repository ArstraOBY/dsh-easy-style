#!/usr/bin/env node
// card-preview — render a pack's roster card (the tile shown in the style picker)
// as a standalone HTML page and a PNG, so the user can judge the card look
// without opening the app or generating a full per-feature gallery.
//
//   node tools/card-preview.mjs spec/<id>.spec.json
//
// Reads out/card.<id>.css (written by forge) and writes out/card-<id>.html
// + out/card-<id>.png (via shot-cdp.mjs).

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const FW = resolve(HERE, "..");
const args = process.argv.slice(2);
if (args.length < 1) {
	console.error("usage: node tools/card-preview.mjs <spec.json>");
	process.exit(2);
}
const specPath = resolve(args[0]);
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const id = spec.id;
const cssPath = join(FW, "out", "card." + id + ".css");
if (!existsSync(cssPath)) {
	console.error("missing " + cssPath + " — run forge first");
	process.exit(1);
}
const cardCss = readFileSync(cssPath, "utf8");

const hexToRgb = (hex) => {
	const h = String(hex || "#000000").replace("#", "");
	return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
const roles = spec.roles || {};
const primary = (roles.primary && roles.primary.hex) || (spec.palette && spec.palette.accent) || "#7fe3f0";
const secondary = (roles.secondary && roles.secondary.hex) || "#c8ecdf";
const ink = (spec.palette && spec.palette.ink) || "#0b1424";
const paper = (spec.palette && spec.palette.paper) || "#f2efe6";
const plate = `radial-gradient(130% 90% at 10% 0%, ${rgba(primary, 0.18)}, transparent 66%), radial-gradient(105% 85% at 92% 100%, ${rgba(secondary, 0.12)}, transparent 64%), linear-gradient(180deg, ${rgba(ink, 0.985)}, ${rgba(ink, 1)} 80%)`;
const cls = "easy-packcard-" + (spec.prefix || id.slice(0, 2));
const nameLen = Array.from(String(spec.name || "")).length;

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${spec.name} · 卡片预览</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:22px 26px;background:${ink};color:${paper};font-family:"Microsoft YaHei","PingFang SC",sans-serif}
h1{margin:0 0 4px;font-size:15px;letter-spacing:.04em}
.sub{margin:0 0 14px;font-size:11px;color:#8ba3bd}
.row{display:flex;align-items:center;gap:18px}
.easy-packcard{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;aspect-ratio:140 / 58;height:auto;box-sizing:border-box;container-type:inline-size;padding:0;overflow:hidden;text-align:center;cursor:pointer;color:#dfeaf5;background:#0e1728;border:1px solid rgba(127,227,240,.2);border-radius:11.43% / 27.59%;transition:border-color .15s,background .15s,transform .15s;font-family:inherit}
.easy-packcard-name{font-size:10.144927536cqw;font-weight:600;line-height:11.594202899cqw;color:${paper};text-align:center;text-shadow:0 0 2px ${ink},0 0 2px ${ink},0 0 3px ${ink},0 0 5px ${ink};max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.easy-packcard-en{margin-top:3.623188406cqw;font-size:8.695652174cqw;line-height:10.869565217cqw;letter-spacing:.07em;color:rgba(255,255,255,.6);font-family:Consolas,ui-monospace,monospace;text-align:center;text-shadow:0 0 2px ${ink},0 0 2px ${ink},0 0 3px ${ink};max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.easy-packcard.is-active{border-color:${primary};background:#0e1728;box-shadow:inset 0 0 0 1px ${primary}}
.big .easy-packcard{width:280px;height:auto;border-radius:24px}
${cardCss}
.easy-packcard .easy-packcard-name[data-name-len="1"],
.easy-packcard .easy-packcard-name[data-name-len="2"],
.easy-packcard .easy-packcard-name[data-name-len="3"] { font-size:10.144927536cqw; line-height:11.594202899cqw; }
.easy-packcard .easy-packcard-name[data-name-len="2"] { letter-spacing:.18em; padding-left:.18em; }
.easy-packcard .easy-packcard-name[data-name-len="3"] { letter-spacing:.12em; padding-left:.12em; }
</style></head><body>
<h1>${spec.name} <span style="opacity:.55;font-size:11px;letter-spacing:.12em">${spec.en || ""}</span></h1>
<p class="sub">风格包卡片预览（未激活 / 激活 / 2×）</p>
<div class="row">
  <button class="easy-packcard ${cls}" style="width:140px;background-color:${ink};background-image:${plate};background-size:cover"><span class="easy-packcard-name" data-name-len="${nameLen}">${spec.name}</span><span class="easy-packcard-en">${spec.en || ""}</span></button>
  <button class="easy-packcard ${cls} is-active" style="width:140px;background-color:${ink};background-image:${plate};background-size:cover"><span class="easy-packcard-name" data-name-len="${nameLen}">${spec.name}</span><span class="easy-packcard-en">${spec.en || ""}</span></button>
  <div class="big"><button class="easy-packcard ${cls}" style="width:280px;height:116px;background-color:${ink};background-image:${plate};background-size:cover"><span class="easy-packcard-name" data-name-len="${nameLen}">${spec.name}</span><span class="easy-packcard-en">${spec.en || ""}</span></button></div>
</div>
</body></html>`;

const outHtml = join(FW, "out", "card-" + id + ".html");
const outPng = join(FW, "out", "card-" + id + ".png");
writeFileSync(outHtml, html, "utf8");
console.log("wrote " + outHtml);
try {
	execFileSync(process.execPath, [join(HERE, "shot-cdp.mjs"), outHtml, outPng, "900", "260"], { stdio: "pipe" });
	console.log("wrote " + outPng);
} catch (e) {
	console.error("card-preview: screenshot failed: " + (e.message || e));
	process.exit(1);
}