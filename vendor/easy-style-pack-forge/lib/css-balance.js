// Is the generated CSS structurally balanced?
//
// This exists because of a real defect: the `curtain` branch did an `S.pop()`
// that removed the closing brace of a `@keyframes` block. The chunk still passed
// 47 contract checks — they match text, not structure — and the pack shipped with
// one unbalanced block. The browser then discarded every rule after it, so most of
// the pack did nothing, and no static assertion noticed.
//
// A CSS parser is not needed to catch this. Counting braces per block is enough,
// and it is the check that would have failed immediately.

import { readFileSync } from "node:fs";

/**
 * Walk a CSS string and report the first place the braces stop balancing.
 *
 * Returns { ok, at, reason, context } — `at` is a character offset, `context` the
 * surrounding text, so the caller can point at the offending rule.
 */
export function braceBalance(css) {
	let depth = 0;
	let openAt = 0;

	for (let i = 0; i < css.length; i += 1) {
		const ch = css[i];
		if (ch === "{") {
			if (depth === 0) openAt = i;
			depth += 1;
		} else if (ch === "}") {
			depth -= 1;
			if (depth < 0) {
				return {
					ok: false,
					at: i,
					reason: "多余的 }（此时没有打开的块）",
					context: css.slice(Math.max(0, i - 100), i + 20)
				};
			}
		}
	}

	if (depth > 0) {
		return {
			ok: false,
			at: openAt,
			reason: depth + " 个未闭合的块",
			context: css.slice(Math.max(0, openAt - 60), openAt + 160)
		};
	}

	return { ok: true };
}

/**
 * Every rule block that a browser would keep.
 *
 * Used to compare "how many blocks the source has" against "how many the parser
 * keeps" — the gap is what revealed the unbalanced block.
 */
export function countBlocks(css) {
	let depth = 0;
	let blocks = 0;
	for (const ch of css) {
		if (ch === "{") {
			if (depth === 0) blocks += 1;
			depth += 1;
		} else if (ch === "}") {
			depth = Math.max(0, depth - 1);
		}
	}
	return blocks;
}

/**
 * Check a rendered preview page: extract its stylesheets and balance each.
 *
 * Preview pages are what the screenshots and switch probes run against, so a
 * broken sheet there invalidates every visual conclusion drawn from it.
 */
export function checkPreviewCss(htmlPath) {
	const html = readFileSync(htmlPath, "utf8");
	const sheets = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);

	const results = sheets.map((css, index) => {
		const balance = braceBalance(css);
		return { index, chars: css.length, blocks: countBlocks(css), balance };
	});

	return {
		ok: results.every((r) => r.balance.ok),
		sheets: results
	};
}
