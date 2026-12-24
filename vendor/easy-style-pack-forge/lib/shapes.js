// Shapes: the geometry a pack uses for blocks, taken from `identity.shapes`.
//
// Why this exists
// ---------------
// `identity` originally carried `shapes` but nothing consumed it — a declared value
// that changed nothing, which is worse than no value at all because it looks like a
// feature. This module makes it real: `blockMark: "shape"` draws its block silhouette
// from here.
//
// The point is continuity. A pack's card already has a shape (brackets, a moon, a
// crystal) drawn by `motif`; without this, its code blocks and notices stay plain
// rectangles and the shape language stops at the picker.
//
// Every shape returns a `clip-path` and the padding its cut needs, so the text never
// runs into the removed corner.

/**
 * @param {string} shape  one of SHAPES in lib/identity.js
 * @param {object} opts   { cut: number } — the corner size in px
 * @returns {{ clip: string|null, padding: string|null }}
 */
export function blockShape(shape, opts) {
	const cut = opts === undefined || opts.cut === undefined ? 10 : opts.cut;

	switch (shape) {
	case "cut":
		// One corner removed at the top right: the same gesture as the card's
		// bracket, at the scale of a block.
		return {
			clip: "polygon(0 0, calc(100% - " + cut + "px) 0, 100% " + cut + "px, 100% 100%, 0 100%)",
			padding: null
		};

	case "hexagon":
		// Both left corners chamfered. Reads as a slab rather than a card, which suits
		// a block that contains other content.
		return {
			clip: "polygon(" + cut + "px 0, 100% 0, 100% calc(100% - " + cut + "px), "
				+ "calc(100% - " + cut + "px) 100%, 0 100%, 0 " + cut + "px)",
			padding: "0 0 0 " + Math.round(cut / 2) + "px"
		};

	case "round":
		// A generous radius, no polygon: some packs want softness, not angles.
		return { clip: null, padding: null, radius: Math.round(cut * 1.4) + "px" };

	case "chevron":
		// The right edge notched inward, pointing back at the content.
		return {
			clip: "polygon(0 0, 100% 0, calc(100% - " + cut + "px) 50%, 100% 100%, 0 100%)",
			padding: "0 " + cut + "px 0 0"
		};

	case "none":
		return { clip: null, padding: null };

	default:
		throw new Error("unknown shape: " + JSON.stringify(shape)
			+ " — lib/identity.js SHAPES is the closed list");
	}
}
