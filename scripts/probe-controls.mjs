// P0 control layer runtime probe (switches).
//
//   node scripts/probe-controls.mjs [--shot out.png]
//
// Drives the real hub bundle in headless Chromium against a fixture that copies
// the host's shared Switch rules, WorkBuddy's `.sw-track` and Wallpaper Engine's
// `.we-picker__switch-track`. It reads computed values at 15% (default), 0%, 30%
// and 100%, plus a live aria-checked / :checked toggle without rescanning.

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

const shotAt = process.argv.indexOf("--shot");
const shotLightAt = process.argv.indexOf("--shot-light");

const FIXTURE_CSS = `
html { background-color: #172335; }
body {
  margin: 0; min-height: 100vh; font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif; color: var(--dsw-alias-label-primary);
  --dsw-alias-bg-base: #151517; --dsw-alias-label-primary: #f9fafb; --dsw-alias-label-secondary: #cfd3d6;
  --dsw-alias-label-primary-foreground: #0f1115; --dsw-alias-switch-thumb: #adb2b8; --dsw-alias-brand-primary: #f9fafb;
  --dsw-alias-border-l2: #ffffff1f; --dsw-alias-border-l3: #ffffff29; --dsw-alias-bg-layer-3: #353638; --dsw-alias-bg-layer-2: #2c2c2e;
  --dsw-alias-border-l4: rgba(255,255,255,.20); --dsw-alias-state-error-primary: #f25a5a; --dsw-alias-button-primary-fill: #f9fafb;
  --dsw-alias-button-tool-bar-fill: #2c2c2e; --dsw-radius-md: 10px; --dsh-hairline-width: .5px;
  background-color: #172335;
  background-image: radial-gradient(circle at 15% 20%, #314967 0, rgba(49,73,103,0) 40%), radial-gradient(circle at 85% 75%, #5a3a5d 0, rgba(90,58,93,0) 45%), linear-gradient(135deg, #182231, #232840 55%, #122632);
  background-attachment: fixed;
}
.wtg9ga_frame { position: absolute; inset: 0; display: flex; }
.wtg9ga_frame > .wtg9ga_sidebarCol { width: 202px !important; flex: 0 0 202px !important; zoom: 1 !important; padding: 24px 16px; box-sizing: border-box; border-right: 1px solid rgba(255,255,255,0.10); }
.side h2 { margin: 0 0 18px; font-size: 15px; letter-spacing: .08em; opacity: .72; font-weight: 600; }
.side div { padding: 9px 12px; margin-bottom: 4px; border-radius: 10px; font-size: 13px; opacity: .72; }
.side div.on { background: rgba(86,134,254,0.16); color: #d8e5ff; opacity: 1; }
.main { flex: 1; padding: 32px 44px; min-width: 0; }
.kicker { font-size: 11px; letter-spacing: .16em; opacity: .6; text-transform: uppercase; }
h1 { margin: 6px 0 4px; font-size: 24px; font-weight: 600; }
.lead { margin: 0 0 22px; font-size: 13px; opacity: .72; }
.group { border-top: 1px solid rgba(255,255,255,0.10); padding-top: 12px; margin-top: 16px; }
.group h3 { margin: 0 0 4px; font-size: 13px; font-weight: 600; letter-spacing: .04em; opacity: .9; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 11px 2px; border-bottom: 1px solid rgba(255,255,255,0.07); }
.row .name { font-size: 14px; } .row .sub { font-size: 11px; opacity: .6; margin-top: 3px; }
.state { display: inline-flex; align-items: center; gap: 10px; } .tag { font-size: 11px; opacity: .6; width: 36px; text-align: right; }
.PoE2lq_switch { box-sizing:border-box; background:var(--dsw-alias-border-l3); cursor:pointer; border:0; border-radius:999px; flex:none; width:36px; height:20px; padding:2px; position:relative }
.PoE2lq_switch[aria-checked=true] { background:var(--dsw-alias-brand-primary) }
.PoE2lq_switch:disabled { cursor:default; opacity:.5 }
.PoE2lq_thumb { background:var(--dsw-alias-label-primary-foreground); border-radius:50%; width:16px; height:16px; transition:transform .12s; display:block }
.PoE2lq_switch[aria-checked=false] .PoE2lq_thumb { background:var(--dsw-alias-switch-thumb) }
.PoE2lq_switch[aria-checked=true] .PoE2lq_thumb { transform:translate(16px) }
.dsm-workbuddy-pool .sw { position:relative; display:inline-block; width:38px; height:22px; flex:none; cursor:pointer }
.dsm-workbuddy-pool .sw input { position:absolute; opacity:0; width:0; height:0 }
.dsm-workbuddy-pool .sw-track { position:absolute; inset:0; border-radius:999px; background:var(--dsw-alias-border-l2,#3a3d45); transition:background .18s }
.dsm-workbuddy-pool .sw-track::after { content:""; position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff; transition:transform .18s; box-shadow:0 1px 3px rgba(0,0,0,.3) }
.dsm-workbuddy-pool .sw input:checked + .sw-track { background:var(--dsw-alias-brand-primary,#5686fe) }
.dsm-workbuddy-pool .sw input:checked + .sw-track::after { transform:translateX(16px) }
.dsm-workbuddy-pool .sw input:disabled + .sw-track { opacity:.4 }
.we-picker__switch { position:relative; display:inline-flex; cursor:pointer }
.we-picker__switch input { position:absolute; opacity:0; width:0; height:0 }
.we-picker__switch-track { position:relative; width:36px; height:20px; border-radius:999px; background:var(--dsw-alias-border-l3,#50545d); border:1px solid rgba(255,255,255,.14); box-sizing:border-box; transition:background 180ms ease }
.we-picker__switch input:checked + .we-picker__switch-track { background:var(--we-accent,#4f8cff) }
.we-picker__switch-thumb { position:absolute; left:2px; top:2px; width:14px; height:14px; border-radius:50%; background:#fff; transition:transform 180ms ease }
.we-picker__switch input:checked + .we-picker__switch-track .we-picker__switch-thumb { transform:translateX(16px) }
.demo-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
.O0EOaW_button { box-sizing:border-box; border-radius:var(--dsw-radius-md); cursor:pointer; color:var(--dsw-alias-label-primary); background:0 0; border:none; justify-content:center; align-items:center; gap:4px; padding:0 14px; font:inherit; font-size:13px; line-height:22px; display:inline-flex; height:34px }
.O0EOaW_primary { background:var(--dsw-alias-button-primary-fill); color:var(--dsw-alias-label-primary-foreground) }
.O0EOaW_outline { box-shadow:inset 0 0 0 var(--dsh-hairline-width) var(--dsw-alias-border-l4); background:0 0; border:.5px solid transparent }
.O0EOaW_toolbar { background:var(--dsw-alias-button-tool-bar-fill) }
.O0EOaW_ghost { background:transparent }
.a1E3zG_pill { height:24px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2); border:none; border-radius:999px; align-items:center; gap:4px; padding:0 11px; display:inline-flex; font:inherit; font-size:12px; cursor:pointer }
.a1E3zG_active { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-3); box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l4) }
.dsm-btn { appearance:none; font:inherit; cursor:pointer; border:1px solid transparent; border-radius:8px; padding:5px 14px; font-size:13px; line-height:1.5 }
.dsm-btn-primary { background:var(--dsw-alias-label-primary); color:var(--dsw-alias-bg-layer-3) }
.dsm-btn-outline { background:transparent; border-color:var(--dsw-alias-border-l2,#777); color:var(--dsw-alias-label-secondary,#999) }
.dsm-btn-danger { background:var(--dsw-alias-state-error-primary,#e5484d); color:#fff }
.dsm-workbuddy-pool-sortseg-btn { appearance:none; border:0; background:transparent; cursor:pointer; padding:3px 10px; font:inherit; font-size:12px; line-height:16px; color:var(--dsw-alias-label-secondary,#b8bcc4) }
.field-demo { height:36px; width:250px; padding:0 12px; border-radius:8px; border:1px solid var(--dsw-alias-border-l3,#50545d); background:var(--dsw-alias-bg-layer-2,#202329); color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; box-sizing:border-box }
`;

// Authentic DSH light theme aliases (static neutral-bluish palette). Appended after
// the dark fixture rules; later custom-property declarations win at equal specificity.
const LIGHT_THEME_CSS = `
html { background-color: #e7edf6; }
body {
  --dsw-alias-bg-base: #ffffff; --dsw-alias-label-primary: #0f1115; --dsw-alias-label-secondary: #61666b;
  --dsw-alias-label-primary-foreground: #ffffff; --dsw-alias-switch-thumb: #ffffff; --dsw-alias-brand-primary: #0f1115;
  --dsw-alias-border-l2: #0000001a; --dsw-alias-border-l3: #0000001f; --dsw-alias-bg-layer-3: #ffffff; --dsw-alias-bg-layer-2: #ffffff;
  --dsw-alias-border-l4: rgba(15,17,21,.20); --dsw-alias-state-error-primary: #ec1313; --dsw-alias-button-primary-fill: #0f1115;
  --dsw-alias-button-tool-bar-fill: #ebeef2;
  background-color: #eef3fa;
  background-image: radial-gradient(circle at 15% 20%, #d7e4f5 0, rgba(215,228,245,0) 42%), radial-gradient(circle at 85% 75%, #eadcf0 0, rgba(234,220,240,0) 45%), linear-gradient(135deg, #eef3fa, #e4ebf4 55%, #e9eff8);
  color: #0f1115;
}
.wtg9ga_frame > .wtg9ga_sidebarCol { border-right-color: rgba(15,17,21,.10); }
.side div.on { background: rgba(15,17,21,.08); color: #0f1115; }
.group { border-top-color: rgba(15,17,21,.12); }
.row { border-bottom-color: rgba(15,17,21,.08); }
`;

const BODY = `
<div id="easy-plate-layer"></div>
<div class="wtg9ga_frame">
  <div class="wtg9ga_sidebarCol side">
    <h2>工作台</h2>
    <div>对话</div><div class="on">插件 · 已安装</div><div>插件市场</div><div>WorkBuddy · 账号池</div><div>壁纸引擎</div>
  </div>
  <div class="wtg9ga_centerCol main">
    <div class="kicker">DSH · 插件页面 · 界面不透明度 15%</div>
    <h1>已安装插件</h1>
    <p class="lead">隔离夹具：真实 easy-style bundle + 宿主/插件原始控件样式。P0 开关 + P1-1 操作按钮 / 状态控件 / 输入框（界面不透明度 15%）。</p>
    <div class="group"><h3>宿主共享 Switch（button[role="switch"]）</h3>
      <div class="row"><div><div class="name">插件「费用明细」</div><div class="sub">关态 · border-l3 → 高对比中性填充 + 墨色轮廓</div></div><div class="state"><span class="tag">关</span><button id="host-off" type="button" role="switch" aria-checked="false" class="PoE2lq_switch"><span class="PoE2lq_thumb"></span></button></div></div>
      <div class="row"><div><div class="name">插件「费用明细」</div><div class="sub">开态 · brand-primary → 品牌色半透 + 发光轮廓</div></div><div class="state"><span class="tag">开</span><button id="host-on" type="button" role="switch" aria-checked="true" class="PoE2lq_switch"><span class="PoE2lq_thumb"></span></button></div></div>
      <div class="row"><div><div class="name">插件「费用明细」</div><div class="sub">禁用态 · 保留宿主 opacity .5</div></div><div class="state"><span class="tag">禁用</span><button id="host-dis" type="button" role="switch" aria-checked="true" disabled class="PoE2lq_switch"><span class="PoE2lq_thumb"></span></button></div></div>
    </div>
    <div class="group"><h3>WorkBuddy · 账号池（label.sw &gt; input + span.sw-track）</h3>
      <div class="row"><div><div class="name">自动签到</div><div class="sub">轨道在 .sw-track，滑块是 ::after 伪元素</div></div><div class="state dsm-workbuddy-pool"><span class="tag">关</span><label class="sw"><input id="wb-off" type="checkbox"><span class="sw-track"></span></label></div></div>
      <div class="row"><div><div class="name">自动签到</div><div class="sub">选中态同源品牌色 + 滑块同步半透</div></div><div class="state dsm-workbuddy-pool"><span class="tag">开</span><label class="sw"><input id="wb-on" type="checkbox" checked><span class="sw-track"></span></label></div></div>
      <div class="row"><div><div class="name">自动签到</div><div class="sub">禁用态 · 原 opacity .4 保留</div></div><div class="state dsm-workbuddy-pool"><span class="tag">禁用</span><label class="sw"><input id="wb-dis" type="checkbox" disabled><span class="sw-track"></span></label></div></div>
    </div>
    <div class="group"><h3>壁纸引擎 · 开关（input + span.we-picker__switch-track &gt; thumb）</h3>
      <div class="row"><div><div class="name">视差跟随鼠标</div><div class="sub">关态 · 轨道 + 子节点 thumb</div></div><div class="state"><span class="tag">关</span><label class="we-picker__switch"><input id="we-off" type="checkbox"><span class="we-picker__switch-track"><span class="we-picker__switch-thumb"></span></span></label></div></div>
      <div class="row"><div><div class="name">视差跟随鼠标</div><div class="sub">开态 · accent 轨 + 半透 thumb</div></div><div class="state"><span class="tag">开</span><label class="we-picker__switch"><input id="we-on" type="checkbox" checked><span class="we-picker__switch-track"><span class="we-picker__switch-thumb"></span></span></label></div></div>
    </div>
    <div class="group"><h3>操作按钮 · 宿主共享 Button / WorkBuddy（P1-1）</h3>
      <div class="row"><div><div class="name">安装 / 更新</div><div class="sub">主按钮 · 宿主 _primary、WorkBuddy dsm-btn-primary → 品牌色 15% + 描边/柔光</div></div><div class="state demo-actions"><button id="act-primary" type="button" class="O0EOaW_button O0EOaW_primary">安装</button><button id="act-wb-primary" type="button" class="dsm-btn dsm-btn-primary">保存</button></div></div>
      <div class="row"><div><div class="name">次级/线框按钮</div><div class="sub">中性 · 宿主 _outline、WorkBuddy dsm-btn-outline → 中性 15% + 墨色 hairline</div></div><div class="state demo-actions"><button id="act-outline" type="button" class="O0EOaW_button O0EOaW_outline">查看详情</button><button id="act-wb-outline" type="button" class="dsm-btn dsm-btn-outline">取消</button></div></div>
      <div class="row"><div><div class="name">危险操作</div><div class="sub">危险 · danger → 宿主错误色 15% + 同色描边</div></div><div class="state demo-actions"><button id="act-danger" type="button" class="dsm-btn dsm-btn-danger">卸载插件</button></div></div>
      <div class="row"><div><div class="name">幽灵/纯文字按钮</div><div class="sub">保持原样无底色 · 宿主 _ghost、.dsm-btn 无变体</div></div><div class="state demo-actions"><button id="act-ghost" type="button" class="O0EOaW_button O0EOaW_ghost">收起</button><button id="act-wb-plain" type="button" class="dsm-btn">更多</button></div></div>
    </div>
    <div class="group"><h3>筛选胶囊 / 状态切换 / 输入框（P1-1）</h3>
      <div class="row"><div><div class="name">筛选胶囊</div><div class="sub">_pill：未选中中性 15%，_active 激活 → 品牌色 15% + 品牌描边/柔光</div></div><div class="state demo-actions"><button id="act-pill-off" type="button" class="a1E3zG_pill a1E3zG_interactive">全部</button><button id="act-pill-on" type="button" class="a1E3zG_pill a1E3zG_interactive a1E3zG_active">已安装</button></div></div>
      <div class="row"><div><div class="name">分段切换</div><div class="sub">aria-pressed：未选中透明，选中 → 品牌色 15% + 描边；点击另一项即时切换</div></div><div class="state demo-actions"><button id="act-press-off" type="button" aria-pressed="false" class="dsm-workbuddy-pool-sortseg-btn">自动</button><button id="act-press-on" type="button" aria-pressed="true" class="dsm-workbuddy-pool-sortseg-btn">手动</button></div></div>
      <div class="row"><div><div class="name">输入框</div><div class="sub">input[type=text]：中性 15% + 墨色 hairline，保持文字/边框/焦点</div></div><div class="state demo-actions"><input id="act-input" type="text" class="field-demo" value="registry.npmjs.org"></div></div>
    </div>
  </div>
</div>`;

const driver = (uiAlpha, shot, darkTheme) => `
(function(){
 try {
  const errs = [];
  const requireStub = function(){ throw new Error("no sync require"); };
  requireStub.async = function(){ return Promise.reject(new Error("no async require")); };
  console.error = function(){ errs.push(Array.prototype.map.call(arguments, String).join(" ")); };
  const mod = window.__SPEC.factory(requireStub);
  const ctx = { theme: null, effect: function(fn){ fn(); }, slots: { inject: function(){}, register: function(){} }, dispose: function(){} };
  localStorage.setItem("easy-cfg", JSON.stringify({ uiAlpha: ${uiAlpha} }));
  if (${darkTheme ? "true" : "false"}) document.body.setAttribute("data-ds-dark-theme", "");
  document.body.setAttribute("data-easy-plate-active", "on");
  mod.apply(ctx);
  const ids = ["host-off","host-on","host-dis","wb-off","wb-on","wb-dis","we-off","we-on"];
  const targetOf = (id) => { const el = document.getElementById(id); return id.startsWith("wb-") ? el.parentElement.querySelector(".sw-track") : id.startsWith("we-") ? el.parentElement.querySelector(".we-picker__switch-track") : el; };
  const read = function(id){
    const el = document.getElementById(id); const target = targetOf(id);
    const thumb = id.startsWith("we-") ? target.querySelector(".we-picker__switch-thumb") : id.startsWith("wb-") ? target : el.querySelector(".PoE2lq_thumb");
    const cs = getComputedStyle(target); const ts = getComputedStyle(thumb, id.startsWith("wb-") ? "::after" : undefined);
    return { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, opacity: cs.opacity,
      control: target.getAttribute("data-easy-control"), surface: target.getAttribute("data-easy-surface"),
      thumbBg: ts.backgroundColor, thumbTransform: ts.transform, inlineBg: target.style.getPropertyValue("background-color") };
  };
  const actionIds = ["act-primary","act-wb-primary","act-outline","act-wb-outline","act-danger","act-ghost","act-wb-plain","act-pill-off","act-pill-on","act-press-off","act-press-on","act-input"];
  const readAction = function(id){
    const el = document.getElementById(id); const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, color: cs.color, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius, opacity: cs.opacity,
      control: el.getAttribute("data-easy-control"), surface: el.getAttribute("data-easy-surface"), inlineBg: el.style.getPropertyValue("background-color") };
  };
  setTimeout(function(){
   try {
    if (document.getAnimations) document.getAnimations().forEach(function(a){ try { a.finish(); } catch (e) {} });
    const first = Object.fromEntries(ids.map(function(id){ return [id, read(id)]; }));
    const firstActions = Object.fromEntries(actionIds.map(function(id){ return [id, readAction(id)]; }));
    const finish = function(live, liveActions){
      const vars = { uiA: document.body.style.getPropertyValue("--easy-ui-a"), inkA: document.body.style.getPropertyValue("--easy-ctl-ink-a"), uiAttr: document.body.getAttribute("data-easy-ui") };
      document.title = "RESULT:" + JSON.stringify({ vars, rows: first, actions: firstActions, live: live, liveActions: liveActions, errors: errs.slice(0, 3) });
    };
    if (${shot ? "true" : "false"}) { finish(null, null); return; }
    document.getElementById("host-off").setAttribute("aria-checked", "true");
    document.getElementById("wb-off").checked = true;
    document.getElementById("we-off").checked = true;
    document.getElementById("act-press-off").setAttribute("aria-pressed", "true");
    document.getElementById("act-press-on").setAttribute("aria-pressed", "false");
    document.getElementById("act-pill-off").classList.add("a1E3zG_active");
    document.getElementById("act-pill-on").classList.remove("a1E3zG_active");
    // WorkBuddy and Wallpaper Engine transition background over 180ms; wait past it.
    setTimeout(function(){
      try {
        if (document.getAnimations) document.getAnimations().forEach(function(a){ try { a.finish(); } catch (e) {} });
        finish({ "host-off": read("host-off"), "wb-off": read("wb-off"), "we-off": read("we-off") },
          { "act-press-off": readAction("act-press-off"), "act-press-on": readAction("act-press-on"), "act-pill-off": readAction("act-pill-off"), "act-pill-on": readAction("act-pill-on") }); }
      catch (error) { document.title = "ERR:" + String(error && error.stack || error); }
    }, 350);
   } catch (error) { document.title = "ERR:" + String(error && error.stack || error); }
  }, 1000);
 } catch (error) { document.title = "ERR:" + String(error && error.stack || error); }
})();`;

function render(uiAlpha, shotPath, withComposer = false, theme = "dark") {
	const bodyHtml = withComposer
		? BODY.replace('<div class="wtg9ga_centerCol main">', '<div class="wtg9ga_centerCol main"><input data-composer-input type="text" hidden>')
		: BODY;
	const page = [
		"<!doctype html><html><head><meta charset=\"utf-8\"><title>pending</title><style>" + FIXTURE_CSS + (theme === "light" ? LIGHT_THEME_CSS : "") + "</style></head><body>",
		"<script>window.__ModuleLoader__ = { load: function (spec) { window.__SPEC = spec; } };</script>",
		"<script>" + HUB.replace(/<\/script/gi, "<\\/script") + "</script>",
		bodyHtml,
		"<script>" + driver(uiAlpha, shotPath, theme !== "light") + "</script>",
		"</body></html>"
	].join("\n");
	const dir = mkdtempSync(join(tmpdir(), "easy-controls-"));
	const file = join(dir, "probe.html");
	writeFileSync(file, page, "utf8");
	const args = ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--user-data-dir=" + join(dir, "profile"),
		"--window-size=1040,1300", "--force-device-scale-factor=1", "--virtual-time-budget=4000", "--dump-dom"];
	if (shotPath) args.push("--screenshot=" + shotPath);
	args.push("file:///" + file.replace(/\\/g, "/"));
	let dom = "";
	try { dom = execFileSync(browsers[0], args, { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 }); }
	finally { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
	const m = /RESULT:(\{[^<]*\})/.exec(dom);
	if (!m) throw new Error("probe page produced no result; title=" + (/<title>([\s\S]*?)<\/title>/.exec(dom) || [])[1] + "; tail=" + dom.slice(-600));
	return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}
if (shotLightAt >= 0 && shotLightAt + 1 < process.argv.length) {
	render(15, process.argv[shotLightAt + 1], false, "light");
	console.log("screenshot (light): " + process.argv[shotLightAt + 1]);
	process.exit(0);
}

const alphaOf = (css) => { if (!css || css === "transparent") return 0; const open = css.indexOf("("), close = css.lastIndexOf(")"); if (open < 0) return 1; const body = css.slice(open + 1, close); if (css.startsWith("color(")) { const slash = body.lastIndexOf("/"); return slash < 0 ? 1 : Number(body.slice(slash + 1).trim()); } const parts = body.split(","); return parts.length >= 4 ? Number(parts[3].trim()) : 1; };
const rgbOf = (css) => { if (css.startsWith("color(")) { const open = css.indexOf("("), slash = css.lastIndexOf("/"); let body = css.slice(open + 1, slash).trim(); if (body.startsWith("srgb ")) body = body.slice(5).trim(); return body; } return css.slice(css.indexOf("(") + 1, css.lastIndexOf(")")).split(",").slice(0,3).map((x) => Math.round(Number(x))).join(" "); };
const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };
const ids = ["host-off","host-on","host-dis","wb-off","wb-on","wb-dis","we-off","we-on"];
const offIds = ["host-off","wb-off","we-off"]; const onIds = ["host-on","wb-on","we-on"];

const r15 = render(15, shotAt >= 0 ? process.argv[shotAt + 1] : null);
if (r15.errors && r15.errors.length) console.log("console errors:", r15.errors);
if (process.env.DSH_PROBE_DUMP === "1") console.log("ACTIONS " + JSON.stringify(r15.actions));
need(r15.vars.uiA === "15%" && r15.vars.inkA === "42%" && r15.vars.uiAttr === "on", "15% vars: " + JSON.stringify(r15.vars));
for (const id of ids) {
	const row = r15.rows[id];
	const isOn = id === "host-on" || id === "host-dis" || id === "wb-on" || id === "we-on";
	need(row.control === "switch", id + ": not marked (got " + row.control + ")");
	need(row.surface === null, id + ": was also marked as a generic surface");
	need(row.inlineBg === "var(--easy-ctl-fill)", id + ": inline background is not the state-aware fill (" + row.inlineBg + ")");
	need(row.radius !== "12px" && /px$/.test(row.radius), id + ": radius was rewritten (" + row.radius + ")");
	need(row.bg !== "rgba(0, 0, 0, 0)", id + ": track is still transparent");
	need(Math.abs(alphaOf(row.bg) - 0.15) < 0.01, id + ": fill alpha is not 0.15 (got " + alphaOf(row.bg) + " from " + row.bg + ")");
	// Plan A: OFF dark core gets ink × 1.9 (42% × 1.9 = 79.8%), ON stays 42%.
	const thumbAlpha = alphaOf(row.thumbBg);
	const expectedThumb = isOn ? 0.42 : 0.798;
	need(row.thumbBg !== "rgba(0, 0, 0, 0)" && Math.abs(thumbAlpha - expectedThumb) < 0.02, id + ": thumb alpha is not " + expectedThumb + " (got " + thumbAlpha + " from " + row.thumbBg + ")");
	need(/inset/.test(row.shadow) && row.shadow !== "none", id + ": no inset keyline (" + row.shadow + ")");
}
for (const id of offIds) need(rgbOf(r15.rows[id].bg) !== rgbOf(r15.rows[onIds[offIds.indexOf(id)]].bg), id + ": on and off share the same fill colour");
for (const pair of [["host-off","host-on"],["wb-off","wb-on"],["we-off","we-on"]]) {
	const offThumb = r15.rows[pair[0]].thumbBg, onThumb = r15.rows[pair[1]].thumbBg;
	need(rgbOf(offThumb) !== rgbOf(onThumb), pair[0] + ": off dark thumb and on light thumb share the same colour (" + offThumb + " vs " + onThumb + ")");
}
const hostOffThumb = rgbOf(r15.rows["host-off"].thumbBg).split(" ").map(Number);
const hostOnThumb = rgbOf(r15.rows["host-on"].thumbBg).split(" ").map(Number);
need(Math.abs(hostOffThumb[0] - 8 / 255) < 0.002 && Math.abs(hostOffThumb[1] - 16 / 255) < 0.002 && Math.abs(hostOffThumb[2] - 28 / 255) < 0.002
	&& hostOnThumb.every((channel) => channel > 0.9), "host thumb colours are not the deep ink core (8,16,28) / light foreground pair: off=" + JSON.stringify(hostOffThumb) + " on=" + JSON.stringify(hostOnThumb));
for (const id of ["wb-off","wb-on","we-off","we-on"]) {
	const row = r15.rows[id];
	if (id.includes("-on")) need(!row.thumbTransform.startsWith("none"), id + ": checked thumb did not slide (" + row.thumbTransform + ")");
	if (id.includes("-off")) need(row.thumbTransform === "none" || /matrix\(1, 0, 0, 1, 0, 0\)/.test(row.thumbTransform), id + ": unchecked thumb is already shifted (" + row.thumbTransform + ")");
}
need(r15.rows["host-on"].shadow !== r15.rows["host-off"].shadow && /6px/.test(r15.rows["host-on"].shadow), "active switch has no accent glow");
need(r15.rows["host-dis"].opacity === "0.5" && r15.rows["wb-dis"].opacity === "0.4", "disabled opacities were not preserved");
// ── P1-1: actions, stateful controls and fields ──────────────────────
const near = (a, b) => Math.abs(a - b) < 0.02;
const channels = (css) => rgbOf(css).split(" ").map(Number);
const colorIs = (css, rgb, alpha) => Math.abs(alphaOf(css) - alpha) < 0.01 && channels(css).every((c, i) => near(c, rgb[i] / 255));
// Authentic dark DSH aliases: brand-primary = neutral-bluish-50 (#f9fafb),
// secondary = neutral-bluish-300 (#cfd3d6), error = red-400 (#f25a5a).
const BRAND = [249, 250, 251], NEUTRAL = [207, 211, 214], DANGER = [242, 90, 90];
const actionKinds = {
	"act-primary": "action-accent", "act-wb-primary": "action-accent",
	"act-outline": "action", "act-wb-outline": "action",
	"act-danger": "action-danger",
	"act-pill-off": "action", "act-pill-on": "action",
	"act-press-off": "action-state", "act-press-on": "action-state",
	"act-input": "field"
};
const A15 = r15.actions;
for (const [id, kind] of Object.entries(actionKinds)) {
	const row = A15[id];
	need(row.control === kind, id + ": kind is not " + kind + " (got " + row.control + ")");
	need(row.surface === null, id + ": also received generic surface marking");
	need(row.inlineBg === "var(--easy-ctl-fill)", id + ": inline background is not the control fill (" + row.inlineBg + ")");
	need(row.radius !== "12px", id + ": generic card radius leaked onto the control (" + row.radius + ")");
}
for (const id of ["act-primary","act-wb-primary"]) {
	need(colorIs(A15[id].bg, BRAND, 0.15), id + ": accent fill is not brand alpha 0.15 (" + A15[id].bg + ")");
	need(/inset/.test(A15[id].shadow) && /5px/.test(A15[id].shadow), id + ": accent action lacks keyline/soft halo (" + A15[id].shadow + ")");
}
for (const id of ["act-outline","act-wb-outline","act-pill-off","act-input"]) {
	need(colorIs(A15[id].bg, NEUTRAL, 0.15), id + ": neutral fill is not label-secondary alpha 0.15 (" + A15[id].bg + ")");
	need(/inset/.test(A15[id].shadow) && !/5px/.test(A15[id].shadow), id + ": neutral control should carry only the hairline (" + A15[id].shadow + ")");
}
need(colorIs(A15["act-pill-on"].bg, BRAND, 0.15) && /5px/.test(A15["act-pill-on"].shadow), "active pill did not switch to the accent tint/halo: " + A15["act-pill-on"].bg + " / " + A15["act-pill-on"].shadow);
need(colorIs(A15["act-danger"].bg, DANGER, 0.15) && /inset/.test(A15["act-danger"].shadow) && !/5px/.test(A15["act-danger"].shadow), "danger action is not error token alpha 0.15 with hairline (" + A15["act-danger"].bg + ")");
for (const id of ["act-primary","act-wb-primary","act-pill-on","act-press-on","act-danger"]) {
	need(A15[id].color === "rgb(249, 250, 251)", id + ": tinted accent/danger control text is not theme label-primary in dark theme (" + A15[id].color + ")");
}
for (const id of ["act-outline","act-wb-outline","act-pill-off","act-input"]) {
	need(A15[id].color === "rgb(249, 250, 251)", id + ": neutral control/field text is not theme label-primary at 15% dark (" + A15[id].color + ")");
}
for (const id of ["act-ghost","act-wb-plain"]) {
	const row = A15[id];
	need(row.control === null && row.surface === null && row.inlineBg === "" && row.bg === "rgba(0, 0, 0, 0)" && row.shadow === "none", id + ": ghost/text button was painted (" + JSON.stringify(row) + ")");
}
need(A15["act-press-off"].bg === "rgba(0, 0, 0, 0)" && A15["act-press-off"].shadow === "none", "unselected segmented option should stay transparent (" + A15["act-press-off"].bg + ")");
need(colorIs(A15["act-press-on"].bg, BRAND, 0.15) && /5px/.test(A15["act-press-on"].shadow), "aria-pressed=true option did not get the accent tint/halo (" + A15["act-press-on"].bg + ")");

if (shotAt < 0) {
	need(r15.live !== null && rgbOf(r15.live["host-off"].bg) === rgbOf(r15.rows["host-on"].bg), "host aria-checked toggle did not update the fill");
	need(r15.live !== null && rgbOf(r15.live["wb-off"].bg) === rgbOf(r15.rows["wb-on"].bg), "WorkBuddy :checked toggle did not update the fill");
	need(r15.live !== null && rgbOf(r15.live["we-off"].bg) === rgbOf(r15.rows["we-on"].bg), "Wallpaper Engine :checked toggle did not update the fill");
	need(r15.live !== null && rgbOf(r15.live["host-off"].thumbBg) === rgbOf(r15.rows["host-on"].thumbBg), "host aria-checked toggle did not turn the dark thumb light");
	need(r15.live !== null && rgbOf(r15.live["wb-off"].thumbBg) === rgbOf(r15.rows["wb-on"].thumbBg), "WorkBuddy :checked toggle did not turn the dark thumb light");
	need(r15.live !== null && rgbOf(r15.live["we-off"].thumbBg) === rgbOf(r15.rows["we-on"].thumbBg), "Wallpaper Engine :checked toggle did not turn the dark thumb light");
	const LA = r15.liveActions;
	need(LA !== undefined && LA !== null && colorIs(LA["act-press-off"].bg, BRAND, 0.15) && LA["act-press-on"].bg === "rgba(0, 0, 0, 0)", "aria-pressed live swap did not move the accent tint");
	need(LA !== undefined && LA !== null && colorIs(LA["act-pill-off"].bg, BRAND, 0.15) && colorIs(LA["act-pill-on"].bg, NEUTRAL, 0.15), "pill active-class live swap did not move from neutral to accent");
}
const rLight = render(15, null, false, "light");
const L15 = rLight.actions;
const LIGHT_BRAND = [15, 17, 21], LIGHT_NEUTRAL = [97, 102, 107], LIGHT_DANGER = [236, 19, 19];
need(colorIs(L15["act-primary"].bg, LIGHT_BRAND, 0.15) && colorIs(L15["act-wb-primary"].bg, LIGHT_BRAND, 0.15), "light theme accent fill did not follow brand-primary alpha 0.15 (" + L15["act-primary"].bg + ")");
need(L15["act-primary"].color === "rgb(15, 17, 21)" && L15["act-wb-primary"].color === "rgb(15, 17, 21)" && L15["act-danger"].color === "rgb(15, 17, 21)" && L15["act-press-on"].color === "rgb(15, 17, 21)" && L15["act-pill-on"].color === "rgb(15, 17, 21)", "light theme accent/danger text is not theme label-primary (" + L15["act-primary"].color + " / " + L15["act-wb-primary"].color + ")");
for (const id of ["act-outline","act-wb-outline","act-pill-off","act-input"]) {
	need(L15[id].color === "rgb(15, 17, 21)", id + ": light theme neutral control/field text is not theme label-primary (" + L15[id].color + ")");
}
need(colorIs(L15["act-outline"].bg, LIGHT_NEUTRAL, 0.15) && colorIs(L15["act-input"].bg, LIGHT_NEUTRAL, 0.15), "light theme neutral fill is not label-secondary alpha 0.15 (" + L15["act-outline"].bg + ")");
need(colorIs(L15["act-danger"].bg, LIGHT_DANGER, 0.15), "light theme danger fill is not error token alpha 0.15 (" + L15["act-danger"].bg + ")");
need(L15["act-ghost"].bg === "rgba(0, 0, 0, 0)" && L15["act-wb-plain"].bg === "rgba(0, 0, 0, 0)" && L15["act-press-off"].bg === "rgba(0, 0, 0, 0)", "light theme ghost/unselected controls should stay transparent");
need(colorIs(rLight.rows["host-off"].bg, LIGHT_NEUTRAL, 0.15) && colorIs(rLight.rows["host-on"].bg, LIGHT_BRAND, 0.15), "light theme switch track fills are not neutral/brand alpha 0.15");
need(Math.abs(alphaOf(rLight.rows["host-off"].thumbBg) - 0.798) < 0.02 && Math.abs(alphaOf(rLight.rows["host-on"].thumbBg) - 0.42) < 0.02 && rgbOf(rLight.rows["host-off"].thumbBg) !== rgbOf(rLight.rows["host-on"].thumbBg), "light theme switch thumbs lost their dark/light distinction");
const chatCtx = render(15, null, true);
need(chatCtx.actions !== undefined && Object.keys(actionKinds).every((id) => chatCtx.actions[id].control === null), "a composer input present (chat page) must keep every action/field marker off");

const r0 = render(0, null);
need(r0.vars.uiA === "0%" && r0.vars.inkA === "0%" && r0.vars.uiAttr === "on", "0% vars: " + JSON.stringify(r0.vars));
need(alphaOf(r0.rows["host-on"].bg) === 0 && alphaOf(r0.rows["host-on"].thumbBg) === 0 && alphaOf(r0.rows["host-off"].thumbBg) === 0, "0% must fade the switch fill and both thumb inks with the frame");
const allActionIds = [...Object.keys(actionKinds), "act-ghost", "act-wb-plain"];
need(allActionIds.every((id) => alphaOf(r0.actions[id].bg) === 0), "0% must fade every action/field control and ghost to transparent");
const r30 = render(30, null);
need(r30.vars.uiA === "30%" && r30.vars.inkA === "84%", "30% vars: " + JSON.stringify(r30.vars));
need(colorIs(r30.actions["act-primary"].bg, BRAND, 0.3), "30% primary action fill should follow the slider (" + r30.actions["act-primary"].bg + ")");
need(Math.abs(alphaOf(r30.rows["host-on"].bg) - 0.3) < 0.01 && Math.abs(alphaOf(r30.rows["host-on"].thumbBg) - 0.84) < 0.02, "30% did not scale the on fill/light thumb proportionally");
need(Math.abs(alphaOf(r30.rows["host-off"].thumbBg) - 1) < 0.01, "30% did not clamp the dark off thumb core at 100% (got " + alphaOf(r30.rows["host-off"].thumbBg) + ")");
// P2 matrix: 40/45/60 in dark, 55/60 in light. The accent text flips from the
// theme primary label to the host inverse foreground at each theme's threshold.
const r40 = render(40, null);
need(r40.vars.uiA === "40%" && r40.vars.inkA === "96%", "40% vars: " + JSON.stringify(r40.vars));
need(colorIs(r40.actions["act-primary"].bg, BRAND, 0.4) && r40.actions["act-primary"].color === "rgb(249, 250, 251)", "dark 40% accent should keep light primary-label text (" + r40.actions["act-primary"].color + ")");
const r45 = render(45, null);
need(r45.actions["act-primary"].color === "rgb(15, 17, 21)" && r45.actions["act-wb-primary"].color === "rgb(15, 17, 21)" && r45.actions["act-press-on"].color === "rgb(15, 17, 21)" && r45.actions["act-pill-on"].color === "rgb(15, 17, 21)", "dark 45% accent should switch to the dark inverse foreground (" + r45.actions["act-primary"].color + ")");
need(r45.actions["act-danger"].color === "rgb(249, 250, 251)", "dark 45% danger should keep the light primary-label text (" + r45.actions["act-danger"].color + ")");
need(["act-outline","act-wb-outline","act-pill-off","act-input"].every((id) => r45.actions[id].color === "rgb(249, 250, 251)"), "dark 45% neutral controls should still use primary-label text");
const r60 = render(60, null);
need(r60.vars.uiA === "60%" && r60.vars.inkA === "96%", "60% vars: " + JSON.stringify(r60.vars));
need(colorIs(r60.actions["act-primary"].bg, BRAND, 0.6) && r60.actions["act-primary"].color === "rgb(15, 17, 21)", "dark 60% accent fill/text mismatch (" + r60.actions["act-primary"].bg + " / " + r60.actions["act-primary"].color + ")");
need(["act-outline","act-wb-outline","act-pill-off","act-input"].every((id) => r60.actions[id].color === "rgb(15, 17, 21)"), "dark 60% neutral controls/fields should switch to inverse text (" + r60.actions["act-outline"].color + " / " + r60.actions["act-input"].color + ")");
need(r60.actions["act-danger"].color === "rgb(249, 250, 251)", "dark 60% danger should keep light primary-label text (" + r60.actions["act-danger"].color + ")");
need(alphaOf(r60.rows["host-off"].thumbBg) === 1 && Math.abs(alphaOf(r60.rows["host-on"].thumbBg) - 0.96) < 0.02, "dark 60% switch thumbs should clamp OFF to opaque and ON to 96% (" + r60.rows["host-off"].thumbBg + " / " + r60.rows["host-on"].thumbBg + ")");
const r85 = render(85, null);
need(r85.actions["act-danger"].color === "rgb(15, 17, 21)" && r85.actions["act-primary"].color === "rgb(15, 17, 21)" && r85.actions["act-outline"].color === "rgb(15, 17, 21)", "dark 85% should use inverse foreground for danger/accent/neutral (" + r85.actions["act-danger"].color + ")");
const rL55 = render(55, null, false, "light");
need(rL55.actions["act-primary"].color === "rgb(15, 17, 21)" && colorIs(rL55.actions["act-primary"].bg, LIGHT_BRAND, 0.55), "light 55% accent should keep dark primary-label text (" + rL55.actions["act-primary"].color + ")");
need(["act-outline","act-wb-outline","act-pill-off","act-input","act-danger"].every((id) => rL55.actions[id].color === "rgb(15, 17, 21)"), "light 55% neutral/danger controls should keep dark primary-label text");
const rL60 = render(60, null, false, "light");
need(rL60.actions["act-primary"].color === "rgb(255, 255, 255)" && rL60.actions["act-wb-primary"].color === "rgb(255, 255, 255)" && rL60.actions["act-press-on"].color === "rgb(255, 255, 255)", "light 60% accent should switch to the white inverse foreground (" + rL60.actions["act-primary"].color + ")");
need(["act-outline","act-wb-outline","act-pill-off","act-input","act-danger"].every((id) => rL60.actions[id].color === "rgb(15, 17, 21)"), "light 60% neutral/danger controls should keep dark primary-label text (" + rL60.actions["act-outline"].color + ")");
const rL90 = render(90, null, false, "light");
need(rL90.actions["act-primary"].color === "rgb(255, 255, 255)" && ["act-outline","act-wb-outline","act-pill-off","act-input"].every((id) => rL90.actions[id].color === "rgb(255, 255, 255)") && rL90.actions["act-danger"].color === "rgb(15, 17, 21)", "light 90% should switch accent/neutral to white inverse while danger keeps dark primary text (" + rL90.actions["act-outline"].color + " / " + rL90.actions["act-danger"].color + ")");
const r100 = render(100, null);
need(r100.vars.uiAttr === null, "100% must drop data-easy-ui");
for (const id of ids) need(r100.rows[id].control === null && r100.rows[id].surface === null && r100.rows[id].inlineBg === "", "100% left a control marker or inline paint on " + id);
// Host OFF track is border-l3 (#ffffff29, alpha ~0.16), ON is opaque brand.
need(Math.abs(alphaOf(r100.rows["host-off"].bg) - 41 / 255) < 0.01 && alphaOf(r100.rows["host-on"].bg) === 1 && rgbOf(r100.rows["host-off"].bg) !== rgbOf(r100.rows["host-on"].bg), "100% did not restore the host's native switch paints (" + r100.rows["host-off"].bg + " / " + r100.rows["host-on"].bg + ")");
need(alphaOf(r100.rows["host-on"].thumbBg) === 1 && alphaOf(r100.rows["host-off"].thumbBg) === 1, "100% did not restore the opaque host thumbs");
for (const id of [...Object.keys(actionKinds), "act-ghost", "act-wb-plain"]) need(r100.actions[id].control === null && r100.actions[id].inlineBg === "", "100% left a control marker or inline paint on " + id);
need(rgbOf(r100.actions["act-primary"].bg) === "249 250 251" && alphaOf(r100.actions["act-primary"].bg) === 1, "100% did not restore the host primary button's opaque fill (" + r100.actions["act-primary"].bg + ")");
need(alphaOf(r100.actions["act-input"].bg) === 1, "100% did not restore the opaque input background");

console.log("control probe results:");
console.log("  15%: ink=" + r15.vars.inkA + " | host-off bg=" + r15.rows["host-off"].bg + " | host-on bg=" + r15.rows["host-on"].bg);
console.log("       host-off thumb=" + r15.rows["host-off"].thumbBg + " | host-on thumb=" + r15.rows["host-on"].thumbBg);
console.log("       radius=" + r15.rows["host-on"].radius + " | radius we=" + r15.rows["we-on"].radius);
console.log("       shadow on=" + r15.rows["host-on"].shadow);
console.log("  0% -> fill alpha " + alphaOf(r0.rows["host-on"].bg) + ", on-thumb alpha " + alphaOf(r0.rows["host-on"].thumbBg) + " | 30% -> fill alpha " + alphaOf(r30.rows["host-on"].bg) + ", ink " + r30.vars.inkA + ", off-thumb alpha " + alphaOf(r30.rows["host-off"].thumbBg) + " | 100% -> uiAttr " + r100.vars.uiAttr + ", host-on bg " + r100.rows["host-on"].bg);
console.log("  actions 15%: primary=" + A15["act-primary"].bg + " | neutral=" + A15["act-outline"].bg + " | danger=" + A15["act-danger"].bg);
console.log("               active pill=" + A15["act-pill-on"].bg + " | pressed on=" + A15["act-press-on"].bg + " | unpressed off=" + A15["act-press-off"].bg);
console.log("               ghost=" + A15["act-ghost"].bg + " | plain=" + A15["act-wb-plain"].bg + " / " + A15["act-wb-plain"].shadow + " | field=" + A15["act-input"].bg);
if (shotAt >= 0) console.log("  screenshot: " + process.argv[shotAt + 1]);
if (fails.length > 0) { console.error("FAIL\n  - " + fails.join("\n  - ")); process.exit(1); }
console.log("CONTROL PROBE OK: dark/light authentic DSH palettes; 15% fill alpha matches the slider; ink 42%; OFF dark core 79.8% vs ON light thumb 42%; actions primary/neutral/danger/active; ghosts stay bare; fields tinted; chat page untouched; 0/30/40/45/55/60/85/90/100 gates; accent/neutral/danger text contrasts by theme-aware thresholds" + (shotAt < 0 ? "; live toggles work." : " (screenshot mode: live-toggle check skipped)."));
