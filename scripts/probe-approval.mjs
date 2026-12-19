// Approval-panel runtime probe (方案 A: approval confirm tier).
//
//   node scripts/probe-approval.mjs
//   node scripts/probe-approval.mjs --shot-dark out.png
//   node scripts/probe-approval.mjs --shot-light out.png
//
// Real hub bundle + authentic DSH dark/light aliases + host ApprovalCard DOM.
// The approval card takes over the composer, so the default fixture has no
// [data-composer-input] (same as production takeover); one extra render keeps a
// composer input present to prove approval controls are classified regardless,
// while an ordinary primary button outside the card stays untouched.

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
 background-color:#0d1320;
 background-image:radial-gradient(circle at 18% 20%,#314967 0,rgba(49,73,103,0) 42%),radial-gradient(circle at 85% 75%,#5a3a5d 0,rgba(90,58,93,0) 45%),linear-gradient(135deg,#182231,#232840 55%,#122632);
 background-attachment:fixed;}
`;
const LIGHT_CSS = `
html{background-color:#e7edf6}
body{--dsw-alias-bg-base:#ffffff;--dsw-alias-label-primary:#0f1115;--dsw-alias-label-secondary:#61666b;--dsw-alias-label-tertiary:#81858c;
 --dsw-alias-label-primary-foreground:#ffffff;--dsw-alias-switch-thumb:#ffffff;--dsw-alias-brand-primary:#0f1115;
 --dsw-alias-border-l2:#0000001a;--dsw-alias-border-l3:#0000001f;--dsw-alias-border-l4:rgba(15,17,21,.20);
 --dsw-alias-bg-layer-2:#ffffff;--dsw-alias-bg-layer-3:#ffffff;--dsw-alias-state-error-primary:#ec1313;
 --dsw-alias-button-primary-fill:#0f1115;--dsw-alias-state-warn-primary:#b45309;--dsw-alias-state-warn-secondary:#d9a35b;--dsw-alias-state-warn-tertiary:#fbefd9;
 --dsw-specific-input-major:#ffffff;--dsw-shadow-lv2:0 12px 32px rgba(15,17,21,.14);
 background-color:#eef3fa;background-image:radial-gradient(circle at 15% 20%,#d7e4f5 0,rgba(215,228,245,0) 42%),radial-gradient(circle at 85% 75%,#eadcf0 0,rgba(234,220,240,0) 45%),linear-gradient(135deg,#eef3fa,#e4ebf4 55%,#e9eff8);color:#0f1115;}
`;
const SHARED_CSS = `
.stage{position:absolute;inset:0}
.wtg9ga_frame{position:absolute;inset:0;display:flex}
.wtg9ga_frame>.wtg9ga_sidebarCol{width:188px!important;flex:0 0 188px!important;zoom:1!important;box-sizing:border-box;padding:24px 16px;border-right:1px solid rgba(128,128,128,.18)}
.side h2{margin:0 0 16px;font-size:14px;letter-spacing:.06em;opacity:.65}
.side div{padding:8px 11px;margin-bottom:4px;border-radius:9px;font-size:13px;opacity:.7}
.side div.on{background:rgba(128,150,200,.16);opacity:1}
.chat{flex:1;display:flex;flex-direction:column;align-items:center;min-width:0;padding:28px 32px 0}
.chat-head{width:100%;max-width:680px;font-size:11px;letter-spacing:.14em;opacity:.55;text-transform:uppercase;margin-bottom:16px}
.bubble{width:100%;max-width:680px;border-left:2px solid rgba(128,128,128,.28);padding:2px 0 2px 14px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:21px;margin-bottom:10px}
.spacer{flex:1}
.approval-root{width:100%;display:flex;flex-direction:column;align-items:center;padding:8px 0 18px;box-sizing:border-box}
.approval-card{width:100%;max-width:680px;box-sizing:border-box;overflow:hidden;border:1px solid var(--dsw-alias-state-warn-secondary);border-radius:var(--dsw-radius-xl);background:var(--dsw-specific-input-major);box-shadow:var(--dsw-shadow-lv2)}
.approval-strip{display:flex;align-items:center;gap:8px;padding:10px 16px;background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-state-warn-primary);font-size:13px;line-height:18px;font-weight:500}
.approval-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 8px var(--dsw-alias-state-warn-primary);flex:none}
.approval-body{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;padding:12px 16px 0}
.approval-title{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:500;line-height:24px}
.approval-desc{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
.approval-command{color:var(--dsw-alias-label-tertiary);font-family:"Cascadia Mono","Consolas",monospace;font-size:13px;line-height:20px;white-space:pre-wrap;word-break:break-all}
.approval-actionRow{display:flex;align-items:center;justify-content:flex-end;gap:10px 16px;padding:14px 16px}
.approval-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-shrink:0;margin-left:auto}
.O0EOaW_button{box-sizing:border-box;border-radius:var(--dsw-radius-md);cursor:pointer;color:var(--dsw-alias-label-primary);background:0 0;border:none;justify-content:center;align-items:center;gap:4px;padding:0 14px;font:inherit;font-size:13px;line-height:22px;display:inline-flex;height:34px}
.O0EOaW_primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:500}
.O0EOaW_outline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-button-outline-color,var(--dsw-alias-border-l3));background:0 0;border:.5px solid transparent}
.O0EOaW_button:disabled{opacity:.5;cursor:default}
`;
const BODY = `
<div class="stage">
 <div class="wtg9ga_frame">
  <div class="wtg9ga_sidebarCol side"><h2>工作台</h2><div>对话</div><div class="on">会话 · 权限审批</div><div>插件</div><div>插件市场</div></div>
  <div class="wtg9ga_centerCol chat">
   <div class="chat-head">DSH · 对话页 · 权限审批面板（15%）</div>
   <div class="bubble">助手请求运行一个需要你确认的操作。审批卡接管了输入区，下面的「允许」是主操作，「拒绝」是次操作。</div>
   <button id="chat-plain-primary" type="button" class="O0EOaW_button O0EOaW_primary" style="display:none">普通主按钮</button>
   <div class="spacer"></div>
   <div class="approval-root" data-approval-key="probe-approval-1">
    <div class="approval-card" id="approval-card">
     <div class="approval-strip" id="approval-strip"><span class="approval-dot"></span>等待你的确认</div>
     <div class="approval-body">
      <div class="approval-title">允许运行命令？</div>
      <p class="approval-desc">该命令会在当前工作区执行，并可能修改文件。</p>
      <div class="approval-command">npm run build -- --check</div>
     </div>
     <div class="approval-actionRow">
      <div class="approval-actions">
       <button id="approval-reject" type="button" class="O0EOaW_button O0EOaW_outline approval-reject">拒绝</button>
       <button id="approval-allow" type="button" class="O0EOaW_button O0EOaW_primary approval-allow">允许</button>
      </div>
     </div>
    </div>
   </div>
  </div>
 </div>
</div>`;

const driver = (uiAlpha, theme, withComposer) => `
(function(){try{
 const errs=[];const requireStub=function(){throw new Error("no sync require");};requireStub.async=function(){return Promise.reject(new Error("no async require"));};
 console.error=function(){errs.push(Array.prototype.map.call(arguments,String).join(" "));};
 const mod=window.__SPEC.factory(requireStub);const ctx={theme:null,effect:function(fn){fn();},slots:{inject:function(){},register:function(){}},dispose:function(){}};
 localStorage.setItem("easy-cfg",JSON.stringify({uiAlpha:${uiAlpha}}));
 ${theme === "dark" ? 'document.body.setAttribute("data-ds-dark-theme","");' : ""}
 mod.apply(ctx);
 setTimeout(function(){try{
  if(document.getAnimations)document.getAnimations().forEach(function(a){try{a.finish();}catch(e){}});
  const read=function(id){const el=document.getElementById(id);const cs=getComputedStyle(el);return{bg:cs.backgroundColor,color:cs.color,shadow:cs.boxShadow,radius:cs.borderTopLeftRadius,backdrop:cs.backdropFilter,control:el.getAttribute("data-easy-control"),surface:el.getAttribute("data-easy-surface"),inlineBg:el.style.getPropertyValue("background-color")};};
  const bodyStyle=document.body.style;
  document.title="RESULT:"+JSON.stringify({
   uiAttr:document.body.getAttribute("data-easy-ui"),
   vars:{uiA:bodyStyle.getPropertyValue("--easy-ui-a"),inkA:bodyStyle.getPropertyValue("--easy-ctl-ink-a"),warnFg:bodyStyle.getPropertyValue("--easy-ctl-warn-fg"),warningFillA:bodyStyle.getPropertyValue("--easy-ctl-warning-fill-a"),warmA:bodyStyle.getPropertyValue("--easy-ctl-approval-warm-a"),cardA:bodyStyle.getPropertyValue("--easy-ctl-approval-card-a")},
   allow:read("approval-allow"),reject:read("approval-reject"),card:read("approval-card"),strip:read("approval-strip"),chatPlain:read("chat-plain-primary"),errors:errs.slice(0,3)
  });
 }catch(e){document.title="ERR:"+String(e&&e.stack||e);}},1000);
}catch(e){document.title="ERR:"+String(e&&e.stack||e);}})();`;

function render(uiAlpha, theme = "dark", opts = {}) {
	const body = opts.withComposer
		? BODY.replace('<div class="wtg9ga_centerCol chat">', '<div class="wtg9ga_centerCol chat"><input data-composer-input type="text" hidden>')
		: BODY;
	const page = [
		"<!doctype html><html><head><meta charset=\"utf-8\"><title>pending</title><style>",
		DARK_CSS + (theme === "light" ? LIGHT_CSS : "") + SHARED_CSS + "</style></head><body>",
		"<script>window.__ModuleLoader__={load:function(spec){window.__SPEC=spec;}};</script>",
		"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "</script>",
		body,
		"<script>" + driver(uiAlpha, theme, opts.withComposer === true) + "</script>",
		"</body></html>"
	].join("\n");
	const dir = mkdtempSync(join(tmpdir(), "easy-approval-"));
	const file = join(dir, "p.html");
	writeFileSync(file, page, "utf8");
	const args = ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--user-data-dir=" + join(dir, "profile"),
		"--window-size=900,640", "--force-device-scale-factor=1", "--virtual-time-budget=3500", "--dump-dom"];
	if (opts.shot) args.push("--screenshot=" + opts.shot);
	args.push("file:///" + file.replace(/\\/g, "/"));
	let dom = "";
	try { dom = execFileSync(browsers[0], args, { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 }); }
	finally { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
	const m = /RESULT:(\{[^<]*\})/.exec(dom);
	if (!m) throw new Error("approval probe produced no result; title=" + ((/<title>([\s\S]*?)<\/title>/.exec(dom) || [])[1] || "").slice(0, 300));
	return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}

if (process.argv.includes("--shot-dark") || process.argv.includes("--shot-light")) {
	const light = process.argv.includes("--shot-light");
	const at = process.argv.indexOf(light ? "--shot-light" : "--shot-dark");
	render(15, light ? "light" : "dark", { shot: process.argv[at + 1] });
	console.log("approval screenshot (" + (light ? "light" : "dark") + "): " + process.argv[at + 1]);
	process.exit(0);
}

const alphaOf = (css) => { if (!css || css === "transparent") return 0; const open = css.indexOf("("), close = css.lastIndexOf(")"); if (open < 0) return 1; const body = css.slice(open + 1, close); if (css.startsWith("color(")) { const slash = body.lastIndexOf("/"); return slash < 0 ? 1 : Number(body.slice(slash + 1).trim()); } const parts = body.split(","); return parts.length >= 4 ? Number(parts[3].trim()) : 1; };
const channels = (css) => { if (css.startsWith("color(")) { const open = css.indexOf("("), slash = css.lastIndexOf("/"); let body = css.slice(open + 1, slash).trim(); if (body.startsWith("srgb ")) body = body.slice(5).trim(); return body.split(/\s+/).map(Number); } return css.slice(css.indexOf("(") + 1, css.lastIndexOf(")")).split(",").slice(0, 3).map((x) => Number(x) / 255); };
const colorIs = (css, rgb, alpha) => Math.abs(alphaOf(css) - alpha) < 0.02 && channels(css).every((c, i) => Math.abs(c - rgb[i] / 255) < 0.02);
const DARK_ORANGE = [255, 156, 85], LIGHT_ORANGE = [154, 52, 18];
const DARK_BRAND = [249, 250, 251], DARK_NEUTRAL = [207, 211, 214], DARK_CARD = [31, 32, 35], DARK_WARN = [251, 191, 36];
const LIGHT_BRAND = [15, 17, 21], LIGHT_NEUTRAL = [97, 102, 107], LIGHT_CARD = [255, 255, 255], LIGHT_WARN = [180, 83, 9];
const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

const D15 = render(15, "dark");
const L15 = render(15, "light");
for (const [name, r, orange, neutral, cardBg, warn] of [["dark", D15, DARK_ORANGE, DARK_NEUTRAL, DARK_CARD, DARK_WARN], ["light", L15, LIGHT_ORANGE, LIGHT_NEUTRAL, LIGHT_CARD, LIGHT_WARN]]) {
	const warmA = name === "dark" ? 0.16 : 0.10;
	need(r.vars.uiA === "15%" && r.vars.inkA === "42%" && r.vars.warningFillA === "15%" && Math.abs(parseFloat(r.vars.warmA) / 100 - warmA) < 0.005 && r.vars.cardA === "72%" && r.uiAttr === "on", name + " 15% vars: " + JSON.stringify(r.vars));
	need(r.vars.warnFg.toLowerCase() === (name === "dark" ? "#ff9c55" : "#9a3412"), name + ": wrong warnFg var " + r.vars.warnFg);
	need(r.allow.control === "approval-allow" && r.allow.surface === null && r.allow.inlineBg === "var(--easy-ctl-fill)", name + ": allow is not the approval control (" + r.allow.control + ")");
	need(colorIs(r.allow.bg, orange, warmA), name + ": allow fill is not orange tint at " + warmA + " (" + r.allow.bg + ")");
	need(r.allow.color === (name === "dark" ? "rgb(255, 156, 85)" : "rgb(154, 52, 18)"), name + ": allow text is not theme orange (" + r.allow.color + ")");
	need(/inset/.test(r.allow.shadow) && /8px/.test(r.allow.shadow), name + ": allow lacks keyline/8px halo (" + r.allow.shadow + ")");
	need(r.allow.radius === "10px", name + ": allow radius changed (" + r.allow.radius + ")");
	need(r.reject.control === "action" && r.reject.surface === null && colorIs(r.reject.bg, neutral, 0.15) && /inset/.test(r.reject.shadow) && !/8px/.test(r.reject.shadow), name + ": reject is not the neutral secondary action (" + JSON.stringify(r.reject) + ")");
	need(r.card.control === "approval-card" && r.card.surface === null && colorIs(r.card.bg, cardBg, 0.72), name + ": card surface is not its own 72% token (" + r.card.bg + ")");
	need(r.card.radius === "18px" && r.card.backdrop === "blur(8px)", name + ": card lost host radius or glass filter (" + r.card.radius + " / " + r.card.backdrop + ")");
	need(r.strip.control === "approval-strip" && colorIs(r.strip.bg, warn, 0.1428), name + ": warning strip is not warn-primary at ink-derived alpha (" + r.strip.bg + ")");
}
const DWithComposer = render(15, "dark", { withComposer: true });
need(DWithComposer.allow.control === "approval-allow" && DWithComposer.reject.control === "action" && DWithComposer.card.control === "approval-card" && DWithComposer.chatPlain.control === null, "approval classification must survive a composer input and leave outside chat buttons untouched (" + JSON.stringify({ allow: DWithComposer.allow.control, chat: DWithComposer.chatPlain.control }) + ")");

const D0 = render(0, "dark");
need(D0.vars.warningFillA === "0%" && D0.vars.warmA === "0%" && D0.vars.cardA === "0%" && alphaOf(D0.allow.bg) === 0 && alphaOf(D0.reject.bg) === 0 && alphaOf(D0.card.bg) === 0 && alphaOf(D0.strip.bg) === 0, "0% must fade confirm button/card/strip to zero (" + JSON.stringify(D0.vars) + ")");
const D20 = render(20, "dark");
need(D20.vars.warningFillA === "17%" && D20.vars.warmA === "21%" && D20.vars.cardA === "96%" && colorIs(D20.allow.bg, DARK_ORANGE, 0.21) && D20.allow.color === "rgb(255, 156, 85)", "dark 20% approval vars/fill/fg mismatch (" + JSON.stringify(D20.vars) + " / " + D20.allow.color + ")");
const L20 = render(20, "light");
need(L20.vars.warningFillA === "17%" && L20.vars.warmA === "13%" && L20.vars.cardA === "96%" && colorIs(L20.allow.bg, LIGHT_ORANGE, 0.13) && L20.allow.color === "rgb(154, 52, 18)", "light 20% approval mismatch (" + JSON.stringify(L20.vars) + " / " + L20.allow.bg + " / " + L20.allow.color + ")");
const D30 = render(30, "dark");
need(D30.vars.warningFillA === "17%" && D30.vars.warmA === "24%" && D30.vars.cardA === "100%" && D30.vars.inkA === "84%" && colorIs(D30.allow.bg, DARK_ORANGE, 0.24) && D30.allow.color === "rgb(255, 156, 85)", "dark 30% warm fill cap mismatch (" + JSON.stringify(D30.vars) + " / " + D30.allow.bg + ")");
const L30 = render(30, "light");
need(L30.vars.warningFillA === "17%" && L30.vars.warmA === "20%" && L30.vars.inkA === "84%" && colorIs(L30.allow.bg, LIGHT_ORANGE, 0.20) && L30.allow.color === "rgb(154, 52, 18)" && colorIs(L30.card.bg, LIGHT_CARD, 1), "light 30% warm fill mismatch (" + JSON.stringify(L30.vars) + " / " + L30.allow.bg + ")");
const D35 = render(35, "dark");
need(D35.vars.warningFillA === "17%" && D35.vars.warmA === "24%" && D35.vars.cardA === "100%" && D35.vars.inkA === "96%", "dark 35% warning/warm caps and ink clamp mismatch (" + JSON.stringify(D35.vars) + ")");
const L35 = render(35, "light");
need(L35.vars.warningFillA === "17%" && L35.vars.warmA === "23%" && L35.vars.cardA === "100%" && colorIs(L35.allow.bg, LIGHT_ORANGE, 0.23), "light 35% warm fill should be 23%, card 100% (" + JSON.stringify(L35.vars) + " / " + L35.allow.bg + ")");
const D100 = render(100, "dark");
need(D100.uiAttr === null, "100% gate should remove data-easy-ui (" + D100.uiAttr + ")");
for (const id of ["allow", "reject", "card", "strip"]) need(D100[id].control === null && D100[id].surface === null && D100[id].inlineBg === "", "100% left a marker/inline paint on " + id);
need(alphaOf(D100.allow.bg) === 1 && colorIs(D100.allow.bg, DARK_BRAND, 1) && D100.allow.color === "rgb(15, 17, 21)", "100% did not restore native opaque allow button (" + D100.allow.bg + " / " + D100.allow.color + ")");
need(alphaOf(D100.card.bg) === 1 && D100.card.radius === "18px" && D100.card.backdrop === "none", "100% did not restore native card surface (" + D100.card.bg + " / " + D100.card.backdrop + ")");

console.log("approval probe results:");
console.log("  dark 15%: vars=" + JSON.stringify(D15.vars) + " | allow bg=" + D15.allow.bg + " fg=" + D15.allow.color);
console.log("             reject bg=" + D15.reject.bg + " | card=" + D15.card.bg + " radius=" + D15.card.radius + " | strip=" + D15.strip.bg);
console.log("  light 15%: allow bg=" + L15.allow.bg + " fg=" + L15.allow.color + " | card=" + L15.card.bg + " | strip=" + L15.strip.bg);
console.log("  caps: dark 20/30 warmA=" + D20.vars.warmA + "/" + D30.vars.warmA + " light 20/30/35 warmA=" + L20.vars.warmA + "/" + L30.vars.warmA + "/" + L35.vars.warmA + " warningFillA=" + D20.vars.warningFillA);
if (fails.length > 0) { console.error("FAIL\n  - " + fails.join("\n  - ")); process.exit(1); }
console.log("APPROVAL PROBE OK: 15% -> warning-orange text + warm fill (dark 16% / light 10%) + 8px halo; fills cap at 24% and warm text stays orange; reject neutral; card 72% + host radius, strip warn; composer absent/present; 0/20/30/35/100 gates; 100% native restored.");
