// Wings at several widths, so the narrowest that still reads as a wing can be picked.
//
// The wing box is 30 wide and its shoulder sits at x=27 — close to the name band. A
// narrower box squeezes the same feather paths horizontally: the wing gets steeper and
// occupies less of the card, which is what "上下拉伸角度、变窄" means geometrically.
//
//   node tools/wings-narrow.mjs [插件目录] out/wings-narrow.png

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const PLUGIN = resolve(process.argv[2] || 'D:/My AI/Plugin/dsh-easy-style');
const OUT = resolve(process.argv[3] || 'out/wings-narrow.png');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const hub = readFileSync(join(PLUGIN, 'lib', 'client.js'), 'utf8');

const allCss = [];
for (const line of hub.split('\n')) {
	const t = line.trim();
	if (!t.startsWith('"')) continue;
	allCss.push(t.replace(/^"/, '').replace(/",?$/, '').replace(/"$/, '').replace(/\\"/g, '"'));
}
const CSS = allCss.join('\n');
const cardRules = [...CSS.matchAll(/([^{}]*\.easy-packcard[^{}]*\{[^{}]*\})/g)].map((m) => m[1].trim());
if (!cardRules.some((r) => r.includes('data:image/svg+xml'))) {
	console.error('no motif rule in the extracted CSS');
	process.exit(2);
}

function plateOf(id) {
	const src = readFileSync(join(PLUGIN, 'lib', 'client.' + id + '.js'), 'utf8');
	const grab = (n) => {
		const m = new RegExp('--' + n + ':\\s*([^;]+);').exec(src);
		return m === null ? null : m[1].trim();
	};
	return { base: grab('easy-surface-base'), plate: grab('easy-surface-menu-plate') };
}
const PL = plateOf('remielle');

// ── the wing, parameterised by box width ──
const COL = 'rgba(240,140,174,0.60)';
const SPECS = [
	{ x0: 27, y0: 31, x1: 1, y1: 6, bend: 2.6, w: 1.5 },
	{ x0: 27, y0: 33, x1: 4, y1: 16, bend: 2.1, w: 1.4 },
	{ x0: 27, y0: 35, x1: 10, y1: 26, bend: 1.1, w: 1.25 },
	{ x0: 27, y0: 38, x1: 13, y1: 43, bend: -0.7, w: 1.15 }
];

function wingSvg(W, mirror) {
	const k = W / 30;
	const x = (v) => (mirror ? W - v * k : v * k);
	const feather = (x0, y0, x1, y1, bend, w) => {
		const mx = (x0 + x1) / 2 + bend * k;
		const my = (y0 + y1) / 2;
		const dx = x1 - x0;
		const dy = y1 - y0;
		const len = Math.hypot(dx, dy) || 1;
		const nx = -dy / len;
		const ny = dx / len;
		const ww = w * k;
		return `M ${(x0 + nx * ww).toFixed(2)} ${(y0 + ny * ww).toFixed(2)}`
			+ ` Q ${(mx + nx * ww).toFixed(2)} ${(my + ny * ww).toFixed(2)} ${x1.toFixed(2)} ${y1}`
			+ ` Q ${(mx - nx * ww).toFixed(2)} ${(my - ny * ww).toFixed(2)} ${(x0 - nx * ww).toFixed(2)} ${(y0 - ny * ww).toFixed(2)} Z`;
	};
	const paths = SPECS.map((s) => feather(x(s.x0), s.y0, x(s.x1), s.y1, mirror ? -s.bend : s.bend, s.w));
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="58" viewBox="0 0 ${W} 58">`
		+ `<path d="${paths.join(' ')}" fill="${COL}"/></svg>`;
}

const enc = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg)
	.replace(/'/g, '%27').replace(/"/g, '%22');

const WIDTHS = [30, 26, 22, 18, 14];

function override(W) {
	const l = enc(wingSvg(W, false));
	const r = enc(wingSvg(W, true));
	return `.w${W}::before {
  background-image: url("${l}"), url("${r}") !important;
  background-size: auto 100%, auto 100% !important;
  background-repeat: no-repeat, no-repeat !important;
  background-position: left center, right center !important;
}`;
}

const card = (W) => `<div class="easy-packcard easy-packcard-rm w${W}"
	style="width:132px;height:58px;background-color:${PL.base};background-image:${PL.plate};background-size:cover;">
	<span class="easy-packcard-name">蕾米埃尔</span>
	<span class="easy-packcard-en">REMIELLE</span>
</div>`;

const page = `<!doctype html><html><head><meta charset="utf-8"><style>
:root { --easy-paper: #f2efe6; --easy-text-dim: #8d95a8;
  --easy-mono: ui-monospace, "SF Mono", Consolas, monospace; --ink: #0d0a16; }
body { margin:0; padding:14px 18px 16px; background:#0d0f14; color:#e8e8f0;
  font-family: system-ui, "Microsoft YaHei", sans-serif; }
.hd { font-size:10.5px; color:#cfd6e4; margin:0 0 5px; font-weight:600;
  font-family: ui-monospace, Consolas, monospace; }
.hd small { font-weight:400; color:#6f7789; margin-left:7px; }
.row { display:flex; gap:14px; align-items:flex-start; margin-bottom:12px; }
.cell { display:flex; flex-direction:column; gap:3px; }
.cap { font-size:8.5px; color:#6f7789; text-align:center;
  font-family: ui-monospace, Consolas, monospace; }
${cardRules.join('\n')}
${WIDTHS.map(override).join('\n')}
</style></head><body>
${WIDTHS.map((w, i) => `<p class="hd">档 ${i + 1} · 翅膀 ${w}px 宽 <small>${w === 30 ? '当前' : '更窄'}</small></p>
<div class="row"><div class="cell">${card(w)}</div></div>`).join('\n')}
</body></html>`;

const dir = resolve('out/.wings-narrow');
mkdirSync(dir, { recursive: true });
const pagePath = join(dir, 'w.html');
writeFileSync(pagePath, page, 'utf8');

let ok = false;
for (const exe of [EDGE, 'msedge', 'chrome']) {
	try {
		execFileSync(exe, [
			'--headless=new', '--disable-gpu', '--no-sandbox',
			'--user-data-dir=' + join(dir, 'p'), '--window-size=600,560',
			'--force-device-scale-factor=3', '--hide-scrollbars',
			'--screenshot=' + OUT, '--virtual-time-budget=1200',
			'file:///' + pagePath.replace(/\\/g, '/')
		], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
		ok = true;
		break;
	} catch (e) { /* next */ }
}

console.log(ok ? 'wrote ' + OUT : 'screenshot failed');
console.log('  widths: ' + WIDTHS.join(', '));