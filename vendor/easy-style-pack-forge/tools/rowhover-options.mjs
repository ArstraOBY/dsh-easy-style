// Three original row-hover designs for 真红: "dragon pupil menace".
//
// The user rejected the inherited sweep and the stock options, and asked for three
// fresh ones that read as a dragon's eye fixing on you. These are drawn against the
// real session-row markup the host uses (`_sessionRow` / `_title`) with 真红's own
// palette, so what is chosen here is what gets built into the generator.
//
//   A 竖瞳张开  a vertical slit opens at the row's left edge, holds, closes
//   B 瞳孔收缩  an inset ring snaps from wide and soft to 1px sharp — an eye locking on
//   C 双睃开合  two horizontal lids close from top and bottom, then part
//
//   node tools/rowhover-options.mjs out/rowhover-options.png

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const OUT = resolve(process.argv[2] || 'out/rowhover-options.png');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const RED = '#e02040';
const PUR = '#d02060';

const CARD = (id, name, note, state) => `
<div class="card">
  <p class="hd">${name} <small>${note}</small></p>
  <div class="rows ${id}" data-state="${state}">
    <div class="_sessionRow" aria-selected="true"><span class="_title">已选中的会话（不受悬停影响）</span></div>
    <div class="_sessionRow hovered"><span class="_title">真红 · 月夜红龙</span></div>
    <div class="_sessionRow"><span class="_title">普通会话行</span></div>
  </div>
</div>`;

const CANDIDATES = [
	{
		id: 'ra', name: 'A · 竖瞳张开',
		note: '左缘一道竖曈瞳孔从 0 拉开，停顿后收窄 —— 像龙瞳睁开',
		css: `
.ra .hovered { position: relative; overflow: hidden; }
.ra .hovered::after {
  content: ""; position: absolute; left: 11px; top: 3px; bottom: 3px; width: 3px;
  background: linear-gradient(180deg, transparent, ${RED} 18%, #ff6b7d 50%, ${RED} 82%, transparent);
  box-shadow: 0 0 10px rgba(224,32,64,0.75), 0 0 22px rgba(224,32,64,0.35);
  border-radius: 2px; pointer-events: none;
  transform-origin: center; transform: scaleY(0);
  animation: zhPupilOpen 0.62s cubic-bezier(.18,.9,.28,1) forwards;
  animation-delay: -0.26s; animation-play-state: paused;
}
.ra .hovered .title { padding-left: 8px; }
@keyframes zhPupilOpen {
  0%   { transform: scaleY(0);   opacity: 0; }
  38%  { transform: scaleY(1);   opacity: 1; }
  58%  { transform: scaleY(0.72); opacity: 1; }
  100% { transform: scaleY(1);   opacity: 1; }
}`
	},
	{
		id: 'rb', name: 'B · 瞳孔收缩',
		note: '内环从宽而淡猛然收紧到 1px 利边，视线锁定的瞬间',
		css: `
.rb .hovered {
  box-shadow: inset 0 0 0 1px rgba(224,32,64,0.45), inset 0 0 0 0 rgba(224,32,64,0);
  animation: zhIrisLock 0.55s cubic-bezier(.2,.8,.2,1) forwards;
  animation-delay: -0.26s; animation-play-state: paused;
}
@keyframes zhIrisLock {
  0%   { box-shadow: inset 0 0 0 9px rgba(224,32,64,0.0), inset 0 0 26px rgba(224,32,64,0.55); }
  40%  { box-shadow: inset 0 0 0 4px rgba(224,32,64,0.55), inset 0 0 20px rgba(224,32,64,0.50); }
  70%  { box-shadow: inset 0 0 0 1px rgba(224,32,64,0.95), inset 0 0 12px rgba(224,32,64,0.35); }
  100% { box-shadow: inset 0 0 0 1px rgba(224,32,64,0.62), inset 0 0 0 rgba(224,32,64,0); }
}`
	},
	{
		id: 'rc', name: 'C · 双睃开合',
		note: '上下两道横光同时向中间闭拢，再裂开 —— 一次呼吸般的眨合',
		css: `
.rc .hovered { position: relative; overflow: hidden; }
.rc .hovered::before, .rc .hovered::after {
  content: ""; position: absolute; left: 0; right: 0; height: 2px; pointer-events: none;
  background: linear-gradient(90deg, transparent, ${RED}, #ff6b7d 50%, ${RED}, transparent);
  box-shadow: 0 0 8px rgba(224,32,64,0.6);
}
.rc .hovered::before { top: 0; animation: zhLidTop 0.7s ease-out forwards;
  animation-delay: -0.30s; animation-play-state: paused; }
.rc .hovered::after { bottom: 0; animation: zhLidBottom 0.7s ease-out forwards;
  animation-delay: -0.30s; animation-play-state: paused; }
@keyframes zhLidTop {
  0%   { transform: translateY(0); opacity: 0; }
  22%  { opacity: 1; }
  46%  { transform: translateY(28px); opacity: 1; }
  60%  { transform: translateY(28px); opacity: 1; }
  100% { transform: translateY(0); opacity: 0.35; }
}
@keyframes zhLidBottom {
  0%   { transform: translateY(0); opacity: 0; }
  22%  { opacity: 1; }
  46%  { transform: translateY(-28px); opacity: 1; }
  60%  { transform: translateY(-28px); opacity: 1; }
  100% { transform: translateY(0); opacity: 0.35; }
}`
	}
];

const page = `<!doctype html><html><head><meta charset="utf-8"><style>
:root { --ink: ${'#0e0a15'}; --red: ${RED}; --pur: ${PUR}; }
body { margin:0; padding:18px 22px 22px; background:#07050b; color:#f1e6ec;
  font-family: system-ui, "Microsoft YaHei", sans-serif; }
.card { margin-bottom: 22px; }
.hd { font-size: 12px; color:#f1e6ec; margin:0 0 8px; font-weight:600; }
.hd small { font-weight:400; color:#977c8a; margin-left:8px; }
.rows { display:flex; flex-direction:column; gap:6px; width:360px; padding:10px 12px;
  background:#0e0a15; border-radius:12px; border:1px solid rgba(255,255,255,0.08); }
._sessionRow { padding:7px 10px; border-radius:6px; font-size:13px; position:relative; }
._sessionRow .title { display:block; }
._sessionRow[aria-selected='true'] { background:rgba(224,32,64,0.10);
  box-shadow: inset 0 0 0 1px rgba(224,32,64,0.45); }
${CANDIDATES.map((c) => c.css).join('\n')}
</style></head><body>
${CANDIDATES.map((c) => CARD(c.id, c.name, c.note, 'hovered')).join('\n')}
</body></html>`;

const dir = resolve('out/.rowhover');
mkdirSync(dir, { recursive: true });
const pagePath = join(dir, 'r.html');
writeFileSync(pagePath, page, 'utf8');

let ok = false;
for (const exe of [EDGE, 'msedge', 'chrome']) {
	try {
		execFileSync(exe, [
			'--headless=new', '--disable-gpu', '--no-sandbox',
			'--user-data-dir=' + join(dir, 'p'), '--window-size=520,640',
			'--force-device-scale-factor=2', '--hide-scrollbars',
			'--screenshot=' + OUT, '--virtual-time-budget=600',
			'file:///' + pagePath.replace(/\\/g, '/')
		], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
		ok = true;
		break;
	} catch (e) { /* next */ }
}
console.log(ok ? 'wrote ' + OUT : 'screenshot failed');
for (const c of CANDIDATES) console.log('  ' + c.name + ' — ' + c.note);
