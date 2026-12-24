// The roster card: the little silhouette a pack gets in the style picker.
//
// The hub renders one card per roster entry and gives it a class from
// `PACK_CARD_CLASS`. Both shipped packs hand-wrote theirs (`easy-packcard-qx` is
// a moon arc, `easy-packcard-cp` is a chamfered plate with a yellow spine), and
// a new pack that reuses one of those classes inherits the wrong character — the
// card is the first thing a user sees, so it should carry the same design axes
// the pack itself does.
//
// This emits a card rule set from the pack's own palette and identity, so the card
// and the console agree. It is CSS for the HUB's stylesheet, not for the pack
// chunk: the card renders before the pack's chunk has even loaded, which is
// exactly why the hub keeps `name`/`en`/`swatches` duplicated in the roster.
//
// The decoration comes from `spec.identity.motif`, NOT from `design.edges`. Those
// were conflated until the identity layer: `edges` describes the window's outer
// frame, the motif describes the card's own mark. Keeping them separate is what
// lets two packs with the same `edges` still look different in a grid row.

import { toRgba, darken, lighten } from "./palette.js";
import { drawMotif } from "./motifs.js";

export function generateCardCss(spec, roles) {
	const pHex = roles.primary.hex;
	const sHex = roles.secondary.hex;
	const ink = spec.palette.ink;
	const cls = ".easy-packcard-" + spec.prefix;

	const out = [];
	const add = (line) => out.push(line);

	// ── the motif: the card's own mark ──
	//
	// Both helpers are passed: `rgba` for the CSS-drawn motifs, `lighten` for the SVG
	// ones that need a second, lighter tone (祥云 fills its cloud heads with it). A
	// missing helper throws inside the motif, which surfaces as a crash AFTER the
	// contract has already reported success — so the signature is kept complete.
	const motif = drawMotif(spec.identity.motif, cls, pHex, { rgba: toRgba, lighten });
	for (const line of motif.self) add(line);
	for (const line of motif.before) add(line);

	// The name line: display face for a glitch/mono pack, serif for a serif one.
	//
	// `font-size` and `line-height` are stated here rather than inherited, because
	// the generic `.easy-packcard-name` rule (14px) is not the card type scale: the
	// three hand-written cards use 16px/22px, and a fourth pack that inherited 14px
	// rendered a visibly smaller title in the same grid row. The card probe caught
	// it by comparing every card's name size against 清宵's.
	// No `font-size` / `line-height` here: the compact card has ONE text row at the
	// generic 11px/13px, and a per-pack 16px/22px (the old stacked card's scale)
	// would overflow the 58px tile. Only the face and colour are the pack's.
	// Only face and colour are the pack's: `font-size` / `line-height` come from the
	// generic rule (14px / 16px), so every card shares one scale and a mixed grid
	// keeps a single height. The name keeps a small tracking bump because the mono
	// faces used by non-serif packs read tight at 14px.
	const cardFace = spec.design.type === "serif" ? "Georgia, serif"
		: spec.design.type === "kaiti" ? "KaiTi, 'STKaiti', 'Kaiti SC', serif"
		: "var(--easy-mono)";
	add(cls + " .easy-packcard-name { font-family: " + cardFace + ";");
	add("  letter-spacing: 0.06em;");
	add("  color: " + pHex + "; text-shadow: 0 0 2px " + ink + ", 0 0 2px " + ink + ", 0 0 4px " + ink + ", 0 0 8px " + toRgba(pHex, 0.32) + "; }");
	add(cls + " .easy-packcard-en { font-family: var(--easy-mono);");
	add("  letter-spacing: 0.10em; color: " + toRgba(sHex, 0.6) + "; }");

	// Active state: the card under the cursor gets the character's own glow, so
	// "which one am I on" is answered by the palette rather than by a generic ring.
	add(cls + ".is-active { border-color: " + toRgba(pHex, 0.85) + ";");
	add("  box-shadow: 0 0 0 1px " + toRgba(pHex, 0.30) + ", 0 0 16px " + toRgba(pHex, 0.18) + "; }");

	// A wash behind the card, drawn from the pack's own ink so the card looks like
	// a window into the character rather than a label on a grey tile.
	add(cls + " .easy-packcard-plate { position: absolute; inset: 0; pointer-events: none;");
	add("  background: radial-gradient(120% 90% at 15% 0%, " + toRgba(pHex, 0.14) + ", transparent 62%),");
	add("    linear-gradient(180deg, " + toRgba(ink, 0.55) + ", " + toRgba(darken(ink, 0.3), 0.75) + "); }");

	return out.join("\n");
}
