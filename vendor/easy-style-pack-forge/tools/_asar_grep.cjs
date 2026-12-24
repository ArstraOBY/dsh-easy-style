// Find every file in app.asar that contains a needle, with a context window.
const fs = require('node:fs');
const ASAR = 'D:\\My AI\\DeepSeek Harness\\resources\\app.asar';
const needle = process.argv[2];
const windowSize = Number(process.argv[3] || 400);

const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const jsonSize = head.readUInt32LE(12);
const jsonBuf = Buffer.alloc(jsonSize);
fs.readSync(fd, jsonBuf, 0, jsonSize, 16);
const header = JSON.parse(jsonBuf.toString('utf8'));
const baseOffset = 16 + jsonSize;
const files = [];
(function walk(node, prefix) {
	for (const [name, entry] of Object.entries(node.files || {})) {
		const path = prefix + '/' + name;
		if (entry.files) walk(entry, path);
		else files.push({ path, size: entry.size || 0, offset: entry.offset === undefined ? null : Number(entry.offset) });
	}
})(header, '');

let hits = 0;
for (const f of files) {
	if (f.offset === null || f.size === 0 || f.size > 60 * 1024 * 1024) continue;
	if (!/\.(js|mjs|cjs|css|html|json)$/i.test(f.path)) continue;
	const buf = Buffer.alloc(f.size);
	fs.readSync(fd, buf, 0, f.size, baseOffset + f.offset);
	const text = buf.toString('utf8');
	let at = text.indexOf(needle);
	if (at === -1) continue;
	hits++;
	console.log('=== %s (%d bytes) @%d', f.path, f.size, at);
	console.log(text.slice(Math.max(0, at - windowSize), at + windowSize).replace(/\n/g, '⏎'));
	console.log('');
	if (hits >= 6) break;
}
fs.closeSync(fd);
if (hits === 0) console.log('no hits for', needle);