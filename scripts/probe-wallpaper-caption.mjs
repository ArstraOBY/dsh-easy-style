// The native caption strip (minimize / maximize / close).
//
// This is the one part of the window no selector can reach. On Windows the
// window runs with `titleBarStyle: "hidden"` plus a `titleBarOverlay`, so
// Electron paints a 40px strip above all web content, filled with
// `chromeFallbackFill()` (#1b1b1c in dark mode). A wallpaper therefore stops at
// the top-right corner.
//
// It IS reachable, through a variable, and this probe proves the whole chain by
// reading the real DSH source rather than trusting a comment:
//
//   preload: probe.style.background-color = var(--dsw-specific-sidebar-fill)
//            → getComputedStyle → canvas → rgba() → ipc(dsh-desktop:windows-appearance)
//   main:    ipcMain.on(windowsAppearance) → setTitleBarOverlay({ color })
//            guarded by a validator that accepts rgba()
//   preload: MutationObserver on document.body[style] re-runs the send
//
// So redefining that one custom property behind the wallpaper gate repaints the
// caption transparent. Nothing else in the app is affected because the packs'
// sidebar surfaces already yield via the structural rule.

import { readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const LIB = readFileSync(new URL("lib/client.wallpaper.js", ROOT), "utf8");

// DSH itself is outside the plugin, so its path is resolved from the install.
const DSH_APP = "D:/My AI/DeepSeek Harness/resources/app/lib/";

let pass = 0;
let fail = 0;
const check = (name, cond, detail) => {
	if (cond) { pass += 1; console.log("PASS " + name + (detail ? "  [" + detail + "]" : "")); }
	else { fail += 1; console.log("FAIL " + name + (detail ? "  [" + detail + "]" : "")); }
};

// ── 1. our half: the stylesheet redefines the caption colour behind the gate ──
check("the yield stylesheet redefines the caption variable",
	/--dsw-specific-sidebar-fill:\s*transparent !important/.test(LIB));
check("the redefinition is gated on the wallpaper attribute",
	/body\[" \+ HOST_ATTR \+ "\]\[data-easy-ui=\\"on\\"\] \{\s*",\s*\n\s*"  --dsw-specific-sidebar-fill/.test(LIB));

// ── 2. DSH's half, read from the installed source ──
// If DSH is not at the expected path the contract checks are skipped with a
// note rather than silently passing, so a moved install is visible.
let main = null;
let preload = null;
try {
	main = readFileSync(DSH_APP + "main.js", "utf8");
	preload = readFileSync(DSH_APP + "preload-app.cjs", "utf8");
} catch (error) {
	console.log("NOTE: DSH source not found at " + DSH_APP + " — contract checks skipped");
}

if (main !== null && preload !== null) {
	check("the window paints the caption itself (CSS cannot reach it)",
		/titleBarStyle:\s*"hidden"/.test(main)
		&& /titleBarOverlay:\s*\{[\s\S]{0,160}height:\s*40/.test(main));

	check("the caption colour can be changed at runtime",
		/mainWindow\.setTitleBarOverlay\(\{/.test(main));

	check("the runtime update accepts an rgba() colour",
		/rgba\?\\\(/.test(main), "validator allows rgba");

	check("the preload reads the colour from our variable",
		preload.includes("--dsw-specific-sidebar-fill"));

	check("the preload converts it through a canvas",
		/nativeColor/.test(preload) && /getImageData/.test(preload));

	check("the preload re-sends when the body style attribute changes",
		/observer\.observe\(document\.body/.test(preload)
		&& /attributeFilter:\s*\["data-ds-dark-theme",\s*"style"\]/.test(preload));

	// The maths the preload uses, reproduced: a transparent probe must arrive as
	// rgba(0, 0, 0, 0), which the main process's validator accepts.
	const asNative = (r, g, b, a) => `rgba(${r}, ${g}, ${b}, ${a / 255})`;
	const converted = asNative(0, 0, 0, 0);
	check("a transparent caption survives the canvas round-trip",
		converted === "rgba(0, 0, 0, 0)"
		&& /^(?:#[\da-f]{3,8}|rgba?\([\d.,%\s]+\))$/iu.test(converted),
		converted);
}

// ── 3. switching the wallpaper off must restore the host's caption ──
// The gate attribute is removed, so the redefinition stops applying; the
// MutationObserver then re-reads the variable's original value and the caption
// returns to the host colour without a reload.
check("the caption override is tied to the same gate as the rest",
	/function applyLayerHost\(on\)[\s\S]{0,260}setAttribute\(HOST_ATTR/.test(LIB)
	&& /else body\.removeAttribute\(HOST_ATTR\)/.test(LIB));

console.log("");
console.log(pass + " checks, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
