// Render the four pack cards at a given width, using the hub's REAL stylesheet.
//
// Three bugs in the previous version, all of which made the preview lie:
//   1. it collected only lines containing `easy-packcard`, so every continuation line —
//      including the `background-image` of each motif — was dropped;
//   2. it drew the mark as an `<img>` stretched to 100%×100%, which is not how the card
//      paints it (the rule uses `background-size: auto 100%` at an edge);
//   3. it used `.n` / `.e` for the name rows while the hub styles
//      `.easy-packcard-name` / `.easy-packcard-en` — so the type scale in the preview
//      was the browser default, not 14/12px.
//
// Now: every stylesheet line is collected, the card carries the real classes, and the
// mark comes from the hub's own `::before` rule.
//
//   node tools/cards-widths.mjs [插件目录] out/cards-5col.png [宽度…]

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const PLUGIN = resolve(process.argv[2] || 'D:/My AI/Plugin/dsh-easy-style');
const OUT = resolve(process.argv[3] || 'out/cards-widths.png');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const hub = readFileSync(join(PLUGIN, 'lib', 'client.js'), 'utf8');

// every stylesheet line — the hub keeps its CSS as an array of JS string literals, so a
// rule spans several source lines and only the first mentions the selector
const allCss = [];
for (const line of hub.split('\n')) {
	const t = line.trim();
	if (!t.startsWith('"')) continue;
	allCss.push(t.replace(/^"/, '').replace(/",?$/, '').replace(/"$/, '').replace(/\\"/g, '"'));
}
const CSS = allCss.join('\n');

// keep only the card rules: a selector containing `easy-packcard` and a brace body with
// no nesting (card rules never nest)
const cardRules = [...CSS.matchAll(/([^{}]*\.easy-packcard[^{}]*\{[^{}]*\})/g)].map((m) => m[1].trim());

if (!cardRules.some((r) => r.includes('data:image/svg+xml'))) {
	console.error('no motif rule found in the extracted card CSS');
	process.exit(2);
}

const PACKS = [
	{ id: 'qingxiao', pf: 'qx', name: '清宵', en: 'QINGXIAO' },
	{ id: 'cyberpunk', pf: 'cp', name: '赛博朋克', en: 'CYBERPUNK' },
	{ id: 'frostcrown', pf: 'fc', name: '冰之女皇', en: 'ANASTASYA' },
	{ id: 'remielle', pf: 'rm', name: '蕾米埃尔', en: 'REMIELLE' }
];

function plateOf(id) {
	const src = readFileSync(join(PLUGIN, 'lib', 'client.' + id + '.js'), 'utf8');
	const grab = (n) => {
		const m = new RegExp('--' + n + ':\\s*([^;]+);').exec(src);
		return m === null ? null : m[1].trim();
	};
	return { base: grab('easy-surface-base'), plate: grab('easy-surface-menu-plate') };
}

const WIDTHS = process.argv[4] === undefined
	? [132]
	: process.argv.slice(4).map(Number);

const sheet = (W) => PACKS.map((p) => {
	const pl = plateOf(p.id);
	return `<div class="cell">
		<div class="easy-packcard easy-packcard-${p.pf}" style="width:${W}px;height:58px;
			background-color:${pl.base};background-image:${pl.plate};background-size:cover;">
			<span class="easy-packcard-name">${p.name}</span>
			<span class="easy-packcard-en">${p.en}</span>
		</div>
		<span class="cap">${p.name}</span>
	</div>`;
}).join('\n');

const page = `<!doctype html><html><head><meta charset="utf-8"><style>
:root { --easy-paper: #f2efe6; --easy-text-dim: #8d95a8;
  --easy-mono: ui-monospace, "SF Mono", Consolas, monospace;
  --ink: #12141a; }
body { margin:0; padding:14px 18px 16px; background:#0d0f14; color:#e8e8f0;
  font-family: system-ui, "Microsoft YaHei", sans-serif; }
.hd { font-size:10.5px; color:#cfd6e4; margin:0 0 6px; font-weight:600;
  font-family: ui-monospace, Consolas, monospace; }
.hd small { font-weight:400; color:#6f7789; margin-left:7px; }
.row { display:flex; gap:12px; margin-bottom:14px; align-items:flex-start; }
.cell { display:flex; flex-direction:column; gap:3px; }
.cap { font-size:8.5px; color:#6f7789; text-align:center;
  font-family: ui-monospace, Consolas, monospace; }
${cardRules.join('\n')}
</style></head><body>
${WIDTHS.map((w) => `<p class="hd">卡片 ${w}×58</p>
<div class="row">${sheet(w)}</div>`).join('\n')}
</body></html>`;

const dir = resolve('out/.widths');
mkdirSync(dir, { recursive: true });
const pagePath = join(dir, 'w.html');
writeFileSync(pagePath, page, 'utf8');

let ok = false;
for (const exe of [EDGE, 'msedge', 'chrome']) {
	try {
		execFileSync(exe, [
			'--headless=new', '--disable-gpu', '--no-sandbox',
			'--user-data-dir=' + join(dir, 'p'), '--window-size=600,300',
			'--force-device-scale-factor=3', '--hide-scrollbars',
			'--screenshot=' + OUT, '--virtual-time-budget=1200',
			'file:///' + pagePath.replace(/\\/g, '/')
		], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
		ok = true;
		break;
	} catch (e) { /* next */ }
}

console.log(ok ? 'wrote ' + OUT : 'screenshot failed');
console.log('  card rules: ' + cardRules.length + ', motif rule present: '
	+ cardRules.some((r) => r.includes('data:image/svg+xml')));