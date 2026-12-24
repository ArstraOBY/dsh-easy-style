// Regenerate the CJK character inventory used by scripts/check.mjs.
//
//   node scripts/cjk-inventory.mjs            # report only
//   node scripts/cjk-inventory.mjs --write    # rewrite the snapshot
//
// The inventory is the set of CJK characters present in the shipped bundles.
// The check treats a character outside this set as suspicious: a GBK misread
// always substitutes characters the project never wrote, so the signal is exact
// for that failure class. Running without --write shows what would change,
// which is how new copy is reviewed before the snapshot moves.
//
// Deliberately not a "bad character" blacklist: a blacklist misses new cases
// and drifts out of date. A snapshot fails loudly on any surprise.
//
// The snapshot is only as good as the file it was built from, and it has been
// rebuilt from a corrupted bundle before — the corruption then became the new
// baseline and the check went quiet. Two guards stop that: a private-use
// character (which the CJK range test cannot even see) is never accepted, and
// every new character is printed with the line it sits on so approving the
// snapshot requires reading the copy it came from.

import { readFileSync, writeFileSync } from "node:fs";

const FILES = ["lib/client.js", "lib/client.qingxiao.js", "lib/client.cyberpunk.js", "lib/client.frostcrown.js", "lib/client.remielle.js", "lib/client.zhenhong.js", "lib/client.wanzhou.js", "lib/client.yermu.js", "lib/client.mingyin.js", "lib/client.canhong.js", "lib/client.qingqiu.js", "lib/client.cartethyia.js", "lib/client.aemeath.js", "lib/client.suikai.js", "lib/client.hanli.js", "lib/client.nangong.js", "lib/client.xuangu.js"];
const PATH = "scripts/cjk-inventory.json";
const write = process.argv.includes("--write");

// Characters a GBK round-trip of UTF-8 Chinese actually produces. Not a
// general blacklist — just the shapes this failure has taken in this repo, and
// the reason a snapshot alone is not enough.
const MOJIBAKE = "\u8133\u923A\u9365\u5A13\u5A23\u57CC\u546D\u608E\u70B2\u92AB";

const isPua = (cp) => cp >= 0xe000 && cp <= 0xf8ff;

function scan(file) {
	const out = new Map();
	readFileSync(file, "utf8").split("\n").forEach((line, i) => {
		for (const ch of line) {
			const cp = ch.codePointAt(0);
			if (cp < 0x4e00 || cp > 0x9fff) continue;
			if (!out.has(ch)) out.set(ch, file + ":" + (i + 1));
		}
	});
	return out;
}

const where = new Map();
for (const file of FILES) for (const [ch, spot] of scan(file)) if (!where.has(ch)) where.set(ch, spot);
const current = [...where.keys()].sort();

let previous = [];
try {
	previous = [...JSON.parse(readFileSync(PATH, "utf8")).chars];
} catch (error) {
	previous = [];
}

const prevSet = new Set(previous);
const currSet = new Set(current);
const added = current.filter((c) => !prevSet.has(c));
const removed = previous.filter((c) => !currSet.has(c));

console.log("bundles contain " + current.length + " distinct CJK characters");
console.log("inventory has   " + previous.length);

if (added.length > 0) {
	console.log("");
	console.log("NEW characters (" + added.length + ") — review each for mojibake:");
	for (const ch of added) console.log("  " + ch + "  @ " + where.get(ch));
}

// A private-use character cannot be typed, copied from copy, or produced by
// anything except a broken decoder, so its presence is decisive.
const pua = [];
for (const file of FILES) {
	readFileSync(file, "utf8").split("\n").forEach((line, i) => {
		for (const ch of line) if (isPua(ch.codePointAt(0))) pua.push(file + ":" + (i + 1) + " U+" + ch.codePointAt(0).toString(16).toUpperCase());
	});
}
if (pua.length > 0) {
	console.log("");
	console.log("PRIVATE-USE characters — these are corruption, not copy:");
	console.log("  " + pua.join("  "));
}

const markers = current.filter((ch) => MOJIBAKE.includes(ch));
if (markers.length > 0) {
	console.log("");
	console.log("MOJIBAKE markers present:");
	for (const ch of markers) console.log("  " + ch + "  @ " + where.get(ch));
}

if (removed.length > 0) {
	console.log("");
	console.log("REMOVED characters (" + removed.length + "):");
	console.log("  " + removed.join(""));
}

if (!write) {
	if (added.length === 0 && removed.length === 0 && pua.length === 0 && markers.length === 0) {
		console.log("");
		console.log("inventory is up to date");
	} else {
		console.log("");
		console.log("run again with --write to accept these changes");
	}
	process.exit(0);
}

// Refuse to bake corruption into the baseline — that is precisely how a
// mojibake character escaped this check the first time.
if (pua.length > 0 || markers.length > 0) {
	console.log("");
	console.log("refusing to write: fix the characters above first");
	process.exit(1);
}

writeFileSync(PATH, JSON.stringify({
	note: "CJK characters present in the shipped bundles. A new character here means new copy; review it, then regenerate with `node scripts/cjk-inventory.mjs --write`.",
	count: current.length,
	chars: current.join("")
}, null, 2) + "\n", "utf8");
console.log("");
console.log("inventory written:", current.length, "characters");
