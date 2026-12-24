// Scan app.asar for the usage-row Chinese strings only.
const fs = require('node:fs');

const ASAR = 'D:\\My AI\\DeepSeek Harness\\resources\\app.asar';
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

const needles = ['性能与用量', '命中率', '缓存命中', '步数'];
const hits = [];
for (const f of files) {
	if (f.offset === null || f.size === 0 || f.size > 40 * 1024 * 1024) continue;
	if (!/\.(js|mjs|cjs|css|html|json|md|txt)$/i.test(f.path)) continue;
	const buf = Buffer.alloc(f.size);
	fs.readSync(fd, buf, 0, f.size, baseOffset + f.offset);
	const text = buf.toString('utf8');
	for (const n of needles) {
		const at = text.indexOf(n);
		if (at !== -1) {
			hits.push({ path: f.path, needle: n, at, snippet: text.slice(Math.max(0, at - 160), at + 200) });
			break;
		}
	}
}
fs.closeSync(fd);
console.log('hits:', hits.length);
for (const h of hits.slice(0, 25)) {
	console.log('--- %s  need=%s @%d', h.path, h.needle, h.at);
	console.log(JSON.stringify(h.snippet).slice(0, 460));
}