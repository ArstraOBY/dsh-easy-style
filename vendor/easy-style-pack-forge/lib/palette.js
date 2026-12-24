// Colour layer for the forge.
//
// A spec declares the smallest honest description of a look — an ink, an
// accent, a few named roles — and this module derives the full token set the
// hub expects, with real WCAG math so the framework can tell an author that a
// palette will not read *before* it ships. Both shipped packs are reproducible
// from here: 清宵's 14 skeleton overrides and 赛博朋克's are the same
// derivation with different seeds.

// ── colour math ────────────────────────────────────────────────────────

export function parseHex(value) {
	const text = String(value).trim();
	const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(text);
	if (short !== null) {
		return { r: parseInt(short[1] + short[1], 16), g: parseInt(short[2] + short[2], 16), b: parseInt(short[3] + short[3], 16) };
	}
	const full = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text);
	if (full !== null) {
		return { r: parseInt(full[1], 16), g: parseInt(full[2], 16), b: parseInt(full[3], 16) };
	}
	throw new Error("not a hex colour: " + value);
}

export function toHex(rgb) {
	const part = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
	return "#" + part(rgb.r) + part(rgb.g) + part(rgb.b);
}

export function toRgba(value, alpha) {
	const rgb = parseHex(value);
	const a = Math.max(0, Math.min(1, alpha));
	// Four decimals is what both shipped packs print, and it keeps the emitted
	// sheet byte-stable across runs.
	return "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + "," + Number(a.toFixed(4)) + ")";
}

export function mix(a, b, t) {
	const one = parseHex(a);
	const two = parseHex(b);
	const k = Math.max(0, Math.min(1, t));
	return toHex({ r: one.r + (two.r - one.r) * k, g: one.g + (two.g - one.g) * k, b: one.b + (two.b - one.b) * k });
}

export function lighten(value, t) { return mix(value, "#ffffff", t); }
export function darken(value, t) { return mix(value, "#000000", t); }

// WCAG 2.x relative luminance. sRGB is de-gamma'd first; skipping that step is
// the usual way a hand-rolled contrast number comes out optimistic.
function channel(value) {
	const c = value / 255;
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function luminance(value) {
	const rgb = parseHex(value);
	return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrast(a, b) {
	const one = luminance(a);
	const two = luminance(b);
	const hi = Math.max(one, two);
	const lo = Math.min(one, two);
	return (hi + 0.05) / (lo + 0.05);
}

// Flatten a translucent paint onto an opaque backdrop, so a `rgba()` overlay can
// be judged with the same math as a solid colour.
export function flatten(fg, alpha, bg) {
	const one = parseHex(fg);
	const two = parseHex(bg);
	const k = Math.max(0, Math.min(1, alpha));
	return toHex({
		r: one.r * k + two.r * (1 - k),
		g: one.g * k + two.g * (1 - k),
		b: one.b * k + two.b * (1 - k)
	});
}

// Move a colour along its own HSL lightness until its WCAG relative luminance
// reaches `target`, keeping the hue and saturation. Used where a text colour
// must read at a fixed brightness across every pack: code text at 0.8, the
// empty-state line at 0.4.
export function withLuminance(value, target) {
	const rgb = parseHex(value);
	const r = rgb.r / 255;
	const g = rgb.g / 255;
	const b = rgb.b / 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l0 = (max + min) / 2;
	let h = 0;
	let s = 0;
	if (max !== min) {
		const d = max - min;
		s = l0 > 0.5 ? d / (2 - max - min) : d / (max + min);
		if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
		else if (max === g) h = ((b - r) / d + 2) / 6;
		else h = ((r - g) / d + 4) / 6;
	}
	const hue2rgb = (p, q, t) => {
		let u = t;
		if (u < 0) u += 1;
		if (u > 1) u -= 1;
		if (u < 1 / 6) return p + (q - p) * 6 * u;
		if (u < 1 / 2) return q;
		if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
		return p;
	};
	const fromHsl = (hh, ss, ll) => {
		if (ss === 0) return toHex({ r: ll * 255, g: ll * 255, b: ll * 255 });
		const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
		const p = 2 * ll - q;
		return toHex({
			r: hue2rgb(p, q, hh + 1 / 3) * 255,
			g: hue2rgb(p, q, hh) * 255,
			b: hue2rgb(p, q, hh - 1 / 3) * 255
		});
	};
	let best = null;
	for (let i = 0; i <= 1000; i++) {
		const hex = fromHsl(h, s, i / 1000);
		const diff = Math.abs(luminance(hex) - target);
		if (best === null || diff < best.diff) best = { hex, diff };
	}
	return best.hex;
}

// ── role resolution ────────────────────────────────────────────────────

// The five slots the effect generators reach for. A spec may name them
// anything (清宵 calls `primary` "cyan", 赛博朋克 calls its `secondary`
// "yellow") — the generator only ever asks for the *slot*, and emits
// `var(--easy-<name>)` so each pack keeps its own vocabulary.
const ROLE_ORDER = ["primary", "secondary", "tertiary", "quaternary", "highlight"];

export function resolveRoles(palette, declaredRoles) {
	const declared = declaredRoles === undefined || declaredRoles === null ? {} : declaredRoles;
	const out = {};
	for (const slot of ROLE_ORDER) {
		const entry = declared[slot];
		if (entry !== undefined && entry !== null) {
			out[slot] = { name: String(entry.name), hex: String(entry.hex) };
			continue;
		}
		// Defaults so a thin spec still produces a complete pack: primary is the
		// skeleton accent, secondary the skeleton's third accent, and the rest
		// step away from the accent so a rule never falls back to a literal.
		if (slot === "primary") out[slot] = { name: "primary", hex: palette.accent };
		else if (slot === "secondary") out[slot] = { name: "secondary", hex: palette.accent3 };
		else if (slot === "tertiary") out[slot] = { name: "tertiary", hex: lighten(palette.accent3, 0.25) };
		else if (slot === "quaternary") out[slot] = { name: "quaternary", hex: mix(palette.accent, palette.accent3, 0.5) };
		else out[slot] = { name: "highlight", hex: lighten(palette.accent, 0.3) };
	}
	return out;
}

export function roleVar(roles, slot) {
	const entry = roles[slot] === undefined ? roles.primary : roles[slot];
	return "var(--easy-" + entry.name + ")";
}

export function roleHex(roles, slot) {
	const entry = roles[slot] === undefined ? roles.primary : roles[slot];
	return entry.hex;
}

// ── the skeleton derivation ────────────────────────────────────────────

// `SKELETON_TOKENS` in lib/client.js is the contract: the hub draws every one
// of its own rules with these, so a pack that states them re-inks the whole
// console without touching a single hub rule. Both shipped packs override the
// same 14 — every skeleton token except the five `zoom-*` ones, which the hub
// writes from its sliders and a pack must leave alone.
export const PACK_OWNED_TOKENS = [
	"--easy-ink", "--easy-panel", "--easy-panel-2",
	"--easy-line", "--easy-line-strong",
	"--easy-fill-1", "--easy-fill-2",
	"--easy-danger",
	"--easy-accent", "--easy-accent-3",
	"--easy-text", "--easy-text-dim", "--easy-paper",
	"--easy-mono"
];

export function deriveSkeleton(palette, roles) {
	const primary = roleHex(roles, "primary");
	const ink = palette.ink;
	return {
		"--easy-ink": ink,
		"--easy-panel": toRgba(ink, 0.72),
		"--easy-panel-2": toRgba(darken(ink, 0.35), 0.94),
		"--easy-line": toRgba(primary, 0.20),
		"--easy-line-strong": toRgba(primary, 0.42),
		"--easy-fill-1": toRgba(primary, 0.06),
		"--easy-fill-2": toRgba(primary, 0.14),
		"--easy-danger": palette.danger,
		"--easy-accent": palette.accent,
		"--easy-accent-3": palette.accent3,
		"--easy-text": palette.text,
		"--easy-text-dim": palette.textDim,
		"--easy-paper": palette.paper,
		"--easy-mono": palette.mono
	};
}

// ── the readability audit ──────────────────────────────────────────────

// Not a gate on taste — a report. Both shipped packs deliberately ship a
// colour that fails on white (清宵's #c8ecdf and 赛博朋克's #fce300 both sit at
// about 1.2:1 against it), and that is a documented, chosen trade: each pack
// also ships 锁定墨色, so the failing combination only appears if a user
// unlocks the scheme. The audit names those pairs instead of hiding them.
export function auditPalette(palette, roles) {
	const out = [];
	const ink = palette.ink;
	const add = (label, fg, bg, floor, note) => {
		const ratio = contrast(fg, bg);
		out.push({ label, fg, bg, ratio: Number(ratio.toFixed(2)), floor, pass: ratio >= floor, note });
	};

	// Body text on the pack's own ink. 4.5 is the WCAG AA floor for body copy.
	add("正文 text / ink", palette.text, ink, 4.5, "界面正文");
	add("次级文字 text-dim / ink", palette.textDim, ink, 3.0, "说明与占位，AA 大字号门槛");
	add("骨架强调 accent / ink", palette.accent, ink, 3.0, "百分比、计数、标签");

	// The primary button flips the pair: ink text on a filled primary.
	add("主按钮 ink / primary", ink, roleHex(roles, "primary"), 4.5, "玉底墨字、黄底黑字");
	// Section headings carry a glow rather than a fill; they still need to read.
	add("标题 primary / ink", roleHex(roles, "primary"), ink, 3.0, "h1/h2 着色");

	// The known trade: pack colours over the host's light theme.
	const light = palette.paper;
	add("主按钮色 / paper（浅色）", roleHex(roles, "primary"), light, 3.0,
		"仅在用户解锁墨色锁并切浅色主题时出现；两包均为此保留锁定");
	add("次级角色 / paper（浅色）", roleHex(roles, "secondary"), light, 3.0,
		"同上；1.2:1 一档是两包已知并接受的代价");
	return out;
}
