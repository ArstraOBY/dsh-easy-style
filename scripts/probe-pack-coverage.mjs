// Pack coverage probe: settings inner material aliases + conversation tab plate.
//
//   node scripts/probe-pack-coverage.mjs
//
// Real hub bundle + real pack chunks mounted through require.async. Verifies:
//   • settings panel remaps host card/module material aliases to fixed
//     translucent pack surfaces, independent of the pack plate opacity;
//   • conversation view tab roots carry no generic UI-opacity surface tint;
//     with a pack plate present they stay transparent so the active plate layer
//     shows through, and with plate opacity 0 they fall back to the host fill;
//   • plate opacity 0/30/60/100 changes the pack plate layer monotonically;
//   • default pack stays native; uiAlpha=100 keeps the agreed host-native
//     boundary.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = readFileSync(join(ROOT, "lib", "client.js"), "utf8");
const PACKS = {
	qingxiao: { chunk: "client.qingxiao.js", src: readFileSync(join(ROOT, "lib", "client.qingxiao.js"), "utf8") },
	cyberpunk: { chunk: "client.cyberpunk.js", src: readFileSync(join(ROOT, "lib", "client.cyberpunk.js"), "utf8") },
	frostcrown: { chunk: "client.frostcrown.js", src: readFileSync(join(ROOT, "lib", "client.frostcrown.js"), "utf8") }
};
const browsers = [
	"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter((p) => existsSync(p));
if (browsers.length === 0) { console.log("SKIP: no Chromium-family browser available"); process.exit(0); }

const DARK_CSS = `
html{background-color:#0d1320}
body{margin:0;min-height:100vh;font-family:"Microsoft YaHei UI","Segoe UI",sans-serif;color:var(--dsw-alias-label-primary);
 --dsw-alias-bg-base:#151517;--dsw-alias-label-primary:#f9fafb;--dsw-alias-label-secondary:#cfd3d6;--dsw-alias-label-tertiary:#adb2b8;
 --dsw-alias-label-primary-foreground:#0f1115;--dsw-alias-border-l2:#ffffff1f;--dsw-alias-border-l3:#ffffff29;--dsw-alias-border-l4:rgba(255,255,255,.20);
 --dsw-alias-bg-layer-2:#2c2c2e;--dsw-alias-bg-layer-3:#353638;--dsw-alias-bg-layer-1:#232324;--dsw-alias-bg-module-platform:#1a1b1e;--dsw-alias-settings-card-fill:var(--dsw-alias-bg-layer-2);--lc-subpanel-bg:#232324;--lc-control-track:#2c2c2e;--dsh-mem-bg-card:#2c2c2e;--dsh-mem-bg-inset:#232324;--dpui-base:#151517;--dpui-surface:#232324;--dpui-overlay:#2c2c2e;--dpui-card:#232324;--dpui-plate:#232324;--dpui-plate-hover:#2c2c2e;--dpui-selected:#151517;
 --dsw-alias-btn-primary:#f9fafb;--dsw-alias-bg-mask-1:rgba(0,0,0,.36);--dsw-alias-interactive-bg-hover:rgba(255,255,255,.08);
 background-color:#0d1320;background-image:linear-gradient(135deg,#182231,#232840 55%,#122632);}
`;
const LIGHT_CSS = `
html{background-color:#e7edf6}
body{--dsw-alias-bg-base:#ffffff;--dsw-alias-label-primary:#0f1115;--dsw-alias-label-secondary:#61666b;--dsw-alias-label-tertiary:#81858c;
 --dsw-alias-label-primary-foreground:#ffffff;--dsw-alias-border-l2:#0000001a;--dsw-alias-border-l3:#0000001f;--dsw-alias-border-l4:rgba(15,17,21,.20);
 --dsw-alias-bg-layer-2:#ffffff;--dsw-alias-bg-layer-3:#ffffff;--dsw-alias-bg-layer-1:#f6f7f9;--dsw-alias-bg-module-platform:#f1f2f5;--dsw-alias-settings-card-fill:var(--dsw-alias-bg-layer-2);--lc-subpanel-bg:#f6f7f9;--lc-control-track:#e9edf3;--dsh-mem-bg-card:#ffffff;--dsh-mem-bg-inset:#f6f7f9;--dpui-base:#ffffff;--dpui-surface:#f6f7f9;--dpui-overlay:#ffffff;--dpui-card:#f6f7f9;--dpui-plate:#f6f7f9;--dpui-plate-hover:#eef1f5;--dpui-selected:#ffffff;
 --dsw-alias-bg-mask-1:rgba(0,0,0,.18);--dsw-alias-interactive-bg-hover:rgba(15,17,21,.06);
 background-color:#eef3fa;background-image:linear-gradient(135deg,#eef3fa,#e4ebf4 55%,#e9eff8);color:#0f1115;}
`;
const SHARED_CSS = `
.stage{position:absolute;inset:0}
.wtg9ga_frame{position:relative;width:100%;height:100vh;display:flex}
.wtg9ga_centerCol{width:100%;height:100%;display:flex;flex-direction:column;min-width:0}
.conv-root{width:100%;height:100%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}
.conv-head{flex:none;height:76px;display:flex;align-items:center;padding:0 24px;color:var(--dsw-alias-label-secondary);font-size:13px}
.x_viewArea{display:flex;flex:1;flex-direction:column;min-height:0}
.view-tab-page{flex:1;min-height:0;background:var(--dsw-alias-bg-layer-2);padding:18px 24px;color:var(--dsw-alias-label-primary);font-size:14px}
.view-tab-page h2{margin:0 0 8px;font-size:18px}
.view-tab-page p{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px}
.lc-root{display:flex;flex-direction:column;gap:8px;padding:8px;box-sizing:border-box;background:#18191c;color:var(--dsw-alias-label-primary)}
.lc-card,.lc-pulse-header,.lc-pulse-inspector{box-sizing:border-box;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px}
.lc-inner{box-sizing:border-box;padding:8px 10px;border:1px solid var(--dsw-alias-border-l3);border-radius:12px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px}
.lc-agent-card{box-sizing:border-box;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--lc-subpanel-bg);color:var(--dsw-alias-label-primary);font-size:12px}
.lc-stat{box-sizing:border-box;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px}
.lc-core-kv{box-sizing:border-box;padding:8px 10px;border-radius:7px;background:var(--lc-control-track);color:var(--dsw-alias-label-primary);font-size:12px}
.overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:1000}
.mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1)}
.panel{position:relative;z-index:1;display:flex;flex-direction:column;gap:16px;width:720px;height:420px;box-sizing:border-box;padding:22px 24px;border-radius:18px;overflow:hidden;background:var(--dsw-alias-bg-layer-2);box-shadow:0 18px 50px rgba(0,0,0,.35);color:var(--dsw-alias-label-primary)}
.host-section{display:flex;flex-direction:column;gap:14px;width:100%}
.host-card{box-sizing:border-box;padding:14px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;background:var(--dsw-alias-settings-card-fill);color:var(--dsw-alias-label-primary);font-size:14px}
.host-module{box-sizing:border-box;padding:14px 16px;border:1px solid var(--dsw-alias-border-l3);border-radius:14px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-size:14px}
.host-control{box-sizing:border-box;width:200px;height:34px;border:1px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.host-tab{background:var(--dsw-alias-bg-base);border-radius:8px;padding:6px 8px}
.host-layer2{background:var(--dsw-alias-bg-layer-2);border-radius:8px;padding:6px 8px}
.mem-card{background:var(--dsh-mem-bg-card);border-radius:8px;padding:6px 8px}
.mem-inset{background:var(--dsh-mem-bg-inset);border-radius:8px;padding:6px 8px}
.dpui-tab{background:var(--dpui-selected);border-radius:8px;padding:6px 8px}
.dpui-card{background:var(--dpui-card);border-radius:8px;padding:6px 8px}
.cm-section{background:#f0f0f0;border-radius:8px;padding:6px 8px}
#panel-host{position:fixed;inset:0;z-index:25;pointer-events:none}
.bottom-panel{position:absolute;left:0;right:0;bottom:0;height:40px;background:transparent}
`;
const BODY = `
<div class="stage">
 <div class="wtg9ga_frame" id="shell-frame">
  <div class="wtg9ga_sidebarCol" style="display:none"></div>
  <div class="wtg9ga_centerCol">
   <div class="conv-root">
    <div class="conv-head">会话视图 tab</div>
    <div class="x_viewArea" id="view-area">
     <div class="view-tab-page" id="view-page"><h2>轨迹</h2><p>对话区 tab 页内容，背景应由当前风格包底板层提供，并跟随底板不透明度。</p></div>
     <div class="lc-root" id="lc-root"><div class="lc-card" id="lc-card">上下文 / 编队 卡片壳<div class="lc-inner" id="lc-inner">内嵌透明信息块</div><div class="lc-agent-card" id="lc-agent">原生子面板</div><div class="lc-stat" id="lc-stat">原生统计块</div><div class="lc-core-kv" id="lc-core">原生控制轨</div></div><header class="lc-pulse-header" id="lc-pulse-header">编队页头</header><div class="lc-pulse-inspector" id="lc-pulse-inspector">编队检查区</div></div>
    </div>
   </div>
  </div>
 </div>
 <div class="overlay" id="settings-overlay" role="presentation">
  <div class="mask" id="settings-mask" aria-hidden="true"></div>
  <div class="panel" id="settings-panel" role="dialog" aria-modal="true" data-shortcut-modal="settings">
   <div class="host-section">
    <div class="host-card" id="host-card">通用设置 / 账号与余额 / 模型 共用卡片材质</div>
    <div class="host-module" id="host-module">模型编辑区 / 搜索设置面板的内嵌模块材质</div>
    <input class="host-control" id="host-control" type="text" value="输入控件保持宿主语义" />
    <div class="host-tab" id="host-tab">分页面顶部 tab 标签</div>
    <div class="host-layer2" id="host-layer2">页面内小区块</div>
    <div class="mem-card" id="mem-card">记忆卡片</div>
    <div class="mem-inset" id="mem-inset">记忆内嵌块</div>
    <div class="dpui-tab" id="dpui-tab">千问办公顶部 tab</div>
    <div class="dpui-card" id="dpui-card">千问办公卡片</div>
    <div class="cm-section" id="cm-section">费用页面根区块</div>
    <iframe id="viz-preview" style="display:none" srcdoc='<html><head><style>:root{--dsh-viz-card:#232324}</style></head><body><script>var STYLE = "whale";</script><div class="card">preview</div></body></html>'></iframe>
   </div>
  </div>
 </div>
</div>
<div id="panel-host" data-dsh-panel-host="true"><div class="bottom-panel" id="bottom-panel">宿主底部面板挂载点</div></div>`;

const driver = (packId, theme, opacity, uiAlpha) => `
(function(){try{
 const requireStub=function(){throw new Error("no sync require");};
 requireStub.async=function(name){const key=String(name).replace(/^\\.\\//,"");const spec=window.__PACK_SPECS[key];if(!spec)return Promise.reject(new Error("pack chunk not found: "+name));return Promise.resolve(spec.factory(requireStub));};
 const mod=window.__SPEC.factory(requireStub);const ctx={theme:null,effect:function(fn){fn();},slots:{inject:function(){},register:function(){}},dispose:function(){}};
 localStorage.setItem("easy-cfg",JSON.stringify({uiAlpha:${uiAlpha},pack:${JSON.stringify(packId)}}));
 ${packId === "none" ? "" : `localStorage.setItem("easy-pack-${packId}",JSON.stringify({darkLock:${theme === "dark"},tabTitle:false,paperOpacity:${opacity},plateOpacity:${opacity}}));`}
 ${theme === "dark" ? 'document.body.setAttribute("data-ds-dark-theme","");' : ""}
 mod.apply(ctx);
 setTimeout(function(){try{
  if(document.getAnimations)document.getAnimations().forEach(function(a){try{a.finish();}catch(e){}});
  const read=function(id){const el=document.getElementById(id),cs=getComputedStyle(el);return{bgColor:cs.backgroundColor,bgImage:cs.backgroundImage,color:cs.color,radius:cs.borderTopLeftRadius,surface:el.getAttribute("data-easy-surface"),inlineBg:el.style.getPropertyValue("background-color")};};
  const plate=document.getElementById("easy-plate-layer");
  const plateImage=plate===null?"none":getComputedStyle(plate).backgroundImage;
  const vizKey='data-easy-viz-card="';
  const vizEl=document.getElementById("viz-preview");
  const vizAttr=vizEl?String(vizEl.getAttribute("srcdoc")||""):"";
  const vizAt=vizAttr.indexOf(vizKey);
  const vizMarker=vizAt===-1?null:vizAttr.slice(vizAt+vizKey.length,vizAttr.indexOf('"',vizAt+vizKey.length));
  const vbase=getComputedStyle(document.body).getPropertyValue("--easy-surface-base").trim();
  const vizPatchOkay=vizAttr!==""&&vizMarker===vbase&&vizAttr.indexOf("color-mix(in srgb, "+vbase+" 46%, transparent)")!==-1;
  document.title="RESULT:"+JSON.stringify({pack:document.body.getAttribute("data-easy-pack"),ui:document.body.getAttribute("data-easy-ui"),dark:document.body.hasAttribute("data-ds-dark-theme"),plateLayer:plate!==null,plateActive:document.body.getAttribute("data-easy-plate-active"),plateImage,frame:read("shell-frame"),panelHost:read("panel-host"),panelChild:read("bottom-panel"),viewPage:read("view-page"),lcRoot:read("lc-root"),lcCard:read("lc-card"),lcInner:read("lc-inner"),lcAgent:read("lc-agent"),lcStat:read("lc-stat"),lcCore:read("lc-core"),lcHeader:read("lc-pulse-header"),lcInspector:read("lc-pulse-inspector"),hostCard:read("host-card"),hostModule:read("host-module"),hostControl:read("host-control"),hostTab:read("host-tab"),hostLayer2:read("host-layer2"),memCard:read("mem-card"),memInset:read("mem-inset"),dpuiTab:read("dpui-tab"),dpuiCard:read("dpui-card"),cmSection:read("cm-section"),overlay:read("settings-overlay"),mask:read("settings-mask"),vizPatchOkay,surfaceBase:getComputedStyle(document.body).getPropertyValue("--easy-surface-base").trim()});
 }catch(e){document.title="ERR:"+String(e&&e.stack||e);}},2400);
}catch(e){document.title="ERR:"+String(e&&e.stack||e);}})();`;

function render(packId, theme, opacity, uiAlpha = 15) {
	const pack = packId === "none" ? null : PACKS[packId];
	const page = ["<!doctype html><html><head><meta charset=\"utf-8\"><title>pending</title><style>",
		DARK_CSS + (theme === "light" ? LIGHT_CSS : "") + SHARED_CSS + "</style></head><body>",
		"<script>window.__ModuleLoader__={load:function(spec){if(spec.chunk)window.__PACK_SPECS[spec.chunk.replace(/^\\.\\//,\"\")]=spec;else window.__SPEC=spec;}};window.__PACK_SPECS={};</script>",
		pack ? "<script>" + pack.src.replace(/<\/script/gi, "<\\/script") + "</script>" : "",
		"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "</script>",
		BODY,
		"<script>" + driver(packId, theme, opacity, uiAlpha) + "</script>",
		"</body></html>"].join("\n");
	const dir = mkdtempSync(join(tmpdir(), "easy-pack-coverage-"));
	const file = join(dir, "c.html"); writeFileSync(file, page, "utf8");
	let dom = "";
	try { dom = execFileSync(browsers[0], ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--user-data-dir=" + join(dir, "profile"), "--window-size=760,520", "--force-device-scale-factor=1", "--virtual-time-budget=7000", "--dump-dom", "file:///" + file.replace(/\\/g, "/")], { encoding: "utf8", timeout: 90000, maxBuffer: 64 * 1024 * 1024 }); }
	finally { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
	const m = /RESULT:(\{[^<]*\})/.exec(dom);
	if (!m) throw new Error("pack coverage probe produced no result; title=" + ((/<title>([\s\S]*?)<\/title>/.exec(dom) || [])[1] || "").slice(0, 500));
	return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}

const EXPECT = {
	qingxiao: { darkBase: [6, 16, 25], lightBase: [238, 247, 245], glow: "rgba(30, 111, 168" },
	cyberpunk: { darkBase: [5, 7, 13], lightBase: [243, 246, 251], glow: "rgba(0, 240, 255" },
	frostcrown: { darkBase: [6, 11, 30], lightBase: [238, 245, 252], glow: "rgba(143, 208, 238" }
};
const alphaOf = (css) => { if (!css || css === "transparent") return 0; const open = css.indexOf("("), close = css.lastIndexOf(")"); if (open < 0) return 1; const body = css.slice(open + 1, close); if (css.startsWith("color(")) { const slash = body.lastIndexOf("/"); return slash < 0 ? 1 : Number(body.slice(slash + 1).trim()); } const parts = body.split(","); return parts.length >= 4 ? Number(parts[3].trim()) : 1; };
const channels = (css) => { if (css.startsWith("color(")) { const open = css.indexOf("("), slash = css.lastIndexOf("/"); let body = css.slice(open + 1, slash).trim(); if (body.startsWith("srgb ")) body = body.slice(5).trim(); return body.split(/\s+/).map(Number); } return css.slice(css.indexOf("(") + 1, css.lastIndexOf(")")).split(",").slice(0, 3).map((x) => Number(x) / 255); };
const colorIs = (css, rgb, alpha) => Math.abs(alphaOf(css) - alpha) < 0.02 && channels(css).every((c, i) => Math.abs(c - rgb[i] / 255) < 0.02);
const strip = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
const alphaSum = (img) => { let sum = 0; for (const m of String(img).matchAll(/rgba?\([^)]*?,\s*([0-9.]+)\)/g)) sum += Number(m[1]); return sum; };
const fails = []; const need = (ok, msg) => { if (!ok) fails.push(msg); };

const R = {};
const DARK_OPS = [0, 30, 60, 100];
const LIGHT_OPS = [0, 60];
for (const [packId, exp] of Object.entries(EXPECT)) {
	for (const theme of ["dark", "light"]) {
		const ops = theme === "dark" ? DARK_OPS : LIGHT_OPS;
		for (const opacity of ops) {
			const r = render(packId, theme, opacity);
			R[packId + "/" + theme + "/" + opacity] = r;
			const base = theme === "dark" ? exp.darkBase : exp.lightBase;
			need(r.pack === packId && r.ui === "on" && r.dark === (theme === "dark"), packId + "/" + theme + "/" + opacity + " pack/ui/dark attrs wrong");
			need(colorIs(r.hostCard.bgColor, base, 0.46) && colorIs(r.hostModule.bgColor, base, 0.62), packId + "/" + theme + "/" + opacity + " settings inner materials not fixed translucent pack surfaces: card=" + r.hostCard.bgColor + " module=" + r.hostModule.bgColor);
			need(r.hostCard.radius === "18px", packId + "/" + theme + "/" + opacity + " host card radius changed: " + r.hostCard.radius);
			need(r.hostCard.color === (theme === "dark" ? "rgb(249, 250, 251)" : "rgb(15, 17, 21)") && r.hostModule.color === r.hostCard.color, packId + "/" + theme + "/" + opacity + " host text colours changed");
			need(colorIs(r.hostControl.bgColor, base, 0.64), packId + "/" + theme + "/" + opacity + " host control should use the fixed translucent pack layer-3 material: " + r.hostControl.bgColor);
			need(colorIs(r.hostTab.bgColor, base, 0.58) && colorIs(r.hostLayer2.bgColor, base, 0.54) && colorIs(r.memCard.bgColor, base, 0.46) && colorIs(r.memInset.bgColor, base, 0.52), packId + "/" + theme + "/" + opacity + " settings subpage tokens must map to fixed pack material: " + r.hostTab.bgColor + " / " + r.hostLayer2.bgColor + " / " + r.memCard.bgColor + " / " + r.memInset.bgColor);
			need(colorIs(r.dpuiTab.bgColor, base, 0.58) && colorIs(r.dpuiCard.bgColor, base, 0.46), packId + "/" + theme + "/" + opacity + " qwenwork derived tokens must map to fixed pack material: " + r.dpuiTab.bgColor + " / " + r.dpuiCard.bgColor);
			need(r.cmSection.bgColor === "rgba(0, 0, 0, 0)" && r.cmSection.bgImage === "none", packId + "/" + theme + "/" + opacity + " cost-meter settings section root must be transparent: " + r.cmSection.bgColor);
			need(r.viewPage.surface === null && r.viewPage.inlineBg === "", packId + "/" + theme + "/" + opacity + " tab page root got a generic surface marker/inline fill");
			need(r.lcInner.surface === null && r.lcInner.inlineBg === "" && r.lcInner.bgColor === "rgba(0, 0, 0, 0)", packId + "/" + theme + "/" + opacity + " lc-root descendants must stay free of generic surface tint: " + r.lcInner.surface + " / " + r.lcInner.bgColor);
			need(r.panelHost.bgColor === "rgba(0, 0, 0, 0)" && r.panelHost.surface === null && r.panelHost.inlineBg === "" && r.panelChild.surface === null && r.panelChild.inlineBg === "", packId + "/" + theme + "/" + opacity + " host panel mount must stay transparent/unmarked: " + r.panelHost.bgColor + " surface=" + r.panelHost.surface + " child=" + r.panelChild.surface);
			if (opacity === 0) {
				need(r.plateLayer === false, packId + "/" + theme + " plate layer should be absent at 0%");
				need(r.viewPage.bgColor === (theme === "dark" ? "rgb(44, 44, 46)" : "rgb(255, 255, 255)") && r.viewPage.bgImage === "none", packId + "/" + theme + " tab page at 0% must show host fill: " + r.viewPage.bgColor + " / " + r.viewPage.bgImage.slice(0, 80));
				need(colorIs(r.frame.bgColor, theme === "dark" ? [21, 21, 23] : [255, 255, 255], 0.15), packId + "/" + theme + " frame should keep the UI-alpha tint at 0% plate: " + r.frame.bgColor);
				need(r.lcRoot.bgColor === "rgb(24, 25, 28)" && r.lcCard.bgColor === (theme === "dark" ? "rgb(35, 35, 36)" : "rgb(246, 247, 249)") && r.lcHeader.bgColor === r.lcCard.bgColor && r.lcInspector.bgColor === r.lcCard.bgColor, packId + "/" + theme + " dsh-context surfaces must stay native at 0%: " + r.lcRoot.bgColor + " / " + r.lcCard.bgColor);
				need(r.lcAgent.bgColor === (theme === "dark" ? "rgb(35, 35, 36)" : "rgb(246, 247, 249)") && r.lcStat.bgColor === (theme === "dark" ? "rgb(44, 44, 46)" : "rgb(255, 255, 255)") && r.lcCore.bgColor === (theme === "dark" ? "rgb(44, 44, 46)" : "rgb(233, 237, 243)"), packId + "/" + theme + " dsh-context sub surfaces must stay native at 0%: " + r.lcAgent.bgColor + " / " + r.lcStat.bgColor + " / " + r.lcCore.bgColor);
			} else {
				need(r.plateLayer === true && strip(r.plateImage).includes(strip(exp.glow).replace("rgba(", "rgba(")), packId + "/" + theme + "/" + opacity + " pack plate layer/glow missing: " + r.plateImage.slice(0, 180));
				need(r.viewPage.bgColor === "rgba(0, 0, 0, 0)" && r.viewPage.bgImage === "none", packId + "/" + theme + "/" + opacity + " tab page must stay transparent for the pack plate: " + r.viewPage.bgColor + " / " + r.viewPage.bgImage.slice(0, 80));
				need(r.frame.bgColor === "rgba(0, 0, 0, 0)" && r.frame.bgImage === "none", packId + "/" + theme + "/" + opacity + " shell frame must yield to the plate layer (active=" + r.plateActive + "): " + r.frame.bgColor);
				need(r.lcRoot.bgColor === "rgba(0, 0, 0, 0)", packId + "/" + theme + "/" + opacity + " dsh-context root must be transparent: " + r.lcRoot.bgColor);
				const lcAlpha = theme === "dark" ? 0.18 : 0.82;
				need(colorIs(r.lcCard.bgColor, base, lcAlpha) && colorIs(r.lcHeader.bgColor, base, lcAlpha) && colorIs(r.lcInspector.bgColor, base, lcAlpha), packId + "/" + theme + "/" + opacity + " dsh-context large cards must be translucent pack material: " + r.lcCard.bgColor + " / " + r.lcHeader.bgColor + " / " + r.lcInspector.bgColor);
				const subA = theme === "dark" ? 0.24 : 0.86;
				const ctrlA = theme === "dark" ? 0.2 : 0.84;
				need(colorIs(r.lcAgent.bgColor, base, subA) && colorIs(r.lcStat.bgColor, base, subA) && colorIs(r.lcCore.bgColor, base, ctrlA), packId + "/" + theme + "/" + opacity + " dsh-context derived surfaces must be translucent pack material: " + r.lcAgent.bgColor + " / " + r.lcStat.bgColor + " / " + r.lcCore.bgColor);
			}
			need(r.vizPatchOkay === true, packId + "/" + theme + "/" + opacity + " visualize whale preview must inherit the pack material inside settings");
			need(r.overlay.bgColor === "rgba(0, 0, 0, 0)" && r.mask.bgColor === "rgba(0, 0, 0, 0)", packId + "/" + theme + "/" + opacity + " settings overlay/mask must stay transparent");
		}
	}
	const a30 = alphaSum(R[packId + "/dark/30"].plateImage), a60 = alphaSum(R[packId + "/dark/60"].plateImage), a100 = alphaSum(R[packId + "/dark/100"].plateImage);
	need(a30 < a60 && a60 < a100, packId + " plate layer alpha must follow 30<60<100: " + [a30, a60, a100].join(" < "));
	need(R[packId + "/dark/0"].hostCard.bgColor === R[packId + "/dark/60"].hostCard.bgColor && R[packId + "/dark/0"].hostModule.bgColor === R[packId + "/dark/60"].hostModule.bgColor, packId + " settings inner materials changed with pack plate opacity");
	need(R[packId + "/light/0"].hostCard.bgColor === R[packId + "/light/60"].hostCard.bgColor && R[packId + "/light/0"].hostModule.bgColor === R[packId + "/light/60"].hostModule.bgColor, packId + " light settings inner materials changed with pack plate opacity");
}
const N = render("none", "dark", 0);
need(N.pack === "none" && N.ui === "on" && N.plateLayer === false && !N.plateLayer, "default pack should stay native");
need(N.hostCard.bgColor === "rgb(44, 44, 46)" && N.hostModule.bgColor === "rgb(26, 27, 30)", "default pack must keep host card/module materials: " + N.hostCard.bgColor + " / " + N.hostModule.bgColor);
need(N.viewPage.bgColor === "rgb(44, 44, 46)" && N.viewPage.bgImage === "none" && N.viewPage.surface === null, "default pack tab page must stay host-native: " + N.viewPage.bgColor);
need(N.lcRoot.bgColor === "rgb(24, 25, 28)" && N.lcCard.bgColor === "rgb(35, 35, 36)" && N.lcHeader.bgColor === "rgb(35, 35, 36)" && N.lcInspector.bgColor === "rgb(35, 35, 36)", "default pack dsh-context surfaces must stay native: " + N.lcCard.bgColor);
need(colorIs(N.frame.bgColor, [21, 21, 23], 0.15), "default pack keeps the UI-alpha frame tint: " + N.frame.bgColor);
need(N.hostTab.bgColor === "rgb(21, 21, 23)" && N.hostLayer2.bgColor === "rgb(44, 44, 46)" && N.memCard.bgColor === "rgb(44, 44, 46)" && N.memInset.bgColor === "rgb(35, 35, 36)", "default pack keeps host settings tokens native: " + N.hostTab.bgColor + " / " + N.hostLayer2.bgColor + " / " + N.memCard.bgColor + " / " + N.memInset.bgColor);
need(N.dpuiTab.bgColor === "rgb(21, 21, 23)" && N.dpuiCard.bgColor === "rgb(35, 35, 36)" && N.cmSection.bgColor === "rgb(240, 240, 240)", "default pack keeps qwenwork/cost-meter settings native: " + N.dpuiTab.bgColor + " / " + N.dpuiCard.bgColor + " / " + N.cmSection.bgColor);
need(N.vizPatchOkay === false, "default pack must not patch visualize previews");
need(N.panelHost.bgColor === "rgba(0, 0, 0, 0)" && N.panelHost.surface === null && N.panelHost.inlineBg === "" && N.panelChild.surface === null, "default pack host panel mount must stay transparent/unmarked: " + N.panelHost.bgColor);

const B = render("qingxiao", "dark", 60, 100);
need(B.ui === null && B.plateLayer === true, "uiAlpha=100 boundary: plugin gate off but pack plate layer still exists");
need(B.viewPage.bgColor === "rgb(44, 44, 46)" && B.viewPage.bgImage === "none" && B.viewPage.surface === null, "uiAlpha=100 boundary: host opaque tab page must cover plate: " + B.viewPage.bgColor);
need(B.lcCard.bgColor === "rgb(35, 35, 36)" && B.lcHeader.bgColor === "rgb(35, 35, 36)" && B.lcInspector.bgColor === "rgb(35, 35, 36)", "uiAlpha=100 boundary: dsh-context cards must stay host-native: " + B.lcCard.bgColor);
need(B.panelHost.bgColor === "rgba(0, 0, 0, 0)" && B.panelHost.surface === null && B.panelHost.inlineBg === "", "uiAlpha=100 boundary: host panel mount must stay bare: " + B.panelHost.bgColor);
need(B.vizPatchOkay === false, "uiAlpha=100 boundary: visualize previews must not be patched");

console.log("pack coverage probe results:");
for (const packId of Object.keys(EXPECT)) {
	const a = R[packId + "/dark/0"], b = R[packId + "/dark/30"], c = R[packId + "/dark/60"], d = R[packId + "/dark/100"];
	console.log("  " + packId + ": card=" + b.hostCard.bgColor + " module=" + b.hostModule.bgColor + " | tab0=" + a.viewPage.bgColor + " tab30=" + b.viewPage.bgColor + " plateAlpha=" + [alphaSum(b.plateImage).toFixed(3), alphaSum(c.plateImage).toFixed(3), alphaSum(d.plateImage).toFixed(3)].join("/"));
}
console.log("  none/dark: card=" + N.hostCard.bgColor + " module=" + N.hostModule.bgColor + " tab=" + N.viewPage.bgColor + " plate=" + N.plateLayer);
console.log("  uiAlpha100: ui=" + B.ui + " tab=" + B.viewPage.bgColor + " plate=" + B.plateLayer);
if (fails.length > 0) { console.error("FAIL\n  - " + fails.join("\n  - ")); process.exit(1); }
console.log("PACK-COVERAGE PROBE OK: settings card/module/base/layer1/2/3 + dsh-prime-memory card/inset + qwenwork derived tokens map to fixed translucent pack surfaces inside settings only; cost-meter .cm-section stays transparent inside settings; visualize whale preview iframe inherits the 46% pack material inside settings and stays untouched for default pack/uiAlpha100; shell frame yields when a pack plate exists and keeps the UI-alpha tint at 0%; conversation tab roots stay transparent for the active pack plate and host-native at 0%; dsh-context root/cards/derived surfaces yield to the plate (dark 18/24/20% / light 82/86/84%) and stay native at 0%; host floating-panel mount stays transparent/unmarked so it cannot veil the plate; plate alpha follows 30<60<100; default pack native; uiAlpha=100 boundary preserved.");
