// Pack surface-plate probe: AccountMenu popup material + settings panel body.
//
//   node scripts/probe-pack-surfaces.mjs
//
// Real hub bundle + real style-pack chunks (mounted through require.async),
// authentic host dark/light tokens, and the host's stable surface attributes.
// Verifies fixed-strength palette plates for qingxiao/cyberpunk/frostcrown in
// dark and light (darkLock released), the default pack staying native, the
// settings overlay/mask staying transparent, and account-menu material /
// settings panel using their own shared recipes independent of plate opacity.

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
 --dsw-alias-label-primary-foreground:#0f1115;--dsw-alias-switch-thumb:#adb2b8;--dsw-alias-brand-primary:#f9fafb;
 --dsw-alias-border-l2:#ffffff1f;--dsw-alias-border-l3:#ffffff29;--dsw-alias-border-l4:rgba(255,255,255,.20);
 --dsw-alias-bg-layer-2:#2c2c2e;--dsw-alias-bg-layer-3:#353638;--dsw-alias-state-error-primary:#f25a5a;
 --dsw-alias-button-primary-fill:#f9fafb;--dsw-alias-state-warn-primary:#fbbf24;--dsw-alias-state-warn-secondary:#8a6a1e;--dsw-alias-state-warn-tertiary:#3a2f16;
 --dsw-specific-input-major:#1f2023;--dsw-radius-md:10px;--dsw-radius-sm:6px;--dsw-radius-xl:18px;--dsw-shadow-lv2:0 12px 32px rgba(0,0,0,.45);
 --dsw-menu-surface-fill:#1f2126;--dsw-menu-backdrop-filter:blur(24px);--dsw-alias-bg-mask-1:rgba(0,0,0,.36);
 background-color:#0d1320;background-image:linear-gradient(135deg,#182231,#232840 55%,#122632);}
`;
const LIGHT_CSS = `
html{background-color:#e7edf6}
body{--dsw-alias-bg-base:#ffffff;--dsw-alias-label-primary:#0f1115;--dsw-alias-label-secondary:#61666b;--dsw-alias-label-tertiary:#81858c;
 --dsw-alias-label-primary-foreground:#ffffff;--dsw-alias-switch-thumb:#ffffff;--dsw-alias-brand-primary:#0f1115;
 --dsw-alias-border-l2:#0000001a;--dsw-alias-border-l3:#0000001f;--dsw-alias-border-l4:rgba(15,17,21,.20);
 --dsw-alias-bg-layer-2:#ffffff;--dsw-alias-bg-layer-3:#ffffff;--dsw-alias-state-error-primary:#ec1313;
 --dsw-alias-button-primary-fill:#0f1115;--dsw-alias-state-warn-primary:#b45309;--dsw-alias-state-warn-secondary:#d9a35b;--dsw-alias-state-warn-tertiary:#fbefd9;
 --dsw-specific-input-major:#ffffff;--dsw-shadow-lv2:0 12px 32px rgba(15,17,21,.14);
 --dsw-menu-surface-fill:#ffffff;--dsw-menu-backdrop-filter:blur(24px);--dsw-alias-bg-mask-1:rgba(0,0,0,.18);
 background-color:#eef3fa;background-image:linear-gradient(135deg,#eef3fa,#e4ebf4 55%,#e9eff8);color:#0f1115;}
`;
const SHARED_CSS = `
.stage{position:absolute;inset:0}
.wtg9ga_frame{position:absolute;inset:0;display:flex}
.wtg9ga_centerCol{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:var(--dsw-alias-label-secondary)}
.menu{position:fixed;left:24px;bottom:78px;width:210px;box-sizing:border-box;border-radius:14px;padding:6px;box-shadow:0 10px 30px rgba(0,0,0,.35);isolation:isolate;color:var(--dsw-alias-label-primary);font-size:13px}
#account-trigger{background:transparent;border:0;color:inherit;font:inherit}
.menu > .material{position:absolute;inset:0;z-index:-1;border-radius:inherit;background:var(--dsw-menu-surface-fill);backdrop-filter:var(--dsw-menu-backdrop-filter);pointer-events:none}
.menu-item{position:relative;display:flex;align-items:center;height:36px;padding:0 10px;border-radius:8px}
.menu-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.15))}
.overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:1000}
.mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1)}
.panel{position:relative;z-index:1;display:grid;grid-template-columns:180px 1fr;width:620px;height:380px;border-radius:18px;overflow:hidden;background:var(--dsw-alias-bg-layer-2);box-shadow:0 18px 50px rgba(0,0,0,.35);color:var(--dsw-alias-label-primary)}
.nav{padding:22px 14px;display:flex;flex-direction:column;gap:8px;font-size:14px}
.nav-item{padding:8px 12px;border-radius:8px}
.nav-item.on{background:rgba(128,128,128,.18)}
.options{padding:22px 24px;overflow:auto}
.option-title{font-size:18px;font-weight:600;margin-bottom:8px}
.option-desc{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);margin-bottom:18px}
.option-row{display:flex;justify-content:space-between;padding:12px 0;border-top:1px solid var(--dsw-alias-border-l2);font-size:13px}
`;
const BODY = `
<div class="stage"><div class="wtg9ga_frame">
 <div class="wtg9ga_sidebarCol" style="display:none"></div>
 <div class="wtg9ga_centerCol" id="chat">会话背景</div>
</div></div>
<button id="account-trigger" type="button" aria-haspopup="menu" aria-expanded="true" aria-label="账号菜单" style="position:fixed;left:24px;bottom:22px;width:180px;height:42px">账号</button>
<div id="account-menu" class="menu" role="menu" data-menu-material="translucent">
 <div id="menu-material" class="material material-child" aria-hidden="true"></div>
 <div class="menu-item">设置</div><div class="menu-item">联系我们</div><div class="menu-item">退出登录</div>
</div>
<div id="settings-overlay" class="overlay" role="presentation">
 <div id="settings-mask" class="mask" aria-hidden="true"></div>
 <div id="settings-panel" class="panel" role="dialog" aria-modal="true" data-shortcut-modal="settings">
  <div class="nav"><div class="nav-item">通用</div><div class="nav-item on">简单风格</div><div class="nav-item">模型</div></div>
  <div class="options"><div class="option-title">设置面板</div><div class="option-desc">风格包的底板颜色应在这里连续显示，文字保持可读。</div><div class="option-row"><span>底板风格</span><span>跟随当前风格包</span></div><div class="option-row"><span>布局与控件</span><span>保持宿主原样</span></div></div>
 </div>
</div>`;

const driver = (packId, theme, lightLockReleased) => `
(function(){try{
 const requireStub=function(){throw new Error("no sync require");};
 requireStub.async=function(name){const key=String(name).replace(/^\\.\\//,"");const spec=window.__PACK_SPECS[key];if(!spec)return Promise.reject(new Error("pack chunk not found: "+name));return Promise.resolve(spec.factory(requireStub));};
 const mod=window.__SPEC.factory(requireStub);const ctx={theme:null,effect:function(fn){fn();},slots:{inject:function(){},register:function(){}},dispose:function(){}};
 localStorage.setItem("easy-cfg",JSON.stringify({uiAlpha:15,pack:${JSON.stringify(packId)}}));
 localStorage.setItem("easy-pack-${packId}",JSON.stringify({darkLock:${lightLockReleased ? "false" : "true"},tabTitle:false,paperOpacity:0,plateOpacity:0}));
 ${theme === "dark" ? 'document.body.setAttribute("data-ds-dark-theme","");' : ""}
 mod.apply(ctx);
 setTimeout(function(){try{
  if(document.getAnimations)document.getAnimations().forEach(function(a){try{a.finish();}catch(e){}});
  const read=function(id){const el=document.getElementById(id),cs=getComputedStyle(el);return{bgColor:cs.backgroundColor,bgImage:cs.backgroundImage,bgSize:cs.backgroundSize,bgAttachment:cs.backgroundAttachment,color:cs.color,radius:cs.borderTopLeftRadius,backdrop:cs.backdropFilter};};
  const bs=getComputedStyle(document.body);
  document.title="RESULT:"+JSON.stringify({pack:document.body.getAttribute("data-easy-pack"),ui:document.body.getAttribute("data-easy-ui"),dark:document.body.hasAttribute("data-ds-dark-theme"),vars:{base:bs.getPropertyValue("--easy-surface-base").trim(),plate:bs.getPropertyValue("--easy-surface-plate").trim(),menu:bs.getPropertyValue("--easy-surface-menu-plate").trim()},menu:read("account-menu"),panel:read("settings-panel"),material:read("menu-material"),overlay:read("settings-overlay"),mask:read("settings-mask"),trigger:read("account-trigger"),menuTagged:document.getElementById("account-menu").hasAttribute("data-easy-account-menu"),plateLayer:document.getElementById("easy-plate-layer")!==null,errors:[]});
 }catch(e){document.title="ERR:"+String(e&&e.stack||e);}},2200);
}catch(e){document.title="ERR:"+String(e&&e.stack||e);}})();`;

function render(packId, theme, lightLockReleased = false, shot = null, shotMode = null) {
	const pack = packId === "none" ? null : PACKS[packId];
	const modeCss = shotMode === "menu" ? "#settings-overlay{display:none!important}" : shotMode === "settings" ? "#account-menu{display:none!important}" : "";
	const page = ["<!doctype html><html><head><meta charset=\"utf-8\"><title>pending</title><style>",
		DARK_CSS + (theme === "light" ? LIGHT_CSS : "") + SHARED_CSS + modeCss + "</style></head><body>",
		"<script>window.__ModuleLoader__={load:function(spec){if(spec.chunk)window.__PACK_SPECS[spec.chunk.replace(/^\\.\\//,\"\")]=spec;else window.__SPEC=spec;}};window.__PACK_SPECS={};</script>",
		pack ? "<script>" + pack.src.replace(/<\/script/gi, "<\\/script") + "</script>" : "",
		"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "</script>",
		BODY,
		"<script>" + driver(packId, theme, lightLockReleased) + "</script>",
		"</body></html>"].join("\n");
	const dir = mkdtempSync(join(tmpdir(), "easy-pack-surfaces-"));
	const file = join(dir, "s.html"); writeFileSync(file, page, "utf8");
	let dom = "";
	try {
		const args = ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--user-data-dir=" + join(dir, "profile"), "--window-size=760,520", "--force-device-scale-factor=1", "--virtual-time-budget=6000", "--dump-dom"];
		if (shot !== null) args.push("--screenshot=" + shot);
		args.push("file:///" + file.replace(/\\/g, "/"));
		dom = execFileSync(browsers[0], args, { encoding: "utf8", timeout: 90000, maxBuffer: 64 * 1024 * 1024 });
	}
	finally { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
	const m = /RESULT:(\{[^<]*\})/.exec(dom);
	if (!m) {
		if (shot !== null) return null;
		throw new Error("pack surfaces probe produced no result; title=" + ((/<title>([\s\S]*?)<\/title>/.exec(dom) || [])[1] || "").slice(0, 500));
	}
	return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}

const shotDirArg = process.argv.indexOf("--shot-dir");
if (shotDirArg !== -1 && process.argv[shotDirArg + 1]) {
	const outDir = process.argv[shotDirArg + 1];
	for (const packId of ["qingxiao", "cyberpunk", "frostcrown"]) {
		for (const theme of ["dark", "light"]) {
			for (const mode of ["settings", "menu"]) {
				const shot = join(outDir, "pack-surface-" + mode + "-" + packId + "-" + theme + ".png");
				render(packId, theme, theme === "light", shot, mode);
				console.log("surface screenshot: " + shot);
			}
		}
	}
	process.exit(0);
}

const EXPECT = {
	qingxiao: {
		darkBase: [6, 16, 25], lightBase: [238, 247, 245],
		darkPanel: "rgba(30,111,168,0.16)", darkMenu: "rgba(30,111,168,0.24)",
		lightPanel: "rgba(30,111,168,0.12)", lightMenu: "rgba(30,111,168,0.18)"
	},
	cyberpunk: {
		darkBase: [5, 7, 13], lightBase: [243, 246, 251],
		darkPanel: "rgba(0,240,255,0.06)", darkMenu: "rgba(0,240,255,0.12)",
		lightPanel: "rgba(0,155,175,0.1)", lightMenu: "rgba(0,155,175,0.16)"
	},
	frostcrown: {
		darkBase: [6, 11, 30], lightBase: [238, 245, 252],
		darkPanel: "rgba(143,208,238,0.16)", darkMenu: "rgba(143,208,238,0.24)",
		lightPanel: "rgba(91,143,212,0.12)", lightMenu: "rgba(91,143,212,0.18)"
	}
};
const strip = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
const hasColor = (img, needle) => strip(img).includes(strip(needle));
const baseIs = (css, rgb) => strip(css) === "rgb(" + rgb.join(",") + ")" || strip(css).startsWith("rgb(" + rgb.join(",") + " /");
const fails = []; const need = (ok, msg) => { if (!ok) fails.push(msg); };

const R = {};
for (const [packId, exp] of Object.entries(EXPECT)) {
	for (const theme of ["dark", "light"]) {
		const r = render(packId, theme, theme === "light");
		R[packId + "/" + theme] = r;
		const p = theme === "dark" ? { panel: exp.darkPanel, menu: exp.darkMenu, base: exp.darkBase } : { panel: exp.lightPanel, menu: exp.lightMenu, base: exp.lightBase };
		need(r.pack === packId && r.ui === "on", packId + "/" + theme + " pack/ui attr mismatch: " + r.pack + " / " + r.ui);
		need(r.dark === (theme === "dark"), packId + "/" + theme + " dark attr mismatch: " + r.dark);
		need(r.menuTagged === true, packId + "/" + theme + " AccountMenu root was not tagged");
		need(baseIs(r.panel.bgColor, p.base), packId + "/" + theme + " settings base color mismatch: " + r.panel.bgColor);
		need(hasColor(r.panel.bgImage, p.panel), packId + "/" + theme + " settings plate missing " + p.panel + ": " + r.panel.bgImage.slice(0, 260));
		need(baseIs(r.material.bgColor, p.base), packId + "/" + theme + " AccountMenu material base mismatch: " + r.material.bgColor);
		need(hasColor(r.material.bgImage, p.menu), packId + "/" + theme + " AccountMenu plate missing " + p.menu + ": " + r.material.bgImage.slice(0, 260));
		need(r.panel.bgSize === "cover" && r.panel.bgAttachment === "scroll" && r.material.bgSize === "cover" && r.material.bgAttachment === "scroll", packId + "/" + theme + " surface size/attachment not fixed to each box");
		need(r.panel.radius === "18px" && r.material.radius === "14px", packId + "/" + theme + " host surface radius changed: " + r.panel.radius + " / " + r.material.radius);
		need(r.overlay.bgColor === "rgba(0, 0, 0, 0)" && r.overlay.bgImage === "none" && r.mask.bgColor === "rgba(0, 0, 0, 0)" && r.mask.bgImage === "none", packId + "/" + theme + " settings overlay/mask must stay transparent: " + JSON.stringify({ overlay: r.overlay, mask: r.mask }).slice(0, 260));
		need(strip(r.trigger.bgColor) === "rgba(0,0,0,0)", packId + "/" + theme + " AccountMenu trigger should stay bare: " + r.trigger.bgColor);
		need(r.plateLayer === false, packId + "/" + theme + " global plate layer should stay absent at default plateOpacity 0");
		need(r.vars.base !== "" && r.vars.plate !== "" && r.vars.menu !== "", packId + "/" + theme + " surface vars missing");
	}
}
const N = render("none", "dark");
need(N.pack === "none" && N.menuTagged === true, "neutral pack should still tag account menu");
need(N.panel.bgColor === "rgb(44, 44, 46)" && N.panel.bgImage === "none", "default pack must leave settings panel native: " + N.panel.bgColor + " / " + N.panel.bgImage.slice(0, 120));
need(N.material.bgColor === "rgb(31, 33, 38)" && N.material.bgImage === "none", "default pack must leave AccountMenu material native: " + N.material.bgColor + " / " + N.material.bgImage.slice(0, 120));
need(N.vars.base === "" && N.vars.plate === "" && N.vars.menu === "", "default pack must not publish surface vars");
need(N.overlay.bgColor === "rgba(0, 0, 0, 0)" && N.mask.bgColor === "rgba(0, 0, 0, 0)", "default pack overlay/mask transparency regressed");

console.log("pack surface probe results:");
for (const key of ["qingxiao/dark", "qingxiao/light", "cyberpunk/dark", "cyberpunk/light", "frostcrown/dark", "frostcrown/light"]) {
	const r = R[key];
	console.log("  " + key + ": panel=" + r.panel.bgColor + " plate=" + r.panel.bgImage.slice(0, 90) + " ... menu=" + r.material.bgColor + " / " + r.material.bgImage.slice(0, 76) + " ... radius=" + r.menu.radius + "/" + r.material.radius);
}
console.log("  none/dark: panel=" + N.panel.bgColor + " image=" + N.panel.bgImage + " menu=" + N.material.bgColor + " image=" + N.material.bgImage);
if (fails.length > 0) { console.error("FAIL\n  - " + fails.join("\n  - ")); process.exit(1); }
console.log("PACK-SURFACES PROBE OK: 3 packs × dark/light fixed-strength panel + compact menu plates; default pack native; overlay/mask transparent; trigger bare; global plate layer absent at 0%; host radii preserved.");
