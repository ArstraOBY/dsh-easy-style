// dsh-easy-style — read the desktop shell's stored plugin state.
//
// The settings page keeps everything in localStorage, which the desktop build
// persists as a LevelDB directory. Reading it back is the only way to know what
// an install actually holds without opening the UI, and three details of that
// store are each enough to make a naive reader report "absent":
//
//   1. Values are UTF-16LE (`{` is `7b 00`). Treating the file as UTF-8 and
//      stripping NULs looks right for ASCII and turns every CJK character into
//      two latin1 bytes, one of which is often a control character — so
//      `JSON.parse` rejects the record and the key reads as missing.
//   2. `easy-wallpaper` is a prefix of `easy-wallpaper-list`, `…-we` and
//      `…-rotations`, so a plain `indexOf` finds the wrong record's value.
//   3. LevelDB keeps a superseded value until a compaction drops it, so the
//      LAST parseable record is the current state.
//
// Shared by `probe-storage-peek.mjs` and `probe-rotation-live.mjs` rather than
// copied into both: this is exactly the kind of reader that gets fixed in one
// place and stays broken in the other.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export function leveldbDir() {
	return join(process.env.APPDATA || "", "@deepseek-ai", "dsh-desktop", "Local Storage", "leveldb");
}

export function loadStorage() {
	const dir = leveldbDir();
	const parts = [];
	try {
		const names = readdirSync(dir).filter((n) => n.endsWith(".ldb") || n.endsWith(".log"));
		// Oldest first, so "last record wins" means "newest file wins".
		names.sort((a, b) => statSync(join(dir, a)).mtimeMs - statSync(join(dir, b)).mtimeMs);
		for (const name of names) parts.push(readFileSync(join(dir, name)));
	} catch (error) {
		return null;
	}
	return Buffer.concat(parts);
}

// The first balanced `{…}` in `text`, parsed; `null` if it is not valid JSON.
function sliceObject(text) {
	const start = text.indexOf("{");
	if (start === -1) return null;
	let depth = 0;
	let inString = false;
	let escaped = false;
	for (let i = start; i < text.length; i += 1) {
		const ch = text[i];
		if (inString) {
			if (escaped) escaped = false;
			else if (ch === "\\") escaped = true;
			else if (ch === "\"") inString = false;
			continue;
		}
		if (ch === "\"") { inString = true; continue; }
		if (ch === "{") depth += 1;
		else if (ch === "}") {
			depth -= 1;
			if (depth === 0) {
				try { return JSON.parse(text.slice(start, i + 1)); } catch (error) { return null; }
			}
		}
	}
	return null;
}

// One stored key's value, or `null`.
//
// Both encodings are tried: a current record stores the value as UTF-16LE, and
// an older one may hold it inline as UTF-8. Trying only one is what made the
// first version of this reader report a present key as `absent`.
export function readKey(buffer, key) {
	if (buffer === null) return null;
	let chosen = null;
	const needle = Buffer.from(key, "latin1");
	let at = buffer.indexOf(needle);
	while (at !== -1) {
		// A key that is a prefix of another key must not match here.
		if (buffer[at + needle.length] === 0x2d) { at = buffer.indexOf(needle, at + 1); continue; }
		// The bytes between the key and its value are a short length prefix; a
		// longer gap means this occurrence carries no value of its own.
		const limit = Math.min(buffer.length, at + needle.length + 12);
		for (let i = at + needle.length; i < limit; i += 1) {
			if (buffer[i] === 0x7b && buffer[i + 1] === 0x00) {
				const parsed = sliceObject(buffer.slice(i, i + 4 * 1024 * 1024).toString("utf16le"));
				if (parsed !== null) chosen = parsed;
				break;
			}
			if (buffer[i] === 0x7b) {
				const parsed = sliceObject(buffer.slice(i, i + 1024 * 1024).toString("utf8"));
				if (parsed !== null) chosen = parsed;
				break;
			}
		}
		at = buffer.indexOf(needle, at + 1);
	}
	return chosen;
}

export function readKnown(buffer) {
	return {
		wall: readKey(buffer, "easy-wallpaper"),
		list: readKey(buffer, "easy-wallpaper-list"),
		we: readKey(buffer, "easy-wallpaper-we"),
		rot: readKey(buffer, "easy-wallpaper-rotations")
	};
}
