// Conversation warning-orange probe (scheme B, question/plan-review scope).
//
//   node scripts/probe-warning-orange.mjs
//
// Real hub bundle + authentic DSH dark/light aliases + host request roots.
// Verifies warning-primary for QuestionComposer (submit/next share the host
// primary Button) and PlanReviewPanel ("同意执行"), keeps other dialog
// primaries on action-accent / untouched, survives a present composer input,
// caps fills while preserving orange text across the slider, and restores
// native controls at 100%.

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
.wtg9ga_frame{position:absolute;inset:0;display:flex;align-items:flex-start;justify-content:center;padding:24px;box-sizing:border-box}
.wtg9ga_centerCol{width:100%;display:flex;justify-content:center}
.row{display:flex;gap:16px;width:100%;max-width:1180px;align-items:flex-start}
.col{flex:1;min-width:0;max-width:380px}
.tag{font-size:12px;letter-spacing:.07em;opacity:.6;margin:0 0 8px 4px}
.card{box-sizing:border-box;width:100%;overflow:hidden;border-radius:18px!important;border:1px solid var(--dsw-alias-border-l2);box-shadow:var(--dsw-shadow-lv2)}
.head{display:flex;align-items:center;justify-content:space-between;padding:16px 18px 0}
.badge{font-size:11px;font-weight:600;letter-spacing:.08em;color:var(--dsw-alias-label-tertiary)}
.count{font-size:11px;color:var(--dsw-alias-label-tertiary)}
.body{padding:8px 18px 10px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box}
.title{font-size:15px;font-weight:600;line-height:24px}
.desc{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
.strip{display:flex;align-items:center;gap:8px;padding:10px 16px;font-size:13px;line-height:18px;font-weight:500}
.opt{display:flex;align-items:center;gap:9px;border:1px solid var(--dsw-alias-border-l2);border-radius:11px!important;padding:9px 11px;font-size:13px}
.opt i{width:15px;height:15px;border-radius:50%;border:1.5px solid var(--dsw-alias-label-tertiary);flex:none;box-sizing:border-box}
.opt.sel i{border-color:var(--dsw-alias-label-primary);background:radial-gradient(circle,var(--dsw-alias-label-primary) 0 3.5px,transparent 4px)}
.foot{display:flex;align-items:center;justify-content:space-between;padding:11px 16px;border-top:1px solid var(--dsw-alias-border-l2)}
.foot.end{justify-content:flex-end}
.actions{display:flex;align-items:center;gap:8px;margin-left:auto}
.O0EOaW_button{box-sizing:border-box;border-radius:var(--dsw-radius-md);cursor:default;color:var(--dsw-alias-label-primary);background:0 0;border:none;justify-content:center;align-items:center;padding:0 14px;font:inherit;font-weight:500;font-size:13px;line-height:22px;display:inline-flex;height:34px}
.O0EOaW_primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.O0EOaW_outline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-button-outline-color,var(--dsw-alias-border-l3));background:0 0;border:.5px solid transparent}
`;
const BODY = `
<div class="stage"><div class="wtg9ga_frame">
 <div class="wtg9ga_sidebarCol" style="display:none"></div>
 <div class="wtg9ga_centerCol chat">
  <div class="row">
   <div class="col"><div class="tag">选择窗口 · 提交</div>
    <div class="card" data-question-key="probe-q">
     <div class="head"><span class="badge">助手提问</span><span class="count">1 / 1</span></div>
     <div class="body"><div class="title">你希望怎么处理这个方案？</div><p class="desc">请选择一个选项后提交。</p>
      <div class="opt sel"><i></i>方案 A · 保留当前结构</div><div class="opt"><i></i>方案 B · 采用暖色提示</div></div>
     <div class="foot"><span style="font-size:12px;opacity:.55">‹ 1 / 1 ›</span><div class="actions"><button id="q-skip" type="button" class="O0EOaW_button O0EOaW_outline">跳过</button><button id="q-next" type="button" class="O0EOaW_button O0EOaW_primary" style="display:none">下一题</button><button id="q-submit" type="button" class="O0EOaW_button O0EOaW_primary">提交</button></div></div>
    </div>
   </div>
   <div class="col"><div class="tag">计划待审 · 同意执行</div>
    <div class="card" data-plan-review-key="probe-plan">
     <div class="strip" style="background-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);color:var(--dsw-alias-state-warn-primary)">● 计划待审</div>
     <div class="body"><div class="title">更新审批面板的确认样式</div><p class="desc">修改客户端样式与探针，并重新生成深/浅主题截图。</p><p class="desc" style="color:var(--dsw-alias-label-tertiary)">涉及 2 个文件 · 预计 1 次检查</p></div>
     <div class="foot end"><div class="actions"><button id="plan-revise" type="button" class="O0EOaW_button O0EOaW_outline">要求修改</button><button id="plan-approve" type="button" class="O0EOaW_button O0EOaW_primary">同意执行</button></div></div>
    </div>
   </div>
   <div class="col"><div class="tag">其他弹窗 · 不改</div>
    <div class="card" data-other-dialog="probe-other">
     <div class="head"><span class="badge">其他确认弹窗</span></div>
     <div class="body"><div class="title">普通表单确认</div><p class="desc">不属于选择窗口、计划待审或审批权限的主按钮。</p></div>
     <div class="foot end"><div class="actions"><button id="other-cancel" type="button" class="O0EOaW_button O0EOaW_outline">取消</button><button id="other-confirm" type="button" class="O0EOaW_button O0EOaW_primary">确认</button></div></div>
    </div>
   </div>
  </div>
 </div>
</div></div>`;

const driver = (uiAlpha, theme) => `
(function(){try{
 const requireStub=function(){throw new Error("no sync require");}; requireStub.async=function(){return Promise.reject(new Error("no async require"));};
 console.error=function(){};
 const mod=window.__SPEC.factory(requireStub); const ctx={theme:null,effect:function(fn){fn();},slots:{inject:function(){},register:function(){}},dispose:function(){}};
 localStorage.setItem("easy-cfg",JSON.stringify({uiAlpha:${uiAlpha}}));
 ${theme === "dark" ? 'document.body.setAttribute("data-ds-dark-theme","");' : ""}
 mod.apply(ctx);
 setTimeout(function(){try{
  if(document.getAnimations)document.getAnimations().forEach(function(a){try{a.finish();}catch(e){}});
  const read=function(id){const el=document.getElementById(id),cs=getComputedStyle(el);return{control:el.getAttribute("data-easy-control"),surface:el.getAttribute("data-easy-surface"),color:cs.color,bg:cs.backgroundColor,shadow:cs.boxShadow,inlineBg:el.style.getPropertyValue("background-color")};};
  const bs=document.body.style;
  document.title="RESULT:"+JSON.stringify({uiAttr:document.body.getAttribute("data-easy-ui"),vars:{uiA:bs.getPropertyValue("--easy-ui-a"),inkA:bs.getPropertyValue("--easy-ctl-ink-a"),warnFg:bs.getPropertyValue("--easy-ctl-warn-fg"),warningFillA:bs.getPropertyValue("--easy-ctl-warning-fill-a"),warmA:bs.getPropertyValue("--easy-ctl-approval-warm-a")},qSubmit:read("q-submit"),qNext:read("q-next"),qSkip:read("q-skip"),planApprove:read("plan-approve"),planRevise:read("plan-revise"),otherConfirm:read("other-confirm"),otherCancel:read("other-cancel")});
 }catch(e){document.title="ERR:"+String(e&&e.stack||e);}},1000);
}catch(e){document.title="ERR:"+String(e&&e.stack||e);}})();`;

function render(uiAlpha, theme = "dark", opts = {}) {
	const body = opts.withComposer
		? BODY.replace('<div class="wtg9ga_centerCol chat">', '<div class="wtg9ga_centerCol chat"><input data-composer-input type="text" hidden>')
		: BODY;
	const page = ["<!doctype html><html><head><meta charset=\"utf-8\"><title>pending</title><style>",
		DARK_CSS + (theme === "light" ? LIGHT_CSS : "") + SHARED_CSS + "</style></head><body>",
		"<script>window.__ModuleLoader__={load:function(spec){window.__SPEC=spec;}};</script>",
		"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "</script>", body,
		"<script>" + driver(uiAlpha, theme) + "</script>", "</body></html>"].join("\n");
	const dir = mkdtempSync(join(tmpdir(), "easy-warning-orange-"));
	const file = join(dir, "w.html"); writeFileSync(file, page, "utf8");
	let dom = "";
	try { dom = execFileSync(browsers[0], ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--user-data-dir=" + join(dir, "profile"), "--window-size=1260,430", "--force-device-scale-factor=1", "--virtual-time-budget=3500", "--dump-dom", "file:///" + file.replace(/\\/g, "/")], { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 }); }
	finally { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
	const m = /RESULT:(\{[^<]*\})/.exec(dom);
	if (!m) throw new Error("warning-orange probe produced no result; title=" + ((/<title>([\s\S]*?)<\/title>/.exec(dom) || [])[1] || "").slice(0, 300));
	return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}

const alphaOf = (css) => { if (!css || css === "transparent") return 0; const open = css.indexOf("("), close = css.lastIndexOf(")"); if (open < 0) return 1; const body = css.slice(open + 1, close); if (css.startsWith("color(")) { const slash = body.lastIndexOf("/"); return slash < 0 ? 1 : Number(body.slice(slash + 1).trim()); } const parts = body.split(","); return parts.length >= 4 ? Number(parts[3].trim()) : 1; };
const channels = (css) => { if (css.startsWith("color(")) { const open = css.indexOf("("), slash = css.lastIndexOf("/"); let body = css.slice(open + 1, slash).trim(); if (body.startsWith("srgb ")) body = body.slice(5).trim(); return body.split(/\s+/).map(Number); } return css.slice(css.indexOf("(") + 1, css.lastIndexOf(")")).split(",").slice(0, 3).map((x) => Number(x) / 255); };
const colorIs = (css, rgb, alpha) => Math.abs(alphaOf(css) - alpha) < 0.02 && channels(css).every((c, i) => Math.abs(c - rgb[i] / 255) < 0.02);
const DARK_BRAND = [249, 250, 251], DARK_NEUTRAL = [207, 211, 214], LIGHT_BRAND = [15, 17, 21], LIGHT_NEUTRAL = [97, 102, 107];
const DARK_ORANGE = [255, 156, 85], LIGHT_ORANGE = [154, 52, 18];
const fails = []; const need = (ok, msg) => { if (!ok) fails.push(msg); };
const isRGB = (css, rgb) => channels(css).every((c, i) => Math.abs(c - rgb[i] / 255) < 0.02) && alphaOf(css) === 1;

const D15 = render(15, "dark");
const L15 = render(15, "light");
for (const [name, r, orange, brand, neutral] of [["dark", D15, DARK_ORANGE, DARK_BRAND, DARK_NEUTRAL], ["light", L15, LIGHT_ORANGE, LIGHT_BRAND, LIGHT_NEUTRAL]]) {
	need(r.vars.uiA === "15%" && r.vars.inkA === "42%" && r.vars.warningFillA === "15%" && r.uiAttr === "on", name + " vars: " + JSON.stringify(r.vars));
	need(r.vars.warnFg.toLowerCase() === (name === "dark" ? "#ff9c55" : "#9a3412"), name + " warnFg: " + r.vars.warnFg);
	for (const id of ["qSubmit", "qNext", "planApprove"]) {
		const b = r[id];
		need(b.control === "warning-primary" && b.surface === null && isRGB(b.color, orange) && colorIs(b.bg, brand, 0.15) && /inset/.test(b.shadow) && /5px/.test(b.shadow) && !/8px/.test(b.shadow), name + " " + id + " is not the warning-primary style: " + JSON.stringify(b));
	}
	need(r.qSkip.control === "action" && colorIs(r.qSkip.bg, neutral, 0.15) && isRGB(r.qSkip.color, name === "dark" ? [249, 250, 251] : [15, 17, 21]), name + " qSkip should stay neutral");
	need(r.planRevise.control === "action" && colorIs(r.planRevise.bg, neutral, 0.15) && isRGB(r.planRevise.color, name === "dark" ? [249, 250, 251] : [15, 17, 21]), name + " planRevise should stay neutral");
	need(r.otherConfirm.control === "action-accent" && colorIs(r.otherConfirm.bg, brand, 0.15) && isRGB(r.otherConfirm.color, name === "dark" ? [249, 250, 251] : [15, 17, 21]), name + " other dialog primary must remain action-accent/not orange: " + JSON.stringify(r.otherConfirm));
}
const DWithComposer = render(15, "dark", { withComposer: true });
need(DWithComposer.qSubmit.control === "warning-primary" && DWithComposer.qNext.control === "warning-primary" && DWithComposer.planApprove.control === "warning-primary" && DWithComposer.planRevise.control === "action", "question/plan warning-primary must survive a present composer input");
need(DWithComposer.otherConfirm.control === null && DWithComposer.otherConfirm.inlineBg === "" && alphaOf(DWithComposer.otherConfirm.bg) === 1 && isRGB(DWithComposer.otherConfirm.bg, DARK_BRAND), "outside other dialog primary must stay untouched when composer input is present: " + JSON.stringify(DWithComposer.otherConfirm));

const D0 = render(0, "dark");
need(D0.vars.warningFillA === "0%" && alphaOf(D0.qSubmit.bg) === 0 && alphaOf(D0.planApprove.bg) === 0 && isRGB(D0.qSubmit.color, DARK_ORANGE), "0% should fade fill to zero while keeping orange text (" + D0.vars.warningFillA + " / " + D0.qSubmit.bg + ")");
const D20 = render(20, "dark");
need(D20.vars.warningFillA === "17%" && D20.vars.uiA === "20%" && colorIs(D20.qSubmit.bg, DARK_BRAND, 0.17) && colorIs(D20.planApprove.bg, DARK_BRAND, 0.17), "20% should reach the 17% fill cap (" + JSON.stringify(D20.vars) + ")");
const D30 = render(30, "dark");
need(D30.vars.warningFillA === "17%" && D30.vars.inkA === "84%" && colorIs(D30.qSubmit.bg, DARK_BRAND, 0.17) && isRGB(D30.qSubmit.color, DARK_ORANGE), "dark 30% must hold fill cap and keep orange text: " + JSON.stringify(D30) .slice(0, 260));
const L30 = render(30, "light");
need(L30.vars.warningFillA === "17%" && L30.vars.inkA === "84%" && colorIs(L30.qSubmit.bg, LIGHT_BRAND, 0.17) && isRGB(L30.qSubmit.color, LIGHT_ORANGE), "light 30% must hold fill cap and keep orange text");
const D60 = render(60, "dark");
need(D60.vars.warningFillA === "17%" && D60.vars.inkA === "96%" && colorIs(D60.qSubmit.bg, DARK_BRAND, 0.17) && isRGB(D60.qSubmit.color, DARK_ORANGE), "dark 60% must hold fill cap, ink96 and orange text");
const L60 = render(60, "light");
need(L60.vars.warningFillA === "17%" && L60.vars.inkA === "96%" && colorIs(L60.qSubmit.bg, LIGHT_BRAND, 0.17) && isRGB(L60.qSubmit.color, LIGHT_ORANGE), "light 60% must hold fill cap, ink96 and orange text");
const D100 = render(100, "dark");
need(D100.uiAttr === null, "100% should remove data-easy-ui");
for (const id of ["qSubmit", "qNext", "planApprove", "planRevise", "otherConfirm"]) need(D100[id].control === null && D100[id].surface === null && D100[id].inlineBg === "", "100% left marker/inline paint on " + id);
need(alphaOf(D100.qSubmit.bg) === 1 && colorIs(D100.qSubmit.bg, DARK_BRAND, 1) && isRGB(D100.qSubmit.color, [15, 17, 21]), "100% should restore native opaque primary (" + D100.qSubmit.bg + " / " + D100.qSubmit.color + ")");

console.log("warning-orange probe results:");
console.log("  dark 15%: " + JSON.stringify(D15.vars) + " qSubmit(" + D15.qSubmit.color + " on " + D15.qSubmit.bg + "), plan(" + D15.planApprove.color + "), other(" + D15.otherConfirm.color + " / " + D15.otherConfirm.control + ")");
console.log("  light 15%: qSubmit(" + L15.qSubmit.color + " on " + L15.qSubmit.bg + "), plan(" + L15.planApprove.color + "), other(" + L15.otherConfirm.color + " / " + L15.otherConfirm.control + ")");
console.log("  caps: dark20/30/60 warningFillA=" + D20.vars.warningFillA + "/" + D30.vars.warningFillA + "/" + D60.vars.warningFillA + " ink=" + D60.vars.inkA);
if (fails.length > 0) { console.error("FAIL\n  - " + fails.join("\n  - ")); process.exit(1); }
console.log("WARNING-ORANGE PROBE OK: question submit/next + plan approve use theme signal-orange #ff9c55/#9a3412 at 15% + 5px halo; fills cap at 17% while ink tracks to 96%; other dialog primary stays action-accent and untouched when composer input exists; 0/15/20/30/60/100 gates; 100% native restored.");
