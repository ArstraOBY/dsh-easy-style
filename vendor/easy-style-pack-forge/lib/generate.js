// The generator: spec → the identity layer of a pack.
//
// Output is a list of *segments*, not a string, because a pack's stylesheet has
// two consumers:
//
//   · `renderSource(segments)` — JS source lines for the chunk. Every selector
//     goes through `g(key, selector)`, which is the hub's `api.guard`, so the
//     switch for that key takes effect instantly and two packs can never
//     collide on a class name.
//   · `renderCss(segments, g)` — the flat CSS, used by the contract checker and
//     by `--dump-css`. It renders the same segments through a stub `g`, which is
//     what lets the check inspect the *final* sheet instead of grepping source.
//
// Keeping one representation for both is what stops the two from drifting: a
// rule that exists in the sheet necessarily exists in the chunk.
//
// Design rules, each one learned from a defect a shipped pack already paid for:
//
//   1. Every selector goes through `g`. No exceptions — a bare selector paints
//      regardless of its switch, which reads as "the switch does nothing".
//   2. The top-edge paint lives on `#root`, never on the shell frame: on Windows
//      the host owns `.frame::before` for its caption row, and a second
//      `::before` on the same element replaces it (the title bar loses its
//      background). `probe-sweep.mjs` guards this.
//   3. The plate is painted through `api.plate()`, never as a body background:
//      with a transparent `<html>` — which the wallpaper plugin requires — a
//      body background propagates to the canvas and lands *behind* the
//      wallpaper element, so the plate is invisible while a wallpaper is on.
//   4. No pack rule hardcodes a `--dsw-alias-*` override. That is how a theme
//      fights other UI plugins.
//   5. Scrollbars are scoped to the shell frame, never to `*`: a universal rule
//      also reaches DSH's own dialogs, where an 8px thumb in a narrow nav reads
//      as a stray dot.
//   6. Character colours are always `var(--easy-*)`. A hex literal inside a rule
//      is exactly how 赛博朋克's palette drifted (#fcee0a against a #fce300
//      token). Hexes appear only where an alpha is computed — `rgba()` needs
//      channels, and a token cannot be interpolated into one.
//   7. Packs ignore `prefers-reduced-motion`: no reduction block is emitted, so
//      every effect is shown in every motion-preference state.

import { toRgba, lighten, darken, roleHex, withLuminance } from "./palette.js";
import { TEMPO_MS } from "./spec.js";
import { blockShape } from "./shapes.js";

// `[class*='_frame']` is a substring match and this DSH build ships eleven
// distinct `_frame` classes. `_sidebarCol` exists exactly once, only inside the
// shell frame, so `:has()` pins the frame down without hardcoding the hash.
export const SHELL_FRAME = "[class*='_frame']:has(> [class*='_sidebarCol'])";

// A six-corner cut. Every cut in a pack uses the same shape, so a pack that cuts
// its corners cuts them the same way everywhere.
export function cut(size) {
	return "polygon(" + size + "px 0, 100% 0, 100% calc(100% - " + size + "px), calc(100% - " + size + "px) 100%, 0 100%, 0 " + size + "px)";
}

// ── segment constructors ───────────────────────────────────────────────

const raw = (line) => ({ kind: "raw", line });

// A scoped block with no switch: the pack's own identity (palette, rim). The
// hub's `data-easy-pack` scope already removes it on unmount, so a switch here
// would be a control with nothing to turn off.
function rawBlock(selector, body) {
	return { kind: "rawBlock", selector, body };
}

// A guarded rule: `selector` may hold a comma list, and the hub's `guard`
// prefixes every branch, so one `g()` call covers a multi-selector rule.
function guarded(key, selector, body) {
	return { kind: "rule", key, selector, body: Array.isArray(body) ? body : [body] };
}

// A guarded rule whose selector has no body of its own (a lone declaration).
function decl(key, selector, line) {
	return { kind: "rule", key, selector, body: [line] };
}

// ── renderers ──────────────────────────────────────────────────────────

export function renderCss(segments, g) {
	const out = [];
	for (const segment of segments) {
		if (segment.kind === "raw") { out.push(segment.line); continue; }
		if (segment.kind === "rawBlock") {
			out.push(segment.selector + " {");
			for (const line of segment.body) out.push("  " + line);
			out.push("}");
			continue;
		}
		out.push(g(segment.key, segment.selector) + " {");
		for (const line of segment.body) out.push("  " + line);
		out.push("}");
	}
	return out.join("\n");
}

// The chunk's `identityCss(g)` body: an array literal of JS expressions. Guarded
// rules become `g("key", "selector") + " {"` … `"}"` so the whole sheet is built
// at mount time through the live API.
export function renderSource(segments) {
	const out = [];
	for (const segment of segments) {
		if (segment.kind === "raw") { out.push(js(segment.line)); continue; }
		if (segment.kind === "rawBlock") {
			out.push(js(segment.selector + " {"));
			for (const line of segment.body) out.push(js("  " + line));
			out.push(js("}"));
			continue;
		}
		out.push('g(' + js(segment.key) + ", " + js(segment.selector) + ') + " {"');
		for (const line of segment.body) out.push(js("  " + line));
		out.push('"}"');
	}
	return out;
}

// ── the identity layer ─────────────────────────────────────────────────

export function generateSegments(spec, roles) {
	const D = spec.design;
	const T = TEMPO_MS[D.tempo];
	const K = spec.keys;
	// The strength of the two radial washes on the portalled surfaces.
	//
	// 0.16 is what 清宵 and 冰皇 use. 赛博朋克 runs at 0.06 — a third of it — because
	// neon at full strength smears into a coloured haze behind small text. That
	// ratio is a design judgement, not something a formula can derive from the
	// palette, so it is declared per pack rather than computed.
	const glow = spec.surfaceGlow === undefined ? 0.16 : spec.surfaceGlow;
	const scope = 'body[data-easy-pack="' + spec.id + '"]';
	// `@keyframes` names are global to the document, so every one of them carries
	// this pack's prefix — two packs must never define the same animation name.
	// `@keyframes` names are global to the document, so every one of them carries
	// this pack's prefix — two packs must never define the same animation name.
	// One table holds both the definition and every reference, so they cannot
	// disagree.
	const A = {
		sweep: spec.prefix + "Sweep",
		logoBreath: spec.prefix + "LogoBreath",
		logoGlitch: spec.prefix + "LogoGlitch",
		hoverSweep: spec.prefix + "HoverSweep",
		hoverScan: spec.prefix + "HoverScan",
		button: spec.prefix + "Breath",
		spin: spec.prefix + "Spin",
		blink: spec.prefix + "Blink",
		bar: spec.prefix + "Qi",
		hintSheen: spec.prefix + "HintSheen",
		toastIn: spec.prefix + "ToastIn",
		pupil: spec.prefix + "Pupil",
		diamond: spec.prefix + "Diamond",
		glance: spec.prefix + "Glance",
		focusScan: spec.prefix + "FocusScan",
		sunrise: spec.prefix + "Sunrise",
		blush: spec.prefix + "Blush",
		focusTrail: spec.prefix + "FocusTrail"
	};
	const F = A;
	// Durations in seconds, which is how a hand-written sheet states them and what
	// keeps the emitted CSS diffable against one.
	const sec = (ms) => Number((ms / 1000).toFixed(3)) + "s";

	// Variable names, never hexes, for anything that lands in a `color:` or
	// `background:` declaration.
	const V = {
		primary: "var(--easy-" + roles.primary.name + ")",
		secondary: "var(--easy-" + roles.secondary.name + ")",
		tertiary: "var(--easy-" + roles.tertiary.name + ")",
		quaternary: "var(--easy-" + roles.quaternary.name + ")",
		highlight: "var(--easy-" + roles.highlight.name + ")",
		danger: "var(--easy-danger-strong)"
	};
	// Hexes for alpha math only.
	const H = {
		primary: roles.primary.hex,
		secondary: roles.secondary.hex,
		tertiary: roles.tertiary.hex,
		quaternary: roles.quaternary.hex,
		highlight: roles.highlight.hex
	};
	// Derived-step variables, so no rule needs a literal.
	const P = {
		lt: "var(--easy-" + roles.primary.name + "-lt)",
		lt2: "var(--easy-" + roles.primary.name + "-lt2)",
		dk: "var(--easy-" + roles.primary.name + "-dk)",
		dk2: "var(--easy-" + roles.primary.name + "-dk2)",
		sDk: "var(--easy-" + roles.secondary.name + "-dk)",
		well: "var(--easy-well)",
		well2: "var(--easy-well-2)",
		danger: "var(--easy-danger-strong)"
	};
	const ink = spec.palette.ink;
	// Opt-in treatments declared by the spec (`freeze`, `crack`, `corner`,
	// `lattice`). Defined once here so every generator sees the same list; an
	// empty array when the spec asks for none, which keeps every existing pack
	// byte-identical.
	const extras = D.extras === undefined ? [] : D.extras;

	// One context object rather than a nine-argument signature: every effect
	// generator needs the same handful of things, and a positional list this long
	// is how a slot ends up receiving the wrong variable.
	const ctx = { D, T, K, H, V, P, F, sec, ink, spec, scope, extras };

	const S = [];
	const add = (...items) => { for (const item of items) S.push(item); };

	// ══ palette ════════════════════════════════════════════════════════
	// The hub's token skeleton, re-inked for this character.
	const palette = [
		"--easy-ink: " + ink + ";",
		"--easy-" + roles.primary.name + ": " + H.primary + "; --easy-" + roles.secondary.name + ": " + H.secondary + ";",
		"--easy-" + roles.tertiary.name + ": " + H.tertiary + "; --easy-" + roles.quaternary.name + ": " + H.quaternary + ";",
		"--easy-" + roles.highlight.name + ": " + H.highlight + ";",
		// `--easy-cyan` is the hub-era name for "the pack's leading colour", and a
		// handful of rules across the plugin still reference it. It is declared as
		// an alias of the role token rather than a second copy of the value: a
		// duplicate literal is exactly how two names for one colour drift apart.
		...(roles.primary.name === "cyan" ? [] : ["--easy-cyan: var(--easy-" + roles.primary.name + ");"]),
		// Derived steps. A rule that needs "the primary, one notch lighter" cannot
		// compute it from a token, so the pack states the step once here instead of
		// dropping a hex into the rule — which is how a palette drifts.
		"--easy-" + roles.primary.name + "-lt: " + lighten(H.primary, 0.10) + ";",
		"--easy-" + roles.primary.name + "-lt2: " + lighten(H.primary, 0.15) + ";",
		"--easy-" + roles.primary.name + "-dk: " + darken(H.primary, 0.55) + ";",
		"--easy-" + roles.primary.name + "-dk2: " + darken(H.primary, 0.92) + ";",
		"--easy-" + roles.secondary.name + "-dk: " + darken(H.secondary, 0.75) + ";",
		"--easy-well: " + darken(ink, 0.25) + ";",
		"--easy-well-2: " + darken(ink, 0.2) + ";",
		// Two text colours whose brightness is fixed across every pack, so code
		// and the empty-state line read the same on any character's palette.
		// The hue stays the pack's own; only the lightness moves until the WCAG
		// relative luminance lands on the target.
		"--easy-code-ink: " + withLuminance(H.tertiary, 0.5) + ";",
		"--easy-empty-ink: " + withLuminance(H.primary, 0.25) + ";",
		"--easy-danger-strong: " + spec.palette.danger + ";",
		"--easy-text: " + spec.palette.text + "; --easy-text-dim: " + spec.palette.textDim + "; --easy-paper: " + spec.palette.paper + ";",
		"--easy-line: " + toRgba(H.primary, 0.20) + "; --easy-line-strong: " + toRgba(H.primary, 0.42) + ";",
		"--easy-accent: " + spec.palette.accent + "; --easy-accent-3: " + spec.palette.accent3 + ";",
		"--easy-panel: " + toRgba(ink, 0.72) + "; --easy-panel-2: " + toRgba(darken(ink, 0.35), 0.94) + ";",
		// The remaining skeleton tokens default to DSH's semantic colours. A pack
		// that left them alone would mix a neutral fill and a stock error red into
		// an otherwise re-inked console, so they are stated — this is what makes a
		// pack self-sufficient.
		"--easy-fill-1: " + toRgba(H.primary, 0.06) + "; --easy-fill-2: " + toRgba(H.primary, 0.14) + ";",
		"--easy-danger: " + spec.palette.danger + ";",
		"--easy-mono: " + spec.palette.mono + ";",
		"--easy-display: " + spec.displayStack + ";",
		// ── fixed-strength surface plates for the portalled surfaces ──
		//
		// The settings dialog, account menu, host tooltips and the
		// workspace/session HoverCard are portals: they sit outside the shell
		// frame, so the full-screen plate layer never shows through them. The
		// hub paints their bodies from these three variables and falls back to
		// the host's grey when they are absent. The hub owns the HoverCard
		// rule; every generated pack supplies the same three variables, so a
		// new pack inherits the fixed 100% opaque card without per-pack rules.
		//
		// That fallback is why a pack without them looks "off": everything else wears
		// the pack's colours and these two surfaces stay stock grey.
		//
		// The geometry is the same for every pack — measured across the three shipped
		// ones, only the two radial alphas ever differed (赛博朋克 runs them at a third
		// of the others' strength, because neon needs restraint). So the shape lives
		// here and the strength is `surfaceGlow`, a per-pack number.
		"--easy-surface-base: " + ink + ";",
		"--easy-surface-plate: radial-gradient(120% 70% at 12% 0%, " + toRgba(H.primary, glow)
			+ ", transparent 62%), radial-gradient(90% 60% at 88% 100%, " + toRgba(H.secondary, glow * 0.625)
			+ ", transparent 60%), linear-gradient(180deg, " + toRgba(darken(ink, 0.12), 0.97)
			+ ", " + toRgba(ink, 0.99) + " 70%, " + ink + ");",
		"--easy-surface-menu-plate: radial-gradient(130% 90% at 10% 0%, " + toRgba(H.primary, glow * 1.5)
			+ ", transparent 66%), radial-gradient(105% 85% at 92% 100%, " + toRgba(H.secondary, glow)
			+ ", transparent 64%), linear-gradient(180deg, " + toRgba(darken(ink, 0.12), 0.985)
			+ ", " + ink + " 80%);"
	];
	// A palette block is not gated by a switch: it *is* the pack, and the hub's
	// `data-easy-pack` scope already removes it on unmount.
	add(rawBlock(scope, palette));

	// ══ signature rim ══════════════════════════════════════════════════
	// The one hairline that follows the character without painting over the
	// host's own tokens. Scoped to the shell frame for the same reason as the top
	// edge — a substring match would draw a rim around every nested panel.
	add(rawBlock(scope + " " + SHELL_FRAME, ["box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.10) + ";"]));

	// ══ plate ══════════════════════════════════════════════════════════
	// `#root` stays transparent so the host's own fill cannot cover the shared
	// plate layer. The gradient itself comes from `mount()` at runtime, so the
	// opacity slider drives it continuously.
	add(decl(K.plate, "#root", "background: transparent !important;"));

	// ══ scrollbar / selection ══════════════════════════════════════════
	add(decl(K.scrollbar, "[class*='_frame'] ::-webkit-scrollbar", "width: 8px; height: 8px;"));
	add(decl(K.scrollbar, "[class*='_frame'] ::-webkit-scrollbar-track", "background: transparent;"));
	add(decl(K.scrollbar, "[class*='_frame'] ::-webkit-scrollbar-thumb",
		"background: " + toRgba(H.primary, 0.24) + "; border-radius: 0;"));
	add(decl(K.scrollbar, "[class*='_frame'] ::-webkit-scrollbar-thumb:hover",
		"background: " + toRgba(H.primary, 0.46) + ";"));
	add(decl(K.scrollbar, "::selection", "background: " + toRgba(H.primary, 0.28) + "; color: #ffffff;"));
	add(decl(K.scrollbar, "input[type='checkbox'], input[type='radio']", "accent-color: " + V.primary + ";"));

	// ══ focus ring ═════════════════════════════════════════════════════
	// A *replacement*, not a stack. `[aria-invalid]` is left to the host: a red
	// error ring is information, and painting the pack's colour over it hides it.
	//
	// `corner` swaps the 4px halo for four hairline corner ticks drawn as
	// background layers. It is the same "locked" signal, said in the pack's own
	// bracket vocabulary rather than in a glow — and it costs no extra node.
	// `focusFx` decides how focus is announced. Three ways to say the same thing:
	//
	//   `corner`    four hairline ticks drawn as background layers — framing, quiet,
	//               and it costs no extra node. (Also reachable as extras.corner.)
	//   `underline` a band along the bottom edge — directional, like a footlight;
	//               the control reads as standing on a lit strip.
	//   `halo`      a soft ring around the whole control — luminous, the default
	//               look most packs already have.
	//
	// `extras.corner` still works: it predates this axis and a spec that sets it
	// must keep producing what it produced before.
	const focusCorner = D.focusFx === "corner" || extras.includes("corner");
	if (focusCorner) {
		const tick = "linear-gradient(" + toRgba(H.primary, 0.85) + ", " + toRgba(H.primary, 0.85) + ")";
		add(guarded(K.focusRing, ":focus-visible:not([aria-invalid])", [
			"outline: none !important;",
			"box-shadow: none !important;",
			"background-image: " + [tick, tick, tick, tick, tick, tick, tick, tick].join(", ") + " !important;",
			"background-repeat: no-repeat !important;",
			"background-size: 7px 1px, 1px 7px, 7px 1px, 1px 7px, 7px 1px, 1px 7px, 7px 1px, 1px 7px !important;",
			"background-position: 0 0, 0 0, 100% 0, 100% 0, 0 100%, 0 100%, 100% 100%, 100% 100% !important;"
		]));
	} else if (D.focusFx === "trail") {
		// "呼吸流光晕": a static 1px ring + outer halo cycling gold -> ivory -> cyan.
		S.push(raw("@keyframes " + F.focusTrail + " {"));
		S.push(raw("  0%, 100% { box-shadow: 0 0 0 1px " + toRgba(H.primary, 0.55) + ", 0 0 16px " + toRgba(H.primary, 0.28) + ", 0 0 26px " + toRgba(H.secondary, 0.20) + "; }"));
		S.push(raw("  33% { box-shadow: 0 0 0 1px " + toRgba(H.highlight, 0.75) + ", 0 0 18px " + toRgba(H.highlight, 0.30) + ", 0 0 26px " + toRgba(H.primary, 0.18) + "; }"));
		S.push(raw("  66% { box-shadow: 0 0 0 1px " + toRgba(H.secondary, 0.70) + ", 0 0 18px " + toRgba(H.secondary, 0.30) + ", 0 0 26px " + toRgba(H.primary, 0.10) + "; }"));
		S.push(raw("}"));
		add(guarded(K.focusRing, ":focus-visible:not([aria-invalid])", [
			"outline: none !important;",
			"box-shadow: 0 0 0 1px " + toRgba(H.primary, 0.55) + ", 0 0 16px " + toRgba(H.primary, 0.28) + ", 0 0 26px " + toRgba(H.secondary, 0.20) + ";",
			"animation: " + F.focusTrail + " 2.4s ease-in-out infinite;"
		]));
		// The composer editor is a contenteditable inside a clipping scrollport
		// (.scroll has overflow-y:auto), so its own box-shadow is cut away.
		// Paint the same glow on the visible composer card while the editor has focus.
		add(guarded(K.focusRing, "[data-composer-seat] [class*='_card']:has([contenteditable]:focus-visible)", [
			"box-shadow: 0 0 0 1px " + toRgba(H.primary, 0.55) + ", 0 0 16px " + toRgba(H.primary, 0.28) + ", 0 0 26px " + toRgba(H.secondary, 0.20) + ";",
			"animation: " + F.focusTrail + " 2.4s ease-in-out infinite;"
		]));
	} else if (D.focusFx === "ring") {
		S.push(raw("@keyframes " + F.focusTrail + "Ring {"));
		S.push(raw("  0% { box-shadow: 0 0 0 0 " + toRgba(H.primary, 0.55) + ", 0 0 0 1px " + V.primary + "; }"));
		S.push(raw("  100% { box-shadow: 0 0 0 14px " + toRgba(H.primary, 0) + ", 0 0 0 1px " + V.primary + "; }"));
		S.push(raw("}"));
		add(guarded(K.focusRing, ":focus-visible:not([aria-invalid])", [
			"outline: none !important;",
			"box-shadow: 0 0 0 1px " + V.primary + ", 0 0 10px " + toRgba(H.primary, 0.30) + " !important;",
			"animation: " + F.focusTrail + "Ring 0.6s ease-out 1;"
		]));
	} else if (D.focusFx === "underline") {
		// Two layers on one element: a transparent fill that reserves the box, and a
		// 2px band pinned to the bottom. `background-size` and `-position` are listed
		// in the same order as `background-image`, which is the only way CSS pairs
		// them.
		const band = "linear-gradient(90deg, transparent, " + toRgba(H.primary, 0.9) + " 30%, "
			+ toRgba(H.highlight, 0.95) + " 70%, transparent)";
		add(guarded(K.focusRing, ":focus-visible:not([aria-invalid])", [
			"outline: none !important;",
			"box-shadow: 0 0 0 1px " + toRgba(H.primary, 0.22) + " !important;",
			"background-image: " + band + " !important;",
			"background-repeat: no-repeat !important;",
			"background-size: 100% 2px !important;",
			"background-position: 0 100% !important;"
		]));
	} else {
		add(guarded(K.focusRing, ":focus-visible:not([aria-invalid])", [
			"outline: none !important;",
			"box-shadow: 0 0 0 1px " + V.primary + ", 0 0 0 4px " + toRgba(H.primary, 0.16) + ";"
		]));
	}

	// ══ top edge ═══════════════════════════════════════════════════════
	add(...topEdge(ctx, K.topEdge));
	if (extras.includes("skylight")) {
		add(guarded(K.topEdge, "[class*='_centerCol']", [
			"background-image: linear-gradient(118deg, " + toRgba(H.primary, 0.10) + " 0%, transparent 34%, transparent 70%, " + toRgba(H.secondary, 0.06) + " 100%);"
		]));
	}
	if (extras.includes("cloud")) {
		S.push(raw("@keyframes " + F.sweep + "Cloud {"));
		S.push(raw("  0%, 100% { transform: translateX(-6%); }"));
		S.push(raw("  50% { transform: translateX(6%); }"));
		S.push(raw("}"));
		add(guarded(K.topEdge, "#root::after", [
			'content: ""; position: fixed; left: 0; right: 0; top: 0; height: 26vh; pointer-events: none; z-index: 1;',
			"background-image: radial-gradient(46% 72% at 22% 30%, " + toRgba(H.primary, 0.06) + ", transparent 70%), radial-gradient(36% 60% at 72% 24%, " + toRgba(H.secondary, 0.05) + ", transparent 70%);",
			"background-repeat: no-repeat;",
			"animation: " + F.sweep + "Cloud 26s ease-in-out infinite;"
		]));
	}

	// ══ headings ═══════════════════════════════════════════════════════
	// `light` changes what the glow *is*, and it is the axis that separates a
	// "luminous" character from a "crystalline" one at a glance:
	//   glow  a wide soft halo — the type looks backlit
	//   frost a tight bright core with no wide bloom — the type looks engraved
	//   flat  no shadow at all — the type is simply coloured
	add(guarded(K.headingGlow, "h1, h2", D.light === "flat"
		? "letter-spacing: 0.02em;"
		: D.light === "frost"
			? "text-shadow: 0 0 2px " + toRgba(H.highlight, 0.55) + ", 0 0 1px " + toRgba(H.primary, 0.70) + ";"
			: D.light === "rim" ? "text-shadow: 0 0 1px " + toRgba(H.highlight, 0.6) + ", 0 0 8px " + toRgba(H.secondary, 0.25) + ";" : D.light === "sharp" ? "text-shadow: 0 0 1px " + toRgba(H.highlight, 0.85) + ", 0 0 8px " + toRgba(H.primary, 0.35) + ";" : "text-shadow: 0 0 12px " + toRgba(H.primary, 0.28) + ", 0 0 28px " + toRgba(H.secondary, 0.14) + ";"));

	// ══ logo ═══════════════════════════════════════════════════════════
	add(...logo(ctx, K.logo));

	// ══ sidebar rows ═══════════════════════════════════════════════════
	add(...rows(ctx));

	// ══ sidebar chrome ═════════════════════════════════════════════════
	add(decl(K.sidebarChrome, "[class*='_sidebarCol']", "box-shadow: inset -1px 0 0 " + toRgba(H.primary, 0.10) + ";"));
	add(decl(K.sidebarChrome, "[class*='_sidebarCol'] [class*='footArea']",
		"border-top: 1px solid " + toRgba(H.secondary, 0.30) + ";"));
	add(decl(K.sidebarChrome, "[class*='_sidebarCol'] svg", "color: " + V.primary + ";"));

	// ══ composer ═══════════════════════════════════════════════════════
	// `[data-composer-seat]` is the real attribute. `_composerSeat` is only a
	// function name inside the host's own source, so a rule keyed on it matches
	// nothing — a defect both shipped packs carried once.
	add(guarded(K.composer, "[data-composer-seat] textarea, [class*='_centerCol'] textarea", [
		"background: transparent !important;",
		"caret-color: " + V.primary + " !important;",
		"color: var(--easy-text);"
	]));
	add(guarded(K.composer, "[data-composer-seat] [class*='_card']",
		"transition: border-color .18s, box-shadow .18s;"));
	// `corner` + an inset wash: the composer reads as a carved ice hollow rather
	// than a lit box. The inset shadow is what gives it depth; the corner ticks
	// say "focused" without a halo.
	if (extras.includes("corner")) {
		const tick = "linear-gradient(" + toRgba(H.primary, 0.80) + ", " + toRgba(H.primary, 0.80) + ")";
		add(guarded(K.composer, "[data-composer-seat] [class*='_card']", [
			"box-shadow: inset 0 2px 6px " + toRgba(ink, 0.35) + ";"
		]));
		add(guarded(K.composer, "[data-composer-seat] [class*='_card']:focus-within", [
			"border-color: " + toRgba(H.primary, 0.40) + " !important;",
			"box-shadow: inset 0 2px 6px " + toRgba(ink, 0.35) + ", inset 0 0 12px " + toRgba(H.primary, 0.08) + " !important;",
			"background-image: " + [tick, tick, tick, tick, tick, tick, tick, tick].join(", ") + " !important;",
			"background-repeat: no-repeat !important;",
			"background-size: 8px 1px, 1px 8px, 8px 1px, 1px 8px, 8px 1px, 1px 8px, 8px 1px, 1px 8px !important;",
			"background-position: 0 0, 0 0, 100% 0, 100% 0, 0 100%, 0 100%, 100% 100%, 100% 100% !important;"
		]));
	} else {
		add(guarded(K.composer, "[data-composer-seat] [class*='_card']:focus-within", [
			"border-color: " + toRgba(H.primary, 0.62) + " !important;",
			"box-shadow: 0 0 0 1px " + toRgba(H.primary, 0.32) + ", 0 0 18px " + toRgba(H.primary, 0.14) + ";"
		]));
	}
	if (extras.includes("glance")) {
		// 聚焦扫描线: on focus a thin red line crosses the composer's bottom edge
		// once — the same glance the progress bar uses, so the two read as one
		// gesture.
		add(raw("@keyframes " + F.focusScan + " { from { transform: translateX(-100%); } to { transform: translateX(100%); } }"));
		add(guarded(K.composer, "[data-composer-seat] [class*='_card']:focus-within", [
			"position: relative; overflow: hidden;"
		]));
		add(guarded(K.composer, "[data-composer-seat] [class*='_card']:focus-within::after", [
			'content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px;',
			"pointer-events: none;",
			"background: linear-gradient(90deg, transparent, " + V.primary + ", " + V.highlight + " 70%, transparent);",
			"transform: translateX(-100%);",
			"animation: " + F.focusScan + " 0.9s cubic-bezier(.3,.7,.3,1) 1;"
		]));
	}
	add(decl(K.composer, "[data-composer-seat] textarea::placeholder",
		"color: " + toRgba(spec.palette.textDim, 0.72) + ";"));

	// ══ primary button ═════════════════════════════════════════════════
	add(...primaryButton(ctx, K.primaryButton));

	// ══ working state ══════════════════════════════════════════════════
	// `body.easy-working` is published by the hub; a pack never polls `_pending`
	// itself (the centre owns that one observer). The real markup is
	// `<svg class="…_spinner_…" data-state="ongoing">`, and keying on the stable
	// `data-state` keeps this working across a class-hash change.
	add(...working(ctx, spec.copy.workingLabel));

	// ══ empty-state line ═══════════════════════════════════════════════
	const emptyFace = D.type === "serif" ? "var(--easy-display)" : "var(--easy-mono)";
	add(guarded(K.emptyLine, "[class*='_composerHero']::after", [
		"content: '" + cssString(spec.copy.emptyLine) + "';",
		"display: block; margin-top: 10px;",
		"font: 500 13px " + emptyFace + "; letter-spacing: 0.34em;",
		"color: var(--easy-empty-ink);"
	]));

	// ══ code / quote ═══════════════════════════════════════════════════
	// `lattice` paints a hexagon weave under the code at very low alpha. It is
	// drawn as two `repeating-linear-gradient`s at ±60° over a 28px period: that
	// is a plain hexagonal lattice with no image, no SVG and no extra node.
	//
	// The alpha is deliberately 0.03–0.04. Code is 12px monospace read for long
	// stretches; a weave strong enough to notice as texture is strong enough to
	// break a glyph, so the texture is a *hint* of ice rather than a pattern. The
	// contrast probe measures the result and the manual read confirms it.
	const codeBody = [
		"border-left: 2px solid " + toRgba(H.primary, 0.48) + ";",
		"background: " + P.well + " !important;",
		"font-family: var(--easy-mono) !important;"
	];
	if (D.edges === "chamfer") codeBody.push("clip-path: " + cut(6) + ";");
	if (D.edges === "micro") { codeBody.push("clip-path: " + cut(3) + ";"); codeBody.push("box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.18) + ";"); }
	if (D.edges === "horizon") codeBody.push("box-shadow: inset 0 1px 0 " + toRgba(H.primary, 0.55) + ", inset 0 -1px 0 " + toRgba(H.secondary, 0.34) + ";");
	if (extras.includes("lattice")) {
		codeBody.push("background-image:");
		codeBody.push("  repeating-linear-gradient(60deg, " + toRgba(H.primary, 0.035) + " 0 1px, transparent 1px 14px),");
		codeBody.push("  repeating-linear-gradient(-60deg, " + toRgba(H.primary, 0.035) + " 0 1px, transparent 1px 14px) !important;");
	}
	add(guarded(K.codeBlock, "pre", codeBody));
	add(decl(K.codeBlock, "code", "font-family: var(--easy-mono); color: var(--easy-code-ink);"));
	add(decl(K.codeBlock, ":not(pre) > code",
		"background: " + toRgba(H.primary, 0.10) + "; color: var(--easy-code-ink); padding: 1px 5px;"));
	add(decl(K.codeBlock, "blockquote", "border-left: 2px solid " + toRgba(H.secondary, 0.45) + ";"));

	// ── blockMark: how a block is separated from its neighbours ──────────
	//
	// Added in v3. Before this axis, the code block, notices, the mission dock and
	// the empty-state line all drew the same chrome — whatever the palette gave
	// them — so two packs with different colours still looked like recolours of one
	// another in those four places.
	//
	//   `rail`  a gradient bar down the left edge
	//   `cap`   a hairline along the top edge
	//   `plain` nothing beyond the fill
	//
	// The rail uses a `::before` because the code block is a scroll container and a
	// border-left would scroll away with the content; a pseudo-element pinned to
	// the block's own box stays put.
	if (D.blockMark === "rail") {
		add(decl(K.codeBlock, "pre", "position: relative; padding-left: 14px;"));
		add(guarded(K.codeBlock, "pre::before", [
			'content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px;',
			"pointer-events: none;",
			"background: linear-gradient(180deg, " + toRgba(H.primary, 0.85) + ", "
				+ toRgba(H.secondary, 0.35) + " 60%, transparent);"
		]));
		// The diagonal hatch is deliberately faint: it sits under 12px monospace and
		// any stronger weave turns identifiers into noise. Measured against the code
		// block's own ink, 0.03 keeps body contrast above 14:1.
		add(guarded(K.codeBlock, "pre::after", [
			'content: ""; position: absolute; inset: 0; pointer-events: none;',
			"background-image: repeating-linear-gradient(45deg, "
				+ toRgba(H.primary, 0.03) + " 0 1px, transparent 1px 9px);"
		]));
	} else if (D.blockMark === "cap") {
		add(guarded(K.codeBlock, "pre::before", [
			'content: ""; position: absolute; left: 0; right: 0; top: 0; height: 1px;',
			"pointer-events: none;",
			"background: linear-gradient(90deg, " + toRgba(H.primary, 0.55) + ", transparent 70%);"
		]));
		add(decl(K.codeBlock, "pre", "position: relative;"));
	} else if (D.blockMark === "diagonal") {
		add(guarded(K.codeBlock, "pre::before", [
			'content: ""; position: absolute; inset: 0; pointer-events: none;',
			"background-image: linear-gradient(" + toRgba(H.primary, 0.75) + ", " + toRgba(H.primary, 0.75) + "), linear-gradient(" + toRgba(H.secondary, 0.6) + ", " + toRgba(H.secondary, 0.6) + ");",
			"background-repeat: no-repeat;",
			"background-size: 18px 1px, 18px 1px;",
			"background-position: 0 0, 100% 100%;"
		]));
		add(decl(K.codeBlock, "pre", "position: relative;"));
	} else if (D.blockMark === "spine") {
		add(guarded(K.codeBlock, "pre::before", [
			'content: ""; position: absolute; left: 0; top: 12%; bottom: 12%; width: 2px; pointer-events: none;',
			"background: linear-gradient(180deg, transparent, " + toRgba(H.primary, 0.85) + " 30%, " + toRgba(H.highlight, 0.95) + " 50%, " + toRgba(H.primary, 0.85) + " 70%, transparent);",
			"filter: drop-shadow(0 0 5px " + toRgba(H.primary, 0.6) + ");"
		]));
		add(decl(K.codeBlock, "pre", "position: relative;"));
	} else if (D.blockMark === "shape") {
		// The block takes the pack's own geometry rather than a line.
		//
		// `identity.shapes.accent` is required here — a `shape` block with no shape
		// declared would fall back to a plain rectangle, which is exactly the silent
		// no-op this axis exists to avoid. `spec.js` refuses that combination, so by
		// the time this runs the value is present.
		const geo = blockShape(spec.identity.shapes.accent, { cut: 10 });
		const decls = [];
		if (geo.clip !== null && geo.clip !== undefined) decls.push("clip-path: " + geo.clip + ";");
		if (geo.radius !== undefined) decls.push("border-radius: " + geo.radius + ";");
		if (geo.padding !== null && geo.padding !== undefined) decls.push("padding: " + geo.padding + ";");
		// A clipped box cannot cast an outer shadow, so the edge is an inset ring —
		// the same trade the cards record.
		decls.push("box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.22) + ";");
		// Keep the faint diagonal weave the old rail block carried: changing the
		// block silhouette must not silently drop the code-block texture capability.
		decls.push("background-image: repeating-linear-gradient(45deg, " + toRgba(H.primary, 0.03)
			+ " 0 1px, transparent 1px 9px) !important;");
		add(decl(K.codeBlock, "pre", decls.join(" ")));
	}

	// ══ mission dock ═══════════════════════════════════════════════════
	add(...missionDock(ctx, K.missionDock, spec.copy.dockGlyph));

	// ══ send hint ══════════════════════════════════════════════════════
	add(...sendHint(ctx, K.sendHint, spec.copy.sendHint));

	// ══ notices ════════════════════════════════════════════════════════
	add(...notices(ctx));
	// ══ dialogs: deliberately absent ═══════════════════════════════════
	// `[role='dialog']` also matches DSH's settings dialog, which is portalled to
	// <body>. Painting a border and a gradient onto that wide panel puts the
	// pack's ink on a surface it was never meant to touch, and the border shows
	// up as a stray mark along the panel edge. DSH's confirm dialogs already read
	// correctly against these tokens.

	return S;
}

// ── effect prototypes ──────────────────────────────────────────────────

function topEdge({ D, T, H, F, sec }, key) {
	const S = [];
	if (D.topEdge === "none") return S;
	S.push(raw("@keyframes " + F.sweep + " {"));
	S.push(raw("  0% { transform: translateX(-60%) scaleX(0.06); opacity: 0; }"));
	S.push(raw("  12% { opacity: 1; }"));
	S.push(raw("  55% { transform: translateX(40%) scaleX(1); opacity: 1; }"));
	S.push(raw("  100% { transform: translateX(120%) scaleX(0.06); opacity: 0; }"));
	S.push(raw("}"));
	// `position: relative` on #root is what lets the fixed pseudo-element sit in
	// this element's stacking context rather than the initial containing block.
	S.push(decl(key, "#root", "position: relative;"));
	const body = [
		'content: ""; position: fixed; top: 0; left: 0; right: 0; z-index: 90;',
		"pointer-events: none; transform-origin: 50% 50%;"
	];
	if (D.topEdge === "hairline") {
		body.push("height: 2px;");
		body.push("background: linear-gradient(90deg, transparent, " + toRgba(H.primary, 0.85) + " 24%, #ffffff 50%, " + toRgba(H.highlight, 0.85) + " 76%, transparent);");
		body.push("box-shadow: 0 0 18px 2px " + toRgba(H.primary, 0.55) + ";");
		body.push("animation: " + F.sweep + " " + sec(T.sweep) + " cubic-bezier(0.25, 0.6, 0.3, 1) infinite;");
	} else if (D.topEdge === "curtain") {
		// `curtain`: two halves opening from the centre outward, like a stage curtain
		// parting. A single element cannot do this — one `transform` has one origin —
		// so the edge is painted twice: `::before` grows leftward from centre,
		// `::after` grows rightward. Both use `scaleX` with `transform-origin` at the
		// centre line, which keeps the seam exact at any width without measuring.
		S.push(raw("@keyframes " + F.sweep + "CurtainL {"));
		S.push(raw("  0% { transform: scaleX(0); opacity: 0; }"));
		S.push(raw("  16% { opacity: 1; }"));
		S.push(raw("  60% { transform: scaleX(1); opacity: 1; }"));
		S.push(raw("  100% { transform: scaleX(1); opacity: 0; }"));
		S.push(raw("}"));
		S.push(raw("@keyframes " + F.sweep + "CurtainR {"));
		S.push(raw("  0% { transform: scaleX(0); opacity: 0; }"));
		S.push(raw("  16% { opacity: 1; }"));
		S.push(raw("  60% { transform: scaleX(1); opacity: 1; }"));
		S.push(raw("  100% { transform: scaleX(1); opacity: 0; }"));
		S.push(raw("}"));
		const half = (side) => [
			'content: ""; position: fixed; top: 0; height: 2px; width: 50%;',
			"z-index: 90; pointer-events: none;",
			side === "L" ? "left: 0; transform-origin: 100% 50%;" : "right: 0; transform-origin: 0% 50%;",
			"background: linear-gradient(" + (side === "L" ? "90deg" : "270deg") + ", transparent, "
				+ toRgba(H.primary, 0.9) + " 60%, " + toRgba(H.highlight, 0.95) + ");",
			"box-shadow: 0 0 16px 2px " + toRgba(H.primary, 0.5) + ";",
			"animation: " + F.sweep + "Curtain" + side + " " + sec(T.sweep) + " cubic-bezier(0.3, 0.7, 0.25, 1) infinite;"
		];
		// The generic `body` array is not used by this branch: the edge is painted
		// twice, once per side, so the single `::before` rule is replaced by the two
		// halves below. Nothing is popped here — an earlier version did `S.pop()`,
		// which removed the last thing pushed (the closing brace of the `CurtainR`
		// keyframes), leaving an unbalanced block that made the browser discard the
		// rest of the stylesheet.
		S.push(guarded(key, "#root::before", half("L")));
		S.push(guarded(key, "#root::after", half("R")));
		return S;
	} else if (D.topEdge === "wings") {
		// Two mirrored short wings anchored to the top corners. They breathe from
		// the outer edge inward together; the centre stays open, unlike curtain.
		S.push(raw("@keyframes " + F.sweep + "Wing {"));
		S.push(raw("  0%, 100% { transform: scaleX(0.72); opacity: 0.55; }"));
		S.push(raw("  50% { transform: scaleX(1); opacity: 1; }"));
		S.push(raw("}"));
		const wing = (side) => [
			'content: ""; position: fixed; top: 0; height: 2px; width: 32%;',
			"z-index: 90; pointer-events: none;",
			side === "L" ? "left: 0; transform-origin: 0% 50%;" : "right: 0; transform-origin: 100% 50%;",
			"background: linear-gradient(" + (side === "L" ? "90deg" : "270deg") + ", "
				+ toRgba(H.highlight, 0.95) + ", " + toRgba(H.primary, 0.9) + " 42%, transparent);",
			"box-shadow: 0 0 16px 2px " + toRgba(H.primary, 0.45) + ";",
			"animation: " + F.sweep + "Wing " + sec(T.sweep) + " ease-in-out infinite;"
		];
		S.push(guarded(key, "#root::before", wing("L")));
		S.push(guarded(key, "#root::after", wing("R")));
		return S;
	} else if (D.topEdge === "thread") {
		S.push(raw("@keyframes " + F.sweep + "Thread {"));
		S.push(raw("  0% { transform: translateX(-40vw); opacity: 0; }"));
		S.push(raw("  12% { opacity: 1; }"));
		S.push(raw("  55% { opacity: 1; }"));
		S.push(raw("  100% { transform: translateX(100vw); opacity: 0; }"));
		S.push(raw("}"));
		body.push("right: auto; width: 38%; height: 2px;");
		body.push("background: linear-gradient(90deg, transparent, " + toRgba(H.primary, 0.9) + " 55%, " + toRgba(H.highlight, 0.95) + " 74%, transparent);");
		body.push("box-shadow: 0 0 12px 1px " + toRgba(H.primary, 0.45) + ";");
		body.push("animation: " + F.sweep + "Thread " + sec(T.sweep) + " cubic-bezier(0.35, 0.6, 0.3, 1) infinite;");
	} else if (D.topEdge === "warp") {
		S.push(raw("@keyframes " + F.sweep + "Warp {"));
		S.push(raw("  0% { transform: translateX(-40vw) scaleX(0.12); opacity: 0; }"));
		S.push(raw("  8% { opacity: 1; }"));
		S.push(raw("  26% { transform: translateX(-8vw) scaleX(1); opacity: 1; }"));
		S.push(raw("  38% { transform: translateX(76vw) scaleX(1.1); opacity: 0; }"));
		S.push(raw("  100% { transform: translateX(100vw) scaleX(0.4); opacity: 0; }"));
		S.push(raw("}"));
		body.push("right: auto; width: 36%; height: 2px;");
		body.push("background: linear-gradient(90deg, transparent, " + toRgba(H.primary, 0.55) + " 28%, #ffffff 62%, " + toRgba(H.highlight, 0.95) + " 78%, transparent);");
		body.push("box-shadow: 0 0 14px 1px " + toRgba(H.primary, 0.55) + ", 0 0 28px 2px " + toRgba(H.secondary, 0.28) + ";");
		body.push("animation: " + F.sweep + "Warp " + sec(T.sweep * 1.25) + " cubic-bezier(0.2, 0.75, 0.25, 1) infinite;");
	} else {
		// `tape`: a static 45° repeating stripe, deliberately not animated — the
		// window edge reads as painted hazard tape rather than a passing light.
		body.push("height: 3px; opacity: 0.55;");
		body.push("background: repeating-linear-gradient(-45deg, " + toRgba(H.secondary, 0.85) + " 0 7px, transparent 7px 14px);");
	}
	S.push(guarded(key, "#root::before", body));

	if (D.edges === "bracket") {
		// Corner brackets hang off the right column and paint ONLY while it is
		// open: closed, its track is zero-width and a 16px box at `left: 10px`
		// hangs past the frame's right edge — and the frame is `overflow: hidden`
		// yet still scrolls programmatically, so that overflow gives the shell
		// horizontal slack that never resets (measured: scrollLeft = 28 left the
		// sidebar at left:-28px after a session switch).
		S.push(decl(key, "[class*='_rightbarCol']", "position: relative;"));
		S.push(guarded(key, "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::after", [
			'content: ""; position: absolute; top: 10px; right: 10px;',
			"width: 16px; height: 16px; pointer-events: none;",
			"border-top: 2px solid " + toRgba(H.secondary, 0.60) + ";",
			"border-right: 2px solid " + toRgba(H.secondary, 0.60) + ";"
		]));
		S.push(guarded(key, "[class*='_frame']:not([data-rightbar-collapsed]) [class*='_rightbarCol']::before", [
			'content: ""; position: absolute; bottom: 10px; left: 10px;',
			"width: 16px; height: 16px; pointer-events: none;",
			"border-bottom: 2px solid " + toRgba(H.primary, 0.45) + ";",
			"border-left: 2px solid " + toRgba(H.primary, 0.45) + ";"
		]));
	}
	return S;
}

function logo({ D, T, H, V, F, sec }, key) {
	const S = [];
	if (D.logoMotion === "none") {
		S.push(guarded(key, "[class*='logoRow']", "color: " + V.primary + " !important; letter-spacing: 0.05em;"));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "glitch") {
		S.push(raw("@keyframes " + F.logoGlitch + " {"));
		S.push(raw("  0%, 86%, 100% { text-shadow: none; transform: none; }"));
		S.push(raw("  88% { text-shadow: -2px 0 " + toRgba(H.tertiary, 0.9) + ", 2px 0 " + toRgba(H.primary, 0.9) + "; transform: translateX(1px); }"));
		S.push(raw("  90% { text-shadow: 2px 0 " + toRgba(H.tertiary, 0.9) + ", -2px 0 " + toRgba(H.primary, 0.9) + "; transform: translateX(-1px); }"));
		S.push(raw("  92% { text-shadow: none; transform: none; }"));
		S.push(raw("  94% { text-shadow: -1px 0 " + toRgba(H.tertiary, 0.7) + ", 1px 0 " + toRgba(H.primary, 0.7) + "; }"));
		S.push(raw("  96% { text-shadow: none; }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"font-family: var(--easy-display);",
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.04em;",
			"text-shadow: 0 0 14px " + toRgba(H.highlight, 0.35) + ";",
			// `steps(1)` is what makes this read as a glitch instead of a wobble:
			// each keyframe holds instead of interpolating.
			"animation: " + F.logoGlitch + " " + sec(T.glitchCycle) + " infinite steps(1);"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "sheen") {
		S.push(raw("@keyframes " + F.logoBreath + "Sheen {"));
		S.push(raw("  0%, 100% { filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); opacity: 1; }"));
		S.push(raw("  86% { filter: drop-shadow(0 0 6px " + toRgba(H.primary, 0.35) + "); opacity: 1; }"));
		S.push(raw("  90% { filter: drop-shadow(0 0 12px " + toRgba(H.highlight, 0.85) + "); opacity: 1; }"));
		S.push(raw("  94% { filter: drop-shadow(0 0 4px " + toRgba(H.primary, 0.4) + "); opacity: 0.95; }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"animation: " + F.logoBreath + "Sheen " + sec(T.logo) + " ease-in-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "foxfire") {
		S.push(raw("@keyframes " + F.logoBreath + "Foxfire {"));
		S.push(raw("  0%, 100% { transform: translateY(0); opacity: 1; filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); }"));
		S.push(raw("  18% { transform: translateY(-1.5px); opacity: 0.9; filter: drop-shadow(0 0 6px " + toRgba(H.primary, 0.62) + "); }"));
		S.push(raw("  34% { transform: translateY(0); opacity: 1; filter: drop-shadow(0 0 2px " + toRgba(H.primary, 0.28) + "); }"));
		S.push(raw("  52% { transform: translateY(-2.5px); opacity: 0.82; filter: drop-shadow(0 0 10px " + toRgba(H.highlight, 0.75) + ") drop-shadow(0 0 4px " + toRgba(H.primary, 0.6) + "); }"));
		S.push(raw("  72%, 100% { transform: translateY(0); opacity: 1; filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"animation: " + F.logoBreath + "Foxfire " + sec(T.logo) + " ease-in-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "channel") {
		S.push(raw("@keyframes " + F.logoBreath + "Channel {"));
		S.push(raw("  0%, 62%, 100% { opacity: 1; filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); transform: scale(1); }"));
		S.push(raw("  18% { opacity: 0.76; filter: drop-shadow(0 0 5px " + toRgba(H.primary, 0.7) + "); transform: scale(0.985); }"));
		S.push(raw("  28% { opacity: 1; filter: drop-shadow(0 0 10px " + toRgba(H.highlight, 0.85) + "); transform: scale(1.012); }"));
		S.push(raw("  38% { opacity: 0.8; filter: drop-shadow(0 0 4px " + toRgba(H.primary, 0.52) + "); transform: scale(0.99); }"));
		S.push(raw("  48% { opacity: 1; filter: drop-shadow(0 0 8px " + toRgba(H.secondary, 0.7) + "); transform: scale(1.006); }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"animation: " + F.logoBreath + "Channel " + sec(T.logo * 0.9) + " ease-in-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "blade") {
		S.push(raw("@keyframes " + F.logoBreath + "Blade {"));
		S.push(raw("  0%, 72%, 100% { opacity: 1; filter: none; transform: none; }"));
		S.push(raw("  76% { opacity: 0.76; filter: drop-shadow(-4px 0 2px " + toRgba(H.primary, 0.75) + ") drop-shadow(4px 0 1px " + toRgba(H.highlight, 0.6) + "); transform: translateX(1px); }"));
		S.push(raw("  82% { opacity: 1; filter: drop-shadow(8px 0 6px " + toRgba(H.primary, 0.45) + ") drop-shadow(-6px 0 3px " + toRgba(H.secondary, 0.55) + "); transform: translateX(-2px); }"));
		S.push(raw("  90% { opacity: 0.9; filter: drop-shadow(2px 0 2px " + toRgba(H.highlight, 0.35) + "); transform: translateX(0); }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.05em;",
			"animation: " + F.logoBreath + "Blade " + sec(T.logo) + " ease-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "ignite") {
		S.push(raw("@keyframes " + F.logoBreath + "Ignite {"));
		S.push(raw("  0%, 58%, 100% { opacity: 0.68; filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); }"));
		S.push(raw("  66% { opacity: 0.78; filter: drop-shadow(0 0 4px " + toRgba(H.secondary, 0.5) + "); }"));
		S.push(raw("  72% { opacity: 1; filter: drop-shadow(0 0 16px " + toRgba(H.primary, 0.95) + ") drop-shadow(0 0 28px " + toRgba(H.secondary, 0.55) + "); }"));
		S.push(raw("  80% { opacity: 0.92; filter: drop-shadow(0 0 8px " + toRgba(H.primary, 0.65) + "); }"));
		S.push(raw("  88% { opacity: 1; filter: drop-shadow(0 0 12px " + toRgba(H.primary, 0.75) + "); }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"animation: " + F.logoBreath + "Ignite " + sec(T.logo * 1.1) + " ease-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "focus") {
		S.push(raw("@keyframes " + F.logoBreath + "Focus {"));
		S.push(raw("  0%, 100% { background-position: -120% 50%; transform: translateX(0); opacity: 1; filter: drop-shadow(0 0 4px " + toRgba(H.primary, 0.35) + "); }"));
		S.push(raw("  8% { background-position: -30% 50%; transform: translateX(-1.5px); opacity: 0.82; filter: drop-shadow(-3px 0 2px " + toRgba(H.tertiary, 0.7) + ") drop-shadow(3px 0 2px " + toRgba(H.highlight, 0.7) + "); }"));
		S.push(raw("  16% { background-position: 40% 50%; transform: translateX(1.5px); opacity: 0.88; filter: drop-shadow(3px 0 2px " + toRgba(H.secondary, 0.65) + ") drop-shadow(-3px 0 2px " + toRgba(H.primary, 0.65) + "); }"));
		S.push(raw("  26% { background-position: 130% 50%; transform: translateX(-1px); opacity: 0.94; filter: drop-shadow(-2px 0 1px " + toRgba(H.tertiary, 0.5) + ") drop-shadow(2px 0 1px " + toRgba(H.highlight, 0.6) + "); }"));
		S.push(raw("  42% { background-position: 180% 50%; transform: translateX(0); opacity: 1; filter: drop-shadow(0 0 10px " + toRgba(H.highlight, 0.85) + ") drop-shadow(0 0 18px " + toRgba(H.primary, 0.5) + "); }"));
		S.push(raw("  64%, 100% { background-position: 180% 50%; transform: translateX(0); opacity: 1; filter: drop-shadow(0 0 6px " + toRgba(H.primary, 0.4) + "); }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"background-image: linear-gradient(90deg, transparent, " + toRgba(H.highlight, 0.8) + ", transparent) !important;",
			"background-repeat: no-repeat !important;",
			"background-size: 100% 1px !important;",
			"animation: " + F.logoBreath + "Focus " + sec(T.logo) + " ease-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "holosweep") {
		S.push(raw("@keyframes " + F.logoBreath + "HoloSweep {"));
		S.push(raw("  0%, 100% { filter: drop-shadow(0 0 2px " + toRgba(H.primary, 0.16) + "); }"));
		S.push(raw("  12% { filter: drop-shadow(-1px 0 1px " + toRgba(H.tertiary, 0.25) + ") drop-shadow(1px 0 1px " + toRgba(H.highlight, 0.28) + ") brightness(1.02); }"));
		S.push(raw("  28% { filter: drop-shadow(0 0 3px " + toRgba(H.highlight, 0.38) + ") brightness(1.08); }"));
		S.push(raw("  46% { filter: drop-shadow(0 0 3px " + toRgba(H.secondary, 0.28) + ") brightness(1.03); }"));
		S.push(raw("  68% { filter: drop-shadow(0 0 2px " + toRgba(H.primary, 0.18) + "); }"));
		S.push(raw("}"));
		S.push(raw("@keyframes " + F.logoBreath + "HoloScan {"));
		S.push(raw("  0%, 8% { transform: translateX(-130%); opacity: 0; }"));
		S.push(raw("  12% { opacity: 0.72; }"));
		S.push(raw("  44% { transform: translateX(650%); opacity: 0.72; }"));
		S.push(raw("  56% { transform: translateX(650%); opacity: 0; }"));
		S.push(raw("  100% { transform: translateX(650%); opacity: 0; }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"position: relative; overflow: hidden;",
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"animation: " + F.logoBreath + "HoloSweep " + sec(T.logo) + " ease-in-out infinite;"
		]));
		S.push(guarded(key, "[class*='logoRow']::after", [
			'content: ""; position: absolute; top: 9px; bottom: 9px; left: 0; width: 16%;',
			"pointer-events: none;",
			"background: linear-gradient(90deg, transparent, " + toRgba(H.highlight, 0.55) + " 42%, " + toRgba(H.secondary, 0.42) + " 72%, transparent);",
			"filter: blur(.6px);",
			"opacity: 0;",
			"animation: " + F.logoBreath + "HoloScan " + sec(T.logo) + " cubic-bezier(.25,.6,.3,1) infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	if (D.logoMotion === "heartbeat") {
		S.push(raw("@keyframes " + F.logoBreath + "Heartbeat {"));
		S.push(raw("  0%, 44%, 100% { filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); opacity: 1; }"));
		S.push(raw("  10% { filter: drop-shadow(0 0 8px " + toRgba(H.highlight, 0.7) + "); opacity: 0.92; }"));
		S.push(raw("  18% { filter: drop-shadow(0 0 3px " + toRgba(H.primary, 0.35) + "); opacity: 1; }"));
		S.push(raw("  30% { filter: drop-shadow(0 0 14px " + toRgba(H.primary, 0.85) + "); opacity: 0.82; }"));
		S.push(raw("}"));
		S.push(guarded(key, "[class*='logoRow']", [
			"color: " + V.primary + " !important;",
			"letter-spacing: 0.06em;",
			"animation: " + F.logoBreath + "Heartbeat " + sec(T.logo) + " ease-in-out infinite;"
		]));
		S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
		return S;
	}
	// `aura`: a slow luminance breath. The static state (full opacity) is the
	// ordinary look, which is why reduced-motion only stops it.
	S.push(raw("@keyframes " + F.logoBreath + " {"));
	S.push(raw("  0%, 100% { filter: drop-shadow(0 0 0 " + toRgba(H.primary, 0) + "); opacity: 1; }"));
	S.push(raw("  50% { filter: drop-shadow(0 0 10px " + toRgba(H.primary, 0.55) + "); opacity: 0.86; }"));
	S.push(raw("}"));
	S.push(guarded(key, "[class*='logoRow']", [
		"color: " + V.primary + " !important;",
		"letter-spacing: 0.06em;",
		"animation: " + F.logoBreath + " " + sec(T.logo) + " ease-in-out infinite;"
	]));
	S.push(decl(key, "[class*='logoRow'] svg, [class*='logoRow'] path", "color: " + V.primary + ";"));
	return S;
}

function rows({ D, K, H, V, P, F, extras }) {
	const S = [];
	const cycle = [H.primary, H.secondary, H.tertiary, H.quaternary];
	const cycleVar = [V.primary, V.secondary, V.tertiary, V.quaternary];

	if (D.edges === "rule") {
		// The row's own left border carries the colour cycle, so no pseudo-element
		// is needed at all.
		S.push(guarded(K.sessionTint, "[class*='_sessionRow']", [
			"position: relative; border-radius: 2px !important;",
			"border-left: 2px solid " + toRgba(H.secondary, 0.25) + ";",
			"transition: border-color .15s, filter .15s;"
		]));
		cycle.forEach((hex, index) => {
			S.push(decl(K.sessionTint, "[class*='_sessionRow']:nth-child(4n+" + (index + 1) + ")",
				"border-left-color: " + toRgba(hex, 0.40) + ";"));
		});
		S.push(decl(K.sessionTint, "[class*='_sessionRow']:hover",
			"filter: drop-shadow(0 0 4px " + toRgba(H.primary, 0.25) + ");"));
	} else {
		// A 2px inset line, so the row's own border stays the host's.
		//
		// `light` decides whether the line carries a coloured bloom. Under `frost`
		// the line is a solid, unlit mark — a crystal edge rather than a filament —
		// which is what stops this pack from reading as 清宵 in another hue.
		const lit = D.light !== "frost" && D.light !== "flat";
		S.push(decl(K.sessionTint, "[class*='_sessionRow']", "position: relative;"));
		S.push(guarded(K.sessionTint, "[class*='_sessionRow']::before", [
			'content: ""; position: absolute; left: 3px; top: 22%; bottom: 22%; width: 2px;',
			"pointer-events: none; opacity: " + (lit ? "0.5" : "0.72") + "; transition: opacity .18s, box-shadow .18s;"
		]));
		cycle.forEach((hex, index) => {
			// The line colour is a token, so a palette edit reaches it; the glow
			// needs channels, so it takes the hex.
			S.push(decl(K.sessionTint, "[class*='_sessionRow']:nth-child(4n+" + (index + 1) + ")::before",
				lit
					? "background: " + cycleVar[index] + "; box-shadow: 0 0 6px " + toRgba(hex, 0.5) + ";"
					: "background: " + cycleVar[index] + "; box-shadow: none;"));
		});
	}

	// ── surface: how the row itself fills ────────────────────────────────
	//
	// Added in v3. `sessionTint` used to vary only in the colour of its 2px mark;
	// the fill underneath was always the same flat tint. That made the sidebar the
	// place where two packs were hardest to tell apart — the rows occupy most of
	// the visible surface, and a flat fill reads as "same pack, different hue".
	//
	//   `slant`    a diagonal gradient, as if light enters from the upper left
	//   `vignette` a radial falloff from the centre, so rows darken at the edges
	//
	// `flat` emits nothing, which is what the shipped packs already produce.
	if (D.surface === "moon") {
		S.push(decl(K.sessionTint, "[class*='_sessionRow']", "background-image: radial-gradient(120% 90% at 50% 0%, " + toRgba(H.highlight, 0.10) + ", transparent 62%), linear-gradient(180deg, " + toRgba(H.primary, 0.05) + ", transparent 55%);"));
	} else if (D.surface === "twilight") {
		S.push(decl(K.sessionTint, "[class*='_sessionRow']", "background-image: linear-gradient(180deg, " + toRgba(H.secondary, 0.06) + ", transparent 46%, " + toRgba(H.primary, 0.08) + ");"));
	} else if (D.surface === "slant") {
		S.push(decl(K.sessionTint, "[class*='_sessionRow']",
			"background-image: linear-gradient(105deg, " + toRgba(H.primary, 0.05)
				+ ", transparent 42%, " + toRgba(H.secondary, 0.03) + ");"));
	} else if (D.surface === "vignette") {
		S.push(decl(K.sessionTint, "[class*='_sessionRow']",
			"background-image: radial-gradient(120% 90% at 30% 50%, "
				+ toRgba(H.primary, 0.055) + ", transparent 70%);"));
	}

	// Selected row. Both markers this build actually sets are matched:
	// `aria-selected` and `.is-active`. The original plugin looked for a
	// `_selected` class that only exists on one of them.
	//
	// `rowMark` decides how the row announces itself, and it is the single most
	// visible difference between two packs that share a palette family:
	//   wash    a gradient fading in from the left — the row looks lit from within
	//   spine   a hard 2px bar plus a flat tint — architectural, decisive
	//   outline a 1px inset ring and no fill — reserved, the row stays a row
	const selectedBody = [];
	if (D.rowMark === "spine") {
		selectedBody.push("border-left: 2px solid " + V.primary + " !important;");
		selectedBody.push("background: " + toRgba(H.primary, 0.09) + " !important;");
		selectedBody.push("box-shadow: none !important;");
	} else if (D.rowMark === "outline") {
		selectedBody.push("background: transparent !important;");
		selectedBody.push("box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.45) + " !important;");
	} else if (D.rowMark === "frame") {
		// `frame`: a full perimeter drawn around the row plus an inner glow, so the
		// selection reads as something enclosed by light rather than tinted.
		//
		// `outline` also draws a ring, but at 1px and 0.45 alpha it is a hairline.
		// This one is the deliberately heavier sibling: a 1.5px ring at full
		// strength, an inner glow for depth, and a soft outer halo so the row lifts
		// off the sidebar. The three shadows are one declaration because a second
		// `box-shadow` on the same element would overwrite the first.
		selectedBody.push("background: " + toRgba(H.primary, 0.07) + " !important;");
		selectedBody.push("box-shadow:"
			+ " inset 0 0 0 1.5px " + V.primary + ","
			+ " inset 0 0 14px " + toRgba(H.primary, 0.22) + ","
			+ " 0 0 12px " + toRgba(H.primary, 0.16) + " !important;");
	} else if (D.rowMark === "rise") {
		selectedBody.push("background: linear-gradient(0deg, " + toRgba(H.primary, 0.16) + ", transparent 62%) !important;");
		selectedBody.push("box-shadow: inset 0 -1px 0 " + V.primary + ", inset 0 -12px 16px " + toRgba(H.primary, 0.12) + " !important;");
	} else if (D.rowMark === "unsheathe") {
		selectedBody.push("background: linear-gradient(90deg, " + toRgba(H.primary, 0.26) + ", " + toRgba(H.primary, 0.05) + " 55%, transparent) !important;");
		selectedBody.push("box-shadow: inset 3px 0 0 " + V.primary + ", inset 0 0 14px " + toRgba(H.primary, 0.22) + " !important;");
	} else {
		selectedBody.push("background: linear-gradient(90deg, " + toRgba(H.primary, 0.14) + ", " + P.dk + " 55%, transparent) !important;");
		selectedBody.push("box-shadow: inset 2px 0 0 " + V.primary + ", inset 0 0 0 1px " + toRgba(H.primary, 0.16) + ", 0 0 14px " + toRgba(H.primary, 0.10) + ";");
	}
	S.push(guarded(K.selectedRow, "[class*='_sessionRow'][aria-selected='true'], [class*='_sessionRow'].is-active", selectedBody));

	// `freeze` — the selected row is encased rather than merely highlighted.
	//
	// Two layers, both cheap and both reversible by the switch:
	//   · a crystal lattice, drawn as a repeating conic-gradient at very low
	//     alpha. A `conic-gradient` with `repeating-` and a small period reads as
	//     faceted ice rather than as a grid, and it costs no image and no node.
	//   · an inner glow, so the row looks lit from inside the ice.
	// The lattice sits at 0.05 alpha on purpose: it has to survive being drawn
	// over 12px text, and a stronger weave turns a session title into noise. The
	// check for that is `probe-cardart`'s contrast pass plus the manual read.
	if (extras.includes("freeze")) {
		S.push(guarded(K.selectedRow, "[class*='_sessionRow'][aria-selected='true'], [class*='_sessionRow'].is-active", [
			"background-image:",
			"  repeating-conic-gradient(from 30deg at 50% 50%,",
			"    " + toRgba(H.highlight, 0.05) + " 0deg 20deg,",
			"    transparent 20deg 40deg,",
			"    " + toRgba(H.primary, 0.04) + " 40deg 60deg,",
			"    transparent 60deg 120deg) !important;",
			"box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.30) + ",",
			"  inset 0 0 16px " + toRgba(H.primary, 0.14) + " !important;"
		]));
	}

	// The row *title* rides the selected switch — it is part of what "this row is
	// selected" looks like, and a second switch would let a user paint half a
	// state. No palette condition: a gate on `body[data-ds-dark-theme]` made the
	// colouring disappear whenever the host sat in a light theme with the ink lock
	// released, which read as "the switch does nothing". The pack's own activation
	// is the condition.
	const titleBody = ["color: " + V.primary + " !important;"];
	if (D.logoMotion === "glitch") {
		// The 1px split the logo and the send hint already use, at a third of their
		// alpha: this one is read continuously, and a full split would blur a 12px
		// glyph.
		titleBody.push("text-shadow: -1px 0 " + toRgba(H.tertiary, 0.35) + ", 1px 0 " + toRgba(H.primary, 0.35) + ", 0 0 10px " + toRgba(H.primary, 0.30) + ";");
	}
	S.push(guarded(K.selectedRow, "[class*='_sessionRow'][aria-selected='true'] [class*='_title'], [class*='_sessionRow'].is-active [class*='_title']", titleBody));

	// Row hover.
	if (D.reveal === "blush") {
		S.push(raw("@keyframes " + F.blush + " {"));
		S.push(raw("  0% { background-size: 100% 0%, 100% 0%; opacity: 0; }"));
		S.push(raw("  35% { background-size: 100% 36%, 100% 0%; opacity: 1; }"));
		S.push(raw("  100% { background-size: 100% 60%, 100% 100%; opacity: 1; }"));
		S.push(raw("}"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover", [ "position: relative; overflow: hidden;" ]));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover::after", [
			'content: ""; position: absolute; inset: 0; pointer-events: none;',
			"background-image: linear-gradient(0deg, " + toRgba(H.secondary, 0.22) + ", transparent 70%), linear-gradient(0deg, " + toRgba(H.primary, 0.20) + ", transparent 60%);",
			"background-repeat: no-repeat; background-position: bottom left, bottom left;",
			"background-size: 100% 0%, 100% 0%;",
			"animation: " + F.blush + " 0.7s ease-out forwards;"
		]));
	}
	if (D.reveal === "quake") {
		S.push(raw("@keyframes " + F.hoverSweep + "Quake {"));
		S.push(raw("  0% { opacity: 0; filter: brightness(2.6); }"));
		S.push(raw("  18% { opacity: 1; filter: brightness(2.2); }"));
		S.push(raw("  45% { opacity: 0.75; filter: brightness(1.5); }"));
		S.push(raw("  100% { opacity: 1; filter: brightness(1); }"));
		S.push(raw("}"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover", ["position: relative;"]));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover::after", [
			'content: ""; position: absolute; inset: 0; pointer-events: none;',
			"box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.85) + ", inset 0 0 14px " + toRgba(H.primary, 0.28) + ";",
			"background: " + toRgba(H.primary, 0.06) + ";",
			"animation: " + F.hoverSweep + "Quake 0.45s ease-out 1 forwards;"
		]));
	}
	if (D.reveal === "pupil") {
		// 竖瞳: a vertical slit on the row's left edge opens from a point, holds,
		// narrows and locks. `::after` is free while the row is unselected — the
		// selected state owns `::before`.
		S.push(raw("@keyframes " + F.pupil + " {"));
		S.push(raw("  0% { transform: scaleY(0); opacity: 0; }"));
		S.push(raw("  38% { transform: scaleY(1); opacity: 1; }"));
		S.push(raw("  58% { transform: scaleY(0.72); opacity: 1; }"));
		S.push(raw("  100% { transform: scaleY(1); opacity: 1; }"));
		S.push(raw("}"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover", [
			"position: relative; overflow: hidden;"
		]));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover::after", [
			'content: ""; position: absolute; left: 11px; top: 3px; bottom: 3px; width: 3px;',
			"border-radius: 2px; pointer-events: none;",
			"background: linear-gradient(180deg, transparent, " + V.primary + " 18%, " + V.highlight + " 50%, " + V.primary + " 82%, transparent);",
			"box-shadow: 0 0 10px " + toRgba(H.primary, 0.75) + ", 0 0 22px " + toRgba(H.primary, 0.35) + ";",
			"transform-origin: center; transform: scaleY(0);",
			"animation: " + F.pupil + " 0.62s cubic-bezier(.18,.9,.28,1) forwards;"
		]));
	} else if (D.reveal === "slide") {
		// `slide` enters from the left and stays: a wash glides in over 0.42s, then
		// settles into a left edge that holds while the pointer is on the row.
		//
		// Two layers on one pseudo-element, because the row has only `::after` to
		// spare — the selected state owns `::before`. `background-size` starts at
		// 0% and animates to 100%, so the wash grows from the left rather than
		// fading in place; the edge is the same gradient pinned to 3px wide, which
		// is what remains visible at rest.
		S.push(raw("@keyframes " + F.hoverSweep + "Slide {"));
		S.push(raw("  0% { background-size: 0% 100%, 3px 100%; opacity: 0; }"));
		S.push(raw("  40% { opacity: 1; }"));
		S.push(raw("  100% { background-size: 100% 100%, 3px 100%; opacity: 1; }"));
		S.push(raw("}"));
		const wash = "linear-gradient(90deg, " + toRgba(H.primary, 0.20) + ", transparent 72%)";
		const edge = "linear-gradient(180deg, " + toRgba(H.primary, 0.85) + ", " + toRgba(H.secondary, 0.45) + ")";
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover", [
			"position: relative; overflow: hidden;"
		]));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover::after", [
			'content: ""; position: absolute; inset: 0; pointer-events: none;',
			"background-image: " + wash + ", " + edge + ";",
			"background-repeat: no-repeat;",
			"background-position: 0 0, 0 0;",
			"background-size: 0% 100%, 3px 100%;",
			"animation: " + F.hoverSweep + "Slide 0.42s cubic-bezier(0.22, 0.7, 0.3, 1) forwards;"
		]));
	} else if (D.reveal === "bevel") {
		// `bevel` reveals the row's edge instead of moving light across it: a
		// static inset ring and a slight lift. No keyframes at all, so the row is
		// calm — this is the axis value a "cold, formal" character wants.
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover", [
			"box-shadow: inset 0 0 0 1px " + toRgba(H.primary, 0.28) + ", inset 3px 0 0 " + toRgba(H.primary, 0.55) + ";",
			"transition: box-shadow .14s ease-out;"
		]));
	} else if (D.hover === "single") {
		S.push(raw("@keyframes " + F.hoverSweep + " {"));
		S.push(raw("  0% { transform: translateY(-100%); opacity: 0; }"));
		S.push(raw("  16% { opacity: 0.85; }"));
		S.push(raw("  100% { transform: translateY(220%); opacity: 0; }"));
		S.push(raw("}"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover",
			"position: relative; overflow: hidden;"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):hover::after", [
			'content: ""; position: absolute; inset: 0; pointer-events: none;',
			"background: linear-gradient(180deg, transparent, " + toRgba(H.primary, 0.22) + " 46%, rgba(255,255,255,0.30) 52%, transparent 66%);",
			"animation: " + F.hoverSweep + " 0.9s cubic-bezier(0.3, 0.7, 0.3, 1) 1;"
		]));
	} else if (D.hover === "loop") {
		S.push(raw("@keyframes " + F.hoverScan + " { 0% { background-position: 0 -1px; } 100% { background-position: 0 100%; } }"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):not(.is-active):hover", [
			"background-image: linear-gradient(90deg, transparent, " + toRgba(H.primary, 0.85) + ", transparent) !important;",
			"background-size: 100% 1px !important;",
			"background-repeat: no-repeat !important;",
			"animation: " + F.hoverScan + " 1.5s linear infinite;"
		]));
		if (D.edges === "bracket") {
			// Four corner brackets drawn as eight background layers — no extra node.
			const layer = "linear-gradient(" + toRgba(H.primary, 0.75) + ", " + toRgba(H.primary, 0.75) + ")";
			S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):not(.is-active):hover", [
				"background-image: " + [layer, layer, layer, layer, layer, layer, layer, layer].join(", ") + " !important;",
				"background-repeat: no-repeat;",
				"background-size: 12px 2px, 2px 12px, 12px 2px, 2px 12px, 12px 2px, 2px 12px, 12px 2px, 2px 12px;",
				"background-position: 0 0, 0 0, 100% 0, 100% 0, 0 100%, 0 100%, 100% 100%, 100% 100%;"
			]));
		}
	} else if (D.hover === "slash") {
		S.push(raw("@keyframes " + F.hoverScan + " { 0% { background-position: -30% 0; } 100% { background-position: 130% 0; } }"));
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):not(.is-active):hover", [
			"background-image: linear-gradient(90deg, transparent 0, " + toRgba(H.primary, 0.85) + " 50%, transparent 100%) !important;",
			"background-size: 30% 100% !important;",
			"background-repeat: no-repeat !important;",
			"background-position: -30% 0 !important;",
			"animation: " + F.hoverScan + " 0.9s cubic-bezier(0.3, 0.7, 0.3, 1) 1 forwards;"
		]));
	}
	if (D.edges === "horizon") {
		S.push(guarded(K.rowHover, "[class*='_sessionRow']:not([aria-selected='true']):not(.is-active):hover", [
			"box-shadow: inset 0 1px 0 " + toRgba(H.primary, 0.50) + ", inset 0 -1px 0 " + toRgba(H.secondary, 0.30) + " !important;"
		]));
	}

	return S;
}

function primaryButton({ D, T, H, V, P, F, sec }, key) {
	const S = [];
	if (D.buttonMotion === "none") {
		S.push(guarded(key, "[data-composer-seat] button[class*='_primary']", [
			"background: linear-gradient(180deg, " + P.lt2 + ", " + V.primary + ") !important;",
			"color: " + P.dk2 + " !important;"
		]));
		return S;
	}
	S.push(raw("@keyframes " + F.button + " {"));
	if (D.buttonMotion === "breath" || D.buttonMotion === "blade") {
		// A `0 0 0 Npx` spread, not `filter: drop-shadow`. Measured on the host's
		// real 32px button: drop-shadow has no zero-blur step, so its halo starts
		// fading at the first pixel outside the edge and reads as a smudge. A
		// spread gives a hard inner boundary, and that step is what the eye reads
		// as a rim.
		S.push(raw("  0%, 100% { box-shadow: 0 0 0 0 " + toRgba(H.primary, 0) + "; }"));
		S.push(raw("  50% { box-shadow: 0 0 0 3px " + toRgba(H.primary, 0.16) + ", 0 0 16px " + toRgba(H.primary, 0.22) + "; }"));
	} else {
		// `pulse`: two colours, so the ring reads as an instrument rather than a
		// glow — the inner ring is the brand fill, the outer halo the second role,
		// which is what keeps two packs distinguishable at a glance.
		S.push(raw("  0%, 100% { box-shadow: 0 0 0 0 " + toRgba(H.primary, 0) + ", 0 0 0 " + toRgba(H.secondary, 0) + "; }"));
		S.push(raw("  50% { box-shadow: 0 0 0 3px " + toRgba(H.primary, 0.18) + ", 0 0 18px " + toRgba(H.secondary, 0.28) + "; }"));
	}
	S.push(raw("}"));
	S.push(guarded(key, "[data-composer-seat] button[class*='_primary']", [
		"background: linear-gradient(180deg, " + P.lt + ", " + V.primary + ") !important;",
		"color: " + P.dk2 + " !important;",
		"animation: " + F.button + " " + sec(T.button) + " ease-in-out infinite;"
	]));
	if (D.buttonMotion === "blade") {
		S.push(raw("@keyframes " + F.button + "Sheen { 0% { background-position: 200% 0, 0 0; } 100% { background-position: -100% 0, 0 0; } }"));
		S.push(guarded(key, "[data-composer-seat] button[class*='_primary']:hover", [
			"background-image: linear-gradient(110deg, transparent 30%, " + toRgba(H.highlight, 0.75) + " 48%, transparent 62%), linear-gradient(180deg, " + P.lt + ", " + V.primary + ") !important;",
			"background-size: 200% 100%, 100% 100% !important;",
			"background-repeat: no-repeat !important;",
			"background-position: 200% 0, 0 0;",
			"animation: " + F.button + "Sheen " + sec(T.button) + " ease-out 1, " + F.button + " " + sec(T.button) + " ease-in-out infinite;"
		]));
	}
	return S;
}

function working({ D, T, K, H, V, F, sec, extras }, label) {
	const S = [];
	// `diamond` is not a spin: the ring is replaced by one breathing lozenge, which
	// reads as a pupil contracting rather than a mechanism running. The glyph is
	// drawn on the spinner's own `::after` so no node is added, and `spinnerMotion`
	// is hidden so the ring does not show alongside it.
	if (D.spin === "petal") {
		S.push(raw("@keyframes " + F.spin + "PetalA {"));
		S.push(raw("  0%, 100% { transform: translate(-3px, 0) scale(0.9); opacity: 0.55; }"));
		S.push(raw("  50% { transform: translate(0, 0) scale(1.06); opacity: 1; }"));
		S.push(raw("}"));
		S.push(raw("@keyframes " + F.spin + "PetalB {"));
		S.push(raw("  0%, 100% { transform: translate(3px, 0) scale(1.06); opacity: 1; }"));
		S.push(raw("  50% { transform: translate(0, 0) scale(0.9); opacity: 0.55; }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; animation: none !important;"
		]));
		const petal = (anim, delay) => [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 8px; height: 12px; margin: -6px 0 0 -4px;',
			"border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;",
			"background: radial-gradient(circle at 50% 70%, " + V.highlight + " 0, " + V.primary + " 55%, transparent 78%);",
			"box-shadow: 0 0 8px " + toRgba(H.primary, 0.5) + ";",
			"pointer-events: none;",
			"animation: " + F.spin + anim + " " + sec(T.spin * 1.5) + " ease-in-out " + delay + " infinite;"
		];
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::before", petal("PetalA", "-0.35s")));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", petal("PetalB", "0s")));
	}
	if (D.spin === "signal") {
		S.push(raw("@keyframes " + F.spin + "Signal {"));
		S.push(raw("  0%, 16% { clip-path: inset(0 100% 0 0); opacity: 0.72; }"));
		S.push(raw("  20%, 36% { clip-path: inset(0 75% 0 0); opacity: 0.86; }"));
		S.push(raw("  40%, 56% { clip-path: inset(0 50% 0 0); opacity: 1; }"));
		S.push(raw("  60%, 76% { clip-path: inset(0 25% 0 0); opacity: 1; }"));
		S.push(raw("  80%, 92% { clip-path: inset(0 0 0 0); opacity: 0.9; }"));
		S.push(raw("  100% { clip-path: inset(0 100% 0 0); opacity: 0.72; }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;",
			"background: none !important; border: 0 !important; box-shadow: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] > *", [
			"opacity: 0 !important; visibility: hidden !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerTrack']", [
			"opacity: 0 !important; visibility: hidden !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; visibility: hidden !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerArc']", [
			"opacity: 0 !important; visibility: hidden !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] svg", [
			"opacity: 0 !important; visibility: hidden !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 16px; height: 14px; margin: -7px 0 0 -8px;',
			"background:",
			"  linear-gradient(" + V.primary + ", " + V.primary + ") 0 100% / 3px 4px no-repeat,",
			"  linear-gradient(" + V.primary + ", " + V.primary + ") 4px 100% / 3px 7px no-repeat,",
			"  linear-gradient(" + V.highlight + ", " + V.highlight + ") 8px 100% / 3px 10px no-repeat,",
			"  linear-gradient(" + V.highlight + ", " + V.highlight + ") 12px 100% / 3px 13px no-repeat;",
			"filter: drop-shadow(0 0 5px " + toRgba(H.primary, 0.55) + ");",
			"pointer-events: none;",
			"animation: " + F.spin + "Signal " + sec(T.spin * 1.6) + " steps(1) infinite;"
		]));
	}
	if (D.spin === "eye") {
		S.push(raw("@keyframes " + F.spin + "Eye {"));
		S.push(raw("  0%, 100% { transform: scaleY(0.12); opacity: 0.35; filter: brightness(0.9); }"));
		S.push(raw("  22%, 72% { transform: scaleY(1); opacity: 1; filter: brightness(1.08); }"));
		S.push(raw("  50% { filter: brightness(1.35); }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 15px; height: 9px; margin: -4.5px 0 0 -7.5px;',
			"border-radius: 50%;",
			"background: radial-gradient(circle at 50% 50%, " + V.highlight + " 0 18%, " + V.primary + " 28% 48%, " + V.tertiary + " 55% 72%, transparent 76%);",
			"box-shadow: 0 0 9px " + toRgba(H.primary, 0.6) + ", inset 0 0 4px " + toRgba(H.highlight, 0.55) + ";",
			"transform-origin: 50% 50%;",
			"pointer-events: none;",
			"animation: " + F.spin + "Eye " + sec(T.spin * 1.8) + " ease-in-out infinite;"
		]));
	}
	if (D.spin === "charge") {
		S.push(raw("@keyframes " + F.spin + "Charge {"));
		S.push(raw("  0% { transform: rotate(0deg) scale(0.86); opacity: 0.45; filter: brightness(1); }"));
		S.push(raw("  70% { transform: rotate(260deg) scale(1); opacity: 0.95; filter: brightness(1.2); }"));
		S.push(raw("  86% { transform: rotate(320deg) scale(1.12); opacity: 1; filter: brightness(1.9); }"));
		S.push(raw("  100% { transform: rotate(360deg) scale(0.86); opacity: 0.45; filter: brightness(1); }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::before", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 16px; height: 16px; margin: -8px 0 0 -8px;',
			"border-radius: 50%;",
			"box-shadow: inset 0 0 0 1.5px " + toRgba(H.primary, 0.22) + ";",
			"pointer-events: none;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 18px; height: 18px; margin: -9px 0 0 -9px;',
			"border-radius: 50%;",
			"background: conic-gradient(from 0deg, transparent 0 58%, " + toRgba(H.primary, 0.95) + " 76%, " + V.highlight + " 90%, transparent 100%);",
			"-webkit-mask: radial-gradient(circle, transparent 0 4px, #000 5px 8px, transparent 9px);",
			"mask: radial-gradient(circle, transparent 0 4px, #000 5px 8px, transparent 9px);",
			"filter: drop-shadow(0 0 5px " + toRgba(H.primary, 0.55) + ");",
			"pointer-events: none;",
			"animation: " + F.spin + "Charge " + sec(T.spin * 1.6) + " cubic-bezier(.25,.7,.3,1) infinite;"
		]));
	}
	if (D.spin === "orbit") {
		S.push(raw("@keyframes " + F.spin + "Orbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 18px; height: 18px; margin: -9px 0 0 -9px;',
			"border-radius: 50%;",
			"background: conic-gradient(from 0deg, transparent 0 52%, " + toRgba(H.primary, 0.25) + " 64%, " + toRgba(H.primary, 0.95) + " 82%, " + V.highlight + " 92%, transparent 100%);",
			"-webkit-mask: radial-gradient(circle, transparent 0 4px, #000 5px 8px, transparent 9px);",
			"mask: radial-gradient(circle, transparent 0 4px, #000 5px 8px, transparent 9px);",
			"pointer-events: none;",
			"filter: drop-shadow(0 0 5px " + toRgba(H.primary, 0.55) + ");",
			"animation: " + F.spin + "Orbit " + sec(T.spin * 1.35) + " linear infinite;"
		]));
	}
	if (D.spin === "strobe") {
		S.push(raw("@keyframes " + F.spin + "Strobe {"));
		S.push(raw("  0%, 100% { transform: rotate(0deg) scale(1); opacity: 0.72; filter: brightness(1); }"));
		S.push(raw("  12% { transform: rotate(80deg) scale(1.14); opacity: 1; filter: brightness(1.9); }"));
		S.push(raw("  22% { transform: rotate(150deg) scale(0.94); opacity: 0.5; filter: brightness(1); }"));
		S.push(raw("  34% { transform: rotate(235deg) scale(1.16); opacity: 1; filter: brightness(2.1); }"));
		S.push(raw("  58% { transform: rotate(360deg) scale(1); opacity: 0.82; filter: brightness(1.08); }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px;',
			"border-radius: 50%;",
			"background: radial-gradient(circle at 40% 35%, " + V.highlight + " 0, " + V.primary + " 44%, " + toRgba(H.secondary, 0.7) + " 64%, transparent 75%);",
			"box-shadow: 0 0 10px " + toRgba(H.primary, 0.55) + ", 0 0 18px " + toRgba(H.secondary, 0.32) + ";",
			"pointer-events: none;",
			"animation: " + F.spin + "Strobe " + sec(T.spin * 1.5) + " cubic-bezier(.3,.7,.3,1) infinite;"
		]));
	}
	if (D.spin === "sunrise") {
		S.push(raw("@keyframes " + F.sunrise + " {"));
		S.push(raw("  0% { transform: translate(-50%, -50%) translateY(14px) scale(0.6); opacity: 0.35; }"));
		S.push(raw("  25% { transform: translate(-50%, -50%) translateY(8px) scale(0.9); opacity: 0.9; }"));
		S.push(raw("  55% { transform: translate(-50%, -50%) translateY(-2px) scale(1); opacity: 1; }"));
		S.push(raw("  85% { transform: translate(-50%, -50%) translateY(-10px) scale(1.05); opacity: 0.25; }"));
		S.push(raw("  100% { transform: translate(-50%, -50%) translateY(14px) scale(0.6); opacity: 0.35; }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [ "position: relative; color: " + V.primary + " !important;" ]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [ "opacity: 0 !important; animation: none !important;" ]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px;',
			"border-radius: 50%;",
			"background: radial-gradient(circle at 50% 42%, " + V.highlight + ", " + V.primary + " 55%, transparent 72%);",
			"box-shadow: 0 0 10px " + toRgba(H.primary, 0.55) + ";",
			"pointer-events: none;",
			"animation: " + F.sunrise + " " + sec(T.spin * 1.6) + " ease-in-out infinite;"
		]));
	}
	if (D.spin === "array") {
		S.push(raw("@keyframes " + F.spin + "Array { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [ "position: relative; color: " + V.primary + " !important;" ]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [ "opacity: 0 !important; animation: none !important;" ]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 20px; height: 20px; margin: -10px 0 0 -10px;',
			"border-radius: 50%;",
			"background: repeating-conic-gradient(from 0deg, " + toRgba(H.primary, 0.95) + " 0 9deg, transparent 9deg 45deg);",
			"-webkit-mask: radial-gradient(circle, transparent 0 3px, #000 4px 9px, transparent 10px);",
			"mask: radial-gradient(circle, transparent 0 3px, #000 4px 9px, transparent 10px);",
			"pointer-events: none;",
			"animation: " + F.spin + "Array " + sec(T.spin) + " linear infinite;"
		]));
	}
	if (D.spin === "diamond") {
		S.push(raw("@keyframes " + F.diamond + " {"));
		S.push(raw("  0%, 100% { transform: translate(-50%, -50%) rotate(45deg) scale(0.55); opacity: 0.55; }"));
		S.push(raw("  50% { transform: translate(-50%, -50%) rotate(45deg) scale(1); opacity: 1; }"));
		S.push(raw("}"));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative; color: " + V.primary + " !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']", [
			"opacity: 0 !important; animation: none !important;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; left: 50%; top: 50%; width: 7px; height: 7px;',
			"background: " + V.primary + "; box-shadow: 0 0 8px " + toRgba(H.primary, 0.65) + ";",
			"pointer-events: none;",
			"animation: " + F.diamond + " " + sec(T.spin * 1.3) + " ease-in-out infinite;"
		]));
	}
	// `counter` rotates the other way. It is still a full turn, so the spinner
	// keeps saying "busy" — only the direction changes, and that is enough for
	// the eye to read a mechanism winding back rather than a stream running on.
	const spinDir = D.spin === "counter" ? "-360deg" : "360deg";
	S.push(raw("@keyframes " + F.bar + " { 0% { background-position: -160px 0; } 100% { background-position: 160px 0; } }"));
	if (!["diamond", "sunrise", "array", "strobe", "orbit", "petal", "signal", "eye", "charge"].includes(D.spin)) {
	S.push(raw("@keyframes " + F.spin + " { to { transform: rotate(" + spinDir + "); } }"));
	// `dual` needs its own keyframes because it spins the other way: reusing
	// `F.spin` would make both rings turn together and the whole point is that they
	// counter-rotate.
	if (D.spin === "dual") {
		S.push(raw("@keyframes " + F.spin + "Rev { to { transform: rotate(-360deg); } }"));
	}
	// The blink is only referenced by the `steps` HUD label; emitting it for
	// every spin used to leave a dead @keyframes behind (fcBlink / rmBlink).
	if (D.spin === "steps") S.push(raw("@keyframes " + F.blink + " { 50% { opacity: 0.45; } }"));
	const spinnerBody = ["color: " + V.primary + " !important;"];
	if (D.spin === "steps") spinnerBody.push("filter: drop-shadow(0 0 5px " + toRgba(H.primary, 0.6) + ");");
	if (D.spin === "dual") spinnerBody.push("filter: drop-shadow(0 0 6px " + toRgba(H.primary, 0.55) + ");");
	S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", spinnerBody));
	// `steps(8)` quantises the rotation into eight held frames — a mechanical,
	// instrument feel. `linear` and `counter` are smooth.
	S.push(decl(K.workingHud, "[data-state='ongoing'][class*='spinner'] [class*='spinnerMotion']",
		"animation: " + F.spin + " " + sec(T.spin) + " " + (D.spin === "steps" ? "steps(8)" : "linear") + " infinite !important;"));
	if (D.spin === "dual") {
		// A second ring counter-rotating against the first, drawn as a ring on the
		// spinner's own box rather than a second node — the host renders one spinner
		// and there is no second element to borrow. `inset 0 0 0 1.5px` with a
		// transparent background is a ring; the slower reverse animation reads as a
		// phase offset rather than a race.
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']", [
			"position: relative;"
		]));
		S.push(guarded(K.workingHud, "[data-state='ongoing'][class*='spinner']::after", [
			'content: ""; position: absolute; inset: -3px; border-radius: 50%;',
			"pointer-events: none;",
			"box-shadow: inset 0 0 0 1.5px " + toRgba(H.secondary, 0.75) + ";",
			"animation: " + F.spin + "Rev " + sec(T.spin * 1.6) + " linear infinite;"
		]));
	}
	}
	// `data-has-accessory` is the host's own flag for "this header has a trailing
	// slot", which is the honest place to hang a label.
	const hudBody = [
		"content: '" + cssString(label) + "'; margin-left: 6px;",
		"font: 600 10px var(--easy-mono); letter-spacing: 0.22em;",
		"color: " + V.primary + ";"
	];
	if (D.spin === "steps") {
		hudBody.push("text-shadow: 0 0 8px " + toRgba(H.primary, 0.5) + ";");
		hudBody.push("animation: " + F.blink + " 1.2s steps(2) infinite;");
	}
	// `diamond` gets the same glow as `steps` (the label lights up with the
	// pulse), without the blink: the lozenge already breathes.
	if (["diamond", "strobe", "orbit", "petal", "signal", "eye", "charge"].includes(D.spin)) {
		hudBody.push("text-shadow: 0 0 8px " + toRgba(H.primary, 0.5) + ";");
	}
	S.push(guarded(K.workingHud, "body.easy-working [data-has-accessory]::after", hudBody));

	if (extras.includes("glance")) {
		// 横瞳扫光: one thin line crosses the bar left to right once, its tail fading —
		// the sweep of an eye rather than a stream. One-shot per working state, so
		// the bar reads as a glance, not a progress meter.
		S.push(raw("@keyframes " + F.glance + " {"));
		S.push(raw("  0% { background-position: -56px 0; opacity: 0; }"));
		S.push(raw("  12% { opacity: 1; }"));
		S.push(raw("  78% { opacity: 1; }"));
		S.push(raw("  100% { background-position: 112px 0; opacity: 0; }"));
		S.push(raw("}"));
		S.push(guarded(K.progressBar, "body.easy-working [data-composer-seat]::before", [
			'content: ""; position: absolute; left: 50%; top: 2px; width: 108px; height: 2px;',
			"transform: translateX(-50%); pointer-events: none;",
			"background-image: linear-gradient(90deg, transparent, " + V.primary + " 55%, " + V.highlight + " 80%, transparent);",
			"background-size: 56px 2px; background-repeat: no-repeat; background-position: -56px 0;",
			"animation: " + F.glance + " " + sec(T.bar) + " ease-out infinite;"
		]));
	} else if (extras.includes("crack")) {
		// `crack` opens the bar from its centre outward instead of sliding one way.
		// Two `::before`/`::after` halves would need a second pseudo-element the
		// composer seat does not have to spare, so the effect is a scaleX from 0
		// with the origin at centre: the light appears to split and run to both
		// ends, then fade — a crack opening, not a stream passing.
		S.push(raw("@keyframes " + F.bar + "Crack {"));
		S.push(raw("  0% { transform: translateX(-50%) scaleX(0); opacity: 0; }"));
		S.push(raw("  18% { opacity: 1; }"));
		S.push(raw("  62% { transform: translateX(-50%) scaleX(1); opacity: 1; }"));
		S.push(raw("  100% { transform: translateX(-50%) scaleX(1); opacity: 0; }"));
		S.push(raw("}"));
		S.push(guarded(K.progressBar, "body.easy-working [data-composer-seat]::before", [
			'content: ""; position: absolute; left: 50%; top: 2px; width: 108px; height: 2px;',
			"transform: translateX(-50%) scaleX(0); transform-origin: 50% 50%; pointer-events: none;",
			// The middle stop is `#ffffff`, not the secondary role: the bar has to
			// read as a crack of *light*, and a coloured mid-stop turned it into a
			// two-tone gradient instead. The white core also survives being scaled
			// down to 2px tall, where a hue shift would smear into the ends.
			"background: linear-gradient(90deg, " + V.primary + ", #ffffff 50%, " + V.primary + ");",
			"animation: " + F.bar + "Crack " + sec(T.bar) + " ease-out infinite;"
		]));
	} else {
		S.push(guarded(K.progressBar, "body.easy-working [data-composer-seat]::before", [
			'content: ""; position: absolute; left: 50%; top: 2px; width: 108px; height: 2px;',
			"transform: translateX(-50%); pointer-events: none;",
			"background: linear-gradient(90deg, transparent, " + V.primary + " 30%, " + V.secondary + " 50%, " + V.primary + " 70%, transparent);",
			"background-size: 160px 2px; animation: " + F.bar + " " + sec(T.bar) + " linear infinite;"
		]));
	}
	return S;
}

function missionDock({ D, H, V, P, extras }, key, glyph) {
	const S = [];
	// `corner` adds a 1px frost cap along the top edge. On a dock that already has
	// a left rail it reads as a lid — the "圣谕" slab gets a frozen top surface.
	// `position: relative` plus an `::after` is the cheapest way to add it without
	// touching the element's own border, which the host may also style.
	if (D.edges === "chamfer") {
		S.push(guarded(key, "[class*='_dock']", [
			"background: linear-gradient(90deg, " + toRgba(H.secondary, 0.10) + ", " + P.sDk + ") !important;",
			"border: 1px solid " + toRgba(H.secondary, 0.26) + " !important;",
			"clip-path: " + cut(7) + ";"
		]));
	} else if (D.edges === "micro") {
		S.push(guarded(key, "[class*='_dock']", [
			"border: 1px solid " + toRgba(H.secondary, 0.26) + " !important;",
			"background: linear-gradient(90deg, " + toRgba(H.secondary, 0.08) + ", transparent 70%) !important;",
			"clip-path: " + cut(4) + ";"
		]));
	} else if (D.edges === "horizon") {
		S.push(guarded(key, "[class*='_dock']", [
			"border: 1px solid " + toRgba(H.secondary, 0.26) + " !important;",
			"background: linear-gradient(90deg, " + toRgba(H.secondary, 0.08) + ", transparent 70%) !important;",
			"box-shadow: inset 0 1px 0 " + toRgba(H.primary, 0.50) + ", inset 0 -1px 0 " + toRgba(H.secondary, 0.30) + ";"
		]));
	} else {
		const body = [
			"border-left: 2px solid " + toRgba(H.secondary, 0.50) + " !important;",
			"background: linear-gradient(90deg, " + toRgba(H.secondary, 0.05) + ", transparent 65%) !important;"
		];
		if (extras.includes("corner")) body.push("position: relative;");
		S.push(guarded(key, "[class*='_dock']", body));
		if (extras.includes("corner")) {
			S.push(guarded(key, "[class*='_dock']::after", [
				'content: ""; position: absolute; left: 0; right: 0; top: 0; height: 1px; pointer-events: none;',
				"background: linear-gradient(90deg, " + toRgba(H.primary, 0.45) + ", " + toRgba(H.primary, 0.10) + " 70%, transparent);"
			]));
		}
	}
	S.push(guarded(key, "[class*='_dock'] [class*='_label']", [
		"font-family: var(--easy-display) !important;",
		"letter-spacing: 0.14em; color: " + V.secondary + " !important;"
	]));
	S.push(decl(key, "[class*='_dock'] [class*='_label']::before",
		"content: '" + cssString(glyph) + " '; color: " + V.secondary + "; margin-right: 6px; font-size: 9px;"));
	return S;
}

function sendHint({ D, H, V, P, F }, key, text) {
	const S = [];
	S.push(raw("@keyframes " + F.hintSheen + " {"));
	S.push(raw("  0% { background-position: 180% 0; }"));
	S.push(raw("  100% { background-position: -80% 0; }"));
	S.push(raw("}"));
	// `:has()` keeps this off every other `_row` in the app — settings rows, job
	// rows and schedule rows all carry `_row`, and a bare row selector would make
	// them all flash a hint. It sits to the LEFT of the button: 8px above is
	// exactly where the host's own tooltip lands (`side: top`, `delayMs: 500`),
	// which covers the bubble ~120ms after it fades in and reads as broken.
	S.push(decl(key, "[class*='_row']:has(button[class*='_primary'])", "position: relative;"));
	S.push(guarded(key, "[class*='_row']:has(button[class*='_primary'])::after", [
		"content: '" + cssString(text) + "';",
		"position: absolute; right: 48px; top: 50%;",
		"padding: 3px 10px 3px 9px; white-space: nowrap;",
		"font: 400 11px var(--easy-display); letter-spacing: 0.18em;",
		"color: " + V.secondary + "; background-color: " + P.dk2 + ";",
		"background-image: linear-gradient(100deg, transparent 24%, " + toRgba(H.primary, 0.30) + " 46%, " + toRgba(H.secondary, 0.55) + " 54%, transparent 76%);",
		"background-size: 220% 100%; background-repeat: no-repeat;",
		"border: 1px solid " + toRgba(H.primary, 0.34) + ";",
		"clip-path: " + cut(5) + ";",
		"opacity: 0; transform: translate(6px, -50%); transition: opacity .14s, transform .14s;",
		"pointer-events: none; z-index: 30;"
	]));
	S.push(guarded(key, "[class*='_row']:has(button[class*='_primary']:hover)::after", [
		"opacity: 1; transform: translate(0, -50%);",
		"animation: " + F.hintSheen + " 1.2s ease-out 1;"
	]));
	if (D.logoMotion === "glitch") {
		S.push(decl(key, "[class*='_row'] button[class*='_primary']:hover",
			"text-shadow: -2px 0 " + toRgba(H.tertiary, 0.90) + ", 2px 0 " + toRgba(H.primary, 0.90) + ";"));
	}
	return S;
}

function notices({ D, K, H, V, P, F, spec, extras }) {
	const danger = spec.palette.danger;
	const S = [];
	S.push(raw("@keyframes " + F.toastIn + " {"));
	S.push(raw("  0% { opacity: 0; transform: translateX(-14px); }"));
	S.push(raw("  100% { opacity: 1; transform: translateX(0); }"));
	S.push(raw("}"));
	const noticeBody = [
		"position: relative;",
		"border: 1px solid " + toRgba(H.primary, 0.30) + " !important;",
		"border-left: 3px solid " + V.primary + " !important;",
		"background: linear-gradient(90deg, " + toRgba(H.primary, 0.09) + ", " + P.well2 + ") !important;"
	];
	if (D.edges === "chamfer") noticeBody.push("clip-path: " + cut(8) + ";");
	if (D.edges === "micro") noticeBody.push("clip-path: " + cut(4) + ";");
	if (D.edges === "horizon") noticeBody.push("box-shadow: inset 0 1px 0 " + toRgba(H.primary, 0.50) + ", inset 0 -1px 0 " + toRgba(H.secondary, 0.30) + ";");
	noticeBody.push("animation: " + F.toastIn + " .28s cubic-bezier(0.2, 0.9, 0.3, 1.15);");
	S.push(guarded(K.notices, "[class*='_notice'], [class*='_toast']", noticeBody));
	// `corner` caps the toast with the same 1px frost line the dock carries, so
	// the two surfaces read as one family. Drawn on `::before` because `::after`
	// is already spent on the error variant's stripe.
	if (D.extras !== undefined && D.extras.includes("corner")) {
		S.push(guarded(K.notices, "[class*='_notice']::before, [class*='_toast']::before", [
			'content: ""; position: absolute; top: 0; left: 0; right: 0; height: 1px; pointer-events: none;',
			"background: linear-gradient(90deg, " + toRgba(H.primary, 0.50) + ", " + toRgba(H.primary, 0.10) + " 70%, transparent);"
		]));
	}
	S.push(guarded(K.errorAlert, "[class*='_noticeError']", [
		"border-color: " + toRgba(danger, 0.48) + " !important;",
		"border-left: 3px solid " + V.danger + " !important;",
		"background: linear-gradient(90deg, " + toRgba(danger, 0.12) + ", " + P.well2 + ") !important;"
	]));
	const alertTop = [
		'content: ""; position: absolute; top: 0; left: 0; right: 0; height: 2px; pointer-events: none;'
	];
	if (D.topEdge === "tape") {
		alertTop.push("background: repeating-linear-gradient(-45deg, " + toRgba(danger, 0.85) + " 0 6px, transparent 6px 12px);");
	} else {
		alertTop.push("background: linear-gradient(90deg, transparent, " + V.danger + " 40%, #ffffff 52%, " + V.danger + " 66%, transparent);");
	}
	S.push(guarded(K.errorAlert, "[class*='_noticeError']::after", alertTop));
	S.push(decl(K.errorAlert, "[class*='_turnErrorTitle']",
		"color: " + V.danger + " !important; letter-spacing: 0.08em;"));
	return S;
}

// A CSS `content:` value is a single-quoted string; the only characters that can
// end it early are a backslash and the quote itself.
function cssString(text) {
	return String(text).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function js(value) {
	return JSON.stringify(String(value));
}
