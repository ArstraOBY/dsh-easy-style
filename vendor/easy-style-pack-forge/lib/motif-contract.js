// Motif contract and card geometry: the rules this session had to learn the hard way.
//
// Every check here exists because something broke without it:
//   · a mark drew nothing and every measurement said "0 overlap" (the rule was matched
//     by line instead of by brace, so its body was lost);
//   · a fixed-size layer stretched to the whole card because it had no width/height, so
//     `background-size: auto` had nothing to resolve against;
//   · the column count drifted from 6 to 5 to 4 as the grid changed, and every card-size
//     conclusion had to be redone.
//
// Exported so tools/selfcheck.mjs can call it; kept in its own module so the checks are
// readable next to the property they protect.
import { readFileSync } from 'node:fs';
import { drawMotif } from './motifs.js';

/**
 * @param {object} ctx
 * @param {string} ctx.root       framework directory
 * @param {(label: string, ok: boolean, detail?: string) => void} ctx.check
 */
export function motifContract({ root, check }) {
	const motifs = readFileSync(root + '/lib/motifs.js', 'utf8');
	const identity = readFileSync(root + '/lib/identity.js', 'utf8');
	const card = readFileSync(root + '/lib/card.js', 'utf8');

	// ── the three ways a motif may be painted ──
	//
	// stretch  fills the tile (a band that must touch both edges)
	// anchored sits at one edge at its natural size (a single mark)
	// paired   sits at both edges, one layer per side (mirrored marks)
	const hasStretch = /const stretch = \(cls, svg\)/.test(motifs);
	const hasAnchored = /const anchored = \(cls, svg, side\)/.test(motifs);
	const hasPaired = /const paired = \(cls, leftSvg, rightSvg\)/.test(motifs);

	check("a motif can stretch across the tile", hasStretch);
	check("a motif can anchor to one edge", hasAnchored);
	check("a motif can paint one layer per edge", hasPaired);

	// Only `stretch` may use `100% 100%`; a fixed layer must keep its aspect
	check("only the stretching layer uses background-size 100% 100%",
		(stretchUsesFullSize(motifs) && anchoredUsesAuto(motifs) && pairedUsesAuto(motifs)));

	// A fixed-size layer needs width/height on the SVG root, or `auto` has no basis.
	check("a fixed layer declares explicit width and height on the svg root",
		/const box = \(body, w, h\) =>[\s\S]{0,200}width="\$\{w\}" height="\$\{h\}"/.test(motifs));
	check("a fixed layer keeps its aspect ratio (no preserveAspectRatio=none)",
		!/const box = \(body, w, h\) =>[\s\S]{0,260}preserveAspectRatio="none"/.test(motifs));

	// The fixed-size builders must go through `box`, never `wrap`.
	for (const name of ['snowflakeSvg', 'wingSvg', 'chevronSvg', 'tristarSvg', 'signalSvg', 'lotusSvg', 'boneSvg', 'gourdSvg', 'noteSvg', 'bladeSvg', 'foxSvg', 'laurelSvg', 'starlightSvg', 'shieldSvg']) {
		const body = functionBody(motifs, name);
		check(name + ' builds a fixed-size layer', body !== null && /return box\(/.test(body)
			&& !/return wrap\(/.test(body));
	}

	// ── the closed list must contain every motif the switch handles ──
	const listed = [...(/export const MOTIFS = \[([\s\S]*?)\];/.exec(identity)?.[1] ?? '')
		.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
	const handled = [...motifs.matchAll(/case "([a-z-]+)":/g)].map((m) => m[1]);
	const unlisted = handled.filter((h) => !listed.includes(h));
	check("every handled motif is in the MOTIFS list", unlisted.length === 0,
		'unlisted: ' + unlisted.join(', '));

	// ── card.js must hand the motif its helpers, not half of them ──
	// A missing `lighten` throws inside the motif, which surfaces only AFTER the
	// contract check has already printed "passed".
	check("card.js passes every motif helper",
		/drawMotif\(spec\.identity\.motif, cls, pHex, \{ rgba: [A-Za-z]+, lighten \}\)/.test(card));

	// ── the mark must be reachable from the hub — i.e. something paints it ──
	check("a motif always emits at least one background declaration",
		/before: \[/.test(motifs) && /background-image/.test(motifs));

	// ── a fixed layer's coordinates must fit inside its declared box ──
	//
	// The bug this catches: the wing specs were rewritten for a 30-wide box while
	// `box(..., 16, 58)` still said 16. The right wing's x range 0..30 was clipped by a
	// viewBox of 0..16, so the mark rendered as a few stray diagonals and read as
	// "the wings are crooked". A stretched layer has no box and is exempt.
	const overflows = [];
	const helpers = { rgba: (hex, a) => "rgba(1,2,3," + a + ")", lighten: (h) => h };
	for (const name of listed) {
		let css = "";
		try { css = drawMotif(name, ".c", "#7fe3f0", helpers).before.join(" "); }
		catch (error) { overflows.push(name + " threw: " + error.message); continue; }
		const uri = /data:image\/svg\+xml,([^"\\]+)/.exec(css);
		if (uri === null) continue;          // a CSS-only motif
		const svg = decodeURIComponent(uri[1]);
		// the box size is on the ROOT element — not on `stroke-width` further down
		const root = /^<svg[^>]*>/.exec(svg);
		const bw = root === null ? null : /\bwidth="([\d.]+)"/.exec(root[0]);
		const bh = root === null ? null : /\bheight="([\d.]+)"/.exec(root[0]);
		if (bw === null) continue;           // stretched layer: no declared box
		const w = Number(bw[1]);
		const h = bh === null ? 0 : Number(bh[1]);
		const pairs = [];
		// path `d`: absolute commands only (our motifs use no relative ones)
		for (const dm of svg.matchAll(/ d="([^"]+)"/g)) {
			for (const seg of dm[1].split(/(?=[A-Za-z])/)) {
				const nums = seg.match(/-?\d+(?:\.\d+)?/g);
				if (nums === null) continue;
				const cmd = seg[0];
				if (["M", "L", "Q", "C", "S", "T"].includes(cmd)) {
					for (let i = 0; i + 1 < nums.length; i += 2) pairs.push([Number(nums[i]), Number(nums[i + 1])]);
				} else if (cmd === "A" && nums.length >= 7) {
					pairs.push([Number(nums[nums.length - 2]), Number(nums[nums.length - 1])]);
				}
			}
		}
		for (const lm of svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"/g)) {
			pairs.push([Number(lm[1]), Number(lm[2])], [Number(lm[3]), Number(lm[4])]);
		}
		for (const cm of svg.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([-\d.]+)"/g)) {
			const cx = Number(cm[1]), cy = Number(cm[2]), r = Number(cm[3]);
			pairs.push([cx - r, cy - r], [cx + r, cy + r]);
		}
		// polygon points are comma-separated: `x,y x,y …`
		for (const pm of svg.matchAll(/points="([^"]+)"/g)) {
			const nums = pm[1].trim().split(/[,\s]+/).map(Number).filter((v) => Number.isFinite(v));
			for (let i = 0; i + 1 < nums.length; i += 2) pairs.push([nums[i], nums[i + 1]]);
		}
		if (pairs.length === 0) continue;
		const maxX = Math.max(...pairs.map((p) => p[0]));
		const maxY = Math.max(...pairs.map((p) => p[1]));
		if (maxX > w + 0.01 || maxY > h + 0.01) {
			overflows.push(name + " max (" + maxX.toFixed(1) + ", " + maxY.toFixed(1)
				+ ") > box " + w + "x" + h);
		}
	}
	check("a fixed layer's coordinates fit inside its declared box",
		overflows.length === 0, overflows.join("; "));

	return { listed, handled };
}

function stretchUsesFullSize(src) {
	const body = functionBody(src, 'stretch');
	return body !== null && /background-size: 100% 100%/.test(body);
}

function anchoredUsesAuto(src) {
	const body = functionBody(src, 'anchored');
	return body !== null && /background-size: auto 100%/.test(body);
}

function pairedUsesAuto(src) {
	const body = functionBody(src, 'paired');
	return body !== null && /background-size: auto 100%, auto 100%/.test(body);
}

/** The brace-balanced body of `const name = (…) => {…}` or `function name(…) {…}`. */
function functionBody(src, name) {
	let at = src.indexOf('function ' + name + '(');
	if (at === -1) at = src.indexOf('const ' + name + ' = ');
	if (at === -1) return null;
	const open = src.indexOf('{', at);
	if (open === -1) return null;
	let depth = 0;
	for (let i = open; i < src.length; i += 1) {
		if (src[i] === '{') depth += 1;
		else if (src[i] === '}') {
			depth -= 1;
			if (depth === 0) return src.slice(open, i + 1);
		}
	}
	return null;
}