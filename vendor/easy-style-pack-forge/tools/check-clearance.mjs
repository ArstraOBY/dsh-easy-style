// Does each card mark clear the name band, at the widths the plugin really produces?
//
// Card width = (panel content - (columns-1)*8) / columns. Five columns on a 706px panel
// gives ~132px. A five-character 14px name takes 64 of it, leaving ~34px per side — the
// entire budget for a card mark.
//
// Two renders per width:
//   text   the names only, with the motif rules omitted from the stylesheet
//   mark   the marks only, with no name elements in the DOM
// then: the text band comes from DOM geometry, the mark band from pixels (per-row
// connected ink runs). Nothing is parsed out of an SVG `d` attribute — an arc command
// carries `rx ry rot large sweep x y`, so a naive coordinate reader invents vertices.
//
// Earlier versions of this file were wrong in three separate ways, which is why the
// guards below exist:
//   · it filtered CSS lines by `easy-packcard`, dropping every continuation line — the
//     mark never drew and every width reported "0 overlap" from an empty page;
//   · it used `.n`/`.e` while the hub styles `.easy-packcard-name`/`.easy-packcard-en`,
//     so the text was measured at the browser default 16px instead of 14px;
//   · it collapsed a two-sided mark into one [min,max] column span.
//
//   node tools/check-clearance.mjs

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const HUB = 'D:/My AI/Plugin/dsh-easy-style/lib/client.js';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PY = 'C:\\Users\\neko9\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';

const hub = readFileSync(HUB, 'utf8');
const H = 58;
const S = 3;
const WIDTHS = [125, 130, 132, 138];

const PACKS = [
	{ pf: 'qx', name: '清宵', cn: '清宵', en: 'QINGXIAO' },
	{ pf: 'cp', name: '赛博朋克', cn: '赛博朋克', en: 'CYBERPUNK' },
	{ pf: 'fc', name: '冰之女皇', cn: '冰之女皇', en: 'ANASTASYA' },
	{ pf: 'rm', name: '蕾米埃尔', cn: '蕾米埃尔', en: 'REMIELLE' }
];

// every stylesheet line, then prove the mark is in there
const allCss = [];
for (const line of hub.split('\n')) {
	const t = line.trim();
	if (!t.startsWith('"')) continue;
	allCss.push(t.replace(/^"/, '').replace(/",?$/, '').replace(/"$/, '').replace(/\\"/g, '"'));
}
const CSS = allCss.join('\n');

const cardRules = [...CSS.matchAll(/([^{}]*\.easy-packcard[^{}]*\{[^{}]*\})/g)].map((m) => m[1].trim());
const markRules = cardRules.filter((r) => /::before/.test(r));
const nameRules = cardRules.filter((r) => /::before/.test(r) === false);

if (markRules.length < 4) {
	console.error('expected 4 motif rules, found ' + markRules.length);
	process.exit(2);
}
if (!markRules.some((r) => r.includes('data:image/svg+xml'))) {
	console.error('no data-URI in the motif rules');
	process.exit(2);
}

function page(W, withText) {
	const tiles = PACKS.map((p) => {
		const body = withText
			? `<span class="easy-packcard-name">${p.cn}</span><span class="easy-packcard-en">${p.en}</span>`
			: '';
		return `<div class="easy-packcard easy-packcard-${p.pf}"
			style="width:${W}px;height:${H}px;background:#000;">${body}</div>`;
	}).join('\n');
	return `<!doctype html><html><head><meta charset="utf-8"><style>
:root { --easy-paper: #f2efe6; --easy-text-dim: #8d95a8;
  --easy-mono: ui-monospace, monospace; --ink: #12141a; }
body { margin:0; padding:0; background:#000; }
${withText ? nameRules.join('\n') : cardRules.join('\n')}
</style></head><body>${tiles}</body></html>`;
}

// text bands via DOM geometry on the REAL classes
const GEOM = `
<script>
setTimeout(() => {
  const out = [];
  document.querySelectorAll('.easy-packcard').forEach((el) => {
    const r = el.getBoundingClientRect();
    const n = el.querySelector('.easy-packcard-name').getBoundingClientRect();
    const e = el.querySelector('.easy-packcard-en').getBoundingClientRect();
    out.push({
      l: Math.round(Math.min(n.left, e.left) - r.left),
      r: Math.round(Math.max(n.right, e.right) - r.left),
      w: Math.round(r.width)
    });
  });
  document.title = 'G' + JSON.stringify(out);
}, 250);
<\/script>
`;

const dir = resolve('out/.clear');
mkdirSync(dir, { recursive: true });

function shootWithGeom(W) {
	const p = join(dir, 'g' + W + '.html');
	writeFileSync(p, page(W, true).replace('</body>', GEOM + '</body>'), 'utf8');
	for (const exe of [EDGE, 'msedge', 'chrome']) {
		try {
			const dom = execFileSync(exe, [
				'--headless=new', '--disable-gpu', '--no-sandbox',
				'--user-data-dir=' + join(dir, 'p'),
				'--window-size=' + W + ',' + (H + 6) * PACKS.length,
				'--virtual-time-budget=1000', '--dump-dom',
				'file:///' + p.replace(/\\/g, '/')
			], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
			const m = /<title>G(\[[\s\S]*?\])<\/title>/.exec(dom);
			return m === null ? null : JSON.parse(m[1]);
		} catch (e) { /* next */ }
	}
	return null;
}

function shootMark(W) {
	const p = join(dir, 'm' + W + '.html');
	writeFileSync(p, page(W, false), 'utf8');
	const png = join(dir, 'm' + W + '.png');
	for (const exe of [EDGE, 'msedge', 'chrome']) {
		try {
			execFileSync(exe, [
				'--headless=new', '--disable-gpu', '--no-sandbox',
				'--user-data-dir=' + join(dir, 'p'),
				'--window-size=' + W + ',' + (H + 6) * PACKS.length,
				'--force-device-scale-factor=' + S, '--hide-scrollbars',
				'--screenshot=' + png, '--virtual-time-budget=900',
				'file:///' + p.replace(/\\/g, '/')
			], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
			return png;
		} catch (e) { /* next */ }
	}
	return null;
}

const rows = [];
for (const W of WIDTHS) {
	const geom = shootWithGeom(W);
	const png = shootMark(W);
	if (geom === null || png === null) { console.error('render failed at ' + W); continue; }
	const out = execFileSync(PY, ['-c', `
import json, sys
sys.path.insert(0, r"${resolve('tools').replace(/\\/g, '/')}")
from measure_bands import analyse
print(json.dumps(analyse(r"${png}", ${W}, ${PACKS.length}, True), ensure_ascii=False))
`], { encoding: 'utf8' });
	rows.push({ W, geom, marks: JSON.parse(out) });
}

// refuse to report on blanks
for (const r of rows) {
	for (let i = 0; i < PACKS.length; i += 1) {
		if (r.marks[i].ink < 20) { console.error('BLANK mark: ' + PACKS[i].name + ' at ' + r.W); process.exit(1); }
		if (r.geom[i].r - r.geom[i].l < 10) { console.error('BLANK name: ' + PACKS[i].name + ' at ' + r.W); process.exit(1); }
	}
}

console.log('name bands (DOM geometry, card px):');
for (const r of rows) {
	console.log('  ' + String(r.W).padEnd(5)
		+ r.geom.map((g, i) => PACKS[i].pf + ' ' + g.l + '-' + g.r).join('   '));
}
console.log('');
console.log('mark runs vs name band:');
let bad = 0;
for (const r of rows) {
	const cells = r.marks.map((m, i) => {
		const g = r.geom[i];
		let hit = 0;
		for (const [a, b] of m.runs) hit = Math.max(hit, Math.min(b, g.r) - Math.max(a, g.l));
		if (hit > 1) bad += 1;
		return (hit > 1 ? '✗ ' + hit.toFixed(1) : '✓').padEnd(9);
	});
	console.log('  ' + String(r.W).padEnd(5) + cells.join(''));
}
console.log('');
if (bad === 0) {
	console.log('OK — no mark enters the name band at any of these widths');
} else {
	console.log(bad + ' cell(s) overlap');
	for (const r of rows) {
		for (let i = 0; i < PACKS.length; i += 1) {
			console.log('  ' + r.W + ' ' + PACKS[i].pf + ' runs=' + JSON.stringify(r.marks[i].runs)
				+ ' name=' + JSON.stringify([r.geom[i].l, r.geom[i].r]));
		}
	}
}